import { z } from 'zod'
import { airlineNames } from '../domain/airlines'
import { isIsoDate, todayLocal } from '../domain/dates'
import { flightKey, offerIdentity } from '../domain/flight'
import { toMinor } from '../domain/money'
import { COLUMNS, FOLLOW_UP_OPENING, PROMPT_OPENING } from './prompt'
import { programLabel } from '../points/partners'
import { CABINS, type AwardOffer, type Cabin, type ImportResult } from '../domain/types'

export const MAX_IMPORT_CHARS = 1_000_000
export const MAX_OFFERS = 1000

const airport = z.string().trim().toUpperCase().regex(/^[A-Z]{3}$/, 'must be a three-letter airport code')
const text = z.string().trim().min(1).max(120)
/** Connecting trips have several of these, which assistants write as text or as a list. */
const textOrList = z.union([text, z.array(text).transform((items) => items.join(', ') || null)])
const localTime = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}[T ]([01]\d|2[0-3]):[0-5]\d(:[0-5]\d)?$/, 'must be local time as YYYY-MM-DDTHH:mm')
  .refine((v) => isIsoDate(v.slice(0, 10)), 'must be a real date')
  .transform((v) => v.slice(0, 16).replace(' ', 'T'))
const currency = z.string().toUpperCase().regex(/^[A-Z]{3}$/, 'must be a three-letter currency code')
const httpsUrl = z.url({ protocol: /^https$/, error: 'must be an https:// link' }).max(2000)

const CABIN_NAMES: Record<string, Cabin> = {
  y: 'economy', coach: 'economy', w: 'premium_economy', premium: 'premium_economy', premiumeconomy: 'premium_economy',
  j: 'business', c: 'business', f: 'first',
}
const cabin = z
  .string()
  .transform((v) => {
    const name = v.toLowerCase().replace(/[^a-z]/g, '').replace(/(class|cabin)$/, '')
    return CABIN_NAMES[name] ?? name
  })
  .pipe(z.enum(CABINS))

const offerSchema = z.object({
  programName: text,
  origin: airport,
  destination: airport,
  departureDate: z.string().refine(isIsoDate, 'must be a real date as YYYY-MM-DD'),
  cabin,
  milesPerPassenger: z.number().int().positive().max(10_000_000).nullable(),
  observedAt: z.iso.datetime({ offset: true, error: 'must be an ISO timestamp with a time zone' }).nullable(),
  seats: z.number().int().nonnegative().max(500).nullish(),
  operatingCarrier: textOrList.nullish(),
  flightNumber: textOrList.nullish(),
  departureAt: localTime.nullish(),
  arrivalAt: localTime.nullish(),
  durationMinutes: z.number().int().positive().max(10_000).nullish(),
  stops: z.number().int().nonnegative().max(10).nullish(),
  connections: textOrList.nullish(),
  aircraft: textOrList.nullish(),
  taxes: z
    .object({
      amount: z.number().nonnegative().max(1_000_000),
      currency,
      scope: z.enum(['per_person', 'total', 'unknown']),
    })
    .nullish(),
  bookingUrl: httpsUrl.nullish(),
})

type Offer = z.output<typeof offerSchema>
export type ImportFile = { version: 1; source: string; offers: z.input<typeof offerSchema>[] }

// Results are checked one at a time later, so a bad one does not cost the user the rest.
const items = z.array(z.unknown()).max(MAX_OFFERS, `at most ${MAX_OFFERS} offers per import`)
const status = z.string().nullish()
const namedSchema = z.object({ version: z.literal(1), status, source: text, offers: items })
const compactSchema = z.object({ version: z.literal(2), status, source: text, columns: z.array(z.enum([...COLUMNS, 'observedAt'])), rows: items })

function readNamed(value: unknown): Offer | string[] {
  const parsed = offerSchema.safeParse(value)
  return parsed.success ? parsed.data : parsed.error.issues.map((i) => `${i.path.join('.') || 'result'}: ${i.message}`)
}

const age = z.number().nonnegative().max(5_000_000).nullish().catch(null)

function readRow(row: unknown, columns: readonly string[], receivedAt: Date): Offer | string[] {
  if (typeof row !== 'object' || row === null) return ['is not a list of values']
  if (Array.isArray(row) && row.length !== columns.length) return [`has ${row.length} values, expected ${columns.length}`]
  // Assistants sometimes name every value instead of listing them in column order.
  const named = Array.isArray(row) ? Object.fromEntries(columns.map((name, i) => [name, row[i] as unknown])) : row as Record<string, unknown>
  const { taxAmount, taxCurrency, taxScope, minutesOld, observedAt = null, ...offer } = named
  const minutes = age.parse(minutesOld)
  const seenAt = minutes == null ? observedAt : new Date(receivedAt.getTime() - minutes * 60_000).toISOString()
  const taxes = taxAmount == null || taxCurrency == null
    ? null
    : { amount: taxAmount, currency: taxCurrency, scope: taxScope ?? 'unknown' }
  return readNamed({ ...offer, observedAt: seenAt, taxes })
}

function emptyReason(status: string | null | undefined): string {
  if (status === 'no_connector') return 'Your assistant could not use Seats.aero, so it did not search.'
  if (status === 'failed') return 'Seats.aero gave your assistant an error. Try again in a few minutes.'
  return 'The reply has no flights. Either there are none to find, or your assistant could not use Seats.aero.'
}

const summarize = (errors: string[]) =>
  errors.length > 5 ? [...errors.slice(0, 5), `…and ${errors.length - 5} more`] : errors

export type ImportOutcome = { ok: true; result: ImportResult } | { ok: false; errors: string[]; empty?: 'none' | 'not_searched' }

/** Chat assistants usually wrap JSON in prose or a code fence. */
function extractJson(input: string): string {
  const fenced = /```(?:json)?\s*([\s\S]*?)```/i.exec(input)?.[1]
  const body = fenced ?? input
  const start = body.indexOf('{')
  const end = body.lastIndexOf('}')
  return start < 0 ? '' : body.slice(start, end > start ? end + 1 : undefined)
}

/** Long replies can stop partway through a row. Everything before that row is still good. */
function parseJson(json: string): { value: unknown; cutOff: boolean } | null {
  try {
    return { value: JSON.parse(json), cutOff: false }
  } catch {
    const rows = json.indexOf('"rows"')
    if (rows < 0) return null
    // extractJson ends at the last brace, so the last complete named row has no comma after it.
    for (const lastRow of [json.lastIndexOf('],'), `${json},`.lastIndexOf('},')]) {
      if (lastRow < rows) continue
      try {
        return { value: JSON.parse(`${json.slice(0, lastRow + 1)}]}`), cutOff: true }
      } catch {
        // Not where a row ends in this reply.
      }
    }
    return null
  }
}

/** `receivedAt` is when the reply was first imported, so prices keep aging when it is read again later. */
export function parseImport(input: string, now = new Date(), receivedAt = now): ImportOutcome {
  if (input.length > MAX_IMPORT_CHARS) return { ok: false, errors: ['File is too large (limit 1 MB).'] }
  // The prompt contains a valid example, which must never be shown as a real flight.
  if (input.includes(PROMPT_OPENING) || input.includes(FOLLOW_UP_OPENING)) {
    return { ok: false, errors: ['That is the search prompt, not the reply. Send it to your assistant, then copy what it sends back.'] }
  }
  const raw = parseJson(extractJson(input))
  if (!raw) {
    return { ok: false, errors: ['No valid JSON found. Paste the whole reply, including the { } block.'] }
  }
  const compact = typeof raw.value === 'object' && raw.value !== null && 'rows' in raw.value
  const parsed = compact ? compactSchema.safeParse(raw.value) : namedSchema.safeParse(raw.value)
  if (!parsed.success) {
    return { ok: false, errors: summarize(parsed.error.issues.map((i) => `${i.path.join('.') || 'file'}: ${i.message}`)) }
  }

  const { data } = parsed
  const { source } = data
  const read = 'rows' in data ? data.rows.map((row) => readRow(row, data.columns, receivedAt)) : data.offers.map(readNamed)
  const offers = read.filter((r): r is Offer => !Array.isArray(r))
  const problems = read.flatMap((r, i) => (Array.isArray(r) ? r.map((message) => `Result ${i + 1}, ${message}`) : []))
  if (problems.length && !offers.length) return { ok: false, errors: summarize(problems) }
  if (!offers.length) return { ok: false, errors: [emptyReason(data.status)], empty: data.status === 'no_connector' || data.status === 'failed' ? 'not_searched' : 'none' }

  const unique = [...new Map(offers.map((offer) => [JSON.stringify(offer), offer])).values()]
  const today = todayLocal(now)
  const importedAt = now.toISOString()
  const warnings: string[] = []
  if (raw.cutOff) warnings.push(`The reply was cut off, so only its first ${offers.length} result(s) were read. Use Get more results for the rest.`)
  if (problems.length) {
    const skipped = read.length - offers.length
    warnings.push(`Skipped ${skipped} of ${read.length} results that could not be read. First problem: ${problems[0]}.`)
  }
  if (unique.length < offers.length) warnings.push(`Skipped ${offers.length - unique.length} duplicate result(s).`)
  const past = unique.filter((o) => o.departureDate < today).length
  if (past) warnings.push(`${past} result(s) depart in the past.`)

  return {
    ok: true,
    result: {
      importedAt,
      warnings,
      offers: unique.map((o, index): AwardOffer => ({
        id: `import-${index}`,
        sourceName: source,
        programName: programLabel(o.programName),
        origin: o.origin,
        destination: o.destination,
        departureDate: o.departureDate,
        operatingCarrier: (o.operatingCarrier && airlineNames(o.operatingCarrier).join(', ')) || null,
        flightNumber: o.flightNumber ?? null,
        departureAt: o.departureAt ?? null,
        arrivalAt: o.arrivalAt ?? null,
        durationMinutes: o.durationMinutes ?? null,
        stops: o.stops ?? o.connections?.match(/\b[A-Z]{3}\b/g)?.length ?? null,
        connections: o.connections ?? null,
        aircraft: o.aircraft ?? null,
        cabin: o.cabin,
        seats: o.seats ?? null,
        milesPerPassenger: o.milesPerPassenger,
        taxes: o.taxes
          ? { amountMinor: toMinor(o.taxes.amount, o.taxes.currency), currency: o.taxes.currency, scope: o.taxes.scope }
          : null,
        observedAt: o.observedAt,
        importedAt,
        bookingUrl: o.bookingUrl ?? null,
      })),
    },
  }
}

/** One flight, cabin and program. Null when the flight itself cannot be identified. */
function priceKey(offer: AwardOffer): string | null {
  const flight = flightKey(offer)
  return flight && `${flight}|${offer.programName.toLowerCase()}`
}

/**
 * Combines imports. A later import replaces earlier prices for the same flight and program,
 * unless both come from the same check, where two prices can both be real.
 */
export function mergeImports(results: ImportResult[]): ImportResult {
  let offers = new Map<string, AwardOffer>()
  results.forEach((result, batch) => {
    const incoming = new Map<string, (string | null)[]>()
    for (const offer of result.offers) {
      const key = priceKey(offer)
      if (key) incoming.set(key, [...(incoming.get(key) ?? []), offer.observedAt])
    }
    offers = new Map([...offers].filter(([, old]) => {
      const checks = incoming.get(priceKey(old) ?? '')
      return !checks || (old.observedAt !== null && checks.includes(old.observedAt))
    }))
    for (const offer of result.offers) {
      offers.set(offerIdentity(offer), { ...offer, id: `${batch}-${offer.id}` })
    }
  })
  return {
    offers: [...offers.values()],
    importedAt: results.at(-1)!.importedAt,
    warnings: [...new Set(results.flatMap((r) => r.warnings))],
  }
}
