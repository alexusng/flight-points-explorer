import { useEffect, useRef, useState, type KeyboardEvent } from 'react'
import { addDays, formatDate, isIsoDate } from '../domain/dates'
import { formatTripDates, nightsBetween, parseTripDates, type TripDates } from '../domain/tripDates'

const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']
const MOVES: Record<string, number> = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }

const utc = (date: string) => new Date(`${date}T00:00:00Z`)
const monthFormat = new Intl.DateTimeFormat('en-US', { month: 'long', year: 'numeric', timeZone: 'UTC' })

/** Every day of each month from the first date's month through the last's. */
function monthsBetween(first: string, last: string): string[][] {
  const months: string[][] = []
  for (let day = `${first.slice(0, 7)}-01`; day.slice(0, 7) <= last.slice(0, 7); day = addDays(day, 1)) {
    if (day.endsWith('-01')) months.push([])
    months.at(-1)!.push(day)
  }
  return months
}

const plural = (count: number, unit: string) => `${count} ${unit}${count === 1 ? '' : 's'}`

function Calendar({ min, max, value, onDone, onClose }: {
  min: string
  max: string
  value: TripDates
  onDone: (dates: TripDates) => void
  onClose: () => void
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  const inRange = (day: string) => day >= min && day <= max
  const valid = inRange(value.start) && (value.end === '' || (inRange(value.end) && value.start <= value.end))
  const [start, setStart] = useState(valid ? value.start : null)
  /** Null while waiting for the second tap. */
  const [end, setEnd] = useState(valid && value.end ? value.end : null)
  const [focused, setFocused] = useState(start ?? min)

  const focusDay = (day: string) => dialog.current?.querySelector<HTMLElement>(`[data-day="${day}"]`)?.focus()
  useEffect(() => {
    dialog.current?.showModal()
    dialog.current?.querySelector<HTMLElement>('[data-day][tabindex="0"]')?.focus()
  }, [])

  const choose = (day: string) => {
    setFocused(day)
    if (start && !end && day >= start) return setEnd(day)
    setStart(day)
    setEnd(null)
  }

  const move = (e: KeyboardEvent) => {
    const step = MOVES[e.key]
    if (!step) return
    e.preventDefault()
    const day = addDays(focused, step)
    if (!inRange(day)) return
    setFocused(day)
    focusDay(day)
  }

  return (
    <dialog
      ref={dialog}
      onClose={onClose}
      onClick={(e) => e.target === e.currentTarget && dialog.current?.close()}
      aria-labelledby="dates-title"
      className="m-auto h-dvh max-h-none w-full max-w-none bg-page text-ink backdrop:bg-black/50 sm:h-auto sm:max-h-[90dvh] sm:max-w-md sm:rounded-3xl"
    >
      <div className="flex h-full flex-col sm:max-h-[90dvh]">
        <div className="flex items-center justify-between gap-3 bg-hero px-4 pt-[max(0.75rem,env(safe-area-inset-top))] pb-3 text-white">
          <h2 id="dates-title" className="text-lg font-semibold">When is your trip?</h2>
          <button type="button" className="btn-hero" onClick={() => dialog.current?.close()}>Cancel</button>
        </div>
        <div className="grid grid-cols-7 border-b border-line px-4 py-2 text-center text-xs text-muted" aria-hidden="true">
          {WEEKDAYS.map((name) => <span key={name}>{name.slice(0, 2)}</span>)}
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto px-4 pb-4" onKeyDown={move}>
          {monthsBetween(min, max).map((days) => (
            <section key={days[0]} aria-label={monthFormat.format(utc(days[0]!))}>
              <h3 className="pt-4 pb-2 font-semibold">{monthFormat.format(utc(days[0]!))}</h3>
              <div className="grid grid-cols-7 gap-y-1">
                {days.map((day, i) => {
                  const edge = day === start || day === end
                  const between = start !== null && end !== null && day > start && day < end
                  return (
                    <button
                      key={day}
                      type="button"
                      data-day={day}
                      disabled={!inRange(day)}
                      tabIndex={day === focused ? 0 : -1}
                      aria-label={formatDate(day)}
                      aria-pressed={edge || between}
                      style={i === 0 ? { gridColumnStart: utc(day).getUTCDay() + 1 } : undefined}
                      className={`min-h-11 tabular-nums disabled:text-muted/50 disabled:line-through ${edge ? 'rounded-lg bg-accent font-bold text-on-accent' : between ? 'bg-tint' : 'rounded-lg enabled:hover:bg-tint'}`}
                      onClick={() => choose(day)}
                    >
                      {Number(day.slice(8))}
                    </button>
                  )
                })}
              </div>
            </section>
          ))}
        </div>
        <div className="flex items-center justify-between gap-3 border-t border-line bg-card px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
          <p role="status" className="text-sm">
            {start === null ? 'Tap the day you leave.'
              : end === null ? <><strong>{formatTripDates({ start, end: '' })}</strong><br />Now tap the day you return.</>
                : <strong>{formatTripDates({ start, end })}</strong>}
          </p>
          <button type="button" className="btn-main" disabled={start === null}
            onClick={() => {
              if (start) onDone({ start, end: end ?? '' })
              dialog.current?.close()
            }}>
            {start !== null && end === null ? 'One way' : 'Done'}
          </button>
        </div>
      </div>
    </dialog>
  )
}

/** The whole trip's dates in one box. They can be typed, or picked in one popup. */
export function DateRange({ id, min, max, start, end, flexDays, error, onChange }: {
  id: string
  min: string
  max: string
  start: string
  end: string
  flexDays: number
  error: string | undefined
  onChange: (dates: TripDates) => void
}) {
  const [open, setOpen] = useState(false)
  /** What is being typed, or null to show the saved dates. */
  const [typed, setTyped] = useState<string | null>(null)
  const unreadable = typed !== null && typed.trim() !== '' && !isIsoDate(start)
  const summary = !isIsoDate(start) ? null
    : `${end ? 'Leave' : 'One way, leave'} ${formatDate(start)}${end && end >= start ? `. Return ${formatDate(end)}, ${plural(nightsBetween({ start, end }), 'night')}` : ''}${flexDays ? `. Up to ${plural(flexDays, 'day')} either way` : ''}.`

  return (
    <div className="min-w-0">
      <label className="label" htmlFor={id}>Trip dates</label>
      <div className="relative">
        <input id={id} type="text" className="field pr-12" placeholder="Jan 15 - Jan 20" autoComplete="off" autoCorrect="off" spellCheck={false}
          value={typed ?? formatTripDates({ start, end })}
          aria-invalid={error ? true : undefined} aria-describedby={`${id}-help${error ? ` ${id}-error` : ''}`}
          onFocus={(e) => e.target.select()}
          onChange={(e) => {
            setTyped(e.target.value)
            // Unreadable text clears the dates, so a search never uses ones that are no longer shown.
            onChange(parseTripDates(e.target.value, min) ?? { start: '', end: '' })
          }}
          onBlur={() => isIsoDate(start) && setTyped(null)} />
        <button type="button" aria-label="Pick dates on a calendar" aria-haspopup="dialog" className="absolute inset-y-0 right-0 grid w-12 place-items-center rounded-lg text-accent"
          onClick={() => setOpen(true)}>
          <svg viewBox="0 0 20 20" className="size-5" aria-hidden="true">
            <path d="M3 5.5h14v11H3zM3 9h14M7 3v4M13 3v4" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </button>
      </div>
      {error && <p id={`${id}-error`} className="mt-1 text-sm text-bad">{error}</p>}
      <p id={`${id}-help`} className="mt-1 text-sm text-muted">
        {summary ?? (unreadable ? 'Not a date yet. Try Jan 15 - Jan 20.' : 'Type both dates, such as Jan 15 - Jan 20. For one way, type one date.')}
      </p>
      {open && (
        <Calendar min={min} max={max} value={{ start, end }} onClose={() => setOpen(false)}
          onDone={(dates) => {
            setTyped(null)
            onChange(dates)
          }} />
      )}
    </div>
  )
}
