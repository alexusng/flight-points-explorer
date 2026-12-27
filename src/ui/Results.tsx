import { useState, type ReactNode } from 'react'
import { saveKey } from '../domain/flight'
import { MAX_PASSENGERS } from '../domain/search'
import { CABIN_LABELS, CABINS, type ImportResult } from '../domain/types'
import type { Library, UpdateLibrary } from '../library'
import type { Preferences } from '../preferences'
import { applyFilters, carriers, evaluate, groupByFlight, NO_FILTERS, sortResults, type Filters, type SortKey } from '../results'
import { FlightCard } from './FlightCard'
import { useFlightDialog } from './FlightDetails'
import { Check, Picker } from './Picker'

const PAGE_SIZE = 30
const SOURCE_LINKS: Record<string, string> = { 'seats.aero': 'https://seats.aero', roame: 'https://roame.travel' }
const SORTS: [SortKey, string][] = [['amex', 'Points'], ['overall', 'Overall'], ['miles', 'Miles'], ['fees', 'Fees'], ['date', 'Date']]

function Source({ name }: { name: string }) {
  const href = SOURCE_LINKS[name.toLowerCase()]
  return href ? <a href={href} target="_blank" rel="noreferrer">{name}</a> : name
}

const unique = (values: (string | null)[]) => [...new Set(values.filter((v) => v !== null))].sort()

export function Results({ result, passengers, prefs, library, storageFull, onLibrary, filters, onFilters, onPassengers, more }: {
  result: ImportResult
  passengers: number
  prefs: Preferences
  library: Library
  storageFull: boolean
  onLibrary: UpdateLibrary
  filters: Filters
  onFilters: (filters: Filters) => void
  onPassengers: (passengers: number) => void
  /** Controls for fetching the rest of a search. */
  more: ReactNode
}) {
  const [sort, setSort] = useState<SortKey>('amex')
  const [limit, setLimit] = useState(PAGE_SIZE)
  const { offers, warnings } = result

  const all = offers.map((offer) => evaluate(offer, passengers, prefs))
  const shown = applyFilters(all, filters)
  const groups = groupByFlight(sortResults(shown, sort))
  const { open, dialog } = useFlightDialog({ groups, offers, passengers, prefs, library, storageFull, onLibrary })
  const currencies = new Set(offers.flatMap((o) => o.taxes?.currency ?? []))
  const cabins = new Set(offers.map((o) => o.cabin))
  const onlyCabin = filters.cabin === 'all' && cabins.size === 1 ? offers[0]!.cabin : null
  const active = Object.entries(filters).filter(([key, value]) => Array.isArray(value) ? value.length > 0 : value !== NO_FILTERS[key as keyof Filters]).length
  const update = (change: Partial<Filters>) => {
    onFilters({ ...filters, ...change })
    setLimit(PAGE_SIZE)
  }

  return (
    <section aria-labelledby="results-title">
      <div className="flex items-end justify-between gap-3">
        <div className="min-w-0">
          <div role="status">
            <h2 id="results-title" tabIndex={-1} className="text-xl font-bold outline-none">
              {groups.length} {groups.length === 1 ? 'flight' : 'flights'} for {passengers} {passengers === 1 ? 'traveler' : 'travelers'}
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

      <p className="mt-4 mb-1 text-sm font-medium" id="sort-label">Sort by</p>
      <div role="group" aria-labelledby="sort-label" className="grid grid-cols-5 gap-1 rounded-xl border border-line bg-card p-1 sm:max-w-md">
        {SORTS.map(([key, label]) => (
          <button key={key} type="button" aria-pressed={sort === key} onClick={() => setSort(key)}
            className="min-h-11 rounded-lg text-sm font-medium aria-pressed:bg-accent aria-pressed:text-on-accent">
            {label}
          </button>
        ))}
      </div>
      <details className="mt-2">
        <summary className="py-2 text-sm font-medium text-accent">Filters{active > 0 && ` (${active} on)`}</summary>
        <div className="grid gap-3 pt-1 sm:grid-cols-3">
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
          <Check label="Amex partners only" checked={filters.transferableOnly} onChange={(transferableOnly) => update({ transferableOnly })} />
          {(prefs.amexBalance !== null || filters.affordableOnly) && (
            <Check label="Within my balance" checked={filters.affordableOnly} onChange={(affordableOnly) => update({ affordableOnly })} />
          )}
        </div>
      </details>
      {sort === 'overall' && (
        <p className="text-sm text-muted">
          Counts each point, and any miles you already have, at {prefs.minCents}¢ per Amex point, and adds all fees. Flights with unknown or non-US-dollar fees come last. Change the value in Settings.
        </p>
      )}
      {sort === 'fees' && currencies.size > 1 && (
        <p className="text-sm text-muted">Fees are in different currencies, so each currency is sorted on its own.</p>
      )}

      {groups.length === 0 && (
        <div className="panel mt-3">
          <p>No results match these filters.</p>
          <button type="button" className="btn mt-3" onClick={() => update(NO_FILTERS)}>Clear filters</button>
        </div>
      )}
      <ol className="mt-2 space-y-4">
        {groups.slice(0, limit).map((group, i) => (
          <FlightCard key={group[0]!.offer.id} group={group} passengers={passengers} onOpen={open}
            fare={library.fares[saveKey(group[0]!.offer)]} minCents={prefs.minCents}
            best={i === 0 && groups.length > 1 && sort === 'amex' && group[0]!.cost !== null && group[0]!.bookable} />
        ))}
      </ol>
      {groups.length > limit && (
        <button type="button" className="btn mt-4 w-full" onClick={() => setLimit(limit + PAGE_SIZE)}>
          Show more ({groups.length - limit} left)
        </button>
      )}
      {more}
      {dialog}
    </section>
  )
}
