import { useMemo } from 'react'
import type { Track } from '../../../shared/types'
import { SortMenu } from '../components/SortMenu'
import { Icons } from '../icons'
import { coverUrl, songCount } from '../lib/format'
import { albumsOf, sortAlbums, type AlbumEntry, type AlbumSortKey } from '../sorting'
import { useSort, type SortOption } from '../useSort'
import type { View } from './view'

const albumSortOptions: SortOption<AlbumSortKey>[] = [
  { key: 'name', label: 'Album' },
  { key: 'artist', label: 'Artist' },
  { key: 'year', label: 'Year' },
  { key: 'addedAt', label: 'Date added' },
  { key: 'count', label: 'Songs' }
]

export function AlbumCard({ entry, goTo }: { entry: AlbumEntry; goTo: (next: View) => void }): JSX.Element {
  const { artist, album } = entry
  return (
    <button className="card" onClick={() => goTo({ kind: 'album', artist, album })}>
      <div className="cover-lg">
        {coverUrl(entry) ? <img src={coverUrl(entry)} alt="" loading="lazy" /> : <Icons.Album />}
      </div>
      <h3 title={album}>{album}</h3>
      <p title={artist}>{artist}</p>
      <p>{songCount(entry.count)}</p>
    </button>
  )
}

export function AlbumsView({ tracks, goTo }: { tracks: Track[]; goTo: (next: View) => void }): JSX.Element {
  const [sort, setSort] = useSort('albums', albumSortOptions, { key: 'name', dir: 'asc' })
  const albums = useMemo(() => sortAlbums(albumsOf(tracks), sort), [tracks, sort])
  return (
    <>
      <div className="section-head">
        <h2 className="section-title">Albums</h2>
        {albums.length > 0 && <SortMenu options={albumSortOptions} value={sort} onChange={setSort} />}
      </div>
      {albums.length === 0 ? (
        <p className="empty">Nothing here yet.</p>
      ) : (
        <div className="grid">
          {albums.map((entry) => (
            <AlbumCard key={JSON.stringify([entry.artist, entry.album])} entry={entry} goTo={goTo} />
          ))}
        </div>
      )}
    </>
  )
}
