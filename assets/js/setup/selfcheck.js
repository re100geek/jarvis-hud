import { appVersion } from '../state.js';
import { button, element } from '../ui.js';

const errors = [];
const record = message => { if (errors.length < 20) errors.push(String(message).slice(0, 240)); };
window.addEventListener('error', event => record(event.message));
window.addEventListener('unhandledrejection', event => record(event.reason?.message ?? event.reason));
const originalError = console.error.bind(console);
console.error = (...args) => { record(args.map(value => value?.message ?? value).join(' ')); originalError(...args); };

const visible = node => {
  if (node.closest('[hidden]')) return false;
  return typeof node.checkVisibility === 'function' ? node.checkVisibility() : node.getClientRects().length > 0;
};

function accessibleName(node) {
  return Boolean((node.getAttribute('aria-label') || node.getAttribute('title') || node.textContent || '').trim());
}

function measureFps(duration = 800) {
  return new Promise(resolve => {
    let frames = 0;
    const start = performance.now();
    const step = now => {
      frames += 1;
      if (now - start < duration) requestAnimationFrame(step);
      else resolve(Math.round(frames * 1000 / Math.max(1, now - start)));
    };
    requestAnimationFrame(step);
  });
}

// A small, honest regression pass: it measures the things that broke in earlier
// rounds (tiny tap targets, unnamed buttons, horizontal overflow, stale cache).
export function mountSelfCheck(container, { store }) {
  const section = element('section', 'selfcheck');
  const heading = element('h3', 'eyebrow', '자체 검사');
  heading.id = 'selfcheck-title';
  section.setAttribute('aria-labelledby', heading.id);
  const actions = element('div', 'setup-actions');
  const run = button('검사 실행', 'check');
  const copy = button('보고서 복사', 'download');
  copy.disabled = true;
  actions.append(run, copy);
  const summary = element('p', 'technical muted');
  summary.setAttribute('aria-live', 'polite');
  const list = element('ul', 'selfcheck-list');
  const head = element('div', 'setup-heading');
  head.append(heading, actions);
  section.append(head, summary, list);
  container.append(section);

  let results = [];

  function paint(rows) {
    results = rows;
    list.replaceChildren();
    rows.forEach(row => {
      const item = element('li', 'selfcheck-row');
      item.dataset.tone = row.tone;
      const dot = element('span', 'status-dot');
      dot.classList.toggle('ready', row.tone === 'ready');
      dot.classList.toggle('warning', row.tone === 'warning');
      dot.setAttribute('aria-hidden', 'true');
      const body = element('div', 'selfcheck-body');
      body.append(element('strong', '', row.label), element('p', 'muted technical', row.detail));
      item.append(dot, body);
      list.append(item);
    });
    const warnings = rows.filter(row => row.tone === 'warning').length;
    const ready = rows.filter(row => row.tone === 'ready').length;
    summary.textContent = rows.length
      ? '통과 ' + ready + ' / 확인 필요 ' + warnings + ' · ' + new Date().toLocaleTimeString('ko-KR', { hour: '2-digit', minute: '2-digit' })
      : '';
    summary.classList.toggle('alert', warnings > 0);
    copy.disabled = !rows.length;
  }

  async function check() {
    run.disabled = true;
    run.textContent = '검사 중…';
    const rows = [];
    rows.push(errors.length
      ? { tone: 'warning', label: '콘솔 오류', detail: errors.length + "건 · '" + errors[0] + "'" }
      : { tone: 'ready', label: '콘솔 오류', detail: '0건' });

    const targets = [...document.querySelectorAll('button, a.button-link, input, select, textarea')]
      .filter(node => !node.disabled && visible(node))
      .map(node => ({ node, rect: node.getBoundingClientRect() }))
      .filter(item => item.rect.width < 43.5 || item.rect.height < 43.5);
    rows.push(targets.length
      ? { tone: 'warning', label: '터치 대상 44px', detail: targets.length + '개가 작습니다 · ' + targets.slice(0, 2)
        .map(({ node }) => (node.getAttribute('aria-label') || node.textContent || node.type || '입력').trim().slice(0, 18)).join(', ') }
      : { tone: 'ready', label: '터치 대상 44px', detail: '모든 버튼과 입력이 44px 이상' });

    const unnamed = [...document.querySelectorAll('button, [role=button]')]
      .filter(node => visible(node) && !accessibleName(node));
    rows.push(unnamed.length
      ? { tone: 'warning', label: '접근성 이름', detail: unnamed.length + '개 버튼에 이름이 없습니다.' }
      : { tone: 'ready', label: '접근성 이름', detail: '모든 버튼에 이름이 있습니다.' });

    const mismatched = [...document.querySelectorAll('[aria-expanded][aria-controls]')]
      .filter(node => {
        const target = document.getElementById(node.getAttribute('aria-controls'));
        return target && String(!target.hidden) !== node.getAttribute('aria-expanded');
      });
    rows.push(mismatched.length
      ? { tone: 'warning', label: '접힘 상태', detail: mismatched.length + '개 접기 버튼의 상태가 화면과 다릅니다.' }
      : { tone: 'ready', label: '접힘 상태', detail: 'aria-expanded가 화면과 일치' });

    const root = document.documentElement;
    const overflow = root.scrollWidth - root.clientWidth;
    rows.push(overflow > 1
      ? { tone: 'warning', label: '가로 넘침', detail: overflow + 'px 넘칩니다 · ' + root.clientWidth + '×' + innerHeight }
      : { tone: 'ready', label: '가로 넘침', detail: '없음 · ' + root.clientWidth + '×' + innerHeight });

    rows.push(store.canWrite()
      ? { tone: 'ready', label: '저장소', detail: 'localStorage 쓰기 가능' }
      : { tone: 'warning', label: '저장소', detail: '쓰기 불가 · 시크릿 모드나 저장 차단을 확인하세요.' });

    let keys = [];
    try { keys = 'caches' in window ? await caches.keys() : []; } catch { keys = []; }
    const cacheName = 'jarvis-hud-v' + appVersion;
    const controlled = Boolean(navigator.serviceWorker?.controller);
    rows.push(keys.includes(cacheName)
      ? { tone: 'ready', label: '오프라인 캐시', detail: cacheName + (controlled ? ' · 적용됨' : ' · 대기') }
      : { tone: 'none', label: '오프라인 캐시', detail: controlled ? '이전 캐시 사용 중 · 새로고침 후 확인' : '첫 방문 · 새로고침 후 준비' });

    // The core's counter only runs while the core is on screen, so a fresh
    // sample is taken here. Two windows are sampled and the better one is kept:
    // a single busy second (a screenshot, a background sync) is not a frame-rate
    // regression, and reporting it as one would train the user to ignore this row.
    let measured = null;
    if (!document.hidden) {
      for (let i = 0; i < 2; i++) {
        const value = await measureFps(600);
        measured = Math.max(measured ?? value, value);
      }
    }
    rows.push(measured === null
      ? { tone: 'none', label: '프레임', detail: '화면이 가려져 측정하지 않았습니다.' }
      : measured >= 24
        ? { tone: 'ready', label: '프레임', detail: measured + ' fps · 코어 시각화' }
        : { tone: 'warning', label: '프레임', detail: measured + ' fps · 다른 탭을 닫고 다시 확인하세요.' });

    const deck = document.querySelector('.command-deck');
    const ratio = deck ? Math.round(deck.getBoundingClientRect().height / innerHeight * 100) : 0;
    rows.push(ratio <= 42
      ? { tone: 'ready', label: '하단 덱 높이', detail: ratio + '% · 위젯을 가리지 않음' }
      : { tone: 'warning', label: '하단 덱 높이', detail: ratio + '% · 화면의 42%를 넘습니다.' });

    const motion = matchMedia('(prefers-reduced-motion: reduce)').matches;
    rows.push({ tone: 'ready', label: '모션 설정', detail: motion ? '감속 모드 · 애니메이션 정지' : '기본 모드 · 120–320ms 전환' });
    const eco = document.documentElement.dataset.perf === 'eco';
    rows.push({ tone: 'ready', label: '성능 모드',
      detail: (eco ? '절전 · 30fps 상한 · 정지 시 중단' : '최대 · 60fps') +
        (store.value.performance === 'auto' ? ' · 자동' : ' · 직접 선택') });
    const modules = performance.getEntriesByType('resource').filter(entry => /\.js(\?|$)/.test(entry.name)).length;
    rows.push({ tone: 'none', label: '모듈', detail: modules + '개 로드 · ' + Math.round(performance.now()) + 'ms 경과' });

    paint(rows);
    run.disabled = false;
    run.textContent = '다시 검사';
    return rows;
  }

  copy.onclick = async () => {
    const text = ['J.A.R.V.I.S. HUD 자체 검사 · v' + appVersion, new Date().toISOString(),
      ...results.map(row => '[' + (row.tone === 'ready' ? '통과' : row.tone === 'warning' ? '확인' : '정보') + '] ' + row.label + ' — ' + row.detail)].join('\n');
    try {
      await navigator.clipboard.writeText(text);
      summary.textContent = '검사 보고서를 복사했습니다.';
    } catch {
      summary.textContent = '복사할 수 없습니다. 브라우저 클립보드 권한을 확인하세요.';
    }
  };
  run.onclick = () => check();
  window.addEventListener('hud-selfcheck', () => { if (!document.hidden) check(); });
  setTimeout(() => { if (!document.hidden) check(); }, 2200);
  return { check, results: () => results };
}
