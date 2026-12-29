export interface ScrollMetrics {
  scrollTop: number
  viewportHeight: number
  tableTop: number
}

export interface RowWindowInput extends ScrollMetrics {
  rowHeight: number
  rowCount: number
  overscan: number
}

export interface RowWindow {
  first: number
  end: number
  padTop: number
  padBottom: number
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value))
}

export function rowWindow({
  scrollTop,
  viewportHeight,
  tableTop,
  rowHeight,
  rowCount,
  overscan
}: RowWindowInput): RowWindow {
  if (rowCount * rowHeight <= viewportHeight) return { first: 0, end: rowCount, padTop: 0, padBottom: 0 }
  const top = scrollTop - tableTop
  const first = clamp(Math.floor(top / rowHeight) - overscan, 0, rowCount)
  const end = clamp(Math.ceil((top + viewportHeight) / rowHeight) + overscan, first, rowCount)
  return { first, end, padTop: first * rowHeight, padBottom: (rowCount - end) * rowHeight }
}
