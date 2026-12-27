import { useState, type KeyboardEvent } from 'react'
import { airportName, findAirports, type Airport } from '../domain/airports'

const isCode = (text: string) => /^[a-z]{3}$/i.test(text.trim())

/** Takes a city or a three-letter code. Only the code is kept, and it is empty while the text is neither. */
export function AirportField({ id, label, value, error, alignEnd = false, onChange }: {
  id: string
  label: string
  value: string
  error: string | undefined
  /** Lines the suggestions up with the right edge, so they stay on a small screen. */
  alignEnd?: boolean
  onChange: (code: string) => void
}) {
  const [typed, setTyped] = useState<string | null>(null)
  const [focused, setFocused] = useState(false)
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(0)
  const text = typed !== null && (focused || !value) ? typed : value
  const matches = typed ? findAirports(typed) : []
  // A full code with nothing else like it needs no list. "SAN" does, because it also starts San Francisco.
  const settled = matches.length === 1 && matches[0]!.code === value
  const listed = open && focused && matches.length > 0 && !settled

  const choose = ({ code }: Airport) => {
    setTyped(null)
    setOpen(false)
    onChange(code)
  }

  const onKeyDown = (e: KeyboardEvent) => {
    if (!listed) return
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault()
      setActive((active + (e.key === 'ArrowDown' ? 1 : matches.length - 1)) % matches.length)
    } else if (e.key === 'Enter') {
      e.preventDefault()
      choose(matches[active]!)
    } else if (e.key === 'Escape') setOpen(false)
  }

  const leave = () => {
    setFocused(false)
    setOpen(false)
    if (value) return setTyped(null)
    // Someone who types "Houston" and moves on means the first suggestion. The name below shows which one it is.
    if (typed && typed.trim().length > 3 && matches[0]) choose(matches[0])
  }

  return (
    <div className="relative min-w-0">
      <label className="label" htmlFor={id}>{label}</label>
      <input
        id={id}
        role="combobox"
        aria-autocomplete="list"
        aria-expanded={listed}
        aria-controls={`${id}-list`}
        aria-activedescendant={listed ? `${id}-${matches[active]!.code}` : undefined}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? `${id}-error` : `${id}-name`}
        className={`field h-16 font-semibold tracking-tight placeholder:text-base placeholder:font-normal placeholder:tracking-normal placeholder:text-muted ${isCode(text) ? 'uppercase' : ''} ${text.length > 3 ? 'text-base sm:text-xl' : 'text-2xl sm:text-3xl'}`}
        value={text}
        placeholder="City or code"
        autoComplete="off"
        autoCorrect="off"
        spellCheck={false}
        maxLength={40}
        onFocus={(e) => {
          setFocused(true)
          e.target.select()
        }}
        onBlur={leave}
        onKeyDown={onKeyDown}
        onChange={(e) => {
          const next = e.target.value
          setTyped(next)
          setOpen(true)
          setActive(0)
          onChange(isCode(next) ? next.trim().toUpperCase() : '')
        }} />
      {error
        ? <p id={`${id}-error`} className="mt-1 text-sm text-bad">{error}</p>
        : <p id={`${id}-name`} className="mt-1 h-5 truncate text-sm text-muted">{airportName(value)}</p>}
      <ul id={`${id}-list`} role="listbox" aria-label={`Airports for ${label}`} hidden={!listed}
        className={`absolute top-full z-10 -mt-5 w-72 max-w-[calc(100vw-4.5rem)] overflow-hidden rounded-xl border border-line bg-card p-1 shadow-xl ${alignEnd ? 'right-0' : 'left-0'}`}>
        {listed && matches.map((airport, i) => (
          <li key={airport.code} id={`${id}-${airport.code}`} role="option" aria-selected={i === active}
            className="flex min-h-11 cursor-pointer items-center justify-between gap-3 rounded-lg px-3 aria-selected:bg-tint"
            onPointerMove={() => setActive(i)}
            // Keeps the box focused, so leaving it does not close the list before the click lands.
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => choose(airport)}>
            <span className="min-w-0 truncate">{airport.name}</span>
            <span className="font-semibold text-accent">{airport.code}</span>
          </li>
        ))}
      </ul>
    </div>
  )
}
