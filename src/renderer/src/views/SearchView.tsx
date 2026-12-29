import type { ImportProgress, Playlist, Track, YoutubeHit } from '../../../shared/types'
import { TrackTable, type TrackActions } from '../components/TrackTable'
import { YoutubeOffer } from '../components/YoutubeOffer'
import { Icons } from '../icons'
import type { View } from './view'

export function SearchView({
  query,
  searchTracks,
  searchPlaylists,
  youtubeState,
  youtubeHits,
  downloadingYoutube,
  importProgress,
  onDownload,
  goTo,
  actions
}: {
  query: string
  searchTracks: Track[]
  searchPlaylists: Playlist[]
  youtubeState: 'idle' | 'loading' | 'missing'
  youtubeHits: YoutubeHit[]
  downloadingYoutube: boolean
  importProgress: ImportProgress | null
  onDownload: (hit: YoutubeHit) => void
  goTo: (next: View) => void
  actions: TrackActions
}): JSX.Element {
  return (
    <>
      <h2 className="section-title">{query ? `Results for “${query}”` : 'Search your repository'}</h2>
      {searchPlaylists.length > 0 && (
        <>
          <h3 className="section-title">Playlists</h3>
          <div className="grid">
            {searchPlaylists.map((playlist) => (
              <button
                key={playlist.id}
                className="card"
                onClick={() => goTo({ kind: 'playlist', id: playlist.id })}
              >
                <div className="cover-lg">
                  <Icons.Playlist />
                </div>
                <h3>{playlist.name}</h3>
                <p>Playlist</p>
              </button>
            ))}
          </div>
        </>
      )}
      {query.trim() && searchTracks.length === 0 && (
        <YoutubeOffer
          state={youtubeState}
          hits={youtubeHits}
          downloading={downloadingYoutube}
          progress={importProgress}
          onDownload={onDownload}
        />
      )}
      {searchTracks.length > 0 && <TrackTable tracks={searchTracks} {...actions} />}
    </>
  )
}
