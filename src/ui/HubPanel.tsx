import { useState } from 'react'
import { airportLabel, hubsFor, MAX_HUBS } from '../domain/hubs'
import { validateSearch } from '../domain/search'
import { CABIN_LABELS, CABINS, type Cabin, type SearchQuery } from '../domain/types'
import { MAX_WAIT_HOURS, MIN_WAIT_HOURS, type HubSearch } from '../hubTrips'
import { buildHubPrompt } from '../import/prompt'
import { AskButtons } from './AskButtons'
import { Picker } from './Picker'

/** Asks for two separate tickets that meet at a hub, for routes that few programs cover. */
export function HubPanel({ query, onAsked }: { query: SearchQuery; onAsked: (search: HubSearch) => void }) {
  const { suggested, options } = hubsFor(query.origin, query.destination)
  const [hubs, setHubs] = useState(suggested)
  const [cabin, setCabin] = useState<Cabin>(query.cabin === 'any' ? 'economy' : query.cabin)
  const [error, setError] = useState<string | null>(null)

  const getPrompt = (): string | null => {
    const outcome = validateSearch(query)
    const problem = !outcome.ok ? Object.values(outcome.errors)[0] : hubs.length ? null : 'Choose at least one hub'
    setError(problem ?? null)
    if (!outcome.ok || problem) return null
    const { origin, destination, endDate } = outcome.query
    onAsked({ origin, destination, hubs, returning: endDate !== '' })
    return buildHubPrompt({ ...outcome.query, cabin }, hubs)
  }

  return (
    <>
      <p className="mt-2 mb-3 text-sm">
        Looks for two separate tickets that meet at a hub, {MIN_WAIT_HOURS} to {MAX_WAIT_HOURS} hours apart, and adds up the total. It only looks for programs you can reach with Amex points.
      </p>
      <div className="mb-4 grid gap-3 sm:grid-cols-2">
        <Picker label="Hubs" any="Choose a hub" options={hubs.length < MAX_HUBS ? options.map(airportLabel) : []} chosen={hubs.map(airportLabel)}
          onChange={(labels) => setHubs([...new Set([...hubs, ...options])].filter((code) => labels.includes(airportLabel(code))))} />
        <label className="min-w-0">
          <span className="label">Hub flights cabin</span>
          <select className="field" value={cabin} onChange={(e) => setCabin(e.target.value as Cabin)}>
            {CABINS.map((c) => <option key={c} value={c}>{CABIN_LABELS[c]}</option>)}
          </select>
        </label>
      </div>
      <AskButtons key={`${hubs.join()}${cabin}`} getPrompt={getPrompt} openAssistant />
      {error && <p role="alert" className="mt-2 text-sm text-bad">{error}. Change it in Search.</p>}
    </>
  )
}
