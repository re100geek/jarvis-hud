import { createStore, layoutOrder } from './state.js';
import { button } from './ui.js';
import { createCard } from './widgets/cards.js';
import { createLayout, bindTouch } from './input/touch.js';
import { mountWeather } from './widgets/weather.js';
import { mountSchedule } from './widgets/schedule.js';
import { mountLauncher } from './widgets/launcher.js';
import { mountCore } from './widgets/core.js';
import { mountSettings } from './widgets/settings.js';
import { mountMacroDroidSettings } from './widgets/macrodroid-settings.js';
import { mountMacroDroid } from './widgets/macrodroid.js';
import { mountTelemetry } from './widgets/telemetry.js';
import { createAudio } from './audio.js';
import { mountDock } from './input/dock.js';
import { mountVoice } from './input/voice.js';
import { mountGesture } from './input/gesture.js';
import { createCommands } from './input/commands.js';
import { connectFromHash } from './ai/hashconnect.js';

const store = createStore();
const log = document.querySelector('#hud-log');
const toast = document.querySelector('#toast');
const audio = createAudio();
let toastTimer;
let dock;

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

connectFromHash(store, notify);
const cards = Object.fromEntries([...layoutOrder, 'core'].map(id => [id, createCard(id)]));
const layout = createLayout(store, cards, announce);
const core = mountCore(cards.core, audio, store, announce, direction => layout.cycle(direction),
  id => layout.select(id, true), notify);
const telemetry = mountTelemetry(core.fps);
const settings = mountSettings(cards.settings, store, config => {
  commands.cancel();
  core.state('idle');
  core.answer('', '질문을 입력하면 이곳에 답변이 표시됩니다.');
  telemetry.provider(config);
});
telemetry.provider(store.value.provider);
const webhook = mountMacroDroidSettings(cards.settings.body, store, () => automation.render());
const automation = mountMacroDroid(cards.automation, store, {
  configure() { layout.select('settings', true); webhook.focus(); },
  reveal() { layout.select('automation', true); },
  announce, notify, onChange: () => dock?.render(),
});
const weather = mountWeather(cards.weather, store, announce);
mountSchedule(cards.schedule, store, announce);
mountLauncher(cards.launcher, store, announce);
layout.arrange();
bindTouch(layout, store, cards);
core.state('idle');

const cameraButton = button('카메라', 'camera');
const tidyButton = button('전체 정리', 'tidy');
document.querySelector('#top-actions').append(cameraButton, tidyButton);
tidyButton.addEventListener('click', () => { layout.tidy(); audio.blip(); });
const camera = mountGesture({ button: cameraButton, layout, announce, telemetry });

const input = document.querySelector('#command-input');
const mic = button('음성 명령', 'mic', 'icon-button');
document.querySelector('#mic-control').append(mic);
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
  notify('배치와 연결 설정을 초기화했습니다.');
} });
const voice = mountVoice(input, commands.execute, {
  button: mic, announce, setState: core.state, onListen: () => { commands.cancel(); audio.stop(); audio.blip(); },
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
  store, execute: executeFromDeck,
  select(id) {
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
layout.select('weather');
document.querySelector('#command').addEventListener('submit', event => {
  event.preventDefault();
  const value = input.value;
  executeFromDeck(value, true);
  input.value = '';
});
window.addEventListener('hashchange', () => {
  if (!connectFromHash(store, notify)) return;
  commands.cancel();
  core.state('idle');
  core.answer('', '질문을 입력하면 이곳에 답변이 표시됩니다.');
  settings.apply();
  telemetry.provider(store.value.provider);
});

if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => navigator.serviceWorker.register('./sw.js').catch(() => {}), { once: true });
}
