import { askProvider, providerDetails } from '../ai/providers.js';
import { resolveAction, requestWebhook } from '../automation/macrodroid.js';
import { button, element } from '../ui.js';

const permissionText = { ready: '사용 가능', warning: '권한 필요', unsupported: '미지원' };
export const cameraSupported = () => Boolean(navigator.mediaDevices?.getUserMedia && window.createImageBitmap);
export const micSupported = () => Boolean(navigator.mediaDevices?.getUserMedia && (window.AudioContext || window.webkitAudioContext));
export const speechSupported = () => Boolean(window.SpeechRecognition || window.webkitSpeechRecognition);
export const ttsSupported = () => Boolean(window.speechSynthesis && window.SpeechSynthesisUtterance);

export function mountDiagnostics(container, store, actions) {
  const panel = element('section', 'diagnostics');
  const header = element('div', 'setup-heading');
  header.append(element('h3', '', '연결 진단'), makeButton('시작 안내', actions.openOnboarding));
  panel.append(header);
  container.prepend(panel);
  const rows = new Map();
  const controllers = new Map();
  const result = new Map();
  const permissions = new Map();
  const signals = new Map();
  let forecast;

  function makeButton(label, run) {
    const control = button(label);
    control.onclick = run;
    return control;
  }

  function row(id, label, choices = []) {
    const item = element('div', 'diagnostic-row');
    item.dataset.diagnostic = id;
    const dot = element('span', 'status-dot');
    dot.setAttribute('aria-hidden', 'true');
    const body = element('div', 'diagnostic-body');
    const state = element('p', 'diagnostic-state');
    state.setAttribute('aria-live', 'polite');
    const help = element('p', 'muted diagnostic-help');
    body.append(element('strong', '', label), state, help);
    const tools = element('div', 'setup-actions');
    const buttons = choices.map(([label, run]) => makeButton(label, run));
    tools.append(...buttons);
    item.append(dot, body, tools);
    panel.append(item);
    rows.set(id, { dot, state, help, buttons });
    return buttons;
  }

  const [aiTest] = row('ai', 'AI', [['연결 테스트', () => test('ai')], ['설정', actions.configureAI]]);
  const [macroTest] = row('macro', 'MacroDroid', [['테스트 전송', () => test('macro')], ['설정', actions.configureMacro]]);
  row('weather', '날씨', [['새로고침', actions.weather]]);
  const media = [
    ['camera', '카메라', cameraSupported, '카메라 켜기', actions.camera],
    ['mic', '마이크', micSupported, '마이크 켜기', actions.mic],
    ['speech', '음성 인식', speechSupported, '인식 켜기', actions.speech],
    ['tts', 'TTS', ttsSupported, '읽기 테스트', actions.tts],
  ];
  for (const [id, title, supported, label, run] of media) {
    row(id, title, [[supported() ? label : '입력창으로', supported() ? run : actions.input]]);
  }
  row('storage', '저장소', [['다시 확인', () => refresh()]]);

  function set(id, tone, message, help = '') {
    const row = rows.get(id);
    row.dot.classList.toggle('ready', tone === 'ready');
    row.dot.classList.toggle('warning', tone === 'warning');
    if (row.state.textContent !== message) row.state.textContent = message;
    row.state.classList.toggle('alert', tone === 'warning');
    if (row.help.textContent !== help) row.help.textContent = help;
    row.help.hidden = !help;
  }

  function refresh() {
    const { provider, automation, quickActions } = store.value;
    for (const [id, config, control, normal, missing, saved] of [
      ['ai', provider, aiTest, '연결 테스트', '키 없음', provider ? '연결됨 · ' + providerDetails(provider.provider).name : ''],
      ['macro', automation, macroTest, '테스트 전송', '웹훅 없음', '웹훅 저장됨 · 빠른 실행 ' + quickActions.length + '개'],
    ]) {
      if (controllers.has(id) && controllers.get(id).config !== config) {
        controllers.get(id).controller.abort();
        controllers.delete(id);
      }
      const busy = controllers.has(id);
      const latest = result.get(id);
      const current = latest?.config === config ? latest : null;
      control.disabled = busy;
      control.textContent = busy ? '테스트 중…' : normal;
      control.setAttribute('aria-busy', String(busy));
      const guide = id === 'macro'
        ? '테스트는 실제 트리거를 실행할 수 있습니다. 404는 기기에서 트리거 이름을 확인하세요.'
        : config && !current ? '저장된 키입니다. 연결 테스트로 응답을 확인하세요.' : '';
      set(id, busy ? 'none' : current?.tone ?? (config ? 'ready' : 'none'),
        busy ? '응답 대기 중' : config ? saved + (current ? ' · ' + current.message : '') : missing, guide);
    }
    const stamp = forecast?.updatedAt && new Intl.DateTimeFormat('ko-KR', {
      hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
    }).format(new Date(forecast.updatedAt));
    set('weather', forecast?.failed ? 'warning' : stamp ? 'ready' : 'none',
      forecast?.failed ? '불러오지 못함 · ' + (navigator.onLine ? '연결 확인' : '오프라인')
        : stamp ? '마지막 갱신 ' + stamp : '갱신 중');
    rows.get('weather').buttons[0].disabled = Boolean(forecast?.loading);
    for (const [id, , supported] of media) {
      const permission = permissions.get(id === 'speech' ? 'mic' : id);
      const signal = signals.get(id);
      const notice = signal?.tone;
      const tone = !supported() ? 'unsupported'
        : notice === 'warning' || (permission && permission !== 'granted' && notice !== 'ready') ? 'warning' : 'ready';
      set(id, tone, permissionText[tone], tone === 'warning'
        ? (signal?.reason || '브라우저 주소창의 사이트 설정에서 권한을 확인하세요.') : '');
    }
    const writable = store.canWrite();
    set('storage', writable ? 'ready' : 'warning', writable ? '저장 가능' : '저장 불가 · 시크릿 모드 확인');
  }

  async function test(id) {
    const ai = id === 'ai';
    const config = ai ? store.value.provider : store.value.automation;
    if (!config) { (ai ? actions.configureAI : actions.configureMacro)(); return; }
    if (controllers.has(id)) return;
    const controller = new AbortController();
    const entry = { config, controller };
    controllers.set(id, entry);
    refresh();
    const timer = setTimeout(() => controller.abort(), 12000);
    let outcome;
    try {
      if (!navigator.onLine) throw new Error('오프라인 · 연결 후 다시 시도하세요.');
      let status;
      if (ai) ({ status } = await askProvider(config, 'Reply OK.', { test: true, signal: controller.signal }));
      else {
        const quick = store.value.quickActions;
        const first = quick[0] && resolveAction(quick, { id: quick[0].id }, config);
        status = await requestWebhook(config, { action: first?.action || config.action || 'ping', body: '' }, controller.signal);
      }
      outcome = { message: 'HTTP ' + status, tone: status >= 400 ? 'warning' : 'ready' };
    } catch (error) {
      const message = ai || !navigator.onLine ? error.message
        : controller.signal.aborted ? '응답 시간 초과 · 기기의 실행 기록을 확인하세요.'
          : '네트워크 또는 CORS 오류 · 기기의 실행 기록을 확인하세요.';
      outcome = { message, tone: 'warning' };
    } finally {
      clearTimeout(timer);
      if (controllers.get(id) === entry) {
        controllers.delete(id);
        result.set(id, { config, ...outcome });
        if (!ai && outcome.tone === 'warning') actions.webhookFailure(outcome.message);
        refresh();
      }
    }
  }

  for (const [id, name] of [['camera', 'camera'], ['mic', 'microphone']]) {
    navigator.permissions?.query({ name }).then(permission => {
      const update = () => {
        permissions.set(id, permission.state);
        refresh();
      };
      update();
      permission.addEventListener('change', () => {
        signals.delete(id);
        if (id === 'mic') signals.delete('speech');
        update();
      });
    }).catch(() => {});
  }
  refresh();
  return { refresh,
    media(id, tone, reason) { signals.set(id, { tone, reason }); refresh(); },
    weather(value) { forecast = value; refresh(); },
  };
}
