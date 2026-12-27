import { describe, expect, it } from 'vitest'
import { airportName, findAirports } from '../src/domain/airports'
import { formatTime } from '../src/domain/dates'

const codes = (text: string) => findAirports(text, 20).map((a) => a.code)

describe('findAirports', () => {
  it.each([
    ['hous', ['IAH', 'HOU']], ['dallas', ['DFW', 'DAL']], ['london', ['LHR', 'LGW']], ['Sao Paulo', ['GRU']], ['zürich', ['ZRH']], ['saigon', ['SGN']], ['bali', ['DPS']], ['st louis', ['STL']],
  ])('finds %s', (text, want) => expect(codes(text)).toEqual(want))
  it('puts an exact code first, then names that start with the text', () => {
    expect(codes('san').slice(0, 2)).toEqual(['SAN', 'SAT'])
    expect(codes('new york')).toEqual(['JFK', 'LGA', 'EWR'])
  })
  it('matches the start of words only, and nothing for blank text', () => {
    expect(codes('ouston')).toEqual([])
    expect(codes('  ')).toEqual([])
  })
  it('lists each code once', () => {
    const all = 'abcdefghijklmnopqrstuvwxyz'.split('').flatMap((letter) => findAirports(letter, 999))
    const byCode = new Map(all.map((a) => [a.code, a.name]))
    for (const { code, name } of all) expect(name).toBe(byCode.get(code))
    for (const [code, name] of byCode) expect(airportName(code)).toBe(name)
  })
})

it.each([['00:05', '12:05 AM'], ['09:30', '9:30 AM'], ['12:00', '12:00 PM'], ['14:29', '2:29 PM'], ['23:59', '11:59 PM']])('shows %s as %s', (from, to) =>
  expect(formatTime(`2027-02-08T${from}`)).toBe(to))
