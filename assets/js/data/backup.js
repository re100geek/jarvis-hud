import { appVersion, localDate, sanitizeState, stateVersion } from '../state.js';

export const backupFormat = 'jarvis-hud-backup';

// The export is a portable copy of the parts a user typed. The AI key and the
// MacroDroid device URL stay out on purpose: a downloaded file is easy to share
// by accident, and those two values are the only things here that are secrets.
export function buildBackup(state) {
  return {
    format: backupFormat,
    formatVersion: 1,
    app: appVersion,
    stateVersion,
    exportedAt: new Date().toISOString(),
    excluded: ['provider', 'automation'],
    data: {
      order: state.order,
      collapsed: state.collapsed,
      sound: state.sound,
      city: state.city,
      links: state.links,
      events: state.events,
      quickActions: state.quickActions,
      presets: state.presets,
      routine: state.routine,
      onboardingDismissed: state.onboardingDismissed,
    },
  };
}

export function serialize(state) {
  return JSON.stringify(buildBackup(state), null, 2);
}

export function parseBackup(text) {
  if (typeof text !== 'string' || text.length > 512000) return { error: '파일이 너무 큽니다. HUD에서 내보낸 JSON 파일인지 확인하세요.' };
  let value;
  try { value = JSON.parse(text); } catch { return { error: 'JSON을 읽을 수 없습니다. 파일이 손상되지 않았는지 확인하세요.' }; }
  if (!value || value.format !== backupFormat || !value.data || typeof value.data !== 'object') {
    return { error: 'J.A.R.V.I.S. HUD 백업 파일이 아닙니다.' };
  }
  const data = sanitizeState({ ...value.data, version: stateVersion });
  const subjects = [1, 2, 3, 4, 5]
    .reduce((total, day) => total + (data.routine.table[day]?.length ?? 0), 0);
  return {
    data,
    exportedAt: typeof value.exportedAt === 'string' ? value.exportedAt : '',
    counts: {
      events: data.events.length,
      links: data.links.length,
      quickActions: data.quickActions.length,
      presets: data.presets.length,
      exams: data.routine.exams.length,
      subjects,
      city: data.city.name,
    },
  };
}

export function applyBackup(store, data) {
  const patch = {
    order: data.order, collapsed: data.collapsed, sound: data.sound,
    city: data.city, weather: null, links: data.links, events: data.events,
    quickActions: data.quickActions, routine: data.routine,
    presets: data.presets,
    onboardingDismissed: data.onboardingDismissed,
  };
  return store.update(patch, { requireStorage: true });
}

export function downloadBackup(store) {
  const blob = new Blob([serialize(store.value)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  const name = 'jarvis-hud-backup-' + localDate() + '.json';
  link.href = url;
  link.download = name;
  link.rel = 'noopener';
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
  return name;
}

export function describeCounts(counts) {
  return '일정 ' + counts.events + ' · 링크 ' + counts.links + ' · 빠른 실행 ' + counts.quickActions +
    ' · 고정 ' + counts.presets + ' · 시험 ' + counts.exams + ' · 과목 ' + counts.subjects + ' · 도시 ' + counts.city;
}
