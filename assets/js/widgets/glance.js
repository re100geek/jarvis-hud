import { localDate } from '../state.js';
import { button, element } from '../ui.js';
import { currentSlot, dDay, nextSchoolDay } from './routine.js';
import { daysUntil } from './schedule.js';
import { adviceFor } from './weather-advice.js';
import { conditions } from './weather-data.js';

const dayLabels = ['일', '월', '화', '수', '목', '금', '토'];
const widgetNames = { routine: '루틴', weather: '날씨', schedule: '일정' };

const clock = minutes =>
  String(Math.floor(minutes / 60)).padStart(2, '0') + ':' + String(minutes % 60).padStart(2, '0');

function minutesOf(date) {
  return date.getHours() * 60 + date.getMinutes();
}

// The three questions a phone HUD has to answer before the user scrolls:
// which class is now, what to expect outside, and what is next. Each answer is
// also the one-tap way into the widget that explains it.
export function routineLine(routine, now = new Date()) {
  const state = currentSlot(routine, now);
  if (state.kind === 'now') {
    const left = state.slot.finish - minutesOf(now);
    return {
      label: '지금', value: (state.slot.index + 1) + '교시 ' + state.slot.subject,
      detail: (left <= 1 ? '곧 끝' : left + '분') + (state.next ? ' · 다음 ' + state.next.subject : ''),
      tone: 'live', target: 'routine',
    };
  }
  if (state.kind === 'before') {
    const away = state.slot.begin - minutesOf(now);
    return {
      label: '곧', value: (state.slot.index + 1) + '교시 ' + state.slot.subject,
      detail: clock(state.slot.begin) + (away <= 90 ? ' · ' + away + '분 후' : ' 시작'),
      tone: 'live', target: 'routine',
    };
  }
  const next = nextSchoolDay(routine, now);
  return {
    label: '오늘', value: state.kind === 'done' ? '수업 끝' : '수업 없음',
    detail: next ? '다음 ' + dayLabels[next.day] + ' 1교시 ' + next.first.subject : '시간표를 편집하세요.',
    tone: 'idle', target: 'routine',
  };
}

export function weatherLine(data) {
  const current = data?.current;
  if (!current || !Number.isFinite(current.temperature_2m)) {
    return { label: '날씨', value: '—', detail: '불러오는 중', tone: 'idle', target: 'weather' };
  }
  const [condition] = conditions.get(current.weather_code) ?? ['기상 정보 없음'];
  const advice = adviceFor(data);
  // "흐림" is already the value; the strip needs the part that changes a decision.
  const parts = advice ? advice.text.split(' · ').filter(part => part && part !== '하늘 흐림') : [];
  const detail = parts[0] ?? (Number.isFinite(current.relative_humidity_2m)
    ? '습도 ' + Math.round(current.relative_humidity_2m) + '%' : '관측 ' + current.time.slice(11, 16));
  return {
    label: '날씨', value: Math.round(current.temperature_2m) + '° ' + condition, detail,
    tone: advice?.tone === 'alert' ? 'alert' : 'idle', target: 'weather',
  };
}

export function scheduleLine(store, today = localDate()) {
  const upcoming = store.value.events
    .filter(item => item && !item.archived && !item.sample && item.date >= today)
    .sort((a, b) => (a.date + (a.time || '')).localeCompare(b.date + (b.time || '')));
  if (upcoming.length) {
    const next = upcoming[0];
    const days = daysUntil(next.date, today);
    const when = days === 0 ? '오늘' : dDay(next.date, today);
    return {
      label: '다음 일정', value: next.title,
      detail: when + (next.time ? ' ' + next.time : '') + (days > 0 ? ' · ' + next.date.slice(5).replace('-', '/') : ''),
      tone: days <= 1 ? 'alert' : 'idle', target: 'schedule',
    };
  }
  const exam = store.value.routine.exams
    .filter(item => !item.sample && item.date >= today)
    .sort((a, b) => a.date.localeCompare(b.date))[0];
  if (exam) {
    return { label: '시험', value: exam.title, detail: dDay(exam.date, today), tone: 'alert', target: 'routine' };
  }
  return { label: '일정', value: '없음', detail: '일정 추가', tone: 'idle', target: 'schedule' };
}

export function mountGlance(store, { select }) {
  const host = document.querySelector('#glance');
  if (!host) return { render() {} };
  const slots = ['routine', 'weather', 'schedule'].map(id => {
    const node = button(null, null, 'glance-item');
    node.dataset.glance = id;
    node.dataset.target = id;
    const label = element('span', 'glance-label');
    const value = element('span', 'glance-value');
    const detail = element('span', 'glance-detail');
    node.append(label, value, detail);
    node.addEventListener('click', () => select(node.dataset.target));
    host.append(node);
    return { node, label, value, detail };
  });
  const byId = Object.fromEntries(slots.map((slot, index) => [['routine', 'weather', 'schedule'][index], slot]));

  function paint(id, data) {
    const slot = byId[id];
    if (!slot) return;
    slot.label.textContent = data.label;
    slot.value.textContent = data.value;
    slot.detail.textContent = data.detail;
    slot.node.dataset.target = data.target ?? id;
    slot.node.dataset.tone = data.tone ?? 'idle';
    slot.node.setAttribute('aria-label',
      [data.label, data.value, data.detail].filter(Boolean).join(' · ') + ' · ' + widgetNames[data.target ?? id] + ' 위젯 열기');
    slot.node.title = slot.node.getAttribute('aria-label');
  }

  function render() {
    const now = new Date();
    paint('routine', routineLine(store.value.routine, now));
    paint('weather', weatherLine(store.value.weather));
    paint('schedule', scheduleLine(store, localDate(now)));
  }

  document.addEventListener('hud-state', render);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) render(); });
  setInterval(() => { if (!document.hidden) render(); }, 30000);
  // Anchored scrolling and the sticky strip need its real height, not a guess.
  new ResizeObserver(([entry]) => {
    const height = Math.ceil(entry.borderBoxSize?.[0]?.blockSize ?? host.getBoundingClientRect().height);
    document.documentElement.style.setProperty('--glance', height + 'px');
  }).observe(host);
  render();
  return { render };
}
