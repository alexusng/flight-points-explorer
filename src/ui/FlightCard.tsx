import type { ReactNode } from 'react'
import { airportName } from '../domain/airports'
import { formatDate } from '../domain/dates'
import { CABIN_LABELS } from '../domain/types'
import type { Evaluated } from '../results'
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
      <p className="text-2xl font-bold tracking-wide">{code}</p>
      <p className="tabular-nums">
        {local ? local.slice(11) : <span className="text-sm whitespace-nowrap text-muted">Time unknown</span>}
        {shift && <sup className="ml-0.5 text-warn">{shift}<span className="sr-only"> day</span></sup>}
      </p>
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
    <li className={`overflow-hidden rounded-2xl border bg-card shadow-sm ${best ? 'border-accent' : 'border-line'}`}>
      <div className="px-4 pt-4 pb-3">
        <div className="mb-3 flex flex-wrap items-center gap-2 text-sm font-medium">
          <h3>{formatDate(offer.departureDate)}</h3>
          <span className="rounded-full bg-tint px-2 py-0.5 text-xs">{CABIN_LABELS[offer.cabin]}</span>
          {best && <span className="rounded-full bg-accent px-2 py-0.5 text-xs text-on-accent">Fewest points</span>}
        </div>
        <div className="grid grid-cols-[minmax(6rem,1fr)_minmax(4rem,1fr)_minmax(6rem,1fr)] gap-3">
          <Stop code={offer.origin} local={offer.departureAt} departureDate={offer.departureDate} />
          <div className="pt-1 text-center text-sm text-muted">
            <p className="h-5">{minutes !== null && formatDuration(minutes)}</p>
            <div className="my-1 flex items-center" aria-hidden="true">
              <span className="size-2 rounded-full border-2 border-accent" />
              <span className="h-0.5 flex-1 bg-accent/40" />
              <span className="size-2 rounded-full bg-accent" />
            </div>
            <p>{stops !== null && formatStops(stops)}</p>
          </div>
          <Stop code={offer.destination} local={offer.arrivalAt} departureDate={offer.departureDate} end />
        </div>
        <p className="mt-2 text-sm text-muted">
          {offer.operatingCarrier ? `Flown by ${offer.operatingCarrier}` : 'Airline unknown'}
          {offer.flightNumber && ` · ${offer.flightNumber}`}
        </p>
      </div>
      <ul aria-label="Ways to book">
        {group.map((item) => (
          <li key={item.offer.id} className="border-t border-dashed border-line">
            <button type="button" className="w-full px-4 py-3 hover:bg-tint" onClick={() => onOpen(item.offer.id)}>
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
