import { useMemo } from 'react'
import type { Track } from '../../../shared/types'
import { Icons } from '../icons'
import { coverUrl, songCount } from '../lib/format'
import { artistsOf, sortArtists } from '../sorting'
import type { View } from './view'

export function ArtistsView({ tracks, goTo }: { tracks: Track[]; goTo: (next: View) => void }): JSX.Element {
  const artists = useMemo(() => sortArtists(artistsOf(tracks), { key: 'name', dir: 'asc' }), [tracks])
  return (
    <>
      <h2 className="section-title">Artists</h2>
      {artists.length === 0 ? (
        <p className="empty">Nothing here yet.</p>
      ) : (
        <div className="grid">
          {artists.map((entry) => (
            <button
              key={entry.artist}
              className="card artist-card"
              onClick={() => goTo({ kind: 'artist', artist: entry.artist })}
            >
              <div className="cover-lg">
                {coverUrl(entry) ? <img src={coverUrl(entry)} alt="" loading="lazy" /> : <Icons.Artist />}
              </div>
              <h3 title={entry.artist}>{entry.artist}</h3>
              <p>{songCount(entry.count)}</p>
            </button>
          ))}
        </div>
      )}
    </>
  )
}
