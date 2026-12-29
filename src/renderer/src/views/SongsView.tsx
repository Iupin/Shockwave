import { useMemo, useState } from 'react'
import type { Track } from '../../../shared/types'
import { OptionMenu } from '../components/OptionMenu'
import { SortMenu } from '../components/SortMenu'
import { TrackTable, type TrackActions } from '../components/TrackTable'
import { Icons } from '../icons'
import { songCount } from '../lib/format'
import { filterByGenre, genresOf, loadGenre, matchGenre, saveGenre, sortTracks } from '../sorting'
import { trackSortOptions, useSort } from '../useSort'

export function SongsView({ tracks, actions }: { tracks: Track[]; actions: TrackActions }): JSX.Element {
  const [sort, setSort] = useSort('songs', trackSortOptions, { key: 'addedAt', dir: 'desc' })
  const [storedGenre, setStoredGenre] = useState(() => loadGenre(window.localStorage))
  const genres = useMemo(() => genresOf(tracks), [tracks])
  const genre = matchGenre(genres, storedGenre)
  const shown = useMemo(() => sortTracks(filterByGenre(tracks, genre), sort), [tracks, genre, sort])
  const pickGenre = (next: string | null): void => {
    setStoredGenre(next)
    saveGenre(window.localStorage, next)
  }
  return (
    <>
      <div className="section-head">
        <h2 className="section-title">
          Songs <span className="section-count">{songCount(shown.length)}</span>
        </h2>
        {tracks.length > 0 && (
          <div className="list-tools">
            {genres.length > 0 && (
              <OptionMenu
                options={[{ value: null, label: 'All genres' }, ...genres.map((value) => ({ value, label: value }))]}
                value={genre}
                name={`Genre: ${genre ?? 'All genres'}`}
                onPick={pickGenre}
              >
                <span className="option-label">{genre ?? 'All genres'}</span>
                <Icons.ChevronDown />
              </OptionMenu>
            )}
            <SortMenu options={trackSortOptions} value={sort} onChange={setSort} />
          </div>
        )}
      </div>
      <TrackTable tracks={shown} sort={sort} onSort={setSort} {...actions} />
    </>
  )
}
