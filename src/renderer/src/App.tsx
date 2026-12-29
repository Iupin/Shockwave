import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import type { AppState, ImportProgress, Track } from '../../shared/types'
import { mergeLoudnessUpdates } from './audio/loudnessUpdates'
import { useAudioPrefs } from './audio/useAudioPrefs'
import { Changelog } from './Changelog'
import { ConfirmDelete } from './components/ConfirmDelete'
import { ContextMenu, menuAt, type MenuTarget } from './components/ContextMenu'
import { EditTrackModal } from './components/EditTrackModal'
import { PlayerBar } from './components/PlayerBar'
import { SettingsModal } from './components/SettingsModal'
import { CreatePlaylistModal, Sidebar } from './components/Sidebar'
import { ImportUrlModal, TopBar } from './components/TopBar'
import type { TrackActions } from './components/TrackTable'
import { Icons } from './icons'
import { coverUrl, isUnknownAlbum, isUnknownArtist } from './lib/format'
import { LyricsPanel } from './LyricsPanel'
import { usePlayback } from './playback/usePlayback'
import { useSearch } from './search/useSearch'
import { Backdrop } from './theme/Backdrop'
import { useTheme } from './theme/useTheme'
import { AlbumsView } from './views/AlbumsView'
import { AlbumView } from './views/AlbumView'
import { ArtistsView } from './views/ArtistsView'
import { ArtistView } from './views/ArtistView'
import { HomeView } from './views/HomeView'
import { PlaylistView } from './views/PlaylistView'
import { SearchView } from './views/SearchView'
import { SongsView } from './views/SongsView'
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
  const contentRef = useRef<HTMLDivElement>(null)
  const scrollOffsets = useRef(new Map<number, number>())
  const [dragging, setDragging] = useState(false)
  const [urlOpen, setUrlOpen] = useState(false)
  const [createOpen, setCreateOpen] = useState(false)
  const [importProgress, setImportProgress] = useState<ImportProgress | null>(null)
  const [menu, setMenu] = useState<MenuTarget | null>(null)
  const [pendingDelete, setPendingDelete] = useState<Track | null>(null)
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [lyricsOpen, setLyricsOpen] = useState(false)
  const [pendingEdit, setPendingEdit] = useState<Track | null>(null)

  const audioPrefs = useAudioPrefs()
  const playback = usePlayback(state.settings, state.tracks, audioPrefs)
  const { current, playList } = playback
  const theme = useTheme(state.tracks, current)

  const liked = state.playlists.find((p) => p.id === 'liked')
  const likedSet = useMemo(() => new Set(liked?.trackIds ?? []), [liked])

  const rememberScroll = useCallback((): void => {
    scrollOffsets.current.set(historyIndex, contentRef.current?.scrollTop ?? 0)
  }, [historyIndex])

  useLayoutEffect(() => {
    if (contentRef.current) contentRef.current.scrollTop = scrollOffsets.current.get(historyIndex) ?? 0
  }, [historyIndex])

  const goTo = useCallback(
    (next: View) => {
      rememberScroll()
      scrollOffsets.current.delete(historyIndex + 1)
      setHistory((prev) => {
        const trimmed = prev.slice(0, historyIndex + 1)
        return [...trimmed, next]
      })
      setHistoryIndex((index) => index + 1)
      setView(next)
    },
    [historyIndex, rememberScroll]
  )

  const actions = useMemo<TrackActions>(
    () => ({
      currentId: current?.id,
      likedSet,
      playList,
      onLike: (id) => void window.shockwave.toggleLike(id),
      onMenu: (event, trackId) => {
        event.preventDefault()
        event.stopPropagation()
        setMenu(menuAt(event, trackId))
      },
      onEdit: (track) => {
        setPendingEdit(track)
        setMenu(null)
      },
      onDelete: setPendingDelete,
      onAlbum: (track) => {
        if (!isUnknownAlbum(track.album)) goTo({ kind: 'album', artist: track.artist, album: track.album })
      },
      onArtist: (track) => {
        if (!isUnknownArtist(track.artist)) goTo({ kind: 'artist', artist: track.artist })
      }
    }),
    [current?.id, likedSet, playList, goTo]
  )

  const back = (): void => {
    if (historyIndex === 0) return
    rememberScroll()
    const index = historyIndex - 1
    setHistoryIndex(index)
    setView(history[index])
  }

  const forward = (): void => {
    if (historyIndex >= history.length - 1) return
    rememberScroll()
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
    const offLoudness = window.shockwave.onLoudnessUpdated((updates) =>
      setState((prev) => {
        const tracks = mergeLoudnessUpdates(prev.tracks, updates)
        return tracks === prev.tracks ? prev : { ...prev, tracks }
      })
    )
    const offProgress = window.shockwave.onImportProgress(setImportProgress)
    return () => {
      offState()
      offLoudness()
      offProgress()
    }
  }, [])

  const {
    query,
    setQuery,
    searchTracks,
    searchPlaylists,
    youtubeHits,
    youtubeState,
    downloadingYoutube,
    downloadYoutube,
    onSearchEnter
  } = useSearch(view.kind, state.tracks, state.playlists, setImportProgress)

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
      audioPrefs={audioPrefs}
      audioFailed={playback.audioFailed}
      sampleRate={playback.sampleRate}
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
      <>
        <Backdrop coverId={theme.coverId} />
        <div className="setup">
          <div className="setup-card glass">
            <Icons.Logo />
            <h1>Shockwave</h1>
            <p>Opening your library…</p>
          </div>
        </div>
      </>
    )
  }

  if (!state.repositoryPath) {
    return (
      <>
        <Backdrop coverId={theme.coverId} />
        <div className="setup">
          <Changelog />
          <div className="setup-card glass">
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
      </>
    )
  }

  const playlistView =
    view.kind === 'playlist' ? state.playlists.find((item) => item.id === view.id) : undefined

  const openSearch = (): void => {
    if (view.kind !== 'search') goTo({ kind: 'search' })
  }

  return (
    <>
      <Backdrop coverId={theme.coverId} />
      <div className="app" onClick={() => setMenu(null)}>
        <Changelog />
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

        <Sidebar view={view} playlists={state.playlists} goTo={goTo} onCreate={() => setCreateOpen(true)} />

        <section className="main glass">
          <div key={historyIndex} ref={contentRef} className="content">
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

            {view.kind === 'songs' && <SongsView tracks={state.tracks} actions={actions} />}

            {view.kind === 'albums' && <AlbumsView tracks={state.tracks} goTo={goTo} />}

            {view.kind === 'artists' && <ArtistsView tracks={state.tracks} goTo={goTo} />}

            {view.kind === 'playlist' && playlistView && (
              <PlaylistView
                key={playlistView.id}
                playlist={playlistView}
                tracks={state.tracks}
                goTo={goTo}
                actions={actions}
              />
            )}

            {view.kind === 'album' && (
              <AlbumView artist={view.artist} album={view.album} tracks={state.tracks} goTo={goTo} actions={actions} />
            )}

            {view.kind === 'artist' && <ArtistView artist={view.artist} tracks={state.tracks} actions={actions} />}
          </div>
        </section>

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
          <LyricsPanel
            track={current}
            cover={coverUrl(current)}
            backdropId={theme.coverId}
            clock={playback.clock}
            onClose={() => setLyricsOpen(false)}
          />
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
    </>
  )
}
