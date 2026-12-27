import { describe, expect, it } from 'vitest'
import { amexNeeded, type TransferTerms } from '../src/points/convert'
import { findPartner, PARTNERS } from '../src/points/partners'
import { centsPerPoint } from '../src/points/value'

const terms = (amexUnits: number, partnerUnits: number, extra: Partial<TransferTerms> = {}): TransferTerms => ({
  amexUnits, partnerUnits, minTransfer: 1000, increment: 1000, maxTransfer: null, ...extra,
})

describe('amexNeeded', () => {
  it.each([
    ['1:1', 80_000, terms(1, 1), 0, 80_000],
    ['1:0.8', 80_000, terms(10, 8), 0, 100_000],
    ['1:1.6', 80_000, terms(10, 16), 0, 50_000],
    ['1:1 + 25%', 80_000, terms(1, 1), 2500, 64_000],
    ['rounds up to the increment', 80_001, terms(1, 1), 0, 81_000],
    ['deficit after 10,000 existing + 25%', 70_000, terms(1, 1), 2500, 56_000],
    ['250:200 with 250 increment', 201, terms(250, 200, { minTransfer: 250, increment: 250 }), 0, 500],
    ['minimum applies', 100, terms(1, 1, { minTransfer: 2000 }), 0, 2000],
    ['nothing needed ignores the minimum', 0, terms(1, 1, { minTransfer: 2000 }), 0, 0],
  ])('%s', (_name, miles, t, bonus, expected) => {
    expect(amexNeeded(miles, t, bonus).amexPoints).toBe(expected)
  })

  it('always delivers enough miles, with the least number of increments', () => {
    for (const p of PARTNERS) {
      for (const bonus of [0, 1500, 3000]) {
        for (let miles = 1; miles < 200_000; miles += 1777) {
          const { amexPoints } = amexNeeded(miles, p, bonus)
          const credited = (points: number) =>
            Number((BigInt(points) * BigInt(p.partnerUnits) * BigInt(10_000 + bonus)) / (BigInt(p.amexUnits) * 10_000n))
          expect(credited(amexPoints)).toBeGreaterThanOrEqual(miles)
          if (amexPoints > 1000) expect(credited(amexPoints - 1000)).toBeLessThan(miles)
        }
      }
    }
  })

  it('marks unknown transfer terms as estimated', () => {
    expect(amexNeeded(80_001, terms(1, 1, { increment: null }))).toMatchObject({ amexPoints: 80_001, estimated: true })
  })
  it('flags a known maximum', () => {
    expect(amexNeeded(5000, terms(1, 1, { maxTransfer: 4000 })).exceedsMax).toBe(true)
  })
  it.each([-1, 1.5, NaN, Infinity])('rejects %s miles', (miles) => {
    expect(() => amexNeeded(miles, terms(1, 1))).toThrow(RangeError)
  })
})

describe('partners', () => {
  it('has 16 programs whose aliases are unambiguous', () => {
    expect(PARTNERS).toHaveLength(16)
    for (const p of PARTNERS) for (const n of [p.name, p.id, ...p.aliases]) expect(findPartner(n)?.id).toBe(p.id)
  })
  it.each(['United MileagePlus', 'American AAdvantage', 'Alaska Atmos Rewards', 'Finnair Plus', 'Avios', 'Virgin Australia Velocity', ''])(
    'does not claim a transfer to %s', (name) => expect(findPartner(name)).toBeNull())
})

describe('centsPerPoint', () => {
  const base = {
    cashFareTotalMinor: 210_000, cashCurrency: 'USD', passengers: 2, grossAmexPoints: 100_000,
    taxes: { amountMinor: 5_000, currency: 'USD', scope: 'per_person' as const },
  }
  it('subtracts taxes for the whole party', () => expect(centsPerPoint(base)).toEqual({ cents: 2 }))
  it.each([
    ['null taxes', { taxes: null }],
    ['other currency', { taxes: { ...base.taxes, currency: 'CAD' } }],
    ['unknown scope for a party', { taxes: { ...base.taxes, scope: 'unknown' as const } }],
    ['unknown cost', { grossAmexPoints: null }],
    ['zero cost', { grossAmexPoints: 0 }],
  ])('is unavailable with %s', (_n, change) => expect(centsPerPoint({ ...base, ...change })).toHaveProperty('unavailable'))
})
