import type { Playlist, Track } from '../../../shared/types'
import type { TrackActions } from '../components/TrackTable'
import { Icons } from '../icons'
import { coverUrl, isUnknownArtist } from '../lib/format'
import type { View } from './view'

export function HomeView({
  tracks,
  playlists,
  goTo,
  actions
}: {
  tracks: Track[]
  playlists: Playlist[]
  goTo: (next: View) => void
  actions: TrackActions
}): JSX.Element {
  const { playList, onMenu, onArtist } = actions
  const homeRecent = tracks.slice(0, 12)
  const hour = new Date().getHours()
  const greeting = hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening'
  return (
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
              onClick={() => playList(tracks, index)}
              onContextMenu={(event) => onMenu(event, track.id)}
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
                    onArtist(track)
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
        {playlists.map((playlist) => (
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
  )
}
