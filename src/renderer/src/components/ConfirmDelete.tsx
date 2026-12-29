import type { Track } from '../../../shared/types'

export function ConfirmDelete({
  track,
  removeFromQueue,
  onClose
}: {
  track: Track
  removeFromQueue: (trackId: string) => void
  onClose: () => void
}): JSX.Element {
  return (
    <div className="modal-back" onClick={onClose}>
      <div className="modal" onClick={(event) => event.stopPropagation()}>
        <h2>Delete this song?</h2>
        <p>
          <strong>{track.title}</strong> by {track.artist} will be moved to the
          Recycle Bin. You can restore it from there if you change your mind.
        </p>
        <div className="modal-actions">
          <button className="ghost" onClick={onClose}>
            Cancel
          </button>
          <button
            className="danger"
            onClick={async () => {
              const id = track.id
              removeFromQueue(id)
              await window.shockwave.deleteTrack(id)
              onClose()
            }}
          >
            Move to Recycle Bin
          </button>
        </div>
      </div>
    </div>
  )
}
