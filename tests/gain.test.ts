import { test } from 'node:test'
import assert from 'node:assert/strict'
import type { TrackLoudness } from '../src/shared/types'
import { correctionDb, dbToLinear, gainForStart } from '../src/renderer/src/audio/gain'

test('correctionDb moves a song to the target loudness', () => {
  assert.equal(correctionDb({ lufs: -20, peak: -10 }), 6)
  assert.equal(correctionDb({ lufs: -8, peak: -0.5 }), -6)
})

test('correctionDb never boosts the peak above the ceiling', () => {
  assert.equal(correctionDb({ lufs: -24, peak: -3 }), 2)
  assert.equal(correctionDb({ lufs: -20, peak: 0 }), -1)
})

test('correctionDb clamps extreme corrections', () => {
  assert.equal(correctionDb({ lufs: -40, peak: -30 }), 12)
  assert.equal(correctionDb({ lufs: 10, peak: 0 }), -18)
})

test('correctionDb leaves unmeasured and unusable songs alone', () => {
  assert.equal(correctionDb(undefined), 0)
  assert.equal(correctionDb({ failed: true }), 0)
  assert.equal(correctionDb({ lufs: NaN, peak: 0 }), 0)
  assert.equal(correctionDb({ lufs: -20, peak: NaN }), 0)
  assert.equal(correctionDb({ lufs: -Infinity, peak: -Infinity }), 0)
})

test('correctionDb ignores a loudness value that is not an object', () => {
  for (const value of ['loud', 5, true, null, []]) {
    assert.equal(correctionDb(value as unknown as TrackLoudness), 0)
  }
})

test('dbToLinear converts decibels to amplitude', () => {
  assert.equal(dbToLinear(0), 1)
  assert.ok(Math.abs(dbToLinear(6) - 1.9953) < 0.001)
})

test('gainForStart applies the correction only when enabled', () => {
  assert.equal(gainForStart(false, { lufs: -20, peak: -10 }), 1)
  assert.equal(gainForStart(true, { lufs: -20, peak: -10 }), dbToLinear(6))
  assert.equal(gainForStart(true, undefined), 1)
})
