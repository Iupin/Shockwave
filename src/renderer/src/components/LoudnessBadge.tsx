import { loudnessText, useLoudnessProgress } from '../audio/useLoudnessProgress'

export function LoudnessBadge(): JSX.Element | null {
  const progress = useLoudnessProgress()
  if (!progress.running || progress.total === 0) return null
  const text = loudnessText(progress)
  return (
    <div className="loudness-badge" title={text}>
      <span className="spinner" />
      <span className="loudness-text">{text}</span>
    </div>
  )
}
