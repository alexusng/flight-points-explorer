import type { ReactNode } from 'react'
import { AIRLINES } from '../domain/airlines'
import { AIRPORTS, airportName } from '../domain/airports'
import { addDays, todayLocal } from '../domain/dates'
import { HORIZON_DAYS, MAX_FLEX_DAYS, MAX_PASSENGERS, type FieldErrors } from '../domain/search'
import { CABIN_LABELS, CABINS, type SearchQuery } from '../domain/types'
import { PARTNERS } from '../points/partners'
import { DateRange } from './DateRange'
import { Check, Picker } from './Picker'

type Props = {
  query: SearchQuery
  errors: FieldErrors
  onChange: (query: SearchQuery) => void
  onSubmit: () => void
}

const PROGRAMS = PARTNERS.map((p) => p.name)

export function SearchForm({ query, errors, onChange, onSubmit }: Props) {
  const today = todayLocal()
  const last = addDays(today, HORIZON_DAYS)
  const update = (change: Partial<SearchQuery>) => onChange({ ...query, ...change })
  const active = Number(query.airlines.length > 0) + Number(query.programs.length > 0 || query.amexOnly) + Number(query.nonstop) + Number(query.flexDays > 0)
  const control = (name: keyof SearchQuery) => ({
    id: name,
    className: 'field',
    'aria-invalid': errors[name] ? true : undefined,
    'aria-describedby': errors[name] ? `${name}-error` : undefined,
  })
  const field = (name: keyof SearchQuery, label: string, input: ReactNode) => (
    <div className="min-w-0">
      <label className="label" htmlFor={name}>{label}</label>
      {input}
      {errors[name] && <p id={`${name}-error`} className="mt-1 text-sm text-bad">{errors[name]}</p>}
    </div>
  )
  const airport = (name: 'origin' | 'destination', label: string) => (
    <div className="min-w-0">
      {field(name, label,
        <input
          {...control(name)}
          className="field h-16 text-2xl font-semibold sm:text-3xl tracking-tight placeholder:font-normal placeholder:text-muted/60"
          value={query[name]}
          list="airports"
          placeholder="Code"
          autoComplete="off"
          autoCapitalize="characters"
          spellCheck={false}
          maxLength={3}
          onChange={(e) => update({ [name]: e.target.value.toUpperCase() })}
        />)}
      {!errors[name] && <p className="mt-1 h-5 truncate text-sm text-muted">{airportName(query[name])}</p>}
    </div>
  )

  return (
    <form
      noValidate
      aria-label="Trip"
      onSubmit={(e) => {
        e.preventDefault()
        onSubmit()
      }}
    >
      <div className="grid grid-cols-[1fr_auto_1fr] gap-2">
        {airport('origin', 'From')}
        <button type="button" aria-label="Swap airports" className="btn mt-8.5 size-12 rounded-full px-0"
          onClick={() => update({ origin: query.destination, destination: query.origin })}>
          <svg viewBox="0 0 20 20" className="size-5" aria-hidden="true">
            <path d="M3 7h13l-4-4M17 13H4l4 4" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </button>
        {airport('destination', 'To')}
      </div>
      <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="col-span-2">
          <DateRange id="startDate" min={today} max={last} start={query.startDate} end={query.endDate} flexDays={query.flexDays}
            error={errors.startDate ?? errors.endDate} onChange={({ start, end }) => update({ startDate: start, endDate: end })} />
        </div>
        {field('cabin', 'Cabin',
          <select {...control('cabin')} value={query.cabin}
            onChange={(e) => update({ cabin: e.target.value as SearchQuery['cabin'] })}>
            <option value="any">Any cabin</option>
            {CABINS.map((c) => <option key={c} value={c}>{CABIN_LABELS[c]}</option>)}
          </select>)}
        {field('passengers', 'Travelers',
          <select {...control('passengers')} value={query.passengers}
            onChange={(e) => update({ passengers: Number(e.target.value) })}>
            {Array.from({ length: MAX_PASSENGERS }, (_, i) => <option key={i} value={i + 1}>{i + 1}</option>)}
          </select>)}
      </div>
      <datalist id="airports">
        {AIRPORTS.map(([code, name]) => <option key={code} value={code}>{name}</option>)}
      </datalist>
      <details className="mt-3">
        <summary className="py-2 text-sm font-medium text-accent">More options{active > 0 && ` (${active} on)`}</summary>
        <div className="grid gap-3 pt-1 sm:grid-cols-2">
          <Picker label="Airlines" any="Any airline" options={AIRLINES} chosen={query.airlines} onChange={(airlines) => update({ airlines })} />
          <Picker label="Book with" any="Any program" options={PROGRAMS} chosen={query.programs} onChange={(programs) => update({ programs })} />
        </div>
        <label className="mt-3 block sm:w-1/2 sm:pr-1.5">
          <span className="label">Flexible dates</span>
          <select className="field" value={query.flexDays} onChange={(e) => update({ flexDays: Number(e.target.value) })}>
            <option value={0}>Only my dates</option>
            {Array.from({ length: MAX_FLEX_DAYS }, (_, i) => <option key={i} value={i + 1}>Up to {i + 1} day{i > 0 && 's'} either way</option>)}
          </select>
        </label>
        <div className="flex flex-wrap gap-x-6 pt-1">
          <Check label="Nonstop only" checked={query.nonstop} onChange={(nonstop) => update({ nonstop })} />
          {!query.programs.length && (
            <Check label="Bookable with Amex points" checked={query.amexOnly} onChange={(amexOnly) => update({ amexOnly })} />
          )}
        </div>
      </details>
      <p className="mt-2 text-sm text-muted">Both dates must be within {HORIZON_DAYS} days of today.</p>
      <button type="submit" hidden />
    </form>
  )
}
