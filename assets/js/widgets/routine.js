import { daysUntil } from './schedule.js';
import { defaultRoutine, localDate } from '../state.js';
import { button, element, icon } from '../ui.js';
import { contextSheet } from '../input/touch.js';
import { editor } from './editors.js';

const dayLabels = ['일', '월', '화', '수', '목', '금', '토'];
const weekdayNames = { 월: 1, 화: 2, 수: 3, 목: 4, 금: 5, mon: 1, tue: 2, wed: 3, thu: 4, fri: 5 };
const periodMinutes = 50;

function toMinutes(value) {
  const [hour, minute] = value.split(':').map(Number);
  return hour * 60 + minute;
}

function clock(minutes) {
  return String(Math.floor(minutes / 60)).padStart(2, '0') + ':' + String(minutes % 60).padStart(2, '0');
}

export function dDay(date, today = localDate()) {
  const days = daysUntil(date, today);
  return days === 0 ? 'D-DAY' : days > 0 ? 'D−' + days : 'D+' + Math.abs(days);
}

// "월: 국어, 수학" per line keeps the editor one field instead of six.
export function parseTable(text, periods = 7) {
  const table = { 1: [], 2: [], 3: [], 4: [], 5: [] };
  const lines = String(text ?? '').split(/\r?\n/).map(line => line.trim()).filter(Boolean);
  for (const line of lines) {
    const match = line.match(/^([월화수목금월화수목금]|mon|tue|wed|thu|fri)\s*[:：]?\s*(.*)$/iu);
    if (!match) return { error: '각 줄을 "월: 국어, 수학" 형식으로 입력하세요.' };
    const day = weekdayNames[match[1].toLowerCase()];
    const subjects = match[2].split(/[,/·]+/).map(item => item.trim()).filter(Boolean);
    if (!subjects.length) return { error: dayLabels[day] + '요일 과목을 입력하세요.' };
    if (subjects.length > periods) return { error: dayLabels[day] + '요일 과목은 ' + periods + '개까지 입력할 수 있습니다.' };
    if (subjects.some(item => item.length > 24)) return { error: '과목 이름은 24자 이내로 입력하세요.' };
    table[day] = subjects;
  }
  if (!Object.values(table).some(row => row.length)) return { error: '시간표에 과목을 하나 이상 입력하세요.' };
  return { table };
}

export function parsePeriods(text) {
  const values = String(text ?? '').split(/[,\s]+/).map(item => item.trim()).filter(Boolean);
  if (!values.length) return { error: '교시 시작 시각을 하나 이상 입력하세요.' };
  if (values.length > 12) return { error: '교시는 12개까지 입력할 수 있습니다.' };
  if (!values.every(value => /^([01]\d|2[0-3]):[0-5]\d$/.test(value))) return { error: '시각은 08:50 형식으로 입력하세요.' };
  return { periods: values };
}

function tableText(table) {
  return [1, 2, 3, 4, 5]
    .map(day => dayLabels[day] + ': ' + (table[day] ?? []).join(', '))
    .join('\n');
}

function slotsFor(routine, day) {
  const subjects = routine.table[day] ?? [];
  return routine.periods.slice(0, subjects.length).map((start, index) => {
    const begin = toMinutes(start);
    const next = routine.periods[index + 1];
    const finish = next ? Math.min(begin + periodMinutes, toMinutes(next)) : begin + periodMinutes;
    return { index, subject: subjects[index], begin, finish, start };
  });
}

export function currentSlot(routine, date = new Date()) {
  const day = date.getDay();
  const minutes = date.getHours() * 60 + date.getMinutes();
  const slots = slotsFor(routine, day);
  const index = slots.findIndex(slot => minutes >= slot.begin && minutes < slot.finish);
  if (index >= 0) return { kind: 'now', day, slot: slots[index], next: slots[index + 1] };
  const upcoming = slots.find(slot => minutes < slot.begin);
  if (upcoming) return { kind: 'before', day, next: upcoming, slot: upcoming };
  if (!slots.length) return { kind: 'free', day };
  return { kind: 'done', day };
}

export function nextSchoolDay(routine, date = new Date()) {
  for (let offset = 1; offset <= 7; offset += 1) {
    const probe = new Date(date);
    probe.setDate(probe.getDate() + offset);
    const day = probe.getDay();
    const slots = slotsFor(routine, day);
    if (slots.length) return { day, offset, first: slots[0] };
  }
  return null;
}

export function mountRoutine(card, store, announce) {
  const now = element('section', 'routine-now');
  const gridHost = element('div', 'routine-grid-host');
  const exams = element('div', 'routine-exams');
  const actions = element('div', 'actions');
  const edit = button('시간표 편집', 'routine', 'wide-button');
  const addExam = button('시험 추가', 'exam');
  const restore = button('예시 복원', 'update');
  actions.append(edit, addExam, restore);
  card.body.append(now, gridHost, exams, actions);

  function saveRoutine(routine, message) {
    const saved = store.update({ routine });
    render();
    announce(saved ? message : message + ' · 현재 세션에만 보관했습니다.');
  }

  function editRoutine(routine) {
    editor('시간표 편집', [
      ['label', '표시 이름', 'text', routine.label, true],
      ['periods', '교시 시작 시각 · 쉼표로 구분', 'text', routine.periods.join(', '), true],
      ['table', '시간표 · 한 줄에 요일: 과목, 과목', 'textarea', tableText(routine.table), true],
    ], values => {
      const label = values.label.trim();
      if (!label || label.length > 40) return '표시 이름을 1~40자로 입력하세요.';
      const periodResult = parsePeriods(values.periods);
      if (periodResult.error) return periodResult.error;
      const tableResult = parseTable(values.table, periodResult.periods.length);
      if (tableResult.error) return tableResult.error;
      saveRoutine({ ...routine, label, periods: periodResult.periods, table: tableResult.table }, '시간표 저장 완료');
    });
  }

  function editExam(item) {
    editor(item ? '시험 수정' : '시험 추가', [
      ['title', '시험 이름', 'text', item?.title, true],
      ['date', '날짜', 'date', item?.date ?? localDate(), true],
    ], values => {
      const title = values.title.trim();
      if (!title) return '시험 이름을 입력하세요.';
      const next = { id: item?.id ?? crypto.randomUUID(), title: title.slice(0, 48),
        date: values.date, sample: false };
      const list = store.value.routine.exams;
      saveRoutine({ ...store.value.routine, exams: item
        ? list.map(value => value.id === item.id ? next : value)
        : [...list, next] }, '시험 저장 완료');
    });
  }

  function examMenu(item) {
    contextSheet(item.title + ' · ' + dDay(item.date), [
      ['수정', () => editExam(item)],
      ['삭제', () => saveRoutine({ ...store.value.routine,
        exams: store.value.routine.exams.filter(value => value.id !== item.id) }, '시험 삭제 완료')],
    ]);
  }

  function renderNow(routine) {
    const today = new Date();
    const state = currentSlot(routine, today);
    now.replaceChildren();
    const stamp = element('p', 'technical muted routine-stamp');
    const update = () => {
      stamp.textContent = routine.label + ' · ' + localDate() + ' (' + dayLabels[today.getDay()] + ')';
    };
    update();
    now.dataset.state = state.kind;
    const headline = element('p', 'routine-headline');
    const detail = element('p', 'routine-detail muted');
    if (state.kind === 'now') {
      const left = state.slot.finish - (today.getHours() * 60 + today.getMinutes());
      headline.append(element('span', 'routine-period', (state.slot.index + 1) + '교시'),
        element('strong', 'routine-subject', state.slot.subject));
      detail.textContent = clock(state.slot.begin) + '–' + clock(state.slot.finish) + ' · ' +
        (left <= 1 ? '곧 끝납니다' : left + '분 남음') +
        (state.next ? ' · 다음 ' + state.next.subject : '');
      const meter = element('div', 'routine-meter');
      meter.setAttribute('role', 'progressbar');
      meter.setAttribute('aria-label', (state.slot.index + 1) + '교시 진행률');
      meter.setAttribute('aria-valuemin', '0');
      meter.setAttribute('aria-valuemax', '100');
      const progress = Math.round((today.getHours() * 60 + today.getMinutes() - state.slot.begin) /
        Math.max(1, state.slot.finish - state.slot.begin) * 100);
      meter.setAttribute('aria-valuenow', String(progress));
      meter.append(element('span'));
      meter.firstElementChild.style.width = progress + '%';
      now.append(stamp, headline, detail, meter);
    } else if (state.kind === 'before') {
      const away = state.slot.begin - (today.getHours() * 60 + today.getMinutes());
      headline.append(element('span', 'routine-period', (state.slot.index + 1) + '교시'),
        element('strong', 'routine-subject', state.slot.subject));
      detail.textContent = clock(state.slot.begin) + ' 시작 · ' + away + '분 후';
      now.append(stamp, headline, detail);
    } else if (state.kind === 'done') {
      const next = nextSchoolDay(routine, today);
      headline.append(element('strong', 'routine-subject', '오늘 수업 끝'));
      detail.textContent = next ? '다음 ' + dayLabels[next.day] + '요일 1교시 ' + next.first.subject : '다음 수업이 없습니다.';
      now.append(stamp, headline, detail);
    } else if (state.kind === 'free') {
      const next = nextSchoolDay(routine, today);
      headline.append(element('strong', 'routine-subject', '오늘은 수업 없음'));
      detail.textContent = next ? '다음 ' + dayLabels[next.day] + '요일 1교시 ' + next.first.subject : '시간표를 편집해 수업을 추가하세요.';
      now.append(stamp, headline, detail);
    } else {
      headline.append(element('strong', 'routine-subject', '오늘 수업 없음'));
      detail.textContent = '시간표를 편집해 수업을 추가하세요.';
      now.append(stamp, headline, detail);
    }
  }

  function renderGrid(routine) {
    const today = new Date();
    const state = currentSlot(routine, today);
    const table = element('table', 'routine-grid');
    table.append(element('caption', 'sr-only', '주간 시간표'));
    const head = element('thead');
    const headRow = element('tr');
    headRow.append(element('th', 'routine-corner', '교시'));
    for (const day of [1, 2, 3, 4, 5]) {
      const cell = element('th', '', dayLabels[day]);
      cell.scope = 'col';
      if (day === today.getDay()) {
        cell.classList.add('is-today');
        cell.setAttribute('aria-current', 'date');
      }
      headRow.append(cell);
    }
    head.append(headRow);
    const body = element('tbody');
    routine.periods.forEach((start, index) => {
      const row = element('tr');
      if (state.kind === 'now' && state.slot.index === index) row.classList.add('is-now');
      const label = element('th', 'routine-time', String(index + 1));
      label.scope = 'row';
      label.append(element('span', 'technical muted', start));
      row.append(label);
      for (const day of [1, 2, 3, 4, 5]) {
        const subject = routine.table[day]?.[index] ?? '';
        const cell = element('td', subject ? '' : 'is-empty', subject || '·');
        if (day === today.getDay()) cell.classList.add('is-today');
        row.append(cell);
      }
      body.append(row);
    });
    table.append(head, body);
    gridHost.replaceChildren(table);
    const hasCells = [1, 2, 3, 4, 5].some(day => (routine.table[day] ?? []).length);
    gridHost.append(element('p', 'routine-footnote muted technical',
      hasCells ? '오늘 열은 시안 테두리 · 현재 교시는 밝게 표시' : '과목이 비어 있습니다. 시간표 편집으로 채우세요.'));
  }

  function renderExams(routine) {
    const today = localDate();
    const list = [...routine.exams].filter(item => daysUntil(item.date, today) >= -1)
      .sort((a, b) => a.date.localeCompare(b.date)).slice(0, 3);
    exams.replaceChildren(element('h3', 'eyebrow', '시험 D-day'));
    if (!list.length) {
      exams.append(element('p', 'empty muted', '등록된 시험이 없습니다. 시험 추가로 날짜를 등록하세요.'));
      return;
    }
    const strip = element('ul', 'day-strip routine-exam-strip');
    list.forEach(item => {
      const chip = element('li');
      chip.append(element('strong', 'technical', dDay(item.date, today)),
        element('span', '', item.title),
        element('small', 'muted technical', item.date.slice(5).replace('-', '/') +
          (item.sample ? ' · 예시' : '')));
      const control = button((item.title + ' 시험 관리'), 'settings', 'icon-button');
      control.classList.add('routine-exam-button');
      control.addEventListener('click', () => examMenu(item));
      chip.append(control);
      strip.append(chip);
    });
    exams.append(strip);
  }

  function render() {
    const routine = store.value.routine;
    renderNow(routine);
    renderGrid(routine);
    renderExams(routine);
    const state = currentSlot(routine, new Date());
    const label = state.kind === 'now' ? (state.slot.index + 1) + '교시 ' + state.slot.subject
      : state.kind === 'before' ? '다음 ' + (state.slot.index + 1) + '교시 ' + state.slot.subject
        : state.kind === 'done' ? '오늘 수업 끝' : '오늘 수업 없음';
    card.summary.textContent = label;
    card.dot.classList.toggle('ready', state.kind === 'now' || state.kind === 'before');
  }

  edit.addEventListener('click', () => editRoutine(store.value.routine));
  addExam.addEventListener('click', () => editExam());
  restore.addEventListener('click', () => contextSheet('시간표와 시험을 예시 데이터로 되돌릴까요?', [
    ['예시로 복원', () => saveRoutine(defaultRoutine(), '예시 시간표로 복원했습니다.')],
  ]));
  document.addEventListener('visibilitychange', () => { if (!document.hidden) render(); });
  setInterval(() => { if (!document.hidden) renderNow(store.value.routine); }, 30000);
  render();
  return { render };
}
