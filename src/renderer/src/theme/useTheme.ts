import { useEffect, useRef, useState } from 'react'
import type { Track } from '../../../shared/types'
import { coverUrl } from '../lib/format'
import { extractPalette, NEUTRAL_PALETTE, panelColor, toCss, type Palette } from './palette'
import { pickStartupTrack, themeTrackFor } from './themeSource'

const SAMPLE_SIZE = 32

function applyPalette(palette: Palette): void {
  const { style } = document.documentElement
  const tint = toCss(palette.tint)
  const panel = toCss(panelColor(palette.tint))
  const accent = toCss(palette.accent)
  const accentText = toCss(palette.accentText)
  const muted = toCss(palette.muted)

  style.setProperty('--tint-rgb', tint)
  style.setProperty('--panel-rgb', panel)
  style.setProperty('--accent-rgb', accent)
  style.setProperty('--accent-text-rgb', accentText)
  style.setProperty('--text-rgb', toCss(palette.text))
  style.setProperty('--muted-rgb', muted)

  style.setProperty('--tint-color', `rgb(${tint})`)
  style.setProperty('--panel-color', `rgb(${panel})`)
  style.setProperty('--accent', `rgb(${accent})`)
  style.setProperty('--accent-text', `rgb(${accentText})`)
  style.setProperty('--theme-muted', `rgb(${muted})`)
}

function loadPixels(url: string): Promise<Uint8ClampedArray> {
  return new Promise((resolve, reject) => {
    const image = new Image()
    image.onerror = () => reject(new Error('Cover failed to load'))
    image.onload = () => {
      try {
        const canvas = document.createElement('canvas')
        canvas.width = SAMPLE_SIZE
        canvas.height = SAMPLE_SIZE
        const context = canvas.getContext('2d')
        if (!context) throw new Error('Canvas is unavailable')
        context.drawImage(image, 0, 0, SAMPLE_SIZE, SAMPLE_SIZE)
        resolve(context.getImageData(0, 0, SAMPLE_SIZE, SAMPLE_SIZE).data)
      } catch (error) {
        reject(error)
      }
    }
    image.src = url
  })
}

export function useTheme(tracks: Track[], current: Track | undefined): { coverId: string | undefined } {
  const [coverId, setCoverId] = useState<string>()
  const started = useRef(false)
  const lastThemed = useRef<Track>()
  const request = useRef(0)
  const palettes = useRef(new Map<string, Palette>())

  const themeFrom = async (track: Track): Promise<void> => {
    const url = coverUrl(track)
    if (!track.coverId || !url) return
    const ticket = ++request.current
    try {
      const palette = palettes.current.get(track.coverId) ?? extractPalette(await loadPixels(url))
      palettes.current.set(track.coverId, palette)
      if (request.current !== ticket) return
      lastThemed.current = track
      applyPalette(palette)
      setCoverId(track.coverId)
    } catch {
      return
    }
  }

  useEffect(() => {
    if (started.current || tracks.length === 0) return
    started.current = true
    const track = pickStartupTrack(tracks, Math.random)
    if (track) void themeFrom(track)
    else applyPalette(NEUTRAL_PALETTE)
  }, [tracks])

  useEffect(() => {
    const track = themeTrackFor(current, lastThemed.current)
    if (track) void themeFrom(track)
  }, [current?.id, current?.coverId])

  return { coverId }
}
