import { useMemo } from 'react'
import type { Track } from '../../../shared/types'
import { SortMenu } from '../components/SortMenu'
import { TrackTable, type TrackActions } from '../components/TrackTable'
import { Icons } from '../icons'
import { coverUrl, songCount, tracksForArtist } from '../lib/format'
import { sortTracks } from '../sorting'
import { trackSortOptions, useSort } from '../useSort'

export function ArtistView({
  artist,
  tracks,
  actions
}: {
  artist: string
  tracks: Track[]
  actions: TrackActions
}): JSX.Element {
  const [sort, setSort] = useSort('artist', trackSortOptions, { key: 'album', dir: 'asc' })
  const artistTracks = useMemo(() => tracksForArtist(tracks, artist), [tracks, artist])
  const shown = useMemo(() => sortTracks(artistTracks, sort), [artistTracks, sort])
  const artistCover = artistTracks.find((track) => track.coverId) ?? artistTracks[0]
  return (
    <>
      <div className="playlist-hero">
        <div className="cover-lg">
          {coverUrl(artistCover) ? <img src={coverUrl(artistCover)} alt="" /> : <Icons.Artist />}
        </div>
        <div className="hero-text">
          <div className="label">Artist</div>
          <h1>{artist}</h1>
          <p className="row-sub">{songCount(artistTracks.length)}</p>
          {artistTracks.length > 0 && (
            <button
              className="primary"
              style={{ marginTop: 16 }}
              onClick={() => actions.playList(shown, 0)}
            >
              Play
            </button>
          )}
        </div>
        {shown.length > 0 && <SortMenu options={trackSortOptions} value={sort} onChange={setSort} />}
      </div>
      <TrackTable tracks={shown} sort={sort} onSort={setSort} {...actions} />
    </>
  )
}
