import { useEffect, useRef } from 'react'
import { formatDay } from '../domain/dates'
import type { DayPrice } from '../results'

/** The lowest price for each day. Choosing a day shows only its flights. */
export function DayPrices({ days, chosen, onChoose }: { days: DayPrice[]; chosen: string | null; onChoose: (date: string | null) => void }) {
  const strip = useRef<HTMLDivElement>(null)
  const lowest = Math.min(...days.map((day) => day.amexPoints ?? Infinity))
  const cheapest = days.find((day) => day.amexPoints === lowest)?.date
  useEffect(() => {
    const [box, day] = [strip.current, strip.current?.querySelector<HTMLElement>(`[data-day="${cheapest}"]`)]
    if (box && day) box.scrollLeft = day.offsetLeft - (box.clientWidth - day.clientWidth) / 2
  }, [cheapest])

  return (
    <div className="mt-4">
      <div className="flex min-h-11 items-center justify-between gap-3">
        <h3 className="text-sm font-medium">Lowest Amex points by day</h3>
        {chosen && <button type="button" className="min-h-11 text-sm font-medium text-accent" onClick={() => onChoose(null)}>Show all days</button>}
      </div>
      <div ref={strip} role="group" aria-label="Lowest Amex points by day" className="relative -mx-1 flex gap-2 overflow-x-auto p-1 pb-2">
        {days.map(({ date, flights, amexPoints }) => (
          <button key={date} type="button" data-day={date} disabled={!flights} aria-pressed={chosen === date}
            onClick={() => onChoose(chosen === date ? null : date)}
            className="min-w-24 flex-1 rounded-xl border border-line bg-card px-2 py-2 text-center transition-colors enabled:hover:bg-tint disabled:opacity-50 aria-pressed:border-accent aria-pressed:bg-tint">
            <span className="block text-sm whitespace-nowrap text-muted">{formatDay(date)}</span>
            <span className={`block font-semibold tabular-nums ${amexPoints === lowest ? 'text-accent' : ''}`}>
              {amexPoints?.toLocaleString('en-US') ?? (flights ? 'No price' : 'None')}
            </span>
            {amexPoints === lowest && <span className="mx-auto mt-0.5 block w-fit rounded-full bg-spark px-2 text-xs font-semibold text-on-spark">Lowest</span>}
          </button>
        ))}
      </div>
    </div>
  )
}
