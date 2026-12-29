import { useState } from 'react'
import type { Playlist } from '../../../shared/types'
import { Icons } from '../icons'
import { songCount } from '../lib/format'
import { sectionOf, type Section, type View } from '../views/view'
import { Modal } from './Modal'

const sections: { kind: Exclude<Section, 'playlist'>; label: string; Icon: () => JSX.Element }[] = [
  { kind: 'home', label: 'Home', Icon: Icons.Home },
  { kind: 'songs', label: 'Songs', Icon: Icons.Note },
  { kind: 'albums', label: 'Albums', Icon: Icons.Album },
  { kind: 'artists', label: 'Artists', Icon: Icons.Artist }
]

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
  const section = sectionOf(view)
  return (
    <aside className="sidebar glass">
      <div className="brand">
        <Icons.Logo />
        Shockwave
      </div>
      {sections.map(({ kind, label, Icon }) => (
        <button
          key={kind}
          className={`nav-btn ${section === kind ? 'active' : ''}`}
          aria-current={section === kind ? 'page' : undefined}
          onClick={() => goTo({ kind })}
        >
          <Icon /> {label}
        </button>
      ))}
      <div className="playlist-head">
        Playlists
        <button className="icon-btn" title="Create playlist" onClick={onCreate}>
          <Icons.Plus />
        </button>
      </div>
      <div className="playlist-list">
        {playlists.map((playlist) => {
          const active = view.kind === 'playlist' && view.id === playlist.id
          return (
            <button
              key={playlist.id}
              className={`playlist-btn ${active ? 'active' : ''}`}
              aria-current={active ? 'page' : undefined}
              onClick={() => goTo({ kind: 'playlist', id: playlist.id })}
            >
              <div className="cover-sm">
                {playlist.system === 'liked' ? <Icons.Heart filled /> : <Icons.Playlist />}
              </div>
              <div className="meta">
                <span>{playlist.name}</span>
                <small>Playlist · {songCount(playlist.trackIds.length)}</small>
              </div>
            </button>
          )
        })}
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
    <Modal onClose={onClose}>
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
    </Modal>
  )
}
