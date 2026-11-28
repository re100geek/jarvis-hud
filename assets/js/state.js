import { parseProvider } from './ai/providers.js';
import { defaultQuickActions, parseQuickAction, parseSettings } from './automation/macrodroid.js';

const storageName = 'jarvis-hud';
const version = 2;
export const layoutOrder = Object.freeze(['weather', 'schedule', 'launcher', 'automation', 'settings']);
export const defaultCity = Object.freeze({ name: '김해', latitude: 35.2342, longitude: 128.8894 });
const defaultLinks = [
  { id: 'studia', label: 'Studia AI', url: 'https://studia-ai-red.vercel.app', accent: 'cyan' },
  { id: 'dont-go-far', label: "Don't go far!", url: 'https://re100geek.github.io/dont-go-far/', accent: 'amber' },
];

export function localDate(date = new Date()) {
  return [date.getFullYear(), date.getMonth() + 1, date.getDate()]
    .map((value, i) => String(value).padStart(i === 0 ? 4 : 2, '0')).join('-');
}

function defaults() {
  const date = new Date();
  date.setDate(date.getDate() + 7);
  return {
    version, order: [...layoutOrder], collapsed: {}, provider: null, sound: false,
    automation: null, quickActions: defaultQuickActions(),
    city: { ...defaultCity }, weather: null, links: defaultLinks.map(link => ({ ...link })),
    events: [{ id: 'sample', title: 'Sample: project review', date: localDate(date), sample: true }],
  };
}

function migrate(saved, fallback) {
  if (!saved || typeof saved !== 'object') return fallback;
  if (saved.version !== undefined && ![0, 1, version].includes(saved.version)) return fallback;
  const order = Array.isArray(saved.order) ? saved.order.filter(id => layoutOrder.includes(id)) : [];
  const legacyDefault = saved.version !== version && order.join(',') === 'weather,schedule,launcher,settings';
  const nextOrder = legacyDefault ? [...layoutOrder] : [...new Set([...order, ...layoutOrder])];
  const city = saved.city;
  const validCity = city && typeof city.name === 'string' &&
    Number.isFinite(city.latitude) && Math.abs(city.latitude) <= 90 &&
    Number.isFinite(city.longitude) && Math.abs(city.longitude) <= 180;
  const { config, issues } = saved.provider ? parseProvider(saved.provider) : { config: null, issues: [] };
  return {
    ...fallback, version, order: nextOrder,
    collapsed: Object.fromEntries([...layoutOrder, 'core'].map(id => [id, saved.collapsed?.[id] === true])),
    provider: issues.length ? null : config,
    sound: saved.sound === true,
    automation: saved.automation ? parseSettings(saved.automation).config ?? null : null,
    quickActions: fallback.quickActions.map((item, index) =>
      parseQuickAction(saved.quickActions?.[index] ?? {}).config ?? item),
    city: validCity ? city : fallback.city,
    weather: validCity && saved.weather?.current?.time && saved.weather?.hourly?.time && saved.weather?.daily?.time
      ? saved.weather : null,
    links: Array.isArray(saved.links) ? saved.links.filter(item => item && typeof item.label === 'string') : fallback.links,
    events: Array.isArray(saved.events) ? saved.events.filter(item =>
      item && typeof item.title === 'string' && typeof item.date === 'string') : fallback.events,
  };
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
      return true;
    },
    resetSettings() {
      return this.update({ order: [...layoutOrder], collapsed: {}, provider: null, sound: false,
        automation: null, quickActions: defaultQuickActions(),
        city: { ...defaultCity }, weather: null }, { requireStorage: true });
    },
  };
}
