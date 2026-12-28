import { describe, expect, it } from 'vitest'
import type { AwardOffer } from '../src/domain/types'
import { formatTripDates, parseTripDates } from '../src/domain/tripDates'
import { DEFAULT_PREFS, type Preferences } from '../src/preferences'
import { evaluate } from '../src/results'
import { bestPair, isReturn, tripTotal } from '../src/roundTrip'

const TODAY = '2026-12-26'

describe('parseTripDates', () => {
  it.each([
    'Jan 15 - Jan 20', 'jan 15-20', 'January 15 to 20', 'Jan 15 \u2013 Jan 20, 2027', '1/15 - 1/20', '1/15-1/20', '1/15/27 to 1/20/27', '01/15/2027 - 01/20/2027',
    '2027-01-15 - 2027-01-20', '2027-01-15 to 2027-01-20', '15 Jan - 20 Jan', '15-20 Jan', 'Fri, Jan 15 - Wed, Jan 20', 'Jan 15th through Jan 20th', 'Jan. 15 - 20, 2027',
  ])('reads %s', (text) => expect(parseTripDates(text, TODAY)).toEqual({ start: '2027-01-15', end: '2027-01-20' }))
  it('picks the next time each date comes around', () => {
    expect(parseTripDates('Dec 30 - Jan 5', TODAY)).toEqual({ start: '2026-12-30', end: '2027-01-05' })
    expect(parseTripDates('Dec 30 - Jan 5, 2027', TODAY)).toEqual({ start: '2026-12-30', end: '2027-01-05' })
    expect(parseTripDates('Dec 26', TODAY)).toEqual({ start: '2026-12-26', end: '' })
    expect(parseTripDates('Dec 25', TODAY)).toEqual({ start: '2027-12-25', end: '' })
  })
  it('leaves a return before the outbound for the form to reject', () =>
    expect(parseTripDates('Jan 20 - 15', TODAY)).toEqual({ start: '2027-01-20', end: '2027-01-15' }))
  it.each(['', 'soon', 'Jan', '15', '15 - 20', 'Feb 30', 'Jan 15 - Feb 30', '13/40', 'Jan 1 - Jan 2 - Jan 3', 'Jan 15 maybe', 'Jan 155'])('does not guess at "%s"', (text) =>
    expect(parseTripDates(text, TODAY)).toBeNull())
  it.each([['2027-01-15', '2027-01-20'], ['2026-12-30', '2027-01-05'], ['2027-01-15', ''], ['2027-01-15', '2027-01-15']])('reads back what it shows: %s %s', (start, end) =>
    expect(parseTripDates(formatTripDates({ start, end }), TODAY)).toEqual({ start, end }))
})

describe('round trips', () => {
  const offer = (change: Partial<AwardOffer> = {}): AwardOffer => ({
    id: 'o', sourceName: 'Test', programName: 'ANA Mileage Club', origin: 'ORD', destination: 'HND', departureDate: '2027-01-15',
    operatingCarrier: 'ANA', flightNumber: 'NH11', departureAt: null, arrivalAt: null, durationMinutes: null, stops: null, connections: null,
    aircraft: null, cabin: 'business', seats: 4, milesPerPassenger: 60_000, taxes: { amountMinor: 10_000, currency: 'USD', scope: 'per_person' },
    observedAt: null, importedAt: '2026-12-26T00:00:00Z', bookingUrl: null, ...change,
  })
  const back = (change: Partial<AwardOffer> = {}) => offer({ id: 'b', origin: 'HND', destination: 'ORD', departureDate: '2027-01-20', ...change })
  const prefs = (change: Partial<Preferences> = {}): Preferences => ({ ...DEFAULT_PREFS, minCents: 1.5, ...change })
  const total = (a: AwardOffer, b: AwardOffer, p = prefs(), pax = 1) => tripTotal([evaluate(a, pax, p, TODAY), evaluate(b, pax, p, TODAY)], pax, p)
  const best = (outs: AwardOffer[], backs: AwardOffer[], by: 'amex' | 'overall' = 'amex', p = prefs(), pax = 1) => {
    const pair = bestPair(outs.map((o) => [evaluate(o, pax, p, TODAY)]), backs.map((o) => [evaluate(o, pax, p, TODAY)]), by, pax, p)
    return pair && [...pair.out, ...pair.back].map((i) => i.offer.id)
  }

  it('tells the directions apart, including at another airport in the same city', () => {
    const route = { origin: 'ORD', destination: 'HND' }
    expect([offer(), offer({ destination: 'NRT' }), back(), back({ origin: 'NRT' }), back({ destination: 'MDW' })].map((o) => isReturn(o, route)))
      .toEqual([false, false, true, true, true])
  })
  it('adds both flights for the whole party', () =>
    expect(total(offer(), back({ programName: 'Air Canada Aeroplan', milesPerPassenger: 50_000 }), prefs({ amexBalance: 200_000 }), 2)).toEqual({
      amexPoints: 220_000, shortfall: 20_000, fees: [{ currency: 'USD', amountMinor: 40_000 }], feesUsdMinor: 40_000, overallMinor: 370_000 }))
  it('rounds once and uses miles already held once when one program books both', () => {
    expect(total(offer({ milesPerPassenger: 10_500 }), back({ milesPerPassenger: 10_500 }))?.amexPoints).toBe(21_000)
    expect(total(offer(), back(), prefs({ programMiles: { ana: 50_000 } }))?.amexPoints).toBe(70_000)
  })
  it('charges the capped Delta fee once for one transfer', () => {
    const delta = { programName: 'Delta SkyMiles', milesPerPassenger: 150_000 }
    expect(total(offer(delta), back(delta))?.fees).toEqual([{ currency: 'USD', amountMinor: 20_000 + 9_900 }])
  })
  it('keeps currencies apart and unknown fees unknown', () => {
    expect(total(offer(), back({ taxes: { amountMinor: 5000, currency: 'JPY', scope: 'total' } }))).toMatchObject({
      fees: [{ currency: 'USD', amountMinor: 10_000 }, { currency: 'JPY', amountMinor: 5000 }], feesUsdMinor: 13_087, overallMinor: 193_087 })
    expect(total(offer(), back({ taxes: { amountMinor: 5000, currency: 'XTS', scope: 'total' } }))).toMatchObject({ feesUsdMinor: null, overallMinor: null })
    expect(total(offer(), back({ taxes: null }))).toMatchObject({ fees: null, overallMinor: null })
    expect(total(offer(), back({ programName: 'Korean Air SKYPASS' }))).toBeNull()
  })
  it('picks the cheapest pair that can be booked', () => {
    const cheap = { milesPerPassenger: 20_000 }
    expect(best([offer({ id: 'o1' }), offer({ id: 'full', seats: 0, ...cheap }), offer({ id: 'o2', milesPerPassenger: 50_000 })], [back({ id: 'b1' }), back({ id: 'ua', programName: 'Korean Air', ...cheap })])).toEqual(['o2', 'b1'])
    expect(best([offer()], [])).toBeNull()
  })
  it('never returns before arriving', () => {
    const early = back({ id: 'early', departureDate: '2027-01-14', milesPerPassenger: 10_000 })
    expect(best([offer()], [early, back()])).toEqual(['o', 'b'])
    const landed = offer({ arrivalAt: '2027-01-16T16:20' })
    expect(best([landed], [back({ departureDate: '2027-01-16', departureAt: '2027-01-16T10:00' })])).toBeNull()
  })
  it('can rank by overall cost instead of points', () => {
    const pricey = offer({ id: 'fees', milesPerPassenger: 55_000, taxes: { amountMinor: 90_000, currency: 'USD', scope: 'total' } })
    expect(best([pricey, offer()], [back()])).toEqual(['fees', 'b'])
    expect(best([pricey, offer()], [back()], 'overall')).toEqual(['o', 'b'])
  })
})
