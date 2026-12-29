import { useState } from 'react'
import { AftershockInstall } from '../AftershockInstall'
import type { AudioPrefs } from '../audio/useAudioPrefs'
import { loudnessText, useLoudnessProgress } from '../audio/useLoudnessProgress'
import { Equaliser } from './Equaliser'
import { Modal } from './Modal'
import { Toggle } from './Toggle'

function AudioSettings({
  prefs,
  failed,
  sampleRate
}: {
  prefs: AudioPrefs
  failed: boolean
  sampleRate: number
}): JSX.Element {
  const progress = useLoudnessProgress()
  const help = progress.available
    ? 'Plays every song at the same loudness. Your files are not changed.'
    : 'New songs cannot be measured because ffmpeg is missing.'
  return (
    <section className="audio-settings" aria-label="Audio">
      {failed && <p className="audio-note">Audio processing is unavailable on this device.</p>}
      <div className="setting-row">
        <div>
          <strong>
            Normalise volume
            {progress.running && progress.total > 0 && <span className="setting-status">{loudnessText(progress)}</span>}
          </strong>
          <p className="row-sub">{help}</p>
        </div>
        <Toggle
          label="Normalise volume"
          on={prefs.normalise}
          disabled={failed || (!progress.available && !prefs.normalise)}
          onChange={prefs.setNormalise}
        />
      </div>
      <Equaliser eq={prefs.eq} disabled={failed} sampleRate={sampleRate} onChange={prefs.setEq} />
    </section>
  )
}

export function SettingsModal({
  open,
  enabled,
  canReinstall,
  audioPrefs,
  audioFailed,
  sampleRate,
  onClose,
  onToggle,
  onInstalled
}: {
  open: boolean
  enabled: boolean
  canReinstall: boolean
  audioPrefs: AudioPrefs
  audioFailed: boolean
  sampleRate: number
  onClose: () => void
  onToggle: (value: boolean) => void | Promise<void>
  onInstalled: () => void
}): JSX.Element {
  const [reinstall, setReinstall] = useState(false)
  return (
    <>
      {open && (
        <Modal className="settings-modal" onClose={onClose}>
          <h2>Settings</h2>
          <AudioSettings prefs={audioPrefs} failed={audioFailed} sampleRate={sampleRate} />
          <div className="setting-row">
            <div>
              <strong>Discord Rich Presence</strong>
              <p className="row-sub">
                Show Shockwave on Discord, including the song you are playing and a duration bar.
              </p>
            </div>
            <Toggle label="Discord Rich Presence" on={enabled} onChange={(value) => void onToggle(value)} />
          </div>
          <div className="setting-row">
            <div>
              <strong>Reinstall Aftershock</strong>
              <p className="row-sub">
                {canReinstall
                  ? 'Install Aftershock on your phone again over wireless debugging.'
                  : 'Available after Aftershock has been installed once.'}
              </p>
            </div>
            <button
              className="ghost"
              disabled={!canReinstall}
              onClick={() => {
                onClose()
                setReinstall(true)
              }}
            >
              Reinstall
            </button>
          </div>
          <div className="modal-actions">
            <button className="primary" onClick={onClose}>
              Done
            </button>
          </div>
        </Modal>
      )}
      {reinstall && (
        <AftershockInstall
          onClose={() => setReinstall(false)}
          onInstalled={onInstalled}
        />
      )}
    </>
  )
}
