import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mergeLoudnessUpdates } from '../src/renderer/src/audio/loudnessUpdates'
import type { Track } from '../src/shared/types'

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

test('mergeLoudnessUpdates replaces only the matching tracks', () => {
  const tracks = [track('a'), track('b'), track('c')]
  const next = mergeLoudnessUpdates(tracks, [
    { id: 'b', loudness: { lufs: -9, peak: -1 } },
    { id: 'c', loudness: { failed: true } },
    { id: 'gone', loudness: { lufs: -9, peak: -1 } }
  ])
  assert.deepEqual(next, [
    tracks[0],
    { ...tracks[1], loudness: { lufs: -9, peak: -1 } },
    { ...tracks[2], loudness: { failed: true } }
  ])
  assert.equal(next[0], tracks[0])
  assert.equal(tracks[1].loudness, undefined)
})

test('mergeLoudnessUpdates returns the same list when nothing changes', () => {
  const tracks = [track('a', { loudness: { lufs: -9, peak: -1 } }), track('b', { loudness: { failed: true } })]
  assert.equal(mergeLoudnessUpdates(tracks, []), tracks)
  assert.equal(mergeLoudnessUpdates(tracks, [{ id: 'gone', loudness: { failed: true } }]), tracks)
  assert.equal(
    mergeLoudnessUpdates(tracks, [
      { id: 'a', loudness: { lufs: -9, peak: -1 } },
      { id: 'b', loudness: { failed: true } }
    ]),
    tracks
  )
})
