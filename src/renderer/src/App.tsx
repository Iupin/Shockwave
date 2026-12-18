import { useCallback, useEffect, useMemo, useRef, useState, type MouseEvent } from 'react'
import type { AppState, ImportProgress, Playlist, RepeatMode, Track, YoutubeHit } from '../../shared/types'
import { AftershockInstall } from './AftershockInstall'
import { Changelog } from './Changelog'
import { Icons } from './icons'
import { LyricsPanel } from './LyricsPanel'
import { SyncButton } from './SyncButton'
import { UpdateButton } from './UpdateButton'

type View =
  | { kind: 'home' }
  | { kind: 'search' }
  | { kind: 'library' }
  | { kind: 'playlist'; id: string }
  | { kind: 'album'; artist: string; album: string }
  | { kind: 'artist'; artist: string }

const emptyState: AppState = {
  repositoryPath: null,
  tracks: [],
  playlists: [],
  settings: { volume: 0.8, repeat: 'off', shuffle: false },
  appVersion: '1.6.26',
  discordRichPresence: true,
  aftershockInstalled: false,
  aftershockPromptSeen: false
}

function formatTime(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '0:00'
  const whole = Math.floor(seconds)
  const m = Math.floor(whole / 60)
  const s = whole % 60
  return `${m}:${s.toString().padStart(2, '0')}`
}

function coverUrl(track?: Track): string | undefined {
  return track?.coverId ? `shockwave://cover/${track.coverId}` : undefined
}

function trackUrl(track: Track): string {
  return `shockwave://track/${track.id}`
}

function isUnknownAlbum(album: string): boolean {
  const value = album.trim().toLowerCase()
  return !value || value === 'unknown album'
}

function tracksForAlbum(tracks: Track[], artist: string, album: string): Track[] {
  const artistKey = artist.trim().toLowerCase()
  const albumKey = album.trim().toLowerCase()
  return tracks.filter(
    (track) =>
      track.artist.trim().toLowerCase() === artistKey && track.album.trim().toLowerCase() === albumKey
  )
}

function isUnknownArtist(artist: string): boolean {
  const value = artist.trim().toLowerCase()
  return !value || value === 'unknown artist'
}

function tracksForArtist(tracks: Track[], artist: string): Track[] {
  const artistKey = artist.trim().toLowerCase()
  return tracks.filter((track) => track.artist.trim().toLowerCase() === artistKey)
}

export default function App(): JSX.Element {
  const [state, setState] = useState<AppState>(emptyState)
  const [booting, setBooting] = useState(true)
  const [view, setView] = useState<View>({ kind: 'home' })
  const [history, setHistory] = useState<View[]>([{ kind: 'home' }])
  const [historyIndex, setHistoryIndex] = useState(0)
  const [query, setQuery] = useState('')
  const [searchTracks, setSearchTracks] = useState<Track[]>([])
  const [searchPlaylists, setSearchPlaylists] = useState<Playlist[]>([])
  const [youtubeHits, setYoutubeHits] = useState<YoutubeHit[]>([])
  const [youtubeState, setYoutubeState] = useState<'idle' | 'loading' | 'missing'>('idle')
  const [youtubeAttempt, setYoutubeAttempt] = useState(0)
  const [downloadingYoutube, setDownloadingYoutube] = useState(false)
  const [dragging, setDragging] = useState(false)
  const [urlOpen, setUrlOpen] = useState(false)
  const [urlValue, setUrlValue] = useState('')
  const [createOpen, setCreateOpen] = useState(false)
  const [newPlaylistName, setNewPlaylistName] = useState('')
  const [importProgress, setImportProgress] = useState<ImportProgress | null>(null)
  const [menu, setMenu] = useState<{ x: number; y: number; trackId: string } | null>(null)
  const [pendingDelete, setPendingDelete] = useState<Track | null>(null)
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [lyricsOpen, setLyricsOpen] = useState(false)
  const [pendingEdit, setPendingEdit] = useState<Track | null>(null)
  const [editTitle, setEditTitle] = useState('')
  const [editArtist, setEditArtist] = useState('')
  const [editAlbum, setEditAlbum] = useState('')
  const [editYear, setEditYear] = useState('')
  const [editGenre, setEditGenre] = useState('')

  const [queue, setQueue] = useState<Track[]>([])
  const [queueIndex, setQueueIndex] = useState(0)
  const [playing, setPlaying] = useState(false)
  const [elapsed, setElapsed] = useState(0)
  const [duration, setDuration] = useState(0)
  const audioRef = useRef<HTMLAudioElement | null>(null)
  const queueRef = useRef<Track[]>([])
  const queueIndexRef = useRef(0)
  const settingsRef = useRef(state.settings)
  const seekingRef = useRef(false)
  const playingRef = useRef(false)
  const queryRef = useRef('')
  const downloadYoutubeOnResult = useRef(false)
  const youtubeRequest = useRef(0)
  const downloadYoutubeRef = useRef<(hit: YoutubeHit) => void>(() => {})
  queryRef.current = query

  const current = queue[queueIndex]

  useEffect(() => {
    if (!current) return
    void window.shockwave.getLyrics(current.id).catch(() => {})
  }, [current?.id])
  queueRef.current = queue
  queueIndexRef.current = queueIndex
  settingsRef.current = state.settings
  playingRef.current = playing

  const openMenu = (event: MouseEvent, trackId: string): void => {
    event.preventDefault()
    event.stopPropagation()
    const pad = 8
    const width = 220
    const x = Math.min(event.clientX, window.innerWidth - width - pad)
    const y = Math.min(event.clientY, window.innerHeight - 280)
    setMenu({ x: Math.max(pad, x), y: Math.max(pad, y), trackId })
  }

  const openEdit = (track: Track): void => {
    setPendingEdit(track)
    setEditTitle(track.title)
    setEditArtist(track.artist)
    setEditAlbum(track.album === 'Unknown album' ? '' : track.album)
    setEditYear(track.year ? String(track.year) : '')
    setEditGenre(track.genre ?? '')
    setMenu(null)
  }

  const openAlbum = (track: Track): void => {
    if (isUnknownAlbum(track.album)) return
    goTo({ kind: 'album', artist: track.artist, album: track.album })
  }

  const openArtist = (track: Track): void => {
    if (isUnknownArtist(track.artist)) return
    goTo({ kind: 'artist', artist: track.artist })
  }

  const liked = state.playlists.find((p) => p.id === 'liked')
  const likedSet = useMemo(() => new Set(liked?.trackIds ?? []), [liked])

  const goTo = useCallback(
    (next: View) => {
      setHistory((prev) => {
        const trimmed = prev.slice(0, historyIndex + 1)
        return [...trimmed, next]
      })
      setHistoryIndex((index) => index + 1)
      setView(next)
    },
    [historyIndex]
  )

  const back = (): void => {
    if (historyIndex === 0) return
    const index = historyIndex - 1
    setHistoryIndex(index)
    setView(history[index])
  }

  const forward = (): void => {
    if (historyIndex >= history.length - 1) return
    const index = historyIndex + 1
    setHistoryIndex(index)
    setView(history[index])
  }

  useEffect(() => {
    setQueue((prev) => {
      if (prev.length === 0) return prev
      const next = prev.map((track) => state.tracks.find((item) => item.id === track.id) ?? track)
      return next.every((track, index) => track === prev[index]) ? prev : next
    })
  }, [state.tracks])

  useEffect(() => {
    void window.shockwave
      .getState()
      .then(setState)
      .catch(() => {})
      .finally(() => setBooting(false))
    const offState = window.shockwave.onState(setState)
    const offProgress = window.shockwave.onImportProgress(setImportProgress)
    return () => {
      offState()
      offProgress()
    }
  }, [])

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
    if (view.kind !== 'search') return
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
  }, [query, view.kind, state.tracks, state.playlists])

  useEffect(() => {
    if (view.kind !== 'search') return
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
  }, [query, view.kind, youtubeAttempt])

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
      setElapsed(0)
      setDuration(next.duration || 0)
      void audio.play().then(() => setPlaying(true)).catch(() => setPlaying(false))
    }
    const syncDuration = (): void => {
      if (Number.isFinite(audio.duration) && audio.duration > 0) {
        setDuration(audio.duration)
      }
    }
    audio.addEventListener('timeupdate', () => {
      if (!seekingRef.current) setElapsed(audio.currentTime)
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
    audio.volume = state.settings.volume
  }, [state.settings.volume])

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

  const playList = (tracks: Track[], index: number): void => {
    const audio = audioRef.current
    if (!audio || !tracks[index]) return
    queueRef.current = tracks
    queueIndexRef.current = index
    setQueue(tracks)
    setQueueIndex(index)
    audio.src = trackUrl(tracks[index])
    setElapsed(0)
    setDuration(tracks[index].duration || 0)
    void audio.play().then(() => setPlaying(true)).catch(() => setPlaying(false))
  }

  const togglePlay = (): void => {
    const audio = audioRef.current
    if (!audio) return
    if (!current && state.tracks[0]) {
      playList(state.tracks, 0)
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
    setElapsed(0)
    setDuration(next.duration || 0)
    void audio.play().then(() => setPlaying(true)).catch(() => setPlaying(false))
  }

  const updateSettings = (patch: Partial<AppState['settings']>): void => {
    const settings = { ...state.settings, ...patch }
    setState((prev) => ({ ...prev, settings }))
    void window.shockwave.saveSettings(settings)
  }

  const onDropFiles = async (files: FileList | File[]): Promise<void> => {
    const paths = Array.from(files)
      .map((file) => window.shockwave.getPathForFile(file))
      .filter(Boolean)
    if (paths.length) {
      await window.shockwave.importFiles(paths)
    }
  }

  useEffect(() => {
    const onDragOver = (event: DragEvent): void => {
      event.preventDefault()
      setDragging(true)
    }
    const onDragLeave = (event: DragEvent): void => {
      if (event.relatedTarget === null) setDragging(false)
    }
    const onDrop = (event: DragEvent): void => {
      event.preventDefault()
      setDragging(false)
      if (event.dataTransfer?.files?.length) {
        void onDropFiles(event.dataTransfer.files)
      }
    }
    window.addEventListener('dragover', onDragOver)
    window.addEventListener('dragleave', onDragLeave)
    window.addEventListener('drop', onDrop)
    return () => {
      window.removeEventListener('dragover', onDragOver)
      window.removeEventListener('dragleave', onDragLeave)
      window.removeEventListener('drop', onDrop)
    }
  }, [])

  if (booting) {
    return (
      <div className="setup">
        <div className="setup-card">
          <Icons.Logo />
          <h1>Shockwave</h1>
          <p>Opening your library…</p>
        </div>
      </div>
    )
  }

  if (!state.repositoryPath) {
    return (
      <div className="setup">
        <Changelog />
        <div className="setup-card">
          <Icons.Logo />
          <h1>Shockwave</h1>
          <p>
            Choose a repository folder on this PC. Shockwave will keep your music, playlists, and
            settings there, and the search bar will look through that folder.
          </p>
          <ul>
            <li>Music files live in a music folder inside the repository</li>
            <li>Playlists and library metadata are stored next to your files</li>
            <li>You can drag audio in later, or import audio from a video URL</li>
          </ul>
          <button className="primary" onClick={() => void window.shockwave.chooseRepository().then(setState)}>
            Choose repository
          </button>
          <button className="ghost" style={{ marginLeft: 8 }} onClick={() => setSettingsOpen(true)}>
            Settings
          </button>
        </div>
        <SettingsModal
          open={settingsOpen}
          enabled={state.discordRichPresence}
          canReinstall={state.aftershockInstalled}
          onClose={() => setSettingsOpen(false)}
          onToggle={async (value) => {
            await window.shockwave.setDiscordEnabled(value)
            setState((prev) => ({ ...prev, discordRichPresence: value }))
          }}
          onInstalled={() => setState((prev) => ({ ...prev, aftershockInstalled: true }))}
        />
      </div>
    )
  }

  const playlistView =
    view.kind === 'playlist' ? state.playlists.find((item) => item.id === view.id) : undefined
  const playlistTracks = playlistView
    ? playlistView.trackIds
        .map((id) => state.tracks.find((track) => track.id === id))
        .filter((track): track is Track => Boolean(track))
    : []

  const albumTracks =
    view.kind === 'album' ? tracksForAlbum(state.tracks, view.artist, view.album) : []
  const albumCover = albumTracks.find((track) => track.coverId) ?? albumTracks[0]
  const artistTracks = view.kind === 'artist' ? tracksForArtist(state.tracks, view.artist) : []
  const artistCover = artistTracks.find((track) => track.coverId) ?? artistTracks[0]

  const homeRecent = state.tracks.slice(0, 12)
  const hour = new Date().getHours()
  const greeting = hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening'

  return (
    <div className="app" onClick={() => setMenu(null)}>
      <Changelog />
      <div className="drag-region">SHOCKWAVE</div>
      <div className="shell">
        <aside className="sidebar">
          <div className="brand">
            <Icons.Logo />
            Shockwave
          </div>
          <button
            className={`nav-btn ${view.kind === 'home' ? 'active' : ''}`}
            onClick={() => goTo({ kind: 'home' })}
          >
            <Icons.Home /> Home
          </button>
          <button
            className={`nav-btn ${view.kind === 'search' ? 'active' : ''}`}
            onClick={() => goTo({ kind: 'search' })}
          >
            <Icons.Search /> Search
          </button>
          <button
            className={`nav-btn ${view.kind === 'library' ? 'active' : ''}`}
            onClick={() => goTo({ kind: 'library' })}
          >
            <Icons.Library /> Your Library
          </button>
          <div className="library-head">
            Playlists
            <button className="icon-btn" title="Create playlist" onClick={() => setCreateOpen(true)}>
              <Icons.Plus />
            </button>
          </div>
          <div className="playlist-list">
            {state.playlists.map((playlist) => (
              <button
                key={playlist.id}
                className={`playlist-btn ${view.kind === 'playlist' && view.id === playlist.id ? 'active' : ''}`}
                onClick={() => goTo({ kind: 'playlist', id: playlist.id })}
              >
                <div className="cover-sm">
                  {playlist.system === 'liked' ? <Icons.Heart filled /> : <Icons.Playlist />}
                </div>
                <div className="meta">
                  <span>{playlist.name}</span>
                  <small>Playlist · {playlist.trackIds.length} songs</small>
                </div>
              </button>
            ))}
          </div>
        </aside>

        <section className="main">
          <div className="topbar">
            <div className="history">
              <button className="round" onClick={back} disabled={historyIndex === 0}>
                <Icons.ChevronLeft />
              </button>
              <button
                className="round"
                onClick={forward}
                disabled={historyIndex >= history.length - 1}
              >
                <Icons.ChevronRight />
              </button>
            </div>
            <div className="search-wrap">
              <label className="search-box">
                <Icons.Search />
                <input
                  placeholder="What do you want to play?"
                  value={query}
                  onChange={(event) => {
                    setQuery(event.target.value)
                    if (view.kind !== 'search') goTo({ kind: 'search' })
                  }}
                  onFocus={() => {
                    if (view.kind !== 'search') goTo({ kind: 'search' })
                  }}
                  onKeyDown={(event) => {
                    if (event.key !== 'Enter' || searchTracks.length > 0) return
                    if (youtubeHits[0] && youtubeState !== 'loading') {
                      downloadYoutube(youtubeHits[0])
                      return
                    }
                    downloadYoutubeOnResult.current = true
                    setYoutubeAttempt((attempt) => attempt + 1)
                  }}
                />
              </label>
              <button className="import-btn" onClick={() => setUrlOpen(true)}>
                Import URL
              </button>
            </div>
            <button className="round" title="Settings" onClick={() => setSettingsOpen(true)}>
              <Icons.Gear />
            </button>
            <UpdateButton version={state.appVersion} />
            <button className="repo-chip" onClick={() => void window.shockwave.openRepository()}>
              {state.repositoryPath}
            </button>
          </div>

          <div className="content">
            {view.kind === 'home' && (
              <>
                <div className="hero">
                  <h1>{greeting}</h1>
                </div>
                <h2 className="section-title">Recently added</h2>
                {homeRecent.length === 0 ? (
                  <p className="empty">
                    Your repository is empty. Drag audio files here or import a video URL.
                  </p>
                ) : (
                  <div className="grid">
                    {homeRecent.map((track, index) => (
                      <button
                        key={track.id}
                        className="card"
                        onClick={() => playList(state.tracks, index)}
                        onContextMenu={(event) => openMenu(event, track.id)}
                      >
                        <div className="cover-lg">
                          {coverUrl(track) ? <img src={coverUrl(track)} alt="" /> : <Icons.Note />}
                          <span className="play-fab">
                            <Icons.Play />
                          </span>
                        </div>
                        <h3>{track.title}</h3>
                        {isUnknownArtist(track.artist) ? (
                          <p>{track.artist}</p>
                        ) : (
                          <span
                            className="album-link"
                            onClick={(event) => {
                              event.stopPropagation()
                              openArtist(track)
                            }}
                          >
                            {track.artist}
                          </span>
                        )}
                      </button>
                    ))}
                  </div>
                )}
                <h2 className="section-title" style={{ marginTop: 32 }}>
                  Playlists
                </h2>
                <div className="grid">
                  {state.playlists.map((playlist) => (
                    <button
                      key={playlist.id}
                      className="card"
                      onClick={() => goTo({ kind: 'playlist', id: playlist.id })}
                    >
                      <div className="cover-lg">
                        {playlist.system === 'liked' ? <Icons.Heart filled /> : <Icons.Playlist />}
                      </div>
                      <h3>{playlist.name}</h3>
                      <p>{playlist.trackIds.length} songs</p>
                    </button>
                  ))}
                </div>
              </>
            )}

            {view.kind === 'search' && (
              <>
                <h2 className="section-title">{query ? `Results for “${query}”` : 'Search your repository'}</h2>
                {searchPlaylists.length > 0 && (
                  <>
                    <h3 className="section-title">Playlists</h3>
                    <div className="grid">
                      {searchPlaylists.map((playlist) => (
                        <button
                          key={playlist.id}
                          className="card"
                          onClick={() => goTo({ kind: 'playlist', id: playlist.id })}
                        >
                          <div className="cover-lg">
                            <Icons.Playlist />
                          </div>
                          <h3>{playlist.name}</h3>
                          <p>Playlist</p>
                        </button>
                      ))}
                    </div>
                  </>
                )}
                {query.trim() && searchTracks.length === 0 && (
                  <YoutubeOffer
                    state={youtubeState}
                    hits={youtubeHits}
                    downloading={downloadingYoutube}
                    progress={importProgress}
                    onDownload={downloadYoutube}
                  />
                )}
                {searchTracks.length > 0 && (
                  <TrackTable
                    tracks={searchTracks}
                    currentId={current?.id}
                    likedSet={likedSet}
                    playList={playList}
                    onLike={(id) => void window.shockwave.toggleLike(id)}
                    onMenu={openMenu}
                    onEdit={openEdit}
                    onDelete={setPendingDelete}
                    onAlbum={openAlbum}
                    onArtist={openArtist}
                  />
                )}
              </>
            )}

            {view.kind === 'library' && (
              <>
                <h2 className="section-title">Your Library</h2>
                <TrackTable
                  tracks={state.tracks}
                  currentId={current?.id}
                  likedSet={likedSet}
                  playList={playList}
                  onLike={(id) => void window.shockwave.toggleLike(id)}
                  onMenu={openMenu}
                  onEdit={openEdit}
                  onDelete={setPendingDelete}
                  onAlbum={openAlbum}
                  onArtist={openArtist}
                />
              </>
            )}

            {view.kind === 'playlist' && playlistView && (
              <>
                <div className="playlist-hero">
                  <div className="cover-lg">
                    {playlistView.system === 'liked' ? <Icons.Heart filled /> : <Icons.Playlist />}
                  </div>
                  <div>
                    <div className="label">Playlist</div>
                    <h1>{playlistView.name}</h1>
                    <p className="row-sub">{playlistView.trackIds.length} songs</p>
                    {playlistView.system !== 'liked' && (
                      <button
                        className="ghost"
                        style={{ marginTop: 16 }}
                        onClick={() => {
                          void window.shockwave.deletePlaylist(playlistView.id)
                          goTo({ kind: 'library' })
                        }}
                      >
                        Delete playlist
                      </button>
                    )}
                  </div>
                </div>
                <TrackTable
                  tracks={playlistTracks}
                  currentId={current?.id}
                  likedSet={likedSet}
                  playList={playList}
                  onLike={(id) => void window.shockwave.toggleLike(id)}
                  onMenu={openMenu}
                  onEdit={openEdit}
                  onDelete={setPendingDelete}
                  onAlbum={openAlbum}
                  onArtist={openArtist}
                />
              </>
            )}

            {view.kind === 'album' && (
              <>
                <div className="playlist-hero">
                  <div className="cover-lg">
                    {coverUrl(albumCover) ? <img src={coverUrl(albumCover)} alt="" /> : <Icons.Note />}
                  </div>
                  <div>
                    <div className="label">Album</div>
                    <h1>{view.album}</h1>
                    <p className="row-sub">
                      <button className="album-link" onClick={() => goTo({ kind: 'artist', artist: view.artist })}>
                        {view.artist}
                      </button>
                      {' · '}
                      {albumTracks.length} {albumTracks.length === 1 ? 'song' : 'songs'}
                    </p>
                    {albumTracks.length > 0 && (
                      <button
                        className="primary"
                        style={{ marginTop: 16 }}
                        onClick={() => playList(albumTracks, 0)}
                      >
                        Play
                      </button>
                    )}
                  </div>
                </div>
                <TrackTable
                  tracks={albumTracks}
                  currentId={current?.id}
                  likedSet={likedSet}
                  playList={playList}
                  onLike={(id) => void window.shockwave.toggleLike(id)}
                  onMenu={openMenu}
                  onEdit={openEdit}
                  onDelete={setPendingDelete}
                  onAlbum={openAlbum}
                  onArtist={openArtist}
                />
              </>
            )}

            {view.kind === 'artist' && (
              <>
                <div className="playlist-hero">
                  <div className="cover-lg">
                    {coverUrl(artistCover) ? <img src={coverUrl(artistCover)} alt="" /> : <Icons.Note />}
                  </div>
                  <div>
                    <div className="label">Artist</div>
                    <h1>{view.artist}</h1>
                    <p className="row-sub">
                      {artistTracks.length} {artistTracks.length === 1 ? 'song' : 'songs'}
                    </p>
                    {artistTracks.length > 0 && (
                      <button
                        className="primary"
                        style={{ marginTop: 16 }}
                        onClick={() => playList(artistTracks, 0)}
                      >
                        Play
                      </button>
                    )}
                  </div>
                </div>
                <TrackTable
                  tracks={artistTracks}
                  currentId={current?.id}
                  likedSet={likedSet}
                  playList={playList}
                  onLike={(id) => void window.shockwave.toggleLike(id)}
                  onMenu={openMenu}
                  onEdit={openEdit}
                  onDelete={setPendingDelete}
                  onAlbum={openAlbum}
                  onArtist={openArtist}
                />
              </>
            )}
          </div>
        </section>
      </div>

      <footer className={lyricsOpen ? 'player over-lyrics' : 'player'}>
        <div className="now">
          <div className="cover-sm">
            {coverUrl(current) ? <img src={coverUrl(current)} alt="" /> : <Icons.Note />}
          </div>
          <div>
            <strong>{current?.title ?? 'Nothing playing'}</strong>
            {current && !isUnknownArtist(current.artist) ? (
              <button className="album-link" onClick={() => openArtist(current)}>
                {current.artist}
              </button>
            ) : (
              <span>{current?.artist ?? 'Choose a track from your repository'}</span>
            )}
            {current && !isUnknownAlbum(current.album) && (
              <button className="album-link" onClick={() => openAlbum(current)}>
                {current.album}
              </button>
            )}
          </div>
          {current && (
            <button
              className={`heart ${likedSet.has(current.id) ? 'liked' : ''}`}
              onClick={() => void window.shockwave.toggleLike(current.id)}
            >
              <Icons.Heart filled={likedSet.has(current.id)} />
            </button>
          )}
          <button
            className={`player-icon ${lyricsOpen ? 'on' : ''}`}
            title="Lyrics"
            disabled={!current}
            onClick={() => setLyricsOpen((open) => !open)}
          >
            <Icons.Lyrics />
          </button>
        </div>
        <div className="controls">
          <div className="control-row">
            <button
              className={state.settings.shuffle ? 'on' : ''}
              onClick={() => updateSettings({ shuffle: !state.settings.shuffle })}
              title="Shuffle"
            >
              <Icons.Shuffle />
            </button>
            <button onClick={() => skip(-1)} title="Previous">
              <Icons.Prev />
            </button>
            <button className="play-main" onClick={togglePlay} title={playing ? 'Pause' : 'Play'}>
              {playing ? <Icons.Pause /> : <Icons.Play />}
            </button>
            <button onClick={() => skip(1)} title="Next">
              <Icons.Next />
            </button>
            <button
              className={state.settings.repeat !== 'off' ? 'on' : ''}
              onClick={() => {
                const order: RepeatMode[] = ['off', 'all', 'one']
                const next = order[(order.indexOf(state.settings.repeat) + 1) % order.length]
                updateSettings({ repeat: next })
              }}
              title={
                state.settings.repeat === 'one'
                  ? 'Repeat song'
                  : state.settings.repeat === 'all'
                    ? 'Repeat playlist'
                    : 'Repeat'
              }
            >
              {state.settings.repeat === 'one' ? <Icons.RepeatOne /> : <Icons.Repeat />}
            </button>
          </div>
          <div className="seek">
            <span className="time">{formatTime(elapsed)}</span>
            <input
              type="range"
              min={0}
              max={Number.isFinite(duration) && duration > 0 ? duration : current?.duration || 0}
              step={0.1}
              value={elapsed}
              onPointerDown={() => {
                seekingRef.current = true
              }}
              onPointerUp={() => {
                seekingRef.current = false
                syncPresence()
              }}
              onChange={(event) => {
                const value = Number(event.target.value)
                setElapsed(value)
                const audio = audioRef.current
                if (audio && Number.isFinite(value)) {
                  audio.currentTime = value
                }
              }}
            />
            <span className="time">
              {formatTime(Number.isFinite(duration) && duration > 0 ? duration : current?.duration || 0)}
            </span>
          </div>
        </div>
        <div className="volume-wrap">
          <SyncButton
            installed={state.aftershockInstalled}
            promptSeen={state.aftershockPromptSeen}
            onInstalled={() => setState((prev) => ({ ...prev, aftershockInstalled: true }))}
            onPromptSeen={() => setState((prev) => ({ ...prev, aftershockPromptSeen: true }))}
          />
          <Icons.Volume />
          <div className="volume">
            <input
              type="range"
              min={0}
              max={1}
              step={0.01}
              value={state.settings.volume}
              onChange={(event) => updateSettings({ volume: Number(event.target.value) })}
            />
          </div>
        </div>
      </footer>

      {dragging && <div className="drop-overlay">Drop audio into your repository</div>}

      {lyricsOpen && current && (
        <LyricsPanel track={current} cover={coverUrl(current)} elapsed={elapsed} onClose={() => setLyricsOpen(false)} />
      )}

      {urlOpen && (
        <div className="modal-back" onClick={() => setUrlOpen(false)}>
          <div className="modal" onClick={(event) => event.stopPropagation()}>
            <h2>Import from URL</h2>
            <p>
              Paste a video or audio link. Shockwave saves the best available audio, and if the
              video is a song it looks up the official title, artist, and artwork.
            </p>
            <input
              autoFocus
              placeholder="https://"
              value={urlValue}
              onChange={(event) => setUrlValue(event.target.value)}
            />
            {importProgress && (
              <div className="progress">
                {importProgress.message}
                {importProgress.percent != null ? ` ${Math.round(importProgress.percent)}%` : ''}
              </div>
            )}
            <div className="modal-actions">
              <button className="ghost" onClick={() => setUrlOpen(false)}>
                Cancel
              </button>
              <button
                className="primary"
                onClick={async () => {
                  try {
                    await window.shockwave.importUrl(urlValue)
                    setUrlValue('')
                    setUrlOpen(false)
                    setImportProgress(null)
                  } catch {
                    /* progress event already carries the error */
                  }
                }}
              >
                Import
              </button>
            </div>
          </div>
        </div>
      )}

      {createOpen && (
        <div className="modal-back" onClick={() => setCreateOpen(false)}>
          <div className="modal" onClick={(event) => event.stopPropagation()}>
            <h2>Create playlist</h2>
            <input
              autoFocus
              placeholder="My playlist"
              value={newPlaylistName}
              onChange={(event) => setNewPlaylistName(event.target.value)}
            />
            <div className="modal-actions">
              <button className="ghost" onClick={() => setCreateOpen(false)}>
                Cancel
              </button>
              <button
                className="primary"
                onClick={async () => {
                  await window.shockwave.createPlaylist(newPlaylistName || 'New playlist')
                  setNewPlaylistName('')
                  setCreateOpen(false)
                }}
              >
                Create
              </button>
            </div>
          </div>
        </div>
      )}

      {menu && (
        <div className="menu" style={{ left: menu.x, top: menu.y }}>
          <button
            onClick={() => {
              const track = state.tracks.find((item) => item.id === menu.trackId)
              if (track) openEdit(track)
            }}
          >
            Edit details
          </button>
          {state.playlists.map((playlist) => (
            <button
              key={playlist.id}
              onClick={() => {
                void window.shockwave.addToPlaylist(playlist.id, menu.trackId)
                setMenu(null)
              }}
            >
              Add to {playlist.name}
            </button>
          ))}
          <button
            className="danger-item"
            onClick={() => {
              const track = state.tracks.find((item) => item.id === menu.trackId)
              if (track) setPendingDelete(track)
              setMenu(null)
            }}
          >
            Delete song
          </button>
        </div>
      )}

      {pendingEdit && (
        <div className="modal-back" onClick={() => setPendingEdit(null)}>
          <div className="modal" onClick={(event) => event.stopPropagation()}>
            <h2>Edit song</h2>
            <label className="field">
              Title
              <input value={editTitle} onChange={(event) => setEditTitle(event.target.value)} />
            </label>
            <label className="field">
              Artist
              <input value={editArtist} onChange={(event) => setEditArtist(event.target.value)} />
            </label>
            <label className="field">
              Album
              <input value={editAlbum} onChange={(event) => setEditAlbum(event.target.value)} />
            </label>
            <div className="field-row">
              <label className="field">
                Year
                <input value={editYear} onChange={(event) => setEditYear(event.target.value)} />
              </label>
              <label className="field">
                Genre
                <input value={editGenre} onChange={(event) => setEditGenre(event.target.value)} />
              </label>
            </div>
            <div className="modal-actions">
              <button className="ghost" onClick={() => setPendingEdit(null)}>
                Cancel
              </button>
              <button
                className="primary"
                onClick={async () => {
                  const year = Number(editYear)
                  await window.shockwave.editTrack(pendingEdit.id, {
                    title: editTitle,
                    artist: editArtist,
                    album: editAlbum,
                    year: editYear.trim() && Number.isFinite(year) ? year : undefined,
                    genre: editGenre.trim() || undefined
                  })
                  setPendingEdit(null)
                }}
              >
                Save
              </button>
            </div>
          </div>
        </div>
      )}

      {pendingDelete && (
        <div className="modal-back" onClick={() => setPendingDelete(null)}>
          <div className="modal" onClick={(event) => event.stopPropagation()}>
            <h2>Delete this song?</h2>
            <p>
              <strong>{pendingDelete.title}</strong> by {pendingDelete.artist} will be moved to the
              Recycle Bin. You can restore it from there if you change your mind.
            </p>
            <div className="modal-actions">
              <button className="ghost" onClick={() => setPendingDelete(null)}>
                Cancel
              </button>
              <button
                className="danger"
                onClick={async () => {
                  const id = pendingDelete.id
                  removeFromQueue(id)
                  await window.shockwave.deleteTrack(id)
                  setPendingDelete(null)
                }}
              >
                Move to Recycle Bin
              </button>
            </div>
          </div>
        </div>
      )}

      <SettingsModal
        open={settingsOpen}
        enabled={state.discordRichPresence}
        canReinstall={state.aftershockInstalled}
        onClose={() => setSettingsOpen(false)}
        onToggle={async (value) => {
          await window.shockwave.setDiscordEnabled(value)
          setState((prev) => ({ ...prev, discordRichPresence: value }))
        }}
        onInstalled={() => setState((prev) => ({ ...prev, aftershockInstalled: true }))}
      />
    </div>
  )
}

function SettingsModal({
  open,
  enabled,
  canReinstall,
  onClose,
  onToggle,
  onInstalled
}: {
  open: boolean
  enabled: boolean
  canReinstall: boolean
  onClose: () => void
  onToggle: (value: boolean) => void | Promise<void>
  onInstalled: () => void
}): JSX.Element {
  const [reinstall, setReinstall] = useState(false)
  return (
    <>
      {open && (
        <div className="modal-back" onClick={onClose}>
          <div className="modal" onClick={(event) => event.stopPropagation()}>
            <h2>Settings</h2>
            <div className="setting-row">
              <div>
                <strong>Discord Rich Presence</strong>
                <p className="row-sub">
                  Show Shockwave on Discord, including the song you are playing and a duration bar.
                </p>
              </div>
              <button
                className={`toggle${enabled ? ' on' : ''}`}
                role="switch"
                aria-checked={enabled}
                onClick={() => void onToggle(!enabled)}
              >
                <span className="toggle-knob" />
              </button>
            </div>
            <div className="setting-row">
              <div>
                <strong>Reinstall Aftershock</strong>
                <p className="row-sub">
                  {canReinstall
                    ? 'Install Aftershock on your phone again over wireless debugging.'
                    : 'Available after Aftershock has been installed once.'}
                </p>
              </div>
              <button
                className="ghost"
                disabled={!canReinstall}
                onClick={() => {
                  onClose()
                  setReinstall(true)
                }}
              >
                Reinstall
              </button>
            </div>
            <div className="modal-actions">
              <button className="primary" onClick={onClose}>
                Done
              </button>
            </div>
          </div>
        </div>
      )}
      {reinstall && (
        <AftershockInstall
          onClose={() => setReinstall(false)}
          onInstalled={onInstalled}
        />
      )}
    </>
  )
}

function YoutubeOffer({
  state,
  hits,
  downloading,
  progress,
  onDownload
}: {
  state: 'idle' | 'loading' | 'missing'
  hits: YoutubeHit[]
  downloading: boolean
  progress: ImportProgress | null
  onDownload: (hit: YoutubeHit) => void
}): JSX.Element {
  if (hits.length === 0 && state === 'missing') {
    return <p className="empty">YouTube didn't return a match. Press Enter to try again.</p>
  }
  if (hits.length === 0) return <p className="empty">Looking on YouTube…</p>
  return (
    <div className="youtube-list">
      <p className="youtube-kicker">Not in your library</p>
      {downloading && progress && (
        <p className="youtube-progress">
          {progress.message}
          {progress.percent != null ? ` ${Math.round(progress.percent)}%` : ''}
        </p>
      )}
      {hits.map((hit) => (
        <div className="youtube-hit" key={hit.id}>
          <img src={`https://i.ytimg.com/vi/${hit.id}/hqdefault.jpg`} alt="" />
          <div>
            <strong>{hit.title}</strong>
            <span>
              {hit.channel}
              {hit.duration > 0 ? ` · ${formatTime(hit.duration)}` : ''}
            </span>
          </div>
          <button className="primary" disabled={downloading} onClick={() => onDownload(hit)}>
            {downloading ? 'Downloading' : 'Download'}
          </button>
        </div>
      ))}
    </div>
  )
}

function TrackTable({
  tracks,
  currentId,
  likedSet,
  playList,
  onLike,
  onMenu,
  onEdit,
  onDelete,
  onAlbum,
  onArtist
}: {
  tracks: Track[]
  currentId?: string
  likedSet: Set<string>
  playList: (tracks: Track[], index: number) => void
  onLike: (id: string) => void
  onMenu: (event: MouseEvent, trackId: string) => void
  onEdit: (track: Track) => void
  onDelete: (track: Track) => void
  onAlbum: (track: Track) => void
  onArtist: (track: Track) => void
}): JSX.Element {
  if (tracks.length === 0) {
    return <p className="empty">Nothing here yet.</p>
  }
  return (
    <table className="track-table">
      <thead>
        <tr>
          <th>#</th>
          <th>Title</th>
          <th>Album</th>
          <th></th>
          <th>Time</th>
        </tr>
      </thead>
      <tbody>
        {tracks.map((track, index) => (
          <tr
            key={track.id}
            className={`row ${currentId === track.id ? 'playing' : ''}`}
            onDoubleClick={() => playList(tracks, index)}
            onContextMenu={(event) => onMenu(event, track.id)}
          >
            <td className="row-index">
              <span className="row-play" onClick={() => playList(tracks, index)}>
                <Icons.Play />
              </span>
              <span className="index-num">{index + 1}</span>
            </td>
            <td>
              <div className="track-cell">
                <div className="cover-sm">
                  {coverUrl(track) ? <img src={coverUrl(track)} alt="" /> : <Icons.Note />}
                </div>
                <div>
                  <div className="row-title">{track.title}</div>
                  {isUnknownArtist(track.artist) ? (
                    <div className="row-sub">{track.artist}</div>
                  ) : (
                    <button
                      className="album-link"
                      onClick={(event) => {
                        event.stopPropagation()
                        onArtist(track)
                      }}
                      onDoubleClick={(event) => event.stopPropagation()}
                    >
                      {track.artist}
                    </button>
                  )}
                </div>
              </div>
            </td>
            <td>
              {isUnknownAlbum(track.album) ? (
                <span className="row-sub">{track.album}</span>
              ) : (
                <button
                  className="album-link"
                  onClick={(event) => {
                    event.stopPropagation()
                    onAlbum(track)
                  }}
                  onDoubleClick={(event) => event.stopPropagation()}
                >
                  {track.album}
                </button>
              )}
            </td>
            <td>
              <div className="row-actions">
                <button className={`heart ${likedSet.has(track.id) ? 'liked' : ''}`} onClick={() => onLike(track.id)}>
                  <Icons.Heart filled={likedSet.has(track.id)} />
                </button>
                <button
                  className="row-edit"
                  title="Edit details"
                  onClick={(event) => {
                    event.stopPropagation()
                    onEdit(track)
                  }}
                >
                  <Icons.Edit />
                </button>
                <button
                  className="row-delete"
                  title="Delete song"
                  onClick={(event) => {
                    event.stopPropagation()
                    onDelete(track)
                  }}
                >
                  <Icons.Trash />
                </button>
              </div>
            </td>
            <td className="duration">{formatTime(track.duration)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}
