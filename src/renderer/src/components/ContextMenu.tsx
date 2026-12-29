import type { MouseEvent } from 'react'
import type { Playlist, Track } from '../../../shared/types'
import type { TrackActions } from './TrackTable'

export interface MenuTarget {
  x: number
  y: number
  trackId: string
}

export function menuAt(event: MouseEvent, trackId: string): MenuTarget {
  const pad = 8
  const width = 220
  const x = Math.min(event.clientX, window.innerWidth - width - pad)
  const y = Math.min(event.clientY, window.innerHeight - 280)
  return { x: Math.max(pad, x), y: Math.max(pad, y), trackId }
}

export function ContextMenu({
  menu,
  tracks,
  playlists,
  actions,
  onClose
}: {
  menu: MenuTarget
  tracks: Track[]
  playlists: Playlist[]
  actions: TrackActions
  onClose: () => void
}): JSX.Element {
  return (
    <div className="menu glass glass-strong" style={{ left: menu.x, top: menu.y }}>
      <button
        onClick={() => {
          const track = tracks.find((item) => item.id === menu.trackId)
          if (track) actions.onEdit(track)
        }}
      >
        Edit details
      </button>
      {playlists.map((playlist) => (
        <button
          key={playlist.id}
          onClick={() => {
            void window.shockwave.addToPlaylist(playlist.id, menu.trackId)
            onClose()
          }}
        >
          Add to {playlist.name}
        </button>
      ))}
      <button
        className="danger-item"
        onClick={() => {
          const track = tracks.find((item) => item.id === menu.trackId)
          if (track) actions.onDelete(track)
          onClose()
        }}
      >
        Delete song
      </button>
    </div>
  )
}
