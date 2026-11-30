import { handSignals } from './hand-signals.js';
import { openPermissionGuide, permissionState } from './permissions.js';

const skeleton = [
  [0, 1], [1, 2], [2, 3], [3, 4], [0, 5], [5, 6], [6, 7], [7, 8],
  [5, 9], [9, 10], [10, 11], [11, 12], [9, 13], [13, 14], [14, 15], [15, 16],
  [13, 17], [17, 18], [18, 19], [19, 20], [17, 0],
];

export function mountGesture({ button, layout, announce, telemetry, onState }) {
  const preview = document.querySelector('#camera-preview');
  const video = document.querySelector('#camera-video');
  const canvas = document.querySelector('#hand-view');
  const log = document.querySelector('#gesture-log');
  const reticle = document.querySelector('#reticle');
  const meter = document.createElement('div');
  meter.className = 'gesture-meter';
  meter.hidden = true;
  const meterFill = document.createElement('span');
  meter.append(meterFill);
  preview.append(meter);
  const context = canvas.getContext('2d');
  const capture = document.createElement('canvas');
  capture.width = 320;
  capture.height = 240;
  const captureContext = capture.getContext('2d');
  canvas.width = 320;
  canvas.height = 240;
  let camera;
  let ownsDrag = false;
  let latestGesture = 0;

  function feedback(value) {
    latestGesture = performance.now();
    log.textContent = value;
    announce(value);
  }

  function screen(point) {
    return [
      Math.max(0, Math.min(innerWidth - 1, Math.round((1 - point.x) * innerWidth))),
      Math.max(0, Math.min(innerHeight - 1, Math.round(point.y * innerHeight))),
    ];
  }

  const signals = handSignals({
    cursor(point) {
      const [x, y] = screen(point);
      reticle.style.transform = 'translate(' + x + 'px,' + y + 'px)';
    },
    grab(point) {
      const [x, y] = screen(point);
      const widget = layout.hit(x, y);
      ownsDrag = layout.begin(widget);
      reticle.classList.toggle('grabbed', ownsDrag);
      feedback(ownsDrag ? '핀치 · 위젯 잡음' : '핀치 · 커서를 위젯으로 옮기세요.');
    },
    drag(point) { if (ownsDrag) layout.move(...screen(point)); },
    release(drop) {
      if (!ownsDrag) return;
      layout.end(drop);
      ownsDrag = false;
      reticle.classList.remove('grabbed');
      feedback(drop ? '핀치 해제 · 위젯 놓음' : '손 추적 해제 · 이동 취소');
    },
    palm() { layout.openFocused(); feedback('손바닥 · 선택 위젯 열림'); },
    swipe(direction) { layout.cycle(direction, true, 2); feedback('스와이프 · 위젯 그룹 전환'); },
  });

  function stop() {
    const session = camera;
    camera = undefined;
    clearTimeout(session?.timeout);
    clearTimeout(session?.timer);
    session?.stream?.getTracks().forEach(track => track.stop());
    session?.frame?.remove();
    video.srcObject = null;
    preview.hidden = reticle.hidden = true;
    delete preview.dataset.mode;
    meter.hidden = true;
    meterFill.style.width = '0%';
    reticle.classList.remove('acquiring', 'grabbed');
    signals.reset();
    button.setAttribute('aria-pressed', 'false');
    telemetry.camera('OFF');
    button.querySelector('.button-text').textContent = '카메라';
    button.setAttribute('aria-label', '카메라');
    button.title = '카메라';
    delete button.dataset.retry;
  }

  function unavailable(message, options) {
    stop();
    telemetry.camera('DENIED', true);
    button.querySelector('.button-text').textContent = '다시 시도';
    button.setAttribute('aria-label', '카메라 다시 시도');
    button.title = '카메라 다시 시도';
    button.dataset.retry = '';
    onState('warning', message, options ?? { kind: 'camera' });
    announce(message);
  }

  async function nextFrame(session) {
    if (camera !== session) return;
    if (document.hidden || video.readyState < 2) {
      session.timer = setTimeout(() => nextFrame(session), 100);
      return;
    }
    try {
      captureContext.drawImage(video, 0, 0, capture.width, capture.height);
      const image = await createImageBitmap(capture);
      if (camera !== session) { image.close(); return; }
      session.frame.contentWindow.postMessage({ type: 'hand-frame', frame: image }, '*', [image]);
      session.timeout = setTimeout(() => unavailable('손 추적 연결이 지연되었습니다. 카메라를 다시 켜세요.'), 12000);
    } catch {
      unavailable('카메라 프레임을 읽을 수 없습니다. 제스처는 터치로 대체할 수 있습니다.');
    }
  }

  function draw(points) {
    if (!context) return;
    context.clearRect(0, 0, canvas.width, canvas.height);
    if (!points) return;
    context.beginPath();
    context.strokeStyle = '#71e4ee';
    context.lineWidth = 2;
    for (const [first, second] of skeleton) {
      context.moveTo(points[first].x * canvas.width, points[first].y * canvas.height);
      context.lineTo(points[second].x * canvas.width, points[second].y * canvas.height);
    }
    context.stroke();
  }

  window.addEventListener('message', event => {
    const session = camera;
    if (!session?.frame || event.source !== session.frame.contentWindow || event.origin !== 'null') return;
    if (event.data?.type === 'hand-unavailable') {
      unavailable('MediaPipe를 불러올 수 없습니다. 터치 조작이 가능하며 카메라는 다시 시도할 수 있습니다.');
    } else if (event.data?.type === 'hand-ready' && !session.ready) {
      clearTimeout(session.timeout);
      session.ready = true;
      log.textContent = '인식 중 · 손을 보여 주세요';
      telemetry.camera('ON');
      onState('ready');
      announce('카메라 켜짐 · 손 인식 중');
      nextFrame(session);
    } else if (event.data?.type === 'hand-result' && session.ready) {
      clearTimeout(session.timeout);
      const values = event.data.points;
      const points = Array.isArray(values) && values.length === 21 &&
        values.every(point => Number.isFinite(point.x) && Number.isFinite(point.y)) ? values : undefined;
      draw(points);
      reticle.hidden = !points;
      const now = performance.now();
      reticle.classList.toggle('acquiring', signals.update(points, now));
      const info = signals.read();
      preview.dataset.mode = info.mode;
      meter.hidden = info.mode !== 'calibrating';
      if (info.mode === 'calibrating') {
        meterFill.style.width = info.progress + '%';
        if (now - latestGesture > 1200) log.textContent = '손 크기 보정 중 ' + info.progress + '% · 손바닥을 보여 주세요';
      } else if (now - latestGesture > 1800) {
        log.textContent = points ? (signals.small ? '인식 중 · 손을 조금 더 가까이' : '인식 중 · 손 추적') : '인식 중 · 손을 보여 주세요';
      }
      session.timer = setTimeout(() => nextFrame(session), 48);
    }
  });

  async function start() {
    if (camera) return;
    if (!navigator.mediaDevices?.getUserMedia || !window.createImageBitmap || !captureContext) {
      unavailable('카메라 추적을 지원하지 않습니다. HTTPS에서 열거나 터치로 조작하세요.');
      return;
    }
    const session = {};
    button.querySelector('.button-text').textContent = '카메라';
    button.setAttribute('aria-label', '카메라');
    button.title = '카메라';
    delete button.dataset.retry;
    camera = session;
    button.setAttribute('aria-pressed', 'true');
    telemetry.camera('WAIT');
    announce('카메라 권한 확인 중');
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'user', width: { ideal: 320 }, height: { ideal: 240 } }, audio: false,
      });
      if (camera !== session) { stream.getTracks().forEach(track => track.stop()); return; }
      session.stream = stream;
      stream.getVideoTracks().forEach(track => track.addEventListener('ended', () => {
        if (camera === session) unavailable('카메라 연결이 종료되었습니다. 다시 켤 수 있습니다.');
      }));
      video.srcObject = stream;
      preview.hidden = false;
      log.textContent = 'MediaPipe 연결 중';
      await video.play();
      if (camera !== session) return;
      const frame = document.createElement('iframe');
      frame.hidden = true;
      frame.title = 'MediaPipe Hands';
      frame.setAttribute('sandbox', 'allow-scripts');
      frame.src = new URL('./hand-frame.html', import.meta.url);
      session.frame = frame;
      session.timeout = setTimeout(() => unavailable('MediaPipe 연결이 지연되었습니다. 카메라를 다시 켜세요.'), 18000);
      document.body.append(frame);
    } catch (error) {
      if (camera !== session) return;
      if (error.name === 'NotAllowedError') {
        const state = await permissionState('camera');
        unavailable(state === 'denied'
          ? '카메라 권한이 차단되어 있습니다. 사이트 설정에서 허용으로 바꾼 뒤 다시 시도하세요.'
          : '카메라 권한이 거부되었습니다. 터치로 그대로 쓸 수 있습니다. 권한 창에서 허용을 선택하세요.',
        { kind: 'camera', denied: state === 'denied' });
      } else {
        unavailable('카메라를 시작할 수 없습니다. 기기 연결을 확인하고 다시 시도하세요.', { kind: 'camera' });
      }
    }
  }

  button.setAttribute('aria-pressed', 'false');
  button.addEventListener('click', () => {
    if (camera) { stop(); announce('카메라 꺼짐 · 터치 조작 사용'); }
    else start();
  });
  window.addEventListener('pagehide', stop);
  return { stop, start, permissionHelp() { openPermissionGuide('camera', { retry: start }); } };
}
