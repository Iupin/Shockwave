import { memo, useCallback, useRef, type MouseEvent } from 'react'
import type { Track } from '../../../shared/types'
import { Icons } from '../icons'
import { coverUrl, formatDate, formatTime, isUnknownAlbum, isUnknownArtist } from '../lib/format'
import { nextSortOnHeader, orderedForPlay, type Sort, type TrackSortKey } from '../sorting'
import { useRowWindow } from '../useRowWindow'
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

interface TrackRowProps extends Omit<TrackActions, 'currentId' | 'likedSet' | 'playList'> {
  track: Track
  index: number
  playing: boolean
  liked: boolean
  onPlay: (track: Track) => void
}

const TrackRow = memo(function TrackRow({
  track,
  index,
  playing,
  liked,
  onPlay,
  onLike,
  onMenu,
  onEdit,
  onDelete,
  onAlbum,
  onArtist
}: TrackRowProps): JSX.Element {
  return (
    <tr
      className={`row ${playing ? 'playing' : ''}`}
      onDoubleClick={() => onPlay(track)}
      onContextMenu={(event) => onMenu(event, track.id)}
    >
      <td className="row-index">
        <span className="row-play" onClick={() => onPlay(track)}>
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
          <button className={`heart ${liked ? 'liked' : ''}`} onClick={() => onLike(track.id)}>
            <Icons.Heart filled={liked} />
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
  )
})

function Spacer({ height }: { height: number }): JSX.Element | null {
  if (height === 0) return null
  return (
    <tr aria-hidden="true">
      <td style={{ height, padding: 0 }} />
    </tr>
  )
}

function FilledTable({
  tracks,
  sort,
  onSort,
  currentId,
  likedSet,
  playList,
  ...rowActions
}: TrackTableProps): JSX.Element {
  const bodyRef = useRef<HTMLTableSectionElement>(null)
  const { first, end, padTop, padBottom } = useRowWindow(bodyRef, tracks)
  const play = useCallback(
    (track: Track): void => {
      const { queue, index } = orderedForPlay(tracks, track.id)
      playList(queue, index)
    },
    [tracks, playList]
  )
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
      <tbody ref={bodyRef}>
        <Spacer height={padTop} />
        {tracks.slice(first, end).map((track, offset) => (
          <TrackRow
            key={track.id}
            track={track}
            index={first + offset}
            playing={currentId === track.id}
            liked={likedSet.has(track.id)}
            onPlay={play}
            {...rowActions}
          />
        ))}
        <Spacer height={padBottom} />
      </tbody>
    </table>
  )
}

export const TrackTable = memo(function TrackTable(props: TrackTableProps): JSX.Element {
  if (props.tracks.length === 0) {
    return <p className="empty">Nothing here yet.</p>
  }
  return <FilledTable {...props} />
})
