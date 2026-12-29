import { useCallback, useEffect, useRef, useState } from 'react'
import type { AppSettings, Track } from '../../../shared/types'
import { createAudioChain, type AudioChain, type AudioStatus } from '../audio/chain'
import { DEFAULT_SAMPLE_RATE, type EqState } from '../audio/eq'
import { gainForStart } from '../audio/gain'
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
  audioAvailable: boolean
  audioFailed: boolean
  sampleRate: number
  frequencyResponse(frequencies: Float32Array): Float32Array
}

const PRIORITISED_AHEAD = 5

export function usePlayback(
  settings: AppSettings,
  tracks: Track[],
  { eq, normalise }: { eq: EqState; normalise: boolean }
): Playback {
  const [queue, setQueue] = useState<Track[]>([])
  const [queueIndex, setQueueIndex] = useState(0)
  const [playing, setPlaying] = useState(false)
  const [clock] = useState(createClock)
  const [duration, setDuration] = useState(0)
  const [audioStatus, setAudioStatus] = useState<AudioStatus>('waiting')
  const audioRef = useRef<HTMLAudioElement | null>(null)
  const chainRef = useRef<AudioChain | null>(null)
  const tracksRef = useRef(tracks)
  const normaliseRef = useRef(normalise)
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
  tracksRef.current = tracks
  normaliseRef.current = normalise

  const applyTrackGain = useCallback((track: Track | undefined): void => {
    const latest = tracksRef.current.find((item) => item.id === track?.id) ?? track
    chainRef.current?.setTrackGain(gainForStart(normaliseRef.current, latest?.loudness))
  }, [])

  const beginTrack = useCallback((track: Track | undefined): void => {
    chainRef.current?.attach()
    applyTrackGain(track)
  }, [])

  const startTrack = useCallback((audio: HTMLAudioElement, track: Track): void => {
    audio.src = trackUrl(track)
    beginTrack(track)
    clock.set(0)
    setDuration(track.duration || 0)
    chainRef.current?.resume()
    void audio.play().then(() => setPlaying(true)).catch(() => setPlaying(false))
  }, [])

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
    audio.crossOrigin = 'anonymous'
    audioRef.current = audio
    const chain = createAudioChain(audio, setAudioStatus)
    chainRef.current = chain
    const onEnded = (): void => {
      const list = queueRef.current
      const index = queueIndexRef.current
      const settings = settingsRef.current
      if (settings.repeat === 'one') {
        audio.currentTime = 0
        beginTrack(list[index])
        chain.resume()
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
      startTrack(audio, next)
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
      chain.dispose()
    }
  }, [])

  useEffect(() => {
    chainRef.current?.setEq(eq)
  }, [eq])

  useEffect(() => {
    applyTrackGain(queueRef.current[queueIndexRef.current])
  }, [normalise])

  const unmeasured = queue
    .slice(queueIndex, queueIndex + 1 + PRIORITISED_AHEAD)
    .filter((track) => !track.loudness)
    .map((track) => track.id)
    .join(',')

  useEffect(() => {
    if (unmeasured) void window.shockwave.prioritiseLoudness(unmeasured.split(',')).catch(() => {})
  }, [unmeasured])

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
    startTrack(audio, tracks[index])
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
      // Playing a finished song starts it again from the beginning.
      if (audio.ended) beginTrack(current)
      chainRef.current?.resume()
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
    startTrack(audio, next)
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

  const frequencyResponse = useCallback(
    (frequencies: Float32Array): Float32Array =>
      chainRef.current?.frequencyResponse(frequencies) ?? new Float32Array(frequencies.length),
    []
  )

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
    removeFromQueue,
    audioAvailable: audioStatus === 'ready',
    audioFailed: audioStatus === 'failed',
    sampleRate: chainRef.current?.sampleRate ?? DEFAULT_SAMPLE_RATE,
    frequencyResponse
  }
}
