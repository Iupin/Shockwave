import type { LoudnessProgress, LoudnessUpdate, Track, TrackLoudness } from '../shared/types'

export interface LoudnessResult extends LoudnessUpdate {
  size: number
  mtimeMs: number
}

export interface QueueDeps {
  listTracks(): Track[]
  pathFor(track: Track): string | null
  measure(file: string, signal: AbortSignal): Promise<TrackLoudness | null>
  applyResults(results: LoudnessResult[]): void
  onProgress(progress: LoudnessProgress): void
}

export interface LoudnessQueue {
  start(): void
  refresh(): void
  prioritise(ids: string[]): void
  stop(): Promise<void>
}

function versionKey(entry: { id: string; size: number; mtimeMs: number }): string {
  return `${entry.id}:${entry.size}:${entry.mtimeMs}`
}

export function pendingOrder(tracks: Track[], priority: string[]): Track[] {
  const pending = new Map(tracks.filter((track) => !track.loudness).map((track) => [track.id, track]))
  const first: Track[] = []
  for (const id of priority) {
    const track = pending.get(id)
    if (track && pending.delete(id)) first.push(track)
  }
  return [...first, ...pending.values()]
}

export function applicableResults(tracks: Track[], results: LoudnessResult[]): LoudnessResult[] {
  const versions = new Set(tracks.map(versionKey))
  return results.filter((result) => versions.has(versionKey(result)))
}

export function mergeLoudness(tracks: Track[], results: LoudnessResult[]): Track[] {
  const byVersion = new Map(results.map((result) => [versionKey(result), result.loudness]))
  let changed = false
  const next = tracks.map((track) => {
    const loudness = byVersion.get(versionKey(track))
    if (!loudness) return track
    changed = true
    return { ...track, loudness }
  })
  return changed ? next : tracks
}

export function createLoudnessQueue(
  deps: QueueDeps,
  options: { concurrency?: number; batchSize?: number; progressInterval?: number } = {}
): LoudnessQueue {
  const concurrency = options.concurrency ?? 2
  const batchSize = options.batchSize ?? 5
  const progressInterval = options.progressInterval ?? 500
  const inFlight = new Map<string, { controller: AbortController; settled: Promise<void> }>()
  // Versions already tried since start(), so a track that got no result or
  // could not be saved is retried on the next start instead of in a loop.
  const attempted = new Set<string>()
  const missing = new Set<string>()
  let tracks: Track[] = []
  let priority: string[] = []
  let batch: LoudnessResult[] = []
  let active = false
  let running = false
  let available = true
  let done = 0
  let reportedAt = 0
  let reportedRunning = false
  let reportTimer: ReturnType<typeof setTimeout> | null = null
  let latest: LoudnessProgress | null = null

  const pending = (): Track[] =>
    pendingOrder(tracks, priority).filter(
      (track) => !inFlight.has(track.id) && !missing.has(track.id) && !attempted.has(versionKey(track))
    )

  const sendLatest = (): void => {
    if (reportTimer) clearTimeout(reportTimer)
    reportTimer = null
    if (!latest) return
    const progress = latest
    latest = null
    reportedAt = Date.now()
    reportedRunning = progress.running
    deps.onProgress(progress)
  }

  const report = (remaining: number): void => {
    latest = { done, total: done + remaining, running, available }
    const wait = reportedAt + progressInterval - Date.now()
    if (running !== reportedRunning || wait <= 0) sendLatest()
    else reportTimer ??= setTimeout(sendLatest, wait)
  }

  const flush = (): void => {
    if (batch.length === 0) return
    const results = batch
    batch = []
    try {
      deps.applyResults(results)
    } catch (error) {
      console.error('Could not save loudness measurements', error)
    }
  }

  const measure = (track: Track, file: string): void => {
    const controller = new AbortController()
    const { id, size, mtimeMs } = track
    const settled = deps.measure(file, controller.signal).then(
      (loudness) => {
        inFlight.delete(id)
        if (!controller.signal.aborted) {
          attempted.add(versionKey(track))
          if (loudness) {
            batch.push({ id, size, mtimeMs, loudness })
            done += 1
            if (batch.length >= batchSize) flush()
          }
        }
        pump()
      },
      () => {
        inFlight.delete(id)
        if (controller.signal.aborted) {
          pump()
          return
        }
        available = false
        void halt()
      }
    )
    inFlight.set(id, { controller, settled })
  }

  const pump = (): void => {
    if (!active) return
    const waiting = pending()
    while (inFlight.size < concurrency && waiting.length > 0) {
      const track = waiting.shift() as Track
      const file = deps.pathFor(track)
      if (file === null) {
        missing.add(track.id)
        continue
      }
      if (!running) {
        running = true
        done = 0
      }
      measure(track, file)
    }
    if (!running) return
    if (inFlight.size > 0) {
      report(inFlight.size + waiting.length)
      return
    }
    // Applying the last batch can refresh the queue and give it more work.
    flush()
    if (!running || inFlight.size > 0) return
    running = false
    report(0)
  }

  const halt = async (): Promise<void> => {
    const wasRunning = running
    active = false
    running = false
    const jobs = [...inFlight.values()]
    for (const job of jobs) job.controller.abort()
    flush()
    if (wasRunning) report(jobs.length + pending().length)
    await Promise.all(jobs.map((job) => job.settled))
  }

  const refresh = (): void => {
    if (!active) return
    tracks = deps.listTracks()
    missing.clear()
    const unmeasured = new Set(tracks.filter((track) => !track.loudness).map((track) => track.id))
    priority = priority.filter((id) => unmeasured.has(id))
    pump()
  }

  return {
    start: () => {
      if (active) return
      active = true
      available = true
      attempted.clear()
      refresh()
    },
    refresh,
    prioritise: (ids) => {
      priority = [...new Set([...ids, ...priority])]
    },
    stop: halt
  }
}
