import { z } from 'zod'
import { saveKey } from './domain/flight'
import { MAX_PASSENGERS } from './domain/search'
import { CABINS, type AwardOffer } from './domain/types'
import { mergeImports } from './import/parse'
import { programLabel } from './points/partners'
import { LIBRARY_KEY } from './preferences'

const MAX_ENTRIES = 300

const text = z.string().nullable()
const count = z.number().nullable()
const offerSchema: z.ZodType<AwardOffer> = z.object({
  id: z.string(), sourceName: z.string(), programName: z.string(), origin: z.string(), destination: z.string(),
  departureDate: z.string(), operatingCarrier: text, flightNumber: text, departureAt: text, arrivalAt: text,
  durationMinutes: count, stops: count, connections: text, aircraft: text, cabin: z.enum(CABINS), seats: count,
  milesPerPassenger: count,
  taxes: z.object({ amountMinor: z.number(), currency: z.string(), scope: z.enum(['per_person', 'total', 'unknown']) }).nullable(),
  observedAt: text, importedAt: z.string(),
  bookingUrl: z.url({ protocol: /^https$/ }).nullable(),
})
const flightSchema = z.object({ key: z.string(), offers: z.array(offerSchema).min(1), note: z.string() })
const tripSchema = z.object({ name: z.string(), passengers: z.number().int().min(1).max(MAX_PASSENGERS), flights: z.array(flightSchema) })
const fareSchema = z.number().int().positive()
const ticksSchema = z.array(z.string())

export type SavedFlight = z.infer<typeof flightSchema>
export type Trip = z.infer<typeof tripSchema>
export type Library = {
  /** Cash price for one traveler in US cents, by flight. */
  fares: Record<string, number>
  /** Checklist steps already done, by flight and program. */
  ticks: Record<string, string[]>
  trips: Trip[]
}

/** Updates are functions, so they apply to what is stored now and not to an older copy from another tab. */
export type UpdateLibrary = (change: (library: Library) => Library) => void

export const EMPTY_LIBRARY: Library = { fares: {}, ticks: {}, trips: [] }

const valid = <T>(schema: z.ZodType<T>, value: unknown): T[] => {
  const parsed = schema.safeParse(value)
  return parsed.success ? [parsed.data] : []
}
const list = (value: unknown): unknown[] => (Array.isArray(value) ? value : [])
const record = <T>(schema: z.ZodType<T>, value: unknown): Record<string, T> =>
  Object.fromEntries(Object.entries(value ?? {}).flatMap(([key, v]) => valid(schema, v).map((ok) => [key, ok])))

/** Reads each record on its own, so a damaged one does not cost the user the rest. */
export function loadLibrary(storage: Pick<Storage, 'getItem'> = localStorage): Library {
  try {
    const stored = JSON.parse(storage.getItem(LIBRARY_KEY) ?? '') as Partial<Record<keyof Library, unknown>>
    const trips = list(stored.trips).flatMap((raw) => {
      const trip = raw as { flights?: unknown } | null
      const flights = list(trip?.flights).flatMap((flight) => {
        const offers = list((flight as { offers?: unknown } | null)?.offers).flatMap((offer) => valid(offerSchema, offer))
          // Saved before the app knew this program's name. Without this, a new import would add a second copy of it.
          .map((offer) => ({ ...offer, programName: programLabel(offer.programName) }))
        return valid(flightSchema, { ...(flight as object), offers })
      })
      return flights.length ? valid(tripSchema, { ...trip, flights }) : []
    })
    return { fares: record(fareSchema, stored.fares), ticks: record(ticksSchema, stored.ticks), trips }
  } catch {
    return EMPTY_LIBRARY
  }
}

/** Returns false when the browser refused to store it. */
export function saveLibrary(library: Library): boolean {
  try {
    localStorage.setItem(LIBRARY_KEY, JSON.stringify(library))
    return true
  } catch {
    return false
  }
}

/** Newest entries go last, and the oldest are dropped past the limit. */
function withEntry<T>(entries: Record<string, T>, key: string, value: T | null): Record<string, T> {
  const others = Object.entries(entries).filter(([k]) => k !== key)
  return Object.fromEntries((value === null ? others : [...others, [key, value] as const]).slice(-MAX_ENTRIES))
}

export const setFare = (library: Library, key: string, fare: number | null): Library =>
  ({ ...library, fares: withEntry(library.fares, key, fare) })

export const ticksKey = (offer: AwardOffer) => `${saveKey(offer)}|${offer.programName}`

export function setTick(library: Library, key: string, step: string, done: boolean): Library {
  const ticks = (library.ticks[key] ?? []).filter((id) => id !== step)
  if (done) ticks.push(step)
  return { ...library, ticks: withEntry(library.ticks, key, ticks.length ? ticks : null) }
}

export const updateTrip = (library: Library, name: string, change: (trip: Trip) => Trip): Library =>
  ({ ...library, trips: library.trips.map((trip) => (trip.name === name ? change(trip) : trip)) })

export const tripWith = (library: Library, key: string): Trip | undefined =>
  library.trips.find((trip) => trip.flights.some((flight) => flight.key === key))

export function removeFlight(library: Library, key: string): Library {
  const trips = library.trips
    .map((trip) => ({ ...trip, flights: trip.flights.filter((flight) => flight.key !== key) }))
    .filter((trip) => trip.flights.length > 0)
  return { ...library, trips }
}

/** Offer IDs are only unique within one import, so saved offers get their own. */
const withSavedIds = (key: string, offers: AwardOffer[]) => offers.map((offer, i) => ({ ...offer, id: `${key}#${i}` }))

/** Gives saved flights the newer prices and seats from an import. */
export function refreshTrips(library: Library, imported: AwardOffer[]): Library {
  const refresh = (flight: SavedFlight): SavedFlight => {
    const offers = imported.filter((offer) => saveKey(offer) === flight.key)
    if (!offers.length) return flight
    const batch = (list: AwardOffer[]) => ({ offers: list, importedAt: '', warnings: [] })
    return { ...flight, offers: withSavedIds(flight.key, mergeImports([batch(flight.offers), batch(offers)]).offers) }
  }
  return { ...library, trips: library.trips.map((trip) => ({ ...trip, flights: trip.flights.map(refresh) })) }
}

/** Saves a flight to a trip, creating the trip if needed. A flight is only ever in one trip. */
export function saveFlight(library: Library, name: string, { key, offers, note }: SavedFlight, passengers: number): Library {
  const flight = { key, offers: withSavedIds(key, offers), note }
  const cleared = removeFlight(library, key)
  const exists = cleared.trips.some((trip) => trip.name === name)
  return {
    ...cleared,
    trips: exists
      ? cleared.trips.map((trip) => (trip.name === name ? { ...trip, flights: [...trip.flights, flight] } : trip))
      : [...cleared.trips, { name, passengers, flights: [flight] }],
  }
}
