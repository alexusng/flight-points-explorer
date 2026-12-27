import { activeBonusBps, type Preferences } from './preferences'
import { amexNeeded, type Transfer } from './points/convert'
import { exciseFeeMinor, findPartner, type Program } from './points/partners'
import type { AwardOffer, Cabin } from './domain/types'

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
    grossExciseFeeMinor: number
  } | null
  seatCheck: 'enough' | 'too_few' | 'unknown'
}

export function evaluate(offer: AwardOffer, passengers: number, prefs: Preferences, today?: string): Evaluated {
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
      grossExciseFeeMinor: exciseFeeMinor(partner, gross.amexPoints),
    }
  }
  return { offer, partner, totalMiles, existingMiles, bonusBps, cost, seatCheck }
}

export type SortKey = 'amex' | 'miles' | 'fees' | 'date'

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

export function applyFilters(items: Evaluated[], filters: Filters): Evaluated[] {
  return items.filter(({ offer, partner, cost }) =>
    (filters.cabin === 'all' || offer.cabin === filters.cabin) &&
    (!filters.programs.length || filters.programs.includes(offer.programName)) &&
    (!filters.airlines.length || (offer.operatingCarrier !== null && filters.airlines.includes(offer.operatingCarrier))) &&
    (!filters.nonstopOnly || offer.stops === 0) &&
    (!filters.transferableOnly || partner !== null) &&
    (!filters.affordableOnly || cost?.shortfall === 0),
  )
}

/** Unknown values always sort last. */
function compareNullable(a: number | null | undefined, b: number | null | undefined): number {
  if (a == null || b == null) return Number(a == null) - Number(b == null)
  return a - b
}

const byAmex = (a: Evaluated, b: Evaluated) =>
  compareNullable(a.cost?.incremental.amexPoints, b.cost?.incremental.amexPoints)

const byDate = (a: Evaluated, b: Evaluated) =>
  (a.offer.departureAt ?? a.offer.departureDate).localeCompare(b.offer.departureAt ?? b.offer.departureDate)

/** Amounts are only compared within one currency; currencies are kept in separate runs. */
function byFees(a: Evaluated, b: Evaluated): number {
  const [x, y] = [a.offer.taxes, b.offer.taxes]
  if (x && y && x.currency !== y.currency) return x.currency.localeCompare(y.currency)
  return compareNullable(x?.amountMinor, y?.amountMinor)
}

const COMPARATORS: Record<SortKey, (a: Evaluated, b: Evaluated) => number> = {
  amex: byAmex,
  miles: (a, b) => compareNullable(a.totalMiles, b.totalMiles),
  fees: byFees,
  date: byDate,
}

export function sortResults(items: Evaluated[], key: SortKey): Evaluated[] {
  return [...items].sort((a, b) =>
    COMPARATORS[key](a, b) || byAmex(a, b) || byDate(a, b) || a.offer.id.localeCompare(b.offer.id))
}

function flightKey({ offer }: Evaluated): string {
  const { operatingCarrier, flightNumber, departureAt, origin, destination, cabin, id } = offer
  if (!operatingCarrier || !flightNumber || !departureAt) return `offer:${id}`
  return ['flight', operatingCarrier, flightNumber, origin, destination, departureAt, cabin].join('|').toUpperCase()
}

/** Groups one physical flight and cabin across programs. Order follows each group's best option. */
export function groupByFlight(sorted: Evaluated[]): Evaluated[][] {
  const groups = new Map<string, Evaluated[]>()
  for (const item of sorted) {
    const key = flightKey(item)
    const group = groups.get(key)
    if (group) group.push(item)
    else groups.set(key, [item])
  }
  return [...groups.values()]
}
