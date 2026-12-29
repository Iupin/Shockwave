import { app, BrowserWindow, dialog, ipcMain, protocol, screen, session, shell } from 'electron'
import { existsSync, readdirSync } from 'fs'
import { join } from 'path'
import {
  AftershockEndpoint,
  AftershockPairRequest,
  AppSettings,
  AppState,
  LoudnessProgress,
  LoudnessUpdate,
  PresencePayload,
  SearchResults,
  TrackEdit
} from '../shared/types'
import { dismissChangelog, pendingChangelog, rememberCurrentVersion } from './changelog'
import { readUserConfig, writeUserConfig } from './config'
import { setDiscordEnabled, setPresence, startDiscord, stopDiscord } from './discord'
import { importFromUrl, importLocalFiles, searchYoutube } from './importer'
import { ffmpegBinary, ffmpegDir } from './ffmpeg'
import { applyLoudness, deleteTrack, editTrack, findTrack, loadLibrary, resolveTrackPath, scanLibrary } from './library'
import { measureFile } from './loudness'
import { createLoudnessQueue, type LoudnessQueue } from './loudness-queue'
import { lyricsFor } from './lyrics'
import {
  addToPlaylist,
  createPlaylist,
  deletePlaylist,
  loadPlaylists,
  removeFromPlaylist,
  toggleLiked
} from './playlists'
import { RepositoryLayout, ensureRepository, loadSettings, saveSettings } from './repository'
import { fileResponse } from './media'
import { connectAftershock, installAftershock, pairAftershock } from './aftershock-install'
import { syncLibrary } from './sync'
import { checkForUpdates, configureUpdater, downloadUpdate, getUpdateStatus, installUpdate } from './updater'

function appIcon(): string {
  return app.isPackaged
    ? join(process.resourcesPath, 'icon.png')
    : join(__dirname, '../../build/icon.png')
}

protocol.registerSchemesAsPrivileged([
  {
    scheme: 'shockwave',
    privileges: {
      standard: true,
      secure: true,
      supportFetchAPI: true,
      stream: true,
      bypassCSP: true,
      corsEnabled: true
    }
  }
])

let mainWindow: BrowserWindow | null = null
let layout: RepositoryLayout | null = null
let loudnessQueue: LoudnessQueue | null = null
let loudnessRoot: string | null = null
let loudnessProgress: LoudnessProgress = { done: 0, total: 0, running: false, available: true }
let loudnessPauses = 0
let quitting = false

function send(channel: string, payload?: unknown): void {
  mainWindow?.webContents.send(channel, payload)
}

function requireLayout(): RepositoryLayout {
  if (!layout) {
    throw new Error('Choose a repository folder first')
  }
  return layout
}

function setLoudnessProgress(progress: LoudnessProgress): void {
  loudnessProgress = progress
  send('loudness-progress', progress)
}

function openLoudnessQueue(current: RepositoryLayout): LoudnessQueue {
  const queue = createLoudnessQueue({
    listTracks: () => loadLibrary(current),
    pathFor: (track) => {
      const file = resolveTrackPath(current, track)
      return existsSync(file) ? file : null
    },
    measure: (file, signal) => measureFile(ffmpegBinary(), file, signal),
    applyResults: (results) => {
      const updates: LoudnessUpdate[] = applyLoudness(current, results).map(({ id, loudness }) => ({ id, loudness }))
      if (updates.length > 0) send('loudness-updated', updates)
    },
    onProgress: (progress) => {
      if (loudnessQueue === queue) setLoudnessProgress(progress)
    }
  })
  return queue
}

function updateLoudnessQueue(): void {
  if (quitting) return
  const root = layout?.root ?? null
  if (loudnessRoot === root) {
    loudnessQueue?.refresh()
    return
  }
  const previous = loudnessQueue
  loudnessQueue = null
  loudnessRoot = root
  void previous?.stop()
  const available = ffmpegDir() !== null
  setLoudnessProgress({ done: 0, total: 0, running: false, available })
  if (!layout || !available) return
  loudnessQueue = openLoudnessQueue(layout)
  if (loudnessPauses === 0) loudnessQueue.start()
}

// Windows cannot delete or replace a file while ffmpeg is reading it, so
// measuring stops around anything that does.
async function withLoudnessPaused<T>(work: () => Promise<T>): Promise<T> {
  loudnessPauses += 1
  try {
    await loudnessQueue?.stop()
    return await work()
  } finally {
    loudnessPauses -= 1
    if (loudnessPauses === 0 && !quitting) loudnessQueue?.start()
  }
}

function unmeasuredIds(current: RepositoryLayout): string[] {
  return loadLibrary(current)
    .filter((track) => !track.loudness)
    .map((track) => track.id)
}

function prioritiseImported(current: RepositoryLayout, before: string[]): void {
  const known = new Set(before)
  loudnessQueue?.prioritise(unmeasuredIds(current).filter((id) => !known.has(id)))
}

async function buildState(): Promise<AppState> {
  const config = readUserConfig()
  if (!config.repositoryPath || !existsSync(config.repositoryPath)) {
    layout = null
    updateLoudnessQueue()
    return {
      repositoryPath: null,
      tracks: [],
      playlists: [],
      settings: loadSettingsFallback(),
      appVersion: app.getVersion(),
      discordRichPresence: config.discordRichPresence,
      aftershockInstalled: config.aftershockInstalled,
      aftershockPromptSeen: config.aftershockPromptSeen
    }
  }
  layout = ensureRepository(config.repositoryPath)
  let tracks: Awaited<ReturnType<typeof scanLibrary>>
  try {
    tracks = await scanLibrary(layout)
  } catch {
    try {
      tracks = loadLibrary(layout)
    } catch {
      tracks = []
    }
  }
  updateLoudnessQueue()
  return {
    repositoryPath: layout.root,
    tracks,
    playlists: loadPlaylists(layout),
    settings: loadSettings(layout),
    appVersion: app.getVersion(),
    discordRichPresence: config.discordRichPresence,
    aftershockInstalled: config.aftershockInstalled,
    aftershockPromptSeen: config.aftershockPromptSeen
  }
}

function loadSettingsFallback(): AppSettings {
  return { volume: 0.8, repeat: 'off', shuffle: false }
}

async function refreshRenderer(): Promise<void> {
  send('state', await buildState())
}

function placeOnScreen(win: BrowserWindow): void {
  const bounds = win.getBounds()
  const visible = screen.getAllDisplays().some((display) => {
    const area = display.workArea
    const width = Math.min(bounds.x + bounds.width, area.x + area.width) - Math.max(bounds.x, area.x)
    const height = Math.min(bounds.y + bounds.height, area.y + area.height) - Math.max(bounds.y, area.y)
    return width > 80 && height > 80
  })
  if (visible) return
  const area = screen.getPrimaryDisplay().workArea
  const width = Math.min(bounds.width, area.width)
  const height = Math.min(bounds.height, area.height)
  win.setBounds({
    x: area.x + Math.round((area.width - width) / 2),
    y: area.y + Math.round((area.height - height) / 2),
    width,
    height
  })
}

function reveal(win: BrowserWindow): void {
  if (win.isDestroyed()) return
  placeOnScreen(win)
  if (win.isMinimized()) win.restore()
  win.show()
  win.focus()
}

function createWindow(): void {
  if (mainWindow && !mainWindow.isDestroyed()) {
    reveal(mainWindow)
    return
  }

  const win = new BrowserWindow({
    width: 1280,
    height: 800,
    minWidth: 980,
    minHeight: 640,
    backgroundColor: '#000000',
    show: false,
    autoHideMenuBar: true,
    title: 'Shockwave',
    icon: appIcon(),
    titleBarStyle: 'hidden',
    titleBarOverlay: {
      color: '#00000000',
      symbolColor: '#ffffff',
      height: 64
    },
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      sandbox: false,
      contextIsolation: true
    }
  })
  mainWindow = win

  // ready-to-show is not reliable on Windows with a hidden title bar. Show on
  // the first of these, and again if a later launch finds the window off-screen.
  let revealed = false
  const showOnce = (): void => {
    if (revealed) return
    revealed = true
    reveal(win)
  }
  win.once('ready-to-show', showOnce)
  win.webContents.once('did-finish-load', showOnce)
  win.webContents.once('did-fail-load', showOnce)
  const failSafe = setTimeout(showOnce, 2500)
  win.once('show', () => clearTimeout(failSafe))
  win.on('closed', () => {
    clearTimeout(failSafe)
    if (mainWindow === win) mainWindow = null
  })

  win.webContents.setWindowOpenHandler((details) => {
    shell.openExternal(details.url)
    return { action: 'deny' }
  })

  const page = process.env.ELECTRON_RENDERER_URL
    ? win.loadURL(process.env.ELECTRON_RENDERER_URL)
    : win.loadFile(join(__dirname, '../renderer/index.html'))
  void page.catch(showOnce)
}

function registerProtocol(): void {
  protocol.handle('shockwave', async (request) => {
    try {
      const current = requireLayout()
      const url = new URL(request.url)
      const kind = url.hostname
      const id = decodeURIComponent(url.pathname.replace(/^\//, ''))
      if (kind === 'track') {
        const track = findTrack(current, id)
        if (!track) return new Response('Not found', { status: 404 })
        const file = resolveTrackPath(current, track)
        if (!existsSync(file)) return new Response('Not found', { status: 404 })
        return fileResponse(file, request)
      }
      if (kind === 'cover') {
        const covers = readdirSync(current.covers)
        const match = covers.find((name) => name.startsWith(id))
        if (!match) return new Response('Not found', { status: 404 })
        return fileResponse(join(current.covers, match), request)
      }
      return new Response('Not found', { status: 404 })
    } catch {
      return new Response('Not found', { status: 404 })
    }
  })
}

const gotSingleInstanceLock = app.requestSingleInstanceLock()
if (!gotSingleInstanceLock) {
  app.quit()
} else {
  app.on('second-instance', () => {
    if (mainWindow && !mainWindow.isDestroyed()) reveal(mainWindow)
  })
}

app.whenReady().then(async () => {
  if (!gotSingleInstanceLock) return
  session.defaultSession.webRequest.onHeadersReceived((details, callback) => {
    callback({
      responseHeaders: {
        ...details.responseHeaders,
        'Content-Security-Policy': [
          "default-src 'self' shockwave:; script-src 'self'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com; media-src 'self' shockwave: blob:; img-src 'self' shockwave: data: blob: https://i.ytimg.com; connect-src 'self' shockwave:"
        ]
      }
    })
  })

  registerProtocol()
  rememberCurrentVersion()
  configureUpdater((status) => send('update-status', status))
  try {
    const config = readUserConfig()
    if (config.repositoryPath && existsSync(config.repositoryPath)) {
      layout = ensureRepository(config.repositoryPath)
    }
  } catch {
    layout = null
  }
  createWindow()
  void startDiscord()
  void checkForUpdates(false)

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow()
    else if (mainWindow) reveal(mainWindow)
  })
})

app.on('before-quit', (event) => {
  stopDiscord()
  if (quitting) return
  quitting = true
  if (!loudnessQueue) return
  event.preventDefault()
  const timeout = new Promise<void>((resolve) => setTimeout(resolve, 3000))
  void Promise.race([loudnessQueue.stop(), timeout]).finally(() => app.quit())
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit()
})

ipcMain.handle('get-state', () => buildState())

ipcMain.handle('choose-repository', async () => {
  const result = await dialog.showOpenDialog(mainWindow!, {
    title: 'Choose your Shockwave repository',
    properties: ['openDirectory', 'createDirectory']
  })
  if (result.canceled || !result.filePaths[0]) {
    return buildState()
  }
  const root = result.filePaths[0]
  return withLoudnessPaused(async () => {
    loudnessQueue = null
    loudnessRoot = null
    writeUserConfig({ repositoryPath: root })
    layout = ensureRepository(root)
    await scanLibrary(layout)
    return buildState()
  })
})

ipcMain.handle('open-repository', async () => {
  const current = requireLayout()
  await shell.openPath(current.root)
})

ipcMain.handle('search', async (_event, query: string): Promise<SearchResults> => {
  const current = requireLayout()
  const q = query.trim().toLowerCase()
  const tracks = loadLibrary(current)
  const playlists = loadPlaylists(current)
  if (!q) return { tracks, playlists }
  return {
    tracks: tracks.filter((track) =>
      [track.title, track.artist, track.album, track.relPath, track.genre ?? '']
        .join(' ')
        .toLowerCase()
        .includes(q)
    ),
    playlists: playlists.filter((playlist) => playlist.name.toLowerCase().includes(q))
  }
})

ipcMain.handle('import-files', async (_event, paths: string[]) => {
  const current = requireLayout()
  const before = unmeasuredIds(current)
  const result = await importLocalFiles(current, paths)
  prioritiseImported(current, before)
  await refreshRenderer()
  return result
})

ipcMain.handle('search-youtube', (_event, query: string) => searchYoutube(query))

ipcMain.handle('import-url', async (_event, url: string) => {
  const current = requireLayout()
  try {
    await withLoudnessPaused(async () => {
      const before = unmeasuredIds(current)
      await importFromUrl(current, url, (progress) => send('import-progress', progress))
      prioritiseImported(current, before)
      await refreshRenderer()
    })
  } catch (error) {
    send('import-progress', {
      stage: 'error',
      message: error instanceof Error ? error.message : String(error)
    })
    throw error
  }
})

ipcMain.handle('create-playlist', async (_event, name: string) => {
  const playlist = createPlaylist(requireLayout(), name)
  await refreshRenderer()
  return playlist
})

ipcMain.handle('add-to-playlist', async (_event, playlistId: string, trackId: string) => {
  addToPlaylist(requireLayout(), playlistId, trackId)
  await refreshRenderer()
})

ipcMain.handle('remove-from-playlist', async (_event, playlistId: string, trackId: string) => {
  removeFromPlaylist(requireLayout(), playlistId, trackId)
  await refreshRenderer()
})

ipcMain.handle('toggle-like', async (_event, trackId: string) => {
  toggleLiked(requireLayout(), trackId)
  await refreshRenderer()
})

ipcMain.handle('delete-playlist', async (_event, playlistId: string) => {
  deletePlaylist(requireLayout(), playlistId)
  await refreshRenderer()
})

ipcMain.handle('delete-track', async (_event, trackId: string) => {
  const current = requireLayout()
  await withLoudnessPaused(() => deleteTrack(current, trackId))
  await refreshRenderer()
})

ipcMain.handle('edit-track', async (_event, trackId: string, edit: TrackEdit) => {
  const current = requireLayout()
  await withLoudnessPaused(() => editTrack(current, trackId, edit))
  await refreshRenderer()
})

ipcMain.handle('save-settings', async (_event, settings: AppSettings) => {
  saveSettings(requireLayout(), settings)
})

ipcMain.handle('get-update-status', () => getUpdateStatus())
ipcMain.handle('check-for-updates', () => checkForUpdates(true))
ipcMain.handle('download-update', () => downloadUpdate())
ipcMain.handle('install-update', () => installUpdate())
ipcMain.handle('pending-changelog', () => pendingChangelog())
ipcMain.handle('dismiss-changelog', () => dismissChangelog())
ipcMain.handle('set-presence', (_event, payload: PresencePayload | null) => setPresence(payload))
ipcMain.handle('sync-aftershock', () => syncLibrary(requireLayout(), (status) => send('sync-status', status)))
ipcMain.handle('get-lyrics', (_event, trackId: string, force = false) => {
  const layout = requireLayout()
  const track = findTrack(layout, trackId)
  if (!track) throw new Error('That song is no longer in the library')
  return lyricsFor(layout, track, force === true)
})
ipcMain.handle('get-loudness-progress', () => loudnessProgress)
ipcMain.handle('prioritise-loudness', (_event, ids: string[]) => loudnessQueue?.prioritise(ids))
ipcMain.handle('mark-aftershock-prompt-seen', async () => {
  writeUserConfig({ aftershockPromptSeen: true })
  await refreshRenderer()
})
ipcMain.handle('mark-aftershock-installed', async () => {
  writeUserConfig({ aftershockInstalled: true })
  await refreshRenderer()
})
ipcMain.handle('pair-aftershock', (_event, input: AftershockPairRequest) => pairAftershock(input))
ipcMain.handle('connect-aftershock', (_event, input: AftershockEndpoint) => connectAftershock(input))
ipcMain.handle('install-aftershock', async (_event, input: AftershockEndpoint) => {
  const outcome = await installAftershock(input)
  if (outcome.ok) {
    writeUserConfig({ aftershockInstalled: true })
    await refreshRenderer()
  }
  return outcome
})
ipcMain.handle('set-discord-enabled', async (_event, value: boolean) => {
  await setDiscordEnabled(value)
  await refreshRenderer()
})
