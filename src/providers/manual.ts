import { z } from 'zod'
import { isIsoDate, todayLocal } from '../domain/dates'
import { toMinor } from '../domain/money'
import { CABINS, type AwardOffer, type SearchResult } from '../domain/types'

export const MAX_IMPORT_CHARS = 1_000_000
export const MAX_OFFERS = 500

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

export type ImportFile = z.input<typeof importSchema>
export type ImportOutcome = { ok: true; result: SearchResult } | { ok: false; errors: string[] }

/** Chat assistants usually wrap JSON in prose or a code fence. */
function extractJson(input: string): string {
  const fenced = /```(?:json)?\s*([\s\S]*?)```/i.exec(input)?.[1]
  const body = fenced ?? input
  return body.slice(body.indexOf('{'), body.lastIndexOf('}') + 1)
}

export function parseImport(input: string, now = new Date()): ImportOutcome {
  if (input.length > MAX_IMPORT_CHARS) return { ok: false, errors: ['File is too large (limit 1 MB).'] }
  let raw: unknown
  try {
    raw = JSON.parse(extractJson(input))
  } catch {
    return { ok: false, errors: ['No valid JSON found. Paste the whole reply, including the { } block.'] }
  }
  const parsed = importSchema.safeParse(raw)
  if (!parsed.success) {
    const issues = parsed.error.issues
    const errors = issues.slice(0, 5).map((i) => `${i.path.join('.') || 'file'}: ${i.message}`)
    if (issues.length > 5) errors.push(`…and ${issues.length - 5} more`)
    return { ok: false, errors }
  }

  const { source, offers } = parsed.data
  const unique = [...new Map(offers.map((offer) => [JSON.stringify(offer), offer])).values()]
  const today = todayLocal(now)
  const retrievedAt = now.toISOString()
  const warnings: string[] = []
  if (unique.length < offers.length) warnings.push(`Skipped ${offers.length - unique.length} duplicate result(s).`)
  const past = unique.filter((o) => o.departureDate < today).length
  if (past) warnings.push(`${past} result(s) depart in the past.`)

  return {
    ok: true,
    result: {
      retrievedAt,
      warnings,
      offers: unique.map((o, index): AwardOffer => ({
        id: `import-${index}`,
        provider: 'manual',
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
        cabin: o.cabin,
        seats: o.seats ?? null,
        milesPerPassenger: o.milesPerPassenger,
        taxes: o.taxes
          ? { amountMinor: toMinor(o.taxes.amount, o.taxes.currency), currency: o.taxes.currency, scope: o.taxes.scope }
          : null,
        observedAt: o.observedAt,
        retrievedAt,
        bookingUrl: o.bookingUrl ?? null,
      })),
    },
  }
}
