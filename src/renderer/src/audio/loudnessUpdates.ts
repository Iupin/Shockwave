import type { LoudnessUpdate, Track, TrackLoudness } from '../../../shared/types'

function sameLoudness(a: TrackLoudness | undefined, b: TrackLoudness): boolean {
  if (!a) return false
  if ('failed' in a || 'failed' in b) return 'failed' in a && 'failed' in b
  return a.lufs === b.lufs && a.peak === b.peak
}

export function mergeLoudnessUpdates(tracks: Track[], updates: LoudnessUpdate[]): Track[] {
  const byId = new Map(updates.map((update) => [update.id, update.loudness]))
  let changed = false
  const next = tracks.map((track) => {
    const loudness = byId.get(track.id)
    if (!loudness || sameLoudness(track.loudness, loudness)) return track
    changed = true
    return { ...track, loudness }
  })
  return changed ? next : tracks
}
