import { toMajor } from '../domain/money'
import type { Taxes } from '../domain/types'

export type ValueResult = { cents: number } | { unavailable: string }

/** Cents of cash fare replaced per Amex point, net of the award's taxes and Amex's transfer fee (USD). */
export function centsPerPoint(input: {
  cashFareTotalMinor: number
  cashCurrency: string
  taxes: Taxes | null
  passengers: number
  grossAmexPoints: number
  transferFeeMinor: number
}): ValueResult {
  const { cashFareTotalMinor, cashCurrency, taxes, passengers, grossAmexPoints, transferFeeMinor } = input
  if (!grossAmexPoints) return { unavailable: 'no Amex points are needed' }
  const taxTotal = totalTaxesMinor(taxes, passengers)
  if (taxes === null || taxTotal === null) return { unavailable: 'award taxes and fees are unknown' }
  if (taxes.currency !== cashCurrency) return { unavailable: `award fees are in ${taxes.currency}, not ${cashCurrency}` }
  return { cents: (toMajor(cashFareTotalMinor - taxTotal - transferFeeMinor, cashCurrency) / grossAmexPoints) * 100 }
}

export function totalTaxesMinor(taxes: Taxes | null, passengers: number): number | null {
  if (!taxes) return null
  if (passengers === 1 || taxes.scope === 'total') return taxes.amountMinor
  return taxes.scope === 'per_person' ? taxes.amountMinor * passengers : null
}
