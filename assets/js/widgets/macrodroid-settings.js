import { basePlaceholder, parseSettings } from '../automation/macrodroid.js';
import { button, element, field } from '../ui.js';

export function mountMacroDroidSettings(container, store, onChange) {
  const section = element('section', 'automation-settings');
  const heading = element('h3', 'eyebrow', 'MacroDroid');
  heading.id = 'macrodroid-settings-title';
  section.setAttribute('aria-labelledby', heading.id);
  const guide = element('p', 'muted', 'MacroDroid 앱 → 매크로 → 트리거 → 웹훅에서 자기 트리거 URL을 확인하세요. 기기 ID까지 Base URL에 넣고, 마지막 트리거 이름은 선택 액션 이름이나 빠른 실행 편집에 입력하세요.');
  guide.id = 'macrodroid-guide';
  const form = element('form', 'fields');
  const base = element('input');
  base.id = 'macrodroid-base';
  base.type = 'url';
  base.autocomplete = 'off';
  base.spellcheck = false;
  base.maxLength = 256;
  base.placeholder = basePlaceholder;
  base.setAttribute('aria-describedby', guide.id);
  base.required = true;
  const action = element('input');
  action.maxLength = 100;
  action.autocomplete = 'off';
  const query = element('textarea');
  query.rows = 3;
  query.maxLength = 2048;
  query.spellcheck = false;
  query.placeholder = 'key=value';
  const message = element('p', 'setting-message muted');
  message.setAttribute('role', 'status');
  const actions = element('div', 'actions');
  const save = button('웹훅 저장');
  save.type = 'submit';
  const remove = button('웹훅 삭제');
  actions.append(save, remove);
  form.append(field('웹훅 Base URL', base), field('선택 액션 이름 (선택)', action),
    field('추가 쿼리 파라미터 · 줄마다 key=value (선택)', query), actions, message);
  section.append(heading, guide, form);
  container.append(section);

  function refresh() {
    const config = store.value.automation;
    base.value = config?.baseUrl ?? '';
    action.value = config?.action ?? '';
    query.value = config?.query ?? '';
    remove.hidden = !config;
    message.textContent = '';
  }

  function update(config, confirmation) {
    if (!store.update({ automation: config }, { requireStorage: true })) {
      message.textContent = '저장 실패 · 브라우저 저장 권한을 확인하세요.';
      return;
    }
    refresh();
    message.textContent = confirmation;
    onChange();
  }

  form.addEventListener('submit', event => {
    event.preventDefault();
    const { config, error } = parseSettings({ baseUrl: base.value, action: action.value, query: query.value });
    if (error) { message.textContent = error; return; }
    update(config, '웹훅 설정 저장 완료');
  });
  remove.addEventListener('click', () => update(null, '웹훅 설정 삭제 완료'));
  refresh();
  return { refresh, focus() { base.focus({ preventScroll: true }); base.scrollIntoView({ block: 'center' }); } };
}
