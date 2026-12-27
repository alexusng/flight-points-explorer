/** Common airports for suggestions only. Any three-letter code can be typed. */
export const AIRPORTS: readonly (readonly [code: string, name: string])[] = [
  ['ORD', 'Chicago O’Hare'], ['MDW', 'Chicago Midway'], ['ATL', 'Atlanta'], ['AUS', 'Austin'], ['BOS', 'Boston'],
  ['CLT', 'Charlotte'], ['DEN', 'Denver'], ['DFW', 'Dallas/Fort Worth'], ['DTW', 'Detroit'], ['EWR', 'Newark'],
  ['HNL', 'Honolulu'], ['IAD', 'Washington Dulles'], ['IAH', 'Houston'], ['JFK', 'New York JFK'], ['LAS', 'Las Vegas'],
  ['LAX', 'Los Angeles'], ['LGA', 'New York LaGuardia'], ['MCO', 'Orlando'], ['MIA', 'Miami'], ['MSP', 'Minneapolis'],
  ['PDX', 'Portland'], ['PHL', 'Philadelphia'], ['PHX', 'Phoenix'], ['SAN', 'San Diego'], ['SEA', 'Seattle'],
  ['SFO', 'San Francisco'], ['SLC', 'Salt Lake City'], ['YUL', 'Montréal'], ['YVR', 'Vancouver'], ['YYZ', 'Toronto'],
  ['CUN', 'Cancún'], ['MEX', 'Mexico City'], ['BOG', 'Bogotá'], ['EZE', 'Buenos Aires'], ['GRU', 'São Paulo'],
  ['LIM', 'Lima'], ['SCL', 'Santiago'], ['AMS', 'Amsterdam'], ['ATH', 'Athens'], ['BCN', 'Barcelona'],
  ['CDG', 'Paris'], ['CPH', 'Copenhagen'], ['DUB', 'Dublin'], ['FCO', 'Rome'], ['FRA', 'Frankfurt'],
  ['IST', 'Istanbul'], ['LHR', 'London Heathrow'], ['LIS', 'Lisbon'], ['MAD', 'Madrid'], ['MUC', 'Munich'],
  ['ZRH', 'Zürich'], ['DOH', 'Doha'], ['DXB', 'Dubai'], ['BKK', 'Bangkok'], ['DEL', 'Delhi'], ['HAN', 'Hanoi'],
  ['HKG', 'Hong Kong'], ['HND', 'Tokyo Haneda'], ['ICN', 'Seoul Incheon'], ['KIX', 'Osaka'], ['KUL', 'Kuala Lumpur'],
  ['MNL', 'Manila'], ['NRT', 'Tokyo Narita'], ['SGN', 'Ho Chi Minh City'], ['SIN', 'Singapore'], ['TPE', 'Taipei'],
  ['AKL', 'Auckland'], ['MEL', 'Melbourne'], ['SYD', 'Sydney'], ['CPT', 'Cape Town'], ['JNB', 'Johannesburg'],
]

const names = new Map(AIRPORTS)

export const airportName = (code: string): string | null => names.get(code) ?? null
