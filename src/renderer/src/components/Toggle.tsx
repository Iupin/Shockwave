export function Toggle({
  label,
  on,
  disabled = false,
  onChange
}: {
  label: string
  on: boolean
  disabled?: boolean
  onChange: (on: boolean) => void
}): JSX.Element {
  return (
    <button
      className={`toggle${on ? ' on' : ''}`}
      role="switch"
      aria-label={label}
      aria-checked={on}
      disabled={disabled}
      onClick={() => onChange(!on)}
    >
      <span className="toggle-knob" />
    </button>
  )
}
