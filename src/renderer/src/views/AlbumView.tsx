import type { Track } from '../../../shared/types'
import { TrackTable, type TrackActions } from '../components/TrackTable'
import { Icons } from '../icons'
import { coverUrl, tracksForAlbum } from '../lib/format'
import type { View } from './view'

export function AlbumView({
  artist,
  album,
  tracks,
  goTo,
  actions
}: {
  artist: string
  album: string
  tracks: Track[]
  goTo: (next: View) => void
  actions: TrackActions
}): JSX.Element {
  const albumTracks = tracksForAlbum(tracks, artist, album)
  const albumCover = albumTracks.find((track) => track.coverId) ?? albumTracks[0]
  return (
    <>
      <div className="playlist-hero">
        <div className="cover-lg">
          {coverUrl(albumCover) ? <img src={coverUrl(albumCover)} alt="" /> : <Icons.Note />}
        </div>
        <div className="hero-text">
          <div className="label">Album</div>
          <h1>{album}</h1>
          <p className="row-sub">
            <button className="album-link" onClick={() => goTo({ kind: 'artist', artist })}>
              {artist}
            </button>
            {' · '}
            {albumTracks.length} {albumTracks.length === 1 ? 'song' : 'songs'}
          </p>
          {albumTracks.length > 0 && (
            <button
              className="primary"
              style={{ marginTop: 16 }}
              onClick={() => actions.playList(albumTracks, 0)}
            >
              Play
            </button>
          )}
        </div>
      </div>
      <TrackTable tracks={albumTracks} {...actions} />
    </>
  )
}
