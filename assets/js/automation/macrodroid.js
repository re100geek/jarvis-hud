export const basePlaceholder = 'https://trigger.macrodroid.com/<device-id>/';
const origin = new URL(basePlaceholder).origin;
const slots = [
  { id: 'open-app', label: '앱 열어' },
  { id: 'focus', label: '집중 모드' },
  { id: 'general', label: '모바일 자동화' },
];

export const defaultQuickActions = () => slots.map(({ label }) => ({ label, action: '', body: '' }));

function actionName(value) {
  return value !== '.' && value !== '..' && /^[\p{L}\p{M}\p{N}_. -]{1,100}$/u.test(value);
}

function readBase(raw) {
  if (!raw || raw.length > 256) return null;
  try {
    const url = new URL(raw);
    const path = url.pathname.match(/^\/([A-Za-z0-9][A-Za-z0-9_-]{2,127})\/?$/);
    if (!path || (raw !== origin + '/' + path[1] && raw !== origin + '/' + path[1] + '/')) return null;
    return origin + '/' + path[1] + '/';
  } catch {
    return null;
  }
}

function readQuery(text) {
  const lines = text.split(/\r?\n/).map(line => line.trim()).filter(Boolean);
  if (text.length > 2048 || lines.length > 20) return null;
  const entries = [];
  for (const line of lines) {
    const separator = line.indexOf('=');
    const key = line.slice(0, Math.max(0, separator)).trim();
    if (!key || /[\u0000-\u001f\u007f]/.test(line)) return null;
    entries.push([key, line.slice(separator + 1)]);
  }
  return entries;
}

export function parseSettings({ baseUrl, action, query } = {}) {
  const base = readBase(String(baseUrl ?? '').trim());
  if (!base) return { error: 'Base URL에 기기 ID 바로 뒤까지의 HTTPS 주소를 입력하세요.' };
  const name = String(action ?? '').trim();
  if (name && !actionName(name)) return { error: '액션 이름에는 문자, 숫자, 공백, 점, 밑줄, 하이픈을 사용할 수 있습니다.' };
  const text = String(query ?? '').trim();
  if (!readQuery(text)) return { error: '쿼리는 한 줄에 하나씩 key=value 형식으로 입력하세요. 최대 20줄입니다.' };
  return { config: { baseUrl: base, action: name, query: text } };
}

export function parseQuickAction({ label, action, body } = {}) {
  const name = String(label ?? '').trim();
  if (!name || name.length > 48 || /[\u0000-\u001f\u007f]/.test(name)) return { error: '버튼 이름을 1~48자로 입력하세요.' };
  const identifier = String(action ?? '').trim();
  if (identifier && !actionName(identifier)) return { error: '트리거 이름에 문자, 숫자, 공백, 점, 밑줄, 하이픈을 사용하세요.' };
  const payload = String(body ?? '').trim();
  if (payload) {
    try {
      const value = JSON.parse(payload);
      if (payload.length > 4096 || !value || typeof value !== 'object' || Array.isArray(value)) throw new Error();
    } catch {
      return { error: '요청 본문은 4,096자 이내의 JSON 객체로 입력하세요.' };
    }
  }
  return { config: { label: name, action: identifier, body: payload } };
}

export function automationIntent(value) {
  const text = value.trim().replace(/[.!?。？！]+$/, '').trim();
  const slot = slots.find(item => item.label.replace(/\s+/g, '') === text.replace(/\s+/g, ''));
  if (slot) return { id: slot.id };
  const named = text.match(/^자동화\s*실행(?:\s+(.*))?$/);
  return named ? { name: named[1]?.trim() ?? '' } : null;
}

export function resolveAction(actions, intent, config) {
  const name = intent.name ?? '';
  let index = slots.findIndex(slot => intent.id ? slot.id === intent.id : slot.label === name);
  if (index < 0 && name) index = actions.findIndex(action => action.label === name);
  if (index < 0 && name) index = actions.findIndex(action => action.action === name);
  if (index < 0) return actionName(name) ? { label: name, action: name, body: '' } : null;
  const slot = slots[index];
  const action = actions[index];
  return { ...action, action: action.action || (slot.id === 'general' ? config.action : slot.label) };
}

export const quickActionId = index => slots[index].id;

export function buildWebhook(config, action) {
  const base = readBase(config.baseUrl);
  const query = readQuery(config.query);
  if (!base || !query || (action && !actionName(action))) throw new Error('웹훅 설정을 확인하세요.');
  const url = new URL(base + encodeURIComponent(action));
  url.search = new URLSearchParams(query).toString();
  return url.href;
}

export async function requestWebhook(config, action, signal) {
  const url = buildWebhook(config, action.action);
  const response = await fetch(url, {
    method: action.body ? 'POST' : 'GET', mode: 'cors', signal,
    ...(action.body ? { body: action.body, headers: { 'Content-Type': 'application/json' } } : {}),
    credentials: 'omit', cache: 'no-store', redirect: 'error', referrerPolicy: 'no-referrer',
  });
  return response.status;
}
