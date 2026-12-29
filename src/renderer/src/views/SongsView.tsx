import type { Track } from '../../../shared/types'
import { TrackTable, type TrackActions } from '../components/TrackTable'

export function SongsView({ tracks, actions }: { tracks: Track[]; actions: TrackActions }): JSX.Element {
  return (
    <>
      <h2 className="section-title">Songs</h2>
      <TrackTable tracks={tracks} {...actions} />
    </>
  )
}
