import { afterEach, describe, expect, it, vi } from 'vitest'
import { addDays, todayLocal } from '../src/domain/dates'
import { validateSearch } from '../src/domain/search'
import type { SearchQuery } from '../src/domain/types'
import { MAX_IMPORT_CHARS, parseImport } from '../src/providers/manual'
import { mockProvider } from '../src/providers/mock'
import { buildPrompt, EXAMPLE_IMPORT } from '../src/providers/prompt'

const TODAY = '2027-01-10'
const NOW = new Date(2027, 0, 10, 12)
const query: SearchQuery = {
  origin: 'ORD', destination: 'HND', startDate: '2027-01-12', endDate: '2027-02-10', cabin: 'any', passengers: 1,
}
afterEach(() => vi.unstubAllGlobals())

describe('validateSearch', () => {
  it('normalizes codes and accepts both ends of the range', () => {
    const r = validateSearch({ ...query, origin: ' ord ', startDate: TODAY, endDate: addDays(TODAY, 60) }, TODAY)
    expect(r).toMatchObject({ ok: true, query: { origin: 'ORD' } })
  })
  it.each([
    ['origin', { origin: 'CHIC' }], ['destination', { destination: 'ORD' }], ['startDate', { startDate: '2027-01-09' }],
    ['startDate', { startDate: '2027-02-30' }], ['endDate', { endDate: '2027-01-11' }], ['endDate', { endDate: '2027-03-12' }],
    ['passengers', { passengers: 0 }], ['passengers', { passengers: 10 }], ['passengers', { passengers: NaN }],
  ])('rejects a bad %s: %o', (field, change) => {
    const r = validateSearch({ ...query, ...change }, TODAY)
    expect(r.ok ? {} : r.errors).toHaveProperty(field)
  })
  it('uses the device calendar date, not UTC', () => {
    expect(todayLocal(new Date(2027, 0, 10, 23, 59))).toBe('2027-01-10')
    expect(todayLocal(new Date(2027, 0, 10, 0, 1))).toBe('2027-01-10')
  })
})

describe('mock provider', () => {
  const strip = (r: Awaited<ReturnType<typeof mockProvider.search>>) =>
    r.offers.map((o) => ({ ...o, observedAt: null, retrievedAt: null }))
  it('is deterministic, query-dependent and never uses the network', async () => {
    const fetch = vi.fn(); vi.stubGlobal('fetch', fetch)
    const [a, b, other, first] = await Promise.all([
      mockProvider.search(query), mockProvider.search(query),
      mockProvider.search({ ...query, destination: 'LHR' }), mockProvider.search({ ...query, cabin: 'first' })])
    expect(a.offers.length).toBeGreaterThan(5)
    expect(strip(a)).toEqual(strip(b))
    expect(other.offers.map((o) => o.milesPerPassenger)).not.toEqual(a.offers.map((o) => o.milesPerPassenger))
    expect(first.offers.every((o) => o.cabin === 'first')).toBe(true)
    expect(a.offers.every((o) => o.departureDate >= query.startDate && o.departureDate <= query.endDate)).toBe(true)
    expect(fetch).not.toHaveBeenCalled()
  })
  it('honors cancellation', async () => {
    await expect(mockProvider.search(query, AbortSignal.abort())).rejects.toThrow()
  })
})

describe('parseImport', () => {
  const file = (change: object = {}, count = 1) =>
    JSON.stringify({ ...EXAMPLE_IMPORT, offers: Array(count).fill({ ...EXAMPLE_IMPORT.offers[0], ...change }) })
  const ok = (text: string) => { const r = parseImport(text, NOW); if (!r.ok) throw new Error(r.errors.join()); return r.result }

  it('accepts the documented example, also inside a chat reply', () => {
    expect(ok(file()).offers[0]).toMatchObject({ provider: 'manual', sourceName: 'Seats.aero', observedAt: '2027-01-15T14:30:00Z',
      taxes: { amountMinor: 5830, currency: 'USD' } })
    expect(ok('Here you go:\n```json\n' + file() + '\n```\nEnjoy {trip}!').offers).toHaveLength(1)
  })
  it('handles zero-decimal currencies', () =>
    expect(ok(file({ taxes: { amount: 8200, currency: 'JPY', scope: 'total' } })).offers[0]?.taxes?.amountMinor).toBe(8200))
  it('keeps missing values unknown', () => {
    const o = EXAMPLE_IMPORT.offers[0]!
    const minimal = { programName: o.programName, origin: 'ORD', destination: 'HND', departureDate: o.departureDate, cabin: 'first', milesPerPassenger: null, observedAt: null }
    expect(ok(JSON.stringify({ version: 1, source: 'x', offers: [minimal] })).offers[0]).toMatchObject({
      seats: null, taxes: null, flightNumber: null, observedAt: null, milesPerPassenger: null })
  })
  it('drops duplicates and warns about past dates', () => {
    const r = ok(file({ departureDate: '2026-12-01' }, 3))
    expect(r.offers).toHaveLength(1)
    expect(r.warnings).toHaveLength(2)
  })
  it.each([
    ['prose', 'no results today'], ['broken JSON', '{"version": 1,'], ['wrong version', '{"version":2,"source":"x","offers":[]}'],
    ['missing miles', file({ milesPerPassenger: undefined })], ['text miles', file({ milesPerPassenger: '75k' })],
    ['negative miles', file({ milesPerPassenger: -5 })], ['impossible date', file({ departureDate: '2027-02-30' })],
    ['script link', file({ bookingUrl: 'javascript:alert(1)' })], ['http link', file({ bookingUrl: 'http://example.com' })],
    ['bad currency', file({ taxes: { amount: 5, currency: '$', scope: 'total' } })], ['too many', file({}, 501)],
    ['oversized', ' '.repeat(MAX_IMPORT_CHARS + 1)],
  ])('rejects %s with a message', (_n, text) => {
    const r = parseImport(text, NOW)
    expect(r.ok ? [] : r.errors).not.toHaveLength(0)
  })
  it('gives the assistant a prompt whose own example can be imported', () => {
    const prompt = buildPrompt(query)
    expect(prompt).toContain('from ORD to HND, departing 2027-01-12 through 2027-02-10')
    expect(ok(prompt.slice(prompt.indexOf('{'), prompt.indexOf('\n\nRules'))).offers).toHaveLength(1)
  })
})
