import { button, element, icon } from '../ui.js';
import { contextSheet } from '../input/touch.js';
import { editor } from './editors.js';

function safeLink(value) {
  try {
    const url = new URL(value);
    if (/^https?:$/.test(url.protocol) && !url.username && !url.password) return url;
  } catch {
    // The form displays an actionable validation message.
  }
  return null;
}

export function mountLauncher(card, store, announce) {
  const list = element('ul', 'data-list');
  const empty = element('p', 'empty muted', '저장한 링크가 없습니다. 링크 추가로 시작하세요.');
  const add = button('링크 추가', 'plus', 'wide-button');
  card.body.append(list, empty, add);

  function update(links) {
    const saved = store.update({ links });
    render();
    announce(saved ? '프로젝트 목록 저장 완료' : '목록을 현재 세션에만 보관했습니다.');
  }

  function edit(item) {
    editor(item ? '링크 수정' : '링크 추가', [
      ['label', '이름', 'text', item?.label, true],
      ['url', 'URL', 'url', item?.url, true],
      ['accent', '강조색', [['', '기본'], ['cyan', '시안'], ['amber', '앰버']], item?.accent],
    ], values => {
      const url = safeLink(values.url);
      if (!url || !values.label.trim()) return '이름과 올바른 HTTP(S) URL을 입력하세요.';
      const next = { ...values, label: values.label.trim(), url: url.href, id: item?.id ?? crypto.randomUUID() };
      const { links } = store.value;
      update(item ? links.map(link => link.id === item.id ? next : link) : [...links, next]);
    });
  }

  function menu(item, index) {
    const links = store.value.links;
    function move(to) {
      const ordered = [...links];
      ordered.splice(index, 1);
      ordered.splice(to, 0, item);
      update(ordered);
    }
    const actions = [['수정', () => edit(item)], ['삭제', () => update(links.filter(link => link.id !== item.id))]];
    if (index > 0) actions.push(['위로 이동', () => move(index - 1)]);
    if (index < links.length - 1) actions.push(['아래로 이동', () => move(index + 1)]);
    contextSheet(item.label, actions);
  }

  function render() {
    list.replaceChildren();
    store.value.links.forEach((item, index) => {
      const url = safeLink(item.url);
      if (!url) return;
      const row = element('li', 'project-row');
      if (['amber', 'cyan'].includes(item.accent)) row.dataset.accent = item.accent;
      const link = element('a', 'project-link button-link');
      link.href = url.href;
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
      const text = element('span');
      text.append(element('b', '', item.label), element('small', 'muted technical', url.hostname));
      const symbol = element('span', 'project-icon');
      symbol.innerHTML = icon('launch');
      link.append(text, symbol);
      const more = button(item.label + ' 링크 관리', 'settings', 'icon-button');
      more.addEventListener('click', () => menu(item, index));
      row.append(link, more);
      list.append(row);
    });
    empty.hidden = Boolean(list.childElementCount);
    card.summary.textContent = '프로젝트 ' + list.childElementCount + '개';
    card.dot.classList.toggle('ready', empty.hidden);
  }

  add.addEventListener('click', () => edit());
  render();
  return { render };
}
