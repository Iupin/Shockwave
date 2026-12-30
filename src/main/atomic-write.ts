import { closeSync, fsyncSync, openSync, renameSync, rmSync, writeFileSync } from 'fs'

export interface WriteOptions {
  flush?: boolean
}

export interface AtomicWriteOptions extends WriteOptions {
  sync?(fd: number): void
  rename?(from: string, to: string): void
}

// Antivirus and search indexers hold a file for a moment after it changes,
// and Windows refuses to replace it until they let go.
const HELD_CODES = ['EPERM', 'EBUSY', 'EACCES']
const RETRY_WAITS_MS = [10, 20, 40, 80]

function waitSync(ms: number): void {
  Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms)
}

function replaceFile(from: string, to: string, rename: (from: string, to: string) => void): boolean {
  for (let attempt = 0; ; attempt += 1) {
    try {
      rename(from, to)
      return true
    } catch (error) {
      const held = HELD_CODES.includes((error as NodeJS.ErrnoException).code ?? '')
      if (!held || attempt >= RETRY_WAITS_MS.length) return false
      waitSync(RETRY_WAITS_MS[attempt])
    }
  }
}

export function writeFileAtomic(file: string, content: string, options: AtomicWriteOptions = {}): void {
  const { flush = true, sync = fsyncSync, rename = renameSync } = options
  const temporary = `${file}.tmp`
  let replaced = false
  try {
    const fd = openSync(temporary, 'w')
    try {
      writeFileSync(fd, content, 'utf8')
      if (flush) sync(fd)
    } finally {
      closeSync(fd)
    }
    replaced = replaceFile(temporary, file, rename)
    if (!replaced) writeFileSync(file, content, 'utf8')
  } finally {
    if (!replaced) {
      try {
        rmSync(temporary, { force: true })
      } catch {
        // The next save overwrites it.
      }
    }
  }
}
