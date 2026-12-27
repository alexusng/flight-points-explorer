import { z } from 'zod'
import { addDays, isIsoDate, todayLocal } from './domain/dates'
import { MAX_FLEX_DAYS, MAX_PASSENGERS } from './domain/search'
import { CABINS, type SearchQuery } from './domain/types'
import type { HubSearch } from './hubTrips'
import { DRAFT_KEY } from './preferences'

/** What the user was doing, so leaving for the assistant app and coming back loses nothing. */
export type Draft = {
  query: SearchQuery
  searching: boolean
  adding: boolean
  /** The last hub search that was copied, so its reply can be recognized. */
  hubSearch: HubSearch | null
}

// Looser than searchSchema, because a half-filled form is worth keeping.
const draftSchema = z.object({
  query: z.object({
    origin: z.string().max(3),
    destination: z.string().max(3),
    startDate: z.string().refine((v) => v === '' || isIsoDate(v)),
    endDate: z.string().refine((v) => v === '' || isIsoDate(v)),
    flexDays: z.number().int().min(0).max(MAX_FLEX_DAYS).default(0),
    cabin: z.enum([...CABINS, 'any']),
    passengers: z.number().int().min(1).max(MAX_PASSENGERS),
    airlines: z.array(z.string()),
    programs: z.array(z.string()),
    amexOnly: z.boolean(),
    nonstop: z.boolean(),
  }),
  searching: z.boolean(),
  adding: z.boolean(),
  hubSearch: z.object({ origin: z.string(), destination: z.string(), hubs: z.array(z.string()), returning: z.boolean() }).nullable().default(null),
})

export function newDraft(today = todayLocal()): Draft {
  return {
    query: {
      origin: 'ORD', destination: '', startDate: addDays(today, 14), endDate: addDays(today, 21), flexDays: 0, cabin: 'any', passengers: 1,
      airlines: [], programs: [], amexOnly: false, nonstop: false,
    },
    searching: true,
    adding: false,
    hubSearch: null,
  }
}

export function loadDraft(storage: Pick<Storage, 'getItem'> = localStorage, today = todayLocal()): Draft {
  const fresh = newDraft(today)
  try {
    const draft = draftSchema.parse(JSON.parse(storage.getItem(DRAFT_KEY) ?? ''))
    if (draft.query.startDate >= today) return draft
    const { startDate, endDate } = fresh.query
    return { ...draft, query: { ...draft.query, startDate, endDate } }
  } catch {
    return fresh
  }
}

export function saveDraft(draft: Draft): void {
  try {
    localStorage.setItem(DRAFT_KEY, JSON.stringify(draft))
  } catch {
    // Storage can be blocked or full; the app still works for this visit.
  }
}
