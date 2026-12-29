import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  DEFAULT_ACCENT_HUE,
  NEUTRAL_PALETTE,
  contrastRatio,
  ensureContrast,
  extractPalette,
  panelColor,
  toCss,
  type Palette,
  type Rgb
} from '../src/renderer/src/theme/palette'

const WHITE: Rgb = { r: 255, g: 255, b: 255 }
const BLACK: Rgb = { r: 0, g: 0, b: 0 }

function solid(r: number, g: number, b: number, count = 1024, a = 255): Uint8ClampedArray {
  const pixels = new Uint8ClampedArray(count * 4)
  for (let i = 0; i < pixels.length; i += 4) pixels.set([r, g, b, a], i)
  return pixels
}

function join(...parts: Uint8ClampedArray[]): Uint8ClampedArray {
  return new Uint8ClampedArray(parts.flatMap((part) => [...part]))
}

function hueSat({ r, g, b }: Rgb): { hue: number; sat: number } {
  const max = Math.max(r, g, b) / 255
  const min = Math.min(r, g, b) / 255
  const delta = max - min
  if (delta === 0) return { hue: 0, sat: 0 }
  const sat = delta / (1 - Math.abs(max + min - 1))
  const [x, y, z] = [r / 255, g / 255, b / 255]
  const sector = max === x ? (y - z) / delta : max === y ? (z - x) / delta + 2 : (x - y) / delta + 4
  return { hue: (sector * 60 + 360) % 360, sat }
}

function assertHue(color: Rgb, expected: number, tolerance: number): void {
  const gap = Math.abs(hueSat(color).hue - expected)
  const distance = Math.min(gap, 360 - gap)
  assert.ok(distance <= tolerance, `hue of ${toCss(color)} is ${distance} degrees from ${expected}`)
}

function assertRatio(a: Rgb, b: Rgb, min: number, label: string): void {
  const ratio = contrastRatio(a, b)
  assert.ok(ratio >= min, `${label}: ${toCss(a)} on ${toCss(b)} is ${ratio}, expected >= ${min}`)
}

function assertReadable(palette: Palette): void {
  const panel = panelColor(palette.tint)
  assertRatio(palette.accent, panel, 4.5, 'accent')
  assertRatio(palette.text, panel, 7, 'text')
  assertRatio(palette.muted, panel, 4.5, 'muted')
  assertRatio(palette.accentText, palette.accent, 4.5, 'accentText')
}

test('contrastRatio spans 1 to 21', () => {
  assert.ok(Math.abs(contrastRatio(WHITE, BLACK) - 21) < 0.01)
  assert.equal(contrastRatio({ r: 90, g: 20, b: 200 }, { r: 90, g: 20, b: 200 }), 1)
})

test('ensureContrast lightens a dark colour until it is readable', () => {
  const panel = panelColor({ r: 20, g: 20, b: 60 })
  assertRatio(ensureContrast({ r: 20, g: 20, b: 120 }, panel, 4.5), panel, 4.5, 'lightened')
})

test('ensureContrast keeps a passing colour and falls back to white', () => {
  assert.deepEqual(ensureContrast({ r: 255, g: 200, b: 0 }, BLACK, 4.5), { r: 255, g: 200, b: 0 })
  assert.deepEqual(ensureContrast({ r: 200, g: 30, b: 40 }, WHITE, 4.5), { r: 200, g: 30, b: 40 })
  assert.deepEqual(ensureContrast({ r: 250, g: 200, b: 200 }, WHITE, 4.5), WHITE)
})

test('toCss separates channels with spaces', () => {
  assert.equal(toCss({ r: 1, g: 20, b: 255 }), '1 20 255')
})

test('a red cover gives a red accent', () => {
  const palette = extractPalette(solid(200, 30, 40))
  assertHue(palette.accent, hueSat({ r: 200, g: 30, b: 40 }).hue, 15)
  assertReadable(palette)
})

for (const [name, level] of [['black', 0], ['white', 255], ['grey', 128]] as const) {
  test(`a ${name} cover gives the default coloured accent`, () => {
    const palette = extractPalette(solid(level, level, level))
    assertHue(palette.accent, DEFAULT_ACCENT_HUE, 2)
    assert.ok(hueSat(palette.accent).sat >= 0.4)
    assertReadable(palette)
  })
}

test('the more common of two equally strong colours wins', () => {
  const palette = extractPalette(join(solid(220, 20, 20, 700), solid(20, 20, 220, 300)))
  assertHue(palette.accent, 0, 15)
  assertReadable(palette)
})

test('a small saturated area beats a large grey one', () => {
  const palette = extractPalette(join(solid(128, 128, 128, 900), solid(255, 140, 0, 100)))
  assertHue(palette.accent, hueSat({ r: 255, g: 140, b: 0 }).hue, 15)
  assertReadable(palette)
})

test('no pixels gives the neutral palette', () => {
  assert.deepEqual(extractPalette(new Uint8ClampedArray(0)), NEUTRAL_PALETTE)
})

test('transparent pixels are ignored', () => {
  const palette = extractPalette(join(solid(255, 0, 0, 900, 0), solid(20, 40, 220, 100)))
  assertHue(palette.accent, hueSat({ r: 20, g: 40, b: 220 }).hue, 15)
  assertReadable(palette)
  assert.deepEqual(extractPalette(solid(255, 0, 0, 64, 127)), NEUTRAL_PALETTE)
})

test('rgb(15,10,70) gives an accent that text is readable on', () => {
  assertReadable(extractPalette(solid(15, 10, 70, 1)))
})

test('every solid cover gives a readable accent and accent text', () => {
  for (let r = 0; r <= 255; r += 15) {
    for (let g = 0; g <= 255; g += 15) {
      for (let b = 0; b <= 255; b += 15) {
        const { tint, accent, accentText } = extractPalette(solid(r, g, b, 1))
        assertRatio(accentText, accent, 4.5, `accentText for cover ${r} ${g} ${b}`)
        assertRatio(accent, panelColor(tint), 4.5, `accent for cover ${r} ${g} ${b}`)
      }
    }
  }
})

function spread({ r, g, b }: Rgb): number {
  return Math.max(r, g, b) - Math.min(r, g, b)
}

for (const [r, g, b] of [[254, 255, 255], [254, 254, 252], [0, 0, 3]] as const) {
  test(`a nearly colourless rgb(${r},${g},${b}) cover gives a neutral tint`, () => {
    const palette = extractPalette(solid(r, g, b))
    assert.ok(spread(palette.tint) <= 12, `tint is ${toCss(palette.tint)}`)
    assertReadable(palette)
  })
}

test('a saturated cover keeps a coloured tint', () => {
  const { tint } = extractPalette(solid(200, 30, 40))
  assert.ok(spread(tint) >= 40, `tint is ${toCss(tint)}`)
})

test('a trailing partial pixel is ignored', () => {
  const palette = extractPalette(new Uint8ClampedArray([200, 30, 40, 255, 90]))
  assert.deepEqual(palette, extractPalette(solid(200, 30, 40, 1)))
})
