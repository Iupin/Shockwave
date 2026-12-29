import { altersSound, bandType, DEFAULT_SAMPLE_RATE, EQ_FREQUENCIES, EQ_PEAKING_Q, type EqState } from './eq'
import limiterUrl from './limiter.worklet.ts?worker&url'

export type AudioStatus = 'waiting' | 'ready' | 'failed'

export interface AudioChain {
  readonly available: boolean
  readonly sampleRate: number
  attach(): void
  resume(): void
  setTrackGain(linear: number): void
  setEq(state: EqState): void
  frequencyResponse(frequencies: Float32Array): Float32Array
  dispose(): void
}

const RAMP_SECONDS = 0.03
// The filters keep ringing for a moment after a band has been ramped away.
const BYPASS_DELAY_SECONDS = 0.25

const unavailable: AudioChain = {
  available: false,
  sampleRate: DEFAULT_SAMPLE_RATE,
  attach: () => {},
  resume: () => {},
  setTrackGain: () => {},
  setEq: () => {},
  frequencyResponse: (frequencies) => new Float32Array(frequencies.length),
  dispose: () => {}
}

function createBand(context: AudioContext, frequency: number, band: number): BiquadFilterNode {
  const filter = context.createBiquadFilter()
  filter.type = bandType(band)
  filter.frequency.value = frequency
  filter.Q.value = EQ_PEAKING_Q
  filter.gain.value = 0
  return filter
}

function createLimiterNode(context: AudioContext, active: boolean): AudioWorkletNode {
  return new AudioWorkletNode(context, 'limiter', {
    channelCount: 2,
    channelCountMode: 'explicit',
    outputChannelCount: [2],
    parameterData: { active: active ? 1 : 0 }
  })
}

function buildChain(
  context: AudioContext,
  audio: HTMLAudioElement,
  onStatus: (status: AudioStatus) => void
): AudioChain {
  const trackGain = context.createGain()
  const bands = EQ_FREQUENCIES.map((frequency, band) => createBand(context, frequency, band))
  const filtered = bands.reduce<AudioNode>((from, to) => from.connect(to), trackGain)

  let source: MediaElementAudioSourceNode | null = null
  let limiter: AudioWorkletNode | null = null
  let disposed = false
  let status: AudioStatus = 'waiting'
  let gainBoosts = false
  let eqAlters = false
  let limiting = false

  const setStatus = (next: AudioStatus): void => {
    if (status === next || status === 'failed' || disposed) return
    status = next
    onStatus(next)
  }

  // Attaching cannot be undone, and an element attached to a suspended context is silent. So the
  // element plays directly until the limiter is loaded and the context has run.
  const checkReady = (): void => {
    if (limiter && context.state === 'running') setStatus('ready')
  }

  // Nothing else restarts a context that the system stopped in the middle of a song.
  const recover = (): void => {
    if (!source || audio.paused || context.state === 'running' || context.state === 'closed') return
    void context.resume().catch(() => {})
  }

  const onStateChange = (): void => {
    checkReady()
    recover()
  }

  const onVisibilityChange = (): void => {
    if (document.visibilityState === 'visible') recover()
  }

  // A worklet that has thrown only outputs silence.
  const onLimiterError = (): void => {
    limiter?.disconnect()
    limiter = null
    source?.disconnect()
    source?.connect(context.destination)
    setStatus('failed')
  }

  const load = async (): Promise<void> => {
    await context.audioWorklet.addModule(limiterUrl)
    if (disposed) return
    limiter = createLimiterNode(context, limiting)
    limiter.addEventListener('processorerror', onLimiterError)
    filtered.connect(limiter).connect(context.destination)
    checkReady()
  }

  const ramp = (param: AudioParam, value: number): void => {
    const now = context.currentTime
    param.cancelScheduledValues(now)
    param.setValueAtTime(param.value, now)
    param.linearRampToValueAtTime(value, now + RAMP_SECONDS)
  }

  // Cuts count too: their phase shift can raise peaks. Called before a change is ramped in, and
  // releases the limiter only after it is ramped out.
  const updateLimiting = (): void => {
    const next = gainBoosts || eqAlters
    if (next === limiting) return
    limiting = next
    const active = limiter?.parameters.get('active')
    if (!active) return
    const now = context.currentTime
    active.cancelScheduledValues(now)
    active.setValueAtTime(next ? 1 : 0, next ? now : now + RAMP_SECONDS + BYPASS_DELAY_SECONDS)
  }

  context.addEventListener('statechange', onStateChange)
  document.addEventListener('visibilitychange', onVisibilityChange)
  navigator.mediaDevices?.addEventListener('devicechange', recover)
  load().catch(() => setStatus('failed'))

  return {
    get available() {
      return status === 'ready'
    },
    sampleRate: context.sampleRate,
    attach: () => {
      if (source || status !== 'ready' || context.state !== 'running') return
      try {
        source = context.createMediaElementSource(audio)
        source.connect(trackGain)
      } catch {
        setStatus('failed')
      }
    },
    resume: () => {
      if (context.state !== 'running') void context.resume().catch(() => {})
    },
    setTrackGain: (linear) => {
      gainBoosts = linear > 1
      updateLimiting()
      ramp(trackGain.gain, linear)
    },
    setEq: (state) => {
      eqAlters = altersSound(state)
      updateLimiting()
      bands.forEach((filter, band) => ramp(filter.gain, state.enabled ? state.gains[band] : 0))
    },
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
      disposed = true
      context.removeEventListener('statechange', onStateChange)
      document.removeEventListener('visibilitychange', onVisibilityChange)
      navigator.mediaDevices?.removeEventListener('devicechange', recover)
      source?.disconnect()
      void context.close().catch(() => {})
    }
  }
}

export function createAudioChain(audio: HTMLAudioElement, onStatus: (status: AudioStatus) => void): AudioChain {
  let context: AudioContext | undefined
  try {
    context = new AudioContext({ latencyHint: 'playback' })
    return buildChain(context, audio, onStatus)
  } catch {
    void context?.close().catch(() => {})
    onStatus('failed')
    return unavailable
  }
}
