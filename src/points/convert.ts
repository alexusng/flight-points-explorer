import type { Program, Relay } from './partners'

export type TransferTerms = Pick<Program, 'amexUnits' | 'partnerUnits' | 'minTransfer' | 'increment' | 'maxTransfer' | 'relay'>

export type Transfer = {
  amexPoints: number
  /** True when the minimum or increment is unknown, so the figure is a lower bound. */
  estimated: boolean
  exceedsMax: boolean
}

function requireCount(value: number, name: string): bigint {
  if (!Number.isSafeInteger(value) || value < 0) throw new RangeError(`${name} must be a non-negative integer`)
  return BigInt(value)
}

const ceilDiv = (a: bigint, b: bigint) => (a + b - 1n) / b

/** Hotel points to move so that at least `miles` airline miles arrive. */
export function relayPointsNeeded(miles: number, terms: TransferTerms & { relay: Relay }): number {
  const { minPoints, blockPoints, blockBonus } = terms.relay
  const blockMiles = (blockPoints * terms.partnerUnits) / terms.amexUnits + blockBonus
  const blocks = Math.floor(miles / blockMiles)
  // Near the end of a block, filling it for the bonus takes fewer points than converting the rest one by one.
  const rest = Math.min(Math.ceil(((miles - blocks * blockMiles) * terms.amexUnits) / terms.partnerUnits), blockPoints)
  return Math.max(minPoints, blocks * blockPoints + rest)
}

/** Airline miles that arrive from hotel points. */
export function relayMiles(points: number, terms: TransferTerms & { relay: Relay }): number {
  const { minPoints, blockPoints, blockBonus } = terms.relay
  if (points < minPoints) return 0
  return Math.floor((points * terms.partnerUnits) / terms.amexUnits) + Math.floor(points / blockPoints) * blockBonus
}

export const hasRelay = <T extends TransferTerms>(terms: T): terms is T & { relay: Relay } => terms.relay !== undefined

/** Amex points to transfer so that at least `miles` partner miles arrive. */
export function amexNeeded(miles: number, terms: TransferTerms, bonusBps = 0): Transfer {
  const deficit = requireCount(miles, 'miles')
  const bonus = requireCount(bonusBps, 'bonusBps')
  const estimated = terms.minTransfer === null || terms.increment === null
  if (deficit === 0n) return { amexPoints: 0, estimated: false, exceedsMax: false }

  // An Amex bonus applies to the points Amex sends, so with a hotel in between it never reaches the airline rate.
  const raw = hasRelay(terms)
    ? ceilDiv(BigInt(relayPointsNeeded(miles, terms)) * 10_000n, 10_000n + bonus)
    : ceilDiv(deficit * BigInt(terms.amexUnits) * 10_000n, BigInt(terms.partnerUnits) * (10_000n + bonus))
  const floor = BigInt(terms.minTransfer ?? 0)
  const step = BigInt(terms.increment ?? 1)
  const points = Number(ceilDiv(raw > floor ? raw : floor, step) * step)
  return { amexPoints: points, estimated, exceedsMax: terms.maxTransfer !== null && points > terms.maxTransfer }
}

/** Hotel points that arrive from Amex at 1:1. */
export const hotelPoints = (amexPoints: number, bonusBps = 0) => Math.floor((amexPoints * (10_000 + bonusBps)) / 10_000)

/** Partner miles that arrive for a transfer. Fractions are dropped. */
export function milesCredited(amexPoints: number, terms: TransferTerms, bonusBps = 0): number {
  const points = requireCount(amexPoints, 'amexPoints')
  const bonus = requireCount(bonusBps, 'bonusBps')
  if (hasRelay(terms)) return relayMiles(hotelPoints(amexPoints, bonusBps), terms)
  return Number((points * BigInt(terms.partnerUnits) * (10_000n + bonus)) / (BigInt(terms.amexUnits) * 10_000n))
}
