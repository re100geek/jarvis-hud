import { button, element } from '../ui.js';

export function mountNotice() {
  const bar = document.querySelector('#notice-bar');
  const text = element('p');
  bar.setAttribute('aria-live', 'polite');
  const action = button('');
  const close = button('안내 닫기', 'close', 'icon-button');
  const notices = new Map();
  bar.append(text, action, close);

  function render() {
    const entry = [...notices].at(-1);
    bar.hidden = !entry;
    if (!entry) return;
    const [id, notice] = entry;
    text.textContent = notice.message;
    text.title = notice.message;
    action.textContent = notice.label;
    action.onclick = notice.run;
    close.onclick = () => { notices.delete(id); render(); };
  }

  return {
    show(id, message, label, run) {
      notices.delete(id);
      notices.set(id, { message, label, run });
      render();
    },
    clear(id) { if (notices.delete(id)) render(); },
  };
}
