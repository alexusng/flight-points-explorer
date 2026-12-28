import { describe, expect, it } from 'vitest'
import { addDays, todayLocal } from '../src/domain/dates'
import { validateSearch } from '../src/domain/search'
import type { SearchQuery } from '../src/domain/types'
import { MAX_IMPORT_CHARS, mergeImports, parseImport } from '../src/import/parse'
import { buildFollowUp, buildPrompt, COLUMNS, EXAMPLE_IMPORT } from '../src/import/prompt'

const TODAY = '2027-01-10'
const NOW = new Date(2027, 0, 10, 12)
const query: SearchQuery = {
  origin: 'ORD', destination: 'HND', startDate: '2027-01-12', endDate: '2027-02-10', flexDays: 0, cabin: 'any', passengers: 1,
  airlines: [], programs: [], amexOnly: false, nonstop: false,
}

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

describe('parseImport', () => {
  const file = (change: object = {}, count = 1) =>
    JSON.stringify({ ...EXAMPLE_IMPORT, offers: Array(count).fill({ ...EXAMPLE_IMPORT.offers[0], ...change }) })
  const ok = (text: string) => { const r = parseImport(text, NOW); if (!r.ok) throw new Error(r.errors.join()); return r.result }

  it('accepts the documented example, also inside a chat reply', () => {
    expect(ok(file()).offers[0]).toMatchObject({ sourceName: 'Seats.aero', observedAt: '2027-01-15T14:30:00Z',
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
    ['the prompt itself', buildPrompt(query)], ['the follow-up itself', buildFollowUp()], ['prose', 'no results today'], ['broken JSON', '{"version": 1,'], ['wrong version', '{"version":2,"source":"x","offers":[]}'],
    ['missing miles', file({ milesPerPassenger: undefined })], ['text miles', file({ milesPerPassenger: '75k' })],
    ['negative miles', file({ milesPerPassenger: -5 })], ['impossible date', file({ departureDate: '2027-02-30' })],
    ['script link', file({ bookingUrl: 'javascript:alert(1)' })], ['http link', file({ bookingUrl: 'http://example.com' })],
    ['bad currency', file({ taxes: { amount: 5, currency: '$', scope: 'total' } })], ['too many', file({}, 1001)],
    ['oversized', ' '.repeat(MAX_IMPORT_CHARS + 1)],
  ])('rejects %s with a message', (_n, text) => {
    const r = parseImport(text, NOW)
    expect(r.ok ? [] : r.errors).not.toHaveLength(0)
  })
  it('gives the assistant a prompt whose own example can be imported', () => {
    const prompt = buildPrompt(query)
    expect(prompt).toContain('from ORD to HND, departing 2027-01-12, and back from HND to ORD, departing 2027-02-10, any cabin')
    expect(ok(prompt.slice(prompt.indexOf('{'), prompt.indexOf('\n\nRules'))).offers).toHaveLength(1)
  })
})

describe('compact rows', () => {
  const example = (() => { const p = buildPrompt(query); return p.slice(p.indexOf('{"version"'), p.indexOf('\n\nRules')) })()
  const row = (JSON.parse(example) as { rows: unknown[][] }).rows[0]!
  const minutesAgo = (minutes: number) => new Date(NOW.getTime() - minutes * 60_000).toISOString()
  const reply = (...rows: unknown[][]) => JSON.stringify({ version: 2, source: 'Seats.aero', columns: COLUMNS, rows })
  const ok = (text: string) => { const r = parseImport(text, NOW); if (!r.ok) throw new Error(r.errors.join()); return r.result }
  const change = (name: (typeof COLUMNS)[number], value: unknown) => row.map((v, i) => (COLUMNS[i] === name ? value : v))

  it('reads the same values as the named format', () =>
    expect(ok(example).offers).toEqual(ok(JSON.stringify(EXAMPLE_IMPORT)).offers.map((o) => ({ ...o, observedAt: minutesAgo(95) }))))
  it('ages prices from when the reply first came in, not from when it is read again', () => {
    const later = parseImport(example, new Date(NOW.getTime() + 86_400_000), NOW)
    expect(later.ok && later.result.offers[0]!.observedAt).toBe(minutesAgo(95))
    expect(ok(reply(change('minutesOld', null))).offers[0]!.observedAt).toBeNull()
    expect(ok(reply(change('minutesOld', 'an hour'))).offers[0]!.observedAt).toBeNull()
  })
  it('still reads replies saved before prices had an age', () =>
    expect(ok(reply(change('minutesOld', '2027-01-09T00:00:00Z')).replace('"minutesOld"', '"observedAt"')).offers[0]!.observedAt).toBe('2027-01-09T00:00:00Z'))
  describe('rows with named values', () => {
    const named = (flightNumber: string) => ({
      ...Object.fromEntries(COLUMNS.map((name, i) => [name, row[i]])), flightNumber, stops: null,
      connections: ['SLC', 'LAX', 'HKG'], departureAt: '2027-02-10 19:48', arrivalAt: '2027-02-12 23:10',
    })
    const text = JSON.stringify({ version: 2, status: 'ok', source: 'Seats.aero', columns: COLUMNS, rows: [named('UA1'), named('UA2'), named('UA3')] })
    it('reads them, with lists of airports and a space in the times', () => {
      const r = ok(text)
      expect(r.warnings).toEqual([])
      expect(r.offers).toHaveLength(3)
      expect(r.offers[0]).toMatchObject({ connections: 'SLC, LAX, HKG', stops: 3, departureAt: '2027-02-10T19:48',
        arrivalAt: '2027-02-12T23:10', taxes: { amountMinor: 5830, currency: 'USD', scope: 'per_person' } })
    })
    it('keeps the complete ones when the reply was cut off', () => {
      for (const end of ['UA3', '"LAX","HKG"],"aircraft"']) {
        const r = ok(text.slice(0, text.lastIndexOf(end) + end.length))
        expect(r.offers.map((o) => o.flightNumber)).toEqual(['UA1', 'UA2'])
        expect(r.warnings[0]).toContain('cut off')
      }
    })
  })
  it('keeps complete rows from a reply that was cut off', () => {
    const full = '```json\n' + reply(row, change('flightNumber', 'EX12'), change('flightNumber', 'EX13'))
    const r = ok(full.slice(0, full.lastIndexOf('EX13')))
    expect(r.offers.map((o) => o.flightNumber)).toEqual(['EX11', 'EX12'])
    expect(r.warnings[0]).toContain('cut off')
  })
  it.each([
    ['a short row', reply(row.slice(1))], ['shifted values', reply([...row.slice(1), null])],
    ['an unknown column', reply(row).replace('"seats"', '"__proto__"')], ['cut off before any row', reply(row).slice(0, 420)],
  ])('rejects %s', (_n, text) => expect(parseImport(text, NOW).ok).toBe(false))
  it('treats a tax without a currency as unknown', () =>
    expect(ok(reply(change('taxCurrency', null))).offers[0]?.taxes).toBeNull())
  it('merges batches, skipping repeats and keeping ids unique', () => {
    const first = ok(reply(row, change('flightNumber', 'EX12')))
    const second = ok(reply(change('minutesOld', 5), change('flightNumber', 'EX13')))
    const merged = mergeImports([mergeImports([first]), second])
    expect(merged.offers.map((o) => o.flightNumber).sort()).toEqual(['EX11', 'EX12', 'EX13'])
    expect(merged.offers.find((o) => o.flightNumber === 'EX11')?.observedAt).toBe(minutesAgo(5))
    expect(new Set(merged.offers.map((o) => o.id)).size).toBe(3)
  })
})

describe('partly readable replies', () => {
  const base = EXAMPLE_IMPORT.offers[0]!
  const read = (...offers: object[]) => parseImport(JSON.stringify({ ...EXAMPLE_IMPORT, offers }), NOW)
  it('keeps good results and says what was skipped', () => {
    const r = read(base, { ...base, departureAt: '5pm' }, { ...base, flightNumber: 'EX12' })
    if (!r.ok) throw new Error(r.errors.join())
    expect(r.result.offers.map((o) => o.flightNumber)).toEqual(['EX11', 'EX12'])
    expect(r.result.warnings).toEqual([expect.stringMatching(/Skipped 1 of 3.*Result 2, departureAt/)])
  })
  it('skips only the short row of a compact reply', () => {
    const r = parseImport(JSON.stringify({ version: 2, source: 'x', columns: ['programName', 'origin', 'destination', 'departureDate', 'cabin', 'milesPerPassenger', 'observedAt'],
      rows: [['A', 'ORD', 'HND', '2027-02-10', 'first', 1, null], ['A', 'ORD']] }), NOW)
    expect(r.ok && r.result.offers).toHaveLength(1)
  })
  it('accepts times with seconds', () => {
    const r = read({ ...base, departureAt: '2027-02-10T17:00:00' })
    expect(r.ok && r.result.offers[0]?.departureAt).toBe('2027-02-10T17:00')
  })
})

describe('replies with no flights', () => {
  const reply = (status?: string | null) => parseImport(JSON.stringify({ version: 2, status, source: 'Seats.aero', columns: COLUMNS, rows: [] }), NOW)
  it.each([['no_connector', 'could not use Seats.aero, so'], ['failed', 'gave your assistant an error'], ['ok', 'Either'], [undefined, 'Either'], [null, 'Either']])(
    'explains status %s', (status, text) =>
      expect(reply(status)).toEqual({
        ok: false, empty: text === 'Either' ? 'none' : 'not_searched', errors: [expect.stringContaining(text)] }))
})

describe('names', () => {
  const read = (change: object) => {
    const r = parseImport(JSON.stringify({ ...EXAMPLE_IMPORT, offers: [{ ...EXAMPLE_IMPORT.offers[0], ...change }] }), NOW)
    if (!r.ok) throw new Error(r.errors.join())
    return r.result.offers[0]!
  }
  it.each([
    ['NH', 'ANA'], ['All Nippon Airways', 'ANA'], ['ANA (All Nippon Airways)', 'ANA'], ['United', 'United Airlines'], ['delta airlines', 'Delta Air Lines'],
    ['AC / NH', 'Air Canada, ANA'], ['Air China', 'Air China'], ['Example Air', 'Example Air'],
  ])('reads airline %s as %s', (from, to) => expect(read({ operatingCarrier: from }).operatingCarrier).toBe(to))
  it.each([['J', 'business'], ['Premium Economy', 'premium_economy'], ['First Class', 'first']])('reads cabin %s as %s', (from, to) =>
    expect(read({ cabin: from }).cabin).toBe(to))
  it('uses one name per program', () => expect(read({ programName: 'aeroplan' }).programName).toBe('Air Canada Aeroplan'))
  it('counts stops from the connections when they are missing', () => {
    expect(read({ stops: null, connections: 'YYZ, NRT' }).stops).toBe(2)
    expect(read({ stops: null, connections: 'YYZ/NRT' }).stops).toBe(2)
    expect(read({ stops: null, connections: 'none' }).stops).toBeNull()
    expect(read({ stops: null, connections: null }).stops).toBeNull()
  })
})

describe('mergeImports', () => {
  const base = EXAMPLE_IMPORT.offers[0]!
  const read = (change: object) => {
    const r = parseImport(JSON.stringify({ ...EXAMPLE_IMPORT, offers: [{ ...base, ...change }] }), NOW)
    if (!r.ok) throw new Error(r.errors.join())
    return r.result
  }
  const miles = (...changes: object[]) => mergeImports(changes.map(read)).offers.map((o) => o.milesPerPassenger)
  it('replaces an older price, even when the program is named differently', () => {
    expect(miles({ observedAt: null }, { observedAt: null, milesPerPassenger: 90000, programName: 'Aeroplan' })).toEqual([90000])
    expect(miles({}, { observedAt: '2027-01-16T00:00:00Z', milesPerPassenger: 90000 })).toEqual([90000])
  })
  it('keeps both prices from the same check', () => expect(miles({}, { milesPerPassenger: 90000 })).toEqual([75000, 90000]))
  it('keeps prices that may be for different flights', () => {
    expect(miles({}, { milesPerPassenger: 90000, flightNumber: 'EX12' })).toHaveLength(2)
    expect(miles({ flightNumber: null }, { flightNumber: null, observedAt: null, milesPerPassenger: 90000 })).toHaveLength(2)
  })
})

describe('prompt limits', () => {
  it('asks for one direction on a one-way trip', () => {
    const p = buildPrompt({ ...query, endDate: '' }, TODAY)
    expect(p).toContain('departing 2027-01-12, any cabin')
    expect(p).not.toContain('direction')
    expect(buildPrompt(query, TODAY)).toContain('Search each direction separately')
  })
  it('widens flexible dates, but not outside what can be searched', () => {
    const p = buildPrompt({ ...query, startDate: '2027-01-12', endDate: '2027-03-10', flexDays: 3 }, TODAY)
    expect(p).toContain('departing 2027-01-10 through 2027-01-15, and back')
    expect(p).toContain('departing 2027-03-07 through 2027-03-11, any cabin')
  })
  it('searches each cabin separately only when any cabin will do', () => {
    expect(buildPrompt(query)).toContain('in this order: first, business, premium economy, economy.')
    expect(buildPrompt({ ...query, cabin: 'business' })).not.toContain('separate search for each cabin')
  })
  it('asks for connecting flights unless only nonstop will do, and for Amex programs first', () => {
    expect(buildPrompt(query)).toContain('max_stops: 3')
    expect(buildPrompt({ ...query, nonstop: true })).toContain('max_stops: 0.')
    expect(buildPrompt(query)).toContain('search once with ["amexus"], then again without it')
  })
  it('names a direction that has not come back in the follow-up', () => {
    expect(buildFollowUp([{ origin: 'HND', destination: 'ORD' }])).toContain('any flights from HND to ORD. Search that direction now')
    expect(buildFollowUp()).not.toContain('Search that direction')
  })
  it('asks for more than the first page', () => {
    for (const cabin of ['any', 'business'] as const) expect(buildPrompt({ ...query, cabin })).toContain('as many results as possible')
  })
  it('states only the limits that were chosen', () => {
    expect(buildPrompt(query)).not.toContain('its own setting')
    expect(buildPrompt(query)).toContain('Do not sort, filter')
    const p = buildPrompt({ ...query, airlines: ['ANA', 'United Airlines'], nonstop: true, amexOnly: true })
    expect(p).toContain('operated by: ANA, United Airlines.')
    expect(p).toContain('Only nonstop flights.')
    expect(p).toContain('Virgin Atlantic Flying Club')
    expect(buildPrompt({ ...query, amexOnly: true, programs: ['Delta SkyMiles'] })).toContain('programs: Delta SkyMiles.')
  })
})
