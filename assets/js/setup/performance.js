import { element, field } from '../ui.js';

const modes = [
  ['auto', '자동'],
  ['eco', '절전'],
  ['max', '최대'],
];

// The visualizer reads these directly so its frame loop never waits for a
// module to be mounted in the right order.
export function perfMode() {
  return document.documentElement.dataset.perf === 'eco' ? 'eco' : 'max';
}

export function perfCap() {
  return perfMode() === 'eco' ? 30 : 60;
}

// One owner decides the effective mode: an explicit setting wins, "자동" falls
// back to saving power on a low battery or on a metered connection.
export function mountPerformance(store, { notify, telemetry } = {}) {
  const root = document.documentElement;
  let battery = null;
  let mode = null;
  let announced = false;

  function resolve() {
    const setting = store.value.performance;
    if (setting === 'eco' || setting === 'max') return setting;
    if (navigator.connection?.saveData) return 'eco';
    if (battery && battery.charging === false && battery.level <= 0.2) return 'eco';
    return 'max';
  }

  function apply({ quiet = false } = {}) {
    const next = resolve();
    const changed = mode !== null && next !== mode;
    mode = next;
    root.dataset.perf = mode;
    telemetry?.power(mode, store.value.performance);
    document.dispatchEvent(new CustomEvent('hud-perf', { detail: { mode, cap: perfCap() } }));
    if (changed && !quiet && mode === 'eco' && store.value.performance === 'auto' && !announced) {
      announced = true;
      notify?.(battery
        ? '배터리 ' + Math.round(battery.level * 100) + '% · 절전 모드로 전환했습니다.'
        : '데이터 절약 모드 · 화면을 절전으로 전환했습니다.');
    }
  }

  function batteryText() {
    if (!battery) return '배터리 정보 없음';
    return '배터리 ' + Math.round(battery.level * 100) + '%' + (battery.charging ? ' · 충전 중' : '');
  }

  mode = resolve();
  apply({ quiet: true });
  const request = navigator.getBattery?.();
  if (request?.then) {
    request.then(manager => {
      battery = manager;
      const read = () => apply();
      manager.addEventListener('levelchange', read);
      manager.addEventListener('chargingchange', read);
      apply();
    }).catch(() => {});
  }
  return { mode: () => mode, cap: perfCap, apply, batteryText };
}

export function mountPerformanceSettings(container, store, perf) {
  const section = element('section', 'performance');
  const heading = element('h3', 'eyebrow', '화면 · 성능');
  heading.id = 'performance-title';
  section.setAttribute('aria-labelledby', heading.id);
  const select = element('select');
  select.id = 'performance-mode';
  modes.forEach(([value, text]) => select.add(new Option(text, value)));
  select.value = store.value.performance;
  const detail = element('p', 'technical muted perf-detail');
  const batteryLine = element('p', 'technical muted perf-battery');
  const note = element('p', 'muted', '자동은 배터리 20% 이하나 데이터 절약 모드에서 절전으로 바뀝니다. 절전은 30fps 상한과 정지 시 애니메이션 중단을 씁니다.');
  section.append(heading, field('성능 모드', select), detail, batteryLine, note);
  container.append(section);

  function paint() {
    select.value = store.value.performance;
    const eco = perf.mode() === 'eco';
    detail.textContent = (eco ? '절전 · 30fps 상한 · 정지 시 중단' : '최대 · 60fps · 전환 효과 사용') +
      (store.value.performance === 'auto' ? ' · 자동 판단' : '');
    detail.dataset.tone = eco ? 'eco' : 'max';
    batteryLine.textContent = perf.batteryText();
  }

  select.addEventListener('change', () => {
    store.update({ performance: select.value });
    perf.apply({ quiet: true });
    paint();
  });
  document.addEventListener('hud-perf', paint);
  paint();
  return { refresh: paint };
}
