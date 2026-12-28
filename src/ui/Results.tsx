import { useMemo, useState, type ReactNode } from 'react'
import { formatDate } from '../domain/dates'
import { saveKey } from '../domain/flight'
import { MAX_PASSENGERS } from '../domain/search'
import { CABIN_LABELS, CABINS, type ImportResult } from '../domain/types'
import { hubTripKey, hubTrips, legOf, MAX_WAIT_HOURS, type HubSearch } from '../hubTrips'
import type { Library, UpdateLibrary } from '../library'
import { findPartner } from '../points/partners'
import { RATES_DATE } from '../points/usd'
import type { Preferences } from '../preferences'
import { bestPair, isReturn, missingDirections, type Route } from '../roundTrip'
import { applyFilters, carriers, evaluate, NO_FILTERS, pricesByDay, sortFlights, type Filters, type SortKey } from '../results'
import { DayPrices } from './DayPrices'
import { FlightCard } from './FlightCard'
import { useFlightDialog } from './FlightDetails'
import { HubTrips } from './HubTrips'
import { Check, Picker } from './Picker'
import { RoundTripPanel } from './RoundTripPanel'
import { useWide } from './useWide'

const PAGE_SIZE = 30
const SOURCE_LINKS: Record<string, string> = { 'seats.aero': 'https://seats.aero', roame: 'https://roame.travel' }
const SORTS: [SortKey, string][] = [['amex', 'Points'], ['overall', 'Overall'], ['miles', 'Miles'], ['fees', 'Fees'], ['date', 'Date']]

function Source({ name }: { name: string }) {
  const href = SOURCE_LINKS[name.toLowerCase()]
  return href ? <a href={href} target="_blank" rel="noreferrer">{name}</a> : name
}

type Direction = 'out' | 'back'

const unique = (values: (string | null)[]) => [...new Set(values.filter((v) => v !== null))].sort()

export function Results({ result, passengers, prefs, library, storageFull, onLibrary, route, hubSearch, filters, onFilters, onPassengers, onTryHubs, more }: {
  result: ImportResult
  passengers: number
  prefs: Preferences
  library: Library
  storageFull: boolean
  onLibrary: UpdateLibrary
  /** Set for a round trip, which is shown as an outbound list and a return list. */
  route: Route | null
  /** Set when some results are halves of trips through a hub. */
  hubSearch: HubSearch | null
  filters: Filters
  onFilters: (filters: Filters) => void
  onPassengers: (passengers: number) => void
  /** Opens the hub search. Null when the search was limited to certain programs. */
  onTryHubs: (() => void) | null
  /** Controls for fetching the rest of a search. */
  more: ReactNode
}) {
  const [sort, setSort] = useState<SortKey>('amex')
  const [descending, setDescending] = useState(false)
  const [limit, setLimit] = useState(PAGE_SIZE)
  const [direction, setDirection] = useState<Direction>('out')
  /** The one day to show in each direction, or null for all of them. */
  const [days, setDays] = useState<Record<Direction, string | null>>({ out: null, back: null })
  const wide = useWide()
  const [maxWait, setMaxWait] = useState(MAX_WAIT_HOURS)
  /** What the user chose for the round trip, by saveKey or hubTripKey. */
  const [picks, setPicks] = useState<Record<Direction, string | null>>({ out: null, back: null })
  const { offers, warnings } = result

  const shown = useMemo(
    () => applyFilters(offers.map((offer) => evaluate(offer, passengers, prefs)), filters),
    [offers, passengers, prefs, filters])
  // Half a trip must not be listed, or priced, as if it went all the way.
  const whole = useMemo(() => shown.filter(({ offer }) => !legOf(offer, hubSearch)), [shown, hubSearch])
  const wholeOffers = offers.filter((offer) => !legOf(offer, hubSearch))
  const groups = sortFlights(whole, sort, descending)
  const by = sort === 'overall' ? 'overall' : 'amex'
  const throughHubs = useMemo(() => {
    return hubSearch && hubTrips(shown, hubSearch, by, passengers, prefs, maxWait)
  }, [shown, hubSearch, by, passengers, prefs, maxWait])
  const hubCount = throughHubs ? throughHubs.out.length + throughHubs.back.length : 0
  const pair = useMemo(() => {
    if (!route) return null
    const candidates = (d: Direction) => [
      ...whole.filter(({ offer }) => isReturn(offer, route) === (d === 'back')).map((item) => ({ key: saveKey(item.offer), journey: [item] })),
      ...(throughHubs?.[d] ?? []).map((trip) => ({ key: hubTripKey(trip), journey: [trip.first, trip.second] })),
    ].filter(({ key }) => !picks[d] || key === picks[d]).map(({ journey }) => journey)
    return bestPair(candidates('out'), candidates('back'), by, passengers, prefs)
  }, [whole, throughHubs, route, picks, by, passengers, prefs])
  const byDirection = {
    out: groups.filter((g) => !route || !isReturn(g[0]!.offer, route)),
    back: groups.filter((g) => route && isReturn(g[0]!.offer, route)),
  }
  const inDirection = route ? byDirection[direction] : groups
  const dayPrices = pricesByDay(inDirection)
  // A filter can remove every flight on the chosen day. Show the other days instead of an empty list.
  const day = dayPrices.some(({ date, flights }) => flights > 0 && date === days[direction]) ? days[direction] : null
  const listed = day ? inDirection.filter((g) => g[0]!.offer.departureDate === day) : inDirection
  const missing = wholeOffers.length ? missingDirections(wholeOffers, route) : []
  const canPair = route && (['out', 'back'] as const).every((d) => offers.some((offer) => {
    const leg = legOf(offer, hubSearch)
    return leg ? leg.direction === d : isReturn(offer, route) === (d === 'back')
  }))
  const programs = unique(wholeOffers.map((o) => o.programName))
  const thin = !hubSearch && (programs.length === 1 ? `Only ${programs[0]} came back for this route.`
    : programs.every((name) => findPartner(name)?.via !== null) ? 'None of these programs takes Amex points directly.' : null)
  const { open, dialog } = useFlightDialog({ groups: sortFlights(shown, sort), offers, passengers, prefs, library, storageFull, onLibrary })
  const currencies = new Set(offers.flatMap((o) => o.taxes?.currency ?? []))
  const cabins = new Set(offers.map((o) => o.cabin))
  const onlyCabin = filters.cabin === 'all' && cabins.size === 1 && !hubSearch ? offers[0]!.cabin : null
  const active = Object.entries(filters).filter(([key, value]) => Array.isArray(value) ? value.length > 0 : value !== NO_FILTERS[key as keyof Filters]).length
  const orderLabel = sort === 'date' ? (descending ? 'Latest first' : 'Earliest first') : descending ? 'Highest first' : 'Lowest first'
  const update = (change: Partial<Filters>) => {
    onFilters({ ...filters, ...change })
    setLimit(PAGE_SIZE)
  }

  const filterCount = active > 0 && ` (${active} on)`
  const filterControls = (
    <>
        <div className="grid gap-3 pt-1 sm:grid-cols-3 lg:grid-cols-1">
          <Picker label="Airlines" any="Any airline" options={unique(offers.flatMap(carriers))}
            chosen={filters.airlines} onChange={(airlines) => update({ airlines })} />
          <Picker label="Book with" any="Any program" options={unique(offers.map((o) => o.programName))}
            chosen={filters.programs} onChange={(programs) => update({ programs })} />
          <label className="min-w-0">
            <span className="label">Cabin</span>
            <select className="field" value={filters.cabin} onChange={(e) => update({ cabin: e.target.value as Filters['cabin'] })}>
              <option value="all">Any cabin</option>
              {CABINS.filter((c) => cabins.has(c) || c === filters.cabin).map((c) => <option key={c} value={c}>{CABIN_LABELS[c]}</option>)}
            </select>
          </label>
        </div>
        <div className="flex flex-wrap gap-x-6 pt-1">
          <Check label="Nonstop only" checked={filters.nonstopOnly} onChange={(nonstopOnly) => update({ nonstopOnly })} />
          <Check label="Bookable with Amex points" checked={filters.transferableOnly} onChange={(transferableOnly) => update({ transferableOnly })} />
          {(prefs.amexBalance !== null || filters.affordableOnly) && (
            <Check label="Within my balance" checked={filters.affordableOnly} onChange={(affordableOnly) => update({ affordableOnly })} />
          )}
        </div>
    </>
  )

  return (
    <section aria-labelledby="results-title">
      <div className="flex items-end justify-between gap-3">
        <div className="min-w-0">
          <div role="status">
            <h2 id="results-title" tabIndex={-1} className="text-2xl font-semibold tracking-tight outline-none">
              {wholeOffers.length || !throughHubs
                ? `${groups.length} ${groups.length === 1 ? 'flight' : 'flights'}`
                : `${hubCount} ${hubCount === 1 ? 'trip' : 'trips'} through a hub`} for {passengers} {passengers === 1 ? 'traveler' : 'travelers'}
            </h2>
          </div>
          <p className="text-sm text-muted">
            {shown.length < offers.length && `${shown.length} of `}{offers.length} {offers.length === 1 ? 'price' : 'prices'} · Award data: {unique(offers.map((o) => o.sourceName)).map((s, i) => <span key={s}>{i > 0 && ', '}<Source name={s} /></span>)}
          </p>
        </div>
        <label className="shrink-0 text-sm font-medium sm:flex sm:items-center sm:gap-2">
          <span className="mb-1 block sm:mb-0">Travelers</span>
          <select className="field w-20" value={passengers} onChange={(e) => onPassengers(Number(e.target.value))}>
            {Array.from({ length: MAX_PASSENGERS }, (_, i) => <option key={i} value={i + 1}>{i + 1}</option>)}
          </select>
        </label>
      </div>
      {warnings.map((w) => <p key={w} className="note mt-3">{w}</p>)}
      {onlyCabin && (
        <p className="note mt-3">
          Only {CABIN_LABELS[onlyCabin].toLowerCase()} came back. Other cabins may be missing. Use Get more results below, or start a new search for one cabin and add it to these.
        </p>
      )}

      {missing.map((d) => (
        <p key={d} className="note mt-3">
          No {d === 'out' ? 'outbound' : 'return'} flights came back. Use Get more results below to ask for them.
        </p>
      ))}
      {thin && onTryHubs && (
        <div className="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-xl bg-tint px-4 py-3">
          <p className="text-sm">{thin} Two separate tickets through a hub may give you more choice.</p>
          <button type="button" className="btn" onClick={onTryHubs}>See hub options</button>
        </div>
      )}
      {canPair && (
        <RoundTripPanel pair={pair} byOverall={sort === 'overall'} passengers={passengers} onOpen={open}
          picked={{ out: picks.out !== null, back: picks.back !== null }} onReset={(d) => setPicks({ ...picks, [d]: null })} />
      )}
      {hubSearch && throughHubs && (
        <HubTrips trips={throughHubs} search={hubSearch} passengers={passengers} maxWait={maxWait} onMaxWait={setMaxWait} onOpen={open}
          picks={picks} onPick={canPair ? (d, key) => setPicks({ ...picks, [d]: key }) : null} />
      )}
      <div className="mt-5 lg:grid lg:grid-cols-[14rem_minmax(0,1fr)] lg:items-start lg:gap-8">
        <aside aria-label="Sort and filter" className="mb-4 lg:sticky lg:top-3 lg:-m-1 lg:max-h-[calc(100dvh-1.5rem)] lg:overflow-y-auto lg:p-1">
          <div className="flex items-center justify-between gap-3">
            <p className="text-sm font-medium" id="sort-label">Sort by</p>
            <button type="button" className="min-h-11 text-sm font-medium text-accent" onClick={() => setDescending(!descending)}
              aria-label={`${orderLabel}. Reverse the order`}>
              {orderLabel} <span aria-hidden="true">{descending ? '↓' : '↑'}</span>
            </button>
          </div>
          <div role="group" aria-labelledby="sort-label" className="segments grid-cols-5 lg:grid-cols-1 lg:[&>button]:px-3 lg:[&>button]:text-left">
            {SORTS.map(([key, label]) => (
              <button key={key} type="button" aria-pressed={sort === key} onClick={() => {
                  setSort(key)
                  if (key !== sort) setDescending(false)
                }}>
                {label}
              </button>
            ))}
          </div>
          {wide ? (
            <div className="mt-5">
              <h3 className="mb-2 text-sm font-medium">Filters{filterCount}</h3>
              {filterControls}
            </div>
          ) : (
            <details className="mt-2">
              <summary className="py-2 text-sm font-medium text-accent">Filters{filterCount}</summary>
              {filterControls}
            </details>
          )}
        </aside>
        <section aria-label="Flights" className="min-w-0">
          {route && wholeOffers.length > 0 && (
            <div role="group" aria-label="Direction" className="segments grid-cols-2">
              {(['out', 'back'] as const).map((d) => (
                <button key={d} type="button" aria-pressed={direction === d}
                  onClick={() => {
                    setDirection(d)
                    setLimit(PAGE_SIZE)
                  }}>
                  {d === 'out' ? `Out to ${route.destination}` : `Back to ${route.origin}`} ({byDirection[d].length})
                </button>
              ))}
            </div>
          )}
          {sort === 'overall' && (
            <p className="text-sm text-muted">
              Counts each point, and any miles you already have, at {prefs.minCents}¢ per Amex point, and adds all fees. Fees in other currencies are converted at rates from {formatDate(RATES_DATE)}. Flights with unknown fees come last. Change the value in Settings.
            </p>
          )}
          {sort === 'fees' && currencies.size > 1 && (
            <p className="text-sm text-muted">Fees are in different currencies, so each currency is sorted on its own.</p>
          )}

          {listed.length === 0 && shown.length < offers.length && whole.length < wholeOffers.length && (
            <div className="panel mt-3">
              <p>No results match these filters.</p>
              <button type="button" className="btn mt-3" onClick={() => update(NO_FILTERS)}>Clear filters</button>
            </div>
          )}
          {dayPrices.length > 1 && (
            <DayPrices days={dayPrices} chosen={day}
              onChoose={(date) => {
                setDays({ ...days, [direction]: date })
                setLimit(PAGE_SIZE)
              }} />
          )}
          <ol className="mt-3 space-y-3">
            {listed.slice(0, limit).map((group, i) => (
              <FlightCard key={group[0]!.offer.id} group={group} passengers={passengers} onOpen={open}
                fare={library.fares[saveKey(group[0]!.offer)]} minCents={prefs.minCents}
                best={i === 0 && !day && listed.length > 1 && sort === 'amex' && !descending && group[0]!.cost !== null && group[0]!.bookable}
                action={canPair && (
                  <Check label={direction === 'out' ? 'Use for my outbound' : 'Use for my return'} checked={picks[direction] === saveKey(group[0]!.offer)}
                    onChange={(on) => setPicks({ ...picks, [direction]: on ? saveKey(group[0]!.offer) : null })} />
                )} />
            ))}
          </ol>
          {listed.length > limit && (
            <button type="button" className="btn mt-4 w-full" onClick={() => setLimit(limit + PAGE_SIZE)}>
              Show more ({listed.length - limit} left)
            </button>
          )}
          {more}
        </section>
      </div>
      {dialog}
    </section>
  )
}
