import { useLayoutEffect, useState, type RefObject } from 'react'
import { flushSync } from 'react-dom'
import { rowWindow, type RowWindow, type ScrollMetrics } from './lib/rowWindow'

/* Matches the row height of .track-table td in views.css. */
const ROW_HEIGHT = 60
const OVERSCAN = 8

function windowFor(metrics: ScrollMetrics, rowCount: number): RowWindow {
  return rowWindow({ ...metrics, rowHeight: ROW_HEIGHT, rowCount, overscan: OVERSCAN })
}

export function useRowWindow(bodyRef: RefObject<HTMLElement>, rows: readonly unknown[]): RowWindow {
  const [metrics, setMetrics] = useState<ScrollMetrics>(() => ({
    scrollTop: 0,
    viewportHeight: window.innerHeight,
    tableTop: 0
  }))

  useLayoutEffect(() => {
    const body = bodyRef.current
    const scroller = body?.closest('.content')
    if (!body || !scroller) return
    let frame = 0

    const measure = (): void => {
      const { scrollTop } = scroller
      const next: ScrollMetrics = {
        scrollTop,
        viewportHeight: scroller.clientHeight,
        tableTop: body.getBoundingClientRect().top - scroller.getBoundingClientRect().top + scrollTop
      }
      setMetrics((prev) => {
        const before = windowFor(prev, rows.length)
        const after = windowFor(next, rows.length)
        return before.first === after.first && before.end === after.end ? prev : next
      })
    }
    /* Synchronous, so the new rows are painted in the same frame as the scroll. */
    const update = (): void => {
      frame = 0
      flushSync(measure)
    }
    const onScroll = (): void => {
      if (!frame) frame = requestAnimationFrame(update)
    }

    measure()
    scroller.addEventListener('scroll', onScroll, { passive: true })
    const observer = new ResizeObserver(onScroll)
    observer.observe(scroller)
    return () => {
      cancelAnimationFrame(frame)
      scroller.removeEventListener('scroll', onScroll)
      observer.disconnect()
    }
  }, [bodyRef, rows])

  return windowFor(metrics, rows.length)
}
