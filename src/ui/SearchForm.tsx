import type { ReactNode } from 'react'
import { AIRPORTS } from '../domain/airports'
import { addDays, todayLocal } from '../domain/dates'
import { HORIZON_DAYS, MAX_PASSENGERS, type FieldErrors } from '../domain/search'
import { CABIN_LABELS, CABINS, type SearchQuery } from '../domain/types'

type Props = {
  query: SearchQuery
  errors: FieldErrors
  onChange: (query: SearchQuery) => void
  onSubmit: () => void
  children: ReactNode
}

export function SearchForm({ query, errors, onChange, onSubmit, children }: Props) {
  const today = todayLocal()
  const last = addDays(today, HORIZON_DAYS)
  const update = (change: Partial<SearchQuery>) => onChange({ ...query, ...change })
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
  const airport = (name: 'origin' | 'destination') => (
    <input
      {...control(name)}
      value={query[name]}
      list="airports"
      placeholder="ABC"
      autoComplete="off"
      autoCapitalize="characters"
      spellCheck={false}
      maxLength={3}
      onChange={(e) => update({ [name]: e.target.value.toUpperCase() })}
    />
  )

  return (
    <form
      noValidate
      className="panel"
      onSubmit={(e) => {
        e.preventDefault()
        onSubmit()
      }}
    >
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-6">
        {field('origin', 'From', airport('origin'))}
        {field('destination', 'To', airport('destination'))}
        {field('startDate', 'Earliest departure',
          <input {...control('startDate')} type="date" min={today} max={last} value={query.startDate}
            onChange={(e) => update({ startDate: e.target.value })} />)}
        {field('endDate', 'Latest departure',
          <input {...control('endDate')} type="date" min={query.startDate || today} max={last} value={query.endDate}
            onChange={(e) => update({ endDate: e.target.value })} />)}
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
      <div className="mt-4 flex flex-wrap items-center gap-3">
        {children}
        <p className="text-sm text-muted">One way, up to {HORIZON_DAYS} days from today on this device.</p>
      </div>
    </form>
  )
}
