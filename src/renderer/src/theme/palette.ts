export interface Rgb {
  r: number
  g: number
  b: number
}

export interface Palette {
  tint: Rgb
  accent: Rgb
  accentText: Rgb
  text: Rgb
  muted: Rgb
}

interface Hsl {
  h: number
  s: number
  l: number
}

interface Bucket extends Rgb {
  count: number
}

const WHITE: Rgb = { r: 255, g: 255, b: 255 }
const INK: Rgb = { r: 11, g: 13, b: 18 }
const SCRIM: Rgb = { r: 8, g: 8, b: 12 }
const LIGHTEN_STEP = 0.02

export const DEFAULT_ACCENT_HUE = 218

export const NEUTRAL_PALETTE: Palette = {
  tint: { r: 27, g: 34, b: 48 },
  accent: { r: 122, g: 167, b: 255 },
  accentText: INK,
  text: WHITE,
  muted: { r: 184, g: 188, b: 198 }
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value))
}

function mix(from: Rgb, to: Rgb, amount: number): Rgb {
  const channel = (a: number, b: number): number => Math.round(a + (b - a) * amount)
  return { r: channel(from.r, to.r), g: channel(from.g, to.g), b: channel(from.b, to.b) }
}

function rgbToHsl(color: Rgb): Hsl {
  const r = color.r / 255
  const g = color.g / 255
  const b = color.b / 255
  const max = Math.max(r, g, b)
  const min = Math.min(r, g, b)
  const delta = max - min
  const l = (max + min) / 2
  if (delta === 0) return { h: 0, s: 0, l }
  const s = delta / (1 - Math.abs(2 * l - 1))
  let sector: number
  if (max === r) sector = (g - b) / delta
  else if (max === g) sector = (b - r) / delta + 2
  else sector = (r - g) / delta + 4
  return { h: (sector * 60 + 360) % 360, s, l }
}

function hslToRgb({ h, s, l }: Hsl): Rgb {
  const reach = s * Math.min(l, 1 - l)
  const channel = (offset: number): number => {
    const k = (offset + h / 30) % 12
    return Math.round(255 * (l - reach * Math.max(-1, Math.min(k - 3, 9 - k, 1))))
  }
  return { r: channel(0), g: channel(8), b: channel(4) }
}

function luminance(color: Rgb): number {
  const linear = (value: number): number => {
    const c = value / 255
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
  }
  return 0.2126 * linear(color.r) + 0.7152 * linear(color.g) + 0.0722 * linear(color.b)
}

export function contrastRatio(a: Rgb, b: Rgb): number {
  const first = luminance(a)
  const second = luminance(b)
  return (Math.max(first, second) + 0.05) / (Math.min(first, second) + 0.05)
}

export function panelColor(tint: Rgb): Rgb {
  return mix(tint, SCRIM, 0.78)
}

export function ensureContrast(color: Rgb, against: Rgb, min: number): Rgb {
  if (contrastRatio(color, against) >= min) return color
  const { h, s, l } = rgbToHsl(color)
  for (let lightness = l + LIGHTEN_STEP; lightness < 1; lightness += LIGHTEN_STEP) {
    const lighter = hslToRgb({ h, s, l: lightness })
    if (contrastRatio(lighter, against) >= min) return lighter
  }
  return WHITE
}

function pickAccent(buckets: Iterable<Bucket>, total: number): Hsl {
  let best: Hsl = { h: DEFAULT_ACCENT_HUE, s: 0.7, l: 0.65 }
  let bestScore = 0
  for (const { r, g, b, count } of buckets) {
    const share = count / total
    if (share < 0.03) continue
    const hsl = rgbToHsl({ r: r / count, g: g / count, b: b / count })
    if (hsl.s < 0.25 || hsl.l < 0.15 || hsl.l > 0.9) continue
    const score = hsl.s * Math.sqrt(share)
    if (score > bestScore) {
      best = hsl
      bestScore = score
    }
  }
  return best
}

function addPixel(bucket: Bucket, r: number, g: number, b: number): void {
  bucket.r += r
  bucket.g += g
  bucket.b += b
  bucket.count += 1
}

// HSL saturation blows up near black and white, so it is capped by the actual channel spread.
function tintFrom(average: Rgb): Rgb {
  const { h, s, l } = rgbToHsl(average)
  const chroma = Math.max(average.r, average.g, average.b) - Math.min(average.r, average.g, average.b)
  return hslToRgb({ h, s: Math.min(s, (chroma / 255) * 2, 0.6), l: clamp(l, 0.12, 0.32) })
}

export function extractPalette(pixels: Uint8ClampedArray): Palette {
  const buckets = new Map<number, Bucket>()
  const sum: Bucket = { r: 0, g: 0, b: 0, count: 0 }
  for (let i = 0; i + 3 < pixels.length; i += 4) {
    if (pixels[i + 3] < 128) continue
    const r = pixels[i]
    const g = pixels[i + 1]
    const b = pixels[i + 2]
    const key = ((r >> 4) << 8) | ((g >> 4) << 4) | (b >> 4)
    let bucket = buckets.get(key)
    if (!bucket) {
      bucket = { r: 0, g: 0, b: 0, count: 0 }
      buckets.set(key, bucket)
    }
    addPixel(bucket, r, g, b)
    addPixel(sum, r, g, b)
  }
  if (sum.count === 0) return NEUTRAL_PALETTE

  const tint = tintFrom({ r: sum.r / sum.count, g: sum.g / sum.count, b: sum.b / sum.count })
  const panel = panelColor(tint)

  const candidate = pickAccent(buckets.values(), sum.count)
  const panelSafe = ensureContrast(
    hslToRgb({ h: candidate.h, s: Math.max(candidate.s, 0.45), l: clamp(candidate.l, 0.5, 0.75) }),
    panel,
    4.5
  )
  const accent = contrastRatio(WHITE, panelSafe) >= 4.5 ? panelSafe : ensureContrast(panelSafe, INK, 4.5)

  return {
    tint,
    accent,
    accentText: contrastRatio(INK, accent) >= contrastRatio(WHITE, accent) ? INK : WHITE,
    text: WHITE,
    muted: ensureContrast(mix(tint, WHITE, 0.7), panel, 4.5)
  }
}

export function toCss(color: Rgb): string {
  return `${color.r} ${color.g} ${color.b}`
}
