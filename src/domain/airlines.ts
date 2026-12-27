/** Common airlines, with their codes and other names sources use for them. */
const DATA: readonly (readonly [name: string, code: string, ...aliases: string[]])[] = [
  ['Aer Lingus', 'EI'], ['Aeromexico', 'AM'], ['Air Canada', 'AC'], ['Air France', 'AF'], ['Air India', 'AI'],
  ['Air New Zealand', 'NZ'], ['Alaska Airlines', 'AS'], ['ANA', 'NH', 'All Nippon Airways'], ['American Airlines', 'AA'],
  ['Asiana Airlines', 'OZ'], ['Austrian Airlines', 'OS'], ['Avianca', 'AV'], ['British Airways', 'BA'],
  ['Brussels Airlines', 'SN'], ['Cathay Pacific', 'CX'], ['China Airlines', 'CI'], ['Copa Airlines', 'CM'],
  ['Delta Air Lines', 'DL'], ['Emirates', 'EK'], ['Ethiopian Airlines', 'ET'], ['Etihad Airways', 'EY'],
  ['EVA Air', 'BR', 'EVA'], ['Finnair', 'AY'], ['Hawaiian Airlines', 'HA'], ['Iberia', 'IB'], ['Japan Airlines', 'JL', 'JAL'],
  ['JetBlue', 'B6'], ['KLM', 'KL', 'KLM Royal Dutch Airlines'], ['Korean Air', 'KE'], ['LATAM', 'LA'],
  ['LOT Polish Airlines', 'LO', 'LOT'], ['Lufthansa', 'LH'], ['Qantas', 'QF'], ['Qatar Airways', 'QR'],
  ['Royal Air Maroc', 'AT'], ['SAS', 'SK', 'Scandinavian Airlines'], ['Saudia', 'SV'], ['Singapore Airlines', 'SQ'],
  ['South African Airways', 'SA'], ['STARLUX', 'JX'], ['SWISS', 'LX', 'Swiss International Air Lines'],
  ['TAP Air Portugal', 'TP', 'TAP Portugal', 'TAP'], ['Thai Airways', 'TG', 'Thai Airways International'],
  ['Turkish Airlines', 'TK'], ['United Airlines', 'UA'], ['Vietnam Airlines', 'VN'], ['Virgin Atlantic', 'VS'],
  ['Virgin Australia', 'VA'],
]

export const AIRLINES: readonly string[] = DATA.map(([name]) => name)

/** "United", "United Airlines" and "United Air Lines Inc." all become "united". */
const normalize = (name: string) =>
  name.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim().replace(/ (inc|ltd)$/, '').replace(/ (airlines?|airways|air lines)$/, '')

const byName = new Map(DATA.flatMap(([name, ...others]) => [name, ...others].map((n) => [normalize(n), name] as const)))

/** Also reads names with a note after them, such as "ANA (All Nippon Airways)". */
const airlineName = (text: string) => byName.get(normalize(text)) ?? byName.get(normalize(text.replace(/\(.*?\)/g, ''))) ?? text

/** One name per airline, so filters match however the source wrote it. Unknown airlines are left as they are. */
export function airlineNames(text: string): string[] {
  return [...new Set(text.split(/[,;/]/).map((part) => part.trim()).filter(Boolean).map(airlineName))]
}
