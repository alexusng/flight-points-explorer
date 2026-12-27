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
  /** The day to leave. */
  startDate: string
  /** The day to return. Empty for a one-way trip. */
  endDate: string
  /** Also search this many days before and after each date. */
  flexDays: number
  cabin: Cabin | 'any'
  passengers: number
  /** Empty lists mean no restriction. */
  airlines: string[]
  programs: string[]
  amexOnly: boolean
  nonstop: boolean
}

export type Taxes = { amountMinor: number; currency: string; scope: 'per_person' | 'total' | 'unknown' }

export type AwardOffer = {
  id: string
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
  /** Connection airports and aircraft, as the source wrote them. */
  connections: string | null
  aircraft: string | null
  cabin: Cabin
  seats: number | null
  milesPerPassenger: number | null
  taxes: Taxes | null
  observedAt: string | null
  importedAt: string
  bookingUrl: string | null
}

export type ImportResult = {
  offers: AwardOffer[]
  importedAt: string
  warnings: string[]
}
