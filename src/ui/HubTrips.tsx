import { useState } from 'react'
import { airportName } from '../domain/airports'
import { describeAge, formatDay, formatTime, hoursSince, STALE_HOURS } from '../domain/dates'
import { airportLabel } from '../domain/hubs'
import { CABIN_LABELS } from '../domain/types'
import { hubTripKey, MAX_WAIT_HOURS, MIN_WAIT_HOURS, type HubSearch, type HubTrip } from '../hubTrips'
import { RATES_DATE } from '../points/usd'
import type { Evaluated } from '../results'
import { formatDuration } from './FlightCard'
import { feesLabel } from './OptionRow'
import { Check } from './Picker'
import { formatFees } from './RoundTripPanel'

const FIRST_SHOWN = 3
const WAIT_CHOICES = [6, 12, MAX_WAIT_HOURS]

function LegButton({ item, passengers, onOpen }: { item: Evaluated; passengers: number; onOpen: (offerId: string) => void }) {
  const { offer, cost } = item
  return (
    <button type="button" className="grid min-h-11 w-full grid-cols-[1fr_auto] gap-x-4 rounded-lg py-2 text-left hover:bg-tint" onClick={() => onOpen(offer.id)}>
      <span className="font-medium">{offer.origin} → {offer.destination}, {formatDay(offer.departureDate)}</span>
      <span className="font-medium tabular-nums">{cost!.gross.amexPoints.toLocaleString('en-US')}</span>
      <span className="col-span-2 text-sm text-muted">
        {[`${formatTime(offer.departureAt!)}`, CABIN_LABELS[offer.cabin], offer.flightNumber ?? offer.operatingCarrier, `book with ${offer.programName} + ${feesLabel(item, passengers)}`].filter(Boolean).join(' · ')}
        {offer.observedAt && hoursSince(offer.observedAt) >= STALE_HOURS && <span className="block text-warn">Last seen {describeAge(offer.observedAt)}</span>}
      </span>
    </button>
  )
}

type Choice = { passengers: number; onOpen: (offerId: string) => void; pick: string | null; onPick: ((key: string | null) => void) | null }

function Trip({ trip, passengers, onOpen, pick, onPick, pickLabel }: Choice & { trip: HubTrip; pickLabel: string }) {
  const { hub, first, second, waitMinutes, totalMinutes, overnight, total } = trip
  const key = hubTripKey(trip)
  return (
    <li className="border-t border-line py-3">
      <div className="flex items-start justify-between gap-4">
        <p>
          <span className="block font-semibold">Through {airportName(hub) ?? hub}</span>
          {totalMinutes !== null && <span className="block text-sm">{formatDuration(totalMinutes)} in all</span>}
          <span className="block text-sm text-muted">{formatDuration(waitMinutes)} between flights{overnight && ', overnight'}</span>
        </p>
        <p className="text-right">
          <span className="block text-xl font-semibold tabular-nums">{total.amexPoints.toLocaleString('en-US')}</span>
          <span className="block text-sm text-muted">Amex points {formatFees(total)}</span>
          {total.shortfall !== null && total.shortfall > 0 && <span className="block text-sm text-warn">{total.shortfall.toLocaleString('en-US')} more than your balance</span>}
        </p>
      </div>
      <LegButton item={first} passengers={passengers} onOpen={onOpen} />
      <LegButton item={second} passengers={passengers} onOpen={onOpen} />
      {onPick && <Check label={pickLabel} checked={pick === key} onChange={(on) => onPick(on ? key : null)} />}
    </li>
  )
}

function Direction({ title, trips, hubs, maxWait, ...choice }: Choice & { title: string; trips: HubTrip[]; hubs: string[]; maxWait: number; pickLabel: string }) {
  const [all, setAll] = useState(false)
  return (
    <div className="mt-4 min-w-0">
      <h4 className="mb-2 font-semibold">{title}</h4>
      {trips.length === 0 && (
        <p className="text-sm text-muted">
          No flights here connect in {MIN_WAIT_HOURS} to {maxWait} hours through {hubs.map(airportLabel).join(', ')}. Try other hubs or flexible dates, or fewer filters.
        </p>
      )}
      <ul>{trips.slice(0, all ? undefined : FIRST_SHOWN).map((trip) => <Trip key={hubTripKey(trip)} trip={trip} {...choice} />)}</ul>
      {!all && trips.length > FIRST_SHOWN && (
        <button type="button" className="btn mt-2 w-full" onClick={() => setAll(true)}>Show {trips.length - FIRST_SHOWN} more through a hub</button>
      )}
    </div>
  )
}

export function HubTrips({ trips, search, passengers, maxWait, onMaxWait, onOpen, picks, onPick }: {
  trips: { out: HubTrip[]; back: HubTrip[] }
  search: HubSearch
  passengers: number
  maxWait: number
  onMaxWait: (hours: number) => void
  onOpen: (offerId: string) => void
  picks: { out: string | null; back: string | null }
  /** Null when there is no round trip to choose for. */
  onPick: ((direction: 'out' | 'back', key: string | null) => void) | null
}) {
  const direction = (d: 'out' | 'back', title: string) => (
    <Direction title={title} trips={trips[d]} hubs={search.hubs} maxWait={maxWait} passengers={passengers} onOpen={onOpen}
      pick={picks[d]} onPick={onPick && ((key) => onPick(d, key))} pickLabel={d === 'out' ? 'Use for my outbound' : 'Use for my return'} />
  )
  return (
    <section className="panel mt-5" aria-labelledby="hub-title">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h3 id="hub-title" className="text-lg font-semibold">Through a hub, on separate tickets</h3>
          <p className="text-sm text-muted">Totals are for {passengers} {passengers === 1 ? 'traveler' : 'travelers'}. Dollar amounts marked “about” use exchange rates from {formatDay(RATES_DATE)}.</p>
        </div>
        <label>
          <span className="label">Longest wait</span>
          <select className="field" value={maxWait} onChange={(e) => onMaxWait(Number(e.target.value))}>
            {WAIT_CHOICES.map((hours) => <option key={hours} value={hours}>{hours} hours</option>)}
          </select>
        </label>
      </div>
      <p className="note mt-3">
        If the first flight is late, the second airline does not have to help. You may also need to collect bags, check in again and meet entry rules at the hub. Check that both seats are open before you transfer points.
      </p>
      <div className={search.returning ? 'lg:grid lg:grid-cols-2 lg:gap-8' : ''}>
        {direction('out', `Out to ${search.destination}`)}
        {search.returning && direction('back', `Back to ${search.origin}`)}
      </div>
    </section>
  )
}
