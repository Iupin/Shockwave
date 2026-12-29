import { useEffect, useState } from 'react'
import { coverUrl } from '../lib/format'

interface Layer {
  key: number
  coverId?: string
}

export function Backdrop({ coverId }: { coverId?: string }): JSX.Element {
  const [layers, setLayers] = useState<Layer[]>([{ key: 0, coverId }])

  useEffect(() => {
    setLayers((prev) => {
      const top = prev[prev.length - 1]
      if (top.coverId === coverId) return prev
      const next = { key: top.key + 1, coverId }
      // Fades do not run while the window is hidden, so there would be nothing to drop the old layers.
      return document.hidden ? [next] : [...prev, next]
    })
  }, [coverId])

  const dropBeneath = (key: number): void => setLayers((prev) => prev.filter((layer) => layer.key >= key))

  return (
    <div className="backdrop" aria-hidden="true">
      {layers.map((layer) => {
        const url = coverUrl(layer)
        return (
          <div key={layer.key} className="backdrop-layer" onAnimationEnd={() => dropBeneath(layer.key)}>
            <div className="backdrop-image" style={url ? { backgroundImage: `url("${url}")` } : undefined} />
          </div>
        )
      })}
    </div>
  )
}
