import type { ImportProgress, YoutubeHit } from '../../../shared/types'
import { formatTime } from '../lib/format'

export function YoutubeOffer({
  state,
  hits,
  downloading,
  progress,
  onDownload
}: {
  state: 'idle' | 'loading' | 'missing'
  hits: YoutubeHit[]
  downloading: boolean
  progress: ImportProgress | null
  onDownload: (hit: YoutubeHit) => void
}): JSX.Element {
  if (hits.length === 0 && state === 'missing') {
    return <p className="empty">YouTube didn't return a match. Press Enter to try again.</p>
  }
  if (hits.length === 0) return <p className="empty">Looking on YouTube…</p>
  return (
    <div className="youtube-list">
      <p className="youtube-kicker">Not in your library</p>
      {downloading && progress && (
        <p className="youtube-progress">
          {progress.message}
          {progress.percent != null ? ` ${Math.round(progress.percent)}%` : ''}
        </p>
      )}
      {hits.map((hit) => (
        <div className="youtube-hit" key={hit.id}>
          <img src={`https://i.ytimg.com/vi/${hit.id}/hqdefault.jpg`} alt="" />
          <div>
            <strong>{hit.title}</strong>
            <span>
              {hit.channel}
              {hit.duration > 0 ? ` · ${formatTime(hit.duration)}` : ''}
            </span>
          </div>
          <button className="primary" disabled={downloading} onClick={() => onDownload(hit)}>
            {downloading ? 'Downloading' : 'Download'}
          </button>
        </div>
      ))}
    </div>
  )
}
