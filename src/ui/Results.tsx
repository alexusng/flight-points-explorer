import { useState } from 'react'
import { formatDate } from '../domain/dates'
import { CABIN_LABELS, CABINS, type SearchResult } from '../domain/types'
import type { Preferences } from '../preferences'
import { applyFilters, evaluate, groupByFlight, NO_FILTERS, sortResults, type Filters, type SortKey } from '../results'
import { OptionRow } from './OptionRow'

const PAGE_SIZE = 30
const SOURCE_LINKS: Record<string, string> = { 'seats.aero': 'https://seats.aero', roame: 'https://roame.travel' }

function duration(minutes: number): string {
  return `${Math.floor(minutes / 60)}h ${minutes % 60}m`
}

function clock(local: string, departureDate: string): string {
  const days = Math.round((Date.parse(`${local.slice(0, 10)}T00:00Z`) - Date.parse(`${departureDate}T00:00Z`)) / 86_400_000)
  return local.slice(11) + (days ? ` (${days > 0 ? '+' : ''}${days}d)` : '')
}

export function Attribution({ source }: { source: string }) {
  const href = SOURCE_LINKS[source.toLowerCase()]
  return <>Award data: {href ? <a href={href} target="_blank" rel="noreferrer">{source}</a> : source}</>
}

export function Results({ result, passengers, prefs }: { result: SearchResult; passengers: number; prefs: Preferences }) {
  const [sort, setSort] = useState<SortKey>('amex')
  const [filters, setFilters] = useState<Filters>(NO_FILTERS)
  const [limit, setLimit] = useState(PAGE_SIZE)

  const demo = result.offers[0]?.provider === 'mock'
  const all = result.offers.map((offer) => evaluate(offer, passengers, prefs))
  const groups = groupByFlight(sortResults(applyFilters(all, filters), sort))
  const unique = (values: (string | null)[]) => [...new Set(values.filter((v) => v !== null))].sort()
  const sources = unique(result.offers.map((o) => o.sourceName))
  const programs = unique(result.offers.map((o) => o.programName))
  const airlines = unique(result.offers.map((o) => o.operatingCarrier))
  const currencies = new Set(result.offers.flatMap((o) => o.taxes?.currency ?? []))
  const update = (change: Partial<Filters>) => {
    setFilters({ ...filters, ...change })
    setLimit(PAGE_SIZE)
  }

  if (!result.offers.length) {
    return (
      <section className="panel" role="status">
        <h2 className="text-lg font-semibold">No award seats found</h2>
        <p className="mt-1 text-muted">Try a wider date range, another cabin, or a nearby airport.</p>
      </section>
    )
  }

  return (
    <section aria-labelledby="results-title">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <div role="status">
          <h2 id="results-title" className="text-xl font-semibold">
            {groups.length} {groups.length === 1 ? 'flight' : 'flights'} for {passengers} {passengers === 1 ? 'traveler' : 'travelers'}
          </h2>
        </div>
        <p className="text-sm text-muted">
          {demo ? <strong className="text-warn">DEMO: made-up flights and prices</strong>
            : sources.map((s, i) => <span key={s}>{i > 0 && ' · '}<Attribution source={s} /></span>)}
          {!demo && ' · Imported by you'}
        </p>
      </div>
      {result.warnings.map((w) => <p key={w} className="note mt-3">{w}</p>)}

      <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
        <label className="min-w-0"><span className="label">Sort by</span>
          <select className="field" value={sort} onChange={(e) => setSort(e.target.value as SortKey)}>
            <option value="amex">Fewest Amex points</option>
            <option value="miles">Fewest miles</option>
            <option value="fees">Lowest fees</option>
            <option value="date">Departure</option>
          </select>
        </label>
        <label className="min-w-0"><span className="label">Cabin</span>
          <select className="field" value={filters.cabin} onChange={(e) => update({ cabin: e.target.value as Filters['cabin'] })}>
            <option value="all">All</option>
            {CABINS.map((c) => <option key={c} value={c}>{CABIN_LABELS[c]}</option>)}
          </select>
        </label>
        <label className="min-w-0"><span className="label">Book with</span>
          <select className="field" value={filters.program} onChange={(e) => update({ program: e.target.value })}>
            <option value="all">All programs</option>
            {programs.map((p) => <option key={p}>{p}</option>)}
          </select>
        </label>
        <label className="min-w-0"><span className="label">Flown by</span>
          <select className="field" value={filters.airline} onChange={(e) => update({ airline: e.target.value })}>
            <option value="all">All airlines</option>
            {airlines.map((a) => <option key={a}>{a}</option>)}
          </select>
        </label>
      </div>
      <div className="mt-2 flex flex-wrap gap-x-6">
        <label className="flex min-h-11 items-center gap-2">
          <input type="checkbox" className="size-5 accent-accent" checked={filters.transferableOnly}
            onChange={(e) => update({ transferableOnly: e.target.checked })} />
          Amex partners only
        </label>
        {prefs.amexBalance !== null && (
          <label className="flex min-h-11 items-center gap-2">
            <input type="checkbox" className="size-5 accent-accent" checked={filters.affordableOnly}
              onChange={(e) => update({ affordableOnly: e.target.checked })} />
            Within my balance
          </label>
        )}
      </div>
      {sort === 'fees' && currencies.size > 1 && (
        <p className="text-sm text-muted">Fees are in different currencies, so each currency is sorted on its own.</p>
      )}

      {groups.length === 0 && (
        <div className="panel mt-3">
          <p>No results match these filters.</p>
          <button type="button" className="btn mt-3" onClick={() => update(NO_FILTERS)}>Clear filters</button>
        </div>
      )}
      <ol className="mt-3 space-y-3">
        {groups.slice(0, limit).map((group) => {
          const { offer } = group[0]!
          return (
            <li key={offer.id} className="overflow-hidden rounded-xl border border-line bg-card">
              <div className="flex flex-wrap items-baseline justify-between gap-x-4 px-4 pt-3 pb-2">
                <h3 className="text-lg font-semibold">
                  {offer.origin} → {offer.destination}
                  <span className="ml-2 text-base font-normal">{formatDate(offer.departureDate)}</span>
                </h3>
                <p className="text-sm font-medium">{CABIN_LABELS[offer.cabin]}</p>
                <p className="w-full text-sm text-muted">
                  {offer.operatingCarrier ? `Flown by ${offer.operatingCarrier}` : 'Airline unknown'}
                  {offer.flightNumber && ` ${offer.flightNumber}`}
                  {offer.departureAt && ` · Departs ${clock(offer.departureAt, offer.departureDate)}`}
                  {offer.arrivalAt && ` · Arrives ${clock(offer.arrivalAt, offer.departureDate)}`}
                  {!offer.departureAt && !offer.arrivalAt && ' · Times unknown'}
                  {offer.durationMinutes !== null && ` · ${duration(offer.durationMinutes)}`}
                  {offer.stops !== null && ` · ${offer.stops === 0 ? 'Nonstop' : `${offer.stops} stop${offer.stops > 1 ? 's' : ''}`}`}
                </p>
              </div>
              <ul>
                {group.map((item) => <OptionRow key={item.offer.id} item={item} passengers={passengers} />)}
              </ul>
            </li>
          )
        })}
      </ol>
      {groups.length > limit && (
        <button type="button" className="btn mt-4 w-full" onClick={() => setLimit(limit + PAGE_SIZE)}>
          Show more ({groups.length - limit} left)
        </button>
      )}
    </section>
  )
}
