import { useState } from 'react'
import type { Playlist } from '../../../shared/types'
import { Icons } from '../icons'
import type { View } from '../views/view'

export function Sidebar({
  view,
  playlists,
  goTo,
  onCreate
}: {
  view: View
  playlists: Playlist[]
  goTo: (next: View) => void
  onCreate: () => void
}): JSX.Element {
  return (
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
        <button className="icon-btn" title="Create playlist" onClick={onCreate}>
          <Icons.Plus />
        </button>
      </div>
      <div className="playlist-list">
        {playlists.map((playlist) => (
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
  )
}

export function CreatePlaylistModal({
  open,
  onClose
}: {
  open: boolean
  onClose: () => void
}): JSX.Element | null {
  const [newPlaylistName, setNewPlaylistName] = useState('')
  if (!open) return null
  return (
    <div className="modal-back" onClick={onClose}>
      <div className="modal" onClick={(event) => event.stopPropagation()}>
        <h2>Create playlist</h2>
        <input
          autoFocus
          placeholder="My playlist"
          value={newPlaylistName}
          onChange={(event) => setNewPlaylistName(event.target.value)}
        />
        <div className="modal-actions">
          <button className="ghost" onClick={onClose}>
            Cancel
          </button>
          <button
            className="primary"
            onClick={async () => {
              await window.shockwave.createPlaylist(newPlaylistName || 'New playlist')
              setNewPlaylistName('')
              onClose()
            }}
          >
            Create
          </button>
        </div>
      </div>
    </div>
  )
}
