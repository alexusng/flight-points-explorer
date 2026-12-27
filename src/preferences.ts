import { z } from 'zod'
import { isIsoDate, todayLocal } from './domain/dates'

export const PREFS_KEY = 'points-explorer:prefs'
export const IMPORT_KEY = 'points-explorer:import'
export const DRAFT_KEY = 'points-explorer:draft'
export const LIBRARY_KEY = 'points-explorer:library'

const count = z.number().int().nonnegative().max(1_000_000_000)

const bonusSchema = z.object({
  bps: z.number().int().positive().max(20_000),
  expires: z.string().refine(isIsoDate).nullable(),
})

const prefsSchema = z.object({
  amexBalance: count.nullable(),
  programMiles: z.record(z.string(), count),
  bonuses: z.record(z.string(), bonusSchema),
  /** Lowest acceptable value of one Amex point, in US cents. */
  minCents: z.number().positive().max(10).default(1.5),
  theme: z.enum(['system', 'light', 'dark']),
})

export type Preferences = z.infer<typeof prefsSchema>
export type Bonus = z.infer<typeof bonusSchema>

export const DEFAULT_PREFS: Preferences = {
  amexBalance: null,
  programMiles: {},
  bonuses: {},
  minCents: 1.5,
  theme: 'system',
}

export function loadPrefs(storage: Pick<Storage, 'getItem'> = localStorage): Preferences {
  try {
    return prefsSchema.parse(JSON.parse(storage.getItem(PREFS_KEY) ?? ''))
  } catch {
    return DEFAULT_PREFS
  }
}

export function savePrefs(prefs: Preferences): void {
  try {
    localStorage.setItem(PREFS_KEY, JSON.stringify(prefs))
  } catch {
    // Storage can be blocked or full; the app still works for this visit.
  }
}

export function clearStoredData(): void {
  localStorage.removeItem(PREFS_KEY)
  localStorage.removeItem(IMPORT_KEY)
  localStorage.removeItem(DRAFT_KEY)
  localStorage.removeItem(LIBRARY_KEY)
}

export function activeBonusBps(bonus: Bonus | undefined, today = todayLocal()): number {
  if (!bonus || (bonus.expires !== null && bonus.expires < today)) return 0
  return bonus.bps
}
