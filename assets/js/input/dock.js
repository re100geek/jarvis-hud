import { button } from '../ui.js';

const widgets = [
  ['core', '코어'], ['weather', '날씨'], ['routine', '루틴'], ['schedule', '일정'],
  ['automation', '자동화'], ['launcher', '런처'], ['settings', '설정'],
];
const shortcuts = ['날씨', '일정', '시간표', '전체 정리'];

export function mountDock({ store, select, execute, automate, isSending }) {
  const deck = document.querySelector('.command-deck');
  const chips = deck.querySelector('#command-chips');
  const navigation = deck.querySelector('#widget-dock');
  const controls = new Map();
  const running = new Set();
  const viewport = window.visualViewport;
  const root = document.documentElement;

  for (const [id, label] of widgets) {
    const control = button(label);
    control.dataset.dockWidget = id;
    control.setAttribute('aria-label', label + ' 위젯 열기');
    control.onclick = () => select(id);
    navigation.append(control);
  }

  function render() {
    const entries = [
      ...shortcuts.map(label => ({ key: 'command:' + label, label, run: () => execute(label) })),
      ...store.value.quickActions.map(({ id, label }) => ({
        key: 'macro:' + id, label, busy: isSending(id), run: () => automate(id),
      })),
      ...store.value.commandHistory.map(label => ({
        key: 'recent:' + label, label, recent: true, run: () => execute(label, true),
      })),
    ];
    const remaining = new Set(entries.map(entry => entry.key));
    controls.forEach((node, key) => {
      if (!remaining.has(key)) { node.remove(); controls.delete(key); }
    });
    const active = document.activeElement;
    entries.forEach((entry, index) => {
      const { key, label, recent, busy, run } = entry;
      let chip = controls.get(key);
      if (!chip) {
        chip = button('', null, 'command-chip');
        controls.set(key, chip);
      }
      const sending = busy || running.has(key);
      chip.classList.toggle('recent-chip', Boolean(recent));
      chip.textContent = sending ? '실행 중…' : label;
      chip.title = label;
      chip.setAttribute('aria-label', (recent ? '최근 명령 재실행 · ' : '빠른 실행 · ') + label);
      chip.setAttribute('aria-busy', String(sending));
      chip.setAttribute('aria-disabled', String(sending));
      chip.onclick = async () => {
        if (chip.getAttribute('aria-disabled') === 'true') return;
        running.add(key);
        render();
        try { await run(); }
        finally { running.delete(key); render(); }
      };
      if (chips.children[index] !== chip) chips.insertBefore(chip, chips.children[index] ?? null);
    });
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
  render();
  return { render };
}
