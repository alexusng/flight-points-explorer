import { useState, type ReactNode } from 'react'
import { formatDay, formatTime } from '../domain/dates'
import { CABIN_LABELS, type AwardOffer } from '../domain/types'
import type { Evaluated } from '../results'
import { Chevron, Plane } from './icons'
import { AmexPrice, OptionNotes, OptionSummary, priceLine } from './OptionRow'

export const formatDuration = (minutes: number) => `${Math.floor(minutes / 60)}h ${minutes % 60}m`
export const formatStops = (stops: number) => (stops === 0 ? 'Nonstop' : `${stops} stop${stops > 1 ? 's' : ''}`)

function dayShift(local: string, departureDate: string): string {
  const days = Math.round((Date.parse(`${local.slice(0, 10)}T00:00Z`) - Date.parse(`${departureDate}T00:00Z`)) / 86_400_000)
  return days ? `${days > 0 ? '+' : '−'}${Math.abs(days)}` : ''
}

function Times({ offer }: { offer: AwardOffer }) {
  const { departureAt, arrivalAt, departureDate } = offer
  if (!departureAt && !arrivalAt) return <>Time unknown</>
  const shift = arrivalAt ? dayShift(arrivalAt, departureDate) : ''
  return (
    <>
      {departureAt ? formatTime(departureAt) : 'Unknown'}
      {arrivalAt && ` – ${formatTime(arrivalAt)}`}
      {shift && <sup className="ml-0.5 text-xs font-medium text-warn">{shift}<span className="sr-only"> day</span></sup>}
    </>
  )
}

/** One flight in a row, with its best price. The other ways to book it stay folded away. */
export function FlightCard({ group, passengers, best = false, fare, minCents, onOpen, action, children }: {
  group: Evaluated[]
  passengers: number
  best?: boolean
  fare: number | undefined
  minCents: number
  onOpen: (offerId: string) => void
  /** A small control beside the button for the other ways to book. */
  action?: ReactNode
  children?: ReactNode
}) {
  const [expanded, setExpanded] = useState(false)
  const [lead, ...others] = group as [Evaluated, ...Evaluated[]]
  const { offer } = lead
  const next = others.find((item) => item.cost)?.cost
  const more = `${others.length} more ${others.length === 1 ? 'way' : 'ways'}`
  const moreDetail = ` to book${next ? `, from ${next.incremental.amexPoints.toLocaleString('en-US')}` : ''}`
  const facts = [
    offer.operatingCarrier ?? 'Airline unknown',
    offer.flightNumber,
    offer.durationMinutes !== null && formatDuration(offer.durationMinutes),
    offer.stops !== null && formatStops(offer.stops),
  ].filter(Boolean)
  return (
    <li className={`overflow-hidden rounded-2xl border bg-card shadow-(--shadow-panel) ${best ? 'border-spark ring-1 ring-spark' : 'border-line'}`}>
      <button type="button" onClick={() => onOpen(offer.id)}
        className="grid w-full grid-cols-[minmax(0,1fr)_auto] items-start gap-x-4 gap-y-2 px-4 py-3.5 text-left transition-colors hover:bg-tint sm:grid-cols-[2.75rem_minmax(0,1.6fr)_minmax(0,1fr)_auto] sm:items-center sm:px-5">
        <span className="hidden size-11 place-items-center rounded-xl bg-tint text-sm font-semibold text-accent sm:grid" aria-hidden="true">
          {offer.flightNumber?.match(/^[A-Z0-9]{2}(?=\d)/)?.[0] ?? <Plane className="size-5 rotate-45" />}
        </span>
        <span>
          <span className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm">
            {best && <span className="rounded-full bg-spark px-2 py-0.5 text-xs font-semibold text-on-spark">Fewest points</span>}
            <span className="font-medium">{formatDay(offer.departureDate)}</span>
            <span className="rounded-full bg-well px-2 py-0.5 text-xs font-medium">{CABIN_LABELS[offer.cabin]}</span>
          </span>
          <span className="mt-0.5 block text-lg font-semibold tracking-tight tabular-nums"><Times offer={offer} /></span>
          <span className="block text-sm text-muted">{offer.origin} → {offer.destination} · {facts.join(' · ')}</span>
        </span>
        <span className="order-last col-span-2 sm:order-none sm:col-span-1">
          <span className="block font-medium">{offer.programName}</span>
          <span className="block text-sm text-muted">{priceLine(lead, passengers)}</span>
        </span>
        <AmexPrice item={lead} />
        <span className="order-last col-span-full flex flex-wrap gap-x-4 gap-y-1 text-sm empty:hidden sm:pl-15">
          <OptionNotes item={lead} passengers={passengers} fare={fare} minCents={minCents} />
        </span>
        <span className="sr-only">Flight details</span>
      </button>
      {(others.length > 0 || action) && (
        <div className="flex flex-wrap items-center justify-between gap-x-4 border-t border-line px-4 text-sm sm:px-5">
          {action}
          {others.length > 0 && (
            <button type="button" aria-expanded={expanded} aria-label={more + moreDetail} onClick={() => setExpanded(!expanded)} className="ml-auto flex min-h-11 items-center gap-1.5 font-medium text-accent">
              <span>{more}<span className="hidden sm:inline">{moreDetail}</span></span>
              <Chevron className={`size-3 ${expanded ? 'rotate-180' : ''}`} />
            </button>
          )}
        </div>
      )}
      {expanded && (
        <ul aria-label="More ways to book">
          {others.map((item) => (
            <li key={item.offer.id} className="border-t border-line bg-page">
              <button type="button" className="w-full px-4 py-3 transition-colors hover:bg-tint sm:px-5 sm:pl-20" onClick={() => onOpen(item.offer.id)}>
                <OptionSummary item={item} passengers={passengers} fare={fare} minCents={minCents} />
                <span className="sr-only">Flight details</span>
              </button>
            </li>
          ))}
        </ul>
      )}
      {children}
    </li>
  )
}
