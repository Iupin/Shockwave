import type { Track } from '../../../shared/types'

export function formatTime(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '0:00'
  const whole = Math.floor(seconds)
  const m = Math.floor(whole / 60)
  const s = whole % 60
  return `${m}:${s.toString().padStart(2, '0')}`
}

const dateFormat = new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'short', year: 'numeric' })

export function formatDate(iso: string): string {
  const time = Date.parse(iso)
  return Number.isNaN(time) ? '' : dateFormat.format(time)
}

export function songCount(count: number): string {
  return `${count} ${count === 1 ? 'song' : 'songs'}`
}

export function coverUrl(track?: Pick<Track, 'coverId'>): string | undefined {
  return track?.coverId ? `shockwave://cover/${track.coverId}` : undefined
}

export function trackUrl(track: Track): string {
  return `shockwave://track/${track.id}`
}

export function isUnknownAlbum(album: string): boolean {
  const value = album.trim().toLowerCase()
  return !value || value === 'unknown album'
}

export function tracksForAlbum(tracks: Track[], artist: string, album: string): Track[] {
  const artistKey = artist.trim().toLowerCase()
  const albumKey = album.trim().toLowerCase()
  return tracks.filter(
    (track) =>
      track.artist.trim().toLowerCase() === artistKey && track.album.trim().toLowerCase() === albumKey
  )
}

export function isUnknownArtist(artist: string): boolean {
  const value = artist.trim().toLowerCase()
  return !value || value === 'unknown artist'
}

export function tracksForArtist(tracks: Track[], artist: string): Track[] {
  const artistKey = artist.trim().toLowerCase()
  return tracks.filter((track) => track.artist.trim().toLowerCase() === artistKey)
}
