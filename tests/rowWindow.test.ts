import { test } from 'node:test'
import assert from 'node:assert/strict'
import { rowWindow, type RowWindowInput } from '../src/renderer/src/lib/rowWindow'

const base: RowWindowInput = {
  scrollTop: 0,
  viewportHeight: 600,
  tableTop: 100,
  rowHeight: 60,
  rowCount: 1000,
  overscan: 5
}

function windowOf(patch: Partial<RowWindowInput>): ReturnType<typeof rowWindow> {
  const input = { ...base, ...patch }
  const result = rowWindow(input)
  const rendered = (result.end - result.first) * input.rowHeight
  assert.equal(result.padTop + rendered + result.padBottom, input.rowCount * input.rowHeight, 'full height is kept')
  return result
}

test('a list at the top of the page renders the visible rows and the overscan below', () => {
  assert.deepEqual(windowOf({}), { first: 0, end: 14, padTop: 0, padBottom: 986 * 60 })
})

test('a list inside the viewport renders overscan on both sides', () => {
  assert.deepEqual(windowOf({ scrollTop: 6100 }), { first: 95, end: 115, padTop: 95 * 60, padBottom: 885 * 60 })
})

test('a list wholly above the viewport renders no more than its last rows', () => {
  assert.deepEqual(windowOf({ scrollTop: 100 + 60000 }), { first: 995, end: 1000, padTop: 995 * 60, padBottom: 0 })
  assert.deepEqual(windowOf({ scrollTop: 90000 }), { first: 1000, end: 1000, padTop: 60000, padBottom: 0 })
})

test('a list wholly below the viewport renders no more than its first rows', () => {
  assert.deepEqual(windowOf({ tableTop: 600 }), { first: 0, end: 5, padTop: 0, padBottom: 995 * 60 })
  assert.deepEqual(windowOf({ tableTop: 5000 }), { first: 0, end: 0, padTop: 0, padBottom: 60000 })
})

test('zero rows give an empty window', () => {
  assert.deepEqual(windowOf({ rowCount: 0 }), { first: 0, end: 0, padTop: 0, padBottom: 0 })
  assert.deepEqual(windowOf({ rowCount: 0, scrollTop: 5000 }), { first: 0, end: 0, padTop: 0, padBottom: 0 })
})

test('fewer rows than a screen are always all rendered', () => {
  for (const scrollTop of [0, 250.5, 5000]) {
    assert.deepEqual(windowOf({ rowCount: 10, scrollTop, overscan: 0 }), { first: 0, end: 10, padTop: 0, padBottom: 0 })
  }
})

test('overscan is clamped at both ends', () => {
  assert.deepEqual(windowOf({ scrollTop: 100 + 2 * 60 }), { first: 0, end: 17, padTop: 0, padBottom: 983 * 60 })
  assert.deepEqual(windowOf({ scrollTop: 100 + 988 * 60 }), { first: 983, end: 1000, padTop: 983 * 60, padBottom: 0 })
})

test('partly visible rows at a non-integer offset are rendered', () => {
  const result = windowOf({ scrollTop: 6100.4, tableTop: 99.6, overscan: 0 })
  assert.deepEqual(result, { first: 100, end: 111, padTop: 6000, padBottom: 889 * 60 })
  assert.deepEqual(windowOf({ scrollTop: 6099.5, overscan: 0 }).first, 99)
})
