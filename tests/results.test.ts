import { describe, expect, it } from 'vitest'
import { DEFAULT_PREFS, loadPrefs, type Preferences } from '../src/preferences'
import { applyFilters, evaluate, groupByFlight, NO_FILTERS, sortResults } from '../src/results'
import type { AwardOffer } from '../src/domain/types'

const TODAY = '2027-01-10'
const offer = (change: Partial<AwardOffer> = {}): AwardOffer => ({
  id: 'a', sourceName: 'Test', programName: 'ANA Mileage Club', origin: 'ORD', destination: 'HND',
  departureDate: '2027-02-01', operatingCarrier: 'Example Air', flightNumber: 'EX1', departureAt: '2027-02-01T10:00',
  arrivalAt: null, durationMinutes: null, stops: null, connections: null, aircraft: null, cabin: 'business', seats: 4, milesPerPassenger: 60_000,
  taxes: { amountMinor: 1000, currency: 'USD', scope: 'per_person' }, observedAt: null,
  importedAt: '2027-01-10T00:00:00Z', bookingUrl: null, ...change,
})
const run = (o: AwardOffer, prefs: Partial<Preferences> = {}, pax = 1) => evaluate(o, pax, { ...DEFAULT_PREFS, ...prefs }, TODAY)

describe('evaluate', () => {
  it('multiplies by party size', () => expect(run(offer(), {}, 2).cost?.gross.amexPoints).toBe(120_000))
  it('separates gross from incremental, and unset balance from zero', () => {
    const programMiles = { ana: 10_000 }
    expect(run(offer(), { programMiles }).cost).toMatchObject({
      gross: { amexPoints: 60_000 }, incremental: { amexPoints: 50_000 }, shortfall: null })
    expect(run(offer(), { programMiles, amexBalance: 0 }).cost?.shortfall).toBe(50_000)
  })
  it('needs nothing when existing miles cover it', () =>
    expect(run(offer(), { programMiles: { ana: 60_000 } }).cost?.incremental.amexPoints).toBe(0))
  it('applies a bonus only to its program, through its expiry day', () => {
    const bonus = (expires: string | null, id = 'ana') => ({ bonuses: { [id]: { bps: 2500, expires } } })
    expect(run(offer(), bonus(TODAY)).cost).toMatchObject({ gross: { amexPoints: 48_000 }, grossBase: { amexPoints: 60_000 } })
    expect(run(offer(), bonus('2027-01-09')).cost?.gross.amexPoints).toBe(60_000)
    expect(run(offer(), bonus(null, 'delta')).cost?.gross.amexPoints).toBe(60_000)
  })
  it('gives no cost without a partner or a price', () => {
    expect(run(offer({ programName: 'United MileagePlus' })).cost).toBeNull()
    expect(run(offer({ milesPerPassenger: null })).cost).toBeNull()
  })
  it.each([[null, 'unknown'], [1, 'too_few'], [2, 'enough']] as const)('checks %s seats for 2 travelers', (seats, want) =>
    expect(run(offer({ seats }), {}, 2).seatCheck).toBe(want))
})

describe('sorting, filtering, grouping', () => {
  const ids = (items: { offer: AwardOffer }[]) => items.map((i) => i.offer.id)
  it('puts unknown costs last', () => {
    const items = [offer({ id: 'x', programName: 'United' }), offer({ id: 'y', milesPerPassenger: null }), offer({ id: 'z' })].map((o) => run(o))
    expect(ids(sortResults(items, 'amex'))[0]).toBe('z')
    expect(ids(sortResults(items, 'miles')).at(-1)).toBe('y')
  })
  it('never compares fees across currencies', () => {
    const tax = (id: string, amountMinor: number, currency: string) => offer({ id, taxes: { amountMinor, currency, scope: 'total' } })
    const items = [offer({ id: 'none', taxes: null }), tax('u9', 900, 'USD'), tax('j1', 100, 'JPY'), tax('u1', 100, 'USD'), tax('j9', 900, 'JPY')].map((o) => run(o))
    expect(ids(sortResults(items, 'fees'))).toEqual(['j1', 'j9', 'u1', 'u9', 'none'])
  })
  it('keeps non-transferable results until asked, and never treats unknown as affordable', () => {
    const items = [offer({ id: 'a' }), offer({ id: 'u', programName: 'United' })].map((o) => run(o, { amexBalance: 60_000 }))
    expect(applyFilters(items, NO_FILTERS)).toHaveLength(2)
    expect(ids(applyFilters(items, { ...NO_FILTERS, transferableOnly: true }))).toEqual(['a'])
    expect(ids(applyFilters(items, { ...NO_FILTERS, affordableOnly: true }))).toEqual(['a'])
  })
  it('filters by several airlines and by nonstop', () => {
    const items = [offer({ id: 'a', stops: 0 }), offer({ id: 'b', operatingCarrier: 'B', stops: 1 }), offer({ id: 'c', operatingCarrier: 'C' }), offer({ id: 'd', operatingCarrier: null })].map((o) => run(o))
    expect(ids(applyFilters(items, { ...NO_FILTERS, airlines: ['B', 'C'] }))).toEqual(['b', 'c'])
    expect(ids(applyFilters(items, { ...NO_FILTERS, nonstopOnly: true }))).toEqual(['a'])
  })
  it('groups only when the flight identity is complete', () => {
    const items = [
      offer({ id: '1' }), offer({ id: '2', programName: 'Delta SkyMiles' }), offer({ id: '3', cabin: 'first' }),
      offer({ id: '4', departureAt: null }), offer({ id: '5', departureAt: null }),
    ].map((o) => run(o))
    expect(groupByFlight(items).map(ids)).toEqual([['1', '2'], ['3'], ['4'], ['5']])
  })
})

it('falls back to defaults when stored preferences are corrupt', () => {
  for (const value of [null, 'nope', '{"amexBalance":-5}']) expect(loadPrefs({ getItem: () => value })).toEqual(DEFAULT_PREFS)
})
