import { button, element, field } from '../ui.js';
import { askProvider, parseProvider, providerDetails, providers } from '../ai/providers.js';

export function mountSettings(card, store, changed) {
  const form = element('form', 'fields');
  const provider = element('select');
  provider.add(new Option('프로바이더 선택', ''));
  Object.entries(providers).forEach(([id, item]) => provider.add(new Option(item.name, id)));
  const key = element('input');
  key.type = 'password';
  key.autocomplete = 'off';
  key.maxLength = 1024;
  key.placeholder = '키 입력';
  const model = element('input');
  model.maxLength = 120;
  const base = element('input');
  base.type = 'url';
  base.maxLength = 2048;
  const endpoint = field('Base URL', base);
  const origin = element('p', 'technical muted endpoint');
  const modelHint = element('p', 'muted', 'Gemini 2.0 Flash 지원이 종료되었습니다. 계정에서 지원하는 모델 ID를 입력하세요.');
  const note = element('p', 'muted', '선택한 주소로만 요청합니다. 사용자 지정 URL은 운영자를 확인한 뒤 사용하세요.');
  const message = element('p', 'setting-message muted');
  message.setAttribute('role', 'status');
  const actions = element('div', 'actions');
  const save = button('저장');
  save.type = 'submit';
  const test = button('연결 테스트');
  const remove = button('연결 해제');
  actions.append(save, test, remove);
  form.append(field('프로바이더', provider), field('API 키', key), field('모델', model), modelHint, endpoint, origin, actions, message, note);
  card.body.append(form);
  let pending;

  function apply(config = store.value.provider, preview = false) {
    pending?.abort();
    provider.value = config?.provider ?? '';
    key.value = '';
    key.placeholder = config?.key ? '저장된 키 사용' : '키 입력';
    model.value = config?.model ?? '';
    base.value = config?.baseUrl ?? '';
    modelHint.hidden = config?.provider !== 'gemini' || model.value !== providers.gemini.model;
    endpoint.hidden = !providerDetails(provider.value)?.custom;
    base.disabled = endpoint.hidden;
    remove.hidden = !config;
    save.disabled = !provider.value;
    test.disabled = !provider.value;
    origin.textContent = config ? '요청 주소 · ' + config.baseUrl : '';
    if (!preview) {
      card.summary.textContent = config ? providers[config.provider].name : '연결된 프로바이더 없음';
      card.dot.classList.toggle('ready', Boolean(config));
    }
    message.textContent = '';
  }

  model.addEventListener('input', () => { modelHint.hidden = provider.value !== 'gemini' || model.value !== providers.gemini.model; });

  provider.addEventListener('change', () => {
    const existing = store.value.provider;
    apply(existing?.provider === provider.value ? existing :
      provider.value ? { provider: provider.value, ...providers[provider.value] } : null, true);
    remove.hidden = !existing;
  });

  function commit() {
    const existing = store.value.provider;
    const baseUrl = base.disabled ? undefined : base.value;
    const allowReuse = existing?.provider === provider.value &&
      (base.disabled || existing.baseUrl === (baseUrl?.trim().replace(/\/+$/, '') || providers[provider.value].baseUrl));
    const { config, issues } = parseProvider({
      provider: provider.value, key: key.value || (allowReuse ? existing.key : ''), model: model.value, baseUrl,
    });
    if (issues.length) { message.textContent = '입력 확인 · ' + issues.join(', '); return null; }
    if (!store.update({ provider: config }, { requireStorage: true })) {
      message.textContent = '저장 실패 · 브라우저 저장 권한을 확인하세요.';
      return null;
    }
    apply(config);
    changed(config);
    return config;
  }

  form.addEventListener('submit', event => {
    event.preventDefault();
    if (commit()) message.textContent = '연결 설정 저장 완료';
  });

  test.addEventListener('click', async () => {
    if (!form.reportValidity()) return;
    const config = commit();
    if (!config) return;
    const controller = new AbortController();
    pending = controller;
    const timer = setTimeout(() => controller.abort(), 15000);
    test.disabled = true;
    message.textContent = '연결 테스트 중';
    try {
      const { status } = await askProvider(config, 'Reply OK.', { test: true, signal: controller.signal });
      if (pending === controller) message.textContent = '연결 확인 · HTTP ' + status;
    } catch (error) {
      if (pending === controller) message.textContent = error.message;
    } finally {
      clearTimeout(timer);
      if (pending === controller) test.disabled = !provider.value;
    }
  });

  remove.addEventListener('click', () => {
    if (!store.update({ provider: null }, { requireStorage: true })) { message.textContent = '키를 삭제하지 못했습니다.'; return; }
    apply(null);
    changed(null);
    message.textContent = '저장된 연결 설정을 삭제했습니다.';
  });
  apply();
  return { apply, focus() { provider.focus({ preventScroll: true }); provider.scrollIntoView({ block: 'center' }); } };
}
