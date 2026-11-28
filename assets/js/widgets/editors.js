import { button, element, field } from '../ui.js';

export function editor(title, fields, submit) {
  const dialog = document.querySelector('#sheet');
  document.querySelector('#sheet-title').textContent = title;
  const form = element('form', 'fields');
  for (const [name, label, type, value, required] of fields) {
    const input = element(Array.isArray(type) ? 'select' : type === 'textarea' ? 'textarea' : 'input');
    if (Array.isArray(type)) {
      type.forEach(([key, text]) => input.add(new Option(text, key)));
    } else if (type === 'textarea') {
      input.rows = 4;
      input.maxLength = 4096;
      input.spellcheck = false;
    } else {
      input.type = type;
      if (type === 'text' || type === 'url') input.maxLength = type === 'url' ? 2048 : 100;
    }
    input.name = name;
    input.value = value ?? '';
    input.required = Boolean(required);
    form.append(field(label, input));
  }
  const message = element('p', 'alert');
  message.setAttribute('role', 'status');
  const save = button('저장', null, 'primary');
  save.type = 'submit';
  const close = button('취소');
  close.addEventListener('click', () => dialog.close());
  const actions = element('div', 'actions');
  actions.append(save, close);
  form.append(message, actions);
  form.addEventListener('submit', event => {
    event.preventDefault();
    const result = submit(Object.fromEntries(new FormData(form)));
    if (result) message.textContent = result;
    else dialog.close();
  });
  document.querySelector('#sheet-actions').replaceChildren(form);
  if (!dialog.open) dialog.showModal();
}
