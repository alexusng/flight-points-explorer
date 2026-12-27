import { z } from 'zod'
import { addDays, isIsoDate, todayLocal } from './dates'
import { CABINS, type SearchQuery } from './types'

z.config({ jitless: true }) // zod's JIT needs eval, which the page's CSP forbids

export const HORIZON_DAYS = 60
export const MAX_PASSENGERS = 9

const airport = z.string().trim().toUpperCase().regex(/^[A-Z]{3}$/, 'Enter a three-letter airport code')
const date = z.string().refine(isIsoDate, 'Enter a valid date')

export function searchSchema(today = todayLocal()) {
  const last = addDays(today, HORIZON_DAYS)
  return z
    .object({
      origin: airport,
      destination: airport,
      startDate: date,
      endDate: date,
      cabin: z.enum([...CABINS, 'any']),
      passengers: z
        .number({ error: 'Enter the number of travelers' })
        .int('Enter a whole number')
        .min(1, 'At least 1 traveler')
        .max(MAX_PASSENGERS, `At most ${MAX_PASSENGERS} travelers`),
      airlines: z.array(z.string()),
      programs: z.array(z.string()),
      amexOnly: z.boolean(),
      nonstop: z.boolean(),
    })
    .superRefine((query, ctx) => {
      const fail = (path: keyof SearchQuery, message: string) => ctx.addIssue({ code: 'custom', path: [path], message })
      if (query.origin === query.destination) fail('destination', 'Destination must differ from origin')
      if (query.startDate < today) fail('startDate', 'Date is in the past')
      if (query.endDate < query.startDate) fail('endDate', 'End date is before the start date')
      if (query.startDate > last) fail('startDate', `Must be within ${HORIZON_DAYS} days`)
      else if (query.endDate > last) fail('endDate', `Must be within ${HORIZON_DAYS} days`)
    })
}

export type FieldErrors = Partial<Record<keyof SearchQuery, string>>

export function validateSearch(
  input: unknown,
  today?: string,
): { ok: true; query: SearchQuery } | { ok: false; errors: FieldErrors } {
  const parsed = searchSchema(today).safeParse(input)
  if (parsed.success) return { ok: true, query: parsed.data }
  const errors: FieldErrors = {}
  for (const issue of parsed.error.issues) {
    const field = issue.path[0] as keyof SearchQuery
    errors[field] ??= issue.message
  }
  return { ok: false, errors }
}
