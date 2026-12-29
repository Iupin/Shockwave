import type { Track } from '../../../shared/types'

export function pickStartupTrack(tracks: Track[], random: () => number): Track | undefined {
  const covered = tracks.filter((track) => track.coverId)
  return covered[Math.floor(random() * covered.length)]
}

export function themeTrackFor(current: Track | undefined, previous: Track | undefined): Track | undefined {
  return current?.coverId ? current : previous
}
