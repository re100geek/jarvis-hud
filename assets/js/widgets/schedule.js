import { localDate } from '../state.js';
import { button, element } from '../ui.js';
import { contextSheet } from '../input/touch.js';
import { editor } from './editors.js';

const dayMs = 86_400_000;

export function daysUntil(date, today = localDate()) {
  return Math.round((Date.parse(date) - Date.parse(today)) / dayMs);
}

function dDay(date, today) {
  const days = daysUntil(date, today);
  return days === 0 ? 'D-DAY' : days > 0 ? 'D−' + days : 'D+' + Math.abs(days);
}

export function mountSchedule(card, store, announce) {
  const output = element('div', 'stack');
  const add = button('일정 추가', 'plus', 'wide-button');
  const archiveToggle = button('보관함 열기');
  const tools = element('div', 'actions');
  tools.append(add, archiveToggle);
  card.body.append(output, tools);
  let archive = false;

  function save(events, message) {
    const stored = store.update({ events });
    announce(stored ? message : '일정을 현재 세션에만 보관했습니다.');
    render();
  }

  function edit(item) {
    editor(item ? '일정 수정' : '일정 추가', [
      ['title', '제목', 'text', item?.title, true],
      ['date', '날짜', 'date', item?.date ?? localDate(), true],
      ['time', '시간 (선택)', 'time', item?.time],
      ['tag', '태그 (선택)', 'text', item?.tag],
    ], values => {
      if (!values.title.trim()) return '제목을 입력하세요.';
      const next = { ...item, ...values, title: values.title.trim(), sample: false,
        id: item?.id ?? crypto.randomUUID() };
      const events = store.value.events;
      save(item ? events.map(value => value.id === item.id ? next : value) : [...events, next], '일정 저장 완료');
    });
  }

  function actions(item) {
    const events = store.value.events;
    contextSheet(item.title, [
      ['수정', () => edit(item)],
      [item.archived ? '일정으로 복원' : '보관하기', () => save(events.map(value =>
        value.id === item.id ? { ...value, archived: !item.archived } : value), '일정 상태 변경')],
      ['삭제', () => save(events.filter(value => value.id !== item.id), '일정 삭제 완료')],
    ]);
  }

  function row(item, today) {
    const entry = element('li', 'data-row');
    const details = element('div');
    details.append(element('b', '', item.title), element('p', 'technical muted',
      [item.date, item.time, item.tag].filter(Boolean).join(' · ')));
    const control = button(dDay(item.date, today), null, 'day-control');
    control.setAttribute('aria-label', item.title + ' 일정 관리 · ' + control.textContent);
    control.addEventListener('click', () => actions(item));
    entry.append(details, control);
    return entry;
  }

  function render() {
    const today = localDate();
    const entries = [...store.value.events].sort((a, b) =>
      (a.date + (a.time || '')).localeCompare(b.date + (b.time || '')));
    const actual = entries.filter(item => !item.archived && !item.sample);
    const upcoming = actual.filter(item => item.date >= today);
    const past = actual.filter(item => item.date < today);
    const sample = entries.find(item => item.sample && !item.archived);
    const visible = archive ? entries.filter(item => item.archived) : upcoming.slice(0, 3);
    const section = element('ul', 'data-list');
    visible.forEach(item => section.append(row(item, today)));
    output.replaceChildren(element('h3', 'eyebrow', archive ? '보관함' : '다음 일정'));
    if (visible.length) output.append(section);
    else output.append(element('p', 'empty muted', archive ? '보관한 일정이 없습니다.' : '예정된 일정이 없습니다. 일정 추가에서 날짜를 등록하세요.'));
    if (!archive && upcoming.length) {
      const strip = element('ul', 'day-strip');
      upcoming.slice(0, 3).forEach(item => {
        const mark = element('li');
        mark.append(element('strong', 'technical', dDay(item.date, today)), element('span', '', item.title));
        strip.append(mark);
      });
      output.append(strip);
    }
    if (!archive && past.length) {
      const list = element('ul', 'data-list');
      past.forEach(item => list.append(row(item, today)));
      output.append(element('h3', 'eyebrow', '지난 일정'), list);
    }
    if (!archive && sample) {
      const list = element('ul', 'data-list sample');
      list.append(row(sample, today));
      output.append(list);
    }
    archiveToggle.textContent = archive ? '다음 일정 보기' : '보관함 열기';
    card.summary.textContent = upcoming.length ? upcoming[0].title + ' · ' + dDay(upcoming[0].date, today) : '예정된 일정 없음';
    card.dot.classList.toggle('ready', upcoming.length > 0);
  }

  add.addEventListener('click', () => edit());
  archiveToggle.addEventListener('click', () => { archive = !archive; render(); });
  document.addEventListener('visibilitychange', () => { if (!document.hidden) render(); });
  let renderedDate = localDate();
  setInterval(() => { if (localDate() !== renderedDate) { renderedDate = localDate(); render(); } }, 15000);
  render();
  return { render };
}
