import { useEffect, useState, useSyncExternalStore, type ReactNode } from 'react'
import { flushSync } from 'react-dom'
import { validateSearch, type FieldErrors } from '../domain/search'
import type { ImportResult, SearchQuery } from '../domain/types'
import { loadDraft, newDraft, saveDraft, type Draft } from '../draft'
import { EMPTY_LIBRARY, loadLibrary, refreshTrips, saveLibrary, type UpdateLibrary } from '../library'
import { legOf, mergeSearches, type HubSearch } from '../hubTrips'
import { mergeImports, parseImport } from '../import/parse'
import { buildFollowUp, buildPrompt } from '../import/prompt'
import { clearStoredData, DEFAULT_PREFS, IMPORT_KEY, LIBRARY_KEY, loadPrefs, savePrefs, type Preferences } from '../preferences'
import { filtersFor, NO_FILTERS, type Filters } from '../results'
import { missingDirections, routeFor, type Route } from '../roundTrip'
import { AskButtons } from './AskButtons'
import { ConnectorSetup } from './ConnectorSetup'
import { FlightPath, Plane, TabIcon } from './icons'
import { HubPanel } from './HubPanel'
import { ImportPanel } from './ImportPanel'
import { Results } from './Results'
import { Check } from './Picker'
import { SearchForm } from './SearchForm'
import { Settings } from './Settings'
import { StorageWarning } from './StorageWarning'
import { Trips } from './Trips'
import { useUpdateReady } from './update'

type Session = { imports: { text: string; at: string }[]; passengers: number; filters: Filters; route: Route | null; hubSearch: HubSearch | null; query?: SearchQuery }

function restoreSession(): { result: ImportResult; session: Session } | null {
  try {
    const stored = JSON.parse(localStorage.getItem(IMPORT_KEY) ?? '') as Session
    const session: Session = { ...stored, route: stored.route ?? null, hubSearch: stored.hubSearch ?? null, filters: { ...NO_FILTERS, ...stored.filters } }
    const results = session.imports.flatMap(({ text, at }) => {
      // Read as of now, so flights that have left since the import are flagged.
      const outcome = parseImport(text, new Date(), new Date(at))
      if (!outcome.ok) return []
      return [{ ...outcome.result, importedAt: at, offers: outcome.result.offers.map((o) => ({ ...o, importedAt: at })) }]
    })
    return results.length ? { result: mergeImports(results), session } : null
  } catch {
    return null
  }
}

function saveSession(session: Session) {
  try {
    localStorage.setItem(IMPORT_KEY, JSON.stringify(session))
  } catch {
    // Results still show; they just won't survive a reload.
  }
}

function useHash(): string {
  return useSyncExternalStore(
    (notify) => {
      window.addEventListener('hashchange', notify)
      return () => window.removeEventListener('hashchange', notify)
    },
    () => location.hash,
  )
}

function useTheme(theme: Preferences['theme']) {
  useEffect(() => {
    const dark = matchMedia('(prefers-color-scheme: dark)')
    const apply = () => {
      document.documentElement.dataset.theme = theme === 'system' ? (dark.matches ? 'dark' : 'light') : theme
    }
    apply()
    dark.addEventListener('change', apply)
    return () => dark.removeEventListener('change', apply)
  }, [theme])
}

function Step({ number, title, children }: { number: number; title: string; children: ReactNode }) {
  return (
    <li className="panel">
      <h2 className="mb-3 flex items-center gap-3 text-lg font-semibold">
        <span className="grid size-7 shrink-0 place-items-center rounded-full bg-ink text-sm font-semibold text-card" aria-hidden="true">{number}</span>
        {title}
      </h2>
      {children}
    </li>
  )
}

export function App() {
  const hash = useHash()
  const updateReady = useUpdateReady()
  const [prefs, setPrefs] = useState(loadPrefs)
  const [saved, setSaved] = useState(restoreSession)
  const [draft, setDraft] = useState(loadDraft)
  const [library, setLibrary] = useState(loadLibrary)
  const [storageFull, setStorageFull] = useState(false)
  const [errors, setErrors] = useState<FieldErrors>({})
  const [asked, setAsked] = useState(false)
  useTheme(prefs.theme)
  const [hubsOpen, setHubsOpen] = useState(false)
  const { query, adding } = draft
  // A fresh start has no hash, so it returns to whichever of search and results was open last.
  const view = hash === '#settings' || hash === '#trips' ? hash
    : saved && (hash === '#results' || (hash !== '#search' && !draft.searching)) ? '#results' : '#search'

  const updatePrefs = (next: Preferences) => {
    setPrefs(next)
    savePrefs(next)
  }

  // Gives the first screen its own address, so Back returns to it.
  useEffect(() => {
    if (!location.hash) history.replaceState(null, '', view)
  }, [view])

  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key === LIBRARY_KEY || e.key === null) setLibrary(loadLibrary())
    }
    window.addEventListener('storage', onStorage)
    return () => window.removeEventListener('storage', onStorage)
  }, [])

  const updateLibrary: UpdateLibrary = (change) => {
    // After a failed save, the only complete copy is the one on screen.
    const next = change(storageFull ? library : loadLibrary())
    setLibrary(next)
    setStorageFull(!saveLibrary(next))
  }

  const updateDraft = (change: Partial<Draft>) => {
    const next = { ...draft, ...change }
    setDraft(next)
    saveDraft(next)
  }

  const changeQuery = (next: SearchQuery) => {
    updateDraft({ query: next })
    setErrors({})
    setAsked(false)
  }

  const getPrompt = (): string | null => {
    const outcome = validateSearch(query)
    if (!outcome.ok) {
      setErrors(outcome.errors)
      const first = Object.keys(outcome.errors)[0]
      if (first) document.getElementById(first)?.focus()
      return null
    }
    setErrors({})
    return buildPrompt(outcome.query)
  }

  const getFollowUp = () => {
    const route = saved?.session.route
    const whole = saved?.result.offers.filter((offer) => !legOf(offer, saved.session.hubSearch)) ?? []
    if (!route || !whole.length) return buildFollowUp()
    return buildFollowUp(missingDirections(whole, route)
      .map((d) => (d === 'out' ? route : { origin: route.destination, destination: route.origin })))
  }

  const store = (result: ImportResult, session: Session) => {
    setSaved({ result, session })
    saveSession(session)
  }

  const showImport = (result: ImportResult, text: string, add: boolean, filters: Filters, route: Route | null) => {
    const entry = { text, at: result.importedAt }
    const legs = result.offers.filter((offer) => legOf(offer, draft.hubSearch))
    const before = add ? saved?.session.hubSearch ?? null : null
    const hubSearch = draft.hubSearch && legs.length ? mergeSearches(before, draft.hubSearch) : before
    // The hub search has its own cabin, which a filter from the first search would hide.
    if (filters.cabin !== 'all' && legs.some((offer) => offer.cabin !== filters.cabin)) filters = { ...filters, cabin: 'all' }
    location.hash = '#results'
    // Rendered synchronously so the results heading exists before it is focused.
    flushSync(() => {
      if (add && saved) {
        store(mergeImports([saved.result, result]), { ...saved.session, imports: [...saved.session.imports, entry], filters, route, hubSearch })
      } else {
        store(mergeImports([result]), { imports: [entry], passengers: query.passengers, filters, route, hubSearch, query })
      }
      if (library.trips.length) updateLibrary((current) => refreshTrips(current, result.offers))
      updateDraft({ searching: false, adding: false })
      setAsked(false)
      setHubsOpen(false)
    })
    window.scrollTo(0, 0)
    document.getElementById('results-title')?.focus({ preventScroll: true })
  }

  const newFilters = (): Filters => {
    const wanted = filtersFor(query)
    // One set of filters cannot describe two different searches, so show both in full.
    return adding && saved && JSON.stringify(wanted) !== JSON.stringify(saved.session.filters) ? NO_FILTERS : wanted
  }

  const newRoute = (): Route | null => {
    const route = routeFor(query)
    // Results from two different trips cannot be split into one outbound and one return.
    return adding && saved && JSON.stringify(route) !== JSON.stringify(saved.session.route) ? null : route
  }

  const clearAll = () => {
    clearStoredData()
    setPrefs(DEFAULT_PREFS)
    setSaved(null)
    setAsked(false)
    setDraft(newDraft())
    setLibrary(EMPTY_LIBRARY)
    setStorageFull(false)
  }

  const savedCount = library.trips.reduce((sum, trip) => sum + trip.flights.length, 0)
  const tabs: { href: string; label: string; searching?: boolean }[] = [
    { href: '#search', label: 'Search', searching: true },
    ...(saved ? [{ href: '#results', label: 'Results', searching: false }] : []),
    { href: '#trips', label: savedCount ? `Trips (${savedCount})` : 'Trips' },
    { href: '#settings', label: 'Settings' },
  ]

  return (
    <>
      <header className="relative bg-hero pt-[env(safe-area-inset-top)] text-white">
        {view === '#search' && <div className="absolute inset-0 overflow-hidden"><FlightPath /></div>}
        <div className="relative mx-auto max-w-6xl px-4">
          <div className="flex h-16 items-center justify-between gap-6">
            <p className="flex items-center gap-2 text-lg font-semibold tracking-tight">
              <Plane className="size-6 rotate-45 text-spark" />Points Explorer
            </p>
            <nav aria-label="Main" className="fixed inset-x-0 bottom-0 z-20 flex border-t border-line bg-card px-2 pb-[env(safe-area-inset-bottom)] sm:static sm:gap-1 sm:border-0 sm:bg-transparent sm:p-0">
              {tabs.map(({ href, label, searching }) => (
                <a key={href} href={href} aria-current={view === href ? 'page' : undefined}
                  onClick={() => searching !== undefined && updateDraft({ searching })}
                  className="flex min-h-14 flex-1 flex-col items-center justify-center gap-0.5 text-xs font-medium whitespace-nowrap text-muted no-underline aria-[current=page]:text-accent sm:min-h-11 sm:flex-none sm:rounded-xl sm:px-4 sm:text-base sm:text-white/75 sm:outline-white sm:hover:text-white sm:aria-[current=page]:bg-white/12 sm:aria-[current=page]:text-white">
                  <TabIcon tab={href} />{label}
                </a>
              ))}
            </nav>
          </div>
          {view === '#search' && (
            <div className="pt-8 pb-24 sm:pt-14 sm:pb-32">
              <h1 className="max-w-[13ch] text-4xl leading-[1.05] font-semibold tracking-tight text-balance sm:text-5xl">What will the flight cost in Amex points?</h1>
              <p className="mt-4 max-w-[34ch] text-white/80">Compare ways to book it, ranked by the points you would really spend.</p>
            </div>
          )}
        </div>
      </header>

      <main className={`relative mx-auto max-w-6xl px-4 pb-[calc(6rem+env(safe-area-inset-bottom))] sm:pb-12 ${view === '#search' ? '-mt-16 sm:-mt-20' : 'pt-6'}`}>
        {updateReady && (
          <div role="status" className="note mb-4 flex flex-wrap items-center justify-between gap-3">
            A new version is ready.
            <button type="button" className="btn" onClick={() => location.reload()}>Update now</button>
          </div>
        )}
        {storageFull && <div className="mb-4"><StorageWarning /></div>}
        {view === '#settings' ? <Settings prefs={prefs} onChange={updatePrefs} onClear={clearAll} />
          : view === '#trips' ? <Trips library={library} prefs={prefs} storageFull={storageFull} onLibrary={updateLibrary} />
          : view === '#results' && saved ? (
            <>
              <h1 className="sr-only">Award flight results</h1>
              <Results
                key={saved.result.importedAt}
                result={saved.result}
                passengers={saved.session.passengers}
                prefs={prefs}
                library={library}
                storageFull={storageFull}
                onLibrary={updateLibrary}
                route={saved.session.route}
                hubSearch={saved.session.hubSearch}
                filters={saved.session.filters}
                onFilters={(filters) => store(saved.result, { ...saved.session, filters })}
                onPassengers={(passengers) => {
                  updateDraft({ query: { ...query, passengers } })
                  store(saved.result, { ...saved.session, passengers })
                }}
                onTryHubs={saved.session.query?.programs.length ? null : () => {
                  flushSync(() => setHubsOpen(true))
                  const summary = document.querySelector<HTMLElement>('#hubs > summary')
                  summary?.scrollIntoView({ block: 'start' })
                  summary?.focus({ preventScroll: true })
                }}
                more={<>
                  <details id="hubs" className="panel mt-4 scroll-mt-4" open={hubsOpen} onToggle={(e) => setHubsOpen(e.currentTarget.open)}>
                    <summary className="font-semibold">Try nearby hubs</summary>
                    {hubsOpen && (
                      <section aria-label="Try nearby hubs">
                        <HubPanel query={{ ...(saved.session.query ?? query), passengers: saved.session.passengers }} onAsked={(hubSearch) => updateDraft({ hubSearch })} />
                        <div className="mt-4">
                          <ImportPanel ready={false} onImport={(result, text) => showImport(result, text, true, saved.session.filters, saved.session.route)} />
                        </div>
                      </section>
                    )}
                  </details>
                  <details className="panel mt-4">
                    <summary className="font-semibold">Get more results</summary>
                    <p className="mt-3 mb-3">
                      Send this follow-up in the <strong>same chat</strong>, then paste the new reply here. Repeats are skipped.
                    </p>
                    <AskButtons getPrompt={getFollowUp} openAssistant={false} />
                    <div className="mt-4">
                      <ImportPanel ready={false} followUp onImport={(result, text) => showImport(result, text, true, saved.session.filters, saved.session.route)} />
                    </div>
                    <p className="mt-2 text-sm text-muted">
                      You can also start a new search for other dates, cabins or airlines, and add it to these.
                    </p>
                  </details>
                </>}
              />
            </>
          ) : (
            <>
              <ol className="grid items-start gap-4 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)] lg:grid-rows-[auto_1fr] lg:[&>li:first-child]:row-span-2">
                <Step number={1} title="Choose your trip">
                  <SearchForm query={query} errors={errors} onChange={changeQuery} onSubmit={() => document.getElementById('ask')?.querySelector('a')?.focus()} />
                </Step>
                <Step number={2} title="Ask your assistant">
                  <p className="mb-3">
                    Paste the prompt into an assistant that has the{' '}
                    <a href="https://seats.aero/mcp" target="_blank" rel="noreferrer">Seats.aero connector</a>, then copy its whole reply.
                  </p>
                  <details className="mb-3">
                    <summary className="py-2 text-sm font-medium text-accent">First time? Connect Seats.aero</summary>
                    <div className="mt-1 text-sm"><ConnectorSetup /></div>
                  </details>
                  <div id="ask">
                    <AskButtons key={JSON.stringify(query)} getPrompt={getPrompt} openAssistant onAsked={() => setAsked(true)} />
                  </div>
                  <details className="mt-3" open={hubsOpen} onToggle={(e) => setHubsOpen(e.currentTarget.open)}>
                    <summary className="py-2 text-sm font-medium text-accent">Few results or one airline? Try nearby hubs</summary>
                    {hubsOpen && (
                      <section aria-label="Try nearby hubs">
                        <HubPanel key={`${query.origin}${query.destination}${query.cabin}`} query={query}
                          onAsked={(hubSearch) => {
                            updateDraft({ hubSearch })
                            setAsked(true)
                          }} />
                      </section>
                    )}
                  </details>
                </Step>
                <Step number={3} title="Compare the results">
                  {saved && (
                    <div className="mb-2">
                      <Check label={`Add to my current results (${saved.result.offers.length})`} checked={adding} onChange={(next) => updateDraft({ adding: next })} />
                    </div>
                  )}
                  <ImportPanel ready={asked} onImport={(result, text) => showImport(result, text, adding, newFilters(), newRoute())} />
                </Step>
              </ol>
            </>
          )}
      </main>
    </>
  )
}
