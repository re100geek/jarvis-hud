import { button, element } from '../ui.js';

const kinds = {
  camera: { label: '카메라', name: 'camera' },
  microphone: { label: '마이크', name: 'microphone' },
};

export function permissionLabel(kind) {
  return kinds[kind]?.label ?? kind;
}

export async function permissionState(kind) {
  try {
    const status = await navigator.permissions?.query({ name: kinds[kind]?.name ?? kind });
    return status?.state ?? 'unknown';
  } catch {
    // Permissions API absent or the name is unsupported (Safari, older Chrome).
    return 'unknown';
  }
}

function platform() {
  const ua = navigator.userAgent;
  if (/Android/i.test(ua)) return 'android';
  if (/iPhone|iPad|iPod/i.test(ua)) return 'ios';
  return 'desktop';
}

// Chrome on Android never shows the permission dialog twice: once it is denied
// the only way back is the site settings, so the steps name the exact controls.
export function guideSteps(kind) {
  const label = permissionLabel(kind);
  const place = platform();
  if (place === 'android') {
    return [
      '주소창 왼쪽의 자물쇠 아이콘을 누릅니다.',
      '권한을 누르고 ' + label + ' 권한을 허용으로 바꿉니다.',
      'HUD 화면으로 돌아와 다시 시도를 누릅니다.',
    ];
  }
  if (place === 'ios') {
    return [
      '주소창 왼쪽의 aA 또는 사이트 설정을 누릅니다.',
      label + ' 항목을 허용으로 바꿉니다.',
      'HUD 화면으로 돌아와 다시 시도를 누릅니다.',
    ];
  }
  return [
    '주소창 왼쪽의 사이트 정보 아이콘을 누릅니다.',
    '권한에서 ' + label + ' 권한을 허용으로 바꿉니다.',
    'HUD 화면으로 돌아와 다시 시도를 누릅니다.',
  ];
}

export function permissionNote(kind, state) {
  const label = permissionLabel(kind);
  if (state === 'denied') {
    return '이 브라우저는 차단된 권한을 다시 묻지 않습니다. 위 설정을 바꾼 뒤 다시 시도하세요. ' +
      'Android 설정 > 애플리케이션 > Chrome > 권한에서도 ' + label + ' 권한을 켤 수 있습니다.';
  }
  if (state === 'prompt') return '다시 시도를 누르면 브라우저가 ' + label + ' 권한 창을 표시합니다.';
  if (state === 'granted') return label + ' 권한은 이미 허용되어 있습니다. 기기에서 다른 앱이 사용 중인지 확인하세요.';
  return '브라우저가 권한 상태를 알려 주지 않습니다. 위 설정을 확인한 뒤 다시 시도하세요. ' +
    '터치와 입력 명령은 권한 없이 그대로 쓸 수 있습니다.';
}

export function openPermissionGuide(kind, { retry, notify } = {}) {
  const dialog = document.querySelector('#sheet');
  const label = permissionLabel(kind);
  document.querySelector('#sheet-title').textContent = label + ' 권한 다시 켜기';
  const body = element('div', 'fields permission-guide');
  const steps = element('ol', 'permission-steps');
  guideSteps(kind).forEach(step => steps.append(element('li', '', step)));
  const note = element('p', 'muted', permissionNote(kind, 'unknown'));
  note.setAttribute('role', 'status');
  const state = element('p', 'technical muted permission-state', '권한 상태 확인 중');
  const actions = element('div', 'actions');
  const retryButton = button('다시 시도');
  retryButton.classList.add('primary');
  const check = button('권한 확인');
  const close = button('닫기');
  actions.append(retryButton, check, close);
  body.append(steps, note, state, actions);
  document.querySelector('#sheet-actions').replaceChildren(body);
  if (!dialog.open) dialog.showModal();

  async function refresh() {
    const current = await permissionState(kind);
    state.textContent = '권한 상태 · ' + ({ granted: '허용', denied: '차단', prompt: '물음', unknown: '알 수 없음' }[current] ?? current);
    state.classList.toggle('alert', current === 'denied');
    note.textContent = permissionNote(kind, current);
    return current;
  }
  retryButton.addEventListener('click', async () => {
    dialog.close();
    if (retry) retry();
    else notify?.(label + ' 권한을 켤 화면을 열 수 없습니다.');
  });
  check.addEventListener('click', refresh);
  close.addEventListener('click', () => dialog.close());
  refresh();
  retryButton.focus({ preventScroll: true });
}
