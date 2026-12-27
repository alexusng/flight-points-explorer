import { useState } from 'react'
import type { SearchResult } from '../domain/types'
import { MAX_IMPORT_CHARS, parseImport } from '../providers/manual'

export function ImportPanel({ prompt, onImport }: {
  prompt: { text: string; copied: boolean } | null
  onImport: (result: SearchResult, text: string) => void
}) {
  const [text, setText] = useState('')
  const [errors, setErrors] = useState<string[]>([])

  const submit = (value: string) => {
    const outcome = parseImport(value)
    if (!outcome.ok) return setErrors(outcome.errors)
    setErrors([])
    setText('')
    onImport(outcome.result, value)
  }

  return (
    <section className="panel" aria-labelledby="import-title">
      {prompt && (
        <div className="mb-5" role="status">
          <p className="font-medium">
            {prompt.copied ? 'Prompt copied.' : 'Copy this prompt.'} Send it to an assistant that has the{' '}
            <a href="https://seats.aero/mcp" target="_blank" rel="noreferrer">Seats.aero connector</a>, then paste its reply below.
          </p>
          <details className="mt-2" open={!prompt.copied}>
            <summary className="py-2 text-sm">Show prompt</summary>
            <textarea className="field font-mono text-sm" rows={8} readOnly value={prompt.text} aria-label="Search prompt" />
          </details>
        </div>
      )}
      <h2 id="import-title" className="text-lg font-semibold">Import results</h2>
      <label className="label mt-2" htmlFor="import-text">Paste the assistant’s reply, or JSON you wrote yourself</label>
      <textarea
        id="import-text"
        className="field font-mono text-sm"
        rows={5}
        value={text}
        aria-invalid={errors.length ? true : undefined}
        aria-describedby={errors.length ? 'import-errors' : undefined}
        onChange={(e) => setText(e.target.value)}
      />
      {errors.length > 0 && (
        <div id="import-errors" role="alert" className="mt-2 text-sm text-bad">
          <p className="font-medium">Nothing was imported.</p>
          <ul className="list-disc pl-5">{errors.map((e) => <li key={e} className="break-words">{e}</li>)}</ul>
        </div>
      )}
      <div className="mt-3 flex flex-wrap items-center gap-3">
        <button type="button" className="btn-main" disabled={!text.trim()} onClick={() => submit(text)}>Import</button>
        <label className="btn relative focus-within:outline-3 focus-within:outline-accent">
          Choose file
          <input
            type="file"
            accept="application/json,.json"
            className="absolute inset-0 w-full cursor-pointer opacity-0"
            onChange={async (e) => {
              const input = e.target
              const file = input.files?.[0]
              if (!file) return
              if (file.size > MAX_IMPORT_CHARS) setErrors(['File is too large (limit 1 MB).'])
              else submit(await file.text())
              input.value = ''
            }}
          />
        </label>
        <a className="py-2 text-sm" href="./example-awards.json" download>Example file</a>
      </div>
      <p className="mt-3 text-sm text-muted">Imports stay in this tab and are gone when you close it.</p>
    </section>
  )
}
