import { useId, useMemo, useRef, type KeyboardEvent, type PointerEvent } from 'react'
import {
  clampGain,
  EQ_FREQUENCIES,
  EQ_PRESETS,
  EQ_RANGE_DB,
  FLAT,
  gainForY,
  presetIdFor,
  responseDb,
  xForFrequency,
  yForGain,
  type EqState
} from '../audio/eq'
import { Icons } from '../icons'
import { OptionMenu } from './OptionMenu'
import { Toggle } from './Toggle'

const LEFT = 36
const PLOT_WIDTH = 590
const PLOT_HEIGHT = 206
const WIDTH = LEFT + PLOT_WIDTH + 4
const HEIGHT = PLOT_HEIGHT + 24
const GRID_DB = [12, 6, 0, -6, -12]
const SAMPLES = Array.from({ length: 128 }, (_, index) => 20 * 1000 ** (index / 127))
const PRESET_OPTIONS = EQ_PRESETS.map(({ id, label }) => ({ value: id, label }))

function signed(db: number): string {
  return `${db > 0 ? '+' : db < 0 ? '−' : ''}${Math.abs(db)}`
}

function shortHertz(hz: number): string {
  return hz < 1000 ? String(hz) : `${hz / 1000}k`
}

function linePath(gains: readonly number[], sampleRate: number): string {
  return responseDb(gains, SAMPLES, sampleRate)
    .map((db, index) => {
      const x = LEFT + xForFrequency(SAMPLES[index], PLOT_WIDTH)
      return `${index === 0 ? 'M' : 'L'}${x.toFixed(1)} ${yForGain(db, PLOT_HEIGHT).toFixed(2)}`
    })
    .join('')
}

function gainForKey(event: KeyboardEvent, gain: number): number | null {
  const step = event.shiftKey ? 0.5 : 1
  if (event.key === 'ArrowUp') return gain + step
  if (event.key === 'ArrowDown') return gain - step
  if (event.key === 'Home') return EQ_RANGE_DB
  if (event.key === 'End') return -EQ_RANGE_DB
  return event.key === 'Delete' ? 0 : null
}

export function Equaliser({
  eq,
  disabled,
  sampleRate,
  onChange
}: {
  eq: EqState
  disabled: boolean
  sampleRate: number
  onChange: (next: EqState) => void
}): JSX.Element {
  const id = useId()
  const svgRef = useRef<SVGSVGElement>(null)
  // The distance from the pointer to the handle's centre, so that grabbing its edge does not move it.
  const grab = useRef<{ pointerId: number; band: number; offset: number } | null>(null)
  const active = eq.enabled && !disabled
  const line = useMemo(
    () => linePath(active ? eq.gains : FLAT.gains, sampleRate),
    [active, eq.gains, sampleRate]
  )
  const presetId = presetIdFor(eq.gains)
  const presetLabel = EQ_PRESETS.find((preset) => preset.id === presetId)?.label ?? 'Custom'

  const setGain = (band: number, db: number): void => {
    const gain = clampGain(db)
    if (gain === eq.gains[band]) return
    onChange({ ...eq, gains: eq.gains.map((current, index) => (index === band ? gain : current)) })
  }

  const pointerY = (event: PointerEvent): number => {
    const rect = svgRef.current?.getBoundingClientRect()
    return rect ? ((event.clientY - rect.top) * HEIGHT) / rect.height : 0
  }

  const onPointerDown = (event: PointerEvent<SVGGElement>, band: number): void => {
    if (disabled || grab.current || event.button !== 0) return
    event.currentTarget.setPointerCapture(event.pointerId)
    grab.current = {
      pointerId: event.pointerId,
      band,
      offset: pointerY(event) - yForGain(eq.gains[band], PLOT_HEIGHT)
    }
  }

  const onPointerMove = (event: PointerEvent, band: number): void => {
    const held = grab.current
    if (held?.pointerId !== event.pointerId || held.band !== band) return
    setGain(band, gainForY(pointerY(event) - held.offset, PLOT_HEIGHT))
  }

  const onKeyDown = (event: KeyboardEvent, band: number): void => {
    const gain = gainForKey(event, eq.gains[band])
    if (disabled || gain === null) return
    event.preventDefault()
    setGain(band, gain)
  }

  return (
    <div className={`equaliser${active ? '' : ' off'}`}>
      <div className="equaliser-head">
        <strong>Equaliser</strong>
        <OptionMenu
          options={PRESET_OPTIONS}
          value={presetId}
          name={`Equaliser preset: ${presetLabel}`}
          disabled={disabled}
          onPick={(picked) => {
            const preset = EQ_PRESETS.find((option) => option.id === picked)
            if (preset) onChange({ ...eq, gains: [...preset.gains] })
          }}
        >
          <span className="option-label">{presetLabel}</span>
          <Icons.ChevronDown />
        </OptionMenu>
        <button
          className="ghost option-btn"
          disabled={disabled}
          onClick={() => onChange({ ...eq, gains: [...FLAT.gains] })}
        >
          Reset
        </button>
        <Toggle
          label="Equaliser"
          on={eq.enabled}
          disabled={disabled}
          onChange={(enabled) => onChange({ ...eq, enabled })}
        />
      </div>
      <svg ref={svgRef} className="eq-plot" viewBox={`0 0 ${WIDTH} ${HEIGHT}`} role="group" aria-label="Equaliser bands">
        <defs>
          <linearGradient id={`${id}fill`} x1="0" y1="0" x2="0" y2="1">
            <stop className="eq-fill-top" offset="0" />
            <stop className="eq-fill-bottom" offset="1" />
          </linearGradient>
          <clipPath id={`${id}clip`}>
            <rect x={LEFT} width={PLOT_WIDTH} height={PLOT_HEIGHT} rx="8" />
          </clipPath>
        </defs>
        <rect className="eq-well" x={LEFT} width={PLOT_WIDTH} height={PLOT_HEIGHT} rx="8" />
        <g aria-hidden="true">
          {GRID_DB.map((db) => (
            <g key={db}>
              <line
                className={db === 0 ? 'eq-grid zero' : 'eq-grid'}
                x1={LEFT}
                x2={LEFT + PLOT_WIDTH}
                y1={yForGain(db, PLOT_HEIGHT)}
                y2={yForGain(db, PLOT_HEIGHT)}
              />
              <text className="eq-label" x={LEFT - 8} y={yForGain(db, PLOT_HEIGHT) + 4} textAnchor="end">
                {signed(db)}
              </text>
            </g>
          ))}
          <text className="eq-label" x={LEFT - 8} y={HEIGHT - 5} textAnchor="end">
            Hz
          </text>
        </g>
        <g clipPath={`url(#${id}clip)`} aria-hidden="true">
          <path d={`${line}V${PLOT_HEIGHT}H${LEFT}Z`} fill={`url(#${id}fill)`} />
          <path className="eq-line" d={line} />
        </g>
        {EQ_FREQUENCIES.map((hz, band) => {
          const gain = eq.gains[band]
          const x = LEFT + xForFrequency(hz, PLOT_WIDTH)
          const y = yForGain(gain, PLOT_HEIGHT)
          return (
            <g
              key={hz}
              className="eq-band"
              role="slider"
              tabIndex={disabled ? -1 : 0}
              aria-label={`${hz} hertz`}
              aria-orientation="vertical"
              aria-valuemin={-EQ_RANGE_DB}
              aria-valuemax={EQ_RANGE_DB}
              aria-valuenow={gain}
              aria-valuetext={`${gain} decibels`}
              aria-disabled={disabled}
              onPointerDown={(event) => onPointerDown(event, band)}
              onPointerMove={(event) => onPointerMove(event, band)}
              onLostPointerCapture={(event) => {
                if (grab.current?.pointerId === event.pointerId) grab.current = null
              }}
              onDoubleClick={() => {
                if (!disabled) setGain(band, 0)
              }}
              onKeyDown={(event) => onKeyDown(event, band)}
            >
              <line className="eq-stem" x1={x} x2={x} y1="0" y2={PLOT_HEIGHT} />
              <text className="eq-label" x={x} y={HEIGHT - 5} textAnchor="middle">
                {shortHertz(hz)}
              </text>
              <circle className="eq-hit" cx={x} cy={y} r="20" />
              <circle className="eq-ring" cx={x} cy={y} r="12" />
              <circle className="eq-handle" cx={x} cy={y} r="7" />
              <text className="eq-value" x={x} y={gain > 9 ? y + 28 : y - 18} textAnchor="middle">
                {signed(gain)} dB
              </text>
            </g>
          )
        })}
      </svg>
    </div>
  )
}
