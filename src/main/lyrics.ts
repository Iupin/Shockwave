import { existsSync, readdirSync, unlinkSync } from 'fs'
import { join } from 'path'
import { LyricLine, Lyrics, Track } from '../shared/types'
import { fetchJson } from './http'
import { RepositoryLayout, readJson, writeJson } from './repository'

interface LrclibTrack {
  duration?: number
  instrumental?: boolean
  plainLyrics?: string | null
  syncedLyrics?: string | null
}

const inflight = new Map<string, Promise<Lyrics>>()

function cachePath(layout: RepositoryLayout, trackId: string): string {
  const safe = trackId.replace(/[^A-Za-z0-9_-]/g, '')
  return join(layout.lyrics, `${safe || 'track'}.json`)
}

function isLyrics(value: unknown): value is Lyrics {
  if (!value || typeof value !== 'object') return false
  const record = value as Partial<Lyrics>
  return typeof record.synced === 'boolean' && typeof record.instrumental === 'boolean' && typeof record.missing === 'boolean' && Array.isArray(record.lines)
}

export function readCachedLyrics(layout: RepositoryLayout, trackId: string): Lyrics | null {
  const cached = readJson<unknown>(cachePath(layout, trackId), null)
  if (!isLyrics(cached)) return null
  const revision = (cached as { revision?: unknown }).revision
  if (cached.missing && revision !== 2) return null
  return {
    synced: cached.synced,
    instrumental: cached.instrumental,
    missing: cached.missing,
    lines: cached.lines
  }
}

export function deleteLyrics(layout: RepositoryLayout, trackId: string): void {
  const file = cachePath(layout, trackId)
  if (!existsSync(file)) return
  try {
    unlinkSync(file)
  } catch {
    // Lyric cleanup is best-effort.
  }
}

export function pruneLyrics(layout: RepositoryLayout, trackIds: Set<string>): void {
  if (!existsSync(layout.lyrics)) return
  for (const name of readdirSync(layout.lyrics)) {
    if (!name.endsWith('.json')) continue
    const id = name.slice(0, -'.json'.length)
    if (trackIds.has(id)) continue
    try {
      unlinkSync(join(layout.lyrics, name))
    } catch {
      // Lyric cleanup is best-effort.
    }
  }
}

export function loadLyricsCache(layout: RepositoryLayout, trackIds: Set<string>): Record<string, Lyrics> {
  const lyrics: Record<string, Lyrics> = {}
  for (const id of trackIds) {
    const cached = readCachedLyrics(layout, id)
    if (cached) lyrics[id] = cached
  }
  return lyrics
}

export function parseLrc(source: string): LyricLine[] {
  const offsetMatch = source.match(/\[offset:([+-]?\d+)\]/i)
  const offset = offsetMatch ? Number(offsetMatch[1]) / 1000 : 0
  const lines: LyricLine[] = []
  for (const raw of source.split(/\r?\n/)) {
    const stamps = [...raw.matchAll(/\[(\d+):(\d{2})(?:[.:](\d{1,3}))?\]/g)]
    if (stamps.length === 0) continue
    const text = raw.slice(raw.lastIndexOf(']') + 1).trim()
    if (!text) continue
    for (const stamp of stamps) {
      const minutes = Number(stamp[1])
      const seconds = Number(stamp[2])
      const fraction = stamp[3] ? Number(stamp[3]) / 10 ** stamp[3].length : 0
      lines.push({ time: minutes * 60 + seconds + fraction + offset, text })
    }
  }
  lines.sort((a, b) => (a.time ?? 0) - (b.time ?? 0))
  return lines
}

function plainLines(source: string): LyricLine[] {
  return source
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0)
    .map((text) => ({ time: null, text }))
}

function fromRecord(record: LrclibTrack): Lyrics {
  const syncedLines = record.syncedLyrics ? parseLrc(record.syncedLyrics) : []
  if (syncedLines.length > 0) {
    return { synced: true, instrumental: false, missing: false, lines: syncedLines }
  }
  const lines = record.plainLyrics ? plainLines(record.plainLyrics) : []
  if (lines.length > 0) {
    return { synced: false, instrumental: false, missing: false, lines }
  }
  if (record.instrumental) {
    return { synced: false, instrumental: true, missing: false, lines: [] }
  }
  return { synced: false, instrumental: false, missing: true, lines: [] }
}

const MISSING: Lyrics = { synced: false, instrumental: false, missing: true, lines: [] }

function query(track: Track, withDuration: boolean): string {
  const params = new URLSearchParams()
  params.set('track_name', track.title)
  const artist = track.artist.trim().toLowerCase()
  const album = track.album.trim().toLowerCase()
  if (artist && artist !== 'unknown artist') params.set('artist_name', track.artist)
  if (album && album !== 'unknown album') params.set('album_name', track.album)
  if (withDuration && track.duration > 0) params.set('duration', String(Math.round(track.duration)))
  return params.toString()
}

function searchableTitle(title: string): string {
  const cleaned = title
    .replace(/\((?:official\s*)?(?:music\s*)?(?:video|audio|lyric video|lyrics|visuali[sz]er|hd|4k|topic)[^)]*\)/gi, ' ')
    .replace(/\[(?:official\s*)?(?:music\s*)?(?:video|audio|lyric video|lyrics)[^\]]*\]/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim()
  return cleaned || title.trim()
}

function words(value: string): string {
  return value
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
}

function knownArtist(track: Track): string {
  const artist = track.artist.trim()
  if (!artist || artist.toLowerCase() === 'unknown artist') return ''
  return artist
}

function within<T>(promise: Promise<T>, ms: number): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('timed out')), ms)
    promise.then(
      (value) => {
        clearTimeout(timer)
        resolve(value)
      },
      (error) => {
        clearTimeout(timer)
        reject(error)
      }
    )
  })
}

function isCredit(text: string): boolean {
  return /^(作词|作曲|编曲|制作|出品|吉他|贝斯|和声|混音|母带|录音|监制)\s*[:：]/u.test(text)
    || /^(lyrics?|lyricist|composer|composed by|producer|arrangement)\s*[:：]/i.test(text)
}

function pickMatch(results: LrclibTrack[], track: Track): LrclibTrack | null {
  const usable = results.filter((item) => item.syncedLyrics || item.plainLyrics || item.instrumental)
  const close =
    track.duration > 0
      ? usable.filter((item) => Math.abs((item.duration ?? track.duration) - track.duration) <= 5)
      : usable
  const pool = close.length > 0 ? close : usable
  return pool.find((item) => item.syncedLyrics) ?? pool.find((item) => item.plainLyrics) ?? pool[0] ?? null
}

async function fromLrclib(track: Track): Promise<Lyrics | null> {
  const headers = { Accept: 'application/json' }
  try {
    const exact = await fetchJson<LrclibTrack>(`https://lrclib.net/api/get?${query(track, true)}`, headers)
    const lyrics = fromRecord(exact)
    if (!lyrics.missing) return lyrics
  } catch (error) {
    const missing = error instanceof Error && error.message.includes('(404)')
    if (!missing) throw error
  }
  const results = await fetchJson<LrclibTrack[]>(`https://lrclib.net/api/search?${query(track, false)}`, headers)
  const match = pickMatch(Array.isArray(results) ? results : [], track)
  if (!match) return null
  const lyrics = fromRecord(match)
  return lyrics.missing ? null : lyrics
}

interface NeteaseSong {
  id?: number
  name?: string
  duration?: number
  artists?: { name?: string }[]
}

function scoreNetease(song: NeteaseSong, track: Track): number {
  const title = words(track.title)
  const name = words(song.name ?? '')
  if (!title || !name || (name !== title && !name.includes(title) && !title.includes(name))) return 0
  let score = 50
  const artist = words(knownArtist(track))
  const by = words((song.artists ?? []).map((item) => item.name ?? '').join(' '))
  if (artist && by.includes(artist)) score += 40
  if (track.duration > 0 && typeof song.duration === 'number') {
    const delta = Math.abs(song.duration / 1000 - track.duration)
    if (delta <= 3) score += 20
    else if (delta <= 8) score += 8
    else score -= 20
  }
  return score
}

async function fromNetease(track: Track): Promise<Lyrics | null> {
  const artist = knownArtist(track)
  const search = encodeURIComponent(`${artist} ${track.title}`.trim())
  const data = await fetchJson<{ result?: { songs?: NeteaseSong[] } }>(
    `https://music.163.com/api/search/get?s=${search}&type=1&limit=8&offset=0`,
    {
      Accept: 'application/json',
      Referer: 'https://music.163.com/',
      'User-Agent': 'Mozilla/5.0'
    }
  )
  const song = (data.result?.songs ?? [])
    .map((item) => ({ item, score: scoreNetease(item, track) }))
    .filter((entry) => entry.score >= 50 && typeof entry.item.id === 'number')
    .sort((a, b) => b.score - a.score)[0]?.item
  if (!song?.id) return null
  const lyric = await fetchJson<{ nolyric?: boolean; lrc?: { lyric?: string } }>(
    `https://music.163.com/api/song/lyric?id=${song.id}&lv=1&kv=1&tv=-1`,
    {
      Accept: 'application/json',
      Referer: 'https://music.163.com/',
      'User-Agent': 'Mozilla/5.0'
    }
  )
  if (lyric.nolyric || !lyric.lrc?.lyric) return null
  const lines = parseLrc(lyric.lrc.lyric).filter((line) => !isCredit(line.text))
  if (lines.length === 0) return null
  return { synced: true, instrumental: false, missing: false, lines }
}

async function fromLyricsOvh(track: Track): Promise<Lyrics | null> {
  const artist = knownArtist(track)
  if (!artist) return null
  const data = await fetchJson<{ lyrics?: string }>(
    `https://api.lyrics.ovh/v1/${encodeURIComponent(artist)}/${encodeURIComponent(track.title)}`,
    { Accept: 'application/json' }
  )
  const lines = data.lyrics ? plainLines(data.lyrics) : []
  if (lines.length === 0) return null
  return { synced: false, instrumental: false, missing: false, lines }
}

async function fetchLyrics(track: Track): Promise<Lyrics> {
  const lookup = { ...track, title: searchableTitle(track.title) }
  const found: Lyrics[] = []
  let failed = false
  for (const source of [fromLrclib, fromNetease, fromLyricsOvh]) {
    try {
      const lyrics = await within(source(lookup), 12000)
      if (!lyrics) continue
      if (lyrics.synced && lyrics.lines.length > 0) return lyrics
      found.push(lyrics)
    } catch {
      failed = true
    }
  }
  const plain = found.find((item) => item.lines.length > 0)
  if (plain) return plain
  const instrumental = found.find((item) => item.instrumental)
  if (instrumental) return instrumental
  if (failed) throw new Error('Could not look up lyrics')
  return MISSING
}

async function loadOrFetch(layout: RepositoryLayout, track: Track, force: boolean): Promise<Lyrics> {
  if (!force) {
    const cached = readCachedLyrics(layout, track.id)
    if (cached) return cached
  } else {
    deleteLyrics(layout, track.id)
  }
  const lyrics = await fetchLyrics(track)
  writeJson(cachePath(layout, track.id), { ...lyrics, revision: 2 })
  return lyrics
}

export function lyricsFor(layout: RepositoryLayout, track: Track, force = false): Promise<Lyrics> {
  if (!force) {
    const pending = inflight.get(track.id)
    if (pending) return pending
  }
  const job = loadOrFetch(layout, track, force).finally(() => {
    if (inflight.get(track.id) === job) inflight.delete(track.id)
  })
  inflight.set(track.id, job)
  return job
}
