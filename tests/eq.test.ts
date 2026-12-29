import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  altersSound,
  clampGain,
  EQ_FREQUENCIES,
  EQ_PRESETS,
  EQ_RANGE_DB,
  FLAT,
  loadEq,
  loadNormalise,
  normaliseEq,
  presetIdFor,
  saveEq,
  saveNormalise
} from '../src/renderer/src/audio/eq'
import type { StorageLike } from '../src/renderer/src/sorting'

function memoryStorage(initial: Record<string, string> = {}): StorageLike {
  const data = new Map(Object.entries(initial))
  return {
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => {
      data.set(key, value)
    }
  }
}

const brokenStorage: StorageLike = {
  getItem: () => {
    throw new Error('blocked')
  },
  setItem: () => {
    throw new Error('full')
  }
}

test('the equaliser has the ten standard bands', () => {
  assert.deepEqual(EQ_FREQUENCIES, [31, 62, 125, 250, 500, 1000, 2000, 4000, 8000, 16000])
})

test('every preset fits the bands and the range', () => {
  assert.deepEqual(
    EQ_PRESETS.map((preset) => preset.id),
    ['flat', 'bass', 'treble', 'vocal', 'rock', 'electronic', 'acoustic']
  )
  for (const preset of EQ_PRESETS) {
    assert.equal(preset.gains.length, EQ_FREQUENCIES.length, preset.id)
    assert.ok(preset.gains.every((gain) => Math.abs(gain) <= EQ_RANGE_DB), preset.id)
    assert.deepEqual(preset.gains.map(clampGain), preset.gains, preset.id)
  }
  assert.deepEqual(EQ_PRESETS.find((preset) => preset.id === 'flat')?.gains, Array(10).fill(0))
})

test('clampGain limits to the range and rounds to half a decibel', () => {
  assert.equal(clampGain(20), 12)
  assert.equal(clampGain(-20), -12)
  assert.equal(clampGain(3.3), 3.5)
  assert.equal(clampGain(-0.1), 0)
  assert.equal(clampGain(NaN), 0)
  assert.equal(clampGain(Infinity), 0)
})

test('normaliseEq falls back to flat for invalid values', () => {
  const invalid = [
    null,
    'loud',
    {},
    { enabled: true, gains: [1, 2] },
    { enabled: true, gains: Array(10).fill('x') },
    { enabled: 'no', gains: Array(10).fill(1) }
  ]
  for (const value of invalid) assert.deepEqual(normaliseEq(value), FLAT)
})

test('normaliseEq clamps out-of-range gains and keeps the switch', () => {
  assert.deepEqual(normaliseEq({ enabled: false, gains: Array(10).fill(100) }), {
    enabled: false,
    gains: Array(10).fill(12)
  })
})

test('editing a fallback state does not change FLAT', () => {
  normaliseEq(null).gains[0] = 5
  assert.deepEqual(FLAT, { enabled: true, gains: Array(10).fill(0) })
})

test('presetIdFor recognises presets and edited curves', () => {
  for (const preset of EQ_PRESETS) assert.equal(presetIdFor([...preset.gains]), preset.id)
  assert.equal(presetIdFor([1, 0, 0, 0, 0, 0, 0, 0, 0, 0]), 'custom')
  assert.equal(presetIdFor([]), 'custom')
})

test('equaliser state round-trips through storage', () => {
  const storage = memoryStorage()
  const state = { enabled: false, gains: [6, 5.5, 4, 2, 0, -1, -2.5, 0, 3, 12] }
  saveEq(storage, state)
  assert.deepEqual(loadEq(storage), state)
})

test('loadEq falls back to flat for missing, corrupt or blocked storage', () => {
  assert.deepEqual(loadEq(memoryStorage()), FLAT)
  assert.deepEqual(loadEq(memoryStorage({ 'shockwave.eq': '{oops' })), FLAT)
  assert.deepEqual(loadEq(brokenStorage), FLAT)
})

test('normalisation preference round-trips and defaults to on', () => {
  const storage = memoryStorage()
  assert.equal(loadNormalise(storage), true)
  saveNormalise(storage, false)
  assert.equal(loadNormalise(storage), false)
  saveNormalise(storage, true)
  assert.equal(loadNormalise(storage), true)
  assert.equal(loadNormalise(memoryStorage({ 'shockwave.normalise': '{oops' })), true)
  assert.equal(loadNormalise(brokenStorage), true)
})

test('saving to a full storage does not throw', () => {
  assert.doesNotThrow(() => saveEq(brokenStorage, FLAT))
  assert.doesNotThrow(() => saveNormalise(brokenStorage, false))
})

test('altersSound is true for any enabled band that is not zero', () => {
  const single = (gain: number): number[] => [gain, 0, 0, 0, 0, 0, 0, 0, 0, 0]
  assert.equal(altersSound({ enabled: true, gains: single(-12) }), true)
  assert.equal(altersSound({ enabled: true, gains: single(0.5) }), true)
  assert.equal(altersSound({ enabled: true, gains: single(0) }), false)
  assert.equal(altersSound({ enabled: false, gains: single(12) }), false)
})
