const cacheName = 'jarvis-hud-v1.5';
const shell = [
  './', './index.html', './manifest.webmanifest', './assets/icons/hud.svg',
  './assets/icons/hud-192.png', './assets/icons/hud-512.png',
  './assets/css/base.css', './assets/css/hud.css',
  './assets/js/app.js', './assets/js/audio.js', './assets/js/state.js', './assets/js/ui.js',
  './assets/js/automation/macrodroid.js', './assets/js/widgets/macrodroid.js', './assets/js/widgets/macrodroid-settings.js',
  './assets/js/ai/hashconnect.js', './assets/js/ai/providers.js',
  './assets/js/setup/notice.js', './assets/js/setup/diagnostics.js', './assets/js/setup/onboarding.js',
  './assets/js/input/dock.js', './assets/js/widgets/response-tools.js',
  './assets/js/input/commands.js', './assets/js/input/touch.js', './assets/js/input/voice.js',
  './assets/js/input/gesture.js', './assets/js/input/hand-signals.js', './assets/js/input/hand-frame.html',
  './assets/js/input/hand-frame.js', './assets/js/widgets/cards.js', './assets/js/widgets/core.js',
  './assets/js/widgets/editors.js', './assets/js/widgets/launcher.js', './assets/js/widgets/schedule.js',
  './assets/js/widgets/settings.js', './assets/js/widgets/telemetry.js', './assets/js/widgets/weather.js',
  './assets/js/widgets/weather-data.js', './assets/js/widgets/weather-chart.js',
];
const urls = new Set(shell.map(path => new URL(path, self.registration.scope).href));

self.addEventListener('install', event => {
  const requests = shell.map(path => new Request(path, { cache: 'reload' }));
  event.waitUntil(caches.open(cacheName).then(cache => cache.addAll(requests)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', event => {
  event.waitUntil(caches.keys().then(keys => Promise.all(keys
    .filter(key => key.startsWith('jarvis-hud-v') && key !== cacheName).map(key => caches.delete(key))))
    .then(() => self.clients.claim()));
});
self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  const scope = self.registration.scope;
  const isApp = request.mode === 'navigate' &&
    (url.origin + url.pathname === scope || url.origin + url.pathname === scope + 'index.html');
  if (isApp) {
    event.respondWith(fetch(request).catch(() => caches.open(cacheName).then(cache => cache.match('./index.html'))));
  } else if (urls.has(request.url) && url.origin === location.origin) {
    event.respondWith(caches.open(cacheName).then(async cache => (await cache.match(request)) ?? fetch(request)));
  }
});
