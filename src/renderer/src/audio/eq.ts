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
