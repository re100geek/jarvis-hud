import { notificationAction, sendNotification } from '../automation/macrodroid.js';
import { button, element, field } from '../ui.js';

const guideText = [
  'MacroDroid에서 새 매크로를 만듭니다.',
  '트리거 · 웹훅(URL) · 트리거 이름: ' + notificationAction,
  '액션 · 알림 표시 · 제목과 본문에 웹훅 쿼리 변수 title, text를 넣습니다.',
  '(변수 이름은 MacroDroid 매직 텍스트 목록에서 확인하세요.)',
  '저장한 뒤 HUD에서 알림 보내기를 누르면 기기에 알림이 표시됩니다.',
].join('\n');

export function mountNotifyBridge(card, store, { configure, announce, notify, onFailure, record }) {
  const section = element('section', 'notify-bridge');
  const heading = element('h3', 'eyebrow', '알림 브리지');
  heading.id = 'notify-bridge-title';
  section.setAttribute('aria-labelledby', heading.id);
  const title = element('input');
  title.maxLength = 80;
  title.value = 'HUD 알림';
  const text = element('input');
  text.maxLength = 200;
  text.value = '자비스 HUD에서 보낸 알림입니다.';
  const actions = element('div', 'actions');
  const send = button('알림 보내기', 'automation');
  const guide = button('매크로 안내', 'settings');
  guide.setAttribute('aria-expanded', 'false');
  guide.setAttribute('aria-controls', 'notify-guide-steps');
  const copyGuide = button('안내 복사', 'download');
  const copyLink = button('HUD 링크 복사', 'launch');
  actions.append(send, guide, copyGuide, copyLink);
  const message = element('p', 'setting-message muted');
  message.setAttribute('role', 'status');
  const details = element('div', 'notify-guide');
  details.id = 'notify-guide-steps';
  details.hidden = true;
  const steps = element('ol', 'permission-steps');
  guideText.split('\n').forEach(line => steps.append(element('li', '', line)));
  details.append(steps);
  section.append(heading, field('알림 제목', title), field('알림 내용', text), actions, message, details);
  card.body.append(section);
  let pending;

  async function run() {
    const config = store.value.automation;
    if (!config) {
      message.textContent = '웹훅 주소를 먼저 저장하세요.';
      configure();
      return;
    }
    if (!navigator.onLine) { message.textContent = '오프라인 · 알림을 보내지 못했습니다.'; return; }
    if (pending) return;
    const controller = new AbortController();
    pending = controller;
    send.disabled = true;
    send.textContent = '전송 중…';
    message.textContent = '기기로 요청 보내는 중';
    announce('알림 브리지 · 요청 전송');
    const timer = setTimeout(() => controller.abort(), 12000);
    try {
      const status = await sendNotification(config, { title: title.value, text: text.value }, controller.signal);
      message.textContent = 'HTTP ' + status + ' · 기기 알림 기록을 확인하세요.';
      record?.('알림 브리지', 'HTTP ' + status, status >= 400);
      if (status >= 400) onFailure?.('HTTP ' + status);
      else notify('알림 요청을 보냈습니다 · HTTP ' + status);
    } catch {
      const reason = controller.signal.aborted ? '응답 시간 초과' : '네트워크 또는 CORS 오류';
      message.textContent = reason + ' · 트리거 이름 ' + notificationAction + '을 확인하세요.';
      record?.('알림 브리지', reason, true);
      onFailure?.(reason);
    } finally {
      clearTimeout(timer);
      if (pending === controller) pending = undefined;
      send.disabled = false;
      send.textContent = '알림 보내기';
    }
  }

  async function copy(value, confirmation) {
    try { await navigator.clipboard.writeText(value); message.textContent = confirmation; }
    catch { message.textContent = '복사할 수 없습니다. 화면의 내용을 길게 눌러 복사하세요.'; }
  }

  send.onclick = run;
  guide.onclick = () => { details.hidden = !details.hidden; guide.setAttribute('aria-expanded', String(!details.hidden)); };
  copyGuide.onclick = () => copy(guideText, '매크로 안내를 복사했습니다.');
  copyLink.onclick = () => copy(location.origin + location.pathname + '#open=routine',
    'HUD 링크를 복사했습니다 · MacroDroid 알림 액션에 붙여 넣으세요.');
  return { section };
}
