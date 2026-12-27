import { z } from 'zod'
import { isIsoDate, todayLocal } from '../domain/dates'
import { toMinor } from '../domain/money'
import { COLUMNS, FOLLOW_UP_OPENING, PROMPT_OPENING } from './prompt'
import { CABINS, type AwardOffer, type ImportResult } from '../domain/types'

export const MAX_IMPORT_CHARS = 1_000_000
export const MAX_OFFERS = 1000

const airport = z.string().trim().toUpperCase().regex(/^[A-Z]{3}$/, 'must be a three-letter airport code')
const text = z.string().trim().min(1).max(120)
const localTime = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}T([01]\d|2[0-3]):[0-5]\d$/, 'must be local time as YYYY-MM-DDTHH:mm')
  .refine((v) => isIsoDate(v.slice(0, 10)), 'must be a real date')
const currency = z.string().toUpperCase().regex(/^[A-Z]{3}$/, 'must be a three-letter currency code')
const httpsUrl = z.url({ protocol: /^https$/, error: 'must be an https:// link' }).max(2000)

const offerSchema = z.object({
  programName: text,
  origin: airport,
  destination: airport,
  departureDate: z.string().refine(isIsoDate, 'must be a real date as YYYY-MM-DD'),
  cabin: z.enum(CABINS),
  milesPerPassenger: z.number().int().positive().max(10_000_000).nullable(),
  observedAt: z.iso.datetime({ offset: true, error: 'must be an ISO timestamp with a time zone' }).nullable(),
  seats: z.number().int().nonnegative().max(500).nullish(),
  operatingCarrier: text.nullish(),
  flightNumber: text.nullish(),
  departureAt: localTime.nullish(),
  arrivalAt: localTime.nullish(),
  durationMinutes: z.number().int().positive().max(10_000).nullish(),
  stops: z.number().int().nonnegative().max(10).nullish(),
  connections: text.nullish(),
  aircraft: text.nullish(),
  taxes: z
    .object({
      amount: z.number().nonnegative().max(1_000_000),
      currency,
      scope: z.enum(['per_person', 'total', 'unknown']),
    })
    .nullish(),
  bookingUrl: httpsUrl.nullish(),
})

export const importSchema = z.object({
  version: z.literal(1),
  source: text,
  offers: z.array(offerSchema).max(MAX_OFFERS, `at most ${MAX_OFFERS} offers per import`),
})

const cell = z.union([z.string(), z.number(), z.null()])
const compactSchema = z
  .object({ version: z.literal(2), source: text, columns: z.array(z.enum(COLUMNS)), rows: z.array(z.array(cell)) })
  .superRefine(({ columns, rows }, ctx) => {
    rows.forEach((row, i) => {
      if (row.length !== columns.length) {
        ctx.addIssue({ code: 'custom', path: ['rows', i], message: `has ${row.length} values, expected ${columns.length}` })
      }
    })
  })
  .transform(({ source, columns, rows }): unknown => ({
    version: 1,
    source,
    offers: rows.map((row) => {
      const { taxAmount, taxCurrency, taxScope, ...offer } = Object.fromEntries(columns.map((name, i) => [name, row[i]]))
      const taxes = taxAmount == null || taxCurrency == null
        ? null
        : { amount: taxAmount, currency: taxCurrency, scope: taxScope ?? 'unknown' }
      return { ...offer, taxes }
    }),
  }))
  .pipe(importSchema)

export type ImportFile = z.input<typeof importSchema>
export type ImportOutcome = { ok: true; result: ImportResult } | { ok: false; errors: string[] }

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
    const lastRow = json.lastIndexOf('],')
    if (!json.includes('"rows"') || lastRow < json.indexOf('"rows"')) return null
    try {
      return { value: JSON.parse(`${json.slice(0, lastRow + 1)}]}`), cutOff: true }
    } catch {
      return null
    }
  }
}

export function parseImport(input: string, now = new Date()): ImportOutcome {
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
  const parsed = compact ? compactSchema.safeParse(raw.value) : importSchema.safeParse(raw.value)
  if (!parsed.success) {
    const issues = parsed.error.issues
    const errors = issues.slice(0, 5).map((i) => `${i.path.join('.') || 'file'}: ${i.message}`)
    if (issues.length > 5) errors.push(`…and ${issues.length - 5} more`)
    return { ok: false, errors }
  }

  const { source, offers } = parsed.data
  const unique = [...new Map(offers.map((offer) => [JSON.stringify(offer), offer])).values()]
  const today = todayLocal(now)
  const importedAt = now.toISOString()
  const warnings: string[] = []
  if (raw.cutOff) warnings.push(`The reply was cut off, so only its first ${offers.length} result(s) were read. Use Get more results for the rest.`)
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
        programName: o.programName,
        origin: o.origin,
        destination: o.destination,
        departureDate: o.departureDate,
        operatingCarrier: o.operatingCarrier ?? null,
        flightNumber: o.flightNumber ?? null,
        departureAt: o.departureAt ?? null,
        arrivalAt: o.arrivalAt ?? null,
        durationMinutes: o.durationMinutes ?? null,
        stops: o.stops ?? null,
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

/** Combines imports. When two hold the same result, the later one wins. */
export function mergeImports(results: ImportResult[]): ImportResult {
  const offers = new Map<string, AwardOffer>()
  results.forEach((result, batch) => {
    for (const offer of result.offers) {
      const identity = JSON.stringify({ ...offer, id: null, importedAt: null, observedAt: null, bookingUrl: null })
      offers.set(identity, { ...offer, id: `${batch}-${offer.id}` })
    }
  })
  return {
    offers: [...offers.values()],
    importedAt: results.at(-1)!.importedAt,
    warnings: [...new Set(results.flatMap((r) => r.warnings))],
  }
}
