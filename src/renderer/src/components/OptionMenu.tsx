import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { Icons } from '../icons'

const WIDTH = 220
const EDGE = 8

interface Place {
  left: number
  top: number
  maxHeight: number
}

function placeBelow(button: HTMLElement): Place {
  const rect = button.getBoundingClientRect()
  const left = Math.min(rect.right - WIDTH, window.innerWidth - WIDTH - EDGE)
  const top = rect.bottom + 6
  return { left: Math.max(EDGE, left), top, maxHeight: Math.min(400, window.innerHeight - top - EDGE) }
}

export function OptionMenu<V extends string | null>({
  options,
  value,
  name,
  activeMark,
  disabled = false,
  children,
  onPick
}: {
  options: { value: V; label: string }[]
  value: V
  name: string
  activeMark?: ReactNode
  disabled?: boolean
  children: ReactNode
  onPick: (value: V) => void
}): JSX.Element {
  const [place, setPlace] = useState<Place | null>(null)
  const buttonRef = useRef<HTMLButtonElement>(null)
  const menuRef = useRef<HTMLDivElement>(null)

  const open = (): void => {
    if (buttonRef.current) setPlace(placeBelow(buttonRef.current))
  }

  const closeToButton = (): void => {
    setPlace(null)
    buttonRef.current?.focus({ preventScroll: true })
  }

  useLayoutEffect(() => {
    const menu = menuRef.current
    if (!place || !menu) return
    const target = menu.querySelector<HTMLElement>('[aria-checked="true"]') ?? menu.querySelector('button')
    target?.focus()
  }, [place])

  useEffect(() => {
    if (!place) return
    const onPointerDown = (event: PointerEvent): void => {
      const target = event.target as Node
      if (!menuRef.current?.contains(target) && !buttonRef.current?.contains(target)) setPlace(null)
    }
    const onScroll = (event: Event): void => {
      if ((event.target as Node).contains(buttonRef.current)) setPlace(null)
    }
    const onResize = (): void => setPlace(null)
    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.key === 'Tab') {
        closeToButton()
        return
      }
      if (event.key === 'Escape') {
        event.preventDefault()
        closeToButton()
        return
      }
      const items = [...(menuRef.current?.querySelectorAll('button') ?? [])]
      const index = items.findIndex((item) => item === document.activeElement)
      const targets: Record<string, number> = {
        ArrowDown: (index + 1) % items.length,
        ArrowUp: index <= 0 ? items.length - 1 : index - 1,
        Home: 0,
        End: items.length - 1
      }
      const next = items[targets[event.key]]
      if (!next) return
      event.preventDefault()
      next.focus()
    }
    window.addEventListener('pointerdown', onPointerDown, true)
    window.addEventListener('scroll', onScroll, true)
    window.addEventListener('resize', onResize)
    window.addEventListener('keydown', onKeyDown)
    return () => {
      window.removeEventListener('pointerdown', onPointerDown, true)
      window.removeEventListener('scroll', onScroll, true)
      window.removeEventListener('resize', onResize)
      window.removeEventListener('keydown', onKeyDown)
    }
  }, [place])

  return (
    <>
      <button
        ref={buttonRef}
        className="ghost option-btn"
        disabled={disabled}
        title={name}
        aria-label={name}
        aria-haspopup="menu"
        aria-expanded={place !== null}
        onClick={() => (place ? setPlace(null) : open())}
        onKeyDown={(event) => {
          if (place || event.key !== 'ArrowDown') return
          event.preventDefault()
          // Opening attaches the menu's own key listener in time to receive this same event.
          event.stopPropagation()
          open()
        }}
      >
        {children}
      </button>
      {place &&
        createPortal(
          <div ref={menuRef} className="menu option-menu glass glass-strong" role="menu" aria-label={name} style={place}>
            {options.map((option) => {
              const active = option.value === value
              return (
                <button
                  key={option.value ?? ''}
                  role="menuitemradio"
                  aria-checked={active}
                  tabIndex={-1}
                  onClick={() => {
                    closeToButton()
                    onPick(option.value)
                  }}
                >
                  <span className="option-check">{active && <Icons.Check />}</span>
                  <span className="option-label">{option.label}</span>
                  {active && activeMark}
                </button>
              )
            })}
          </div>,
          document.body
        )}
    </>
  )
}
