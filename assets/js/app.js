import { mountNotice } from './setup/notice.js';
import { mountDiagnostics, micSupported } from './setup/diagnostics.js';
import { mountOnboarding } from './setup/onboarding.js';
import { mountInstall } from './setup/install.js';
import { mountPerformance, mountPerformanceSettings } from './setup/performance.js';
import { mountUpdate } from './setup/update.js';
import { mountSelfCheck } from './setup/selfcheck.js';
import { createStore, layoutOrder } from './state.js';
import { button } from './ui.js';
import { createCard } from './widgets/cards.js';
import { createLayout, bindTouch } from './input/touch.js';
import { mountWeather } from './widgets/weather.js';
import { mountGlance } from './widgets/glance.js';
import { mountRoutine } from './widgets/routine.js';
import { mountSchedule } from './widgets/schedule.js';
import { mountLauncher } from './widgets/launcher.js';
import { mountCore } from './widgets/core.js';
import { mountSettings } from './widgets/settings.js';
import { mountMacroDroidSettings } from './widgets/macrodroid-settings.js';
import { mountMacroDroid } from './widgets/macrodroid.js';
import { mountNotifyBridge } from './widgets/notify-bridge.js';
import { mountDataSection } from './widgets/data-section.js';
import { mountTelemetry } from './widgets/telemetry.js';
import { createAudio } from './audio.js';
import { mountDock } from './input/dock.js';
import { mountVoice } from './input/voice.js';
import { mountGesture } from './input/gesture.js';
import { createCommands } from './input/commands.js';
import { openPermissionGuide } from './input/permissions.js';
import { connectFromHash } from './ai/hashconnect.js';

const store = createStore();
const log = document.querySelector('#hud-log');
const toast = document.querySelector('#toast');
const audio = createAudio();
let toastTimer;
let dock;
let diagnostics;
let onboarding;
let weatherState;
let camera;
let voice;
let mic;
const notice = mountNotice();

function announce(text) {
  log.textContent = text;
  log.title = text;
}

function notify(text) {
  announce(text);
  toast.hidden = false;
  toast.textContent = text;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { toast.hidden = true; }, 6400);
}

function refreshConnections() {
  diagnostics?.refresh();
  onboarding?.refresh();
}

function configureAI() {
  layout.select('settings', true);
  settings.focus();
}

function configureMacro() {
  layout.select('settings', true);
  webhook.focus();
}

function focusInput() { document.querySelector('#command-input').focus(); }

function webhookFailure(reason) {
  const guidance = reason.includes('HTTP 404') ? ' · 기기에서 트리거 이름을 확인하세요.' : '';
  notice.show('webhook', '웹훅 실패 · ' + reason + guidance, '설정 열기', configureMacro);
}

function retryPermission(kind) {
  return kind === 'camera' ? () => camera.start() : () => mic.click();
}

function permissionNotice(id, reason, detail) {
  const kind = detail?.kind === 'camera' ? 'camera' : 'microphone';
  const isCamera = kind === 'camera';
  const denied = detail?.denied === true;
  const label = denied ? '권한 안내' : isCamera ? '다시 시도' : '입력창으로';
  const run = denied ? () => openPermissionGuide(kind, { retry: retryPermission(kind) })
    : isCamera ? retryPermission('camera') : focusInput;
  const text = isCamera
    ? (reason || '카메라 권한을 확인한 뒤 다시 시도하세요. 터치 조작은 그대로 됩니다.')
    : '음성을 쓸 수 없습니다. 입력창으로 계속하세요. 재시도 전 사이트의 마이크 권한을 확인하세요.';
  notice.show(id, text, label, run);
}

function voiceState(id, state, detail) {
  diagnostics?.media(id, state);
  if (state === 'warning') permissionNotice(id, detail, detail);
  else notice.clear(id);
}

connectFromHash(store, notify);
const cards = Object.fromEntries([...layoutOrder, 'core'].map(id => [id, createCard(id)]));
const layout = createLayout(store, cards, announce);
const glance = mountGlance(store, { select(id) { onboarding?.markUsed(); layout.select(id, true); } });
const core = mountCore(cards.core, audio, store, announce, direction => layout.cycle(direction),
  id => layout.select(id, true), notify, state => voiceState('mic', state));
const telemetry = mountTelemetry(core.fps);
const performance = mountPerformance(store, { notify, telemetry });
const settings = mountSettings(cards.settings, store, config => {
  commands.cancel();
  core.state('idle');
  core.answer('', '질문을 입력하면 이곳에 답변이 표시됩니다.');
  telemetry.provider(config);
  refreshConnections();
});
telemetry.provider(store.value.provider);
const webhook = mountMacroDroidSettings(cards.settings.body, store, () => automation.render());
const automation = mountMacroDroid(cards.automation, store, {
  configure: configureMacro,
  reveal() { layout.select('automation', true); },
  announce, notify, onFailure: webhookFailure,
  onChange() { dock?.render(); refreshConnections(); },
});
mountNotifyBridge(cards.automation, store, {
  configure: configureMacro, announce, notify, onFailure: webhookFailure,
  record: automation.record,
});
const weather = mountWeather(cards.weather, store, announce, value => {
  weatherState = value;
  glance.render();
  diagnostics?.weather(value);
});
const routine = mountRoutine(cards.routine, store, announce);
const schedule = mountSchedule(cards.schedule, store, announce);
const launcher = mountLauncher(cards.launcher, store, announce);
layout.arrange();
bindTouch(layout, store, cards);
core.state('idle');

const install = mountInstall(document.querySelector('#top-actions'), { notify, announce });
mountUpdate({ notify, announce });
const cameraButton = button('카메라', 'camera');
const tidyButton = button('전체 정리', 'tidy');
document.querySelector('#top-actions').append(cameraButton, tidyButton);
tidyButton.addEventListener('click', () => { layout.tidy(); audio.blip(); });
camera = mountGesture({ button: cameraButton, layout, announce, telemetry, onState(state, reason, detail) {
  diagnostics?.media('camera', state, reason);
  if (state === 'ready') { notice.clear('camera'); return; }
  permissionNotice('camera', reason, detail);
} });

const input = document.querySelector('#command-input');
mic = button('음성 명령', 'mic', 'icon-button');
document.querySelector('#mic-control').append(mic);

function restoreAll() {
  layout.arrange();
  settings.apply();
  webhook.refresh();
  automation.render();
  schedule.render();
  launcher.render();
  routine.render();
  glance.render();
  performance.apply({ quiet: true });
  telemetry.provider(store.value.provider);
  weather.load();
  dock.render();
  onboarding.refresh();
  refreshConnections();
}

let dataSection;
const actions = {
  cameraOn: () => camera.start(),
  cameraOff: () => camera.stop(),
  install: () => install.prompt(),
  exportData: () => dataSection?.exportNow(),
  importData: () => {
    layout.select('settings', true);
    dataSection?.importNow();
  },
  stop() { voice?.stop(); core.stopResponse(); },
};
const commands = createCommands({ layout, store, core, announce, automate: automation.run, onReset() {
  if (!store.resetSettings()) { notify('초기화에 실패했습니다. 브라우저 저장 권한을 확인하세요.'); return; }
  voice.stop();
  camera.stop();
  layout.arrange();
  settings.apply();
  webhook.refresh();
  automation.reset();
  telemetry.provider(null);
  weather.clear();
  core.reset();
  dock.render();
  glance.render();
  performance.apply({ quiet: true });
  onboarding.reset();
  refreshConnections();
  notify('배치와 연결 설정을 초기화했습니다.');
}, actions });
voice = mountVoice(input, commands.execute, {
  button: mic, announce, setState: core.state,
  onState: (state, detail) => voiceState('speech', state, detail),
  onListen: () => { commands.cancel(); audio.stop(); audio.blip(); },
});
function executeFromDeck(value, remember = false) {
  voice.stop();
  if (remember) {
    store.rememberCommand(value);
    dock.render();
  }
  audio.blip();
  return commands.execute(value);
}

dock = mountDock({
  store, execute: executeFromDeck, announce,
  select(id) {
    onboarding?.markUsed();
    layout.select(id, true);
    cards[id].card.focus({ preventScroll: true });
  },
  automate(id) {
    voice.stop();
    commands.cancel();
    core.state('idle');
    audio.blip();
    return automation.run({ id }, true);
  },
  isSending: automation.isSending,
});
onboarding = mountOnboarding(document.querySelector('#hud'), store, {
  configureAI, configureMacro, addPreset: automation.addPreset, notify,
});
diagnostics = mountDiagnostics(cards.settings.body, store, {
  configureAI, configureMacro, openOnboarding: onboarding.open,
  weather: weather.load, camera: camera.start,
  mic() {
    if (!micSupported()) { focusInput(); return; }
    layout.select('core', true);
    core.enableMic();
  },
  speech: () => mic.click(), tts: core.sampleTTS, input: focusInput, webhookFailure,
});
diagnostics.weather(weatherState);
mountPerformanceSettings(cards.settings.body, store, performance);
dataSection = mountDataSection(cards.settings.body, store, {
  notify, announce, restore: restoreAll, install, refreshConnections,
});
mountSelfCheck(cards.settings.body, { store });
function syncNetwork() {
  if (navigator.onLine) { notice.clear('offline'); return; }
  notice.show('offline', '오프라인 · 저장된 값으로 표시 중', '다시 시도', () => {
    weather.load();
    syncNetwork();
  });
}
window.addEventListener('offline', syncNetwork);
window.addEventListener('online', syncNetwork);
syncNetwork();

function openFromLink() {
  const hash = new URLSearchParams(location.hash.replace(/^#/, ''));
  const query = new URLSearchParams(location.search);
  const id = hash.get('open') ?? query.get('open');
  if (!id || !cards[id]) return null;
  layout.select(id, true);
  history.replaceState(null, '', location.pathname);
  return id;
}
if (!openFromLink()) layout.select('weather');

document.querySelector('#command').addEventListener('submit', event => {
  event.preventDefault();
  const value = input.value;
  executeFromDeck(value, true);
  input.value = '';
});
window.addEventListener('hashchange', () => {
  const connected = connectFromHash(store, notify);
  openFromLink();
  if (!connected) return;
  commands.cancel();
  core.state('idle');
  core.answer('', '질문을 입력하면 이곳에 답변이 표시됩니다.');
  settings.apply();
  telemetry.provider(store.value.provider);
  refreshConnections();
});
