import type { AppSettings, RepeatMode } from '../../../shared/types'
import { Icons } from '../icons'
import { coverUrl, formatTime, isUnknownAlbum, isUnknownArtist } from '../lib/format'
import type { Playback } from '../playback/usePlayback'
import { SyncButton } from '../SyncButton'
import type { TrackActions } from './TrackTable'

export function PlayerBar({
  playback,
  settings,
  updateSettings,
  actions,
  lyricsOpen,
  onToggleLyrics,
  aftershockInstalled,
  aftershockPromptSeen,
  onInstalled,
  onPromptSeen
}: {
  playback: Playback
  settings: AppSettings
  updateSettings: (patch: Partial<AppSettings>) => void
  actions: TrackActions
  lyricsOpen: boolean
  onToggleLyrics: () => void
  aftershockInstalled: boolean
  aftershockPromptSeen: boolean
  onInstalled: () => void
  onPromptSeen: () => void
}): JSX.Element {
  const { current, playing, elapsed, duration } = playback
  const { likedSet, onLike, onAlbum, onArtist } = actions
  return (
    <footer className={lyricsOpen ? 'player over-lyrics' : 'player'}>
      <div className="now">
        <div className="cover-sm">
          {coverUrl(current) ? <img src={coverUrl(current)} alt="" /> : <Icons.Note />}
        </div>
        <div>
          <strong>{current?.title ?? 'Nothing playing'}</strong>
          {current && !isUnknownArtist(current.artist) ? (
            <button className="album-link" onClick={() => onArtist(current)}>
              {current.artist}
            </button>
          ) : (
            <span>{current?.artist ?? 'Choose a track from your repository'}</span>
          )}
          {current && !isUnknownAlbum(current.album) && (
            <button className="album-link" onClick={() => onAlbum(current)}>
              {current.album}
            </button>
          )}
        </div>
        {current && (
          <button
            className={`heart ${likedSet.has(current.id) ? 'liked' : ''}`}
            onClick={() => onLike(current.id)}
          >
            <Icons.Heart filled={likedSet.has(current.id)} />
          </button>
        )}
        <button
          className={`player-icon ${lyricsOpen ? 'on' : ''}`}
          title="Lyrics"
          disabled={!current}
          onClick={onToggleLyrics}
        >
          <Icons.Lyrics />
        </button>
      </div>
      <div className="controls">
        <div className="control-row">
          <button
            className={settings.shuffle ? 'on' : ''}
            onClick={() => updateSettings({ shuffle: !settings.shuffle })}
            title="Shuffle"
          >
            <Icons.Shuffle />
          </button>
          <button onClick={playback.previous} title="Previous">
            <Icons.Prev />
          </button>
          <button className="play-main" onClick={playback.toggle} title={playing ? 'Pause' : 'Play'}>
            {playing ? <Icons.Pause /> : <Icons.Play />}
          </button>
          <button onClick={playback.next} title="Next">
            <Icons.Next />
          </button>
          <button
            className={settings.repeat !== 'off' ? 'on' : ''}
            onClick={() => {
              const order: RepeatMode[] = ['off', 'all', 'one']
              const next = order[(order.indexOf(settings.repeat) + 1) % order.length]
              updateSettings({ repeat: next })
            }}
            title={
              settings.repeat === 'one'
                ? 'Repeat song'
                : settings.repeat === 'all'
                  ? 'Repeat playlist'
                  : 'Repeat'
            }
          >
            {settings.repeat === 'one' ? <Icons.RepeatOne /> : <Icons.Repeat />}
          </button>
        </div>
        <div className="seek">
          <span className="time">{formatTime(elapsed)}</span>
          <input
            type="range"
            min={0}
            max={Number.isFinite(duration) && duration > 0 ? duration : current?.duration || 0}
            step={0.1}
            value={elapsed}
            onPointerDown={playback.beginSeek}
            onPointerUp={playback.endSeek}
            onChange={(event) => playback.seek(Number(event.target.value))}
          />
          <span className="time">
            {formatTime(Number.isFinite(duration) && duration > 0 ? duration : current?.duration || 0)}
          </span>
        </div>
      </div>
      <div className="volume-wrap">
        <SyncButton
          installed={aftershockInstalled}
          promptSeen={aftershockPromptSeen}
          onInstalled={onInstalled}
          onPromptSeen={onPromptSeen}
        />
        <Icons.Volume />
        <div className="volume">
          <input
            type="range"
            min={0}
            max={1}
            step={0.01}
            value={settings.volume}
            onChange={(event) => updateSettings({ volume: Number(event.target.value) })}
          />
        </div>
      </div>
    </footer>
  )
}
