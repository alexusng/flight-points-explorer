import { useEffect, useRef, useState, type ReactNode } from 'react'
import { airportName } from '../domain/airports'
import { formatDate, formatTime } from '../domain/dates'
import { flightKey, saveKey } from '../domain/flight'
import { CABIN_LABELS, type AwardOffer } from '../domain/types'
import { removeFlight, saveFlight, setFare, ticksKey, setTick, tripWith, type Library, type UpdateLibrary } from '../library'
import type { Preferences } from '../preferences'
import type { Evaluated } from '../results'
import { formatDuration, formatStops } from './FlightCard'
import { OptionDetails } from './OptionRow'
import { StorageWarning } from './StorageWarning'

function cashSearchUrl(offer: AwardOffer): string {
  const cabin = CABIN_LABELS[offer.cabin].toLowerCase()
  const text = `One way flights from ${offer.origin} to ${offer.destination} on ${offer.departureDate} ${cabin} for 1 adult`
  return `https://www.google.com/travel/flights?q=${encodeURIComponent(text)}`
}

function Point({ code, local, fallbackDate, last = false }: { code: string; local: string | null; fallbackDate?: string; last?: boolean }) {
  const date = local?.slice(0, 10) ?? fallbackDate
  return (
    <li className={`relative border-l-2 pl-5 ${last ? 'border-transparent' : 'border-accent/40 pb-1'}`}>
      <span className={`absolute top-1.5 -left-[7px] size-3 rounded-full border-2 border-accent ${last ? 'bg-accent' : 'bg-card'}`} aria-hidden="true" />
      <p className="font-semibold">
        <span className="tabular-nums">{local ? formatTime(local) : 'Time unknown'}</span> · {airportName(code) ?? code}{airportName(code) && ` (${code})`}
      </p>
      {date && <p className="text-sm text-muted">{formatDate(date)}, local time</p>}
    </li>
  )
}

/** Removing a flight also deletes its note, so ask when there is one. */
export function confirmRemoval(library: Library, key: string): boolean {
  const note = tripWith(library, key)?.flights.find((flight) => flight.key === key)?.note
  return !note || confirm('Remove this flight and its note?')
}

function SaveToTrip({ group, offers, passengers, library, onLibrary }: {
  group: Evaluated[]
  offers: AwardOffer[]
  passengers: number
  library: Library
  onLibrary: UpdateLibrary
}) {
  const key = saveKey(group[0]!.offer)
  const destination = group[0]!.offer.destination
  const current = tripWith(library, key)
  const [name, setName] = useState(library.trips.at(-1)?.name ?? `Trip to ${airportName(destination) ?? destination}`)

  const existing = library.trips.find((trip) => trip.name === name.trim())

  if (current) {
    return (
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p role="status">Saved in <strong>{current.name}</strong>.</p>
        <button type="button" className="btn" onClick={() => confirmRemoval(library, key) && onLibrary((current) => removeFlight(current, key))}>Remove</button>
      </div>
    )
  }
  return (
    <form
      className="flex flex-wrap items-end gap-3"
      onSubmit={(e) => {
        e.preventDefault()
        // Every way to book it, including any hidden by the current filters.
        const all = offers.filter((offer) => saveKey(offer) === key)
        if (name.trim()) onLibrary((current) => saveFlight(current, name.trim(), { key, offers: all, note: '' }, passengers))
      }}
    >
      <div className="min-w-0 flex-1">
        <label className="label" htmlFor="trip-name">Save to trip</label>
        <input id="trip-name" className="field" list="trips" maxLength={60} value={name} onChange={(e) => setName(e.target.value)} />
        <datalist id="trips">{library.trips.map((t) => <option key={t.name} value={t.name} />)}</datalist>
      </div>
      <button className="btn-main">Save</button>
      {existing && existing.passengers !== passengers && (
        <p className="w-full text-sm text-warn">
          That trip is for {existing.passengers} {existing.passengers === 1 ? 'traveler' : 'travelers'}, not {passengers}. Its totals will use {existing.passengers} until you change it in Trips.
        </p>
      )}
      {!flightKey(group[0]!.offer) && (
        <p className="w-full text-sm text-muted">The airline, flight number or time is missing, so a saved copy cannot pick up new prices.</p>
      )}
    </form>
  )
}

function CashPrice({ offer, passengers, fare, onFare }: { offer: AwardOffer; passengers: number; fare: number | undefined; onFare: (fare: number | null) => void }) {
  const [text, setText] = useState(fare ? String(fare / 100) : '')
  return (
    <div>
      <label className="label" htmlFor="cash-price">Cash price for one traveler, same flight and cabin (USD)</label>
      <div className="flex flex-wrap items-center gap-3">
        <input id="cash-price" className="field max-w-40" inputMode="decimal" autoComplete="off" value={text}
          onChange={(e) => {
            const next = e.target.value.replace(/[^\d.]/g, '')
            setText(next)
            const minor = Math.round(Number(next) * 100)
            onFare(minor > 0 && minor < 100_000_000 ? minor : null)
          }} />
        <a className="py-2 text-sm" href={cashSearchUrl(offer)} target="_blank" rel="noreferrer">Look it up on Google Flights</a>
      </div>
      <p className="mt-1 text-sm text-muted">
        {fare
          ? `Or buy that ticket with points on Amex Travel: about ${(fare * passengers).toLocaleString('en-US')} points at 1¢ each${passengers > 1 ? ` for all ${passengers}` : ''}.`
          : 'Add this to see whether points are worth using.'}
      </p>
    </div>
  )
}

type Context = {
  /** Every offer that a saved flight could include. */
  offers: AwardOffer[]
  passengers: number
  prefs: Preferences
  library: Library
  storageFull: boolean
  onLibrary: UpdateLibrary
}

function FlightDetails({ group, selectedId, onClose, offers, passengers, prefs, library, storageFull, onLibrary }: Context & {
  group: Evaluated[]
  selectedId: string
  onClose: () => void
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  useEffect(() => dialog.current?.showModal(), [])
  const { offer } = group[0]!
  const key = saveKey(group[0]!.offer)
  const fare = library.fares[key]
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
      className="m-auto h-dvh max-h-none w-full max-w-none bg-page text-ink backdrop:bg-black/50 sm:h-auto sm:max-h-[90dvh] sm:max-w-2xl sm:rounded-3xl"
    >
      <div className="sticky top-0 z-10 flex items-center justify-between gap-3 bg-hero px-4 pt-[max(0.75rem,env(safe-area-inset-top))] pb-3 text-white">
        <h2 id="flight-title" className="text-lg font-semibold">{offer.origin} to {offer.destination}, {CABIN_LABELS[offer.cabin].toLowerCase()}</h2>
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

        {storageFull && <StorageWarning />}
        <section className="panel space-y-5" aria-label="Your plans">
          <CashPrice passengers={passengers} offer={offer} fare={fare} onFare={(next) => onLibrary((current) => setFare(current, key, next))} />
          <SaveToTrip group={group} offers={offers} passengers={passengers} library={library} onLibrary={onLibrary} />
        </section>

        <section aria-labelledby="book-title">
          <h3 id="book-title" className="mb-2 text-lg font-semibold">{group.length === 1 ? 'How to book' : `${group.length} ways to book`}</h3>
          <ul className="overflow-hidden rounded-3xl border border-line bg-card">
            {group.map((item) => (
              <OptionDetails key={item.offer.id} item={item} passengers={passengers} fare={fare} minCents={prefs.minCents}
                ticks={library.ticks[ticksKey(item.offer)] ?? []}
                onTick={(step, done) => onLibrary((current) => setTick(current, ticksKey(item.offer), step, done))}
                open={item.offer.id === selectedId} />
            ))}
          </ul>
        </section>
      </div>
    </dialog>
  )
}

/** Details for whichever flight in `groups` was opened. */
export function useFlightDialog({ groups, ...context }: Context & { groups: Evaluated[][] }): {
  open: (offerId: string) => void
  dialog: ReactNode
} {
  const [openId, setOpenId] = useState<string | null>(null)
  const group = groups.find((g) => g.some((item) => item.offer.id === openId))
  return {
    open: setOpenId,
    dialog: group && openId && (
      <FlightDetails key={openId} group={group} selectedId={openId} onClose={() => setOpenId(null)} {...context} />
    ),
  }
}
