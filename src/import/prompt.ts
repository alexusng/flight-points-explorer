import { addDays, todayLocal } from '../domain/dates'
import { HORIZON_DAYS } from '../domain/search'
import { searchWindow } from '../domain/tripDates'
import { CABIN_LABELS, CABINS, type Cabin, type SearchQuery } from '../domain/types'
import { PARTNERS } from '../points/partners'
import type { Route } from '../roundTrip'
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
  'minutesOld', 'bookingUrl',
] as const

const EXAMPLE_ROW = [
  'Air Canada Aeroplan', 'ORD', 'HND', '2027-02-10', 'business', 75000, 2, 'Example Air', 'EX11', '2027-02-10T12:35',
  '2027-02-11T16:20', 825, 0, null, 'Boeing 787-9', 58.3, 'USD', 'per_person', 95, null,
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

/** Cheap economy seats can fill a mixed search, and a reply that runs out of room loses whatever comes last. */
const EACH_CABIN = `Run a separate search for each cabin, in this order: ${CABINS.toReversed().map((c) => CABIN_LABELS[c].toLowerCase()).join(', ')}. Do not stop after one cabin, even if it has many results.\n\n`

const BOTH_WAYS = 'Search each direction separately, as one-way flights, and put both in the same list. Do not stop after the first direction, and do not pair or add up flights: my app does that.\n\n'

const FILL_FAIRLY = 'If they will not all fit in one reply, include some from every loyalty program before adding more from any one program.'

/** Names from the connector's own tool list. It returns only direct flights, 25 at a time, unless told otherwise. */
const settings = (query: SearchQuery) => `Use get_flights with these settings:
- max_stops: ${query.nonstop ? 0 : '3, because it returns only direct flights if this is left out'}.
- max_results: 50. Then repeat with offset set to next_offset until has_more is false.
- transfer_partners: search once with ["amexus"], then again without it. The first search finds programs I can reach with Amex points, which one airline can otherwise crowd out.

`

const REPLY_FORMAT = `Reply with one JSON code block in exactly this format and nothing else. The row below is only an example:

${EXAMPLE}

Rules:
- One row per result, one line per row. Each row is a list of values in the same order as "columns", not an object with names.
- Only include results the connector returned.
- Set "status" to "no_connector" if you cannot use the Seats.aero connector in this chat, "failed" if it gave an error, or "ok" if the search worked. Use an empty "rows" list for the first two. An empty list with "ok" means the search ran and found nothing.
- Use null for anything the connector did not provide. Never guess or calculate missing values.
- programName is the loyalty program used to book. operatingCarrier is the airline flying the plane, not the one selling the ticket. Copy names or codes as the connector gives them. If a trip uses several airlines, list each one, such as "Air Canada, ANA".
- milesPerPassenger is for one traveler. cabin is economy, premium_economy, business or first.
- connections lists the connection airports in order, such as "YYZ, NRT". For connecting trips, flightNumber and aircraft list each flight in order too.
- minutesOld is how many minutes ago the source last saw the seats. The connector calls it minutes_old.
- departureAt and arrivalAt are local airport times with no time zone.
- taxAmount is in normal currency units (58.30, not 5830). taxScope is per_person, total or unknown.
- Set "source" to the service that supplied the data.
- ${WHEN_FULL}`

/** Instructions for an AI assistant that already has an award-search connector. */
export function buildPrompt(query: SearchQuery, today = todayLocal()): string {
  const cabin = query.cabin === 'any' ? 'any cabin' : CABIN_LABELS[query.cabin].toLowerCase()
  const days = (date: string) => {
    const [from, to] = searchWindow(date, query.flexDays, today, addDays(today, HORIZON_DAYS))
    return from === to ? from : `${from} through ${to}`
  }
  const back = query.endDate && `, and back from ${query.destination} to ${query.origin}, departing ${days(query.endDate)}`
  return `${PROMPT_OPENING} from ${query.origin} to ${query.destination}, departing ${days(query.startDate)}${back}, ${cabin}, for ${query.passengers} traveler(s).${limits(query)}

${back && BOTH_WAYS}${query.cabin === 'any' ? EACH_CABIN : ''}${settings(query)}I want as many results as possible, from as many airlines and loyalty programs as possible, not only the cheapest. Search smaller date ranges if the connector cuts the list short. ${FILL_FAIRLY} Do not sort, filter, summarize or remove repeats: my app does that.

${REPLY_FORMAT}`
}

/** Enough to find the cheapest trip that connects, and few enough for every leg to fit in one reply. */
const HUB_RESULTS = 10
/** The second flight can leave this many days after the first, to allow for long flights and the date line. */
const HUB_LATER_DAYS = 2

/** Asks for each half of a trip through each hub. The app joins the halves. */
export function buildHubPrompt(query: SearchQuery & { cabin: Cabin }, hubs: string[], today = todayLocal()): string {
  const { origin, destination, startDate, endDate, flexDays, passengers, nonstop } = query
  const last = addDays(today, HORIZON_DAYS)
  const legs = (from: string, to: string, date: string) => {
    const [first, end] = searchWindow(date, flexDays, today, last)
    const later = addDays(end, HUB_LATER_DAYS)
    return hubs.flatMap((hub) => [`${from} to ${hub}, departing ${first} through ${end}`, `${hub} to ${to}, departing ${first} through ${later > last ? last : later}`])
  }
  const searches = [...legs(origin, destination, startDate), ...(endDate ? legs(destination, origin, endDate) : [])]
  return `${PROMPT_OPENING} for the ${searches.length} one-way searches below. They are halves of trips from ${origin} to ${destination} through a hub airport, for ${passengers} traveler(s).

${searches.map((search, i) => `${i + 1}. ${search}`).join('\n')}

Run get_flights once for each line, with these settings:
- cabin: ${query.cabin === 'premium_economy' ? 'premium' : query.cabin}
- max_stops: ${nonstop ? 0 : 1}
- max_results: ${HUB_RESULTS}. Use only the first page.
- transfer_partners: ["amexus"]${passengers > 1 ? `\n- min_seats: ${passengers}` : ''}

Do every search, even if earlier ones find plenty or nothing. Put all the results in one list. Do not pair, add up, sort, filter or summarize flights: my app does that. Always include departureAt and arrivalAt, because my app needs them to match connections.

${REPLY_FORMAT}`
}

/** For the same chat, which already has the search and the format. */
export function buildFollowUp(missing: Route[] = []): string {
  const first = missing.map(({ origin, destination }) =>
    ` You have not sent me any flights from ${origin} to ${destination}. Search that direction now, before anything else, as one-way flights on the dates I gave for it.`).join('')
  return `${FOLLOW_UP_OPENING}.${first} Send the results you have not sent me yet, including any directions, cabins, pages or dates you have not checked, in the same JSON format and with the same rules. Each row is a list of values in the same order as "columns", not an object with names. ${FILL_FAIRLY} ${WHEN_FULL} If there is nothing left, return an empty "rows" list.`
}
