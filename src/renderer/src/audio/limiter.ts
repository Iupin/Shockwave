export const CEILING = 10 ** (-1 / 20)

const LOOKAHEAD_SECONDS = 0.005
const RELEASE_SECONDS = 0.15
// Just under the ceiling, so that rounding can never put a sample above it.
const TARGET = CEILING * (1 - 1e-6)
const RECOVERED = 1 - 1e-4

export interface Limiter {
  readonly lookahead: number
  readonly release: number
  readonly delays: Float32Array[]
  readonly smoothing: Float64Array
  readonly heldValues: Float64Array
  readonly heldFrames: Float64Array
  frame: number
  heldFirst: number
  heldCount: number
  envelope: number
  sum: number
  unityFrames: number
}

export function createLimiter(sampleRate: number, channels: number): Limiter {
  const lookahead = Math.ceil(sampleRate * LOOKAHEAD_SECONDS)
  const window = lookahead + 1
  return {
    lookahead,
    release: 1 - Math.exp(-1 / (sampleRate * RELEASE_SECONDS)),
    delays: Array.from({ length: channels }, () => new Float32Array(lookahead)),
    smoothing: new Float64Array(window).fill(1),
    heldValues: new Float64Array(window),
    heldFrames: new Float64Array(window),
    frame: 0,
    heldFirst: 0,
    heldCount: 0,
    envelope: 1,
    sum: window,
    unityFrames: window
  }
}

// The lowest gain wanted by any frame in the window, kept as a queue of rising values.
function holdLowest(limiter: Limiter, wanted: number): number {
  const { heldValues, heldFrames, frame } = limiter
  const size = heldValues.length
  if (limiter.heldCount > 0 && heldFrames[limiter.heldFirst] <= frame - size) {
    limiter.heldFirst = (limiter.heldFirst + 1) % size
    limiter.heldCount -= 1
  }
  while (limiter.heldCount > 0 && heldValues[(limiter.heldFirst + limiter.heldCount - 1) % size] >= wanted) {
    limiter.heldCount -= 1
  }
  const slot = (limiter.heldFirst + limiter.heldCount) % size
  heldValues[slot] = wanted
  heldFrames[slot] = frame
  limiter.heldCount += 1
  return heldValues[limiter.heldFirst]
}

// Every gain averaged here is at or below what the frame now leaving the delay needs, because that
// frame was in the window each of them was held over. So the average is low enough for it too.
function smooth(limiter: Limiter, envelope: number): number {
  const { smoothing } = limiter
  const slot = limiter.frame % smoothing.length
  limiter.sum += envelope - smoothing[slot]
  smoothing[slot] = envelope
  // Adding and subtracting for hours would let rounding errors build up.
  if (slot === 0) limiter.sum = smoothing.reduce((total, value) => total + value, 0)
  limiter.unityFrames = envelope === 1 ? limiter.unityFrames + 1 : 0
  return limiter.unityFrames >= smoothing.length ? 1 : limiter.sum / smoothing.length
}

export function processLimiter(
  limiter: Limiter,
  input: Float32Array[],
  output: Float32Array[],
  active: boolean
): void {
  const { delays, lookahead, release } = limiter
  const frames = output[0]?.length ?? 0
  for (let index = 0; index < frames; index += 1) {
    let peak = 0
    for (let channel = 0; channel < delays.length; channel += 1) {
      peak = Math.max(peak, Math.abs(input[channel]?.[index] ?? 0))
    }
    const held = holdLowest(limiter, active && peak > TARGET ? TARGET / peak : 1)
    const released = limiter.envelope + (1 - limiter.envelope) * release
    limiter.envelope = Math.min(held, released > RECOVERED ? 1 : released)
    const gain = smooth(limiter, limiter.envelope)
    const slot = limiter.frame % lookahead
    for (let channel = 0; channel < delays.length; channel += 1) {
      const sample = input[channel]?.[index] ?? 0
      if (output[channel]) output[channel][index] = delays[channel][slot] * gain
      delays[channel][slot] = sample
    }
    limiter.frame += 1
  }
}
