import { useCallback, useState } from 'react'
import { loadSort, saveSort, type Sort, type TrackSortKey } from './sorting'

export interface SortOption<K extends string> {
  key: K
  label: string
}

export const trackSortOptions: SortOption<TrackSortKey>[] = [
  { key: 'title', label: 'Title' },
  { key: 'artist', label: 'Artist' },
  { key: 'album', label: 'Album' },
  { key: 'addedAt', label: 'Date added' },
  { key: 'duration', label: 'Duration' },
  { key: 'year', label: 'Year' }
]

export function useSort<K extends string>(
  viewKey: string,
  options: SortOption<K>[],
  fallback: Sort<K>
): [Sort<K>, (next: Sort<K>) => void] {
  const [sort, setSort] = useState(() =>
    loadSort(window.localStorage, viewKey, options.map((option) => option.key), fallback)
  )
  const change = useCallback(
    (next: Sort<K>): void => {
      setSort(next)
      saveSort(window.localStorage, viewKey, next)
    },
    [viewKey]
  )
  return [sort, change]
}
