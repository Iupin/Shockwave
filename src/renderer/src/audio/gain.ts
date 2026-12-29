import type { TrackLoudness } from '../../../shared/types'

export const TARGET_LUFS = -14
export const PEAK_CEILING_DB = -1
export const MIN_GAIN_DB = -18
export const MAX_GAIN_DB = 12

export function correctionDb(loudness: TrackLoudness | undefined): number {
  if (typeof loudness !== 'object' || loudness === null || 'failed' in loudness) return 0
  const { lufs, peak } = loudness
  if (!Number.isFinite(lufs) || !Number.isFinite(peak)) return 0
  const wanted = Math.min(TARGET_LUFS - lufs, PEAK_CEILING_DB - peak)
  return Math.min(MAX_GAIN_DB, Math.max(MIN_GAIN_DB, wanted))
}

export function dbToLinear(db: number): number {
  return 10 ** (db / 20)
}

export function gainForStart(enabled: boolean, loudness: TrackLoudness | undefined): number {
  return enabled ? dbToLinear(correctionDb(loudness)) : 1
}
