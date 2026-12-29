import { useCallback, useEffect, useMemo, useRef, useState, type MouseEvent } from 'react'
import type { AppState, ImportProgress, Playlist, Track, YoutubeHit } from '../../shared/types'
import { Changelog } from './Changelog'
import { ConfirmDelete } from './components/ConfirmDelete'
import { ContextMenu, menuAt, type MenuTarget } from './components/ContextMenu'
import { EditTrackModal } from './components/EditTrackModal'
import { PlayerBar } from './components/PlayerBar'
import { SettingsModal } from './components/SettingsModal'
import { CreatePlaylistModal, Sidebar } from './components/Sidebar'
import { ImportUrlModal, TopBar } from './components/TopBar'
import { TrackTable, type TrackActions } from './components/TrackTable'
import { Icons } from './icons'
import { coverUrl, isUnknownAlbum, isUnknownArtist } from './lib/format'
import { LyricsPanel } from './LyricsPanel'
import { usePlayback } from './playback/usePlayback'
import { AlbumView } from './views/AlbumView'
import { ArtistView } from './views/ArtistView'
import { HomeView } from './views/HomeView'
import { PlaylistView } from './views/PlaylistView'
import { SearchView } from './views/SearchView'
import type { View } from './views/view'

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
  const [createOpen, setCreateOpen] = useState(false)
  const [importProgress, setImportProgress] = useState<ImportProgress | null>(null)
  const [menu, setMenu] = useState<MenuTarget | null>(null)
  const [pendingDelete, setPendingDelete] = useState<Track | null>(null)
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [lyricsOpen, setLyricsOpen] = useState(false)
  const [pendingEdit, setPendingEdit] = useState<Track | null>(null)
  const queryRef = useRef('')
  const downloadYoutubeOnResult = useRef(false)
  const youtubeRequest = useRef(0)
  const downloadYoutubeRef = useRef<(hit: YoutubeHit) => void>(() => {})
  queryRef.current = query

  const playback = usePlayback(state.settings, state.tracks)
  const { current, playList } = playback

  const openMenu = (event: MouseEvent, trackId: string): void => {
    event.preventDefault()
    event.stopPropagation()
    setMenu(menuAt(event, trackId))
  }

  const openEdit = (track: Track): void => {
    setPendingEdit(track)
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

  const markInstalled = (): void => setState((prev) => ({ ...prev, aftershockInstalled: true }))

  const settingsModal = (
    <SettingsModal
      open={settingsOpen}
      enabled={state.discordRichPresence}
      canReinstall={state.aftershockInstalled}
      onClose={() => setSettingsOpen(false)}
      onToggle={async (value) => {
        await window.shockwave.setDiscordEnabled(value)
        setState((prev) => ({ ...prev, discordRichPresence: value }))
      }}
      onInstalled={markInstalled}
    />
  )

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
        {settingsModal}
      </div>
    )
  }

  const playlistView =
    view.kind === 'playlist' ? state.playlists.find((item) => item.id === view.id) : undefined

  const openSearch = (): void => {
    if (view.kind !== 'search') goTo({ kind: 'search' })
  }

  const onSearchEnter = (): void => {
    if (searchTracks.length > 0) return
    if (youtubeHits[0] && youtubeState !== 'loading') {
      downloadYoutube(youtubeHits[0])
      return
    }
    downloadYoutubeOnResult.current = true
    setYoutubeAttempt((attempt) => attempt + 1)
  }

  const actions: TrackActions = {
    currentId: current?.id,
    likedSet,
    playList,
    onLike: (id) => void window.shockwave.toggleLike(id),
    onMenu: openMenu,
    onEdit: openEdit,
    onDelete: setPendingDelete,
    onAlbum: openAlbum,
    onArtist: openArtist
  }

  return (
    <div className="app" onClick={() => setMenu(null)}>
      <Changelog />
      <div className="drag-region">SHOCKWAVE</div>
      <div className="shell">
        <Sidebar view={view} playlists={state.playlists} goTo={goTo} onCreate={() => setCreateOpen(true)} />

        <section className="main">
          <TopBar
            canGoBack={historyIndex > 0}
            canGoForward={historyIndex < history.length - 1}
            back={back}
            forward={forward}
            query={query}
            setQuery={setQuery}
            openSearch={openSearch}
            onSearchEnter={onSearchEnter}
            onImportUrl={() => setUrlOpen(true)}
            onSettings={() => setSettingsOpen(true)}
            appVersion={state.appVersion}
            repositoryPath={state.repositoryPath}
          />

          <div className="content">
            {view.kind === 'home' && (
              <HomeView tracks={state.tracks} playlists={state.playlists} goTo={goTo} actions={actions} />
            )}

            {view.kind === 'search' && (
              <SearchView
                query={query}
                searchTracks={searchTracks}
                searchPlaylists={searchPlaylists}
                youtubeState={youtubeState}
                youtubeHits={youtubeHits}
                downloadingYoutube={downloadingYoutube}
                importProgress={importProgress}
                onDownload={downloadYoutube}
                goTo={goTo}
                actions={actions}
              />
            )}

            {view.kind === 'library' && (
              <>
                <h2 className="section-title">Your Library</h2>
                <TrackTable tracks={state.tracks} {...actions} />
              </>
            )}

            {view.kind === 'playlist' && playlistView && (
              <PlaylistView playlist={playlistView} tracks={state.tracks} goTo={goTo} actions={actions} />
            )}

            {view.kind === 'album' && (
              <AlbumView artist={view.artist} album={view.album} tracks={state.tracks} goTo={goTo} actions={actions} />
            )}

            {view.kind === 'artist' && <ArtistView artist={view.artist} tracks={state.tracks} actions={actions} />}
          </div>
        </section>
      </div>

      <PlayerBar
        playback={playback}
        settings={state.settings}
        updateSettings={updateSettings}
        actions={actions}
        lyricsOpen={lyricsOpen}
        onToggleLyrics={() => setLyricsOpen((open) => !open)}
        aftershockInstalled={state.aftershockInstalled}
        aftershockPromptSeen={state.aftershockPromptSeen}
        onInstalled={markInstalled}
        onPromptSeen={() => setState((prev) => ({ ...prev, aftershockPromptSeen: true }))}
      />

      {dragging && <div className="drop-overlay">Drop audio into your repository</div>}

      {lyricsOpen && current && (
        <LyricsPanel track={current} cover={coverUrl(current)} elapsed={playback.elapsed} onClose={() => setLyricsOpen(false)} />
      )}

      <ImportUrlModal
        open={urlOpen}
        importProgress={importProgress}
        onClose={() => setUrlOpen(false)}
        onImported={() => setImportProgress(null)}
      />

      <CreatePlaylistModal open={createOpen} onClose={() => setCreateOpen(false)} />

      {menu && (
        <ContextMenu
          menu={menu}
          tracks={state.tracks}
          playlists={state.playlists}
          actions={actions}
          onClose={() => setMenu(null)}
        />
      )}

      {pendingEdit && <EditTrackModal key={pendingEdit.id} track={pendingEdit} onClose={() => setPendingEdit(null)} />}

      {pendingDelete && (
        <ConfirmDelete
          track={pendingDelete}
          removeFromQueue={playback.removeFromQueue}
          onClose={() => setPendingDelete(null)}
        />
      )}

      {settingsModal}
    </div>
  )
}
