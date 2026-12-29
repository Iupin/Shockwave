import { useMemo } from 'react'
import type { Playlist, Track } from '../../../shared/types'
import type { TrackActions } from '../components/TrackTable'
import { Icons } from '../icons'
import { coverUrl, isUnknownArtist, songCount } from '../lib/format'
import { albumsOf, orderedForPlay, sortAlbums, sortTracks } from '../sorting'
import { AlbumCard } from './AlbumsView'
import type { View } from './view'

const ROW_LIMIT = 12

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
  const recentTracks = useMemo(
    () => sortTracks(tracks, { key: 'addedAt', dir: 'desc' }).slice(0, ROW_LIMIT),
    [tracks]
  )
  const recentAlbums = useMemo(
    () => sortAlbums(albumsOf(tracks), { key: 'addedAt', dir: 'desc' }).slice(0, ROW_LIMIT),
    [tracks]
  )
  const playRecent = (track: Track): void => {
    const { queue, index } = orderedForPlay(recentTracks, track.id)
    playList(queue, index)
  }
  const hour = new Date().getHours()
  const greeting = hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening'
  return (
    <>
      <div className="hero">
        <h1>{greeting}</h1>
      </div>
      <h2 className="section-title">Recently added</h2>
      {recentTracks.length === 0 ? (
        <p className="empty">
          Your repository is empty. Drag audio files here or import a video URL.
        </p>
      ) : (
        <div className="grid">
          {recentTracks.map((track) => (
            <button
              key={track.id}
              className="card"
              onClick={() => playRecent(track)}
              onContextMenu={(event) => onMenu(event, track.id)}
            >
              <div className="cover-lg">
                {coverUrl(track) ? <img src={coverUrl(track)} alt="" loading="lazy" /> : <Icons.Note />}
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
      {recentAlbums.length > 0 && (
        <>
          <div className="section-head">
            <h2 className="section-title">Albums</h2>
            <button className="show-all" onClick={() => goTo({ kind: 'albums' })}>
              Show all
            </button>
          </div>
          <div className="grid">
            {recentAlbums.map((entry) => (
              <AlbumCard key={JSON.stringify([entry.artist, entry.album])} entry={entry} goTo={goTo} />
            ))}
          </div>
        </>
      )}
      <h2 className="section-title">Playlists</h2>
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
            <p>{songCount(playlist.trackIds.length)}</p>
          </button>
        ))}
      </div>
    </>
  )
}
