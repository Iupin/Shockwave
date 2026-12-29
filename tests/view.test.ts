import { test } from 'node:test'
import assert from 'node:assert/strict'
import { sectionOf } from '../src/renderer/src/views/view'

test('top-level views are their own section', () => {
  assert.equal(sectionOf({ kind: 'home' }), 'home')
  assert.equal(sectionOf({ kind: 'songs' }), 'songs')
  assert.equal(sectionOf({ kind: 'albums' }), 'albums')
  assert.equal(sectionOf({ kind: 'artists' }), 'artists')
})

test('an album page belongs to Albums and an artist page to Artists', () => {
  assert.equal(sectionOf({ kind: 'album', artist: 'Artist', album: 'Album' }), 'albums')
  assert.equal(sectionOf({ kind: 'artist', artist: 'Artist' }), 'artists')
})

test('a playlist page is in the playlist section', () => {
  assert.equal(sectionOf({ kind: 'playlist', id: 'p1' }), 'playlist')
})

test('search has no section', () => {
  assert.equal(sectionOf({ kind: 'search' }), null)
})
