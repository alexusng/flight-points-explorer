import type { AwardOffer } from '../domain/types'
import type { Evaluated } from '../results'
import { toUsdMinor } from './usd'
import { centsPerPoint, totalTaxesMinor } from './value'

export type Verdict = { kind: 'good' | 'fair' | 'cash'; cents: number } | { kind: 'unknown'; reason: string }

export const VERDICT_LABELS = { good: 'Good deal', fair: 'Fair', cash: 'Pay cash' } as const

/** A deal is good when it beats the owner's minimum by this much. */
const GOOD_MARGIN = 1.3

export function judge(item: Evaluated, passengers: number, cashPerTravelerMinor: number, minCents: number): Verdict {
  if (!item.bookable) return { kind: 'unknown', reason: item.seatCheck === 'too_few' ? 'there are not enough seats' : 'this flight has left' }
  if (!item.cost) return { kind: 'unknown', reason: 'there is no Amex price' }
  const value = centsPerPoint({
    cashFareTotalMinor: cashPerTravelerMinor * passengers,
    cashCurrency: 'USD',
    taxes: item.offer.taxes,
    passengers,
    grossAmexPoints: item.cost.gross.amexPoints,
    transferFeeMinor: item.cost.exciseFeeMinor,
  })
  if ('unavailable' in value) return { kind: 'unknown', reason: value.unavailable }
  const { cents } = value
  // Rounded because 1.5 * 1.3 is slightly above 1.95 in floating point.
  const good = Number((minCents * GOOD_MARGIN).toFixed(6))
  return { kind: cents >= good ? 'good' : cents >= minCents ? 'fair' : 'cash', cents }
}

/** Points at the owner's minimum value, plus award taxes and Amex's fee. Approximate when the taxes are in another currency. */
export function overallCostMinor(
  offer: AwardOffer, passengers: number, amexPoints: number, transferFeeMinor: number, minCents: number,
): number | null {
  const taxes = totalTaxesMinor(offer.taxes, passengers)
  const usd = taxes === null || !offer.taxes ? null : toUsdMinor(taxes, offer.taxes.currency)
  return usd === null ? null : Math.round(amexPoints * minCents) + usd + transferFeeMinor
}
