import { parseProvider, providers } from './providers.js';

const accepted = ['provider', 'key', 'baseUrl', 'model'];

export function connectFromHash(store, notify) {
  const hash = location.hash.slice(1);
  if (!hash || !hash.includes('=')) return false;
  history.replaceState(null, '', location.pathname + location.search);
  if (hash.length > 8192) { notify('연결 링크가 너무 깁니다.'); return false; }
  const params = new URLSearchParams(hash);
  const ignored = [...new Set([...params.keys()].filter(name => !accepted.includes(name)))].length;
  const repeated = accepted.some(name => params.getAll(name).length > 1);
  if (repeated) { notify('연결 링크에 중복 항목이 있습니다. 설정을 확인하세요.'); return false; }
  const raw = Object.fromEntries(accepted.map(name => [name, params.get(name)]));
  if (raw.provider?.toLowerCase() === 'omniroute') raw.provider = 'openrouter';
  const { config, issues } = parseProvider(raw);
  const notes = [...issues, ...(ignored ? ['알 수 없는 항목 ' + ignored + '개'] : [])];
  if (!config || !store.update({ provider: config }, { requireStorage: true })) {
    notify(config ? '연결 저장 실패 · 브라우저 저장 권한을 확인하세요.' : '연결 실패 · ' + notes.join(', '));
    return false;
  }
  notify('연결 완료 · ' + providers[config.provider].name +
    (notes.length ? ' · 무시된 항목 ' + notes.join(', ') : ''));
  return true;
}
