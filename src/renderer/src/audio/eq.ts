import type { StorageLike } from '../sorting'

export interface EqState {
  enabled: boolean
  gains: number[]
}

export interface EqPreset {
  id: string
  label: string
  gains: number[]
}

export const EQ_FREQUENCIES: readonly number[] = [31, 62, 125, 250, 500, 1000, 2000, 4000, 8000, 16000]
export const EQ_RANGE_DB = 12
export const EQ_PEAKING_Q = 1.41
export const EQ_PLOT_PADDING = 14
export const DEFAULT_SAMPLE_RATE = 48000

export const EQ_PRESETS: readonly EqPreset[] = [
  { id: 'flat', label: 'Flat', gains: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0] },
  { id: 'bass', label: 'Bass boost', gains: [6, 5, 4, 2, 0.5, 0, 0, 0, 0, 0] },
  { id: 'treble', label: 'Treble boost', gains: [0, 0, 0, 0, 0, 0.5, 2, 3.5, 5, 6] },
  { id: 'vocal', label: 'Vocal', gains: [-3, -2, -1, 0, 1.5, 3, 3.5, 2.5, 1, 0] },
  { id: 'rock', label: 'Rock', gains: [4, 3.5, 2, 0, -1.5, -1, 1, 2.5, 3.5, 4] },
  { id: 'electronic', label: 'Electronic', gains: [5, 4.5, 2, 0, -1.5, 0, 1, 2, 4, 4.5] },
  { id: 'acoustic', label: 'Acoustic', gains: [2, 2.5, 2, 1, 0.5, 0.5, 1.5, 2, 2.5, 2] }
]

export const FLAT: EqState = flatState()

const EQ_KEY = 'shockwave.eq'
const NORMALISE_KEY = 'shockwave.normalise'
const LOWEST_HZ = 20
const HIGHEST_HZ = 20000

function flatState(): EqState {
  return { enabled: true, gains: EQ_FREQUENCIES.map(() => 0) }
}

export function clampGain(db: number): number {
  if (!Number.isFinite(db)) return 0
  const limited = Math.min(EQ_RANGE_DB, Math.max(-EQ_RANGE_DB, db))
  // Adding 0 turns the -0 that rounding can give into 0.
  return Math.round(limited * 2) / 2 + 0
}

export function normaliseEq(value: unknown): EqState {
  if (typeof value !== 'object' || value === null) return flatState()
  const { enabled, gains } = value as { enabled?: unknown; gains?: unknown }
  if (typeof enabled !== 'boolean' || !Array.isArray(gains)) return flatState()
  if (gains.length !== EQ_FREQUENCIES.length || !gains.every(Number.isFinite)) return flatState()
  return { enabled, gains: gains.map(clampGain) }
}

export function altersSound({ enabled, gains }: EqState): boolean {
  return enabled && gains.some((gain) => gain !== 0)
}

export function presetIdFor(gains: number[]): string {
  const match = EQ_PRESETS.find(
    (preset) => preset.gains.length === gains.length && preset.gains.every((gain, band) => gain === gains[band])
  )
  return match?.id ?? 'custom'
}

// Losing a saved preference is harmless, so a full or blocked storage is ignored.
function write(storage: StorageLike, key: string, value: string): void {
  try {
    storage.setItem(key, value)
  } catch {
    return
  }
}

export function loadEq(storage: StorageLike): EqState {
  try {
    return normaliseEq(JSON.parse(storage.getItem(EQ_KEY) ?? 'null'))
  } catch {
    return flatState()
  }
}

export function saveEq(storage: StorageLike, state: EqState): void {
  write(storage, EQ_KEY, JSON.stringify(state))
}

export function loadNormalise(storage: StorageLike): boolean {
  try {
    return storage.getItem(NORMALISE_KEY) !== 'false'
  } catch {
    return true
  }
}

export function saveNormalise(storage: StorageLike, on: boolean): void {
  write(storage, NORMALISE_KEY, String(on))
}

export function bandType(band: number): 'lowshelf' | 'peaking' | 'highshelf' {
  if (band === 0) return 'lowshelf'
  return band === EQ_FREQUENCIES.length - 1 ? 'highshelf' : 'peaking'
}

// The Web Audio biquad formulas, as [b0, b1, b2, a0, a1, a2].
function coefficients(band: number, gain: number, sampleRate: number): number[] {
  // Web Audio passes sound through unchanged when a filter sits at or above half the sample rate.
  if (EQ_FREQUENCIES[band] >= sampleRate / 2) return [1, 0, 0, 1, 0, 0]
  const amplitude = 10 ** (gain / 40)
  const omega = (2 * Math.PI * EQ_FREQUENCIES[band]) / sampleRate
  const cos = Math.cos(omega)
  const type = bandType(band)
  if (type === 'peaking') {
    const alpha = Math.sin(omega) / (2 * EQ_PEAKING_Q)
    return [1 + alpha * amplitude, -2 * cos, 1 - alpha * amplitude, 1 + alpha / amplitude, -2 * cos, 1 - alpha / amplitude]
  }
  // A high shelf is a low shelf mirrored in frequency. Shelves ignore Q and have a slope of 1.
  const mirror = type === 'lowshelf' ? 1 : -1
  const plus = amplitude + 1
  const minus = amplitude - 1
  const bend = Math.sin(omega) * Math.sqrt(2 * amplitude)
  return [
    amplitude * (plus - mirror * minus * cos + bend),
    2 * amplitude * (mirror * minus - plus * cos),
    amplitude * (plus - mirror * minus * cos - bend),
    plus + mirror * minus * cos + bend,
    -2 * (mirror * minus + plus * cos),
    plus + mirror * minus * cos - bend
  ]
}

function power(c0: number, c1: number, c2: number, omega: number): number {
  const real = c0 + c1 * Math.cos(omega) + c2 * Math.cos(2 * omega)
  const imaginary = c1 * Math.sin(omega) + c2 * Math.sin(2 * omega)
  return real * real + imaginary * imaginary
}

export function responseDb(
  gains: readonly number[],
  frequencies: readonly number[],
  sampleRate = DEFAULT_SAMPLE_RATE
): number[] {
  const filters = gains.map((gain, band) => coefficients(band, gain, sampleRate))
  return frequencies.map((hz) => {
    const omega = (2 * Math.PI * Math.min(hz, sampleRate / 2)) / sampleRate
    return filters.reduce(
      (total, [b0, b1, b2, a0, a1, a2]) =>
        total + 10 * Math.log10(power(b0, b1, b2, omega) / power(a0, a1, a2, omega)),
      0
    )
  })
}

export function xForFrequency(hz: number, width: number): number {
  return (width * Math.log(hz / LOWEST_HZ)) / Math.log(HIGHEST_HZ / LOWEST_HZ)
}

export function yForGain(db: number, height: number): number {
  return EQ_PLOT_PADDING + ((EQ_RANGE_DB - db) / (2 * EQ_RANGE_DB)) * (height - 2 * EQ_PLOT_PADDING)
}

export function gainForY(y: number, height: number): number {
  return clampGain(EQ_RANGE_DB - ((y - EQ_PLOT_PADDING) / (height - 2 * EQ_PLOT_PADDING)) * 2 * EQ_RANGE_DB)
}
