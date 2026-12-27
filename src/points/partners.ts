import data from './amex-us-partners.json'

export type Program = {
  id: string
  name: string
  amexUnits: number
  partnerUnits: number
  minTransfer: number | null
  increment: number | null
  maxTransfer: number | null
  /** Amex passes on US excise tax for transfers to US airlines. */
  exciseFee: boolean
  /** Set when Amex has no direct transfer and points must pass through another program. */
  via: string | null
  note: string | null
  aliases: string[]
}

export const PARTNERS: readonly Program[] = data.programs
export const PARTNER_DATA = {
  verifiedDate: data.verifiedDate,
  sources: data.sources,
}

/** US cents Amex charges for one transfer to a US airline. */
export function exciseFeeMinor(program: Program, amexPoints: number): number {
  if (!program.exciseFee) return 0
  return Math.min(Math.ceil((amexPoints * data.exciseFee.centsPer100Points) / 100), data.exciseFee.maxCents)
}

const normalize = (name: string) => name.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()

const byName = new Map(PARTNERS.flatMap((p) => [p.id, p.name, ...p.aliases].map((n) => [normalize(n), p] as const)))

/** Exact match on a known name or alias. Never guesses from alliances or shared currencies. */
export function findPartner(programName: string): Program | null {
  return byName.get(normalize(programName)) ?? null
}
