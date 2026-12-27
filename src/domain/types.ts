export const CABINS = ['economy', 'premium_economy', 'business', 'first'] as const
export type Cabin = (typeof CABINS)[number]

export const CABIN_LABELS: Record<Cabin, string> = {
  economy: 'Economy',
  premium_economy: 'Premium economy',
  business: 'Business',
  first: 'First',
}

export type SearchQuery = {
  origin: string
  destination: string
  startDate: string
  endDate: string
  cabin: Cabin | 'any'
  passengers: number
}

export type Taxes = { amountMinor: number; currency: string; scope: 'per_person' | 'total' | 'unknown' }

export type AwardOffer = {
  id: string
  provider: 'mock' | 'manual'
  sourceName: string
  programName: string
  origin: string
  destination: string
  departureDate: string
  operatingCarrier: string | null
  flightNumber: string | null
  /** Airport-local wall time, YYYY-MM-DDTHH:mm. Never converted between time zones. */
  departureAt: string | null
  arrivalAt: string | null
  durationMinutes: number | null
  stops: number | null
  cabin: Cabin
  seats: number | null
  milesPerPassenger: number | null
  taxes: Taxes | null
  observedAt: string | null
  retrievedAt: string
  bookingUrl: string | null
}

export type SearchResult = {
  offers: AwardOffer[]
  retrievedAt: string
  warnings: string[]
}

export interface AwardProvider {
  search(query: SearchQuery, signal?: AbortSignal): Promise<SearchResult>
}
