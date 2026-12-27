import type { ReactNode } from 'react'
import { airportName } from '../domain/airports'
import { formatDate } from '../domain/dates'
import { CABIN_LABELS } from '../domain/types'
import type { Evaluated } from '../results'
import { Plane } from './icons'
import { OptionSummary } from './OptionRow'

export const formatDuration = (minutes: number) => `${Math.floor(minutes / 60)}h ${minutes % 60}m`
export const formatStops = (stops: number) => (stops === 0 ? 'Nonstop' : `${stops} stop${stops > 1 ? 's' : ''}`)

function dayShift(local: string, departureDate: string): string {
  const days = Math.round((Date.parse(`${local.slice(0, 10)}T00:00Z`) - Date.parse(`${departureDate}T00:00Z`)) / 86_400_000)
  return days ? `${days > 0 ? '+' : '−'}${Math.abs(days)}` : ''
}

function Stop({ code, local, departureDate, end = false }: { code: string; local: string | null; departureDate: string; end?: boolean }) {
  const shift = local ? dayShift(local, departureDate) : ''
  return (
    <div className={`min-w-0 ${end ? 'text-right' : ''}`}>
      <p className="text-2xl font-semibold tracking-tight tabular-nums">
        {local ? local.slice(11) : <span className="text-sm font-medium whitespace-nowrap text-muted">Time unknown</span>}
        {shift && <sup className="ml-0.5 text-xs font-medium text-warn">{shift}<span className="sr-only"> day</span></sup>}
      </p>
      <p className="font-medium">{code}</p>
      <p className="text-sm text-muted">{airportName(code)}</p>
    </div>
  )
}

export function FlightCard({ group, passengers, best = false, fare, minCents, onOpen, children }: {
  group: Evaluated[]
  passengers: number
  best?: boolean
  fare: number | undefined
  minCents: number
  onOpen: (offerId: string) => void
  children?: ReactNode
}) {
  const { offer } = group[0]!
  const { durationMinutes: minutes, stops } = offer
  return (
    <li className={`overflow-hidden rounded-3xl border bg-card shadow-(--shadow-panel) ${best ? 'border-spark ring-1 ring-spark' : 'border-line'}`}>
      <div className="px-5 pt-5 pb-4">
        <div className="mb-5 flex items-start gap-3">
          <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-tint text-sm font-semibold text-accent" aria-hidden="true">
            {offer.flightNumber?.match(/^[A-Z0-9]{2}(?=\d)/)?.[0] ?? <Plane className="size-5 rotate-45" />}
          </span>
          <div className="min-w-0 flex-1">
            <h3 className="font-semibold">{formatDate(offer.departureDate)}</h3>
            <p className="text-sm text-muted">
              {offer.operatingCarrier ?? 'Airline unknown'}
              {offer.flightNumber && ` · ${offer.flightNumber}`}
            </p>
          </div>
          <div className="flex shrink-0 flex-col items-end gap-1 text-xs font-semibold">
            {best && <span className="rounded-full bg-spark px-2.5 py-1 text-on-spark">Fewest points</span>}
            <span className="rounded-full bg-well px-2.5 py-1">{CABIN_LABELS[offer.cabin]}</span>
          </div>
        </div>
        <div className="grid grid-cols-[minmax(5.5rem,1fr)_minmax(4rem,1.4fr)_minmax(5.5rem,1fr)] gap-3">
          <Stop code={offer.origin} local={offer.departureAt} departureDate={offer.departureDate} />
          <div className="text-center text-sm text-muted">
            <p className="h-5">{minutes !== null && formatDuration(minutes)}</p>
            <div className="my-1 flex items-center gap-1.5" aria-hidden="true">
              <span className="h-px flex-1 bg-muted/40" />
              <Plane className="size-4 rotate-90 text-accent" />
              <span className="h-px flex-1 bg-muted/40" />
            </div>
            <p>{stops !== null && formatStops(stops)}</p>
          </div>
          <Stop code={offer.destination} local={offer.arrivalAt} departureDate={offer.departureDate} end />
        </div>
      </div>
      <ul aria-label="Ways to book">
        {group.map((item) => (
          <li key={item.offer.id} className="border-t border-line">
            <button type="button" className="w-full px-5 py-4 transition-colors hover:bg-tint" onClick={() => onOpen(item.offer.id)}>
              <OptionSummary item={item} passengers={passengers} fare={fare} minCents={minCents} />
              <span className="mt-1 block text-left text-sm font-medium text-accent">Flight details</span>
            </button>
          </li>
        ))}
      </ul>
      {children}
    </li>
  )
}
