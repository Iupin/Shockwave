import { useState } from 'react'
import type { Track } from '../../../shared/types'

export function EditTrackModal({ track, onClose }: { track: Track; onClose: () => void }): JSX.Element {
  const [editTitle, setEditTitle] = useState(track.title)
  const [editArtist, setEditArtist] = useState(track.artist)
  const [editAlbum, setEditAlbum] = useState(track.album === 'Unknown album' ? '' : track.album)
  const [editYear, setEditYear] = useState(track.year ? String(track.year) : '')
  const [editGenre, setEditGenre] = useState(track.genre ?? '')
  return (
    <div className="modal-back" onClick={onClose}>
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
          <button className="ghost" onClick={onClose}>
            Cancel
          </button>
          <button
            className="primary"
            onClick={async () => {
              const year = Number(editYear)
              await window.shockwave.editTrack(track.id, {
                title: editTitle,
                artist: editArtist,
                album: editAlbum,
                year: editYear.trim() && Number.isFinite(year) ? year : undefined,
                genre: editGenre.trim() || undefined
              })
              onClose()
            }}
          >
            Save
          </button>
        </div>
      </div>
    </div>
  )
}
