import { button, element } from '../ui.js';
import { perfCap, perfMode } from '../setup/performance.js';
import { mountResponseTools } from './response-tools.js';
import { svgNode } from './weather-chart.js';

const labels = {
  idle: ['대기', 'IDLE'], listening: ['듣는 중', 'LISTENING'], thinking: ['응답 생성 중', 'THINKING'],
  speaking: ['답변 읽는 중', 'SPEAKING'], error: ['연결 또는 입력 확인', 'CHECK'],
};

const tau = 2 * Math.PI;

function geometry(stage) {
  const svg = svgNode('svg', { viewBox: '0 0 400 400', 'aria-hidden': 'true' }, stage);
  for (const radius of [176, 154, 142, 120, 108, 81, 62]) {
    svgNode('circle', { cx: 200, cy: 200, r: radius, class: radius === 120 ? 'state-ring' : 'core-ring' }, svg);
  }
  [54, 126].forEach(radius => {
    const ring = svgNode('circle', { cx: 200, cy: 200, r: radius, class: 'core-arc',
      pathLength: 360, 'stroke-dasharray': '48 42', transform: 'rotate(-24 200 200)' }, svg);
    ring.setAttribute('vector-effect', 'non-scaling-stroke');
  });
  for (let i = 0; i < 72; i++) {
    const angle = i * tau / 72;
    const inner = i % 6 === 0 ? 160 : 168;
    const x = Math.cos(angle);
    const y = Math.sin(angle);
    svgNode('line', { x1: 200 + inner * x, y1: 200 + inner * y, x2: 200 + 175 * x, y2: 200 + 175 * y,
      class: i % 6 === 0 ? 'core-arc' : 'core-ring' }, svg);
  }
  svgNode('path', { d: 'M8 200h24m336 0h24M200 8v24m0 336v24m-35-168 35-60 35 60z', class: 'core-emblem' }, svg);
  svgNode('path', { d: 'M200 200V30a170 170 0 0 1 42 5z', class: 'radar' }, svg);
}

export function mountCore(card, audio, store, announce, onCycle, onSelect, notify, onMicrophone) {
  const stage = element('div', 'core-stage');
  stage.dataset.state = 'idle';
  const canvas = element('canvas');
  canvas.setAttribute('aria-hidden', 'true');
  const display = element('div', 'core-display');
  const code = element('span', 'eyebrow', 'IDLE');
  const status = element('p', '', '대기');
  display.append(code, status);
  geometry(stage);
  stage.append(canvas, display);
  for (const [id, label, image] of [
    ['weather', '날씨', 'weather'], ['schedule', '일정', 'calendar'],
    ['launcher', '프로젝트', 'launch'], ['settings', '연결 설정', 'settings'],
    ['automation', '모바일 자동화', 'automation'],
  ]) {
    const sector = button(label + ' 열기', image, 'icon-button');
    sector.classList.add('core-sector');
    sector.dataset.sector = id;
    sector.addEventListener('click', () => onSelect(id));
    stage.append(sector);
  }
  const tools = element('div', 'core-tools');
  const spectrum = button('마이크 시각화 켜기', 'audio', 'icon-button');
  const sound = button('효과음 켜기', 'volume', 'icon-button');
  const previous = button('이전 위젯', 'previous', 'icon-button');
  const next = button('다음 위젯', 'next', 'icon-button');
  const focus = element('span', 'technical focus-target');
  focus.id = 'focus-target';
  previous.onclick = () => onCycle(-1);
  next.onclick = () => onCycle(1);
  tools.append(previous, focus, next, spectrum, sound);
  const response = element('section', 'core-response');
  const responseTitle = element('h3', 'eyebrow', 'AI 응답');
  const responseText = element('p', '', '질문을 입력하면 이곳에 답변이 표시됩니다.');
  responseText.setAttribute('aria-live', 'polite');
  const responseTools = mountResponseTools({ notify, store, speaking: value => setState(value ? 'speaking' : 'idle'),
    display(value) { responseText.textContent = value; responseText.scrollTop = 0; },
  });
  response.append(responseTitle, responseTools.metadata, responseTools.toolbar, responseTools.errorLine, responseText);
  card.body.append(stage, tools, response);
  const syncSound = () => {
    const enabled = store.value.sound;
    audio.setSound(enabled);
    sound.setAttribute('aria-pressed', String(enabled));
    sound.setAttribute('aria-label', enabled ? '효과음 끄기' : '효과음 켜기');
    sound.title = sound.getAttribute('aria-label');
  };
  syncSound();
  sound.onclick = () => { store.update({ sound: !store.value.sound }); syncSound(); audio.blip(); };

  function syncSpectrum() {
    const enabled = Boolean(audio.analyser);
    const label = enabled ? '마이크 시각화 끄기' : '마이크 시각화 켜기';
    spectrum.setAttribute('aria-pressed', String(enabled));
    spectrum.setAttribute('aria-label', label);
    spectrum.title = label;
  }
  syncSpectrum();
  spectrum.onclick = async () => {
    if (audio.analyser) { audio.stop(); syncSpectrum(); announce('마이크 시각화 꺼짐'); return; }
    spectrum.disabled = true;
    try {
      if (await audio.start()) { announce('마이크 시각화 켜짐'); onMicrophone('ready'); }
    } catch {
      announce('마이크를 사용할 수 없습니다. 권한 또는 기기 연결을 확인하세요.');
      onMicrophone('warning');
    } finally {
      spectrum.disabled = false;
      syncSpectrum();
    }
  };
  window.addEventListener('pageshow', syncSpectrum);
  document.addEventListener('hud-spectrum-stop', syncSpectrum);
  const fps = mountSpectrum(stage, canvas, audio);
  function setState(value) {
    stage.dataset.state = value;
    const [label, flag] = labels[value];
    code.textContent = flag;
    status.textContent = label;
    card.summary.textContent = label;
    card.dot.classList.toggle('ready', value !== 'idle' && value !== 'error');
    card.dot.classList.toggle('warning', value === 'error');
  }
  return {
    fps, state: setState, playResponse: responseTools.play, stopResponse: responseTools.cancel,
    sampleTTS: responseTools.sample,
    summarize: () => responseTools.summarize(), retry: () => responseTools.retry(),
    copyResponse: () => responseTools.copyNow(),
    enableMic() { if (!audio.analyser && !spectrum.disabled) spectrum.click(); },
    answer(provider, value, ready = false, question = '') {
      responseTitle.textContent = 'AI 응답' + (provider ? ' / ' + provider : '');
      responseText.textContent = value;
      responseTools.setResponse(ready ? value : '', question);
    },
    reset() {
      audio.stop();
      syncSpectrum();
      syncSound();
      this.state('idle');
      this.answer('', '질문을 입력하면 이곳에 답변이 표시됩니다.');
    },
  };
}

function mountSpectrum(stage, canvas, audio) {
  const context = canvas.getContext('2d');
  if (!context) return () => null;
  let size = 0;
  let visible = false;
  let frames = 0;
  let measured = null;
  let frame = 0;
  let timer = 0;
  let previous = 0;
  let started = 0;
  const data = new Uint8Array(128);
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const rays = Array.from({ length: 48 }, (_, i) => [Math.cos(i * tau / 48), Math.sin(i * tau / 48)]);

  function stopLoop() {
    if (frame) cancelAnimationFrame(frame);
    clearTimeout(timer);
    frame = timer = 0;
  }

  function schedule(delay) {
    stopLoop();
    // Saving power means fewer wake-ups, not just fewer pixels: a timer at the
    // capped interval replaces the 60 Hz animation frame callback.
    if (delay) timer = setTimeout(() => draw(performance.now()), delay);
    else frame = requestAnimationFrame(draw);
  }

  function next() {
    schedule(perfMode() === 'eco' ? 1000 / perfCap() : 0);
  }

  function draw(time) {
    frame = timer = 0;
    if (!started) started = time;
    const source = audio.analyser;
    if (!source && perfMode() === 'eco') {
      context.clearRect(0, 0, size, size);
      previous = 0;
      measured = null;
      started = frames = 0;
      schedule(1000);
      return;
    }
    frames++;
    if (time - started >= 1000) {
      const value = Math.round(1000 * frames / (time - started));
      // The first window usually overlaps module loading; keep it out of the
      // readout so the strip never shows a startup dip as the frame rate.
      if (value >= 5 || measured !== null) measured = value;
      frames = 0;
      started = time;
    }
    if (source || previous) {
      context.clearRect(0, 0, size, size);
      if (source) {
        source.getByteFrequencyData(data);
        context.strokeStyle = '#71e4ee';
        context.lineWidth = Math.max(1, size / 400);
        const center = size / 2;
        const radius = size * .306;
        context.beginPath();
        rays.forEach(([x, y], i) => {
          const level = data[Math.floor((i / 47) ** 2 * 85)] / 255;
          const end = radius + size * (.004 + .058 * level);
          context.moveTo(center + x * radius, center + y * radius);
          context.lineTo(center + x * end, center + y * end);
        });
        context.stroke();
      }
      previous = Boolean(source);
    }
    next();
  }

  function sync() {
    stopLoop();
    measured = null;
    started = frames = 0;
    if (visible && size && !document.hidden && !motion.matches) schedule(perfMode() === 'eco' ? 1000 : 0);
    else if (size) context.clearRect(0, 0, size, size);
  }
  new ResizeObserver(entries => {
    size = Math.round(entries[0].contentRect.width * Math.min(devicePixelRatio || 1, 2));
    canvas.width = canvas.height = size;
    sync();
  }).observe(stage);
  new IntersectionObserver(entries => { visible = entries[0].isIntersecting; sync(); }).observe(stage);
  document.addEventListener('visibilitychange', sync);
  document.addEventListener('hud-perf', sync);
  motion.addEventListener('change', sync);
  // In eco mode the loop idles on a one-second timer, so it reports no frame
  // rate instead of an honest-looking "1 fps".
  return () => (perfMode() === 'eco' && !audio.analyser ? null : measured);
}
