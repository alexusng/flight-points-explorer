import { describe, expect, it } from 'vitest'
import { amexNeeded, milesCredited, relayPointsNeeded, hasRelay, type TransferTerms } from '../src/points/convert'
import { exciseFeeMinor, findPartner, PARTNERS, programLabel } from '../src/points/partners'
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
          const credited = (points: number) => milesCredited(points, p, bonus)
          expect(credited(amexPoints)).toBeGreaterThanOrEqual(miles)
          if (amexPoints > p.minTransfer!) expect(credited(amexPoints - p.increment!)).toBeLessThan(miles)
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
  it('has 30 programs whose aliases are unambiguous', () => {
    expect(PARTNERS).toHaveLength(30)
    for (const p of PARTNERS) for (const n of [p.name, p.id, ...p.aliases]) expect(findPartner(n)?.id).toBe(p.id)
  })
  it.each(['Korean Air SKYPASS', 'Avios', 'smiles', ''])(
    'does not claim a transfer to %s', (name) => expect(findPartner(name)).toBeNull())
})

// Every code and name in Seats.aero's own list.
describe('Seats.aero program names', () => {
  it.each([
    ['eurobonus', 'SAS EuroBonus', false], ['virginatlantic', 'Virgin Atlantic Flying Club', true], ['aeromexico', 'Aeromexico Club Premier', true],
    ['american', 'American Airlines', true], ['delta', 'Delta SkyMiles', true], ['etihad', 'Etihad Guest', true], ['united', 'United MileagePlus', true],
    ['emirates', 'Emirates Skywards', true], ['aeroplan', 'Air Canada Aeroplan', true], ['alaska', 'Alaska Mileage Plan', true],
    ['velocity', 'Virgin Australia Velocity', true], ['qantas', 'Qantas Frequent Flyer', true], ['connectmiles', 'Copa ConnectMiles', true],
    ['azul', 'Azul TudoAzul', false], ['smiles', 'GOL Smiles', false], ['flyingblue', 'Air France/KLM Flying Blue', true], ['jetblue', 'JetBlue TrueBlue', true],
    ['qatar', 'Qatar Privilege Club', true], ['turkish', 'Turkish Miles & Smiles', true], ['singapore', 'Singapore KrisFlyer', true],
    ['ethiopian', 'Ethiopian ShebaMiles', true], ['saudia', 'Saudi AlFursan', true], ['finnair', 'Finnair Plus', true],
    ['lufthansa', 'Lufthansa Miles & More', false], ['frontier', 'Frontier Airlines', true], ['spirit', 'Spirit Airlines', false],
    // The connector's own codes, which differ from the API's.
    ['asiamiles', 'Cathay Pacific Asia Miles', true], ['british', 'British Airways Club', true], ['iberia', 'Iberia Club', true], ['jal', 'JAL Mileage Bank', true],
    ['lifemiles', 'Avianca LifeMiles', true], ['copa', 'Copa ConnectMiles', true], ['eva', 'EVA Air Infinity MileageLands', false],
    ['latam', 'LATAM Pass', false], ['livelo', 'Livelo', false], ['porter', 'Porter VIPorter', false],
  ])('reads %s and "%s" as the same program', (code, name, reachable) => {
    expect(programLabel(code)).toBe(programLabel(name))
    expect(programLabel(code)).not.toBe(code)
    expect(findPartner(code) !== null).toBe(reachable)
  })
})

describe('researched transfer terms', () => {
  const need = (name: string, miles: number) => amexNeeded(miles, findPartner(name)!).amexPoints
  it.each([
    ['Iberia Avios', 34_000, 34_000], ['JetBlue TrueBlue', 10_100, 12_750], ['Finnair Plus', 62_500, 63_000],
    ['Emirates Skywards', 72_500, 91_000], ['Cathay Pacific Asia Miles', 89_000, 112_000], ['Aeromexico Rewards', 30_000, 19_000],
  ])('%s: %i miles', (name, miles, want) => expect(need(name, miles)).toBe(want))
  it.each([
    ['Alaska Atmos Rewards', 7_500, 23_000], ['Alaska Atmos Rewards', 25_000, 60_000], ['Alaska Atmos Rewards', 21_000, 60_000],
    ['Alaska Atmos Rewards', 32_500, 83_000], ['Alaska Atmos Rewards', 50_000, 120_000], ['Alaska Atmos Rewards', 100, 3_000],
    ['United MileagePlus', 30_000, 60_000], ['American AAdvantage', 25_000, 75_000],
  ])('through Marriott, %s: %i miles', (name, miles, want) => expect(need(name, miles)).toBe(want))
  it.each([[12_500, 20_000], [100_000, 155_000], [1_000, 5_000]])('through KrisFlyer, Velocity: %i miles', (miles, want) =>
    expect(need('Virgin Australia Velocity', miles)).toBe(want))
  it('applies an Amex bonus to the Marriott points, not to the airline miles', () => {
    const alaska = findPartner('Alaska')!
    expect(amexNeeded(25_000, alaska, 2500).amexPoints).toBe(48_000)
    expect(milesCredited(48_000, alaska, 2500)).toBe(25_000)
  })
  it('moves the fewest Marriott points that are enough', () => {
    for (const p of PARTNERS.filter(hasRelay)) for (let miles = 1001; miles < 90_000; miles += 997) {
      const points = relayPointsNeeded(miles, p)
      expect(milesCredited(points, p)).toBeGreaterThanOrEqual(miles)
      expect(milesCredited(points - 1, p)).toBeLessThan(miles)
    }
  })
  it('charges the excise fee only on US airlines, up to $99', () => {
    const fee = (name: string, points: number) => exciseFeeMinor(findPartner(name)!, points)
    expect([fee('Delta SkyMiles', 50_000), fee('JetBlue TrueBlue', 250), fee('Delta SkyMiles', 165_000), fee('Delta SkyMiles', 400_000), fee('ANA Mileage Club', 50_000)])
      .toEqual([3000, 15, 9900, 9900, 0])
  })
})

describe('centsPerPoint', () => {
  const base = {
    cashFareTotalMinor: 210_000, cashCurrency: 'USD', passengers: 2, grossAmexPoints: 100_000, transferFeeMinor: 0,
    taxes: { amountMinor: 5_000, currency: 'USD', scope: 'per_person' as const },
  }
  it('subtracts taxes for the whole party', () => expect(centsPerPoint(base)).toEqual({ cents: 2 }))
  it('also subtracts the Amex transfer fee', () => expect(centsPerPoint({ ...base, transferFeeMinor: 6000 })).toEqual({ cents: 1.94 }))
  it.each([
    ['null taxes', { taxes: null }],
    ['other currency', { taxes: { ...base.taxes, currency: 'CAD' } }],
    ['unknown scope for a party', { taxes: { ...base.taxes, scope: 'unknown' as const } }],
    ['zero cost', { grossAmexPoints: 0 }],
  ])('is unavailable with %s', (_n, change) => expect(centsPerPoint({ ...base, ...change })).toHaveProperty('unavailable'))
})
