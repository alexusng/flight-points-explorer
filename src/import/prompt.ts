import { CABIN_LABELS, type AwardOffer, type SearchQuery } from '../domain/types'
import { PARTNERS } from '../points/partners'
import type { ImportFile } from './parse'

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
      connections: null,
      aircraft: 'Boeing 787-9',
      taxes: { amount: 58.3, currency: 'USD', scope: 'per_person' },
      bookingUrl: null,
    },
  ],
}

/** Rows instead of named fields roughly halve the reply, so more results fit in it. */
export const COLUMNS = [
  'programName', 'origin', 'destination', 'departureDate', 'cabin', 'milesPerPassenger', 'seats', 'operatingCarrier',
  'flightNumber', 'departureAt', 'arrivalAt', 'durationMinutes', 'stops', 'connections', 'aircraft', 'taxAmount', 'taxCurrency', 'taxScope',
  'observedAt', 'bookingUrl',
] as const

const EXAMPLE_ROW = [
  'Air Canada Aeroplan', 'ORD', 'HND', '2027-02-10', 'business', 75000, 2, 'Example Air', 'EX11', '2027-02-10T12:35',
  '2027-02-11T16:20', 825, 0, null, 'Boeing 787-9', 58.3, 'USD', 'per_person', '2027-01-15T14:30:00Z', null,
]

const EXAMPLE = `{"version":2,"status":"ok","source":"Seats.aero","columns":${JSON.stringify(COLUMNS)},"rows":[
${JSON.stringify(EXAMPLE_ROW)}
]}`

export const PROMPT_OPENING = 'Use the Seats.aero connector to find award flights'
export const FOLLOW_UP_OPENING = 'Continue the same award flight search'

const WHEN_FULL = 'If they do not all fit in one reply, stop after a complete row and close the JSON. I will ask for the rest.'

function limits(query: SearchQuery): string {
  const programs = query.programs.length ? query.programs : query.amexOnly ? PARTNERS.map((p) => p.name) : []
  const lines = [
    query.airlines.length && `Only flights operated by: ${query.airlines.join(', ')}.`,
    programs.length && `Only these loyalty programs: ${programs.join(', ')}.`,
    query.nonstop && 'Only nonstop flights.',
  ].filter(Boolean)
  if (!lines.length) return ''
  return `\n\nWhere the connector has its own setting for one of these, use it. Otherwise skip it, because my app filters the results:\n${lines.map((l) => `- ${l}`).join('\n')}`
}

/** Instructions for an AI assistant that already has an award-search connector. */
export function buildPrompt(query: SearchQuery): string {
  const cabin = query.cabin === 'any' ? 'any cabin' : CABIN_LABELS[query.cabin].toLowerCase()
  const dates = query.startDate === query.endDate ? query.startDate : `${query.startDate} through ${query.endDate}`
  return `${PROMPT_OPENING} from ${query.origin} to ${query.destination}, departing ${dates}, ${cabin}, for ${query.passengers} traveler(s).${limits(query)}

Get all the results: go through every page the connector offers, and search smaller date ranges if it cuts the list short. Copy every one in the order it comes. Do not sort, filter, summarize or remove repeats: my app does that.

Reply with one JSON code block in exactly this format and nothing else. The row below is only an example:

${EXAMPLE}

Rules:
- One row per result, one line per row, values in the same order as "columns".
- Only include results the connector returned.
- Set "status" to "no_connector" if you cannot use the Seats.aero connector in this chat, "failed" if it gave an error, or "ok" if the search worked. Use an empty "rows" list for the first two. An empty list with "ok" means the search ran and found nothing.
- Use null for anything the connector did not provide. Never guess or calculate missing values.
- programName is the loyalty program used to book. operatingCarrier is the airline flying the plane, not the one selling the ticket. Copy names or codes as the connector gives them. If a trip uses several airlines, list each one, such as "Air Canada, ANA".
- milesPerPassenger is for one traveler. cabin is economy, premium_economy, business or first.
- connections lists the connection airports in order, such as "YYZ, NRT". For connecting trips, flightNumber and aircraft list each flight in order too.
- observedAt is when the source last saw the seats, not the current time.
- departureAt and arrivalAt are local airport times with no time zone.
- taxAmount is in normal currency units (58.30, not 5830). taxScope is per_person, total or unknown.
- Set "source" to the service that supplied the data.
- ${WHEN_FULL}`
}

/** For the same chat, which already has the search and the format. */
export const FOLLOW_UP_PROMPT = `${FOLLOW_UP_OPENING}. Send the results you have not sent me yet, including any pages or dates you have not checked, in the same JSON format and with the same rules. ${WHEN_FULL} If there is nothing left, return an empty "rows" list.`

/** A question to read in the chat, not something to import. */
export function buildFlightQuestion(offers: AwardOffer[], passengers: number): string {
  const flight = offers[0]!
  const known = [
    flight.operatingCarrier && `operated by ${flight.operatingCarrier}`,
    flight.flightNumber && `flight ${flight.flightNumber}`,
    flight.departureAt && `departing ${flight.departureAt.slice(11)} local time`,
  ].filter(Boolean)
  return `Tell me more about this award flight: ${flight.origin} to ${flight.destination} on ${flight.departureDate}, ${CABIN_LABELS[flight.cabin].toLowerCase()}, for ${passengers} traveler(s)${known.length ? `, ${known.join(', ')}` : ''}. I could book it with: ${offers.map((o) => o.programName).join(', ')}.

Use the Seats.aero connector for the flight itself. Cover, briefly:
- Each flight segment: times, aircraft, and layover length
- What the seat is like in this cabin on this aircraft
- Checked and carry-on bags included
- Change and cancellation fees for each program listed
- Whether the seats still show as available, and when that was last checked

Say where each answer comes from, and say so plainly if you cannot find something.`
}
