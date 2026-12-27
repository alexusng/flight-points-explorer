import { useState } from 'react'
import type { ImportResult } from '../domain/types'
import { MAX_IMPORT_CHARS, parseImport } from '../import/parse'

export function ImportPanel({ ready, onImport }: {
  ready: boolean
  onImport: (result: ImportResult, text: string) => void
}) {
  const [text, setText] = useState('')
  const [errors, setErrors] = useState<string[]>([])
  const [byHand, setByHand] = useState(false)

  const submit = (value: string) => {
    const outcome = parseImport(value)
    if (outcome.ok) return onImport(outcome.result, value)
    setErrors(outcome.errors)
  }

  const paste = async () => {
    try {
      const value = await navigator.clipboard.readText()
      setText(value)
      submit(value)
    } catch {
      setByHand(true)
      setErrors(['Your browser did not allow reading the clipboard. Paste into the box below instead.'])
    }
  }

  return (
    <>
      <button type="button" className={`${ready ? 'btn-main' : 'btn'} w-full sm:w-auto`} onClick={paste}>Paste reply</button>
      {errors.length > 0 && (
        <div role="alert" className="mt-3 text-sm text-bad">
          <p className="font-medium">Nothing was imported.</p>
          <ul className="list-disc pl-5">{errors.map((e) => <li key={e} className="break-words">{e}</li>)}</ul>
        </div>
      )}
      <details className="mt-2" open={byHand} onToggle={(e) => setByHand(e.currentTarget.open)}>
        <summary className="py-2 text-sm font-medium text-accent">Type it in or use a file</summary>
        <label className="label mt-1" htmlFor="import-text">Assistant’s reply or your own JSON</label>
        <textarea id="import-text" className="field font-mono text-sm" rows={6} value={text}
          onChange={(e) => setText(e.target.value)} />
        <div className="mt-3 flex flex-wrap items-center gap-3">
          <button type="button" className="btn" disabled={!text.trim()} onClick={() => submit(text)}>Import</button>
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
          <a className="py-2 text-sm" href="./example-awards.json" download>See the format</a>
        </div>
      </details>
    </>
  )
}
