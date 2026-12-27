import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { addDays, todayLocal } from '../domain/dates'
import { validateSearch, type FieldErrors } from '../domain/search'
import type { SearchQuery, SearchResult } from '../domain/types'
import { clearStoredData, DEFAULT_PREFS, IMPORT_KEY, loadPrefs, savePrefs, type Preferences } from '../preferences'
import { parseImport } from '../providers/manual'
import { mockProvider } from '../providers/mock'
import { buildPrompt } from '../providers/prompt'
import { ImportPanel } from './ImportPanel'
import { Results } from './Results'
import { SearchForm } from './SearchForm'
import { Settings } from './Settings'

type Mode = 'demo' | 'mine'
type DemoState = { status: 'idle' | 'loading' | 'error' } | { status: 'done'; result: SearchResult }

function initialQuery(): SearchQuery {
  const today = todayLocal()
  return { origin: 'ORD', destination: '', startDate: addDays(today, 14), endDate: addDays(today, 28), cabin: 'any', passengers: 1 }
}

function restoreImport(): SearchResult | null {
  try {
    const saved = JSON.parse(sessionStorage.getItem(IMPORT_KEY) ?? '') as { text: string; at: string }
    const outcome = parseImport(saved.text, new Date(saved.at))
    return outcome.ok ? outcome.result : null
  } catch {
    return null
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

export function App() {
  const settingsOpen = useHash() === '#settings'
  const [prefs, setPrefs] = useState(loadPrefs)
  const [query, setQuery] = useState(initialQuery)
  const [errors, setErrors] = useState<FieldErrors>({})
  const [imported, setImported] = useState(restoreImport)
  const [mode, setMode] = useState<Mode>(imported ? 'mine' : 'demo')
  const [demo, setDemo] = useState<DemoState>({ status: 'idle' })
  const [prompt, setPrompt] = useState<{ text: string; copied: boolean } | null>(null)
  const request = useRef<AbortController | null>(null)
  useTheme(prefs.theme)

  const updatePrefs = (next: Preferences) => {
    setPrefs(next)
    savePrefs(next)
  }

  const cancel = () => {
    request.current?.abort()
    setDemo({ status: 'idle' })
  }

  const searchDemo = async (valid: SearchQuery) => {
    request.current?.abort()
    const controller = new AbortController()
    request.current = controller
    setDemo({ status: 'loading' })
    try {
      const result = await mockProvider.search(valid, controller.signal)
      setDemo({ status: 'done', result })
    } catch {
      if (!controller.signal.aborted) setDemo({ status: 'error' })
    }
  }

  const copyPrompt = async (valid: SearchQuery) => {
    const text = buildPrompt(valid)
    const copied = await navigator.clipboard.writeText(text).then(() => true, () => false)
    setPrompt({ text, copied })
  }

  const submit = () => {
    const outcome = validateSearch(query)
    if (!outcome.ok) {
      setErrors(outcome.errors)
      const first = Object.keys(outcome.errors)[0]
      if (first) document.getElementById(first)?.focus()
      return
    }
    setErrors({})
    setQuery(outcome.query)
    void (mode === 'demo' ? searchDemo(outcome.query) : copyPrompt(outcome.query))
  }

  const importResult = (result: SearchResult, text: string) => {
    setImported(result)
    try {
      sessionStorage.setItem(IMPORT_KEY, JSON.stringify({ text, at: result.retrievedAt }))
    } catch {
      // Results still show; they just won't survive a reload.
    }
  }

  const clearAll = () => {
    clearStoredData()
    cancel()
    setPrefs(DEFAULT_PREFS)
    setImported(null)
    setPrompt(null)
    setMode('demo')
  }

  return (
    <div className="mx-auto max-w-5xl px-4 pt-[max(1rem,env(safe-area-inset-top))] pb-[max(2rem,env(safe-area-inset-bottom))]">
      <header className="mb-4 flex items-center justify-between">
        <a href="#" className="text-xl font-bold tracking-tight text-ink no-underline">Points Explorer</a>
        <a href={settingsOpen ? '#' : '#settings'} className="btn text-ink no-underline">{settingsOpen ? 'Back to search' : 'Settings'}</a>
      </header>

      <main>
        {settingsOpen ? <Settings prefs={prefs} onChange={updatePrefs} onClear={clearAll} /> : (
          <div className="space-y-4">
            <h1 className="sr-only">Search award flights</h1>
            {!prefs.onboarded && (
              <section className="panel" aria-label="Welcome">
                <p>
                  See what an award flight costs in Amex points. <strong>Demo</strong> uses made-up flights so you can look around.
                  For real ones, choose <strong>My results</strong>. Award seats go quickly, so always check with the airline before you transfer.
                </p>
                <button type="button" className="btn mt-3" onClick={() => updatePrefs({ ...prefs, onboarded: true })}>Got it</button>
              </section>
            )}
            <div role="group" aria-label="Data source" className="grid grid-cols-2 gap-1 rounded-xl border border-line bg-card p-1 sm:max-w-sm">
              {(['demo', 'mine'] as const).map((m) => (
                <button key={m} type="button" aria-pressed={mode === m} onClick={() => setMode(m)}
                  className="min-h-11 rounded-lg font-medium aria-pressed:bg-accent aria-pressed:text-on-accent">
                  {m === 'demo' ? 'Demo' : 'My results'}
                </button>
              ))}
            </div>
            <SearchForm query={query} errors={errors} onChange={setQuery} onSubmit={submit}>
              {mode === 'mine' ? <button className="btn-main">Copy search prompt</button>
                : demo.status === 'loading' ? <button key="cancel" type="button" className="btn" onClick={cancel}>Cancel</button>
                : <button key="search" className="btn-main">Search demo flights</button>}
            </SearchForm>

            {mode === 'mine' ? (
              <>
                <ImportPanel prompt={prompt} onImport={importResult} />
                {imported && <Results key={imported.retrievedAt} result={imported} passengers={query.passengers} prefs={prefs} />}
              </>
            ) : (
              <>
                {demo.status === 'loading' && <p role="status" className="panel">Searching…</p>}
                {demo.status === 'error' && <p role="alert" className="panel text-bad">The search failed. Try again.</p>}
                {demo.status === 'done' && (
                  <Results key={demo.result.retrievedAt} result={demo.result} passengers={query.passengers} prefs={prefs} />
                )}
              </>
            )}
          </div>
        )}
      </main>
    </div>
  )
}
