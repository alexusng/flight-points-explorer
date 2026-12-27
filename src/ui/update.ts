import { useSyncExternalStore } from 'react'

const worker = import.meta.env.PROD && 'serviceWorker' in navigator ? navigator.serviceWorker : null
const listeners = new Set<() => void>()
// The first worker to take over a page is the same version as the page, not an update.
let controlled = Boolean(worker?.controller)
let ready = false

worker?.addEventListener('controllerchange', () => {
  ready = controlled
  controlled = true
  listeners.forEach((notify) => notify())
})

export function startUpdates(): void {
  worker?.register('./sw.js', { updateViaCache: 'none' }).then((registration) => {
    // An installed app can stay open for days, so look again whenever it is opened.
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') registration.update().catch(() => {})
    })
  }).catch(() => {
    // The app works without offline support.
  })
}

/** True when a newer version has been downloaded and this page is still the old one. */
export const useUpdateReady = (): boolean => useSyncExternalStore((notify) => {
  listeners.add(notify)
  return () => listeners.delete(notify)
}, () => ready)
