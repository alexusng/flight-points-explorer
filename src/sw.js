/* Built into dist/sw.js by vite.config.ts, which fills in the version and file list.
 * Caches only this app's own static files. Balances and imports live in browser storage, never here. */
const PREFIX = 'points-explorer-'
const CACHE = PREFIX + '__VERSION__'
const FILES = __FILES__

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(FILES)).then(() => self.skipWaiting()))
})

self.addEventListener('activate', (event) => {
  // Other apps on the same github.io origin share this cache storage, so only remove our own.
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith(PREFIX) && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  )
})

self.addEventListener('fetch', (event) => {
  const { request } = event
  if (request.method !== 'GET' || new URL(request.url).origin !== self.location.origin) return
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request.url, { cache: 'no-cache' }).catch(() => caches.open(CACHE).then((cache) => cache.match('./'))),
    )
    return
  }
  event.respondWith(caches.open(CACHE).then((cache) => cache.match(request, { ignoreVary: true })).then((hit) => hit ?? fetch(request)))
})
