import { button, element, icon } from '../ui.js';

const metadata = {
  weather: ['날씨', 'ENVIRONMENT', 'weather'],
  routine: ['루틴', 'ROUTINE', 'routine'],
  schedule: ['일정', 'SCHEDULE', 'calendar'],
  launcher: ['프로젝트', 'LAUNCHER', 'launch'],
  settings: ['연결 설정', 'CONFIGURATION', 'settings'],
  automation: ['모바일 자동화', 'MACRODROID', 'automation'],
  core: ['AI 코어', 'CORE', 'core'],
};

export function createCard(id) {
  const [title, code, image] = metadata[id];
  const card = element('section', 'card');
  card.dataset.widget = id;
  card.tabIndex = -1;
  card.setAttribute('aria-labelledby', id + '-title');
  const head = element('header', 'card-head');
  head.dataset.dragHeader = '';
  const symbol = element('span', 'panel-icon');
  symbol.innerHTML = icon(image);
  const titles = element('div', 'card-titles');
  const heading = element('h2', '', title);
  heading.id = id + '-title';
  titles.append(element('span', 'eyebrow', code), heading);
  const dot = element('span', 'status-dot');
  dot.setAttribute('aria-hidden', 'true');
  const toggle = button(title + ' 접기', 'chevron', 'icon-button');
  const grip = button(title + ' 위젯 메뉴', id === 'core' ? 'settings' : 'grip', 'icon-button');
  grip.dataset.grip = '';
  const summary = element('p', 'card-summary muted');
  const body = element('div', 'card-body');
  body.id = id + '-content';
  toggle.setAttribute('aria-controls', body.id);
  head.append(symbol, titles, dot, toggle, grip);
  card.append(head, summary, body);
  return { id, title, card, toggle, grip, summary, body, dot, setCollapsed(collapsed) {
    body.hidden = collapsed;
    summary.hidden = !collapsed;
    const label = title + (collapsed ? ' 펼치기' : ' 접기');
    toggle.setAttribute('aria-label', label);
    toggle.title = label;
    toggle.setAttribute('aria-expanded', String(!collapsed));
  } };
}
