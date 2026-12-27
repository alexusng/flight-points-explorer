import data from './amex-us-partners.json'

/** A second transfer, from a hotel or airline program that Amex points reach 1:1, with bonus miles for each full block. */
export type Relay = { minPoints: number; blockPoints: number; blockBonus: number }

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
  /** Set when the second step has its own rate, which `amexUnits` and `partnerUnits` then describe. */
  relay?: Relay
  note: string | null
  aliases: string[]
}

const relayNote = (relay: Relay) =>
  `Two steps: Amex to Marriott Bonvoy at 1:1, then Marriott to the airline at 3:1${relay.blockBonus ? `, plus ${relay.blockBonus.toLocaleString('en-US')} miles for every ${relay.blockPoints.toLocaleString('en-US')} points` : ''}. ` +
  'The second step often takes 2 to 5 days and can take two weeks, so the seat may be gone. It also uses far more points than a direct partner.'

export const PARTNERS: readonly Program[] = data.programs.map((p: Program) => (p.relay && !p.note ? { ...p, note: relayNote(p.relay) } : p))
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

/** Programs with no route from Amex that Seats.aero sends as short codes. See https://developers.seats.aero/reference/concepts-copy */
const OTHER_NAMES = new Map([
  ['azul', 'Azul TudoAzul'], ['eurobonus', 'SAS EuroBonus'], ['lufthansa', 'Lufthansa Miles & More'], ['smiles', 'GOL Smiles'],
  ['spirit', 'Spirit Airlines'], ['eva', 'EVA Air Infinity MileageLands'], ['latam', 'LATAM Pass'], ['livelo', 'Livelo'], ['porter', 'Porter VIPorter'],
])

/** One readable name per program. Unknown programs are left as the source wrote them. */
export const programLabel = (name: string): string => findPartner(name)?.name ?? OTHER_NAMES.get(normalize(name)) ?? name
