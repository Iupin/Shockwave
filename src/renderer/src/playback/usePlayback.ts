import { useCallback, useEffect, useRef, useState } from 'react'
import type { AppSettings, Track } from '../../../shared/types'
import { trackUrl } from '../lib/format'
import { createClock, type Clock } from './clock'

export interface Playback {
  current: Track | undefined
  queue: Track[]
  queueIndex: number
  playing: boolean
  clock: Pick<Clock, 'get' | 'subscribe'>
  duration: number
  playList(tracks: Track[], index: number): void
  toggle(): void
  next(): void
  previous(): void
  seek(seconds: number): void
  beginSeek(): void
  endSeek(): void
  removeFromQueue(trackId: string): void
}

export function usePlayback(settings: AppSettings, tracks: Track[]): Playback {
  const [queue, setQueue] = useState<Track[]>([])
  const [queueIndex, setQueueIndex] = useState(0)
  const [playing, setPlaying] = useState(false)
  const [clock] = useState(createClock)
  const [duration, setDuration] = useState(0)
  const audioRef = useRef<HTMLAudioElement | null>(null)
  const queueRef = useRef<Track[]>([])
  const queueIndexRef = useRef(0)
  const settingsRef = useRef(settings)
  const seekingRef = useRef(false)
  const playingRef = useRef(false)

  const current: Track | undefined = queue[queueIndex]

  useEffect(() => {
    if (!current) return
    void window.shockwave.getLyrics(current.id).catch(() => {})
  }, [current?.id])

  queueRef.current = queue
  queueIndexRef.current = queueIndex
  settingsRef.current = settings
  playingRef.current = playing

  useEffect(() => {
    setQueue((prev) => {
      if (prev.length === 0) return prev
      const byId = new Map(tracks.map((track) => [track.id, track]))
      const next = prev.map((track) => byId.get(track.id) ?? track)
      return next.every((track, index) => track === prev[index]) ? prev : next
    })
  }, [tracks])

  useEffect(() => {
    const audio = new Audio()
    audio.preload = 'auto'
    audioRef.current = audio
    const onEnded = (): void => {
      const list = queueRef.current
      const index = queueIndexRef.current
      const settings = settingsRef.current
      if (settings.repeat === 'one') {
        audio.currentTime = 0
        void audio.play()
        setPlaying(true)
        return
      }
      let nextIndex = settings.shuffle ? Math.floor(Math.random() * list.length) : index + 1
      if (nextIndex >= list.length) {
        if (settings.repeat === 'all') nextIndex = 0
        else {
          setPlaying(false)
          return
        }
      }
      const next = list[nextIndex]
      if (!next) {
        setPlaying(false)
        return
      }
      queueIndexRef.current = nextIndex
      setQueueIndex(nextIndex)
      audio.src = trackUrl(next)
      clock.set(0)
      setDuration(next.duration || 0)
      void audio.play().then(() => setPlaying(true)).catch(() => setPlaying(false))
    }
    const syncDuration = (): void => {
      if (Number.isFinite(audio.duration) && audio.duration > 0) {
        setDuration(audio.duration)
      }
    }
    audio.addEventListener('timeupdate', () => {
      if (!seekingRef.current) clock.set(audio.currentTime)
    })
    audio.addEventListener('durationchange', syncDuration)
    audio.addEventListener('loadedmetadata', syncDuration)
    audio.addEventListener('ended', onEnded)
    return () => {
      audio.removeEventListener('ended', onEnded)
      audio.pause()
      audio.src = ''
    }
  }, [])

  useEffect(() => {
    const audio = audioRef.current
    if (!audio) return
    audio.volume = settings.volume
  }, [settings.volume])

  const syncPresence = (): void => {
    const track = queueRef.current[queueIndexRef.current]
    const audio = audioRef.current
    if (!track) {
      void window.shockwave.setPresence(null)
      return
    }
    const length =
      audio && Number.isFinite(audio.duration) && audio.duration > 0 ? audio.duration : track.duration
    void window.shockwave.setPresence({
      title: track.title,
      artist: track.artist,
      album: track.album,
      playing: playingRef.current,
      elapsed: audio?.currentTime ?? 0,
      duration: length || 0
    })
  }

  useEffect(() => {
    syncPresence()
  }, [current?.id, current?.title, current?.artist, playing])

  useEffect(() => {
    if (!playing) return
    const timer = window.setInterval(syncPresence, 15000)
    return () => window.clearInterval(timer)
  }, [playing, current?.id])

  const playList = useCallback((tracks: Track[], index: number): void => {
    const audio = audioRef.current
    if (!audio || !tracks[index]) return
    queueRef.current = tracks
    queueIndexRef.current = index
    setQueue(tracks)
    setQueueIndex(index)
    audio.src = trackUrl(tracks[index])
    clock.set(0)
    setDuration(tracks[index].duration || 0)
    void audio.play().then(() => setPlaying(true)).catch(() => setPlaying(false))
  }, [])

  const toggle = (): void => {
    const audio = audioRef.current
    if (!audio) return
    if (!current && tracks[0]) {
      playList(tracks, 0)
      return
    }
    if (playing) {
      audio.pause()
      setPlaying(false)
    } else {
      void audio.play().then(() => setPlaying(true)).catch(() => setPlaying(false))
    }
  }

  const removeFromQueue = (trackId: string): void => {
    const list = queueRef.current
    const index = queueIndexRef.current
    const removedAt = list.findIndex((track) => track.id === trackId)
    const next = list.filter((track) => track.id !== trackId)
    queueRef.current = next
    setQueue(next)
    if (removedAt < 0) return
    const audio = audioRef.current
    if (removedAt < index) {
      const nextIndex = index - 1
      queueIndexRef.current = nextIndex
      setQueueIndex(nextIndex)
      return
    }
    if (removedAt !== index) return
    if (!audio) return
    if (next.length === 0) {
      audio.pause()
      audio.src = ''
      setPlaying(false)
      queueIndexRef.current = 0
      setQueueIndex(0)
      return
    }
    const nextIndex = Math.min(index, next.length - 1)
    playList(next, nextIndex)
  }

  const skip = (delta: number): void => {
    const audio = audioRef.current
    const list = queueRef.current
    const settings = settingsRef.current
    if (!audio || list.length === 0) return
    let nextIndex = queueIndexRef.current + delta
    if (settings.shuffle) {
      nextIndex = Math.floor(Math.random() * list.length)
    } else if (nextIndex < 0) {
      nextIndex = settings.repeat === 'all' ? list.length - 1 : 0
    } else if (nextIndex >= list.length) {
      if (settings.repeat === 'all') nextIndex = 0
      else {
        setPlaying(false)
        return
      }
    }
    const next = list[nextIndex]
    if (!next) return
    queueIndexRef.current = nextIndex
    setQueueIndex(nextIndex)
    audio.src = trackUrl(next)
    clock.set(0)
    setDuration(next.duration || 0)
    void audio.play().then(() => setPlaying(true)).catch(() => setPlaying(false))
  }

  const beginSeek = (): void => {
    seekingRef.current = true
  }

  const endSeek = (): void => {
    seekingRef.current = false
    syncPresence()
  }

  const seek = (seconds: number): void => {
    clock.set(seconds)
    const audio = audioRef.current
    if (audio && Number.isFinite(seconds)) {
      audio.currentTime = seconds
    }
  }

  return {
    current,
    queue,
    queueIndex,
    playing,
    clock,
    duration,
    playList,
    toggle,
    next: () => skip(1),
    previous: () => skip(-1),
    seek,
    beginSeek,
    endSeek,
    removeFromQueue
  }
}
