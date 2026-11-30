import { appVersion } from '../state.js';
import { applyBackup, describeCounts, downloadBackup, parseBackup } from '../data/backup.js';
import { button, element } from '../ui.js';
import { contextSheet } from '../input/touch.js';
import { installState } from '../setup/install.js';

export function mountDataSection(container, store, { notify, announce, restore, install, refreshConnections }) {
  const section = element('section', 'data-section');
  const heading = element('h3', 'eyebrow', '데이터 · 앱');
  heading.id = 'data-section-title';
  section.setAttribute('aria-labelledby', heading.id);
  const facts = element('dl', 'data-facts');
  const versionValue = element('dd', 'technical', 'v' + appVersion);
  const installValue = element('dd', '', '확인 중');
  for (const [term, value] of [['앱 버전', versionValue], ['설치 상태', installValue]]) {
    const cell = element('div');
    cell.append(element('dt', 'muted', term), value);
    facts.append(cell);
  }
  const note = element('p', 'muted', '일정·시간표·링크·설정을 JSON 파일로 보관합니다. AI 키와 웹훅 주소는 안전을 위해 파일에 넣지 않습니다.');
  const actions = element('div', 'actions');
  const exportButton = button('JSON 내보내기', 'download');
  const importButton = button('JSON 가져오기', 'upload');
  const installButton = button('앱 설치', 'install');
  const file = element('input');
  file.type = 'file';
  file.accept = 'application/json,.json';
  file.hidden = true;
  actions.append(exportButton, importButton, installButton);
  const message = element('p', 'setting-message muted');
  message.setAttribute('role', 'status');
  section.append(heading, facts, note, actions, file, message);
  container.append(section);

  const labels = { installed: '앱으로 실행 중', prompt: '설치 가능', ios: '설치 방법 보기', android: '설치 방법 보기', desktop: '브라우저 탭' };
  function refreshFacts() {
    const state = installState();
    installValue.textContent = labels[state] ?? state;
    installValue.classList.toggle('ready', state === 'installed');
    installButton.hidden = state === 'installed';
  }

  exportButton.onclick = () => {
    try {
      const name = downloadBackup(store);
      message.textContent = '내보냈습니다 · ' + name;
      announce('백업 파일을 내보냈습니다.');
    } catch {
      message.textContent = '파일을 만들 수 없습니다. 브라우저 다운로드 권한을 확인하세요.';
    }
  };

  importButton.onclick = () => { file.value = ''; file.click(); };

  file.addEventListener('change', async () => {
    const chosen = file.files?.[0];
    if (!chosen) return;
    if (chosen.size > 512000) { message.textContent = '파일이 너무 큽니다. HUD에서 내보낸 파일인지 확인하세요.'; return; }
    message.textContent = '파일 확인 중';
    const result = parseBackup(await chosen.text().catch(() => ''));
    if (result.error) { message.textContent = result.error; return; }
    message.textContent = '';
    contextSheet('백업을 가져올까요? · ' + describeCounts(result.counts), [
      ['가져오기 확인', () => {
        if (!applyBackup(store, result.data)) {
          notify('가져오기 실패 · 브라우저 저장 권한을 확인하세요.');
          return;
        }
        restore();
        refreshConnections?.();
        notify('백업을 가져왔습니다 · ' + describeCounts(result.counts));
      }],
    ]);
  });

  installButton.onclick = () => install?.prompt();
  refreshFacts();
  return { refresh: refreshFacts, section,
    exportNow: () => exportButton.click(),
    importNow: () => { file.value = ''; file.click(); },
  };
}
