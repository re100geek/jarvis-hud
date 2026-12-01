import { parseProvider } from './ai/providers.js';
import { defaultQuickActions, parseQuickAction, parseSettings } from './automation/macrodroid.js';

const storageName = 'jarvis-hud';
export const stateVersion = 4;
export const appVersion = '1.7';
export const layoutOrder = Object.freeze(['weather', 'routine', 'schedule', 'launcher', 'automation', 'settings']);
export const defaultCity = Object.freeze({ name: '김해', latitude: 35.2342, longitude: 128.8894 });
const defaultLinks = [
  { id: 'studia', label: 'Studia AI', url: 'https://studia-ai-red.vercel.app', accent: 'cyan' },
  { id: 'dont-go-far', label: "Don't go far!", url: 'https://re100geek.github.io/dont-go-far/', accent: 'amber' },
];
const weekdays = [1, 2, 3, 4, 5];
// Every shipped sample is plainly generic: no school name, no real timetable.
const sampleTable = {
  1: ['국어', '수학', '영어', '통합과학', '한국사', '기술·가정', '음악'],
  2: ['수학', '영어', '국어', '통합과학', '체육', '미술', '정보'],
  3: ['영어', '국어', '수학', '한국사', '통합사회', '과학탐구', '자율'],
  4: ['통합과학', '수학', '영어', '국어', '음악', '체육', '진로'],
  5: ['국어', '영어', '수학', '통합과학', '한국사', '동아리', '자율'],
};
const samplePeriods = ['08:50', '09:40', '10:30', '11:20', '12:10', '13:10', '14:00'];

export function localDate(date = new Date()) {
  return [date.getFullYear(), date.getMonth() + 1, date.getDate()]
    .map((value, i) => String(value).padStart(i === 0 ? 4 : 2, '0')).join('-');
}

function offsetDate(days) {
  const date = new Date();
  date.setDate(date.getDate() + days);
  return localDate(date);
}

export function defaultRoutine() {
  return {
    label: '서울고 1학년',
    periods: [...samplePeriods],
    table: Object.fromEntries(weekdays.map(day => [day, [...sampleTable[day]]])),
    exams: [{ id: 'sample-exam', title: '예시: 2학기 지필고사', date: offsetDate(9), sample: true }],
  };
}

function defaults() {
  return {
    version: stateVersion, order: [...layoutOrder], collapsed: {}, provider: null, sound: false,
    onboardingDismissed: false, onboardingUsed: false, performance: 'auto', presets: [],
    automation: null, quickActions: defaultQuickActions(), commandHistory: [],
    city: { ...defaultCity }, weather: null, links: defaultLinks.map(link => ({ ...link })),
    events: [{ id: 'sample', title: 'Sample: project review', date: offsetDate(7), sample: true }],
    routine: defaultRoutine(),
  };
}

const clockTime = /^([01]\d|2[0-3]):[0-5]\d$/;

function sanitizeRoutine(saved, fallback) {
  if (!saved || typeof saved !== 'object') return fallback;
  const label = typeof saved.label === 'string' && saved.label.trim()
    ? saved.label.trim().slice(0, 40) : fallback.label;
  const periods = Array.isArray(saved.periods) && saved.periods.length &&
    saved.periods.every(value => typeof value === 'string' && clockTime.test(value))
    ? saved.periods.slice(0, 12) : fallback.periods;
  const table = {};
  for (const day of weekdays) {
    const row = saved.table?.[day];
    // A day missing from a saved or imported routine stays empty; the sample
    // table only fills in when there is no saved routine at all.
    table[day] = Array.isArray(row)
      ? row.filter(value => typeof value === 'string' && value.trim())
        .map(value => value.trim().slice(0, 24)).slice(0, periods.length)
      : [];
  }
  const exams = Array.isArray(saved.exams) ? saved.exams.flatMap(item => {
    if (!item || typeof item.title !== 'string' || typeof item.date !== 'string') return [];
    const title = item.title.trim().slice(0, 48);
    if (!title || !/^\d{4}-\d{2}-\d{2}$/.test(item.date)) return [];
    return [{ id: typeof item.id === 'string' && /^[\w-]{1,64}$/.test(item.id) ? item.id : 'exam-' + item.date,
      title, date: item.date, sample: item.sample === true }];
  }).slice(0, 20) : fallback.exams;
  return { label, periods: [...periods], table, exams };
}

function migrate(saved, fallback) {
  if (!saved || typeof saved !== 'object') return fallback;
  if (saved.version !== undefined && ![0, 1, 2, 3, stateVersion].includes(saved.version)) return fallback;
  const order = Array.isArray(saved.order) ? saved.order.filter(id => layoutOrder.includes(id)) : [];
  if (saved.version !== stateVersion && !order.includes('routine')) {
    order.splice(order.includes('weather') ? order.indexOf('weather') + 1 : 1, 0, 'routine');
  }
  const nextOrder = [...new Set([...order, ...layoutOrder])];
  const city = saved.city;
  const validCity = city && typeof city.name === 'string' &&
    Number.isFinite(city.latitude) && Math.abs(city.latitude) <= 90 &&
    Number.isFinite(city.longitude) && Math.abs(city.longitude) <= 180;
  const { config, issues } = saved.provider ? parseProvider(saved.provider) : { config: null, issues: [] };
  return {
    ...fallback, version: stateVersion, order: nextOrder,
    collapsed: Object.fromEntries([...layoutOrder, 'core'].map(id => [id, saved.collapsed?.[id] === true])),
    provider: issues.length ? null : config,
    sound: saved.sound === true,
    automation: saved.automation ? parseSettings(saved.automation).config ?? null : null,
    quickActions: migrateActions(saved, fallback.quickActions),
    commandHistory: cleanHistory(saved.commandHistory),
    presets: sanitizePresets(saved.presets),
    performance: ['auto', 'eco', 'max'].includes(saved.performance) ? saved.performance : 'auto',
    onboardingDismissed: saved.onboardingDismissed === true, onboardingUsed: saved.onboardingUsed === true,
    city: validCity ? city : fallback.city,
    weather: validCity && saved.weather?.current?.time && saved.weather?.hourly?.time && saved.weather?.daily?.time
      ? saved.weather : null,
    links: Array.isArray(saved.links) ? saved.links.filter(item => item && typeof item.label === 'string') : fallback.links,
    events: Array.isArray(saved.events) ? saved.events.filter(item =>
      item && typeof item.title === 'string' && typeof item.date === 'string') : fallback.events,
    routine: sanitizeRoutine(saved.routine, fallback.routine),
  };
}

function migrateActions(saved, defaults) {
  if (saved.version !== stateVersion) return defaults.map((item, index) => ({
    ...item, ...parseQuickAction(saved.quickActions?.[index] ?? {}).config,
  }));
  if (!Array.isArray(saved.quickActions)) return defaults;
  const seen = new Set();
  return saved.quickActions.flatMap(item => {
    if (!item || typeof item.id !== 'string' || !/^[\w-]{1,64}$/.test(item.id) || seen.has(item.id)) return [];
    const { config } = parseQuickAction(item);
    if (!config) return [];
    seen.add(item.id);
    return [{ id: item.id, ...config }];
  });
}

const presetLimit = 6;
const secretish = /https?:\/\/|[?&#]key=|\b(?:authorization|bearer)\s|\bs[k]-/i;

// A pinned chip is a command the user saved by hand: short label, short
// command, no URL and no key. Anything else is dropped on load and on import.
export function sanitizePresets(items) {
  if (!Array.isArray(items)) return [];
  const seen = new Set();
  const out = [];
  for (const item of items) {
    if (!item || typeof item.label !== 'string' || typeof item.command !== 'string') continue;
    if (typeof item.id !== 'string' || !/^[\w-]{1,64}$/.test(item.id)) continue;
    const label = item.label.trim().slice(0, 14);
    const command = item.command.trim().slice(0, 200);
    if (!label || !command || secretish.test(command)) continue;
    const key = command.normalize('NFC').toLowerCase().replace(/\s+/g, ' ');
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({ id: item.id, label, command });
    if (out.length >= presetLimit) break;
  }
  return out;
}

function cleanHistory(items) {
  if (!Array.isArray(items)) return [];
  const safe = items.filter(item => typeof item === 'string').map(item => item.trim()).filter(item =>
    item.length > 0 && item.length <= 2000 && !secretish.test(item));
  const seen = new Set();
  return safe.filter(item => {
    const key = item.normalize('NFC').toLowerCase().replace(/\s+/g, ' ');
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  }).slice(0, 5);
}

// Backup restore runs the same validation a reload does, so an imported file
// can never introduce a field the app does not already understand.
export function sanitizeState(value) {
  return migrate(value, defaults());
}

export function createStore() {
  const fallback = defaults();
  let state = fallback;
  try {
    state = migrate(JSON.parse(localStorage.getItem(storageName)), fallback);
  } catch {
    // Storage access may be restricted by the browser.
  }
  return {
    get value() { return state; },
    update(changes, { requireStorage = false } = {}) {
      const next = { ...state, ...changes };
      try {
        localStorage.setItem(storageName, JSON.stringify(next));
      } catch {
        if (!requireStorage) state = next;
        return false;
      }
      state = next;
      // Panels that read across widgets (the glance strip) follow every write
      // without each widget having to call them.
      document.dispatchEvent(new CustomEvent('hud-state', { detail: { keys: Object.keys(changes) } }));
      return true;
    },
    canWrite() {
      const probe = storageName + ':probe';
      try { localStorage.setItem(probe, '1'); localStorage.removeItem(probe); return true; }
      catch { return false; }
    },
    rememberCommand(command) {
      const entry = cleanHistory([command]);
      if (entry.length) this.update({ commandHistory: cleanHistory([...entry, ...state.commandHistory]) });
    },
    resetSettings() {
      return this.update({ order: [...layoutOrder], collapsed: {}, provider: null, sound: false,
        onboardingDismissed: false, onboardingUsed: false, performance: 'auto', presets: [],
        automation: null, quickActions: defaultQuickActions(), commandHistory: [],
        city: { ...defaultCity }, weather: null }, { requireStorage: true });
    },
  };
}
