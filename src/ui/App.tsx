import { useEffect, useState, useSyncExternalStore, type ReactNode } from 'react'
import { flushSync } from 'react-dom'
import { addDays, todayLocal } from '../domain/dates'
import { validateSearch, type FieldErrors } from '../domain/search'
import type { ImportResult, SearchQuery } from '../domain/types'
import { mergeImports, parseImport } from '../import/parse'
import { buildPrompt, FOLLOW_UP_PROMPT } from '../import/prompt'
import { clearStoredData, DEFAULT_PREFS, IMPORT_KEY, loadPrefs, savePrefs, type Preferences } from '../preferences'
import { AskButtons } from './AskButtons'
import { ImportPanel } from './ImportPanel'
import { Results } from './Results'
import { Check } from './Picker'
import { SearchForm } from './SearchForm'
import { Settings } from './Settings'

type Session = { imports: { text: string; at: string }[]; passengers: number }

function initialQuery(): SearchQuery {
  const today = todayLocal()
  return {
    origin: 'ORD', destination: '', startDate: addDays(today, 14), endDate: addDays(today, 28), cabin: 'any', passengers: 1,
    airlines: [], programs: [], amexOnly: false, nonstop: false,
  }
}

function restoreSession(): { result: ImportResult; session: Session } | null {
  try {
    const session = JSON.parse(sessionStorage.getItem(IMPORT_KEY) ?? '') as Session
    const results = session.imports.flatMap(({ text, at }) => {
      const outcome = parseImport(text, new Date(at))
      return outcome.ok ? [outcome.result] : []
    })
    return results.length ? { result: mergeImports(results), session } : null
  } catch {
    return null
  }
}

function saveSession(session: Session) {
  try {
    sessionStorage.setItem(IMPORT_KEY, JSON.stringify(session))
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
  const [searching, setSearching] = useState(!saved)
  const [query, setQuery] = useState<SearchQuery>(() => ({ ...initialQuery(), passengers: saved?.session.passengers ?? 1 }))
  const [errors, setErrors] = useState<FieldErrors>({})
  const [asked, setAsked] = useState(false)
  const [adding, setAdding] = useState(false)
  useTheme(prefs.theme)

  const updatePrefs = (next: Preferences) => {
    setPrefs(next)
    savePrefs(next)
  }

  const changeQuery = (next: SearchQuery) => {
    setQuery(next)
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

  const showImport = (result: ImportResult, text: string, add: boolean) => {
    const entry = { text, at: result.importedAt }
    // Rendered synchronously so the results heading exists before it is focused.
    flushSync(() => {
      if (add && saved) {
        store(mergeImports([saved.result, result]), { ...saved.session, imports: [...saved.session.imports, entry] })
      } else {
        store(mergeImports([result]), { imports: [entry], passengers: query.passengers })
      }
      setSearching(false)
      setAsked(false)
      setAdding(false)
    })
    window.scrollTo(0, 0)
    document.getElementById('results-title')?.focus({ preventScroll: true })
  }

  const clearAll = () => {
    clearStoredData()
    setPrefs(DEFAULT_PREFS)
    setSaved(null)
    setAsked(false)
    setQuery(initialQuery())
    setSearching(true)
  }

  return (
    <>
      <header className="bg-hero pt-[env(safe-area-inset-top)] text-white">
        <div className="mx-auto flex max-w-3xl items-center justify-between gap-3 px-4 py-4">
          <a href="#" className="text-lg font-bold tracking-tight whitespace-nowrap text-white sm:text-xl no-underline outline-offset-4 focus-visible:outline-white">Points Explorer</a>
          <div className="flex gap-2">
            {!settingsOpen && !searching && (
              <button type="button" className="btn-hero" onClick={() => setSearching(true)}>New search</button>
            )}
            {!settingsOpen && searching && saved && (
              <button type="button" className="btn-hero" onClick={() => setSearching(false)}>Results</button>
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
                onPassengers={(passengers) => {
                  setQuery({ ...query, passengers })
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
                      <ImportPanel ready={false} onImport={(result, text) => showImport(result, text, true)} />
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
                  <div id="ask">
                    <AskButtons key={JSON.stringify(query)} getPrompt={getPrompt} openAssistant onAsked={() => setAsked(true)} />
                  </div>
                </Step>
                <Step number={3} title="Compare the results">
                  {saved && saved.result.offers.length > 0 && (
                    <div className="mb-2">
                      <Check label={`Add to my current results (${saved.result.offers.length})`} checked={adding} onChange={setAdding} />
                    </div>
                  )}
                  <ImportPanel ready={asked} onImport={(result, text) => showImport(result, text, adding)} />
                </Step>
              </ol>
            </>
          )}
      </main>
    </>
  )
}
