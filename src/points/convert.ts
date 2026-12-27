import type { Program } from './partners'

export type TransferTerms = Pick<Program, 'amexUnits' | 'partnerUnits' | 'minTransfer' | 'increment' | 'maxTransfer'>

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

/** Amex points to transfer so that at least `miles` partner miles arrive. */
export function amexNeeded(miles: number, terms: TransferTerms, bonusBps = 0): Transfer {
  const deficit = requireCount(miles, 'miles')
  const bonus = requireCount(bonusBps, 'bonusBps')
  const estimated = terms.minTransfer === null || terms.increment === null
  if (deficit === 0n) return { amexPoints: 0, estimated: false, exceedsMax: false }

  const raw = ceilDiv(deficit * BigInt(terms.amexUnits) * 10_000n, BigInt(terms.partnerUnits) * (10_000n + bonus))
  const floor = BigInt(terms.minTransfer ?? 0)
  const step = BigInt(terms.increment ?? 1)
  const points = Number(ceilDiv(raw > floor ? raw : floor, step) * step)
  return { amexPoints: points, estimated, exceedsMax: terms.maxTransfer !== null && points > terms.maxTransfer }
}

/** Partner miles that arrive for a transfer. Fractions are dropped. */
export function milesCredited(amexPoints: number, terms: TransferTerms, bonusBps = 0): number {
  const points = requireCount(amexPoints, 'amexPoints')
  const bonus = requireCount(bonusBps, 'bonusBps')
  return Number((points * BigInt(terms.partnerUnits) * (10_000n + bonus)) / (BigInt(terms.amexUnits) * 10_000n))
}
