import { button, element } from '../ui.js';

let deferred;
const watchers = new Set();

window.addEventListener('beforeinstallprompt', event => {
  event.preventDefault();
  deferred = event;
  watchers.forEach(callback => callback('available'));
});
window.addEventListener('appinstalled', () => {
  deferred = undefined;
  watchers.forEach(callback => callback('installed'));
});

export function isStandalone() {
  return matchMedia('(display-mode: standalone)').matches ||
    matchMedia('(display-mode: fullscreen)').matches || navigator.standalone === true;
}

function platform() {
  const ua = navigator.userAgent;
  if (/Android/i.test(ua)) return 'android';
  if (/iPhone|iPad|iPod/i.test(ua)) return 'ios';
  return 'desktop';
}

export function installState() {
  if (isStandalone()) return 'installed';
  if (deferred) return 'prompt';
  return platform();
}

export function installSteps() {
  const place = platform();
  if (place === 'ios') {
    return [
      'Safari 아래쪽의 공유 버튼을 누릅니다.',
      '홈 화면에 추가를 선택합니다.',
      '추가를 누르면 HUD가 전체 화면 앱으로 열립니다.',
    ];
  }
  if (place === 'android') {
    return [
      'Chrome 오른쪽 위 메뉴(점 세 개)를 누릅니다.',
      '앱 설치 또는 홈 화면에 추가를 선택합니다.',
      '설치를 누르면 HUD가 독립 앱으로 실행됩니다.',
    ];
  }
  return [
    '주소창 오른쪽의 설치 아이콘을 누릅니다.',
    '설치를 확인합니다.',
    'HUD가 창 없이 앱처럼 열립니다.',
  ];
}

function openGuide() {
  const dialog = document.querySelector('#sheet');
  document.querySelector('#sheet-title').textContent = 'HUD 설치';
  const body = element('div', 'fields permission-guide');
  const steps = element('ol', 'permission-steps');
  installSteps().forEach(step => steps.append(element('li', '', step)));
  body.append(steps, element('p', 'muted',
    '설치하면 주소창 없이 열리고, 서비스 워커가 앱 화면을 오프라인에도 보관합니다.'));
  const actions = element('div', 'actions');
  const close = button('닫기');
  close.classList.add('primary');
  close.onclick = () => dialog.close();
  actions.append(close);
  body.append(actions);
  document.querySelector('#sheet-actions').replaceChildren(body);
  if (!dialog.open) dialog.showModal();
  close.focus({ preventScroll: true });
}

export function mountInstall(container, { notify, announce }) {
  const control = button('설치', 'install');
  control.classList.add('install-button');
  container.append(control);

  async function prompt() {
    if (isStandalone()) { notify('이미 앱으로 실행 중입니다.'); return 'installed'; }
    if (!deferred) {
      openGuide();
      announce('설치 방법을 열었습니다.');
      return 'guide';
    }
    const event = deferred;
    deferred = undefined;
    try {
      await event.prompt();
      const { outcome } = await event.userChoice;
      if (outcome === 'accepted') notify('설치를 시작했습니다. 홈 화면의 HUD 아이콘으로 열 수 있습니다.');
      else { notify('설치를 취소했습니다. 브라우저 메뉴에서 다시 설치할 수 있습니다.'); deferred = event; }
      render();
      return outcome;
    } catch {
      notify('설치 창을 열 수 없습니다. 브라우저 메뉴에서 설치하세요.');
      openGuide();
      return 'guide';
    }
  }

  function render() {
    const state = installState();
    control.hidden = state === 'installed' || state === 'desktop';
    control.setAttribute('aria-label', state === 'prompt' ? '앱으로 설치' : '앱 설치 방법');
    control.title = control.getAttribute('aria-label');
  }
  control.onclick = prompt;
  watchers.add(render);
  render();
  return { prompt, render, state: installState };
}
