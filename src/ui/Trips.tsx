import type { ReactNode } from 'react'
import { formatDate } from '../domain/dates'
import { formatMoney } from '../domain/money'
import { MAX_PASSENGERS } from '../domain/search'
import { CABIN_LABELS } from '../domain/types'
import { removeFlight, updateTrip, type Library, type Trip, type UpdateLibrary } from '../library'
import { judge, VERDICT_LABELS } from '../points/verdict'
import type { Preferences } from '../preferences'
import { evaluate, sortResults, type Evaluated } from '../results'
import { FlightCard, formatDuration, formatStops } from './FlightCard'
import { confirmRemoval, useFlightDialog } from './FlightDetails'

type Column = { key: string; group: Evaluated[]; note: string }

function Compare({ columns, trip, library, prefs }: { columns: Column[]; trip: Trip; library: Library; prefs: Preferences }) {
  const best = (values: (number | null | undefined)[]) => Math.min(...values.map((v) => v ?? Infinity))
  const first = columns.map((c) => c.group[0]!).filter((i) => i.bookable)
  const lowPoints = best(first.map((i) => i.cost?.incremental.amexPoints))
  const lowOverall = best(first.map((i) => i.overallMinor))
  const cell = (text: string, win = false) => <span className={win ? 'font-bold text-accent' : ''}>{text}{win && ' ✓'}</span>
  const rows: [string, (item: Evaluated, column: Column) => ReactNode][] = [
    ['Book with', (i) => i.offer.programName],
    ['Amex points', (i) => i.cost ? cell(i.cost.incremental.amexPoints.toLocaleString('en-US'), i.bookable && i.cost.incremental.amexPoints === lowPoints) : 'None'],
    ['Overall cost', (i) => i.overallMinor === null ? 'Unknown' : cell(formatMoney(i.overallMinor, 'USD'), i.bookable && i.overallMinor === lowOverall)],
    ['Verdict', (i, c) => {
      const fare = library.fares[c.key]
      const verdict = fare ? judge(i, trip.passengers, fare, prefs.minCents) : null
      return !verdict ? 'Add a cash price' : verdict.kind === 'unknown' ? 'Unknown' : `${VERDICT_LABELS[verdict.kind]} (${verdict.cents.toFixed(1)}¢)`
    }],
    ['Seats', (i) => i.seatCheck === 'too_few' ? 'Not enough' : !i.bookable ? 'Flight has left' : i.offer.seats ?? 'Unknown'],
    ['Cabin', (i) => CABIN_LABELS[i.offer.cabin]],
    ['Time', (i) => i.offer.durationMinutes === null ? 'Unknown' : formatDuration(i.offer.durationMinutes)],
    ['Stops', (i) => i.offer.stops === null ? 'Unknown' : formatStops(i.offer.stops)],
  ]
  return (
    <div className="overflow-x-auto rounded-2xl border border-line bg-card" tabIndex={0} role="region" aria-label={`Compare flights for ${trip.name}`}>
      <table className="w-full text-left text-sm">
        <thead>
          <tr>
            <td className="p-3" />
            {columns.map(({ key, group: [item] }) => (
              <th key={key} scope="col" className="min-w-36 p-3 align-top font-semibold">
                {item!.offer.origin} → {item!.offer.destination}
                <span className="block font-normal text-muted">{formatDate(item!.offer.departureDate)}</span>
                {item!.offer.flightNumber && <span className="block font-normal text-muted">{item!.offer.flightNumber}</span>}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map(([label, render]) => (
            <tr key={label} className="border-t border-line">
              <th scope="row" className="p-3 font-medium whitespace-nowrap text-muted">{label}</th>
              {columns.map((column) => <td key={column.key} className="p-3 tabular-nums">{render(column.group[0]!, column)}</td>)}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

function TripBoard({ trip, library, prefs, storageFull, onLibrary }: {
  trip: Trip
  library: Library
  prefs: Preferences
  storageFull: boolean
  onLibrary: UpdateLibrary
}) {
  const columns: Column[] = trip.flights.map(({ key, offers, note }) => ({
    key, note, group: sortResults(offers.map((offer) => evaluate(offer, trip.passengers, prefs)), 'overall'),
  }))
  const { open, dialog } = useFlightDialog({
    groups: columns.map((c) => c.group), offers: trip.flights.flatMap((f) => f.offers), passengers: trip.passengers, prefs, library, storageFull, onLibrary,
  })
  const update = (change: (trip: Trip) => Trip) => onLibrary((current) => updateTrip(current, trip.name, change))

  return (
    <section className="space-y-4">
      <div className="flex items-end justify-between gap-3">
        <h2 className="min-w-0 text-xl font-bold break-words">{trip.name}</h2>
        <label className="shrink-0 text-sm font-medium">
          <span className="mb-1 block">Travelers</span>
          <select className="field w-20" value={trip.passengers} onChange={(e) => update((t) => ({ ...t, passengers: Number(e.target.value) }))}>
            {Array.from({ length: MAX_PASSENGERS }, (_, i) => <option key={i} value={i + 1}>{i + 1}</option>)}
          </select>
        </label>
      </div>
      {columns.length > 1 && <Compare columns={columns} trip={trip} library={library} prefs={prefs} />}
      <ul className="space-y-4">
        {columns.map(({ key, group, note }) => (
          <FlightCard key={key} group={group} passengers={trip.passengers} fare={library.fares[key]} minCents={prefs.minCents} onOpen={open}>
            <div className="border-t border-line px-4 py-3">
              <label>
                <span className="label">Note</span>
                <input className="field" value={note} maxLength={300}
                  onChange={(e) => update((t) => ({ ...t, flights: t.flights.map((f) => (f.key === key ? { ...f, note: e.target.value } : f)) }))} />
              </label>
              <button type="button" className="mt-2 min-h-11 text-sm font-medium text-bad" 
                onClick={() => confirmRemoval(library, key) && onLibrary((current) => removeFlight(current, key))}>
                Remove from trip
              </button>
            </div>
          </FlightCard>
        ))}
      </ul>
      {dialog}
    </section>
  )
}

export function Trips({ library, prefs, storageFull, onLibrary }: {
  library: Library
  prefs: Preferences
  storageFull: boolean
  onLibrary: UpdateLibrary
}) {
  return (
    <>
      <h1 className="mb-4 text-3xl font-semibold tracking-tight">Trips</h1>
      {library.trips.length === 0
        ? <p className="panel">Nothing saved yet. Open a flight in your results and save it to a trip to compare it here.</p>
        : (
          <div className="space-y-10">
            {library.trips.map((trip) => <TripBoard key={trip.name} trip={trip} library={library} prefs={prefs} storageFull={storageFull} onLibrary={onLibrary} />)}
          </div>
        )}
    </>
  )
}
