import { useEffect, useState, useSyncExternalStore, type ReactNode } from 'react'
import { flushSync } from 'react-dom'
import { validateSearch, type FieldErrors } from '../domain/search'
import type { ImportResult, SearchQuery } from '../domain/types'
import { loadDraft, newDraft, saveDraft, type Draft } from '../draft'
import { mergeImports, parseImport } from '../import/parse'
import { buildPrompt, FOLLOW_UP_PROMPT } from '../import/prompt'
import { clearStoredData, DEFAULT_PREFS, IMPORT_KEY, loadPrefs, savePrefs, type Preferences } from '../preferences'
import { filtersFor, NO_FILTERS, type Filters } from '../results'
import { AskButtons } from './AskButtons'
import { ConnectorSetup } from './ConnectorSetup'
import { ImportPanel } from './ImportPanel'
import { Results } from './Results'
import { Check } from './Picker'
import { SearchForm } from './SearchForm'
import { Settings } from './Settings'

type Session = { imports: { text: string; at: string }[]; passengers: number; filters: Filters }

function restoreSession(): { result: ImportResult; session: Session } | null {
  try {
    const stored = JSON.parse(localStorage.getItem(IMPORT_KEY) ?? '') as Session
    const session = { ...stored, filters: { ...NO_FILTERS, ...stored.filters } }
    const results = session.imports.flatMap(({ text, at }) => {
      // Read as of now, so flights that have left since the import are flagged.
      const outcome = parseImport(text)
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
        <span className="grid size-7 shrink-0 place-items-center rounded-full bg-tint text-sm font-bold" aria-hidden="true">{number}</span>
        {title}
      </h2>
      {children}
    </li>
  )
}

export function App() {
  const settingsOpen = useHash() === '#settings'
  const [prefs, setPrefs] = useState(loadPrefs)
  const [saved, setSaved] = useState(restoreSession)
  const [draft, setDraft] = useState(loadDraft)
  const [errors, setErrors] = useState<FieldErrors>({})
  const [asked, setAsked] = useState(false)
  useTheme(prefs.theme)
  const { query, adding } = draft
  const searching = draft.searching || !saved

  const updatePrefs = (next: Preferences) => {
    setPrefs(next)
    savePrefs(next)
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

  const store = (result: ImportResult, session: Session) => {
    setSaved({ result, session })
    saveSession(session)
  }

  const showImport = (result: ImportResult, text: string, add: boolean, filters: Filters) => {
    const entry = { text, at: result.importedAt }
    // Rendered synchronously so the results heading exists before it is focused.
    flushSync(() => {
      if (add && saved) {
        store(mergeImports([saved.result, result]), { ...saved.session, imports: [...saved.session.imports, entry], filters })
      } else {
        store(mergeImports([result]), { imports: [entry], passengers: query.passengers, filters })
      }
      updateDraft({ searching: false, adding: false })
      setAsked(false)
    })
    window.scrollTo(0, 0)
    document.getElementById('results-title')?.focus({ preventScroll: true })
  }

  const newFilters = (): Filters => {
    const wanted = filtersFor(query)
    // One set of filters cannot describe two different searches, so show both in full.
    return adding && saved && JSON.stringify(wanted) !== JSON.stringify(saved.session.filters) ? NO_FILTERS : wanted
  }

  const clearAll = () => {
    clearStoredData()
    setPrefs(DEFAULT_PREFS)
    setSaved(null)
    setAsked(false)
    setDraft(newDraft())
  }

  return (
    <>
      <header className="bg-hero pt-[env(safe-area-inset-top)] text-white">
        <div className="mx-auto flex max-w-3xl items-center justify-between gap-3 px-4 py-4">
          <a href="#" className="text-lg font-bold tracking-tight whitespace-nowrap text-white sm:text-xl no-underline outline-offset-4 focus-visible:outline-white">Points Explorer</a>
          <div className="flex gap-2">
            {!settingsOpen && !searching && (
              <button type="button" className="btn-hero" onClick={() => updateDraft({ searching: true })}>New search</button>
            )}
            {!settingsOpen && searching && saved && (
              <button type="button" className="btn-hero" onClick={() => updateDraft({ searching: false })}>Results</button>
            )}
            <a href={settingsOpen ? '#' : '#settings'} className="btn-hero">{settingsOpen ? 'Done' : 'Settings'}</a>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-3xl px-4 pt-5 pb-[max(2rem,env(safe-area-inset-bottom))]">
        {settingsOpen ? <Settings prefs={prefs} onChange={updatePrefs} onClear={clearAll} />
          : saved && !searching ? (
            <>
              <h1 className="sr-only">Award flight results</h1>
              <Results
                key={saved.result.importedAt}
                result={saved.result}
                passengers={saved.session.passengers}
                prefs={prefs}
                filters={saved.session.filters}
                onFilters={(filters) => store(saved.result, { ...saved.session, filters })}
                onPassengers={(passengers) => {
                  updateDraft({ query: { ...query, passengers } })
                  store(saved.result, { ...saved.session, passengers })
                }}
                more={
                  <details className="panel mt-4">
                    <summary className="font-semibold">Get more results</summary>
                    <p className="mt-3 mb-3">
                      Send this follow-up in the <strong>same chat</strong>, then paste the new reply here. Repeats are skipped.
                    </p>
                    <AskButtons getPrompt={() => FOLLOW_UP_PROMPT} openAssistant={false} />
                    <div className="mt-4">
                      <ImportPanel ready={false} followUp onImport={(result, text) => showImport(result, text, true, saved.session.filters)} />
                    </div>
                    <p className="mt-2 text-sm text-muted">
                      You can also start a new search for other dates, cabins or airlines, and add it to these.
                    </p>
                  </details>
                }
              />
            </>
          ) : (
            <>
              <h1 className="text-2xl font-bold tracking-tight">What will the flight cost in Amex points?</h1>
              <ol className="mt-4 space-y-4">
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
                </Step>
                <Step number={3} title="Compare the results">
                  {saved && (
                    <div className="mb-2">
                      <Check label={`Add to my current results (${saved.result.offers.length})`} checked={adding} onChange={(next) => updateDraft({ adding: next })} />
                    </div>
                  )}
                  <ImportPanel ready={asked} onImport={(result, text) => showImport(result, text, adding, newFilters())} />
                </Step>
              </ol>
            </>
          )}
      </main>
    </>
  )
}
