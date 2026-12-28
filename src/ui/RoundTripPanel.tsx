import { formatDay, formatTime } from '../domain/dates'
import { formatMoney } from '../domain/money'
import type { Journey, TripPair, TripTotal } from '../roundTrip'

/** One currency is shown exactly. Several are added up in US dollars, because a list of them is hard to compare. */
export function formatFees({ fees, feesUsdMinor }: TripTotal): string {
  if (!fees) return '+ fees unknown'
  if (!fees.length) return '+ no fees'
  const listed = fees.map((fee) => formatMoney(fee.amountMinor, fee.currency)).join(' + ')
  if (feesUsdMinor === null || fees.every((fee) => fee.currency === 'USD')) return `+ ${listed}`
  const usd = `about $${Math.round(feesUsdMinor / 100).toLocaleString('en-US')}`
  return fees.length === 1 ? `+ ${listed} (${usd})` : `+ ${usd}`
}

function Leg({ label, journey, picked, onOpen, onReset }: {
  label: string
  journey: Journey
  picked: boolean
  onOpen: (offerId: string) => void
  onReset: () => void
}) {
  return (
    <li className="border-t border-line py-2 lg:border-t-0 lg:border-l lg:py-0 lg:pl-6">
      {journey.map(({ offer, cost }, i) => (
        <button key={offer.id} type="button" className="grid min-h-11 w-full grid-cols-[1fr_auto] items-center gap-x-4 rounded-lg text-left hover:bg-tint" onClick={() => onOpen(offer.id)}>
          <span className="font-medium">{i === 0 ? label : 'Then'}: {formatDay(offer.departureDate)}</span>
          <span className="font-semibold tabular-nums">{cost!.gross.amexPoints.toLocaleString('en-US')}</span>
          <span className="col-span-2 text-sm text-muted">
            {offer.origin} → {offer.destination} · {[offer.departureAt && formatTime(offer.departureAt), offer.flightNumber ?? offer.operatingCarrier, `book with ${offer.programName}`].filter(Boolean).join(' · ')}
          </span>
        </button>
      ))}
      {picked && <button type="button" className="min-h-11 text-sm font-medium text-accent" onClick={onReset}>Your pick. Use the cheapest instead</button>}
    </li>
  )
}

const COUNTS = ['zero', 'one', 'two', 'three', 'four']

export function RoundTripPanel({ pair, byOverall, passengers, picked, onOpen, onReset }: {
  pair: TripPair | null
  byOverall: boolean
  passengers: number
  picked: { out: boolean; back: boolean }
  onOpen: (offerId: string) => void
  onReset: (direction: 'out' | 'back') => void
}) {
  const anyPicked = picked.out || picked.back
  if (!pair) {
    return (
      <div className="panel mt-4">
        <h3 className="font-semibold">Round trip</h3>
        <p className="mt-1 text-sm">No outbound and return here can be booked together with Amex points. Try fewer filters, or get more results below.</p>
        {picked.out && <button type="button" className="btn mt-3 mr-3" onClick={() => onReset('out')}>Clear outbound pick</button>}
        {picked.back && <button type="button" className="btn mt-3" onClick={() => onReset('back')}>Clear return pick</button>}
      </div>
    )
  }
  const { out, back, total } = pair
  const flights = [...out, ...back]
  const shared = flights.find((a, i) => a.existingMiles > 0 && flights.findIndex((b) => b.partner?.id === a.partner?.id) < i)?.partner
  return (
    <section className="panel feature mt-5 sm:px-7 sm:py-5 lg:grid lg:grid-cols-[12rem_minmax(0,1fr)_minmax(0,1fr)_auto] lg:items-center lg:gap-x-6" aria-labelledby="round-trip-title">
      <div className="mb-3 flex items-start justify-between gap-4 lg:contents">
        <div>
          <h3 id="round-trip-title" className="text-lg font-semibold">{anyPicked ? 'Your round trip' : byOverall ? 'Lowest overall round trip' : 'Cheapest round trip'}</h3>
          <p className="text-sm text-muted">
            For {passengers} {passengers === 1 ? 'traveler' : 'travelers'}, as {COUNTS[out.length + back.length]} one-way awards
          </p>
        </div>
        <p className="shrink-0 text-right lg:order-3 lg:border-l lg:border-line lg:pl-6">
          <span className="block text-4xl font-semibold tracking-tight tabular-nums">{total.amexPoints.toLocaleString('en-US')}</span>
          <span className="block text-sm text-muted">Amex points</span>
          <span className="block text-sm text-muted">
            {formatFees(total)}
          </span>
        </p>
      </div>
      {total.shortfall !== null && total.shortfall > 0 && <p className="mb-2 text-sm text-warn lg:order-4 lg:col-span-full lg:mt-2 lg:mb-0 lg:text-right">{total.shortfall.toLocaleString('en-US')} more than your balance</p>}
      <ul className="lg:contents">
        <Leg label="Out" journey={out} picked={picked.out} onOpen={onOpen} onReset={() => onReset('out')} />
        <Leg label="Back" journey={back} picked={picked.back} onOpen={onOpen} onReset={() => onReset('back')} />
      </ul>
      {shared && <p className="text-sm text-muted lg:order-4 lg:col-span-full">The total counts the {shared.name} miles you already have once.</p>}
    </section>
  )
}
