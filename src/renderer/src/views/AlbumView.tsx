import { useMemo } from 'react'
import type { Track } from '../../../shared/types'
import { SortMenu } from '../components/SortMenu'
import { TrackTable, type TrackActions } from '../components/TrackTable'
import { Icons } from '../icons'
import { coverUrl, songCount, tracksForAlbum } from '../lib/format'
import { sortTracks, type TrackSortKey } from '../sorting'
import { trackSortOptions, useSort, type SortOption } from '../useSort'
import type { View } from './view'

const sortOptions: SortOption<TrackSortKey>[] = [{ key: 'manual', label: 'Album order' }, ...trackSortOptions]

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
  const [sort, setSort] = useSort('album', sortOptions, { key: 'manual', dir: 'asc' })
  const albumTracks = useMemo(() => tracksForAlbum(tracks, artist, album), [tracks, artist, album])
  const shown = useMemo(() => sortTracks(albumTracks, sort), [albumTracks, sort])
  const albumCover = albumTracks.find((track) => track.coverId) ?? albumTracks[0]
  return (
    <>
      <div className="playlist-hero">
        <div className="cover-lg">
          {coverUrl(albumCover) ? <img src={coverUrl(albumCover)} alt="" /> : <Icons.Album />}
        </div>
        <div className="hero-text">
          <div className="label">Album</div>
          <h1>{album}</h1>
          <p className="row-sub">
            <button className="album-link" onClick={() => goTo({ kind: 'artist', artist })}>
              {artist}
            </button>
            {' · '}
            {songCount(albumTracks.length)}
          </p>
          {albumTracks.length > 0 && (
            <button
              className="primary"
              style={{ marginTop: 16 }}
              onClick={() => actions.playList(shown, 0)}
            >
              Play
            </button>
          )}
        </div>
        {shown.length > 0 && <SortMenu options={sortOptions} value={sort} onChange={setSort} />}
      </div>
      <TrackTable tracks={shown} sort={sort} onSort={setSort} {...actions} />
    </>
  )
}
