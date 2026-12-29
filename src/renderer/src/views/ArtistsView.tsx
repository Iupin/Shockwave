import { useMemo } from 'react'
import type { Track } from '../../../shared/types'
import { SortMenu } from '../components/SortMenu'
import { Icons } from '../icons'
import { coverUrl, songCount } from '../lib/format'
import { artistsOf, sortArtists, type ArtistSortKey } from '../sorting'
import { useSort, type SortOption } from '../useSort'
import type { View } from './view'

const artistSortOptions: SortOption<ArtistSortKey>[] = [
  { key: 'name', label: 'Name' },
  { key: 'count', label: 'Songs' },
  { key: 'addedAt', label: 'Date added' }
]

export function ArtistsView({ tracks, goTo }: { tracks: Track[]; goTo: (next: View) => void }): JSX.Element {
  const [sort, setSort] = useSort('artists', artistSortOptions, { key: 'name', dir: 'asc' })
  const artists = useMemo(() => sortArtists(artistsOf(tracks), sort), [tracks, sort])
  return (
    <>
      <div className="section-head">
        <h2 className="section-title">Artists</h2>
        {artists.length > 0 && <SortMenu options={artistSortOptions} value={sort} onChange={setSort} />}
      </div>
      {artists.length === 0 ? (
        <p className="empty">Nothing here yet.</p>
      ) : (
        <div className="grid">
          {artists.map((entry) => (
            <button
              key={entry.artist}
              className="card artist-card"
              onClick={() => goTo({ kind: 'artist', artist: entry.artist })}
            >
              <div className="cover-lg">
                {coverUrl(entry) ? <img src={coverUrl(entry)} alt="" loading="lazy" /> : <Icons.Artist />}
              </div>
              <h3 title={entry.artist}>{entry.artist}</h3>
              <p>{songCount(entry.count)}</p>
            </button>
          ))}
        </div>
      )}
    </>
  )
}
