import type { MouseEvent } from 'react'
import type { Track } from '../../../shared/types'
import { Icons } from '../icons'
import { coverUrl, formatDate, formatTime, isUnknownAlbum, isUnknownArtist } from '../lib/format'
import { nextSortOnHeader, orderedForPlay, type Sort, type TrackSortKey } from '../sorting'
import { SortArrow } from './SortMenu'

export interface TrackActions {
  currentId?: string
  likedSet: Set<string>
  playList: (tracks: Track[], index: number) => void
  onLike: (id: string) => void
  onMenu: (event: MouseEvent, trackId: string) => void
  onEdit: (track: Track) => void
  onDelete: (track: Track) => void
  onAlbum: (track: Track) => void
  onArtist: (track: Track) => void
}

export interface TrackTableProps extends TrackActions {
  tracks: Track[]
  sort?: Sort<TrackSortKey>
  onSort?: (next: Sort<TrackSortKey>) => void
}

function SortHeader({
  column,
  label,
  className,
  sort,
  onSort
}: {
  column: TrackSortKey
  label: string
  className?: string
  sort?: Sort<TrackSortKey>
  onSort?: (next: Sort<TrackSortKey>) => void
}): JSX.Element {
  if (!sort || !onSort) return <th className={className}>{label}</th>
  const active = sort.key === column
  return (
    <th className={className} aria-sort={active ? (sort.dir === 'asc' ? 'ascending' : 'descending') : 'none'}>
      <button
        className={`sort-head ${active ? 'active' : ''}`}
        title={`Sort by ${label.toLowerCase()}`}
        onClick={() => onSort(nextSortOnHeader(sort, column))}
      >
        {label}
        {active && <SortArrow dir={sort.dir} />}
      </button>
    </th>
  )
}

export function TrackTable({
  tracks,
  sort,
  onSort,
  currentId,
  likedSet,
  playList,
  onLike,
  onMenu,
  onEdit,
  onDelete,
  onAlbum,
  onArtist
}: TrackTableProps): JSX.Element {
  if (tracks.length === 0) {
    return <p className="empty">Nothing here yet.</p>
  }
  const play = (track: Track): void => {
    const { queue, index } = orderedForPlay(tracks, track.id)
    playList(queue, index)
  }
  return (
    <table className="track-table">
      <thead>
        <tr>
          <th className="col-index">#</th>
          <SortHeader column="title" label="Title" sort={sort} onSort={onSort} />
          <SortHeader column="album" label="Album" className="col-album" sort={sort} onSort={onSort} />
          <SortHeader column="addedAt" label="Date added" className="col-added" sort={sort} onSort={onSort} />
          <th className="col-actions"></th>
          <SortHeader column="duration" label="Duration" className="col-time" sort={sort} onSort={onSort} />
        </tr>
      </thead>
      <tbody>
        {tracks.map((track, index) => (
          <tr
            key={track.id}
            className={`row ${currentId === track.id ? 'playing' : ''}`}
            onDoubleClick={() => play(track)}
            onContextMenu={(event) => onMenu(event, track.id)}
          >
            <td className="row-index">
              <span className="row-play" onClick={() => play(track)}>
                <Icons.Play />
              </span>
              <span className="index-num">{index + 1}</span>
            </td>
            <td>
              <div className="track-cell">
                <div className="cover-sm">
                  {coverUrl(track) ? <img src={coverUrl(track)} alt="" /> : <Icons.Note />}
                </div>
                <div className="track-text">
                  <div className="row-title" title={track.title}>{track.title}</div>
                  {isUnknownArtist(track.artist) ? (
                    <div className="row-sub">{track.artist}</div>
                  ) : (
                    <button
                      className="album-link"
                      onClick={(event) => {
                        event.stopPropagation()
                        onArtist(track)
                      }}
                      onDoubleClick={(event) => event.stopPropagation()}
                    >
                      {track.artist}
                    </button>
                  )}
                </div>
              </div>
            </td>
            <td>
              {isUnknownAlbum(track.album) ? (
                <span className="row-sub">{track.album}</span>
              ) : (
                <button
                  className="album-link"
                  onClick={(event) => {
                    event.stopPropagation()
                    onAlbum(track)
                  }}
                  onDoubleClick={(event) => event.stopPropagation()}
                >
                  {track.album}
                </button>
              )}
            </td>
            <td className="col-added">{formatDate(track.addedAt)}</td>
            <td>
              <div className="row-actions">
                <button className={`heart ${likedSet.has(track.id) ? 'liked' : ''}`} onClick={() => onLike(track.id)}>
                  <Icons.Heart filled={likedSet.has(track.id)} />
                </button>
                <button
                  className="row-edit"
                  title="Edit details"
                  onClick={(event) => {
                    event.stopPropagation()
                    onEdit(track)
                  }}
                >
                  <Icons.Edit />
                </button>
                <button
                  className="row-delete"
                  title="Delete song"
                  onClick={(event) => {
                    event.stopPropagation()
                    onDelete(track)
                  }}
                >
                  <Icons.Trash />
                </button>
              </div>
            </td>
            <td className="duration">{formatTime(track.duration)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}
