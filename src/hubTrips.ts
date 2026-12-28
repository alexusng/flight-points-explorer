import { addDays } from './domain/dates'
import type { AwardOffer } from './domain/types'
import { saveKey } from './domain/flight'
import type { Preferences } from './preferences'
import type { Evaluated } from './results'
import { compareTotals, tripTotal, type RankBy, type TripTotal } from './roundTrip'

/** A search for two separate tickets that meet at a hub. */
export type HubSearch = { origin: string; destination: string; hubs: string[]; returning: boolean }
type Leg = { direction: 'out' | 'back'; hub: string; part: 'first' | 'second' }
export type HubTrip = {
  hub: string
  first: Evaluated
  second: Evaluated
  waitMinutes: number
  /** From the first takeoff to the last landing. Null when either flight's length is unknown. */
  totalMinutes: number | null
  /** The wait covers 3 AM at the hub. */
  overnight: boolean
  total: TripTotal
}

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

/** Hub-local times, like the ones they are compared with. */
function coversNight(from: string, to: string): boolean {
  const night = from.slice(11) < '03:00' ? from.slice(0, 10) : addDays(from.slice(0, 10), 1)
  return to >= `${night}T03:00`
}

/** Trips that connect, cheapest first. Only the best one for each hub, pair of programs, cabins and day is kept, so one route cannot fill the list. */
export function hubTrips(items: Evaluated[], search: HubSearch, by: RankBy, passengers: number, prefs: Preferences, maxWaitHours = MAX_WAIT_HOURS): Record<Leg['direction'], HubTrip[]> {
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
        if (waitMinutes === null || waitMinutes < MIN_WAIT_HOURS * 60 || waitMinutes > maxWaitHours * 60) continue
        const total = tripTotal([first, second], passengers, prefs)
        if (!total) continue
        const key = [hub, first.offer.departureDate, ...[first, second].flatMap(({ offer }) => [offer.programName, offer.cabin])].join('|')
        const current = best.get(key)
        const order = current ? compareTotals(total, current.total, by) || waitMinutes - current.waitMinutes : -1
        if (order >= 0) continue
        const [length1, length2] = [first.offer.durationMinutes, second.offer.durationMinutes]
        best.set(key, {
          hub, first, second, waitMinutes, total,
          totalMinutes: length1 === null || length2 === null ? null : length1 + waitMinutes + length2,
          overnight: coversNight(first.offer.arrivalAt!, second.offer.departureAt!),
        })
      }
    }
    return [...best.values()].sort((a, b) => compareTotals(a.total, b.total, by) || a.waitMinutes - b.waitMinutes)
  }
  return { out: build('out'), back: build('back') }
}

export const hubTripKey = ({ first, second }: HubTrip) => `${saveKey(first.offer)}|${first.offer.programName}|${saveKey(second.offer)}|${second.offer.programName}`
