import { parseQuickAction, requestWebhook, resolveAction } from '../automation/macrodroid.js';
import { button, element } from '../ui.js';
import { editor } from './editors.js';
import { contextSheet } from '../input/touch.js';

export function mountMacroDroid(card, store, { configure, reveal, announce, notify, onChange, onFailure }) {
  const rows = element('ul', 'data-list');
  const emptyRows = element('p', 'muted', '빠른 실행이 없습니다. + 버튼으로 추가하세요.');
  const consolePanel = element('section', 'automation-console');
  const consoleTitle = element('h3', 'eyebrow', '실행 로그');
  const history = element('ol', 'technical automation-history');
  const empty = element('p', 'muted', '실행 기록이 없습니다.');
  const actions = element('div', 'actions');
  const settings = button('웹훅 설정', 'settings', 'wide-button');
  settings.onclick = configure;
  const add = button('빠른 실행 추가', 'plus', 'icon-button');
  add.onclick = () => edit();
  actions.append(add, settings);
  consolePanel.append(consoleTitle, empty, history);
  card.body.append(rows, emptyRows, actions, consolePanel);
  const pending = new Map();
  const controls = new Map();
  const clock = new Intl.DateTimeFormat('ko-KR', { hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' });

  function record(action, result, warning = false, completed = false) {
    const line = clock.format(new Date()) + ' · ' + action + ' · ' + result;
    history.prepend(element('li', warning ? 'alert' : '', line));
    if (history.childElementCount > 6) history.lastElementChild.remove();
    empty.hidden = true;
    if (completed) {
      notify(line);
      if (warning) onFailure(result);
      navigator.vibrate?.(15);
    } else announce(line);
  }

  function isSending(id) {
    const action = resolveAction(store.value.quickActions, { id }, store.value.automation);
    return Boolean(action && pending.has(action.action));
  }

  function syncPending() {
    for (const [id, { launch }] of controls) {
      const busy = isSending(id);
      launch.disabled = busy;
      launch.setAttribute('aria-busy', String(busy));
      launch.querySelector('.button-text').textContent = busy ? '전송 중…' : launch.dataset.label;
    }
    onChange();
  }

  async function run(intent, fromCommand = false) {
    const config = store.value.automation;
    const action = resolveAction(store.value.quickActions, intent, config);
    if (!config) {
      record(action?.label ?? '모바일 자동화', '웹훅 설정 열기');
      configure();
      return;
    }
    if (fromCommand) reveal();
    if (!action) { record('모바일 자동화', '자동화 실행 뒤에 트리거 이름을 입력하세요.', true, true); return; }
    if (!navigator.onLine) { record(action.label, '오프라인 · 요청을 보내지 못했습니다.', true, true); return; }
    const key = action.action;
    if (pending.has(key)) { record(action.label, '같은 트리거 요청 처리 중'); return; }
    const controller = new AbortController();
    pending.set(key, controller);
    syncPending();
    announce('웹훅 요청 중 · ' + action.label);
    const timer = setTimeout(() => controller.abort(), 12000);
    try {
      const status = await requestWebhook(config, action, controller.signal);
      if (pending.get(key) === controller) record(action.label, 'HTTP ' + status, status >= 400, true);
    } catch {
      if (pending.get(key) === controller) record(action.label, controller.signal.aborted
        ? '응답 시간 초과 · 실행 여부는 MacroDroid에서 확인하세요.'
        : '응답 확인 실패 · 네트워크, CORS 또는 리디렉션 · 실행 여부는 MacroDroid에서 확인하세요.', true, true);
    } finally {
      clearTimeout(timer);
      if (pending.get(key) === controller) { pending.delete(key); syncPending(); }
    }
  }

  function newActionId() {
    if (typeof crypto?.randomUUID === 'function') return crypto.randomUUID();
    return 'qa-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 10);
  }

  function edit(item) {
    editor(item ? '빠른 실행 편집' : '빠른 실행 추가', [
      ['label', '버튼 이름', 'text', item?.label, true],
      ['action', '트리거 이름 (선택)', 'text', item?.action],
      ['body', 'POST 요청 본문 · JSON 객체 (선택)', 'textarea', item?.body],
    ], values => {
      const { config, error } = parseQuickAction(values);
      if (error) return error;
      const label = config.label.toLowerCase();
      const current = store.value.quickActions;
      if (current.some(other => other.id !== item?.id && other.label.toLowerCase() === label)) {
        return '다른 버튼과 구분되는 이름을 입력하세요.';
      }
      if (item?.id !== 'general' && !config.action && !parseQuickAction({ ...config, action: config.label }).config) {
        return '이 버튼 이름을 사용할 때는 별도의 트리거 이름을 입력하세요.';
      }
      const id = item?.id ?? newActionId();
      const next = { id, ...config };
      const quickActions = item ? current.map(other => other.id === id ? next : other) : [...current, next];
      if (!store.update({ quickActions }, { requireStorage: true })) return '저장 실패 · 브라우저 저장 권한을 확인하세요.';
      render();
      queueMicrotask(() => controls.get(id)?.editButton.focus());
      announce('빠른 실행 설정 저장 완료');
    });
  }

  function confirmRemove(id) {
    const item = store.value.quickActions.find(action => action.id === id);
    contextSheet('빠른 실행 "' + (item?.label ?? '') + '"을 삭제할까요?', [['삭제', () => remove(id)]]);
  }

  function remove(id) {
    const quickActions = store.value.quickActions.filter(item => item.id !== id);
    if (!store.update({ quickActions }, { requireStorage: true })) {
      notify('삭제 실패 · 브라우저 저장 권한을 확인하세요.');
      return;
    }
    render();
    add.focus();
    announce('빠른 실행 버튼 삭제 완료');
  }

  function render() {
    rows.replaceChildren();
    controls.clear();
    store.value.quickActions.forEach(item => {
      const row = element('li', 'automation-row');
      const launch = button(item.label, 'automation', 'automation-launch');
      launch.dataset.label = item.label;
      launch.setAttribute('aria-label', item.label);
      launch.onclick = () => run({ id: item.id });
      const editButton = button(item.label + ' 빠른 실행 편집', 'settings', 'icon-button');
      editButton.onclick = () => edit(item);
      const deleteButton = button(item.label + ' 빠른 실행 삭제', 'close', 'icon-button');
      deleteButton.onclick = () => confirmRemove(item.id);
      controls.set(item.id, { launch, editButton });
      row.append(launch, editButton, deleteButton);
      rows.append(row);
    });
    emptyRows.hidden = controls.size > 0;
    card.summary.textContent = store.value.automation ? '웹훅 설정됨 · 빠른 실행 ' + controls.size + '개' : '웹훅 설정 필요';
    card.dot.classList.toggle('ready', Boolean(store.value.automation));
    syncPending();
  }

  function cancel() {
    pending.forEach(controller => controller.abort());
    pending.clear();
    syncPending();
  }

  function reset() {
    cancel();
    history.replaceChildren();
    empty.hidden = false;
    render();
  }
  window.addEventListener('pagehide', cancel);
  render();
  function addPreset(label) {
    if (store.value.quickActions.some(item => item.label.toLowerCase() === label.toLowerCase())) return;
    const preset = { id: newActionId(), label, action: label, body: '' };
    if (!store.update({ quickActions: [...store.value.quickActions, preset] }, { requireStorage: true })) {
      notify('빠른 실행을 저장할 수 없습니다. 브라우저 저장 권한을 확인하세요.');
      return;
    }
    render();
    notify(label + ' · 빠른 실행에 추가했습니다.');
  }
  return { run, render, reset, isSending, addPreset, record };
}
