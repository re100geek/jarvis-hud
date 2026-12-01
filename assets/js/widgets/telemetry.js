export function mountTelemetry(fps) {
  const time = document.querySelector('#clock');
  const network = document.querySelector('#network');
  const frameRate = document.querySelector('#fps');
  const camera = document.querySelector('#camera-state');
  const provider = document.querySelector('#provider-state');
  const format = new Intl.DateTimeFormat('ko-KR', { hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' });

  function clock() {
    if (document.hidden) return;
    time.textContent = format.format(new Date());
    frameRate.textContent = fps() ?? '—';
  }
  function connection() {
    network.textContent = navigator.onLine ? 'ON' : 'OFF';
    network.classList.toggle('alert', !navigator.onLine);
  }
  clock();
  connection();
  setInterval(clock, 1000);
  window.addEventListener('online', connection);
  window.addEventListener('offline', connection);
  navigator.getBattery?.().then(battery => {
    const row = document.querySelector('#battery-row');
    const level = document.querySelector('#battery');
    const read = () => {
      level.textContent = Math.round(battery.level * 100) + '%' + (battery.charging ? '+' : '');
      row.hidden = false;
    };
    read();
    battery.addEventListener('levelchange', read);
    battery.addEventListener('chargingchange', read);
  }).catch(() => {});
  return {
    camera(text, warning = false) { camera.textContent = text; camera.classList.toggle('alert', warning); },
    provider(config) { provider.textContent = config ? { openai: 'OPENAI', openrouter: 'ROUTER', gemini: 'GEMINI' }[config.provider] : 'OFF'; },
    power(mode, setting) {
      const node = document.querySelector('#power-state');
      if (!node) return;
      node.textContent = mode === 'eco' ? 'ECO' : 'MAX';
      node.classList.toggle('alert', mode === 'eco');
      node.parentElement.title = (setting === 'auto' ? '자동 · ' : '') +
        (mode === 'eco' ? '절전 · 30fps 상한' : '최대 · 60fps');
    },
  };
}
