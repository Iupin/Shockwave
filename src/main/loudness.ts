import { spawn } from 'child_process'
import { constants, setPriority } from 'os'
import type { TrackLoudness } from '../shared/types'

const OUTPUT_TAIL = 16384
const SILENCE_LUFS = -70

export function parseEbur128(stderr: string): TrackLoudness {
  const start = stderr.lastIndexOf('Summary:')
  if (start < 0) return { failed: true }
  const summary = stderr.slice(start)
  const lufs = Number(summary.match(/^\s*I:\s*(\S+)\s+LUFS/m)?.[1] ?? NaN)
  const peak = Number(summary.match(/^\s*Peak:\s*(\S+)\s+dBFS/m)?.[1] ?? NaN)
  if (!Number.isFinite(lufs) || !Number.isFinite(peak) || lufs <= SILENCE_LUFS) return { failed: true }
  return { lufs, peak }
}

export function measureFile(ffmpeg: string, file: string, signal?: AbortSignal): Promise<TrackLoudness> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      resolve({ failed: true })
      return
    }
    const child = spawn(
      ffmpeg,
      ['-hide_banner', '-nostats', '-i', file, '-map', '0:a:0', '-af', 'ebur128=peak=true', '-f', 'null', '-'],
      { windowsHide: true, stdio: ['ignore', 'ignore', 'pipe'] }
    )
    if (child.pid !== undefined) {
      try {
        setPriority(child.pid, constants.priority.PRIORITY_BELOW_NORMAL)
      } catch {
        // Measuring still works at normal priority.
      }
    }
    const abort = (): void => {
      child.kill()
    }
    signal?.addEventListener('abort', abort, { once: true })
    // ebur128 logs ten lines per second of audio; only the summary at the end matters.
    let output = ''
    child.stderr.setEncoding('utf8')
    child.stderr.on('data', (chunk: string) => {
      output = (output + chunk).slice(-OUTPUT_TAIL)
    })
    child.on('error', (error) => {
      if (child.pid !== undefined) return
      signal?.removeEventListener('abort', abort)
      reject(error)
    })
    child.on('close', (code) => {
      signal?.removeEventListener('abort', abort)
      resolve(code === 0 ? parseEbur128(output) : { failed: true })
    })
  })
}
