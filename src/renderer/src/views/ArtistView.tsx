import type { Track } from '../../../shared/types'
import { TrackTable, type TrackActions } from '../components/TrackTable'
import { Icons } from '../icons'
import { coverUrl, tracksForArtist } from '../lib/format'

export function ArtistView({
  artist,
  tracks,
  actions
}: {
  artist: string
  tracks: Track[]
  actions: TrackActions
}): JSX.Element {
  const artistTracks = tracksForArtist(tracks, artist)
  const artistCover = artistTracks.find((track) => track.coverId) ?? artistTracks[0]
  return (
    <>
      <div className="playlist-hero">
        <div className="cover-lg">
          {coverUrl(artistCover) ? <img src={coverUrl(artistCover)} alt="" /> : <Icons.Note />}
        </div>
        <div className="hero-text">
          <div className="label">Artist</div>
          <h1>{artist}</h1>
          <p className="row-sub">
            {artistTracks.length} {artistTracks.length === 1 ? 'song' : 'songs'}
          </p>
          {artistTracks.length > 0 && (
            <button
              className="primary"
              style={{ marginTop: 16 }}
              onClick={() => actions.playList(artistTracks, 0)}
            >
              Play
            </button>
          )}
        </div>
      </div>
      <TrackTable tracks={artistTracks} {...actions} />
    </>
  )
}
