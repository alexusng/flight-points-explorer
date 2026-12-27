import { useSyncExternalStore } from 'react'

type InstallPromptEvent = Event & { prompt(): Promise<unknown> }

let deferred: InstallPromptEvent | null = null
const listeners = new Set<() => void>()

function set(event: InstallPromptEvent | null) {
  deferred = event
  listeners.forEach((notify) => notify())
}

window.addEventListener('beforeinstallprompt', (event) => {
  event.preventDefault()
  set(event as InstallPromptEvent)
})
window.addEventListener('appinstalled', () => set(null))

/** Returns an install function only when the browser has offered one. */
export function useInstallPrompt(): (() => void) | null {
  const event = useSyncExternalStore(
    (notify) => {
      listeners.add(notify)
      return () => listeners.delete(notify)
    },
    () => deferred,
  )
  return event && (() => {
    void event.prompt()
    set(null)
  })
}
