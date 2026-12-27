import { useId, useState } from 'react'
import type { ImportResult } from '../domain/types'
import { MAX_IMPORT_CHARS, parseImport } from '../import/parse'
import { ConnectorSetup } from './ConnectorSetup'

export function ImportPanel({ ready, followUp = false, onImport }: {
  ready: boolean
  /** Asking for the rest of a search, where an empty reply usually means there is no more. */
  followUp?: boolean
  onImport: (result: ImportResult, text: string) => void
}) {
  const textId = useId()
  const [text, setText] = useState('')
  const [errors, setErrors] = useState<string[]>([])
  const [checkConnector, setCheckConnector] = useState(false)
  const [byHand, setByHand] = useState(false)

  const submit = (value: string) => {
    const outcome = parseImport(value)
    if (outcome.ok) return onImport(outcome.result, value)
    const finished = followUp && outcome.empty === 'none'
    setErrors(finished ? ['The reply has no more flights, so you probably have them all.'] : outcome.errors)
    setCheckConnector(outcome.empty !== undefined && !finished)
  }

  const paste = async () => {
    try {
      const value = await navigator.clipboard.readText()
      setText(value)
      submit(value)
    } catch {
      setByHand(true)
      setCheckConnector(false)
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
      {errors.length > 0 && checkConnector && (
        <div className="note mt-3">
          <p className="mb-2 font-medium">Ask the assistant “Can you use Seats.aero in this chat?” If it says no:</p>
          <ConnectorSetup />
        </div>
      )}
      <details className="mt-2" open={byHand} onToggle={(e) => setByHand(e.currentTarget.open)}>
        <summary className="py-2 text-sm font-medium text-accent">Type it in or use a file</summary>
        <label className="label mt-1" htmlFor={textId}>Assistant’s reply or your own JSON</label>
        <textarea id={textId} className="field font-mono text-sm" rows={6} value={text}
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
                if (file.size > MAX_IMPORT_CHARS) {
                  setCheckConnector(false)
                  setErrors(['File is too large (limit 1 MB).'])
                }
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
