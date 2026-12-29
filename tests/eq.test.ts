import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  clampGain,
  altersSound,
  EQ_FREQUENCIES,
  EQ_PLOT_PADDING,
  EQ_PRESETS,
  EQ_RANGE_DB,
  FLAT,
  gainForY,
  loadEq,
  loadNormalise,
  normaliseEq,
  presetIdFor,
  responseDb,
  saveEq,
  saveNormalise,
  xForFrequency,
  yForGain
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

function near(actual: number, expected: number, tolerance: number): void {
  assert.ok(Math.abs(actual - expected) <= tolerance, `${actual} is not within ${tolerance} of ${expected}`)
}

function single(band: number, gain: number): number[] {
  return EQ_FREQUENCIES.map((_, index) => (index === band ? gain : 0))
}

test('altersSound is true for any enabled band that is not zero', () => {
  assert.equal(altersSound({ enabled: true, gains: single(0, -12) }), true)
  assert.equal(altersSound({ enabled: true, gains: single(5, 0.5) }), true)
  assert.equal(altersSound({ enabled: true, gains: single(0, 0) }), false)
  assert.equal(altersSound({ enabled: false, gains: single(5, 12) }), false)
})

test('xForFrequency is logarithmic from 20 Hz to 20 kHz', () => {
  assert.equal(xForFrequency(20, 600), 0)
  near(xForFrequency(20000, 600), 600, 1e-9)
  near(xForFrequency(1000, 600), (600 * Math.log10(50)) / 3, 1e-9)
  near(xForFrequency(200, 600), 200, 1e-9)
})

test('yForGain is linear between the paddings', () => {
  assert.equal(yForGain(12, 220), EQ_PLOT_PADDING)
  assert.equal(yForGain(-12, 220), 220 - EQ_PLOT_PADDING)
  assert.equal(yForGain(0, 220), 110)
  near(yForGain(6, 220), (yForGain(12, 220) + yForGain(0, 220)) / 2, 1e-9)
})

test('gainForY reverses yForGain for every half decibel', () => {
  for (let db = -EQ_RANGE_DB; db <= EQ_RANGE_DB; db += 0.5) assert.equal(gainForY(yForGain(db, 220), 220), db)
})

test('gainForY clamps beyond the edges', () => {
  assert.equal(gainForY(-500, 220), 12)
  assert.equal(gainForY(0, 220), 12)
  assert.equal(gainForY(220, 220), -12)
  assert.equal(gainForY(900, 220), -12)
})

test('the response of a flat curve is zero everywhere', () => {
  for (const db of responseDb(single(0, 0), [20, 31, 1000, 16000, 20000])) near(db, 0, 1e-9)
})

test('a peaking band reaches its gain at its centre and fades three octaves away', () => {
  const [below, centre, above] = responseDb(single(5, 12), [125, 1000, 8000])
  near(centre, 12, 0.01)
  assert.ok(below > 0 && below < 1, String(below))
  assert.ok(above > 0 && above < 1, String(above))
})

test('a shelf gives half its gain at its corner and all of it beyond', () => {
  const [lowCorner, lowFar] = responseDb(single(0, 12), [31, 2])
  near(lowCorner, 6, 0.01)
  near(lowFar, 12, 0.1)
  const [highCorner, highFar, highOther] = responseDb(single(9, 12), [16000, 23900, 1000])
  near(highCorner, 6, 0.01)
  near(highFar, 12, 0.1)
  near(highOther, 0, 0.1)
})

test('cuts mirror boosts and bands add up', () => {
  const frequencies = [25, 31, 90, 400, 1000, 3000, 12000, 19000]
  const gains = [6, -3, 4, 0, 12, -7.5, 2, 1, -5, 8]
  const up = responseDb(gains, frequencies)
  const down = responseDb(gains.map((gain) => -gain), frequencies)
  up.forEach((db, index) => near(down[index], -db, 1e-6))
  const parts = gains.map((gain, band) => responseDb(single(band, gain), frequencies))
  up.forEach((db, index) => near(db, parts.reduce((sum, part) => sum + part[index], 0), 1e-9))
})

test('responseDb follows the sample rate', () => {
  near(responseDb(single(8, 12), [8000], 44100)[0], 12, 0.01)
  assert.notEqual(responseDb(single(8, 12), [14000], 44100)[0], responseDb(single(8, 12), [14000])[0])
})

test('responseDb leaves out bands the sample rate cannot hold', () => {
  near(responseDb(single(9, 12), [16000], 16000)[0], 0, 1e-9)
  near(responseDb(single(8, 12), [4000, 8000], 16000)[1], 0, 1e-9)
  const [nyquist, beyond] = responseDb(single(7, 12), [8000, 20000], 16000)
  assert.equal(beyond, nyquist)
})
