import { describe, expect, it } from 'vitest'
import { hubsFor } from '../src/domain/hubs'
import type { AwardOffer, SearchQuery } from '../src/domain/types'
import { hubTrips, legOf, mergeSearches, type HubSearch } from '../src/hubTrips'
import { parseImport } from '../src/import/parse'
import { buildHubPrompt } from '../src/import/prompt'
import { DEFAULT_PREFS, type Preferences } from '../src/preferences'
import { evaluate } from '../src/results'
import { bestPair } from '../src/roundTrip'

const TODAY = '2026-12-26'
const search: HubSearch = { origin: 'ORD', destination: 'SGN', hubs: ['HKG', 'NRT'], returning: true }
const offer = (change: Partial<AwardOffer> = {}): AwardOffer => ({
  id: 'o', sourceName: 'Test', programName: 'Air Canada Aeroplan', origin: 'ORD', destination: 'HKG', departureDate: '2027-02-01',
  operatingCarrier: 'Test Air', flightNumber: 'T1', departureAt: '2027-02-01T10:00', arrivalAt: '2027-02-02T15:00', durationMinutes: null, stops: 0,
  connections: null, aircraft: null, cabin: 'economy', seats: 4, milesPerPassenger: 40_000, taxes: { amountMinor: 5_000, currency: 'USD', scope: 'per_person' },
  observedAt: null, importedAt: '2026-12-26T00:00:00Z', bookingUrl: null, ...change,
})
const second = (departureAt: string | null, change: Partial<AwardOffer> = {}) =>
  offer({ id: 's', origin: 'HKG', destination: 'SGN', flightNumber: 'T2', departureDate: departureAt?.slice(0, 10) ?? '2027-02-02', departureAt, arrivalAt: '2027-02-02T23:00', milesPerPassenger: 8_000, ...change })
const trips = (offers: AwardOffer[], pax = 1, prefs: Preferences = DEFAULT_PREFS) =>
  hubTrips(offers.map((o) => evaluate(o, pax, prefs, TODAY)), search, 'amex', pax, prefs)

describe('hubs', () => {
  it('suggests hubs near the far end, never the trip’s own airports', () => {
    expect(hubsFor('ORD', 'SGN').suggested).toEqual(['HKG', 'NRT', 'TPE', 'SIN'])
    expect(hubsFor('SGN', 'ORD').suggested).toEqual(hubsFor('ORD', 'SGN').suggested)
    expect(hubsFor('ORD', 'HKG').options).not.toContain('HKG')
    expect(hubsFor('JFK', 'DEN').options).not.toContain('JFK')
    expect(hubsFor('ORD', 'XXX').suggested).toHaveLength(4)
  })
})

describe('hub trips', () => {
  it('tells halves of a trip from flights that go all the way', () => {
    expect(legOf(offer(), search)).toEqual({ direction: 'out', hub: 'HKG', part: 'first' })
    expect(legOf(second(null), search)).toEqual({ direction: 'out', hub: 'HKG', part: 'second' })
    expect(legOf(offer({ origin: 'SGN' }), search)).toMatchObject({ direction: 'back', part: 'first' })
    expect(legOf(offer({ origin: 'NRT', destination: 'ORD' }), search)).toMatchObject({ direction: 'back', part: 'second' })
    expect(legOf(offer({ destination: 'SGN' }), search)).toBeNull()
    expect(legOf(offer(), null)).toBeNull()
  })
  it.each([
    ['2027-02-02T17:59', 0], ['2027-02-02T18:00', 1], ['2027-02-03T15:00', 1], ['2027-02-03T15:01', 0], ['2027-02-02T09:00', 0], [null, 0],
  ])('a second flight at %s gives %i trips', (at, count) => expect(trips([offer(), second(at)]).out).toHaveLength(count))
  it('only joins flights at the same airport that have a price and seats', () => {
    const at = '2027-02-02T20:00'
    expect(trips([offer({ destination: 'NRT' }), second(at)]).out).toEqual([])
    expect(trips([offer(), second(at, { seats: 1 })], 2).out).toEqual([])
    expect(trips([offer(), second(at, { programName: 'Korean Air SKYPASS' })]).out).toEqual([])
  })
  it('counts one transfer when one program books both', () => {
    const prefs = { ...DEFAULT_PREFS, programMiles: { aeroplan: 10_000 } }
    expect(trips([offer({ milesPerPassenger: 40_500 }), second('2027-02-02T20:00', { milesPerPassenger: 7_500 })], 1, prefs).out[0]!.total)
      .toMatchObject({ amexPoints: 38_000, fees: [{ amountMinor: 10_000, currency: 'USD' }] })
  })
  it('keeps the cheapest of similar trips, and lists the cheapest first', () => {
    const at = '2027-02-02T20:00'
    const { out } = trips([offer(), second(at), second(at, { id: 'dear', flightNumber: 'T3', milesPerPassenger: 9_000 }), second(at, { id: 'ba', programName: 'British Airways Club', milesPerPassenger: 6_000 })])
    expect(out.map((t) => [t.second.offer.id, t.total.amexPoints])).toEqual([['ba', 46_000], ['s', 48_000]])
  })
  it('adds up both ways, but not when the return leaves first', () => {
    const home = (day: string) => [
      offer({ id: 'h1', origin: 'SGN', departureDate: day, departureAt: `${day}T08:00`, arrivalAt: `${day}T12:00`, milesPerPassenger: 8_000 }),
      offer({ id: 'h2', origin: 'HKG', destination: 'ORD', departureDate: day, departureAt: `${day}T18:00`, arrivalAt: `${day}T19:00` }),
    ]
    const there = [offer(), second('2027-02-02T20:00')]
    const pair = (offers: AwardOffer[], regular: AwardOffer[] = []) => {
      const { out, back } = trips(offers)
      const single = regular.map((o) => [evaluate(o, 1, DEFAULT_PREFS, TODAY)])
      return bestPair(out.map((t) => [t.first, t.second]), [...back.map((t) => [t.first, t.second]), ...single], 'amex', 1, DEFAULT_PREFS)
    }
    expect(pair([...there, ...home('2027-02-15')])?.total.amexPoints).toBe(96_000)
    expect(pair([...there, ...home('2027-01-15')])).toBeNull()
    const direct = offer({ id: 'direct', origin: 'SGN', destination: 'ORD', departureDate: '2027-02-15', departureAt: '2027-02-15T09:00', milesPerPassenger: 45_000 })
    expect(pair([...there, ...home('2027-02-15')], [direct])).toMatchObject({ back: [{ offer: { id: 'direct' } }], total: { amexPoints: 93_000 } })
  })
  it('measures the whole trip and spots a night at the hub', () => {
    const at = (arrivalAt: string, departureAt: string) =>
      trips([offer({ arrivalAt, durationMinutes: 900 }), second(departureAt, { durationMinutes: 150 })]).out[0]
    expect(at('2027-02-02T15:00', '2027-02-02T20:00')).toMatchObject({ totalMinutes: 1350, overnight: false })
    expect(at('2027-02-02T22:00', '2027-02-03T02:00')).toMatchObject({ overnight: false })
    expect(at('2027-02-02T22:00', '2027-02-03T09:00')).toMatchObject({ overnight: true })
    expect(at('2027-02-02T01:00', '2027-02-02T09:00')).toMatchObject({ overnight: true })
    expect(trips([offer(), second('2027-02-02T20:00')]).out[0]!.totalMinutes).toBeNull()
  })
  it('leaves out waits longer than the limit', () => {
    const items = [offer(), second('2027-02-03T09:00')].map((o) => evaluate(o, 1, DEFAULT_PREFS, TODAY))
    expect(hubTrips(items, search, 'amex', 1, DEFAULT_PREFS, 12).out).toHaveLength(0)
    expect(hubTrips(items, search, 'amex', 1, DEFAULT_PREFS).out).toHaveLength(1)
  })
  it('adds hubs to an earlier search of the same trip only', () => {
    expect(mergeSearches(search, { ...search, hubs: ['SIN'] }).hubs).toEqual(['HKG', 'NRT', 'SIN'])
    expect(mergeSearches(search, { ...search, destination: 'HAN', hubs: ['SIN'] }).hubs).toEqual(['SIN'])
  })
})

describe('hub prompt', () => {
  const query: SearchQuery & { cabin: 'premium_economy' } = { origin: 'ORD', destination: 'SGN', startDate: '2027-02-01', endDate: '2027-02-23', flexDays: 0,
    cabin: 'premium_economy', passengers: 2, airlines: [], programs: [], amexOnly: false, nonstop: false }
  const prompt = buildHubPrompt(query, ['HKG', 'NRT'], TODAY)
  it('lists both halves of each trip, inside the dates that can be searched', () => {
    expect(prompt).toContain('8 one-way searches')
    expect(prompt).toContain('1. ORD to HKG, departing 2027-02-01 through 2027-02-01\n2. HKG to SGN, departing 2027-02-01 through 2027-02-03')
    expect(prompt).toContain('8. NRT to ORD, departing 2027-02-23 through 2027-02-24')
    expect(prompt).toContain('cabin: premium\n')
    expect(prompt).toContain('min_seats: 2')
    expect(buildHubPrompt({ ...query, endDate: '' }, ['HKG'], TODAY)).toContain('2 one-way searches')
  })
  it('is refused as a reply, and shows a format that can be imported', () => {
    expect(parseImport(prompt).ok).toBe(false)
    expect(parseImport(prompt.slice(prompt.indexOf('{"version"'), prompt.indexOf('\n\nRules'))).ok).toBe(true)
  })
})
