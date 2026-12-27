/**
 * Suggestions for the search boxes. Any three-letter code can be typed. The last part holds other names people search for.
 * A city's main airport goes before its others, because equal matches keep this order.
 */
const LIST: readonly (readonly [code: string, name: string, also?: string])[] = [
  ['ORD', 'Chicago O’Hare'], ['MDW', 'Chicago Midway'], ['ABQ', 'Albuquerque'], ['ALB', 'Albany'], ['ANC', 'Anchorage', 'Alaska'],
  ['ATL', 'Atlanta'], ['AUS', 'Austin'], ['AVL', 'Asheville'], ['BDL', 'Hartford'], ['BHM', 'Birmingham Alabama'], ['BNA', 'Nashville'],
  ['BOI', 'Boise'], ['BOS', 'Boston'], ['BUF', 'Buffalo'], ['BUR', 'Burbank', 'Los Angeles'], ['BWI', 'Baltimore', 'Washington'],
  ['BZN', 'Bozeman'], ['CHS', 'Charleston'], ['CLE', 'Cleveland'], ['CLT', 'Charlotte'], ['CMH', 'Columbus'], ['CVG', 'Cincinnati'],
  ['DCA', 'Washington Reagan'], ['DEN', 'Denver'], ['DFW', 'Dallas/Fort Worth'], ['DAL', 'Dallas Love Field'], ['DSM', 'Des Moines'],
  ['DTW', 'Detroit'], ['EGE', 'Vail'], ['ELP', 'El Paso'], ['EWR', 'Newark', 'New York'], ['FAI', 'Fairbanks', 'Alaska'],
  ['FLL', 'Fort Lauderdale', 'Miami'], ['GEG', 'Spokane'], ['GRR', 'Grand Rapids'], ['HNL', 'Honolulu', 'Oahu Hawaii'],
  ['IAD', 'Washington Dulles'], ['IAH', 'Houston', 'Intercontinental Bush'], ['HOU', 'Houston Hobby'], ['IND', 'Indianapolis'], ['JAC', 'Jackson Hole'],
  ['JAX', 'Jacksonville'], ['JFK', 'New York JFK'], ['KOA', 'Kona', 'Hawaii Big Island'], ['LAS', 'Las Vegas'], ['LAX', 'Los Angeles'],
  ['LGA', 'New York LaGuardia'], ['LGB', 'Long Beach', 'Los Angeles'], ['LIH', 'Kauai', 'Lihue Hawaii'], ['MCI', 'Kansas City'],
  ['MCO', 'Orlando'], ['MEM', 'Memphis'], ['MIA', 'Miami'], ['MKE', 'Milwaukee'], ['MSN', 'Madison'], ['MSP', 'Minneapolis', 'Saint St Paul'],
  ['MSY', 'New Orleans'], ['OAK', 'Oakland', 'San Francisco'], ['OGG', 'Maui', 'Kahului Hawaii'], ['OKC', 'Oklahoma City'], ['OMA', 'Omaha'],
  ['ONT', 'Ontario California', 'Los Angeles'], ['ORF', 'Norfolk'], ['PBI', 'West Palm Beach'], ['PDX', 'Portland'], ['PHL', 'Philadelphia'],
  ['PHX', 'Phoenix'], ['PIT', 'Pittsburgh'], ['PSP', 'Palm Springs'], ['PVD', 'Providence'], ['PWM', 'Portland Maine'], ['RDU', 'Raleigh-Durham'],
  ['RIC', 'Richmond'], ['RNO', 'Reno', 'Lake Tahoe'], ['ROC', 'Rochester'], ['RSW', 'Fort Myers'], ['SAN', 'San Diego'], ['SAT', 'San Antonio'],
  ['SAV', 'Savannah'], ['SDF', 'Louisville'], ['SEA', 'Seattle'], ['SFO', 'San Francisco'], ['SJC', 'San Jose', 'San Francisco'],
  ['SJU', 'San Juan', 'Puerto Rico'], ['SLC', 'Salt Lake City'], ['SMF', 'Sacramento'], ['SNA', 'Orange County', 'Santa Ana Los Angeles'],
  ['SRQ', 'Sarasota'], ['STL', 'St. Louis', 'Saint Louis'], ['STT', 'St. Thomas', 'Saint Thomas Virgin Islands'], ['SYR', 'Syracuse'], ['TPA', 'Tampa'],
  ['TUL', 'Tulsa'], ['TUS', 'Tucson'],
  ['YEG', 'Edmonton'], ['YHZ', 'Halifax'], ['YOW', 'Ottawa'], ['YUL', 'Montréal'], ['YVR', 'Vancouver'], ['YYC', 'Calgary'], ['YYZ', 'Toronto'],
  ['AUA', 'Aruba'], ['BGI', 'Barbados'], ['CUN', 'Cancún', 'Tulum Playa del Carmen'], ['GDL', 'Guadalajara'], ['HAV', 'Havana'],
  ['LIR', 'Liberia', 'Costa Rica'], ['MBJ', 'Montego Bay', 'Jamaica'], ['MEX', 'Mexico City'], ['NAS', 'Nassau', 'Bahamas'], ['PLS', 'Turks and Caicos'],
  ['PTY', 'Panama City'], ['PUJ', 'Punta Cana'], ['PVR', 'Puerto Vallarta'], ['SJD', 'Los Cabos', 'Cabo San Lucas'], ['SJO', 'San José Costa Rica'],
  ['SXM', 'St. Maarten', 'Saint Martin'], ['BOG', 'Bogotá'], ['CTG', 'Cartagena'], ['EZE', 'Buenos Aires'], ['GIG', 'Rio de Janeiro'],
  ['GRU', 'São Paulo'], ['LIM', 'Lima'], ['MDE', 'Medellín'], ['SCL', 'Santiago'], ['UIO', 'Quito'],
  ['AMS', 'Amsterdam'], ['ARN', 'Stockholm'], ['ATH', 'Athens'], ['BCN', 'Barcelona'], ['BER', 'Berlin'], ['BRU', 'Brussels'], ['BUD', 'Budapest'],
  ['CDG', 'Paris', 'Charles de Gaulle'], ['CPH', 'Copenhagen'], ['DUB', 'Dublin'], ['DUS', 'Düsseldorf'], ['EDI', 'Edinburgh'], ['FCO', 'Rome'],
  ['FRA', 'Frankfurt'], ['GVA', 'Geneva'], ['HEL', 'Helsinki'], ['IST', 'Istanbul'], ['JTR', 'Santorini'], ['KEF', 'Reykjavík', 'Iceland Keflavik'],
  ['LHR', 'London Heathrow'], ['LGW', 'London Gatwick'], ['LIS', 'Lisbon'], ['MAD', 'Madrid'], ['MAN', 'Manchester'], ['MUC', 'Munich'],
  ['MXP', 'Milan'], ['NAP', 'Naples'], ['NCE', 'Nice'], ['OPO', 'Porto'], ['ORY', 'Paris Orly'], ['OSL', 'Oslo'], ['PRG', 'Prague'],
  ['VCE', 'Venice'], ['VIE', 'Vienna'], ['WAW', 'Warsaw'], ['ZRH', 'Zürich'],
  ['AMM', 'Amman'], ['AUH', 'Abu Dhabi'], ['CAI', 'Cairo'], ['CMN', 'Casablanca'], ['CPT', 'Cape Town'], ['DOH', 'Doha'], ['DXB', 'Dubai'],
  ['JNB', 'Johannesburg'], ['NBO', 'Nairobi'], ['RAK', 'Marrakesh', 'Marrakech'], ['RUH', 'Riyadh'], ['TLV', 'Tel Aviv'],
  ['BKK', 'Bangkok'], ['BLR', 'Bengaluru', 'Bangalore'], ['BOM', 'Mumbai'], ['CEB', 'Cebu'], ['CNX', 'Chiang Mai'], ['CTS', 'Sapporo'],
  ['DAD', 'Da Nang', 'Danang'], ['DEL', 'Delhi', 'New Delhi'], ['DPS', 'Bali', 'Denpasar'], ['FUK', 'Fukuoka'], ['HAN', 'Hanoi'], ['HKG', 'Hong Kong'],
  ['HKT', 'Phuket'], ['HND', 'Tokyo Haneda'], ['ICN', 'Seoul Incheon'], ['KIX', 'Osaka', 'Kyoto Kansai'], ['KUL', 'Kuala Lumpur'],
  ['MLE', 'Maldives', 'Male'], ['MNL', 'Manila'], ['NRT', 'Tokyo Narita'], ['OKA', 'Okinawa'], ['PEK', 'Beijing'], ['PNH', 'Phnom Penh'],
  ['PQC', 'Phu Quoc'], ['PVG', 'Shanghai'], ['SGN', 'Ho Chi Minh City', 'Saigon'], ['SIN', 'Singapore'], ['TPE', 'Taipei'],
  ['AKL', 'Auckland'], ['BNE', 'Brisbane'], ['CHC', 'Christchurch'], ['MEL', 'Melbourne'], ['NAN', 'Fiji', 'Nadi'], ['PER', 'Perth'],
  ['PPT', 'Tahiti', 'Papeete Bora Bora'], ['SYD', 'Sydney'],
]

const names = new Map(LIST.map(([code, name]) => [code, name]))

export const airportName = (code: string): string | null => names.get(code) ?? null

export type Airport = { code: string; name: string }

/** Lets "sao paulo" find "São Paulo". */
const plain = (text: string) => text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()

const SEARCHABLE = LIST.map(([code, name, also = '']) => ({ code, name, id: code.toLowerCase(), main: plain(name), rest: ` ${plain(name)} ${plain(also)}` }))

/** Best matches first: the code itself, then names that start with the text, then any word that does. */
export function findAirports(text: string, max = 6): Airport[] {
  const wanted = plain(text)
  if (!wanted) return []
  const rank = (a: (typeof SEARCHABLE)[number]) =>
    a.id === wanted ? 0 : a.main === wanted ? 1 : a.main.startsWith(wanted) ? 2 : a.rest.includes(` ${wanted}`) ? 3 : null
  return SEARCHABLE.flatMap((a) => { const score = rank(a); return score === null ? [] : [{ a, score }] })
    .sort((x, y) => x.score - y.score)
    .slice(0, max)
    .map(({ a: { code, name } }) => ({ code, name }))
}
