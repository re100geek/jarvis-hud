import { basePlaceholder } from '../automation/macrodroid.js';
import { button, element } from '../ui.js';

export function mountOnboarding(container, store, { configureAI, configureMacro, addPreset, notify }) {
  const shortLandscape = matchMedia('(orientation: landscape) and (max-height: 500px)');
  const panel = element('section', 'onboarding');
  const header = element('div', 'setup-heading');
  const title = element('h2', '', '1분 연결 안내');
  title.id = 'onboarding-title';
  panel.setAttribute('aria-labelledby', title.id);
  const progress = element('p', 'technical muted');
  progress.setAttribute('aria-live', 'polite');
  const fold = button('접기');
  fold.setAttribute('aria-controls', 'onboarding-steps');
  const hide = button('안내 닫기', 'close', 'icon-button onboarding-hide');
  hide.onclick = () => { panel.hidden = true; };
  header.append(title, progress, fold, hide);
  const steps = element('ol', 'onboarding-steps');
  steps.id = 'onboarding-steps';
  const badges = [];
  function step(label, text) {
    const entry = element('li', 'onboarding-step');
    const row = element('div', 'setup-heading');
    const badge = element('span', 'setup-badge');
    badges.push(badge);
    row.append(element('h3', '', label), badge);
    const buttons = element('div', 'setup-actions');
    entry.append(row, element('p', 'muted', text), buttons);
    steps.append(entry);
    return buttons;
  }
  function control(parent, label, callback) {
    const item = button(label);
    item.onclick = callback;
    parent.append(item);
    return item;
  }
  const ai = step('① AI 연결', '설정에서 프로바이더를 고르고 API 키를 저장하세요.');
  const hashGuide = element('p', 'muted', '주소 끝의 예시 형식 #provider=openai&key=YOUR_API_KEY 에서 자리표시자를 발급받은 키로 바꾸세요. 연결을 저장하면 주소에서 해시가 지워집니다.');
  hashGuide.hidden = true;
  control(ai, 'AI 설정', configureAI);
  control(ai, '해시 링크 안내', () => { hashGuide.hidden = !hashGuide.hidden; }).setAttribute('aria-label', '해시 링크 안내');
  ai.after(hashGuide);
  const macro = step('② MacroDroid 웹훅', '기기에서 만든 웹훅 주소를 저장하세요. 예시를 추가하면 하단 칩에 바로 나타납니다.');
  control(macro, '웹훅 설정', configureMacro);
  const presets = ['open gpt', '유튜브 열어', '집중 모드'].map(label => [label, control(macro, label + ' 추가', () => { addPreset(label); refresh(); })]);
  const template = element('code', 'webhook-template', basePlaceholder);
  const copy = control(macro, 'URL 양식 복사', async () => {
    try { await navigator.clipboard.writeText(basePlaceholder); notify('웹훅 URL 양식을 복사했습니다.'); }
    catch { notify('복사할 수 없습니다. URL 양식을 길게 눌러 복사하세요.'); }
  });
  copy.setAttribute('aria-label', '웹훅 URL 양식 복사');
  macro.after(template);
  const use = step('③ 한 손 조작', '하단 독으로 위젯을 열고, 옆으로 밀어 명령 칩을 골라 실행하세요. 칩을 길게 누르면 그 명령을 고정할 수 있습니다.');
  control(use, '독 사용해 보기', () => { markUsed(); document.querySelector('[data-dock-widget=weather]').click(); });
  const footer = element('div', 'setup-actions onboarding-footer');
  control(footer, '닫기', () => { panel.hidden = true; });
  control(footer, '다시 보지 않기', () => {
    if (!store.update({ onboardingDismissed: true }, { requireStorage: true })) {
      notify('안내를 저장할 수 없습니다. 이 화면에서만 닫았습니다.');
    }
    panel.hidden = true;
  });
  panel.append(header, steps, footer);
  container.prepend(panel);

  function collapse(value) {
    steps.hidden = value;
    panel.dataset.collapsed = String(value);
    hide.hidden = !value;
    fold.textContent = value ? '펼치기' : '접기';
    fold.setAttribute('aria-expanded', String(!value));
  }
  fold.onclick = () => collapse(!steps.hidden);
  shortLandscape.addEventListener('change', event => { if (event.matches) collapse(true); });
  const phone = matchMedia('(max-width: 639px)');
  function refresh() {
    const { provider, automation, onboardingUsed, quickActions } = store.value;
    const ready = [Boolean(provider), Boolean(automation), onboardingUsed];
    const count = ready.filter(Boolean).length;
    progress.textContent = count + '/3 연결됨';
    badges.forEach((badge, index) => {
      badge.textContent = ready[index] ? '완료' : '대기';
      badge.classList.toggle('ready', ready[index]);
    });
    presets.forEach(([label, item]) => {
      item.disabled = quickActions.some(action => action.label.toLowerCase() === label.toLowerCase());
      item.textContent = label + (item.disabled ? ' 등록됨' : ' 추가');
    });
  }
  function markUsed() {
    if (!store.value.onboardingUsed) { store.update({ onboardingUsed: true }); refresh(); }
  }
  function open() {
    panel.hidden = false;
    collapse(false);
    panel.scrollIntoView({ block: 'start' });
    fold.focus({ preventScroll: true });
  }
  panel.hidden = store.value.onboardingDismissed;
  // On a phone the panel must not be the whole first screen: the HUD behind it
  // is the point, so the steps start folded and the header keeps the status.
  collapse(shortLandscape.matches || phone.matches);
  refresh();
  return { open, refresh, markUsed, reset() { panel.hidden = false; collapse(false); refresh(); } };
}
