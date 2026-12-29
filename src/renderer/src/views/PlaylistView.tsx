import type { Playlist, Track } from '../../../shared/types'
import { TrackTable, type TrackActions } from '../components/TrackTable'
import { Icons } from '../icons'
import { songCount } from '../lib/format'
import type { View } from './view'

export function PlaylistView({
  playlist,
  tracks,
  goTo,
  actions
}: {
  playlist: Playlist
  tracks: Track[]
  goTo: (next: View) => void
  actions: TrackActions
}): JSX.Element {
  const playlistTracks = playlist.trackIds
    .map((id) => tracks.find((track) => track.id === id))
    .filter((track): track is Track => Boolean(track))
  return (
    <>
      <div className="playlist-hero">
        <div className="cover-lg">
          {playlist.system === 'liked' ? <Icons.Heart filled /> : <Icons.Playlist />}
        </div>
        <div className="hero-text">
          <div className="label">Playlist</div>
          <h1>{playlist.name}</h1>
          <p className="row-sub">{songCount(playlist.trackIds.length)}</p>
          {playlist.system !== 'liked' && (
            <button
              className="ghost"
              style={{ marginTop: 16 }}
              onClick={() => {
                void window.shockwave.deletePlaylist(playlist.id)
                goTo({ kind: 'songs' })
              }}
            >
              Delete playlist
            </button>
          )}
        </div>
      </div>
      <TrackTable tracks={playlistTracks} {...actions} />
    </>
  )
}
