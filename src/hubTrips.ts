import type { AwardOffer } from './domain/types'
import { saveKey } from './domain/flight'
import type { Preferences } from './preferences'
import type { Evaluated } from './results'
import { leavesAfterArrival, tripTotal, type TripTotal } from './roundTrip'

/** A search for two separate tickets that meet at a hub. */
export type HubSearch = { origin: string; destination: string; hubs: string[]; returning: boolean }
type Leg = { direction: 'out' | 'back'; hub: string; part: 'first' | 'second' }
export type HubTrip = { hub: string; first: Evaluated; second: Evaluated; waitMinutes: number; total: TripTotal }

/** Separate tickets need time to collect bags and check in again. Longer than a day is a stopover, not a connection. */
export const MIN_WAIT_HOURS = 3
export const MAX_WAIT_HOURS = 24

/** Which half of a hub trip this flight is. Null for a flight between the trip's own airports. */
export function legOf(offer: AwardOffer, search: HubSearch | null): Leg | null {
  if (!search) return null
  const { origin, destination, hubs } = search
  if (hubs.includes(offer.destination)) {
    if (offer.origin === origin) return { direction: 'out', hub: offer.destination, part: 'first' }
    if (offer.origin === destination) return { direction: 'back', hub: offer.destination, part: 'first' }
  }
  if (hubs.includes(offer.origin)) {
    if (offer.destination === destination) return { direction: 'out', hub: offer.origin, part: 'second' }
    if (offer.destination === origin) return { direction: 'back', hub: offer.origin, part: 'second' }
  }
  return null
}

export function mergeSearches(old: HubSearch | null, next: HubSearch): HubSearch {
  if (!old || old.origin !== next.origin || old.destination !== next.destination) return next
  return { ...next, hubs: [...new Set([...old.hubs, ...next.hubs])], returning: old.returning || next.returning }
}

/** Both times are local to the hub, so they can be compared directly. Null when either is unknown. */
function waitBetween(first: AwardOffer, second: AwardOffer): number | null {
  if (!first.arrivalAt || !second.departureAt) return null
  return (Date.parse(`${second.departureAt}Z`) - Date.parse(`${first.arrivalAt}Z`)) / 60_000
}

type By = 'amex' | 'overall'
const compare = (a: TripTotal, b: TripTotal, by: By) =>
  (by === 'overall' && a.overallMinor !== b.overallMinor ? (a.overallMinor ?? Infinity) - (b.overallMinor ?? Infinity) : 0) || a.amexPoints - b.amexPoints

/** Trips that connect, cheapest first. Only the best one for each hub, pair of programs, cabins and day is kept, so one route cannot fill the list. */
export function hubTrips(items: Evaluated[], search: HubSearch, by: By, passengers: number, prefs: Preferences): Record<Leg['direction'], HubTrip[]> {
  const legs = items.flatMap((item) => {
    const leg = item.bookable && item.cost ? legOf(item.offer, search) : null
    return leg ? [{ ...leg, item }] : []
  })
  const build = (direction: Leg['direction']) => {
    const best = new Map<string, HubTrip>()
    const seconds = legs.filter((leg) => leg.direction === direction && leg.part === 'second')
    for (const { hub, item: first } of legs.filter((leg) => leg.direction === direction && leg.part === 'first')) {
      for (const { item: second } of seconds.filter((leg) => leg.hub === hub)) {
        const waitMinutes = waitBetween(first.offer, second.offer)
        if (waitMinutes === null || waitMinutes < MIN_WAIT_HOURS * 60 || waitMinutes > MAX_WAIT_HOURS * 60) continue
        const total = tripTotal([first, second], passengers, prefs)
        if (!total) continue
        const key = [hub, first.offer.departureDate, ...[first, second].flatMap(({ offer }) => [offer.programName, offer.cabin])].join('|')
        const current = best.get(key)
        const order = current ? compare(total, current.total, by) || waitMinutes - current.waitMinutes : -1
        if (order < 0) best.set(key, { hub, first, second, waitMinutes, total })
      }
    }
    return [...best.values()].sort((a, b) => compare(a.total, b.total, by) || a.waitMinutes - b.waitMinutes)
  }
  return { out: build('out'), back: build('back') }
}

/** The cheapest hub trip there and hub trip back that can be flown together. */
export function bestHubRoundTrip({ out, back }: Record<Leg['direction'], HubTrip[]>, by: By, passengers: number, prefs: Preferences): TripTotal | null {
  let best: TripTotal | null = null
  for (const there of out) {
    for (const home of back) {
      if (!leavesAfterArrival(there.second.offer, home.first.offer)) continue
      const total = tripTotal([there.first, there.second, home.first, home.second], passengers, prefs)
      if (total && (!best || compare(total, best, by) < 0)) best = total
    }
  }
  return best
}

export const hubTripKey = ({ first, second }: HubTrip) => `${saveKey(first.offer)}|${first.offer.programName}|${saveKey(second.offer)}|${second.offer.programName}`
