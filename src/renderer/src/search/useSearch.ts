import { useEffect, useRef, useState } from 'react'
import type { ImportProgress, Playlist, Track, YoutubeHit } from '../../../shared/types'
import type { View } from '../views/view'

export interface Search {
  query: string
  setQuery(query: string): void
  searchTracks: Track[]
  searchPlaylists: Playlist[]
  youtubeHits: YoutubeHit[]
  youtubeState: 'idle' | 'loading' | 'missing'
  downloadingYoutube: boolean
  downloadYoutube(hit: YoutubeHit): void
  onSearchEnter(): void
}

export function useSearch(
  viewKind: View['kind'],
  tracks: Track[],
  playlists: Playlist[],
  setImportProgress: (progress: ImportProgress | null) => void
): Search {
  const [query, setQuery] = useState('')
  const [searchTracks, setSearchTracks] = useState<Track[]>([])
  const [searchPlaylists, setSearchPlaylists] = useState<Playlist[]>([])
  const [youtubeHits, setYoutubeHits] = useState<YoutubeHit[]>([])
  const [youtubeState, setYoutubeState] = useState<'idle' | 'loading' | 'missing'>('idle')
  const [youtubeAttempt, setYoutubeAttempt] = useState(0)
  const [downloadingYoutube, setDownloadingYoutube] = useState(false)
  const queryRef = useRef('')
  const downloadYoutubeOnResult = useRef(false)
  const youtubeRequest = useRef(0)
  const downloadYoutubeRef = useRef<(hit: YoutubeHit) => void>(() => {})
  queryRef.current = query

  const downloadYoutube = (hit: YoutubeHit): void => {
    if (downloadingYoutube) return
    setDownloadingYoutube(true)
    setImportProgress({ stage: 'start', message: `Downloading ${hit.title}…` })
    void window.shockwave
      .importUrl(hit.url)
      .then(() => setImportProgress(null))
      .catch(() => {})
      .finally(() => setDownloadingYoutube(false))
  }
  downloadYoutubeRef.current = downloadYoutube

  useEffect(() => {
    downloadYoutubeOnResult.current = false
  }, [query])

  useEffect(() => {
    if (viewKind !== 'search') return
    let cancelled = false
    const handle = window.setTimeout(() => {
      void window.shockwave.search(query).then((results) => {
        if (cancelled || queryRef.current !== query) return
        setSearchTracks(results.tracks)
        setSearchPlaylists(results.playlists)
        if (query.trim() && results.tracks.length === 0) return
        setYoutubeHits([])
        setYoutubeState('idle')
      })
    }, 120)
    return () => {
      cancelled = true
      window.clearTimeout(handle)
    }
  }, [query, viewKind, tracks, playlists])

  useEffect(() => {
    if (viewKind !== 'search') return
    const requested = query.trim()
    if (requested.length < 2) {
      setYoutubeHits([])
      setYoutubeState('idle')
      return
    }
    const requestId = ++youtubeRequest.current
    setYoutubeHits([])
    setYoutubeState('loading')
    const handle = window.setTimeout(() => {
      void window.shockwave.search(requested).then((results) => {
        if (youtubeRequest.current !== requestId) return
        setSearchTracks(results.tracks)
        setSearchPlaylists(results.playlists)
        if (results.tracks.length > 0) {
          setYoutubeHits([])
          setYoutubeState('idle')
          return
        }
        void window.shockwave
          .searchYoutube(requested)
          .then((hits) => {
            if (youtubeRequest.current !== requestId) return
            setYoutubeHits(hits)
            setYoutubeState(hits.length > 0 ? 'idle' : 'missing')
            if (hits[0] && downloadYoutubeOnResult.current) {
              downloadYoutubeOnResult.current = false
              downloadYoutubeRef.current(hits[0])
            }
          })
          .catch(() => {
            if (youtubeRequest.current !== requestId) return
            setYoutubeHits([])
            setYoutubeState('missing')
          })
      })
    }, 280)
    return () => {
      window.clearTimeout(handle)
      if (youtubeRequest.current === requestId) youtubeRequest.current += 1
    }
  }, [query, viewKind, youtubeAttempt])

  const onSearchEnter = (): void => {
    if (searchTracks.length > 0) return
    if (youtubeHits[0] && youtubeState !== 'loading') {
      downloadYoutube(youtubeHits[0])
      return
    }
    downloadYoutubeOnResult.current = true
    setYoutubeAttempt((attempt) => attempt + 1)
  }

  return {
    query,
    setQuery,
    searchTracks,
    searchPlaylists,
    youtubeHits,
    youtubeState,
    downloadingYoutube,
    downloadYoutube,
    onSearchEnter
  }
}
