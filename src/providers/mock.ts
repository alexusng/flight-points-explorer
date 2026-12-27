import { addDays } from '../domain/dates'
import { CABINS, type AwardOffer, type AwardProvider, type Cabin, type SearchQuery } from '../domain/types'

const CARRIERS = [
  { name: 'Demo Pacific', code: 'DP' },
  { name: 'Sample Atlantic', code: 'SA' },
  { name: 'Example Air', code: 'EX' },
]
// The last entry has no direct Amex transfer, to exercise the "unavailable" state.
const PROGRAMS = [
  'Air Canada Aeroplan', 'ANA Mileage Club', 'Virgin Atlantic Flying Club', 'Air France/KLM Flying Blue',
  'Cathay Pacific Asia Miles', 'Aeromexico Rewards', 'JetBlue TrueBlue', 'United MileagePlus',
]
const BASE_MILES: Record<Cabin, number> = { economy: 22_500, premium_economy: 45_000, business: 70_000, first: 110_000 }

/** Small seeded generator (mulberry32 over an FNV-1a hash) so a query always gives the same fixtures. */
function seeded(seed: string): () => number {
  let state = 2166136261
  for (const char of seed) state = Math.imul(state ^ char.charCodeAt(0), 16777619)
  return () => {
    state = (state + 0x6d2b79f5) | 0
    let t = Math.imul(state ^ (state >>> 15), 1 | state)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const pad = (n: number) => String(n).padStart(2, '0')

function offersForDate(query: SearchQuery, date: string, now: Date): AwardOffer[] {
  const random = seeded(`${query.origin}${query.destination}${date}`)
  const int = (min: number, max: number) => min + Math.floor(random() * (max - min + 1))
  const offers: AwardOffer[] = []

  for (let flight = 0, flights = int(0, 2); flight < flights; flight++) {
    const carrier = CARRIERS[int(0, CARRIERS.length - 1)]!
    const number = `${carrier.code}${int(100, 999)}`
    const cabin = CABINS[int(0, CABINS.length - 1)]!
    const hour = int(6, 21)
    const minute = int(0, 11) * 5
    const duration = int(9, 28) * 30
    const arrival = hour * 60 + minute + duration
    const timesKnown = random() > 0.15
    const seats = random() > 0.2 ? int(1, 6) : null
    const firstProgram = int(0, PROGRAMS.length - 1)

    for (let i = 0, programs = int(1, 3); i < programs; i++) {
      const programName = PROGRAMS[(firstProgram + i * 3) % PROGRAMS.length]!
      const currency = random() > 0.75 ? 'CAD' : 'USD'
      offers.push({
        id: `demo-${query.origin}-${query.destination}-${date}-${flight}-${i}`,
        provider: 'mock',
        sourceName: 'Demo data',
        programName,
        origin: query.origin,
        destination: query.destination,
        departureDate: date,
        operatingCarrier: carrier.name,
        flightNumber: number,
        departureAt: timesKnown ? `${date}T${pad(hour)}:${pad(minute)}` : null,
        arrivalAt: timesKnown
          ? `${addDays(date, Math.floor(arrival / 1440))}T${pad(Math.floor((arrival % 1440) / 60))}:${pad(arrival % 60)}`
          : null,
        durationMinutes: timesKnown ? duration : null,
        stops: 0,
        cabin,
        seats,
        milesPerPassenger: BASE_MILES[cabin] + int(-8, 20) * 500,
        taxes: random() > 0.12 ? { amountMinor: int(560, 38_000), currency, scope: 'per_person' } : null,
        observedAt: random() > 0.1 ? new Date(now.getTime() - int(5, 2880) * 60_000).toISOString() : null,
        retrievedAt: now.toISOString(),
        bookingUrl: null,
      })
    }
  }
  return offers.filter((offer) => query.cabin === 'any' || offer.cabin === query.cabin)
}

export const mockProvider: AwardProvider = {
  async search(query, signal) {
    await new Promise((resolve) => setTimeout(resolve, 250))
    signal?.throwIfAborted()
    const now = new Date()
    const offers: AwardOffer[] = []
    for (let date = query.startDate; date <= query.endDate; date = addDays(date, 1)) {
      offers.push(...offersForDate(query, date, now))
    }
    return { offers, retrievedAt: now.toISOString(), warnings: [] }
  },
}
