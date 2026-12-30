import { test, type TestContext } from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, mkdtempSync, readFileSync, readdirSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { writeFileAtomic } from '../src/main/atomic-write'
import { writeJson } from '../src/main/repository'

function scratch(t: TestContext): { dir: string; file: string } {
  const dir = mkdtempSync(join(tmpdir(), 'shockwave-atomic-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  return { dir, file: join(dir, 'library.json') }
}

function failure(code: string): Error {
  return Object.assign(new Error(code), { code })
}

test('writes a new file and leaves no temporary file', (t) => {
  const { dir, file } = scratch(t)
  writeFileAtomic(file, 'new')
  assert.equal(readFileSync(file, 'utf8'), 'new')
  assert.deepEqual(readdirSync(dir), ['library.json'])
})

test('replaces an existing file and a temporary file left by a crash', (t) => {
  const { dir, file } = scratch(t)
  writeFileSync(file, 'a much longer old content')
  writeFileSync(`${file}.tmp`, 'cut short by a crash, and longer than the new content')
  writeFileAtomic(file, 'new')
  assert.equal(readFileSync(file, 'utf8'), 'new')
  assert.deepEqual(readdirSync(dir), ['library.json'])
})

test('the target is untouched until the complete temporary file is flushed', (t) => {
  const { file } = scratch(t)
  writeFileSync(file, 'old')
  const steps: string[] = []
  writeFileAtomic(file, 'new', {
    sync: () => {
      steps.push('flush')
      assert.equal(readFileSync(file, 'utf8'), 'old')
      assert.equal(readFileSync(`${file}.tmp`, 'utf8'), 'new')
    },
    rename: (from, to) => {
      steps.push('rename')
      renameSync(from, to)
    }
  })
  assert.deepEqual(steps, ['flush', 'rename'])
  assert.equal(readFileSync(file, 'utf8'), 'new')
})

test('skips the disk flush when asked to and still replaces the file atomically', (t) => {
  const { dir, file } = scratch(t)
  writeFileSync(file, 'old')
  let syncs = 0
  let renames = 0
  const sync = (): void => {
    syncs += 1
  }
  const rename = (from: string, to: string): void => {
    renames += 1
    assert.equal(readFileSync(to, 'utf8'), 'old')
    assert.equal(readFileSync(from, 'utf8'), 'new')
    renameSync(from, to)
  }
  writeFileAtomic(file, 'new', { flush: false, sync, rename })
  assert.equal(syncs, 0)
  assert.equal(renames, 1)
  assert.equal(readFileSync(file, 'utf8'), 'new')
  assert.deepEqual(readdirSync(dir), ['library.json'])
})

test('keeps the original when writing the temporary file fails', (t) => {
  const { dir, file } = scratch(t)
  writeFileSync(file, 'old')
  const sync = (): void => {
    throw failure('ENOSPC')
  }
  assert.throws(() => writeFileAtomic(file, 'new', { sync }), { code: 'ENOSPC' })
  assert.equal(readFileSync(file, 'utf8'), 'old')
  assert.deepEqual(readdirSync(dir), ['library.json'])
})

for (const code of ['EPERM', 'EBUSY', 'EACCES']) {
  test(`retries a rename that fails with ${code}`, (t) => {
    const { dir, file } = scratch(t)
    writeFileSync(file, 'old')
    let calls = 0
    const rename = (from: string, to: string): void => {
      calls += 1
      if (calls < 3) throw failure(code)
      assert.equal(readFileSync(file, 'utf8'), 'old')
      renameSync(from, to)
    }
    writeFileAtomic(file, 'new', { rename })
    assert.equal(calls, 3)
    assert.equal(readFileSync(file, 'utf8'), 'new')
    assert.deepEqual(readdirSync(dir), ['library.json'])
  })
}

test('writes in place when the rename keeps failing', (t) => {
  const { dir, file } = scratch(t)
  writeFileSync(file, 'old')
  let calls = 0
  const rename = (): void => {
    calls += 1
    throw failure('EPERM')
  }
  writeFileAtomic(file, 'new', { rename })
  assert.ok(calls > 1)
  assert.equal(readFileSync(file, 'utf8'), 'new')
  assert.deepEqual(readdirSync(dir), ['library.json'])
})

test('does not retry a rename error that waiting cannot fix', (t) => {
  const { file } = scratch(t)
  let calls = 0
  const rename = (): void => {
    calls += 1
    throw failure('EXDEV')
  }
  writeFileAtomic(file, 'new', { rename })
  assert.equal(calls, 1)
  assert.equal(readFileSync(file, 'utf8'), 'new')
})

test('reports a failed in-place write and removes the temporary file', (t) => {
  const { dir } = scratch(t)
  const file = join(dir, 'missing', 'library.json')
  assert.throws(() => writeFileAtomic(file, 'new'), { code: 'ENOENT' })
  // A folder cannot be replaced by a rename or written in place.
  assert.throws(() => writeFileAtomic(dir, 'new'))
  assert.equal(existsSync(`${dir}.tmp`), false)
})

test('writeJson keeps the format of existing files', (t) => {
  const { dir, file } = scratch(t)
  const value = { tracks: [{ id: 'a', title: 'Beyoncé – 夜に駆ける 🎵 "x"\n', year: undefined, loudness: { lufs: -9.8, peak: 0.3 } }], empty: [] }
  const before = join(dir, 'before.json')
  writeFileSync(before, JSON.stringify(value, null, 2), 'utf8')
  writeJson(file, value)
  assert.ok(readFileSync(file).equals(readFileSync(before)))
  assert.deepEqual(readdirSync(dir).sort(), ['before.json', 'library.json'])
})
