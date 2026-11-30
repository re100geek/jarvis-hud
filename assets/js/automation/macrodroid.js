export const basePlaceholder = 'https://trigger.macrodroid.com/<device-id>/';
const origin = new URL(basePlaceholder).origin;
const slots = [
  { id: 'open-app', label: '앱 열어' },
  { id: 'focus', label: '집중 모드' },
  { id: 'general', label: '모바일 자동화' },
];

export const defaultQuickActions = () => slots.map(({ id, label }) => ({ id, label, action: '', body: '' }));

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

const reserved = new Set(['날씨', '일정', '전체정리', '초기화']);
const fold = value => String(value ?? '').trim().toLowerCase();
const compact = value => String(value ?? '').replace(/\s+/g, '');
const openVerb = /^(.*?)\s*(열어줘|열어|켜줘|켜|실행해|실행)$/u;

// A bare trigger name typed into the command bar (e.g. "open gpt") must stay
// short and imperative, so long sentences and questions are left to the AI.
export function automationIntent(value, actions = [], macrodroidConfig = null) {
  const original = String(value ?? '').trim();
  if (!original) return null;
  const text = original.replace(/[.!?。？！]+$/, '').trim();
  if (!text) return null;
  const named = text.match(/^자동화\s*실행(?:\s+(.*))?$/);
  if (named) return { name: named[1]?.trim() ?? '' };
  const list = Array.isArray(actions) ? actions : [];
  const typed = fold(text);
  const match = list.find(item => [item.label, item.action].some(entry => entry && fold(entry) === typed));
  if (match) return { id: match.id };
  const slot = slots.find(item => compact(item.label) === compact(text));
  if (slot) return { id: slot.id };
  const configured = String(macrodroidConfig?.action ?? '').trim();
  if (configured && fold(configured) === typed) return { name: configured };
  if (!macrodroidConfig?.baseUrl || text.length > 40 || /[?？]/.test(original)) return null;
  const command = (target) => {
    const name = target.trim();
    if (!name || name.split(/\s+/).length > 3 || reserved.has(compact(name))) return null;
    return { name };
  };
  const verb = text.match(openVerb);
  if (verb && verb[1]) return command(verb[1]);
  const open = text.match(/^open\s+(\S+(?:\s+\S+){0,2})$/iu);
  return open ? (actionName(text) ? { name: text } : command(open[1])) : null;
}

export function resolveAction(actions, intent, config) {
  const list = Array.isArray(actions) ? actions : [];
  const name = String(intent?.name ?? '').trim();
  const id = intent?.id;
  const slot = slots.find(item => id ? id === item.id : fold(item.label) === fold(name));
  const item = id ? list.find(action => action.id === id) :
    list.find(action => fold(action.label) === fold(name)) ??
    list.find(action => action.action && fold(action.action) === fold(name)) ??
    list.find(action => action.id === slot?.id);
  if (item || slot) {
    const action = item ?? { id: slot.id, label: slot.label, action: '', body: '' };
    const fallback = action.id === 'general' ? String(config?.action ?? '') : action.label;
    return { ...action, action: action.action || fallback };
  }
  return actionName(name) ? { label: name, action: name, body: '' } : null;
}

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

export const notificationAction = 'notify';

// The phone-side macro has a webhook trigger named notify and an "알림 표시"
// action. Title and text travel as query parameters so one saved trigger can
// raise any notification the HUD asks for.
export function buildNotificationUrl(config, { title, text } = {}) {
  const base = readBase(config?.baseUrl);
  if (!base) return null;
  const params = new URLSearchParams(readQuery(config?.query ?? '') ?? []);
  params.set('title', String(title ?? '').trim().slice(0, 80));
  params.set('text', String(text ?? '').trim().slice(0, 200));
  const url = new URL(base + notificationAction);
  url.search = params.toString();
  return url.href;
}

export async function sendNotification(config, payload, signal) {
  const url = buildNotificationUrl(config, payload);
  if (!url) throw new Error('웹훅 주소가 없습니다.');
  const response = await fetch(url, {
    method: 'GET', mode: 'cors', signal, credentials: 'omit', cache: 'no-store',
    redirect: 'error', referrerPolicy: 'no-referrer',
  });
  return response.status;
}
