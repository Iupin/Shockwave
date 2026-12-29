import { test } from 'node:test'
import assert from 'node:assert/strict'
import { CEILING, createLimiter, processLimiter } from '../src/renderer/src/audio/limiter'

const RATE = 48000
const BLOCK = 128

function run(channels: Float32Array[], active: (frame: number) => boolean = () => true): { out: Float32Array[]; delay: number } {
  const limiter = createLimiter(RATE, channels.length)
  const length = channels[0].length
  const out = channels.map(() => new Float32Array(length))
  for (let start = 0; start < length; start += BLOCK) {
    const cut = (data: Float32Array): Float32Array => data.subarray(start, Math.min(length, start + BLOCK))
    processLimiter(limiter, channels.map(cut), out.map(cut), active(start))
  }
  return { out, delay: limiter.lookahead }
}

function signal(seconds: number, valueAt: (frame: number) => number): Float32Array {
  return Float32Array.from({ length: Math.round(seconds * RATE) }, (_, frame) => valueAt(frame))
}

function peakOf(data: Float32Array): number {
  return data.reduce((peak, value) => Math.max(peak, Math.abs(value)), 0)
}

function noise(): () => number {
  let seed = 1
  return () => {
    seed = (seed * 16807) % 2147483647
    return seed / 1073741823.5 - 1
  }
}

function assertDelayed(out: Float32Array, input: Float32Array, delay: number, from = 0): void {
  for (let frame = Math.max(from, delay); frame < out.length; frame += 1) {
    if (out[frame] !== input[frame - delay]) assert.fail(`frame ${frame}: ${out[frame]} is not ${input[frame - delay]}`)
  }
}

const boost = 10 ** (12 / 20)
const random = noise()
const loudSignals: Record<string, Float32Array> = {
  'a single impulse': signal(0.1, (frame) => (frame === 1000 ? 4 : 0)),
  'impulses at irregular distances': signal(1, (frame) => (frame % 241 === 0 || frame % 1009 === 0 ? (frame % 7) - 3 : 0.1)),
  'a step': signal(0.2, (frame) => (frame < 2000 ? 0 : 3)),
  'full-scale noise bursts': signal(1, (frame) => (frame % 12000 < 3000 ? random() : 0)),
  'noise boosted by 12 dB': signal(1, () => random() * boost),
  'decaying clicks boosted by 12 dB': signal(1, (frame) => Math.exp((-(frame % 12000) / RATE) * 200) * random() * boost),
  'a tone boosted by 12 dB': signal(1, (frame) => Math.sin((2 * Math.PI * 1000 * frame) / RATE) * boost),
  'a rising bass tone': signal(1, (frame) => (Math.sin((2 * Math.PI * 40 * frame) / RATE) * frame) / 10000)
}

for (const [name, input] of Object.entries(loudSignals)) {
  test(`the limiter keeps ${name} at or below the ceiling`, () => {
    assert.ok(peakOf(input) > CEILING)
    const { out } = run([input])
    assert.ok(peakOf(out[0]) <= CEILING, `peak ${peakOf(out[0])}`)
    assert.ok(peakOf(out[0]) > CEILING * 0.9, `peak ${peakOf(out[0])}`)
  })
}

test('the ceiling is -1 dBFS and the lookahead 5 ms', () => {
  assert.ok(Math.abs(20 * Math.log10(CEILING) + 1) < 1e-9)
  assert.equal(createLimiter(RATE, 2).lookahead, 240)
  assert.equal(createLimiter(44100, 2).lookahead, 221)
})

test('a signal below the ceiling passes unchanged apart from the delay', () => {
  const input = signal(0.5, () => random() * 0.89)
  const { out, delay } = run([input])
  assertDelayed(out[0], input, delay)
  assert.equal(peakOf(out[0].subarray(0, delay)), 0)
})

test('the gain is reduced gradually and recovers to exactly 1', () => {
  const input = signal(4, (frame) => (frame === 4800 ? 2 : 0.25))
  const { out, delay } = run([input])
  const gain = (frame: number): number => out[0][frame + delay] / 0.25
  assert.ok(gain(4799) < 0.46)
  assert.ok(gain(4800 + RATE * 0.03) < 0.65)
  assert.ok(gain(4800 + RATE * 0.5) > 0.95)
  let largest = 0
  for (let frame = delay; frame < 4000 + 4800; frame += 1) {
    if (frame === 4800 + delay || frame === 4801 + delay) continue
    if (frame > delay) largest = Math.max(largest, Math.abs(out[0][frame] - out[0][frame - 1]) / 0.25)
  }
  assert.ok(largest < 0.01, `largest gain step ${largest}`)
  assertDelayed(out[0], input, delay, 4800 + RATE * 3)
})

test('both channels get the same gain', () => {
  const left = signal(0.2, (frame) => (frame === 3000 ? 3 : 0.5))
  const right = signal(0.2, () => 0.25)
  const { out } = run([left, right])
  assert.ok(Math.min(...out[1].subarray(300)) < 0.1)
  for (let frame = 300; frame < out[0].length; frame += 1) {
    if (frame === 3240) continue
    assert.ok(Math.abs(out[0][frame] - 2 * out[1][frame]) < 1e-6)
  }
})

test('bypass is a pure delay, also above the ceiling', () => {
  const input = signal(0.5, () => random() * 2)
  const { out, delay } = run([input], () => false)
  assertDelayed(out[0], input, delay)
})

test('switching the bypass never jumps', () => {
  const input = signal(3, () => 1)
  const { out, delay } = run([input], (frame) => frame >= RATE / 2 && frame < RATE)
  let largest = 0
  for (let frame = delay + 1; frame < input.length; frame += 1) {
    largest = Math.max(largest, Math.abs(out[0][frame] - out[0][frame - 1]))
  }
  assert.ok(largest < 0.001, `largest step ${largest}`)
  assert.ok(out[0][RATE - 1] <= CEILING)
  assert.equal(out[0][input.length - 1], 1)
})

test('a missing input channel counts as silence', () => {
  const limiter = createLimiter(RATE, 2)
  const out = [new Float32Array(BLOCK).fill(1), new Float32Array(BLOCK).fill(1)]
  processLimiter(limiter, [], out, true)
  assert.equal(peakOf(out[0]) + peakOf(out[1]), 0)
})
