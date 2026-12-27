import { useState, type MouseEvent } from 'react'

// iPadOS reports itself as a Mac, but no Mac has a touch screen.
const isIos = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.userAgent.includes('Mac') && navigator.maxTouchPoints > 1)

// On iOS this address belongs to the ChatGPT app, and falls back to its App Store page, which has an Open button.
// The plain home page always stays in the browser. A new tab can also keep iOS from switching apps.
const ASSISTANTS: { name: string; url: string; target?: string; fill?: (prompt: string) => string }[] = [
  { name: 'Claude', url: 'https://claude.ai/new', target: '_blank' },
  // ChatGPT only fills in the message when `prompt` is the only parameter. The app also opens for this address.
  { name: 'ChatGPT', fill: (prompt) => `https://chatgpt.com/?prompt=${encodeURIComponent(prompt)}`, url: isIos ? 'https://chatgpt.com/open-app' : 'https://chatgpt.com/', target: isIos ? undefined : '_blank' },
]

/** Copies before the click finishes: the async clipboard API can fail once the new tab takes focus. */
function copyNow(text: string): boolean {
  const box = document.createElement('textarea')
  box.value = text
  box.readOnly = true
  box.className = 'fixed top-0 left-0 opacity-0'
  // An open modal makes everything outside it unfocusable, which would silently copy nothing.
  const host = document.querySelector('dialog[open]') ?? document.body
  host.append(box)
  box.focus({ preventScroll: true })
  box.select()
  box.setSelectionRange(0, text.length)
  try {
    return document.activeElement === box && document.execCommand('copy')
  } catch {
    return false
  } finally {
    box.remove()
  }
}

export function AskButtons({ getPrompt, openAssistant, onAsked }: {
  /** Returns null when the search is not valid yet. */
  getPrompt: () => string | null
  openAssistant: boolean
  onAsked?: () => void
}) {
  const [prompt, setPrompt] = useState<{ text: string; copied: boolean; filled: boolean } | null>(null)

  const copy = (filled = false): string | null => {
    const text = getPrompt()
    if (text === null) return null
    setPrompt({ text, copied: copyNow(text), filled })
    onAsked?.()
    return text
  }

  const open = (e: MouseEvent<HTMLAnchorElement>, fill?: (prompt: string) => string) => {
    const text = copy(fill !== undefined)
    if (text === null) e.preventDefault()
    else if (fill) e.currentTarget.href = fill(text)
  }

  const nextStep = (filled: boolean) => {
    if (!openAssistant) return 'Prompt copied. Paste it into the same chat.'
    return filled
      ? 'Turn on Seats.aero in the chat, then send the prompt. If the message box is empty, paste: the prompt is copied too.'
      : 'Prompt copied. Turn on Seats.aero in the chat, then paste it.'
  }

  return (
    <>
      <div className="flex flex-wrap gap-3">
        {openAssistant && ASSISTANTS.map(({ name, url, target, fill }) => (
          <a key={name} href={url} target={target} rel="noreferrer" onClick={(e) => open(e, fill)}
            className="btn-main flex-1 whitespace-nowrap no-underline sm:flex-none">
            Copy and open {name}
          </a>
        ))}
        <button type="button" className="btn flex-1 whitespace-nowrap sm:flex-none" onClick={() => copy()}>
          {openAssistant ? 'Just copy' : 'Copy follow-up'}
        </button>
      </div>
      {prompt && (
        <>
          <p role="status" className="mt-3 font-medium text-accent">
            {prompt.copied ? nextStep(prompt.filled) : 'Your browser blocked copying. Copy the prompt below yourself.'}
          </p>
          <details open={!prompt.copied}>
            <summary className="py-2 text-sm font-medium text-accent">Show prompt</summary>
            <textarea className="field font-mono text-sm" rows={8} readOnly value={prompt.text} aria-label="Search prompt" />
          </details>
        </>
      )}
    </>
  )
}
