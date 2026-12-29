import type { Track } from '../../shared/types'
import { isUnknownAlbum, isUnknownArtist } from './lib/format'

export type SortDir = 'asc' | 'desc'
export type TrackSortKey = 'manual' | 'title' | 'artist' | 'album' | 'addedAt' | 'duration' | 'year'
export type AlbumSortKey = 'name' | 'artist' | 'year' | 'addedAt' | 'count'
export type ArtistSortKey = 'name' | 'count' | 'addedAt'

export interface Sort<K extends string> {
  key: K
  dir: SortDir
}

export interface AlbumEntry {
  artist: string
  album: string
  coverId?: string
  year?: number
  addedAt: string
  count: number
}

export interface ArtistEntry {
  artist: string
  coverId?: string
  addedAt: string
  count: number
}

export interface StorageLike {
  getItem(key: string): string | null
  setItem(key: string, value: string): void
}

type SortValue = string | number | undefined

const GENRE_KEY = 'shockwave.genre.songs'

const collator = new Intl.Collator(undefined, { sensitivity: 'base', numeric: true })

function fold(value: string): string {
  return value.trim().toLowerCase()
}

function albumValue(album: string): SortValue {
  return isUnknownAlbum(album) ? undefined : album.trim()
}

function artistValue(artist: string): SortValue {
  return isUnknownArtist(artist) ? undefined : artist.trim()
}

function dateValue(iso: string): SortValue {
  const time = Date.parse(iso)
  return Number.isNaN(time) ? undefined : time
}

function yearValue(year: number | undefined): number | undefined {
  return year !== undefined && year > 0 ? year : undefined
}

function newest(a: string, b: string): string {
  return (dateValue(b) ?? -Infinity) > (dateValue(a) ?? -Infinity) ? b : a
}

function compareValues(a: string | number, b: string | number): number {
  return typeof a === 'number' && typeof b === 'number' ? a - b : collator.compare(String(a), String(b))
}

function sortBy<T>(items: T[], dir: SortDir, valueOf: (item: T) => SortValue): T[] {
  const sign = dir === 'asc' ? 1 : -1
  return items
    .map((item) => ({ item, value: valueOf(item) }))
    .sort((a, b) => {
      if (a.value === undefined || b.value === undefined) {
        return Number(a.value === undefined) - Number(b.value === undefined)
      }
      return sign * compareValues(a.value, b.value)
    })
    .map(({ item }) => item)
}

function trackValue(track: Track, key: Exclude<TrackSortKey, 'manual'>): SortValue {
  switch (key) {
    case 'title':
      return track.title.trim() || undefined
    case 'artist':
      return artistValue(track.artist)
    case 'album':
      return albumValue(track.album)
    case 'addedAt':
      return dateValue(track.addedAt)
    case 'duration':
      return track.duration || undefined
    case 'year':
      return track.year || undefined
  }
}

function albumEntryValue(entry: AlbumEntry, key: AlbumSortKey): SortValue {
  switch (key) {
    case 'name':
      return albumValue(entry.album)
    case 'artist':
      return artistValue(entry.artist)
    case 'year':
      return entry.year || undefined
    case 'addedAt':
      return dateValue(entry.addedAt)
    case 'count':
      return entry.count
  }
}

function artistEntryValue(entry: ArtistEntry, key: ArtistSortKey): SortValue {
  switch (key) {
    case 'name':
      return artistValue(entry.artist)
    case 'count':
      return entry.count
    case 'addedAt':
      return dateValue(entry.addedAt)
  }
}

export function sortTracks(tracks: Track[], sort: Sort<TrackSortKey>): Track[] {
  const { key, dir } = sort
  if (key === 'manual') return dir === 'asc' ? [...tracks] : [...tracks].reverse()
  return sortBy(tracks, dir, (track) => trackValue(track, key))
}

export function albumsOf(tracks: Track[]): AlbumEntry[] {
  const albums = new Map<string, AlbumEntry>()
  for (const track of tracks) {
    if (isUnknownAlbum(track.album)) continue
    const key = JSON.stringify([fold(track.artist), fold(track.album)])
    const entry = albums.get(key)
    if (entry) {
      entry.count += 1
      entry.addedAt = newest(entry.addedAt, track.addedAt)
      entry.year ??= yearValue(track.year)
      entry.coverId ??= track.coverId
    } else {
      albums.set(key, {
        artist: track.artist.trim(),
        album: track.album.trim(),
        coverId: track.coverId,
        year: yearValue(track.year),
        addedAt: track.addedAt,
        count: 1
      })
    }
  }
  return [...albums.values()]
}

export function sortAlbums(albums: AlbumEntry[], sort: Sort<AlbumSortKey>): AlbumEntry[] {
  return sortBy(albums, sort.dir, (entry) => albumEntryValue(entry, sort.key))
}

export function artistsOf(tracks: Track[]): ArtistEntry[] {
  const artists = new Map<string, ArtistEntry>()
  for (const track of tracks) {
    if (isUnknownArtist(track.artist)) continue
    const key = fold(track.artist)
    const entry = artists.get(key)
    if (entry) {
      entry.count += 1
      entry.addedAt = newest(entry.addedAt, track.addedAt)
      entry.coverId ??= track.coverId
    } else {
      artists.set(key, {
        artist: track.artist.trim(),
        coverId: track.coverId,
        addedAt: track.addedAt,
        count: 1
      })
    }
  }
  return [...artists.values()]
}

export function sortArtists(artists: ArtistEntry[], sort: Sort<ArtistSortKey>): ArtistEntry[] {
  return sortBy(artists, sort.dir, (entry) => artistEntryValue(entry, sort.key))
}

export function genresOf(tracks: Track[]): string[] {
  const genres = new Map<string, string>()
  for (const track of tracks) {
    const genre = track.genre?.trim()
    if (genre && !genres.has(fold(genre))) genres.set(fold(genre), genre)
  }
  return [...genres.values()].sort(collator.compare)
}

export function filterByGenre(tracks: Track[], genre: string | null): Track[] {
  if (genre === null) return tracks
  const wanted = fold(genre)
  return tracks.filter((track) => fold(track.genre ?? '') === wanted)
}

export function matchGenre(genres: string[], wanted: string | null): string | null {
  if (wanted === null) return null
  return genres.find((genre) => fold(genre) === fold(wanted)) ?? null
}

export function nextSortOnHeader<K extends string>(current: Sort<K>, clicked: K): Sort<K> {
  if (current.key === clicked) return { key: clicked, dir: current.dir === 'asc' ? 'desc' : 'asc' }
  const startsDesc = clicked === 'addedAt' || clicked === 'year' || clicked === 'count'
  return { key: clicked, dir: startsDesc ? 'desc' : 'asc' }
}

function sortStorageKey(viewKey: string): string {
  return `shockwave.sort.${viewKey}`
}

export function loadSort<K extends string>(
  storage: StorageLike,
  viewKey: string,
  allowed: readonly K[],
  fallback: Sort<K>
): Sort<K> {
  try {
    const stored = JSON.parse(storage.getItem(sortStorageKey(viewKey)) ?? 'null') as Partial<Sort<string>> | null
    const key = allowed.find((candidate) => candidate === stored?.key)
    const dir = stored?.dir
    if (key === undefined || (dir !== 'asc' && dir !== 'desc')) return fallback
    return { key, dir }
  } catch {
    return fallback
  }
}

// Losing a saved preference is harmless, so a full or blocked storage is ignored.
function write(storage: StorageLike, key: string, value: string): void {
  try {
    storage.setItem(key, value)
  } catch {
    return
  }
}

export function saveSort<K extends string>(storage: StorageLike, viewKey: string, sort: Sort<K>): void {
  write(storage, sortStorageKey(viewKey), JSON.stringify(sort))
}

export function loadGenre(storage: StorageLike): string | null {
  try {
    return storage.getItem(GENRE_KEY) || null
  } catch {
    return null
  }
}

export function saveGenre(storage: StorageLike, genre: string | null): void {
  write(storage, GENRE_KEY, genre ?? '')
}

export function orderedForPlay(shown: Track[], clickedId: string): { queue: Track[]; index: number } {
  return { queue: shown, index: Math.max(0, shown.findIndex((track) => track.id === clickedId)) }
}
