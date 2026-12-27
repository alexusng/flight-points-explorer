import { CABIN_LABELS, type SearchQuery } from '../domain/types'
import type { ImportFile } from './manual'

export const EXAMPLE_IMPORT: ImportFile = {
  version: 1,
  source: 'Seats.aero',
  offers: [
    {
      programName: 'Air Canada Aeroplan',
      origin: 'ORD',
      destination: 'HND',
      departureDate: '2027-02-10',
      cabin: 'business',
      milesPerPassenger: 75000,
      observedAt: '2027-01-15T14:30:00Z',
      seats: 2,
      operatingCarrier: 'Example Air',
      flightNumber: 'EX11',
      departureAt: '2027-02-10T12:35',
      arrivalAt: '2027-02-11T16:20',
      durationMinutes: 825,
      stops: 0,
      taxes: { amount: 58.3, currency: 'USD', scope: 'per_person' },
      bookingUrl: null,
    },
  ],
}

/** Instructions for an AI assistant that already has an award-search connector. */
export function buildPrompt(query: SearchQuery): string {
  const cabin = query.cabin === 'any' ? 'any cabin' : CABIN_LABELS[query.cabin].toLowerCase()
  const dates = query.startDate === query.endDate ? query.startDate : `${query.startDate} through ${query.endDate}`
  return `Use the Seats.aero connector to find award flights from ${query.origin} to ${query.destination}, departing ${dates}, ${cabin}, for ${query.passengers} traveler(s). Include every loyalty program it returns.

Reply with one JSON code block in exactly this format and nothing else. The values below are only an example:

${JSON.stringify(EXAMPLE_IMPORT, null, 2)}

Rules:
- Only include results the connector returned. If it fails or finds nothing, return an empty "offers" list.
- Use null for anything the connector did not provide. Never guess or calculate missing values.
- programName is the loyalty program used to book. operatingCarrier is the airline flying the plane.
- milesPerPassenger is for one traveler. cabin is economy, premium_economy, business or first.
- observedAt is when the source last saw the seats, not the current time.
- departureAt and arrivalAt are local airport times with no time zone.
- taxes.amount is in normal currency units (58.30, not 5830). Use scope "unknown" if it is not stated.
- Set "source" to the service that supplied the data. At most 100 offers; keep the lowest prices if there are more.`
}
