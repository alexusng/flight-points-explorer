import { useEffect, useRef } from 'react'
import { airportName } from '../domain/airports'
import { formatDate } from '../domain/dates'
import { CABIN_LABELS, type AwardOffer } from '../domain/types'
import { buildFlightQuestion } from '../import/prompt'
import type { Evaluated } from '../results'
import { AskButtons } from './AskButtons'
import { formatDuration, formatStops } from './FlightCard'
import { OptionDetails } from './OptionRow'

function cashSearchUrl(offer: AwardOffer, passengers: number): string {
  const cabin = CABIN_LABELS[offer.cabin].toLowerCase()
  const text = `One way flights from ${offer.origin} to ${offer.destination} on ${offer.departureDate} ${cabin} for ${passengers} adults`
  return `https://www.google.com/travel/flights?q=${encodeURIComponent(text)}`
}

function Point({ code, local, fallbackDate, last = false }: { code: string; local: string | null; fallbackDate?: string; last?: boolean }) {
  const date = local?.slice(0, 10) ?? fallbackDate
  return (
    <li className={`relative border-l-2 pl-5 ${last ? 'border-transparent' : 'border-accent/40 pb-1'}`}>
      <span className={`absolute top-1.5 -left-[7px] size-3 rounded-full border-2 border-accent ${last ? 'bg-accent' : 'bg-card'}`} aria-hidden="true" />
      <p className="font-semibold">
        <span className="tabular-nums">{local ? local.slice(11) : 'Time unknown'}</span> · {airportName(code) ?? code}{airportName(code) && ` (${code})`}
      </p>
      {date && <p className="text-sm text-muted">{formatDate(date)}, local time</p>}
    </li>
  )
}

export function FlightDetails({ group, selectedId, passengers, onClose }: {
  group: Evaluated[]
  selectedId: string
  passengers: number
  onClose: () => void
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  useEffect(() => dialog.current?.showModal(), [])
  const { offer } = group[0]!
  const facts = [
    offer.operatingCarrier ? `Flown by ${offer.operatingCarrier}` : 'Airline unknown',
    offer.flightNumber,
    offer.aircraft,
    offer.durationMinutes !== null && formatDuration(offer.durationMinutes),
    offer.stops !== null && formatStops(offer.stops),
  ].filter(Boolean)

  return (
    <dialog
      ref={dialog}
      onClose={onClose}
      onClick={(e) => e.target === e.currentTarget && dialog.current?.close()}
      aria-labelledby="flight-title"
      className="m-auto h-dvh max-h-none w-full max-w-none bg-page text-ink backdrop:bg-black/50 sm:h-auto sm:max-h-[90dvh] sm:max-w-2xl sm:rounded-2xl"
    >
      <div className="sticky top-0 z-10 flex items-center justify-between gap-3 bg-hero px-4 pt-[max(0.75rem,env(safe-area-inset-top))] pb-3 text-white">
        <h2 id="flight-title" className="text-lg font-bold">{offer.origin} to {offer.destination}, {CABIN_LABELS[offer.cabin].toLowerCase()}</h2>
        <button type="button" className="btn-hero" onClick={() => dialog.current?.close()}>Close</button>
      </div>

      <div className="space-y-5 px-4 pt-4 pb-[max(1.5rem,env(safe-area-inset-bottom))]">
        <section className="panel" aria-label="Itinerary">
          <ol>
            <Point code={offer.origin} local={offer.departureAt} fallbackDate={offer.departureDate} />
            <li className="border-l-2 border-accent/40 py-2 pl-5 text-sm text-muted">
              <p>{facts.join(' · ')}</p>
              {offer.connections && <p>Connects in {offer.connections}</p>}
              {offer.stops !== null && offer.stops > 0 && !offer.connections && <p>Connection airports not given</p>}
            </li>
            <Point code={offer.destination} local={offer.arrivalAt} last />
          </ol>
        </section>

        <section aria-labelledby="book-title">
          <h3 id="book-title" className="mb-2 text-lg font-semibold">{group.length === 1 ? 'How to book' : `${group.length} ways to book`}</h3>
          <ul className="overflow-hidden rounded-2xl border border-line bg-card">
            {group.map((item) => (
              <OptionDetails key={item.offer.id} item={item} passengers={passengers} open={item.offer.id === selectedId} />
            ))}
          </ul>
          <p className="note mt-3">
            Transfers are final. Before you move points, check with the airline that the seat is still there, and with Amex that the rate is right.
          </p>
        </section>

        <section className="panel" aria-labelledby="more-title">
          <h3 id="more-title" className="text-lg font-semibold">Look closer</h3>
          <p className="mt-2">
            <a href={cashSearchUrl(offer, passengers)} target="_blank" rel="noreferrer">See cash prices on Google Flights</a>
          </p>
          <p className="mt-4 mb-3">Or ask your assistant about layovers, aircraft, baggage and change fees for this flight.</p>
          <AskButtons getPrompt={() => buildFlightQuestion(group.map((g) => g.offer), passengers)} openAssistant />
        </section>
      </div>
    </dialog>
  )
}
