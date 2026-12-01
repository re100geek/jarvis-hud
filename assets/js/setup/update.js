import { appVersion } from '../state.js';
import { button, element } from '../ui.js';

// Registration, update detection and the "new version" bar live together so a
// cached tab has one obvious way to move to the deployed build.
export function mountUpdate({ notify, announce }) {
  const deck = document.querySelector('.command-deck');
  const bar = element('section', 'update-bar');
  bar.id = 'update-bar';
  bar.hidden = true;
  const text = element('p');
  text.setAttribute('role', 'status');
  const reload = button('새로고침', 'update');
  const later = button('나중에');
  bar.append(text, reload, later);
  deck.prepend(bar);

  let registration;
  let returned = false;
  let reloading = false;

  function show(worker) {
    if (!worker || reloading) return;
    registration.waitingWorker = worker;
    text.textContent = '새 버전 ' + appVersion + ' 준비됨';
    bar.hidden = false;
  }

  reload.onclick = () => {
    const worker = registration?.waitingWorker ?? registration?.waiting;
    reloading = true;
    reload.disabled = true;
    reload.textContent = '적용 중…';
    if (worker) {
      worker.postMessage({ type: 'SKIP_WAITING' });
      setTimeout(() => { if (reloading) location.reload(); }, 1600);
    } else location.reload();
  };
  later.onclick = () => { bar.hidden = true; returned = true; };

  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (reloading) location.reload();
      else if (returned) return;
    });
    window.addEventListener('load', async () => {
      try {
        registration = await navigator.serviceWorker.register('./sw.js', { updateViaCache: 'none' });
      } catch {
        notify('오프라인 캐시를 준비하지 못했습니다. 온라인 상태에서 다시 열어 주세요.');
        return;
      }
      // A browser that blocks service workers can answer with nothing at all.
      if (!registration) return;
      if (registration.waiting && navigator.serviceWorker.controller) show(registration.waiting);
      registration.addEventListener('updatefound', () => {
        const worker = registration.installing;
        if (!worker) return;
        worker.addEventListener('statechange', () => {
          if (worker.state === 'installed' && navigator.serviceWorker.controller) show(worker);
        });
      });
      let checked = Date.now();
      const check = () => {
        if (document.hidden || Date.now() - checked < 30 * 60 * 1000) return;
        checked = Date.now();
        registration.update().catch(() => {});
      };
      document.addEventListener('visibilitychange', check);
      setInterval(check, 6 * 60 * 60 * 1000);
    }, { once: true });
  }

  return { version: appVersion, bar, show };
}
