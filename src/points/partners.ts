import data from './amex-us-partners.json'

export type Program = {
  id: string
  name: string
  amexUnits: number
  partnerUnits: number
  minTransfer: number | null
  increment: number | null
  maxTransfer: number | null
  exciseFeeMayApply: boolean
  aliases: string[]
}

export const PARTNERS: readonly Program[] = data.programs
export const PARTNER_DATA = {
  verifiedDate: data.verifiedDate,
  sourceUrl: data.sourceUrl,
  note: data.transferTermsNote,
}

const normalize = (name: string) => name.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()

const byName = new Map(PARTNERS.flatMap((p) => [p.id, p.name, ...p.aliases].map((n) => [normalize(n), p] as const)))

/** Exact match on a known name or alias. Never guesses from alliances or shared currencies. */
export function findPartner(programName: string): Program | null {
  return byName.get(normalize(programName)) ?? null
}
