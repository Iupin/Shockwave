import { EQ_FREQUENCIES, type EqState } from './eq'
import { dbToLinear } from './gain'

export interface AudioChain {
  readonly available: boolean
  resume(): void
  setTrackGain(linear: number): void
  setEq(state: EqState): void
  frequencyResponse(frequencies: Float32Array): Float32Array
  dispose(): void
}

const RAMP_SECONDS = 0.03
const PEAKING_Q = 1.41
const LIMIT_DB = -1
const LIMIT_RATIO = 20
// A compressor node always adds make-up gain: 0.6 of the reduction it gives a full-scale signal.
const MAKEUP_DB = -0.6 * LIMIT_DB * (1 - 1 / LIMIT_RATIO)

const unavailable: AudioChain = {
  available: false,
  resume: () => {},
  setTrackGain: () => {},
  setEq: () => {},
  frequencyResponse: (frequencies) => new Float32Array(frequencies.length),
  dispose: () => {}
}

function filterType(band: number): BiquadFilterType {
  if (band === 0) return 'lowshelf'
  return band === EQ_FREQUENCIES.length - 1 ? 'highshelf' : 'peaking'
}

function createBand(context: AudioContext, frequency: number, band: number): BiquadFilterNode {
  const filter = context.createBiquadFilter()
  filter.type = filterType(band)
  filter.frequency.value = frequency
  filter.Q.value = PEAKING_Q
  filter.gain.value = 0
  return filter
}

function createLimiter(context: AudioContext): DynamicsCompressorNode {
  const limiter = context.createDynamicsCompressor()
  limiter.threshold.value = LIMIT_DB
  limiter.knee.value = 0
  limiter.ratio.value = LIMIT_RATIO
  limiter.attack.value = 0.003
  limiter.release.value = 0.25
  return limiter
}

function buildChain(context: AudioContext, audio: HTMLAudioElement): AudioChain {
  const trackGain = context.createGain()
  const bands = EQ_FREQUENCIES.map((frequency, band) => createBand(context, frequency, band))
  const makeupTrim = context.createGain()
  makeupTrim.gain.value = dbToLinear(-MAKEUP_DB)
  const nodes: AudioNode[] = [trackGain, ...bands, createLimiter(context), makeupTrim, context.destination]
  nodes.reduce((from, to) => from.connect(to))

  let source: MediaElementAudioSourceNode | null = null
  let failed = false

  // Attaching cannot be undone, and an element attached to a suspended context is silent. So the
  // element plays directly until the context runs, and is only switched over while it is paused.
  const attach = (): void => {
    if (source || failed || context.state !== 'running' || !audio.paused) return
    try {
      source = context.createMediaElementSource(audio)
      source.connect(trackGain)
    } catch {
      failed = true
    }
  }

  const ramp = (param: AudioParam, value: number): void => {
    const now = context.currentTime
    param.cancelScheduledValues(now)
    param.setValueAtTime(param.value, now)
    param.linearRampToValueAtTime(value, now + RAMP_SECONDS)
  }

  context.addEventListener('statechange', attach)

  return {
    get available() {
      return !failed
    },
    resume: () => {
      if (context.state !== 'running') void context.resume().catch(() => {})
      attach()
    },
    setTrackGain: (linear) => ramp(trackGain.gain, linear),
    setEq: ({ enabled, gains }) => bands.forEach((filter, band) => ramp(filter.gain, enabled ? gains[band] : 0)),
    frequencyResponse: (frequencies) => {
      const hertz = new Float32Array(frequencies)
      const total = new Float32Array(frequencies.length)
      const magnitude = new Float32Array(frequencies.length)
      const phase = new Float32Array(frequencies.length)
      for (const filter of bands) {
        filter.getFrequencyResponse(hertz, magnitude, phase)
        magnitude.forEach((value, index) => {
          total[index] += 20 * Math.log10(value)
        })
      }
      return total
    },
    dispose: () => {
      context.removeEventListener('statechange', attach)
      source?.disconnect()
      void context.close().catch(() => {})
    }
  }
}

export function createAudioChain(audio: HTMLAudioElement): AudioChain {
  let context: AudioContext | undefined
  try {
    context = new AudioContext({ latencyHint: 'playback' })
    return buildChain(context, audio)
  } catch {
    void context?.close().catch(() => {})
    return unavailable
  }
}
