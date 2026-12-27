import { useState } from 'react'
import { airportName } from '../domain/airports'
import { formatDay, formatTime } from '../domain/dates'
import { airportLabel } from '../domain/hubs'
import { CABIN_LABELS } from '../domain/types'
import { hubTripKey, MAX_WAIT_HOURS, MIN_WAIT_HOURS, type HubSearch, type HubTrip } from '../hubTrips'
import type { Evaluated } from '../results'
import type { TripTotal } from '../roundTrip'
import { formatDuration } from './FlightCard'
import { formatFees } from './RoundTripPanel'

const FIRST_SHOWN = 3

function LegButton({ item, onOpen }: { item: Evaluated; onOpen: (offerId: string) => void }) {
  const { offer, cost } = item
  return (
    <button type="button" className="grid min-h-11 w-full grid-cols-[1fr_auto] gap-x-4 rounded-lg py-2 text-left hover:bg-tint" onClick={() => onOpen(offer.id)}>
      <span className="font-medium">{offer.origin} → {offer.destination}, {formatDay(offer.departureDate)}</span>
      <span className="font-medium tabular-nums">{cost!.gross.amexPoints.toLocaleString('en-US')}</span>
      <span className="col-span-2 text-sm text-muted">
        {[`${formatTime(offer.departureAt!)}`, CABIN_LABELS[offer.cabin], offer.flightNumber ?? offer.operatingCarrier, `book with ${offer.programName}`].filter(Boolean).join(' · ')}
      </span>
    </button>
  )
}

function Trip({ trip, onOpen }: { trip: HubTrip; onOpen: (offerId: string) => void }) {
  const { hub, first, second, waitMinutes, total } = trip
  return (
    <li className="border-t border-line py-3">
      <div className="flex items-start justify-between gap-4">
        <p>
          <span className="block font-semibold">Through {airportName(hub) ?? hub}</span>
          <span className="block text-sm text-muted">{formatDuration(waitMinutes)} between flights</span>
        </p>
        <p className="text-right">
          <span className="block text-xl font-semibold tabular-nums">{total.amexPoints.toLocaleString('en-US')}</span>
          <span className="block text-sm text-muted">Amex points {formatFees(total.fees)}</span>
          {total.shortfall !== null && total.shortfall > 0 && <span className="block text-sm text-warn">{total.shortfall.toLocaleString('en-US')} more than your balance</span>}
        </p>
      </div>
      <LegButton item={first} onOpen={onOpen} />
      <LegButton item={second} onOpen={onOpen} />
    </li>
  )
}

function Direction({ title, trips, hubs, onOpen }: { title: string; trips: HubTrip[]; hubs: string[]; onOpen: (offerId: string) => void }) {
  const [all, setAll] = useState(false)
  return (
    <div className="mt-4 min-w-0">
      <h4 className="mb-2 font-semibold">{title}</h4>
      {trips.length === 0 && (
        <p className="text-sm text-muted">
          No flights here connect in {MIN_WAIT_HOURS} to {MAX_WAIT_HOURS} hours through {hubs.map(airportLabel).join(', ')}. Try other hubs or flexible dates, or fewer filters.
        </p>
      )}
      <ul>{trips.slice(0, all ? undefined : FIRST_SHOWN).map((trip) => <Trip key={hubTripKey(trip)} trip={trip} onOpen={onOpen} />)}</ul>
      {!all && trips.length > FIRST_SHOWN && (
        <button type="button" className="btn mt-2 w-full" onClick={() => setAll(true)}>Show {trips.length - FIRST_SHOWN} more through a hub</button>
      )}
    </div>
  )
}

export function HubTrips({ trips, roundTrip, search, passengers, onOpen }: {
  trips: { out: HubTrip[]; back: HubTrip[] }
  roundTrip: TripTotal | null
  search: HubSearch
  passengers: number
  onOpen: (offerId: string) => void
}) {
  return (
    <section className="panel mt-5" aria-labelledby="hub-title">
      <h3 id="hub-title" className="text-lg font-semibold">Through a hub, on separate tickets</h3>
      <p className="text-sm text-muted">Totals are for {passengers} {passengers === 1 ? 'traveler' : 'travelers'}.</p>
      {roundTrip && (
        <p className="mt-2">
          Cheapest both ways: <strong className="tabular-nums">{roundTrip.amexPoints.toLocaleString('en-US')} Amex points</strong> {formatFees(roundTrip.fees)}
        </p>
      )}
      <p className="note mt-3">
        If the first flight is late, the second airline does not have to help. You may also need to collect bags, check in again and meet entry rules at the hub. Check that both seats are open before you transfer points.
      </p>
      <div className={search.returning ? 'lg:grid lg:grid-cols-2 lg:gap-8' : ''}>
        <Direction title={`Out to ${search.destination}`} trips={trips.out} hubs={search.hubs} onOpen={onOpen} />
        {search.returning && <Direction title={`Back to ${search.origin}`} trips={trips.back} hubs={search.hubs} onOpen={onOpen} />}
      </div>
    </section>
  )
}
