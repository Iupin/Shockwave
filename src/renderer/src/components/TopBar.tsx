import { useState } from 'react'
import type { ImportProgress } from '../../../shared/types'
import { Icons } from '../icons'
import { UpdateButton } from '../UpdateButton'

export function TopBar({
  canGoBack,
  canGoForward,
  back,
  forward,
  query,
  setQuery,
  openSearch,
  onSearchEnter,
  onImportUrl,
  onSettings,
  appVersion,
  repositoryPath
}: {
  canGoBack: boolean
  canGoForward: boolean
  back: () => void
  forward: () => void
  query: string
  setQuery: (value: string) => void
  openSearch: () => void
  onSearchEnter: () => void
  onImportUrl: () => void
  onSettings: () => void
  appVersion: string
  repositoryPath: string
}): JSX.Element {
  return (
    <div className="topbar">
      <div className="history">
        <button className="round" onClick={back} disabled={!canGoBack}>
          <Icons.ChevronLeft />
        </button>
        <button className="round" onClick={forward} disabled={!canGoForward}>
          <Icons.ChevronRight />
        </button>
      </div>
      <div className="search-wrap">
        <label className="search-box">
          <Icons.Search />
          <input
            placeholder="What do you want to play?"
            value={query}
            onChange={(event) => {
              setQuery(event.target.value)
              openSearch()
            }}
            onFocus={openSearch}
            onKeyDown={(event) => {
              if (event.key === 'Enter') onSearchEnter()
            }}
          />
        </label>
        <button className="import-btn" onClick={onImportUrl}>
          Import URL
        </button>
      </div>
      <button className="round" title="Settings" onClick={onSettings}>
        <Icons.Gear />
      </button>
      <UpdateButton version={appVersion} />
      <button className="repo-chip" onClick={() => void window.shockwave.openRepository()}>
        {repositoryPath}
      </button>
    </div>
  )
}

export function ImportUrlModal({
  open,
  importProgress,
  onClose,
  onImported
}: {
  open: boolean
  importProgress: ImportProgress | null
  onClose: () => void
  onImported: () => void
}): JSX.Element | null {
  const [urlValue, setUrlValue] = useState('')
  if (!open) return null
  return (
    <div className="modal-back" onClick={onClose}>
      <div className="modal" onClick={(event) => event.stopPropagation()}>
        <h2>Import from URL</h2>
        <p>
          Paste a video or audio link. Shockwave saves the best available audio, and if the
          video is a song it looks up the official title, artist, and artwork.
        </p>
        <input
          autoFocus
          placeholder="https://"
          value={urlValue}
          onChange={(event) => setUrlValue(event.target.value)}
        />
        {importProgress && (
          <div className="progress">
            {importProgress.message}
            {importProgress.percent != null ? ` ${Math.round(importProgress.percent)}%` : ''}
          </div>
        )}
        <div className="modal-actions">
          <button className="ghost" onClick={onClose}>
            Cancel
          </button>
          <button
            className="primary"
            onClick={async () => {
              try {
                await window.shockwave.importUrl(urlValue)
                setUrlValue('')
                onClose()
                onImported()
              } catch {
                /* progress event already carries the error */
              }
            }}
          >
            Import
          </button>
        </div>
      </div>
    </div>
  )
}
