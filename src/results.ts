import { addDays, todayLocal } from './domain/dates'
import { flightKey } from './domain/flight'
import { activeBonusBps, type Preferences } from './preferences'
import { amexNeeded, type Transfer } from './points/convert'
import { exciseFeeMinor, findPartner, type Program } from './points/partners'
import { overallCostMinor } from './points/verdict'
import { totalTaxesMinor } from './points/value'
import type { AwardOffer, Cabin, SearchQuery } from './domain/types'

export type Evaluated = {
  offer: AwardOffer
  partner: Program | null
  totalMiles: number | null
  existingMiles: number
  bonusBps: number
  /** Null when the miles price is unknown or Amex has no direct transfer to this program. */
  cost: {
    grossBase: Transfer
    gross: Transfer
    incrementalBase: Transfer
    incremental: Transfer
    shortfall: number | null
    exciseFeeMinor: number
  } | null
  /** Everything paid in cash by the whole party. Amex's fee is in USD, so it is only added to USD taxes. */
  fees: { amountMinor: number; currency: string } | null
  /** Points and miles already held, at the owner's minimum value, plus every known fee. In US cents. */
  overallMinor: number | null
  seatCheck: 'enough' | 'too_few' | 'unknown'
  /** False when the seats are known to be too few, or the flight has left. */
  bookable: boolean
}

export function evaluate(offer: AwardOffer, passengers: number, prefs: Preferences, today = todayLocal()): Evaluated {
  const partner = findPartner(offer.programName)
  const totalMiles = offer.milesPerPassenger === null ? null : offer.milesPerPassenger * passengers
  const existingMiles = partner ? (prefs.programMiles[partner.id] ?? 0) : 0
  const bonusBps = partner ? activeBonusBps(prefs.bonuses[partner.id], today) : 0
  const seatCheck = offer.seats === null ? 'unknown' : offer.seats >= passengers ? 'enough' : 'too_few'

  let cost: Evaluated['cost'] = null
  if (partner && totalMiles !== null) {
    const deficit = Math.max(0, totalMiles - existingMiles)
    const incremental = amexNeeded(deficit, partner, bonusBps)
    const gross = amexNeeded(totalMiles, partner, bonusBps)
    cost = {
      grossBase: amexNeeded(totalMiles, partner),
      gross,
      incrementalBase: amexNeeded(deficit, partner),
      incremental,
      shortfall: prefs.amexBalance === null ? null : Math.max(0, incremental.amexPoints - prefs.amexBalance),
      exciseFeeMinor: exciseFeeMinor(partner, incremental.amexPoints),
    }
  }
  const taxTotal = totalTaxesMinor(offer.taxes, passengers)
  const fees = offer.taxes === null || taxTotal === null ? null : {
    amountMinor: taxTotal + (offer.taxes.currency === 'USD' ? cost?.exciseFeeMinor ?? 0 : 0),
    currency: offer.taxes.currency,
  }
  const bookable = seatCheck !== 'too_few' && offer.departureDate >= today
  const overallMinor = cost && overallCostMinor(offer, passengers, cost.gross.amexPoints, cost.exciseFeeMinor, prefs.minCents)
  return { offer, overallMinor, partner, totalMiles, existingMiles, bonusBps, cost, fees, seatCheck, bookable }
}

export type SortKey = 'overall' | 'amex' | 'miles' | 'fees' | 'date'

export type Filters = {
  cabin: Cabin | 'all'
  programs: string[]
  airlines: string[]
  nonstopOnly: boolean
  affordableOnly: boolean
  transferableOnly: boolean
}

export const NO_FILTERS: Filters = {
  cabin: 'all', programs: [], airlines: [], nonstopOnly: false, affordableOnly: false, transferableOnly: false,
}

/** What was asked for in the search, enforced here instead of trusting the assistant to do it. */
export const filtersFor = ({ cabin, programs, airlines, nonstop, amexOnly }: SearchQuery): Filters => ({
  ...NO_FILTERS, cabin: cabin === 'any' ? 'all' : cabin, programs, airlines, nonstopOnly: nonstop, transferableOnly: amexOnly,
})

export const carriers = (offer: AwardOffer): string[] => offer.operatingCarrier?.split(', ') ?? []

export function applyFilters(items: Evaluated[], filters: Filters): Evaluated[] {
  return items.filter(({ offer, partner, cost }) =>
    (filters.cabin === 'all' || offer.cabin === filters.cabin) &&
    (!filters.programs.length || filters.programs.includes(offer.programName)) &&
    (!filters.airlines.length || carriers(offer).some((name) => filters.airlines.includes(name))) &&
    (!filters.nonstopOnly || offer.stops === 0) &&
    (!filters.transferableOnly || partner !== null) &&
    (!filters.affordableOnly || cost?.shortfall === 0),
  )
}

/** 1 for lowest first, -1 for highest first. */
type Order = 1 | -1

/** Unknown values always sort last. */
function compareNullable(a: number | null | undefined, b: number | null | undefined, order: Order = 1): number {
  if (a == null || b == null) return Number(a == null) - Number(b == null)
  return (a - b) * order
}

const byAmex = (a: Evaluated, b: Evaluated, order?: Order) =>
  compareNullable(a.cost?.incremental.amexPoints, b.cost?.incremental.amexPoints, order)

const byDate = (a: Evaluated, b: Evaluated, order: Order = 1) =>
  order * (a.offer.departureAt ?? a.offer.departureDate).localeCompare(b.offer.departureAt ?? b.offer.departureDate)

/** Amounts are only compared within one currency; currencies are kept in separate runs. */
function byFees(a: Evaluated, b: Evaluated, order: Order): number {
  const [x, y] = [a.fees, b.fees]
  if (x && y && x.currency !== y.currency) return x.currency.localeCompare(y.currency)
  return compareNullable(x?.amountMinor, y?.amountMinor, order)
}

const COMPARATORS: Record<SortKey, (a: Evaluated, b: Evaluated, order: Order) => number> = {
  overall: (a, b, order) => compareNullable(a.overallMinor, b.overallMinor, order),
  amex: byAmex,
  miles: (a, b, order) => compareNullable(a.totalMiles, b.totalMiles, order),
  fees: byFees,
  date: byDate,
}

/** Options that cannot be booked come last, whatever the sort. */
export function sortResults(items: Evaluated[], key: SortKey, descending = false): Evaluated[] {
  return [...items].sort((a, b) =>
    Number(b.bookable) - Number(a.bookable) || COMPARATORS[key](a, b, descending ? -1 : 1) || byAmex(a, b) || byDate(a, b) || a.offer.id.localeCompare(b.offer.id))
}

/** Groups one physical flight and cabin across programs. Order follows each group's best option. */
export function groupByFlight(sorted: Evaluated[]): Evaluated[][] {
  const groups = new Map<string, Evaluated[]>()
  for (const item of sorted) {
    const key = flightKey(item.offer) ?? `offer:${item.offer.id}`
    const group = groups.get(key)
    if (group) group.push(item)
    else groups.set(key, [item])
  }
  return [...groups.values()]
}

/** Flights in order of their best option. Descending turns the flights around, but each still leads with its best option. */
export function sortFlights(items: Evaluated[], key: SortKey, descending = false): Evaluated[][] {
  const groups = groupByFlight(sortResults(items, key))
  if (!descending) return groups
  const byBest = new Map(groups.map((group) => [group[0]!, group]))
  return sortResults([...byBest.keys()], key, true).map((best) => byBest.get(best)!)
}

export type DayPrice = { date: string; flights: number; amexPoints: number | null }

/** The lowest bookable price for every day from the first flight to the last. Days without flights are included, to keep the row even. */
export function pricesByDay(flights: Evaluated[][]): DayPrice[] {
  const days = new Map<string, DayPrice>()
  for (const flight of flights) {
    const date = flight[0]!.offer.departureDate
    const day = days.get(date) ?? { date, flights: 0, amexPoints: null }
    const prices = flight.flatMap((item) => (item.bookable && item.cost ? [item.cost.incremental.amexPoints] : []))
    if (day.amexPoints !== null) prices.push(day.amexPoints)
    days.set(date, { date, flights: day.flights + 1, amexPoints: prices.length ? Math.min(...prices) : null })
  }
  const [first, last] = [[...days.keys()].sort()[0], [...days.keys()].sort().at(-1)]
  const all: DayPrice[] = []
  for (let date = first; date && last && date <= last; date = addDays(date, 1)) all.push(days.get(date) ?? { date, flights: 0, amexPoints: null })
  return all
}
