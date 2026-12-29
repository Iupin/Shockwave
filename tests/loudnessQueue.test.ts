import { test } from 'node:test'
import assert from 'node:assert/strict'
import { applicableResults, createLoudnessQueue, mergeLoudness, pendingOrder } from '../src/main/loudness-queue'
import type { LoudnessQueue, LoudnessResult } from '../src/main/loudness-queue'
import type { LoudnessProgress, Track, TrackLoudness } from '../src/shared/types'

const measured: TrackLoudness = { lufs: -10, peak: -1 }

function track(id: string, patch: Partial<Track> = {}): Track {
  return {
    id,
    relPath: `${id}.mp3`,
    title: id,
    artist: 'Artist',
    album: 'Album',
    duration: 100,
    addedAt: '2026-01-01T00:00:00.000Z',
    size: 1000,
    mtimeMs: 5000,
    ...patch
  }
}

interface Harness {
  library: Track[]
  missing: Set<string>
  started: string[]
  signals: Map<string, AbortSignal>
  batches: LoudnessResult[][]
  progress: LoudnessProgress[]
  peakRunning: number
  queue: LoudnessQueue
  finish(id: string, loudness?: TrackLoudness | null): Promise<void>
  fail(id: string): Promise<void>
}

const settle = (): Promise<void> => new Promise((resolve) => setImmediate(resolve))

function harness(
  ids: string[],
  options?: { concurrency?: number; batchSize?: number; progressInterval?: number },
  onApply?: (h: Harness) => void
): Harness {
  const running = new Map<string, { resolve(value: TrackLoudness | null): void; reject(error: Error): void }>()
  const h: Harness = {
    library: ids.map((id) => track(id)),
    missing: new Set(),
    started: [],
    signals: new Map(),
    batches: [],
    progress: [],
    peakRunning: 0,
    queue: undefined as unknown as LoudnessQueue,
    finish: async (id, loudness = measured) => {
      const job = running.get(id)
      assert.ok(job, `${id} is not being measured`)
      running.delete(id)
      job.resolve(loudness)
      await settle()
    },
    fail: async (id) => {
      const job = running.get(id)
      assert.ok(job, `${id} is not being measured`)
      running.delete(id)
      job.reject(new Error('spawn ENOENT'))
      await settle()
    }
  }
  h.queue = createLoudnessQueue(
    {
      listTracks: () => h.library,
      pathFor: (item) => (h.missing.has(item.id) ? null : item.id),
      measure: (file, signal) =>
        new Promise((resolve, reject) => {
          h.started.push(file)
          h.signals.set(file, signal)
          running.set(file, { resolve, reject })
          h.peakRunning = Math.max(h.peakRunning, running.size)
          signal.addEventListener('abort', () => {
            running.delete(file)
            resolve(null)
          })
        }),
      applyResults: (results) => {
        h.batches.push(results)
        h.library = mergeLoudness(h.library, results)
        onApply?.(h)
      },
      onProgress: (progress) => h.progress.push(progress)
    },
    { progressInterval: 0, ...options }
  )
  return h
}

const applied = (h: Harness): string[][] => h.batches.map((batch) => batch.map((result) => result.id))
const last = (h: Harness): LoudnessProgress | undefined => h.progress.at(-1)

test('pendingOrder lists unmeasured tracks with priority ids first', () => {
  const tracks = [
    track('a'),
    track('b', { loudness: measured }),
    track('c'),
    track('d', { loudness: { failed: true } }),
    track('e')
  ]
  assert.deepEqual(pendingOrder(tracks, []).map((item) => item.id), ['a', 'c', 'e'])
  assert.deepEqual(pendingOrder(tracks, ['e', 'gone', 'b', 'c', 'e']).map((item) => item.id), ['e', 'c', 'a'])
})

test('the queue never exceeds its concurrency', async () => {
  const h = harness(['a', 'b', 'c', 'd', 'e'])
  h.queue.start()
  h.queue.start()
  h.queue.refresh()
  assert.deepEqual(h.started, ['a', 'b'])
  for (const id of ['a', 'b', 'c', 'd', 'e']) await h.finish(id)
  assert.deepEqual(h.started, ['a', 'b', 'c', 'd', 'e'])
  assert.equal(h.peakRunning, 2)
})

test('results are applied in batches and the remainder when the queue drains', async () => {
  const h = harness(['a', 'b', 'c', 'd', 'e'], { concurrency: 1, batchSize: 2 })
  h.queue.start()
  await h.finish('a')
  assert.deepEqual(applied(h), [])
  await h.finish('b')
  assert.deepEqual(applied(h), [['a', 'b']])
  for (const id of ['c', 'd', 'e']) await h.finish(id)
  assert.deepEqual(applied(h), [['a', 'b'], ['c', 'd'], ['e']])
  assert.ok(h.library.every((item) => item.loudness))
})

test('stop aborts running measurements and flushes finished ones', async () => {
  const h = harness(['a', 'b', 'c', 'd'])
  h.queue.start()
  await h.finish('a')
  await h.queue.stop()
  assert.equal(h.signals.get('b')?.aborted, true)
  assert.equal(h.signals.get('c')?.aborted, true)
  assert.deepEqual(applied(h), [['a']])
  assert.deepEqual(h.started, ['a', 'b', 'c'])
  assert.equal(last(h)?.running, false)
  h.queue.refresh()
  assert.deepEqual(h.started, ['a', 'b', 'c'])
})

test('start after stop measures what is left', async () => {
  const h = harness(['a', 'b'], { concurrency: 1 })
  h.queue.start()
  await h.finish('a')
  await h.queue.stop()
  h.queue.start()
  await h.finish('b')
  assert.deepEqual(h.started, ['a', 'b', 'b'])
  assert.deepEqual(applied(h), [['a'], ['b']])
})

test('missing files are skipped and failed measurements are recorded', async () => {
  const h = harness(['a', 'b', 'c'])
  h.missing.add('a')
  h.queue.start()
  await h.finish('b', { failed: true })
  await h.finish('c')
  assert.deepEqual(h.started, ['b', 'c'])
  assert.deepEqual(
    h.library.map((item) => item.loudness),
    [undefined, { failed: true }, measured]
  )
  assert.deepEqual(last(h), { done: 2, total: 2, running: false, available: true })
})

test('a measurement without a result is skipped until the next start', async () => {
  const h = harness(['a', 'b'], { concurrency: 1 })
  h.queue.start()
  await h.finish('a', null)
  h.queue.refresh()
  await h.finish('b')
  assert.deepEqual(h.started, ['a', 'b'])
  assert.deepEqual(applied(h), [['b']])
  assert.equal(h.library[0].loudness, undefined)
  assert.deepEqual(last(h), { done: 1, total: 1, running: false, available: true })
  await h.queue.stop()
  h.queue.start()
  assert.deepEqual(h.started, ['a', 'b', 'a'])
})

test('a rejected measurement stops the queue and reports it unavailable', async () => {
  const h = harness(['a', 'b', 'c'])
  h.queue.start()
  await h.fail('a')
  assert.equal(h.signals.get('b')?.aborted, true)
  assert.deepEqual(h.started, ['a', 'b'])
  assert.deepEqual(h.batches, [])
  assert.equal(last(h)?.available, false)
  assert.equal(last(h)?.running, false)
  h.queue.refresh()
  assert.deepEqual(h.started, ['a', 'b'])
})

test('prioritised tracks are measured next', async () => {
  const h = harness(['a', 'b', 'c', 'd', 'e'], { concurrency: 1 })
  h.queue.start()
  h.queue.prioritise(['e', 'd'])
  await h.finish('a')
  await h.finish('e')
  h.queue.prioritise(['c'])
  await h.finish('d')
  await h.finish('c')
  assert.deepEqual(h.started, ['a', 'e', 'd', 'c', 'b'])
})

test('refresh follows removed, added and replaced tracks', async () => {
  const h = harness(['a', 'b', 'c'], { concurrency: 1 })
  h.queue.start()
  h.library = [track('a', { mtimeMs: 9000 }), track('c'), track('new')]
  h.queue.refresh()
  await h.finish('a')
  await h.finish('a')
  await h.finish('c')
  await h.finish('new')
  assert.deepEqual(h.started, ['a', 'a', 'c', 'new'])
  assert.deepEqual(applied(h), [['a', 'a', 'c', 'new']])
  assert.equal(h.batches[0][0].mtimeMs, 5000)
  assert.ok(h.library.every((item) => item.loudness))
})

test('a result that could not be applied is not measured again in a loop', async () => {
  const h = harness(['a', 'b'], { concurrency: 1, batchSize: 1 }, (current) => {
    current.library = [track('a'), track('b')]
    current.queue.refresh()
  })
  h.queue.start()
  await h.finish('a')
  await h.finish('b')
  assert.deepEqual(h.started, ['a', 'b'])
  assert.equal(last(h)?.running, false)
})

test('progress counts only the current run and ends once', async () => {
  const h = harness(['a', 'b'], { concurrency: 1 }, (current) => current.queue.refresh())
  h.library.push(track('old', { loudness: measured }))
  h.queue.start()
  await h.finish('a')
  await h.finish('b')
  assert.deepEqual(h.progress, [
    { done: 0, total: 2, running: true, available: true },
    { done: 1, total: 2, running: true, available: true },
    { done: 2, total: 2, running: false, available: true }
  ])
  h.library = [...h.library, track('c')]
  h.queue.refresh()
  assert.deepEqual(last(h), { done: 0, total: 1, running: true, available: true })
  await h.finish('c')
  assert.deepEqual(last(h), { done: 1, total: 1, running: false, available: true })
})

test('progress is throttled but the end of a run is always reported at once', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'] })
  const h = harness(['a', 'b', 'c', 'd', 'e'], { concurrency: 1, progressInterval: 500 })
  h.queue.start()
  await h.finish('a')
  await h.finish('b')
  assert.deepEqual(h.progress.map((item) => item.done), [0])
  t.mock.timers.tick(500)
  assert.deepEqual(h.progress.map((item) => item.done), [0, 2])
  await h.finish('c')
  await h.finish('d')
  await h.finish('e')
  assert.deepEqual(last(h), { done: 5, total: 5, running: false, available: true })
  assert.equal(h.progress.length, 3)
  t.mock.timers.tick(5000)
  assert.equal(h.progress.length, 3)
})

test('stop reports the end of the run despite the throttle', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'] })
  const h = harness(['a', 'b', 'c'], { concurrency: 1, progressInterval: 500 })
  h.queue.start()
  await h.finish('a')
  await h.queue.stop()
  t.mock.timers.tick(5000)
  assert.deepEqual(h.progress.map((item) => item.running), [true, false])
})

test('applicableResults keeps only results for the current version of a track', () => {
  const tracks = [track('a'), track('b', { mtimeMs: 2 })]
  const results = ['a', 'b', 'gone'].map((id) => ({ id, size: 1000, mtimeMs: 5000, loudness: measured }))
  assert.deepEqual(applicableResults(tracks, results), [results[0]])
})

test('mergeLoudness changes only the loudness of matching entries', () => {
  const tracks = [track('a', { title: 'Edited' }), track('b', { size: 2 }), track('c', { mtimeMs: 2 })]
  const results = ['a', 'b', 'c', 'gone'].map((id) => ({ id, size: 1000, mtimeMs: 5000, loudness: measured }))
  assert.deepEqual(mergeLoudness(tracks, results), [{ ...tracks[0], loudness: measured }, tracks[1], tracks[2]])
})

test('mergeLoudness returns the same list when nothing matches', () => {
  const tracks = [track('a')]
  assert.equal(mergeLoudness(tracks, [{ id: 'a', size: 1, mtimeMs: 1, loudness: measured }]), tracks)
})
