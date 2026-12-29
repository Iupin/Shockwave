import { useEffect, useState } from 'react'
import { coverUrl } from '../lib/format'

interface Layer {
  key: number
  coverId?: string
}

const FADE_MS = 600

export function Backdrop({ coverId }: { coverId?: string }): JSX.Element {
  const [layers, setLayers] = useState<Layer[]>([{ key: 0, coverId }])

  useEffect(() => {
    setLayers((prev) => {
      const top = prev[prev.length - 1]
      return top.coverId === coverId ? prev : [...prev, { key: top.key + 1, coverId }]
    })
    // The margin keeps the old layer until the new one is certainly opaque.
    const handle = window.setTimeout(() => setLayers((prev) => prev.slice(-1)), FADE_MS + 100)
    return () => window.clearTimeout(handle)
  }, [coverId])

  return (
    <div className="backdrop" aria-hidden="true">
      {layers.map((layer) => {
        const url = coverUrl(layer)
        return (
          <div key={layer.key} className="backdrop-layer">
            <div className="backdrop-image" style={url ? { backgroundImage: `url("${url}")` } : undefined} />
          </div>
        )
      })}
    </div>
  )
}
