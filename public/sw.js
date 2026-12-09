// Service worker do Personal Trainer IA.
// Guarda o app (HTML, JS, CSS, wasm, ícones) para abrir sem internet.
// O modelo .task tem cache próprio em src/lib/pose.ts.
const VERSION = 'ptia-v1'
const ROOT = new URL('./', self.location).href
const SHELL = [ROOT, ROOT + 'index.html', ROOT + 'manifest.json']

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(VERSION)
      .then((cache) => cache.addAll(SHELL))
      .catch(() => undefined)
      .then(() => self.skipWaiting()),
  )
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((key) => key !== VERSION && key.startsWith('ptia-')).map((key) => caches.delete(key))))
      .then(() => self.clients.claim()),
  )
})

function put(request, response) {
  if (!response || !response.ok || response.type === 'opaque') return response
  const copy = response.clone()
  caches.open(VERSION).then((cache) => cache.put(request, copy)).catch(() => undefined)
  return response
}

self.addEventListener('fetch', (event) => {
  const request = event.request
  if (request.method !== 'GET') return
  const url = new URL(request.url)
  if (url.origin !== self.location.origin) return

  // Página: rede primeiro (para pegar versão nova), cache se estiver offline.
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
        .then((response) => put(request, response))
        .catch(() =>
          caches
            .match(request)
            .then((hit) => hit || caches.match(ROOT + 'index.html'))
            .then((hit) => hit || Response.error()),
        ),
    )
    return
  }

  // Arquivos com hash no nome, wasm e ícones não mudam: cache primeiro.
  if (/\/(assets|wasm|icons)\//.test(url.pathname)) {
    event.respondWith(
      caches.match(request).then((hit) => hit || fetch(request).then((response) => put(request, response))),
    )
    return
  }

  // Resto: mostra o cache e atualiza em segundo plano.
  event.respondWith(
    caches.match(request).then((hit) => {
      const network = fetch(request)
        .then((response) => put(request, response))
        .catch(() => hit || Response.error())
      return hit || network
    }),
  )
})
