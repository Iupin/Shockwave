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
      // Fades do not run while the window is hidden: swap the cover in place, or they would all play on return.
      if (document.hidden) return [...prev.slice(0, -1), { ...top, coverId }]
      return [...prev, { key: top.key + 1, coverId }]
    })
  }, [coverId])

  const dropBeneath = (key: number): void => setLayers((prev) => prev.filter((layer) => layer.key >= key))

  return (
    <div className="backdrop" aria-hidden="true">
      {layers.map((layer) => {
        const url = coverUrl(layer)
        return (
          <div
            key={layer.key}
            className={layer.key === 0 ? 'backdrop-layer' : 'backdrop-layer fade-in'}
            onAnimationEnd={() => dropBeneath(layer.key)}
          >
            <div className="backdrop-image" style={url ? { backgroundImage: `url("${url}")` } : undefined} />
          </div>
        )
      })}
    </div>
  )
}
