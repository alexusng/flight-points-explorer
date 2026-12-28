import type { AwardOffer, SearchQuery } from './domain/types'
import { toUsdMinor } from './points/usd'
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
  /** All fees in US cents. Null when a fee or its exchange rate is unknown. */
  feesUsdMinor: number | null
  overallMinor: number | null
}

/** Null when any flight has no Amex price. */
export function tripTotal(flights: Evaluated[], passengers: number, prefs: Preferences): TripTotal | null {
  // One program means one transfer, so miles already held and rounding must only count once.
  const transfers = new Map<string, AwardOffer>()
  for (const { offer, partner, cost } of flights) {
    if (!cost || !partner) return null
    const miles = (transfers.get(partner.id)?.milesPerPassenger ?? 0) + offer.milesPerPassenger!
    transfers.set(partner.id, { ...offer, milesPerPassenger: miles })
  }
  const costs = [...transfers.values()].map((offer) => evaluate(offer, passengers, prefs).cost!)
  const sum = (pick: (cost: NonNullable<Evaluated['cost']>) => number) => costs.reduce((total, cost) => total + pick(cost), 0)
  const amexPoints = sum((c) => c.incremental.amexPoints)
  const transferFee = sum((c) => c.exciseFeeMinor)

  const byCurrency = new Map<string, number>(transferFee ? [['USD', transferFee]] : [])
  let known = true
  for (const { offer: { taxes } } of flights) {
    const amount = totalTaxesMinor(taxes, passengers)
    if (!taxes || amount === null) known = false
    else byCurrency.set(taxes.currency, (byCurrency.get(taxes.currency) ?? 0) + amount)
  }
  const fees = known ? [...byCurrency].map(([currency, amountMinor]) => ({ currency, amountMinor })) : null
  const feesUsdMinor = fees?.reduce<number | null>((total, fee) => {
    const usd = toUsdMinor(fee.amountMinor, fee.currency)
    return total === null || usd === null ? null : total + usd
  }, 0) ?? null
  return {
    amexPoints,
    shortfall: prefs.amexBalance === null ? null : Math.max(0, amexPoints - prefs.amexBalance),
    fees,
    feesUsdMinor,
    overallMinor: feesUsdMinor === null ? null : Math.round(sum((c) => c.gross.amexPoints) * prefs.minCents) + feesUsdMinor,
  }
}

/** Both times are local to the destination, so they can be compared directly. */
function leavesAfterArrival(out: AwardOffer, back: AwardOffer): boolean {
  if (out.arrivalAt && back.departureAt) return back.departureAt > out.arrivalAt
  return back.departureDate >= out.departureDate
}

/** One way of getting there: a single award, or several flown in order. */
export type Journey = Evaluated[]
export type TripPair = { out: Journey; back: Journey; total: TripTotal }
export type RankBy = 'amex' | 'overall'

export const compareTotals = (a: TripTotal, b: TripTotal, by: RankBy) =>
  (by === 'overall' && a.overallMinor !== b.overallMinor ? (a.overallMinor ?? Infinity) - (b.overallMinor ?? Infinity) : 0) || a.amexPoints - b.amexPoints

/** Keeps the cheapest option for each set of programs and days, which is all a best pair can use. */
function shortlist(journeys: Journey[], by: RankBy): Journey[] {
  // Gross points, because miles already held are shared between both directions.
  const price = (journey: Journey) => journey.reduce((sum, item) => sum + (by === 'overall' ? item.overallMinor ?? Infinity : item.cost!.gross.amexPoints), 0)
  const best = new Map<string, Journey>()
  for (const journey of journeys) {
    if (journey.some((item) => !item.bookable || !item.cost)) continue
    const key = journey.map(({ offer }) => `${offer.programName}|${offer.departureDate}`).join('|')
    const current = best.get(key)
    if (!current || price(journey) < price(current)) best.set(key, journey)
  }
  return [...best.values()]
}

/** The cheapest way there and back that can be flown together. */
export function bestPair(outs: Journey[], backs: Journey[], by: RankBy, passengers: number, prefs: Preferences): TripPair | null {
  const backList = shortlist(backs, by)
  let best: TripPair | null = null
  for (const out of shortlist(outs, by)) {
    for (const back of backList) {
      if (!leavesAfterArrival(out.at(-1)!.offer, back[0]!.offer)) continue
      const total = tripTotal([...out, ...back], passengers, prefs)
      if (total && (!best || compareTotals(total, best.total, by) < 0)) best = { out, back, total }
    }
  }
  return best
}
