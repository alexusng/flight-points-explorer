import type { AwardOffer, SearchQuery } from './domain/types'
import { totalTaxesMinor } from './points/value'
import type { Preferences } from './preferences'
import { evaluate, type Evaluated } from './results'

export type Route = { origin: string; destination: string }

export const routeFor = ({ origin, destination, endDate }: SearchQuery): Route | null =>
  origin && destination && endDate ? { origin, destination } : null

export const isReturn = (offer: AwardOffer, route: Route) =>
  offer.destination === route.origin || offer.origin === route.destination

/** The directions of a round trip that have no flights at all. */
export function missingDirections(offers: AwardOffer[], route: Route | null): ('out' | 'back')[] {
  if (!route) return []
  return (['out', 'back'] as const).filter((d) => !offers.some((offer) => isReturn(offer, route) === (d === 'back')))
}

export type TripTotal = {
  amexPoints: number
  /** Amex points more than the balance. Null when no balance is set. */
  shortfall: number | null
  /** One amount per currency, for the whole party. Null when a fee is unknown. */
  fees: { amountMinor: number; currency: string }[] | null
  overallMinor: number | null
}

/** Null when either flight has no Amex price. */
export function tripTotal(out: Evaluated, back: Evaluated, passengers: number, prefs: Preferences): TripTotal | null {
  if (!out.cost || !back.cost) return null
  const { milesPerPassenger: outMiles } = out.offer
  const { milesPerPassenger: backMiles } = back.offer
  // One program means one transfer, so miles already held and rounding must only count once.
  const costs = out.partner?.id === back.partner?.id && outMiles !== null && backMiles !== null
    ? [evaluate({ ...out.offer, milesPerPassenger: outMiles + backMiles }, passengers, prefs).cost!]
    : [out.cost, back.cost]
  const sum = (pick: (cost: NonNullable<Evaluated['cost']>) => number) => costs.reduce((total, cost) => total + pick(cost), 0)
  const amexPoints = sum((c) => c.incremental.amexPoints)
  const transferFee = sum((c) => c.exciseFeeMinor)

  const byCurrency = new Map<string, number>(transferFee ? [['USD', transferFee]] : [])
  let known = true
  for (const { taxes } of [out.offer, back.offer]) {
    const amount = totalTaxesMinor(taxes, passengers)
    if (!taxes || amount === null) known = false
    else byCurrency.set(taxes.currency, (byCurrency.get(taxes.currency) ?? 0) + amount)
  }
  const fees = known ? [...byCurrency].map(([currency, amountMinor]) => ({ currency, amountMinor })) : null
  const usdOnly = fees?.every((fee) => fee.currency === 'USD')
  return {
    amexPoints,
    shortfall: prefs.amexBalance === null ? null : Math.max(0, amexPoints - prefs.amexBalance),
    fees,
    overallMinor: fees && usdOnly
      ? Math.round(sum((c) => c.gross.amexPoints) * prefs.minCents) + fees.reduce((total, fee) => total + fee.amountMinor, 0)
      : null,
  }
}

/** Both times are local to the destination, so they can be compared directly. */
function leavesAfterArrival(out: AwardOffer, back: AwardOffer): boolean {
  if (out.arrivalAt && back.departureAt) return back.departureAt > out.arrivalAt
  return back.departureDate >= out.departureDate
}

export type TripPair = { out: Evaluated; back: Evaluated; total: TripTotal }

/** Keeps the cheapest option for each program and day, which is all a best pair can use. */
function shortlist(items: Evaluated[], price: (item: Evaluated) => number): Evaluated[] {
  const best = new Map<string, Evaluated>()
  for (const item of items) {
    if (!item.bookable || !item.cost) continue
    const key = `${item.offer.programName}|${item.offer.departureDate}`
    const current = best.get(key)
    if (!current || price(item) < price(current)) best.set(key, item)
  }
  return [...best.values()]
}

/** The cheapest outbound and return that can be flown together. */
export function bestPair(outs: Evaluated[], backs: Evaluated[], by: 'amex' | 'overall', passengers: number, prefs: Preferences): TripPair | null {
  // Gross points, because miles already held are shared between both flights.
  const price = (item: Evaluated) => (by === 'overall' ? item.overallMinor ?? Infinity : item.cost!.gross.amexPoints)
  const [outList, backList] = [shortlist(outs, price), shortlist(backs, price)]
  const rank = ({ total }: TripPair) => [by === 'overall' ? total.overallMinor ?? Infinity : total.amexPoints, total.amexPoints] as const
  let best: TripPair | null = null
  for (const out of outList) {
    for (const back of backList) {
      if (!leavesAfterArrival(out.offer, back.offer)) continue
      const total = tripTotal(out, back, passengers, prefs)
      if (!total) continue
      const pair = { out, back, total }
      if (best) {
        const [a, b] = [rank(pair), rank(best)]
        if (a[0] > b[0] || (a[0] === b[0] && a[1] >= b[1])) continue
      }
      best = pair
    }
  }
  return best
}
