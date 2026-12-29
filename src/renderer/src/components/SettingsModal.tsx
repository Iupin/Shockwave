import { useState } from 'react'
import { AftershockInstall } from '../AftershockInstall'

export function SettingsModal({
  open,
  enabled,
  canReinstall,
  onClose,
  onToggle,
  onInstalled
}: {
  open: boolean
  enabled: boolean
  canReinstall: boolean
  onClose: () => void
  onToggle: (value: boolean) => void | Promise<void>
  onInstalled: () => void
}): JSX.Element {
  const [reinstall, setReinstall] = useState(false)
  return (
    <>
      {open && (
        <div className="modal-back" onClick={onClose}>
          <div className="modal" onClick={(event) => event.stopPropagation()}>
            <h2>Settings</h2>
            <div className="setting-row">
              <div>
                <strong>Discord Rich Presence</strong>
                <p className="row-sub">
                  Show Shockwave on Discord, including the song you are playing and a duration bar.
                </p>
              </div>
              <button
                className={`toggle${enabled ? ' on' : ''}`}
                role="switch"
                aria-checked={enabled}
                onClick={() => void onToggle(!enabled)}
              >
                <span className="toggle-knob" />
              </button>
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
          </div>
        </div>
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
