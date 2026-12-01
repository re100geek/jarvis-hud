import { button } from '../ui.js';
import { editor } from '../widgets/editors.js';
import { contextSheet } from './touch.js';
import { sanitizePresets } from '../state.js';

const widgets = [
  ['core', '코어'], ['weather', '날씨'], ['routine', '루틴'], ['schedule', '일정'],
  ['automation', '자동화'], ['launcher', '런처'], ['settings', '설정'],
];
const shortcuts = ['날씨', '일정', '시간표', '전체 정리'];
const presetLimit = 6;
const commandKey = value => value.normalize('NFC').toLowerCase().replace(/\s+/g, ' ');

export function mountDock({ store, select, execute, automate, isSending, announce }) {
  const deck = document.querySelector('.command-deck');
  const chips = deck.querySelector('#command-chips');
  const navigation = deck.querySelector('#widget-dock');
  const input = document.querySelector('#command-input');
  const controls = new Map();
  const running = new Set();
  const viewport = window.visualViewport;
  const root = document.documentElement;
  let pressTimer = 0;
  let pressOrigin = null;
  let suppressClick = 0;

  for (const [id, label] of widgets) {
    const control = button(label);
    control.dataset.dockWidget = id;
    control.setAttribute('aria-label', label + ' 위젯 열기');
    control.onclick = () => select(id);
    navigation.append(control);
  }

  const adder = button('고정 추가', 'plus', 'command-chip add-chip');
  adder.setAttribute('aria-label', '명령 고정 추가');
  adder.title = '명령 고정 추가 · 채팅창의 명령을 칩으로 저장';
  adder.onclick = () => editPreset(null);

  function save(list, message, focusKey) {
    const saved = store.update({ presets: sanitizePresets(list) });
    render();
    if (focusKey) chips.querySelector('[data-chip-key="' + focusKey + '"]')?.scrollIntoView({ inline: 'nearest', block: 'nearest' });
    announce?.(saved ? message : message + ' · 현재 세션에만 보관했습니다.');
  }

  function editPreset(item, seed = {}) {
    const draft = seed.command ?? (input?.value.trim().slice(0, 200) ?? '');
    editor(item ? '고정 명령 수정' : '고정 명령 추가', [
      ['label', '이름 · 칩에 표시', 'text', item?.label ?? seed.label ?? draft.slice(0, 14), true],
      ['command', '명령 또는 질문', 'text', item?.command ?? draft, true],
    ], values => {
      const label = values.label.trim().slice(0, 14);
      const command = values.command.trim().slice(0, 200);
      if (!label || !command) return '이름과 명령을 모두 입력하세요.';
      if (/https?:\/\//i.test(command) || /[?&#]key=/i.test(command)) return '주소나 키는 고정할 수 없습니다. 명령이나 질문만 저장하세요.';
      const list = store.value.presets.filter(value => value.id !== item?.id);
      if (list.some(value => commandKey(value.command) === commandKey(command))) return '이미 고정된 명령입니다.';
      if (!item && list.length >= presetLimit) return '고정은 ' + presetLimit + '개까지 저장할 수 있습니다.';
      const next = item ? { ...item, label, command } : { id: crypto.randomUUID(), label, command };
      save(item ? store.value.presets.map(value => value.id === item.id ? next : value) : [...store.value.presets, next],
        item ? '고정 명령을 수정했습니다.' : '고정 명령을 추가했습니다.', 'preset:' + next.id);
      return null;
    });
  }

  function movePreset(index, delta) {
    const list = [...store.value.presets];
    const target = index + delta;
    if (target < 0 || target >= list.length) return;
    [list[index], list[target]] = [list[target], list[index]];
    save(list, '고정 명령 순서를 저장했습니다.');
  }

  function chipMenu(info) {
    if (!info) return;
    if (info.type === 'preset') {
      const { item } = info;
      const index = store.value.presets.findIndex(value => value.id === item.id);
      const choices = [['이름·명령 수정', () => editPreset(item)]];
      if (index > 0) choices.push(['앞으로', () => movePreset(index, -1)]);
      if (index < store.value.presets.length - 1) choices.push(['뒤로', () => movePreset(index, 1)]);
      choices.push(['삭제', () => save(store.value.presets.filter(value => value.id !== item.id), '고정 명령을 삭제했습니다.')]);
      contextSheet('고정 명령 · ' + item.label, choices);
      return;
    }
    const command = info.command ?? info.label;
    contextSheet('명령 고정 · ' + info.label, [
      ['이 명령을 고정', () => editPreset(null, { command, label: info.label })],
    ]);
  }

  // A long press (or right click, or the keyboard menu key) opens the chip's
  // sheet; a normal tap still runs it. The click that follows a long press is
  // swallowed so the sheet never also fires the command.
  function bindChip(chip) {
    const clear = () => { clearTimeout(pressTimer); pressTimer = 0; pressOrigin = null; };
    chip.addEventListener('pointerdown', event => {
      if (event.button !== 0) return;
      pressOrigin = { x: event.clientX, y: event.clientY };
      clearTimeout(pressTimer);
      pressTimer = setTimeout(() => {
        pressTimer = 0;
        pressOrigin = null;
        suppressClick = performance.now() + 800;
        chipMenu(chip._info);
      }, 520);
    });
    chip.addEventListener('pointermove', event => {
      if (!pressOrigin) return;
      if (Math.hypot(event.clientX - pressOrigin.x, event.clientY - pressOrigin.y) > 8) clear();
    });
    for (const type of ['pointerup', 'pointercancel', 'pointerleave']) chip.addEventListener(type, clear);
    chip.addEventListener('contextmenu', event => {
      event.preventDefault();
      suppressClick = performance.now() + 800;
      chipMenu(chip._info);
    });
  }

  function render() {
    const entries = [
      // The user's own chips lead: a pinned command is there because it is used
      // more than the built-in four.
      ...store.value.presets.map(({ id, label, command }) => ({ key: 'preset:' + id, label, pinned: true,
        info: { type: 'preset', item: store.value.presets.find(value => value.id === id) ?? { id, label, command } },
        run: () => execute(command) })),
      ...shortcuts.map(label => ({ key: 'command:' + label, label, info: { type: 'command', label },
        run: () => execute(label) })),
      ...store.value.quickActions.map(({ id, label }) => ({
        key: 'macro:' + id, label, busy: isSending(id), info: { type: 'command', label }, run: () => automate(id),
      })),
      ...store.value.commandHistory.map(label => ({
        key: 'recent:' + label, label, recent: true, info: { type: 'command', label, command: label },
        run: () => execute(label, true),
      })),
    ];
    const remaining = new Set(entries.map(entry => entry.key));
    controls.forEach((node, key) => {
      if (!remaining.has(key)) { node.remove(); controls.delete(key); }
    });
    const active = document.activeElement;
    entries.forEach((entry, index) => {
      const { key, label, recent, pinned, busy, run, info } = entry;
      let chip = controls.get(key);
      if (!chip) {
        chip = button('', null, 'command-chip');
        bindChip(chip);
        controls.set(key, chip);
      }
      const prefix = pinned ? '고정 명령 · ' : recent ? '최근 명령 재실행 · ' : '빠른 실행 · ';
      const sending = busy || running.has(key);
      chip._info = info;
      chip.dataset.chipKey = key;
      chip.classList.toggle('recent-chip', Boolean(recent));
      chip.classList.toggle('pinned-chip', Boolean(pinned));
      chip.textContent = sending ? '실행 중…' : label;
      chip.title = label + (pinned || recent ? ' · 길게 눌러 관리' : ' · 길게 눌러 고정');
      chip.setAttribute('aria-label', prefix + label);
      chip.setAttribute('aria-busy', String(sending));
      chip.setAttribute('aria-disabled', String(sending));
      chip.onclick = async () => {
        if (performance.now() < suppressClick) return;
        if (chip.getAttribute('aria-disabled') === 'true') return;
        running.add(key);
        render();
        try { await run(); }
        finally { running.delete(key); render(); }
      };
      if (chips.children[index] !== chip) chips.insertBefore(chip, chips.children[index] ?? null);
    });
    if (chips.lastElementChild !== adder) chips.append(adder);
    if (active?.isConnected && chips.contains(active) && document.activeElement !== active) active.focus({ preventScroll: true });
  }

  let height = 0;
  function syncViewport() {
    const editing = document.activeElement?.matches('input:not([type=button]), textarea, [contenteditable=true]');
    const inset = editing && viewport && Math.abs(viewport.scale - 1) < .01
      ? Math.max(0, Math.round(root.clientHeight - viewport.height - viewport.offsetTop)) : 0;
    const lift = inset > 60 ? inset : 0;
    deck.classList.toggle('keyboard-open', Boolean(lift));
    root.style.setProperty('--keyboard-lift', lift + 'px');
    root.style.setProperty('--dock', height + lift + 'px');
  }
  new ResizeObserver(([entry]) => {
    height = Math.ceil(entry.borderBoxSize?.[0]?.blockSize ?? deck.getBoundingClientRect().height);
    syncViewport();
  }).observe(deck);
  viewport?.addEventListener('resize', syncViewport);
  viewport?.addEventListener('scroll', syncViewport);
  window.addEventListener('resize', syncViewport);
  document.addEventListener('focusin', syncViewport);
  document.addEventListener('focusout', () => queueMicrotask(syncViewport));
  chips.append(adder);
  render();
  return { render };
}
