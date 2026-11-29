import { layoutOrder } from '../state.js';
import { button } from '../ui.js';

export function createLayout(store, cards, announce) {
  const hud = document.querySelector('#hud');
  const desktop = matchMedia('(min-width: 1024px) and (min-height: 501px)');
  const compact = hud.querySelector('#compact');
  let focused = 'weather';
  let dragging;

  function arrange() {
    const { order, collapsed } = store.value;
    const active = document.activeElement;
    const root = selector => hud.querySelector(selector);
    const columns = desktop.matches ? [root('#left'), root('#right')] : [compact, compact];
    if (!cards.core.card.isConnected) root('#center').append(cards.core.card);
    order.forEach((id, index) => columns[Number(index >= 2)].append(cards[id].card));
    Object.values(cards).forEach(card => card.setCollapsed(collapsed[card.id] === true));
    select(focused);
    if (active !== document.body && active.isConnected && active !== document.activeElement) active.focus({ preventScroll: true });
  }

  function select(id, open = false) {
    focused = id;
    Object.values(cards).forEach(({ card, id: key }) => card.classList.toggle('focused', key === id));
    if (open) {
      collapse(id, false);
      cards[id].card.firstElementChild.scrollIntoView({ block: 'nearest', behavior: 'instant' });
      cards[id].card.animate([{ outlineColor: 'var(--cyan)' }, { outlineColor: 'transparent' }],
        { duration: matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 240 });
    }
    document.querySelector('#focus-target').textContent = cards[id].title;
    document.querySelectorAll('.core-sector, [data-dock-widget]').forEach(control =>
      control.setAttribute('aria-current', String((control.dataset.sector ?? control.dataset.dockWidget) === id)));
  }

  function cycle(direction, scroll = false, step = 1) {
    const order = store.value.order;
    const index = order.indexOf(focused);
    const start = index >= 0 ? index : (direction > 0 ? -step : 0);
    select(order[(start + direction * step + order.length) % order.length]);
    if (scroll) cards[focused].card.scrollIntoView({ block: 'nearest', behavior: 'instant' });
    announce('선택 · ' + cards[focused].title);
  }

  function collapse(id, value = !store.value.collapsed[id]) {
    store.update({ collapsed: { ...store.value.collapsed, [id]: value } });
    cards[id].setCollapsed(value);
  }

  function reorder(id, index) {
    const order = store.value.order.filter(key => key !== id);
    order.splice(index, 0, id);
    store.update({ order });
    arrange();
    announce(cards[id].title + ' · 위치 저장');
  }

  function tidy() {
    store.update({ order: [...layoutOrder], collapsed: {} });
    arrange();
    announce('기본 배치로 정리했습니다.');
  }

  function hit(x, y) {
    const id = document.elementFromPoint(x, y)?.closest('[data-widget]')?.dataset.widget;
    return id !== 'core' ? id : undefined;
  }

  function move(x, y) {
    const target = hit(x, y);
    if (dragging?.target === target) return;
    if (!dragging) return;
    cards[dragging.target]?.card.classList.remove('drop-target');
    dragging.target = target;
    if (dragging.id !== target) cards[target]?.card.classList.add('drop-target');
  }

  function begin(id) {
    if (!id || dragging) return false;
    dragging = { id };
    cards[id].card.classList.add('dragging');
    return true;
  }

  function end(commit = true) {
    if (!dragging) return;
    const { id, target } = dragging;
    cards[id].card.classList.remove('dragging');
    cards[target]?.card.classList.remove('drop-target');
    dragging = undefined;
    if (commit && target && target !== id) reorder(id, store.value.order.indexOf(target));
  }

  desktop.addEventListener('change', arrange);
  return { arrange, select, cycle, collapse, reorder, tidy, hit, move, begin, end,
    openFocused() { select(focused === 'core' ? store.value.order[0] : focused, true); },
  };
}

export function contextSheet(title, choices) {
  const dialog = document.querySelector('#sheet');
  const actions = document.querySelector('#sheet-actions');
  document.querySelector('#sheet-title').textContent = title;
  actions.replaceChildren();
  for (const [label, action] of [...choices, ['닫기']]) {
    const actionButton = button(label);
    actionButton.addEventListener('click', () => { dialog.close(); action?.(); });
    actions.append(actionButton);
  }
  if (!dialog.open) dialog.showModal();
}

export function bindTouch(layout, store, cards) {
  const hud = document.querySelector('#hud');
  let pointer;
  let swipe;
  let suppressClick = 0;
  const dock = document.querySelector('.command-deck');
  let scrollTimer;
  function edgeScroll() {
    if (!pointer?.active) return;
    const y = pointer.latestY;
    const bottom = dock.getBoundingClientRect().top;
    if (y < 52) window.scrollBy(0, -12);
    else if (y > bottom - 44) window.scrollBy(0, 12);
    else return;
    layout.move(pointer.latestX, Math.min(y, bottom - 1));
  }

  function menu(id) {
    const canMove = id !== 'core';
    const index = store.value.order.indexOf(id);
    const actions = [
      ['접기', () => layout.collapse(id, true)],
      ['펼치기', () => layout.collapse(id, false)],
    ];
    if (canMove) {
      if (index > 0) actions.push(['앞으로 이동', () => layout.reorder(id, index - 1)]);
      if (index < store.value.order.length - 1) actions.push(['뒤로 이동', () => layout.reorder(id, index + 1)]);
      actions.push(['기본 위치로', () => layout.reorder(id, layoutOrder.indexOf(id))]);
    }
    contextSheet(cards[id].title, actions);
  }

  for (const [id, card] of Object.entries(cards)) {
    card.toggle.addEventListener('click', () => layout.collapse(id));
    card.grip.addEventListener('click', () => {
      if (performance.now() >= suppressClick) menu(id);
    });
  }

  hud.addEventListener('contextmenu', event => {
    if (event.target.closest('[data-drag-header]')) event.preventDefault();
  });
  hud.addEventListener('pointerdown', event => {
    if (!event.isPrimary || event.button !== 0) return;
    const header = event.target.closest('[data-drag-header]');
    if (!header) {
      if (event.target.closest('.core-stage') && !event.target.closest('button')) {
        swipe = { x: event.clientX, y: event.clientY, pid: event.pointerId };
      }
      return;
    }
    if (event.target.closest('button:not([data-grip])')) return;
    const id = header.closest('[data-widget]').dataset.widget;
    pointer = { id, x: event.clientX, y: event.clientY, pid: event.pointerId, header, moved: false };
    pointer.timer = setTimeout(() => {
      suppressClick = performance.now() + 500;
      pointer = undefined;
      menu(id);
    }, 520);
  });

  document.addEventListener('pointermove', event => {
    if (!pointer || pointer.pid !== event.pointerId) return;
    if (!pointer.moved && Math.hypot(event.clientX - pointer.x, event.clientY - pointer.y) >= 8) {
      clearTimeout(pointer.timer);
      pointer.moved = true;
      if (pointer.id !== 'core' && layout.begin(pointer.id)) {
        pointer.active = true;
        pointer.header.setPointerCapture(event.pointerId);
        scrollTimer = setInterval(edgeScroll, 28);
      }
    }
    const now = performance.now();
    pointer.latestX = event.clientX;
    pointer.latestY = event.clientY;
    if (pointer.active && now >= (pointer.nextUpdate ?? 0)) {
      layout.move(event.clientX, Math.min(event.clientY, dock.getBoundingClientRect().top - 1));
      pointer.nextUpdate = now + 16;
    }
  });

  function finish(event, cancelled) {
    if (swipe?.pid === event.pointerId) {
      const dx = event.clientX - swipe.x;
      const dy = event.clientY - swipe.y;
      if (!cancelled && Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy) * 1.25) {
        layout.cycle(dx < 0 ? 1 : -1);
      }
      swipe = undefined;
    }
    if (pointer?.pid !== event.pointerId) return;
    clearTimeout(pointer.timer);
    clearInterval(scrollTimer);
    if (pointer.moved) suppressClick = performance.now() + 300;
    if (pointer.active) {
      if (!cancelled) layout.move(event.clientX, Math.min(event.clientY, dock.getBoundingClientRect().top - 1));
      layout.end(!cancelled);
    }
    pointer = undefined;
  }
  document.addEventListener('pointerup', event => finish(event, false));
  document.addEventListener('pointercancel', event => finish(event, true));
}
