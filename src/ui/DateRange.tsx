import { useEffect, useRef, useState, type KeyboardEvent } from 'react'
import { addDays, formatDate, isIsoDate } from '../domain/dates'

const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']
const MOVES: Record<string, number> = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }

const utc = (date: string) => new Date(`${date}T00:00:00Z`)
const rangeFormat = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' })
const monthFormat = new Intl.DateTimeFormat('en-US', { month: 'long', year: 'numeric', timeZone: 'UTC' })

function describe(start: string, end: string): string {
  if (!isIsoDate(start) || !isIsoDate(end) || end < start) return 'Choose dates'
  return start === end ? rangeFormat.format(utc(start)) : rangeFormat.formatRange(utc(start), utc(end))
}

/** Every day of each month from the first date's month through the last's. */
function monthsBetween(first: string, last: string): string[][] {
  const months: string[][] = []
  for (let day = `${first.slice(0, 7)}-01`; day.slice(0, 7) <= last.slice(0, 7); day = addDays(day, 1)) {
    if (day.endsWith('-01')) months.push([])
    months.at(-1)!.push(day)
  }
  return months
}

type Range = { start: string; end: string }

function Calendar({ min, max, value, onDone, onClose }: {
  min: string
  max: string
  value: Range
  onDone: (range: Range) => void
  onClose: () => void
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  const inRange = (day: string) => day >= min && day <= max
  const valid = inRange(value.start) && inRange(value.end) && value.start <= value.end
  const [start, setStart] = useState(valid ? value.start : null)
  /** Null while waiting for the second tap. */
  const [end, setEnd] = useState(valid ? value.end : null)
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
      className="m-auto h-dvh max-h-none w-full max-w-none bg-page text-ink backdrop:bg-black/50 sm:h-auto sm:max-h-[90dvh] sm:max-w-md sm:rounded-2xl"
    >
      <div className="flex h-full flex-col sm:max-h-[90dvh]">
        <div className="flex items-center justify-between gap-3 bg-hero px-4 pt-[max(0.75rem,env(safe-area-inset-top))] pb-3 text-white">
          <h2 id="dates-title" className="text-lg font-bold">When can you leave?</h2>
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
            {start === null ? 'Tap the first day you could leave.'
              : end === null ? <><strong>{describe(start, start)}</strong><br />Now tap the last day.</>
                : <strong>{describe(start, end)}</strong>}
          </p>
          <button type="button" className="btn-main" disabled={start === null}
            onClick={() => {
              if (start) onDone({ start, end: end ?? start })
              dialog.current?.close()
            }}>
            {start !== null && end === null ? 'Just this day' : 'Done'}
          </button>
        </div>
      </div>
    </dialog>
  )
}

/** Both ends of the departure window, chosen in one popup. */
export function DateRange({ id, min, max, start, end, error, onChange }: {
  id: string
  min: string
  max: string
  start: string
  end: string
  error: string | undefined
  onChange: (range: Range) => void
}) {
  const [open, setOpen] = useState(false)
  return (
    <div className="min-w-0">
      <span className="label" id={`${id}-label`}>Departure dates</span>
      <button type="button" id={id} className="field text-left" aria-haspopup="dialog"
        aria-labelledby={`${id}-label ${id}`} aria-invalid={error ? true : undefined} aria-describedby={error ? `${id}-error` : undefined}
        onClick={() => setOpen(true)}>
        {describe(start, end)}
      </button>
      {error && <p id={`${id}-error`} className="mt-1 text-sm text-bad">{error}</p>}
      {open && <Calendar min={min} max={max} value={{ start, end }} onDone={onChange} onClose={() => setOpen(false)} />}
    </div>
  )
}
