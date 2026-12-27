import { z } from 'zod'
import { saveKey } from './domain/flight'
import { MAX_PASSENGERS } from './domain/search'
import { CABINS, type AwardOffer } from './domain/types'
import { mergeImports } from './import/parse'
import { LIBRARY_KEY } from './preferences'

const MAX_FARES = 300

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
const librarySchema = z.object({
  /** Cash price for one traveler in US cents, by flight. */
  fares: z.record(z.string(), z.number().int().positive()),
  trips: z.array(tripSchema),
})

export type SavedFlight = z.infer<typeof flightSchema>
export type Trip = z.infer<typeof tripSchema>
export type Library = z.infer<typeof librarySchema>

export const EMPTY_LIBRARY: Library = { fares: {}, trips: [] }

export function loadLibrary(storage: Pick<Storage, 'getItem'> = localStorage): Library {
  try {
    return librarySchema.parse(JSON.parse(storage.getItem(LIBRARY_KEY) ?? ''))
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

export function setFare(library: Library, key: string, fare: number | null): Library {
  const others = Object.entries(library.fares).filter(([k]) => k !== key)
  const entries = fare === null ? others : [...others, [key, fare] as const]
  return { ...library, fares: Object.fromEntries(entries.slice(-MAX_FARES)) }
}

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
