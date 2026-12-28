import { describe, expect, it } from 'vitest'
import { loadDraft, newDraft } from '../src/draft'
import { saveKey } from '../src/domain/flight'
import { EMPTY_LIBRARY, loadLibrary, refreshTrips, removeFlight, saveFlight, setFare, setTick } from '../src/library'
import { transferChecklist } from '../src/points/checklist'
import { judge } from '../src/points/verdict'
import { DEFAULT_PREFS, loadPrefs, type Preferences } from '../src/preferences'
import { applyFilters, evaluate, filtersFor, groupByFlight, NO_FILTERS, pricesByDay, sortFlights, sortResults } from '../src/results'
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
    expect(run(offer({ programName: 'Korean Air SKYPASS' })).cost).toBeNull()
    expect(run(offer({ milesPerPassenger: null })).cost).toBeNull()
  })
  it.each([[null, 'unknown'], [1, 'too_few'], [2, 'enough']] as const)('checks %s seats for 2 travelers', (seats, want) =>
    expect(run(offer({ seats }), {}, 2).seatCheck).toBe(want))
})

describe('sorting, filtering, grouping', () => {
  const ids = (items: { offer: AwardOffer }[]) => items.map((i) => i.offer.id)
  it('puts unknown costs last', () => {
    const items = [offer({ id: 'x', programName: 'Korean Air' }), offer({ id: 'y', milesPerPassenger: null }), offer({ id: 'z' })].map((o) => run(o))
    expect(ids(sortResults(items, 'amex'))[0]).toBe('z')
    expect(ids(sortResults(items, 'miles')).at(-1)).toBe('y')
  })
  it.each(['amex', 'overall', 'miles', 'fees', 'date'] as const)('reverses %s, but keeps unknown and unbookable options last', (key) => {
    const items = [
      offer({ id: 'low' }),
      offer({ id: 'high', milesPerPassenger: 90_000, taxes: { amountMinor: 9000, currency: 'USD', scope: 'total' }, departureAt: '2027-02-03T10:00' }),
      offer({ id: 'unknown', milesPerPassenger: null, taxes: null, departureAt: '2027-02-02T10:00' }),
      offer({ id: 'full', seats: 0, milesPerPassenger: 99_000, departureAt: '2027-02-09T10:00' }),
    ].map((o) => run(o))
    const up = ids(sortResults(items, key)), down = ids(sortResults(items, key, true))
    expect(down.filter((id) => id === 'low' || id === 'high')).toEqual(['high', 'low'])
    expect(up.filter((id) => id === 'low' || id === 'high')).toEqual(['low', 'high'])
    expect([up.at(-1), down.at(-1)]).toEqual(['full', 'full'])
    if (key !== 'date') expect(down[2]).toBe('unknown')
  })
  it('leads each flight with its best price in both orders', () => {
    const items = [
      offer({ id: 'a-best' }), offer({ id: 'a-worst', programName: 'Air Canada Aeroplan', milesPerPassenger: 95_000 }),
      offer({ id: 'b-best', flightNumber: 'EX2', milesPerPassenger: 80_000 }),
    ].map((o) => run(o))
    expect(sortFlights(items, 'amex').map(ids)).toEqual([['a-best', 'a-worst'], ['b-best']])
    expect(sortFlights(items, 'amex', true).map(ids)).toEqual([['b-best'], ['a-best', 'a-worst']])
  })
  it('finds the lowest bookable price for each day, and fills in days without flights', () => {
    const items = [
      offer({ id: 'a' }), offer({ id: 'b', flightNumber: 'EX2', milesPerPassenger: 40_000 }),
      offer({ id: 'full', flightNumber: 'EX3', milesPerPassenger: 10_000, seats: 0 }),
      offer({ id: 'c', departureDate: '2027-02-03', departureAt: '2027-02-03T10:00', programName: 'Unknown Club' }),
    ].map((o) => run(o))
    expect(pricesByDay(sortFlights(items, 'amex'))).toEqual([
      { date: '2027-02-01', flights: 3, amexPoints: 40_000 }, { date: '2027-02-02', flights: 0, amexPoints: null }, { date: '2027-02-03', flights: 1, amexPoints: null },
    ])
    expect(pricesByDay([])).toEqual([])
  })
  it('never compares fees across currencies', () => {
    const tax = (id: string, amountMinor: number, currency: string) => offer({ id, taxes: { amountMinor, currency, scope: 'total' } })
    const items = [offer({ id: 'none', taxes: null }), tax('u9', 900, 'USD'), tax('j1', 100, 'JPY'), tax('u1', 100, 'USD'), tax('j9', 900, 'JPY')].map((o) => run(o))
    expect(ids(sortResults(items, 'fees'))).toEqual(['j1', 'j9', 'u1', 'u9', 'none'])
  })
  it('sorts fees by what the whole party pays, including the Amex fee', () => {
    const tax = (id: string, amountMinor: number, scope: 'per_person' | 'total' | 'unknown', change = {}) =>
      offer({ id, taxes: { amountMinor, currency: 'USD', scope }, ...change })
    const items = [
      tax('each', 10_000, 'per_person'), tax('total', 20_000, 'total'), tax('unclear', 100, 'unknown'),
      tax('delta', 5_000, 'per_person', { programName: 'Delta SkyMiles' }),
    ].map((o) => run(o, {}, 4))
    expect(ids(sortResults(items, 'fees'))).toEqual(['total', 'delta', 'each', 'unclear'])
    expect(items[3]!.fees?.amountMinor).toBe(20_000 + 9_900)
  })
  it.each(['amex', 'miles', 'fees', 'date'] as const)('puts options that cannot be booked last when sorting by %s', (key) => {
    const cheap = { milesPerPassenger: 1000, taxes: null, departureAt: null }
    const items = [
      offer({ id: 'few', seats: 1, ...cheap, departureDate: '2027-01-11' }), offer({ id: 'left', ...cheap, departureDate: '2027-01-09' }), offer({ id: 'ok' }),
    ].map((o) => run(o, {}, 2))
    expect(ids(sortResults(items, key))[0]).toBe('ok')
  })
  it('keeps non-transferable results until asked, and never treats unknown as affordable', () => {
    const items = [offer({ id: 'a' }), offer({ id: 'u', programName: 'Korean Air' })].map((o) => run(o, { amexBalance: 60_000 }))
    expect(applyFilters(items, NO_FILTERS)).toHaveLength(2)
    expect(ids(applyFilters(items, { ...NO_FILTERS, transferableOnly: true }))).toEqual(['a'])
    expect(ids(applyFilters(items, { ...NO_FILTERS, affordableOnly: true }))).toEqual(['a'])
  })
  it('filters by several airlines and by nonstop', () => {
    const items = [offer({ id: 'a', stops: 0 }), offer({ id: 'b', operatingCarrier: 'B', stops: 1 }), offer({ id: 'c', operatingCarrier: 'C' }), offer({ id: 'd', operatingCarrier: null })].map((o) => run(o))
    expect(ids(applyFilters(items, { ...NO_FILTERS, airlines: ['B', 'C'] }))).toEqual(['b', 'c'])
    expect(ids(applyFilters(items, { ...NO_FILTERS, nonstopOnly: true }))).toEqual(['a'])
  })
  it('enforces the limits of the search', () => {
    const { query } = newDraft(TODAY)
    expect(filtersFor(query)).toEqual(NO_FILTERS)
    const items = [
      offer({ id: 'ok', operatingCarrier: 'Air Canada, ANA', stops: 0 }), offer({ id: 'airline', operatingCarrier: 'Air Canada', stops: 0 }),
      offer({ id: 'stops', operatingCarrier: 'ANA', stops: 1 }), offer({ id: 'cabin', operatingCarrier: 'ANA', stops: 0, cabin: 'first' }),
      offer({ id: 'program', operatingCarrier: 'ANA', stops: 0, programName: 'Korean Air SKYPASS' }),
    ].map((o) => run(o))
    expect(ids(applyFilters(items, filtersFor({ ...query, airlines: ['ANA'], nonstop: true, cabin: 'business', amexOnly: true })))).toEqual(['ok'])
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

describe('loadDraft', () => {
  const load = (value: unknown) => loadDraft({ getItem: () => JSON.stringify(value) }, TODAY)
  const draft = newDraft(TODAY)
  const filled = { ...draft, query: { ...draft.query, destination: 'HN', passengers: 4, startDate: '2027-01-20', endDate: '2027-01-21' } }
  it('keeps a half-filled search', () => expect(load(filled)).toEqual(filled))
  it('replaces dates that have passed and keeps the rest', () => {
    const old = { ...filled, query: { ...filled.query, startDate: '2027-01-09' } }
    expect(load(old).query).toEqual({ ...filled.query, startDate: draft.query.startDate, endDate: draft.query.endDate })
  })
  it('starts fresh when it is missing or corrupt', () => {
    for (const value of [null, { query: {} }]) expect(load(value)).toEqual(draft)
  })
})

describe('verdict and overall cost', () => {
  const verdict = (cash: number, o = offer(), pax = 1) => judge(run(o, {}, pax), pax, cash, 1.5)
  it.each([
    [118_000, 'good'], [117_900, 'fair'], [91_000, 'fair'], [90_900, 'cash'], [500, 'cash'],
  ])('%i cents of cash against 60,000 points and $10 tax is %s', (cash, kind) => expect(verdict(cash).kind).toBe(kind))
  it('scales the per-traveler cash price to the party', () => expect(verdict(118_000, offer(), 2)).toEqual(verdict(118_000)))
  it('gives no verdict on a flight that cannot be booked', () => {
    expect(verdict(118_000, offer({ departureDate: '2027-01-09' }))).toEqual({ kind: 'unknown', reason: 'this flight has left' })
    expect(verdict(118_000, offer({ seats: 0 }))).toEqual({ kind: 'unknown', reason: 'there are not enough seats' })
  })
  it('values miles already held, but charges no fee when nothing is transferred', () => {
    const item = run(offer({ programName: 'Delta SkyMiles' }), { programMiles: { delta: 60_000 } })
    expect(item.overallMinor).toBe(91_000)
    expect(judge(item, 1, 91_000, 1.5).kind).toBe('fair')
  })
  it('gives no verdict on missing facts', () => {
    expect(verdict(100_000, offer({ taxes: null })).kind).toBe('unknown')
    expect(verdict(100_000, offer({ programName: 'Korean Air' })).kind).toBe('unknown')
  })
  it('ranks high fees below a few more points', () => {
    const tax = (amountMinor: number, currency = 'USD') => ({ taxes: { amountMinor, currency, scope: 'total' as const } })
    const items = [offer({ id: 'cad', ...tax(1, 'CAD') }), offer({ id: 'fees', ...tax(80_000) }), offer({ id: 'cheap', milesPerPassenger: 70_000, ...tax(600) })].map((o) => run(o))
    expect(sortResults(items, 'overall').map((i) => i.offer.id)).toEqual(['cad', 'cheap', 'fees'])
    expect(run(offer({ id: 'x', ...tax(100, 'XTS') })).overallMinor).toBeNull()
    expect(items[2]!.overallMinor).toBe(105_600)
  })
})

describe('transfer checklist', () => {
  const now = new Date('2027-01-10T12:00:00Z')
  const steps = (o: Partial<AwardOffer>, prefs: Partial<Preferences> = {}) => transferChecklist(run(offer(o), prefs), 1, now).map((s) => s.text).join('\n')
  it('states the exact transfer, fee, leftover miles and seat age', () => {
    const text = steps({ programName: 'JetBlue TrueBlue', milesPerPassenger: 10_100, observedAt: '2027-01-07T12:00:00Z' })
    expect(text).toContain('last seen 3 days ago, so it may be gone')
    expect(text).toContain('12,750 points become 10,200 miles')
    expect(text).toContain('$7.65')
    expect(text).toContain('100 miles left over')
  })
  it('adds the middle step for Finnair', () => {
    const text = steps({ programName: 'Finnair Plus' })
    expect(text).toContain('Transfer 60,000 points to British Airways')
    expect(text).toMatch(/Move 60,000 Avios from British Airways.* to Finnair Plus/)
  })
  it('explains both steps through Marriott', () => {
    const text = steps({ programName: 'Alaska Mileage Plan', milesPerPassenger: 70_000 }, { programMiles: { alaska: 5_000 } })
    expect(text).toContain('Transfer 165,000 points to Marriott Bonvoy')
    expect(text).toContain('move 165,000 points to Alaska Mileage Plan. Check that you will get 65,000 miles. Send 60,000 at a time')
    expect(text).toContain('can take two weeks')
    expect(text).not.toContain('Avios')
  })
  it('explains both steps through KrisFlyer without Marriott terms', () => {
    const text = steps({ programName: 'Virgin Australia Velocity', milesPerPassenger: 12_500 })
    expect(text).toContain('Transfer 20,000 points to Singapore KrisFlyer')
    expect(text).toContain('move 19,375 points to Virgin Australia Velocity. Check that you will get 12,500 miles')
    expect(text).not.toMatch(/Marriott|two weeks|Avios/)
  })
  it('says not to transfer when miles already cover it', () =>
    expect(steps({}, { programMiles: { ana: 60_000 } })).toContain('do not transfer anything'))
  it('says to stop when the balance is too low', () =>
    expect(steps({}, { amexBalance: 10_000 })).toMatch(/^You are 50,000 Amex points short. Do not transfer/))
  it('is empty without an Amex price, or when the flight cannot be booked', () => {
    for (const change of [{ programName: 'Korean Air' }, { seats: 0 }, { departureDate: '2027-01-09' }]) expect(steps(change)).toBe('')
  })
})

describe('library', () => {
  const flight = (o = offer()) => ({ key: saveKey(o), offers: [o], note: '' })
  const [a, b] = [flight(), flight(offer({ flightNumber: 'EX2' }))]
  it('keeps a flight in one trip and drops empty trips', () => {
    let lib = saveFlight(saveFlight(EMPTY_LIBRARY, 'Japan', a, 2), 'Japan', b, 1)
    expect(lib.trips).toMatchObject([{ name: 'Japan', passengers: 2, flights: [{ key: a.key }, { key: b.key }] }])
    lib = saveFlight(lib, 'Spring', a, 1)
    expect(lib.trips.map((t) => [t.name, t.flights.length])).toEqual([['Japan', 1], ['Spring', 1]])
    expect(removeFlight(lib, b.key).trips.map((t) => t.name)).toEqual(['Spring'])
  })
  it('gives saved offers unique IDs, even from different imports', () => {
    const lib = saveFlight(saveFlight(EMPTY_LIBRARY, 'Japan', a, 1), 'Japan', b, 1)
    expect(new Set(lib.trips[0]!.flights.flatMap((f) => f.offers.map((o) => o.id))).size).toBe(2)
  })
  it('updates a saved flight from a newer import and keeps its note and other programs', () => {
    const delta = offer({ programName: 'Delta SkyMiles' })
    const lib = saveFlight(EMPTY_LIBRARY, 'Japan', { ...a, offers: [offer(), delta], note: 'aisle' }, 1)
    const [saved] = refreshTrips(lib, [offer({ milesPerPassenger: 55_000, observedAt: '2027-01-10T00:00:00Z' }), offer({ flightNumber: 'EX9' })]).trips[0]!.flights
    expect(saved!.note).toBe('aisle')
    expect(saved!.offers.map((o) => [o.programName, o.milesPerPassenger]).sort()).toEqual([['ANA Mileage Club', 55_000], ['Delta SkyMiles', 60_000]])
  })
  it('keeps everything else when one record is damaged', () => {
    const lib = setFare(saveFlight(saveFlight(EMPTY_LIBRARY, 'Japan', a, 1), 'Spring', b, 1), a.key, 12_300)
    const damaged = structuredClone(lib) as unknown as { fares: Record<string, unknown>; trips: { flights: { offers: object[] }[] }[] }
    damaged.fares.bad = 'lots'
    damaged.trips[0]!.flights[0]!.offers.push({ cabin: 'cargo' })
    damaged.trips.push({ flights: [{ offers: [{}] }] }, null as never)
    expect(loadLibrary({ getItem: () => JSON.stringify(damaged) })).toEqual(lib)
  })
  it('names a program saved as a short code, so a new import updates it', () => {
    const old = saveFlight(EMPTY_LIBRARY, 'Houston', { ...a, offers: [offer({ programName: 'alaska' })] }, 1)
    const lib = loadLibrary({ getItem: () => JSON.stringify(old) })
    const [saved] = refreshTrips(lib, [offer({ programName: 'Alaska Atmos Rewards', milesPerPassenger: 9_000 })]).trips[0]!.flights
    expect(saved!.offers.map((o) => [o.programName, o.milesPerPassenger])).toEqual([['Alaska Atmos Rewards', 9_000]])
  })
  it('remembers checklist steps', () => {
    const lib = setTick(setTick(EMPTY_LIBRARY, 'a', 'seats', true), 'a', 'transfer', true)
    expect(lib.ticks).toEqual({ a: ['seats', 'transfer'] })
    expect(setTick(setTick(lib, 'a', 'seats', false), 'a', 'transfer', false).ticks).toEqual({})
  })
  it('survives a round trip through storage and rejects unsafe links', () => {
    const lib = setFare(saveFlight(EMPTY_LIBRARY, 'Japan', a, 1), a.key, 12_300)
    expect(loadLibrary({ getItem: () => JSON.stringify(lib) })).toEqual(lib)
    const unsafe = JSON.stringify(lib).replace('"bookingUrl":null', '"bookingUrl":"javascript:alert(1)"')
    expect(unsafe).toContain('javascript')
    expect(loadLibrary({ getItem: () => unsafe }).trips).toEqual([])
    for (const bad of [null, 'null', '{}', '[]', '{"trips":5}']) expect(loadLibrary({ getItem: () => bad })).toEqual(EMPTY_LIBRARY)
  })
  it('identifies an incomplete flight the same way in every import', () =>
    expect(saveKey(offer({ id: 'x', flightNumber: null, observedAt: '2027-01-01T00:00:00Z' }))).toBe(saveKey(offer({ id: 'y', flightNumber: null }))))
})

it('keeps preferences saved before the points value existed', () => {
  const old = JSON.stringify({ ...DEFAULT_PREFS, amexBalance: 5, minCents: undefined })
  expect(loadPrefs({ getItem: () => old })).toEqual({ ...DEFAULT_PREFS, amexBalance: 5 })
})
