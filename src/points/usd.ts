import { toMajor } from '../domain/money'
import data from './usd-rates.json'

/** When the exchange rates were copied. They only need to be close enough to rank trips. */
export const RATES_DATE = data.date

const perUsd = new Map(Object.entries({ USD: 1, ...data.perUsd }))

/** An amount in US cents. Exact for US dollars, approximate otherwise, and null for a currency without a rate. */
export function toUsdMinor(amountMinor: number, currency: string): number | null {
  const rate = perUsd.get(currency)
  if (!rate) return null
  return currency === 'USD' ? amountMinor : Math.round((toMajor(amountMinor, currency) / rate) * 100)
}
