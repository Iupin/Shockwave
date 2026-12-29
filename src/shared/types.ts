export const AUDIO_EXTENSIONS = [
  '.mp3',
  '.m4a',
  '.aac',
  '.flac',
  '.wav',
  '.ogg',
  '.opus',
  '.webm',
  '.wma'
] as const

export type RepeatMode = 'off' | 'all' | 'one'

export type TrackLoudness = { lufs: number; peak: number } | { failed: true }

export interface Track {
  id: string
  relPath: string
  title: string
  artist: string
  album: string
  duration: number
  year?: number
  genre?: string
  coverId?: string
  addedAt: string
  size: number
  mtimeMs: number
  loudness?: TrackLoudness
}

export interface LoudnessUpdate {
  id: string
  loudness: TrackLoudness
}

export interface LoudnessProgress {
  done: number
  total: number
  running: boolean
  available: boolean
}

export interface LyricLine {
  time: number | null
  text: string
}

export interface Lyrics {
  synced: boolean
  instrumental: boolean
  missing: boolean
  lines: LyricLine[]
}

export interface TrackEdit {
  title: string
  artist: string
  album: string
  year?: number
  genre?: string
}

export interface Playlist {
  id: string
  name: string
  trackIds: string[]
  createdAt: string
  system?: 'liked'
}

export interface AppSettings {
  volume: number
  repeat: RepeatMode
  shuffle: boolean
}

export interface AppState {
  repositoryPath: string | null
  tracks: Track[]
  playlists: Playlist[]
  settings: AppSettings
  appVersion: string
  discordRichPresence: boolean
  aftershockInstalled: boolean
  aftershockPromptSeen: boolean
}

export interface AftershockEndpoint {
  address: string
  port: number
}

export interface AftershockPairRequest extends AftershockEndpoint {
  code: string
}

export interface AftershockCommandResult {
  ok: boolean
  message: string
}

export interface PresencePayload {
  title: string
  artist: string
  album?: string
  playing: boolean
  elapsed: number
  duration: number
}

export type UpdatePhase =
  | 'idle'
  | 'checking'
  | 'available'
  | 'downloading'
  | 'ready'
  | 'not-available'
  | 'error'

export interface UpdateStatus {
  phase: UpdatePhase
  currentVersion: string
  availableVersion?: string
  percent?: number
  transferred?: number
  total?: number
  message?: string
}

export interface ReleaseNotes {
  version: string
  title: string
  body: string
  url: string
  publishedAt?: string
}

export interface ChangelogPayload {
  fromVersion: string
  toVersion: string
  releases: ReleaseNotes[]
}

export interface SearchResults {
  tracks: Track[]
  playlists: Playlist[]
}

export interface YoutubeHit {
  id: string
  url: string
  title: string
  channel: string
  duration: number
}

export interface ImportResult {
  imported: number
  skipped: number
  errors: string[]
}

export interface ImportProgress {
  stage: 'start' | 'download' | 'tag' | 'done' | 'error'
  message: string
  percent?: number
}

export interface SyncStatus {
  phase: 'scanning' | 'waiting' | 'sending' | 'done' | 'declined' | 'error'
  message: string
  sent: number
  total: number
  deviceName?: string
}

export const DEFAULT_SETTINGS: AppSettings = {
  volume: 0.8,
  repeat: 'off',
  shuffle: false
}
