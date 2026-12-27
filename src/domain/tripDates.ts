import { addDays, isIsoDate } from './dates'

/** End is empty for a one-way trip. */
export type TripDates = { start: string; end: string }

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec']
const MONTH = `(${MONTHS.join('|')})[a-z]*`
const YEAR = '(?: (\\d{4}))?(?!\\d)'
const DATE = new RegExp([
  '(\\d{4})-(\\d{1,2})-(\\d{1,2})(?!\\d)',
  '(\\d{1,2})/(\\d{1,2})(?:/(\\d{4}|\\d{2}))?(?!\\d)',
  `${MONTH} (\\d{1,2})(?!\\d)${YEAR}`,
  `(\\d{1,2}) ${MONTH}${YEAR}`,
  `(\\d{1,2})(?!\\d)${YEAR}`,
].join('|'), 'g')

type Part = { year: number | null; month: number | null; day: number }

const pad = (n: number, length = 2) => String(n).padStart(length, '0')
const iso = (year: number, month: number, day: number) => `${pad(year, 4)}-${pad(month)}-${pad(day)}`

function readPart(match: RegExpMatchArray): Part {
  const [, y1, m1, d1, m2, d2, y2, name3, d3, y3, d4, name4, y4, d5, y5] = match
  const year = y1 ?? y2 ?? y3 ?? y4 ?? y5
  const name = name3 ?? name4
  const month = m1 ?? m2 ?? (name && MONTHS.indexOf(name) + 1)
  return {
    year: year ? Number(year) + (year.length === 2 ? 2000 : 0) : null,
    month: month ? Number(month) : null,
    day: Number(d1 ?? d2 ?? d3 ?? d4 ?? d5),
  }
}

/** Reads "Jan 15 - Jan 20", "Jan 15-20", "1/15 to 1/20" and similar. One date alone is a one-way trip. */
export function parseTripDates(text: string, today: string): TripDates | null {
  const clean = text.toLowerCase()
    .replace(/\b(mon|tue|wed|thu|fri|sat|sun)[a-z]*\b/g, ' ')
    .replace(/(\d)(st|nd|rd|th)\b/g, '$1')
    .replace(/[,.]/g, ' ').replace(/\s+/g, ' ').trim()
  const parts = [...clean.matchAll(DATE)].map(readPart)
  const [first, second] = parts
  if (!first || parts.length > 2 || !/^(\s|[-–—]|to|through|until)*$/.test(clean.replace(DATE, ' '))) return null

  const month = first.month ?? second?.month
  if (!month) return null
  const thisYear = Number(today.slice(0, 4))
  const endMonth = second?.month ?? month
  let year = first.year
  if (year === null && second?.year) year = iso(second.year, month, first.day) > iso(second.year, endMonth, second.day) ? second.year - 1 : second.year
  // Without a year, it means the next time that date comes around.
  if (year === null) year = iso(thisYear, month, first.day) < today ? thisYear + 1 : thisYear
  const start = iso(year, month, first.day)
  if (!isIsoDate(start)) return null
  if (!second) return { start, end: '' }

  // "Dec 30 - Jan 5" crosses into the next year. "Jan 20 - 15" is a mistake, so it is left for the form to reject.
  const crosses = second.year === null && endMonth < month
  const end = iso(second.year ?? year + Number(crosses), endMonth, second.day)
  return isIsoDate(end) ? { start, end } : null
}

const short = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' })

/** Written so that parseTripDates reads it back the same. */
export function formatTripDates({ start, end }: TripDates): string {
  const show = (date: string) => short.format(new Date(`${date}T00:00:00Z`))
  if (!isIsoDate(start)) return ''
  if (!isIsoDate(end)) return `${show(start)}, ${start.slice(0, 4)}`
  const startYear = start.slice(0, 4) === end.slice(0, 4) ? '' : `, ${start.slice(0, 4)}`
  return `${show(start)}${startYear} - ${show(end)}, ${end.slice(0, 4)}`
}

export const nightsBetween = ({ start, end }: TripDates) => Math.round((Date.parse(end) - Date.parse(start)) / 86_400_000)

/** The days to search around one date, kept inside what can be searched. */
export function searchWindow(date: string, flexDays: number, first: string, last: string): [string, string] {
  const [from, to] = [addDays(date, -flexDays), addDays(date, flexDays)]
  return [from < first ? first : from, to > last ? last : to]
}
