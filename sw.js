const version = '1.7';
const cacheName = 'jarvis-hud-v' + version;
const runtimeName = 'jarvis-hud-runtime-v' + version;
const shell = [
  './', './index.html', './manifest.webmanifest', './assets/icons/hud.svg',
  './assets/icons/hud-192.png', './assets/icons/hud-512.png',
  './assets/css/base.css', './assets/css/hud.css',
  './assets/js/app.js', './assets/js/audio.js', './assets/js/state.js', './assets/js/ui.js',
  './assets/js/automation/macrodroid.js', './assets/js/widgets/macrodroid.js', './assets/js/widgets/macrodroid-settings.js',
  './assets/js/widgets/notify-bridge.js', './assets/js/widgets/data-section.js',
  './assets/js/data/backup.js',
  './assets/js/ai/hashconnect.js', './assets/js/ai/providers.js',
  './assets/js/setup/notice.js', './assets/js/setup/diagnostics.js', './assets/js/setup/onboarding.js',
  './assets/js/setup/install.js', './assets/js/setup/update.js', './assets/js/setup/selfcheck.js',
  './assets/js/setup/performance.js', './assets/js/widgets/glance.js',
  './assets/js/input/dock.js', './assets/js/widgets/response-tools.js',
  './assets/js/input/commands.js', './assets/js/input/touch.js', './assets/js/input/voice.js',
  './assets/js/input/permissions.js',
  './assets/js/input/gesture.js', './assets/js/input/hand-signals.js', './assets/js/input/hand-frame.html',
  './assets/js/input/hand-frame.js', './assets/js/widgets/cards.js', './assets/js/widgets/core.js',
  './assets/js/widgets/editors.js', './assets/js/widgets/launcher.js', './assets/js/widgets/routine.js',
  './assets/js/widgets/schedule.js',
  './assets/js/widgets/settings.js', './assets/js/widgets/telemetry.js', './assets/js/widgets/weather.js',
  './assets/js/widgets/weather-advice.js',
  './assets/js/widgets/weather-data.js', './assets/js/widgets/weather-chart.js',
];
const scope = self.registration.scope;
const scoped = new Set(shell.map(path => new URL(path, scope).href));
const indexUrl = new URL('./index.html', scope).href;
const scopeUrl = new URL('./', scope).href;

self.addEventListener('install', event => {
  const requests = shell.map(path => new Request(path, { cache: 'reload' }));
  event.waitUntil(caches.open(cacheName).then(cache => cache.addAll(requests))
    // A first install takes control at once; an update waits for the reload bar.
    .then(() => { if (!self.registration.active) return self.skipWaiting(); }));
});

self.addEventListener('activate', event => {
  event.waitUntil(caches.keys().then(keys => Promise.all(keys
    .filter(key => key.startsWith('jarvis-hud-') && key !== cacheName && key !== runtimeName)
    .map(key => caches.delete(key))))
    .then(() => self.clients.claim()));
});

self.addEventListener('message', event => {
  if (event.data?.type === 'SKIP_WAITING') self.skipWaiting();
});

async function networkFirst(request, cache, store) {
  try {
    const response = await fetch(request);
    if (store && (response.ok || response.type === 'opaque')) await cache.put(request, response.clone());
    return response;
  } catch {
    const cached = await cache.match(request);
    if (cached) return cached;
    throw new Error('offline');
  }
}

async function staleWhileRevalidate(request, cache) {
  const cached = await cache.match(request, { ignoreSearch: true });
  const network = fetch(request).then(response => {
    if (response.ok) cache.put(request, response.clone());
    return response;
  }).catch(() => null);
  const response = cached ?? await network;
  return response ?? new Response('', { status: 504, statusText: 'offline' });
}

self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);

  if (request.mode === 'navigate') {
    event.respondWith((async () => {
      const cache = await caches.open(cacheName);
      try { return await fetch(request); }
      catch {
        const cached = await cache.match(request, { ignoreSearch: true });
        if (cached) return cached;
        const top = request.url === scopeUrl || request.url === indexUrl;
        const fallback = top ? await cache.match(indexUrl) : null;
        return fallback ?? new Response('오프라인 상태입니다. 네트워크가 돌아오면 다시 열어 주세요.',
          { status: 503, headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
      }
    })());
    return;
  }

  if (url.origin === location.origin && scoped.has(url.href)) {
    event.respondWith(caches.open(cacheName).then(cache => staleWhileRevalidate(request, cache)));
    return;
  }

  // Weather and city search stay live, with the last good answer as the
  // offline fallback; CDN files never change under the same URL.
  if (/(^|\.)open-meteo\.com$/.test(url.hostname)) {
    event.respondWith(caches.open(runtimeName).then(cache => networkFirst(request, cache, true)
      .catch(() => new Response(JSON.stringify({ error: 'offline' }),
        { status: 503, headers: { 'Content-Type': 'application/json' } }))));
    return;
  }
  if (url.origin !== location.origin && url.protocol === 'https:') {
    event.respondWith(caches.open(runtimeName).then(async cache => {
      const cached = await cache.match(request);
      if (cached) return cached;
      try {
        const response = await fetch(request);
        if (response.ok || response.type === 'opaque') await cache.put(request, response.clone());
        return response;
      } catch {
        return new Response('', { status: 504, statusText: 'offline' });
      }
    }));
  }
});
