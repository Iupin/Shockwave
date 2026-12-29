import { useEffect, useState } from 'react'
import type { LoudnessProgress } from '../../../shared/types'

const HIDE_DELAY_MS = 1500

export function loudnessText({ done, total }: LoudnessProgress): string {
  return `Analysing loudness ${done} / ${total}`
}

// Measuring stops for a moment around deletes, edits and imports, so `running` only turns false
// here once it has stayed false for a while.
export function useLoudnessProgress(): LoudnessProgress {
  const [progress, setProgress] = useState<LoudnessProgress>({ done: 0, total: 0, running: false, available: true })

  useEffect(() => {
    let timer = 0
    let received = false
    const show = (next: LoudnessProgress): void => {
      received = true
      window.clearTimeout(timer)
      if (next.running || !next.available) {
        setProgress(next)
        return
      }
      setProgress((prev) => ({ ...next, running: prev.running }))
      timer = window.setTimeout(() => setProgress(next), HIDE_DELAY_MS)
    }
    const unsubscribe = window.shockwave.onLoudnessProgress(show)
    void window.shockwave
      .getLoudnessProgress()
      .then((now) => {
        if (!received) show(now)
      })
      .catch(() => {})
    return () => {
      received = true
      window.clearTimeout(timer)
      unsubscribe()
    }
  }, [])

  return progress
}
