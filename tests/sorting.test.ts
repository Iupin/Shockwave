import { test } from 'node:test'
import assert from 'node:assert/strict'
import type { Track } from '../src/shared/types'
import {
  albumsOf,
  artistsOf,
  filterByGenre,
  genresOf,
  loadGenre,
  loadSort,
  matchGenre,
  nextSortOnHeader,
  orderedForPlay,
  saveGenre,
  saveSort,
  sortAlbums,
  sortArtists,
  sortTracks,
  type AlbumEntry,
  type AlbumSortKey,
  type ArtistEntry,
  type ArtistSortKey,
  type Sort,
  type SortDir,
  type StorageLike,
  type TrackSortKey
} from '../src/renderer/src/sorting'

const OLD = '2024-01-01T00:00:00.000Z'
const MID = '2025-01-01T00:00:00.000Z'
const NEW = '2026-01-01T00:00:00.000Z'

function track(overrides: Partial<Track> = {}): Track {
  return {
    id: 'id',
    relPath: 'song.mp3',
    title: 'Song',
    artist: 'Artist',
    album: 'Album',
    duration: 100,
    addedAt: OLD,
    size: 1,
    mtimeMs: 1,
    ...overrides
  }
}

function album(overrides: Partial<AlbumEntry> = {}): AlbumEntry {
  return { artist: 'Artist', album: 'Album', addedAt: OLD, count: 1, ...overrides }
}

function artist(overrides: Partial<ArtistEntry> = {}): ArtistEntry {
  return { artist: 'Artist', addedAt: OLD, count: 1, ...overrides }
}

function memoryStorage(initial: Record<string, string> = {}): StorageLike & { data: Map<string, string> } {
  const data = new Map(Object.entries(initial))
  return {
    data,
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => {
      data.set(key, value)
    }
  }
}

const brokenStorage: StorageLike = {
  getItem: () => {
    throw new Error('denied')
  },
  setItem: () => {
    throw new Error('full')
  }
}

function sortedIds(tracks: Track[], key: TrackSortKey, dir: SortDir): string[] {
  return sortTracks(tracks, { key, dir }).map((item) => item.id)
}

function sortedAlbums(albums: AlbumEntry[], key: AlbumSortKey, dir: SortDir): string[] {
  return sortAlbums(albums, { key, dir }).map((item) => item.album)
}

function sortedArtists(artists: ArtistEntry[], key: ArtistSortKey, dir: SortDir): string[] {
  return sortArtists(artists, { key, dir }).map((item) => item.artist)
}

test('title sort ignores case and accents and orders numbers naturally', () => {
  const titles = ['Track 10', 'zebra', 'Fable', 'élan', 'Track 2', 'Elan', 'apple']
  const sorted = sortTracks(
    titles.map((title) => track({ title })),
    { key: 'title', dir: 'asc' }
  ).map((item) => item.title)
  assert.deepEqual(sorted, ['apple', 'élan', 'Elan', 'Fable', 'Track 2', 'Track 10', 'zebra'])
})

const keyCases: { key: Exclude<TrackSortKey, 'manual'>; low: Partial<Track>; mid: Partial<Track>; high: Partial<Track> }[] = [
  { key: 'title', low: { title: 'a' }, mid: { title: 'B' }, high: { title: 'c' } },
  { key: 'artist', low: { artist: 'a' }, mid: { artist: 'B' }, high: { artist: 'c' } },
  { key: 'album', low: { album: 'a' }, mid: { album: 'B' }, high: { album: 'c' } },
  { key: 'addedAt', low: { addedAt: OLD }, mid: { addedAt: MID }, high: { addedAt: NEW } },
  { key: 'duration', low: { duration: 9 }, mid: { duration: 80 }, high: { duration: 700 } },
  { key: 'year', low: { year: 1969 }, mid: { year: 1999 }, high: { year: 2020 } }
]

for (const { key, low, mid, high } of keyCases) {
  test(`tracks sort by ${key} in both directions`, () => {
    const tracks = [track({ id: 'mid', ...mid }), track({ id: 'high', ...high }), track({ id: 'low', ...low })]
    assert.deepEqual(sortedIds(tracks, key, 'asc'), ['low', 'mid', 'high'])
    assert.deepEqual(sortedIds(tracks, key, 'desc'), ['high', 'mid', 'low'])
  })

  test(`tracks tied on ${key} keep input order in both directions`, () => {
    const tracks = [
      track({ id: 'high', ...high }),
      track({ id: 'first', ...mid }),
      track({ id: 'second', ...mid }),
      track({ id: 'third', ...mid }),
      track({ id: 'low', ...low })
    ]
    assert.deepEqual(sortedIds(tracks, key, 'asc'), ['low', 'first', 'second', 'third', 'high'])
    assert.deepEqual(sortedIds(tracks, key, 'desc'), ['high', 'first', 'second', 'third', 'low'])
  })
}

const missingCases: { key: TrackSortKey; missing: Partial<Track>; low: Partial<Track>; high: Partial<Track> }[] = [
  { key: 'title', missing: { title: '' }, low: { title: 'a' }, high: { title: 'z' } },
  { key: 'year', missing: { year: undefined }, low: { year: 1969 }, high: { year: 2020 } },
  { key: 'album', missing: { album: '' }, low: { album: 'a' }, high: { album: 'z' } },
  { key: 'album', missing: { album: 'Unknown Album' }, low: { album: 'a' }, high: { album: 'z' } },
  { key: 'artist', missing: { artist: ' ' }, low: { artist: 'a' }, high: { artist: 'z' } },
  { key: 'artist', missing: { artist: 'Unknown Artist' }, low: { artist: 'a' }, high: { artist: 'z' } },
  { key: 'duration', missing: { duration: 0 }, low: { duration: 9 }, high: { duration: 700 } },
  { key: 'addedAt', missing: { addedAt: '' }, low: { addedAt: OLD }, high: { addedAt: NEW } }
]

for (const { key, missing, low, high } of missingCases) {
  test(`missing ${key} ${JSON.stringify(missing)} sorts last in both directions`, () => {
    const tracks = [
      track({ id: 'missing1', ...missing }),
      track({ id: 'high', ...high }),
      track({ id: 'missing2', ...missing }),
      track({ id: 'low', ...low })
    ]
    assert.deepEqual(sortedIds(tracks, key, 'asc'), ['low', 'high', 'missing1', 'missing2'])
    assert.deepEqual(sortedIds(tracks, key, 'desc'), ['high', 'low', 'missing1', 'missing2'])
  })
}

test('manual sort returns input order and desc reverses it', () => {
  const tracks = [track({ id: 'b' }), track({ id: 'c' }), track({ id: 'a' })]
  assert.deepEqual(sortedIds(tracks, 'manual', 'asc'), ['b', 'c', 'a'])
  assert.deepEqual(sortedIds(tracks, 'manual', 'desc'), ['a', 'c', 'b'])
})

test('sorting returns a new array and leaves the input alone', () => {
  const tracks = [track({ id: 'b', title: 'b' }), track({ id: 'a', title: 'a' })]
  const before = [...tracks]
  for (const key of ['title', 'manual'] as const) {
    for (const dir of ['asc', 'desc'] as const) {
      assert.notEqual(sortTracks(tracks, { key, dir }), tracks)
      assert.deepEqual(tracks, before)
    }
  }
})

test('albumsOf merges names that differ only by case or outer spaces', () => {
  const albums = albumsOf([
    track({ artist: 'Joni', album: 'Blue', addedAt: OLD }),
    track({ artist: 'joni ', album: 'blue', addedAt: NEW, year: 1971, coverId: 'cover1' }),
    track({ artist: 'Joni', album: 'Blue', addedAt: MID, year: 2000, coverId: 'cover2' })
  ])
  assert.deepEqual(albums, [
    { artist: 'Joni', album: 'Blue', coverId: 'cover1', year: 1971, addedAt: NEW, count: 3 }
  ])
})

test('albumsOf keeps the same album name by different artists apart', () => {
  const albums = albumsOf([
    track({ artist: 'Joni', album: 'Blue' }),
    track({ artist: 'Simply Red', album: 'Blue' })
  ])
  assert.deepEqual(
    albums.map((entry) => [entry.artist, entry.count]),
    [
      ['Joni', 1],
      ['Simply Red', 1]
    ]
  )
})

test('albumsOf excludes unknown albums', () => {
  assert.deepEqual(albumsOf([track({ album: '' }), track({ album: '  ' }), track({ album: 'unknown album' })]), [])
})

test('albumsOf takes the first positive year', () => {
  const years = (...values: (number | undefined)[]): (number | undefined)[] =>
    albumsOf(values.map((year) => track({ year }))).map((entry) => entry.year)
  assert.deepEqual(years(0, 1999, 2005), [1999])
  assert.deepEqual(years(undefined, 0, 1999), [1999])
  assert.deepEqual(years(-1, NaN, 1999), [1999])
  assert.deepEqual(years(0, undefined), [undefined])
})

test('albums sort by every key in both directions', () => {
  const albums = [
    album({ album: 'B', artist: 'z', year: 1999, addedAt: NEW, count: 2 }),
    album({ album: 'c', artist: 'X', year: 1969, addedAt: OLD, count: 10 }),
    album({ album: 'a', artist: 'y', year: 2020, addedAt: MID, count: 1 })
  ]
  const ascending: Record<AlbumSortKey, string[]> = {
    name: ['a', 'B', 'c'],
    artist: ['c', 'a', 'B'],
    year: ['c', 'B', 'a'],
    addedAt: ['c', 'a', 'B'],
    count: ['a', 'B', 'c']
  }
  for (const key of Object.keys(ascending) as AlbumSortKey[]) {
    assert.deepEqual(sortedAlbums(albums, key, 'asc'), ascending[key], `${key} asc`)
    assert.deepEqual(sortedAlbums(albums, key, 'desc'), [...ascending[key]].reverse(), `${key} desc`)
  }
})

test('albums without a year or artist sort last in both directions', () => {
  const albums = [
    album({ album: 'none', artist: 'Unknown Artist' }),
    album({ album: 'old', artist: 'a', year: 1969 }),
    album({ album: 'new', artist: 'z', year: 2020 })
  ]
  for (const key of ['year', 'artist'] as const) {
    assert.deepEqual(sortedAlbums(albums, key, 'asc'), ['old', 'new', 'none'])
    assert.deepEqual(sortedAlbums(albums, key, 'desc'), ['new', 'old', 'none'])
  }
})

test('artistsOf groups case-insensitively and excludes unknown artists', () => {
  const artists = artistsOf([
    track({ artist: 'Joni', addedAt: OLD }),
    track({ artist: 'JONI', addedAt: NEW, coverId: 'cover1', album: 'Other' }),
    track({ artist: 'joni', addedAt: MID, coverId: 'cover2' }),
    track({ artist: 'Unknown Artist' }),
    track({ artist: '' })
  ])
  assert.deepEqual(artists, [{ artist: 'Joni', coverId: 'cover1', addedAt: NEW, count: 3 }])
})

test('artists sort by every key in both directions', () => {
  const artists = [
    artist({ artist: 'B', count: 2, addedAt: NEW }),
    artist({ artist: 'c', count: 10, addedAt: OLD }),
    artist({ artist: 'a', count: 1, addedAt: MID })
  ]
  const ascending: Record<ArtistSortKey, string[]> = {
    name: ['a', 'B', 'c'],
    count: ['a', 'B', 'c'],
    addedAt: ['c', 'a', 'B']
  }
  for (const key of Object.keys(ascending) as ArtistSortKey[]) {
    assert.deepEqual(sortedArtists(artists, key, 'asc'), ascending[key], `${key} asc`)
    assert.deepEqual(sortedArtists(artists, key, 'desc'), [...ascending[key]].reverse(), `${key} desc`)
  }
})

test('genresOf trims, dedupes and sorts', () => {
  const tracks = ['Rock', 'rock ', '', undefined, 'Jazz'].map((genre) => track({ genre }))
  assert.deepEqual(genresOf(tracks), ['Jazz', 'Rock'])
})

test('filterByGenre matches without case or outer spaces and null keeps all', () => {
  const tracks = [
    track({ id: 'a', genre: 'rock' }),
    track({ id: 'b', genre: 'Jazz' }),
    track({ id: 'c' }),
    track({ id: 'd', genre: 'Rock ' })
  ]
  assert.deepEqual(
    filterByGenre(tracks, 'ROCK').map((item) => item.id),
    ['a', 'd']
  )
  assert.deepEqual(filterByGenre(tracks, null), tracks)
})

test('matchGenre finds a stored genre without case and drops one that is gone', () => {
  assert.equal(matchGenre(['Jazz', 'Rock'], 'rock '), 'Rock')
  assert.equal(matchGenre(['Jazz'], 'Rock'), null)
  assert.equal(matchGenre(['Jazz'], null), null)
})

test('nextSortOnHeader flips the active key', () => {
  assert.deepEqual(nextSortOnHeader({ key: 'title', dir: 'asc' }, 'title'), { key: 'title', dir: 'desc' })
  assert.deepEqual(nextSortOnHeader({ key: 'year', dir: 'desc' }, 'year'), { key: 'year', dir: 'asc' })
})

test('nextSortOnHeader starts song counts with the most first', () => {
  assert.deepEqual(nextSortOnHeader<AlbumSortKey>({ key: 'name', dir: 'asc' }, 'count'), { key: 'count', dir: 'desc' })
  assert.deepEqual(nextSortOnHeader<ArtistSortKey>({ key: 'count', dir: 'desc' }, 'count'), { key: 'count', dir: 'asc' })
})

test('nextSortOnHeader starts a new key ascending, except dates and years', () => {
  const next = (clicked: TrackSortKey): Sort<TrackSortKey> => nextSortOnHeader({ key: 'title', dir: 'desc' }, clicked)
  for (const key of ['manual', 'artist', 'album', 'duration'] as const) {
    assert.deepEqual(next(key), { key, dir: 'asc' })
  }
  for (const key of ['addedAt', 'year'] as const) {
    assert.deepEqual(next(key), { key, dir: 'desc' })
  }
})

const allowed = ['title', 'year'] as const
const fallback: Sort<'title' | 'year'> = { key: 'title', dir: 'asc' }

test('loadSort falls back on missing or invalid data', () => {
  assert.deepEqual(loadSort(memoryStorage(), 'songs', allowed, fallback), fallback)
  const invalid = [
    'not json',
    '',
    'null',
    '5',
    '[]',
    '{}',
    '{"key":"bogus","dir":"desc"}',
    '{"key":"year","dir":"up"}',
    '{"key":"year"}',
    '{"dir":"desc"}'
  ]
  for (const value of invalid) {
    const storage = memoryStorage({ 'shockwave.sort.songs': value })
    assert.deepEqual(loadSort(storage, 'songs', allowed, fallback), fallback, value)
  }
})

test('saveSort round-trips per view', () => {
  const storage = memoryStorage()
  saveSort(storage, 'songs', { key: 'year', dir: 'desc' })
  assert.deepEqual([...storage.data.keys()], ['shockwave.sort.songs'])
  assert.deepEqual(loadSort(storage, 'songs', allowed, fallback), { key: 'year', dir: 'desc' })
  assert.deepEqual(loadSort(storage, 'albums', allowed, fallback), fallback)
})

test('genre round-trips and null clears it', () => {
  const storage = memoryStorage()
  assert.equal(loadGenre(storage), null)
  saveGenre(storage, 'Jazz')
  assert.deepEqual([...storage.data.keys()], ['shockwave.genre.songs'])
  assert.equal(loadGenre(storage), 'Jazz')
  saveGenre(storage, null)
  assert.equal(loadGenre(storage), null)
})

test('persistence survives storage that throws', () => {
  assert.deepEqual(loadSort(brokenStorage, 'songs', allowed, fallback), fallback)
  assert.doesNotThrow(() => saveSort(brokenStorage, 'songs', fallback))
  assert.equal(loadGenre(brokenStorage), null)
  assert.doesNotThrow(() => saveGenre(brokenStorage, 'Jazz'))
})

test('orderedForPlay queues the shown list at the clicked track', () => {
  const shown = [track({ id: 'c' }), track({ id: 'a' }), track({ id: 'b' })]
  assert.deepEqual(orderedForPlay(shown, 'b'), { queue: shown, index: 2 })
  assert.deepEqual(orderedForPlay(shown, 'gone'), { queue: shown, index: 0 })
})

test('playing from a sorted, filtered list queues what is shown and starts at the clicked row', () => {
  const library = [
    track({ id: 'a', title: 'Delta', genre: 'Rock' }),
    track({ id: 'b', title: 'Alpha', genre: 'Jazz' }),
    track({ id: 'c', title: 'Bravo', genre: 'rock' }),
    track({ id: 'd', title: 'Charlie', genre: 'Rock' })
  ]
  const shown = sortTracks(filterByGenre(library, 'Rock'), { key: 'title', dir: 'asc' })
  const { queue, index } = orderedForPlay(shown, 'd')
  assert.deepEqual(queue.map((item) => item.id), ['c', 'd', 'a'])
  assert.equal(queue[index].id, 'd')
  assert.equal(queue[index + 1].id, 'a')
})
