import { test } from 'node:test'
import assert from 'node:assert/strict'
import type { Track } from '../src/shared/types'
import { pickStartupTrack, themeTrackFor } from '../src/renderer/src/theme/themeSource'

function track(id: string, coverId?: string): Track {
  return {
    id,
    relPath: `${id}.mp3`,
    title: id,
    artist: 'Artist',
    album: 'Album',
    duration: 1,
    coverId,
    addedAt: '2025-01-01T00:00:00.000Z',
    size: 1,
    mtimeMs: 1
  }
}

const bare = track('bare')
const second = track('second', 'c2')
const third = track('third', 'c3')

test('startup track is undefined for an empty library', () => {
  assert.equal(pickStartupTrack([], () => 0), undefined)
})

test('startup track is undefined when no track has a cover', () => {
  assert.equal(pickStartupTrack([bare, track('other')], () => 0), undefined)
})

test('startup track is drawn only from tracks with a cover', () => {
  assert.equal(pickStartupTrack([bare, second, third], () => 0), second)
  assert.equal(pickStartupTrack([bare, second, third], () => 0.99), third)
})

test('a current track with a cover themes the app', () => {
  assert.equal(themeTrackFor(second, third), second)
})

test('the theme stays put when the current track has no cover', () => {
  assert.equal(themeTrackFor(bare, third), third)
})

test('the theme stays put when nothing is playing', () => {
  assert.equal(themeTrackFor(undefined, third), third)
})

test('there is no theme track without any cover', () => {
  assert.equal(themeTrackFor(bare, undefined), undefined)
})
