import { defaultQuickActions, quickActionId, parseQuickAction, requestWebhook, resolveAction } from '../automation/macrodroid.js';
import { button, element } from '../ui.js';
import { editor } from './editors.js';

export function mountMacroDroid(card, store, { configure, reveal, announce }) {
  const rows = element('ul', 'data-list');
  const consolePanel = element('section', 'automation-console');
  const consoleTitle = element('h3', 'eyebrow', '실행 로그');
  const history = element('ol', 'technical automation-history');
  const empty = element('p', 'muted', '실행 기록이 없습니다.');
  const settings = button('웹훅 설정', 'settings', 'wide-button');
  settings.onclick = configure;
  consolePanel.append(consoleTitle, empty, history);
  card.body.append(rows, settings, consolePanel);
  const pending = new Map();
  const clock = new Intl.DateTimeFormat('ko-KR', { hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' });

  function record(action, result, warning = false) {
    const line = clock.format(new Date()) + ' · ' + action + ' · ' + result;
    history.prepend(element('li', warning ? 'alert' : '', line));
    if (history.childElementCount > 6) history.lastElementChild.remove();
    empty.hidden = true;
    announce(line);
  }

  async function run(intent, fromCommand = false) {
    const config = store.value.automation;
    const action = resolveAction(store.value.quickActions, intent, config ?? { action: '' });
    if (!config) {
      record(action?.label ?? '모바일 자동화', '웹훅 설정 열기');
      configure();
      return;
    }
    if (fromCommand) reveal();
    if (!action) { record('모바일 자동화', '자동화 실행 뒤에 트리거 이름을 입력하세요.', true); return; }
    if (!navigator.onLine) { record(action.label, '오프라인 · 요청을 보내지 못했습니다.', true); return; }
    const key = action.action;
    if (pending.has(key)) { record(action.label, '같은 트리거 요청 처리 중'); return; }
    const controller = new AbortController();
    pending.set(key, controller);
    announce('웹훅 요청 중 · ' + action.label);
    const timer = setTimeout(() => controller.abort(), 12000);
    try {
      const status = await requestWebhook(config, action, controller.signal);
      if (pending.get(key) === controller) record(action.label, 'HTTP ' + status, status >= 400);
    } catch {
      if (pending.get(key) === controller) record(action.label, controller.signal.aborted
        ? '응답 시간 초과 · 실행 여부는 MacroDroid에서 확인하세요.'
        : '응답 확인 실패 · 네트워크, CORS 또는 리디렉션 · 실행 여부는 MacroDroid에서 확인하세요.', true);
    } finally {
      clearTimeout(timer);
      if (pending.get(key) === controller) pending.delete(key);
    }
  }

  function edit(index, item) {
    editor('빠른 실행 편집', [
      ['label', '버튼 이름', 'text', item.label, true],
      ['action', '트리거 이름 (선택)', 'text', item.action],
      ['body', 'POST 요청 본문 · JSON 객체 (선택)', 'textarea', item.body],
    ], values => {
      const { config, error } = parseQuickAction(values);
      if (error) return error;
      if ([store.value.quickActions, defaultQuickActions()].some(items =>
        items.some((other, i) => i !== index && other.label === config.label))) return '다른 버튼과 구분되는 이름을 입력하세요.';
      const quickActions = store.value.quickActions.map((other, i) => i === index ? config : other);
      if (!store.update({ quickActions }, { requireStorage: true })) return '저장 실패 · 브라우저 저장 권한을 확인하세요.';
      render();
      queueMicrotask(() => rows.children[index].lastElementChild.focus());
      announce('빠른 실행 설정 저장 완료');
    });
  }

  function render() {
    rows.replaceChildren();
    store.value.quickActions.forEach((item, index) => {
      const row = element('li', 'automation-row');
      const launch = button(item.label, 'automation', 'automation-launch');
      launch.onclick = () => run({ id: quickActionId(index) });
      const control = button(item.label + ' 빠른 실행 편집', 'settings', 'icon-button');
      control.onclick = () => edit(index, item);
      row.append(launch, control);
      rows.append(row);
    });
    card.summary.textContent = store.value.automation ? '웹훅 설정됨 · 빠른 실행 3개' : '웹훅 설정 필요';
    card.dot.classList.toggle('ready', Boolean(store.value.automation));
  }

  function reset() {
    pending.forEach(controller => controller.abort());
    pending.clear();
    history.replaceChildren();
    empty.hidden = false;
    render();
  }
  window.addEventListener('pagehide', () => {
    pending.forEach(controller => controller.abort());
    pending.clear();
  });
  render();
  return { run, render, reset };
}
