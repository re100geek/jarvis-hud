import { askProvider, providerDetails } from '../ai/providers.js';
import { contextSheet } from './touch.js';
import { parseCommand } from './voice.js';
import { automationIntent } from '../automation/macrodroid.js';

const helpText = [
  '명령 예시',
  '· 날씨 · 오늘 날씨 · 우산 필요해',
  '· 일정 · 내일 일정 · 시간표 · 시험',
  '· 전체 정리 · 초기화',
  '· 요약해줘 · 다시 · 복사 · 멈춰',
  '· 카메라 켜 · 카메라 꺼 · 설치',
  '· 백업 · 복원 · 도움말',
  '· 자동화 실행 <트리거 이름> (MacroDroid)',
  '· 명령 칩을 길게 누르면 고정·수정 (최대 6개)',
  '그 밖의 문장은 연결한 AI로 보냅니다.',
].join('\n');

export function createCommands({ layout, store, core, announce, automate, onReset, actions = {} }) {
  let pending;
  function cancel() {
    pending?.abort();
    pending = undefined;
    core.stopResponse();
  }

  function handoff(intent, text) {
    const id = intent === 'routine' ? 'routine' : intent;
    layout.select(id, true);
    const labels = { weather: '날씨', schedule: '일정', routine: '시간표' };
    announce(labels[intent] + ' 위젯을 열었습니다.' + (text && text.includes('시험') ? ' · 시험 D-day' : ''));
  }

  async function execute(value, voice = false) {
    const prompt = value.trim();
    if (!prompt) return;
    cancel();
    core.state('idle');
    const { intent, text } = parseCommand(prompt);
    if (intent === 'question') {
      const automation = automationIntent(prompt, store.value.quickActions, store.value.automation);
      if (automation) { await automate(automation, true); return; }
    }
    if (intent === 'weather' || intent === 'schedule' || intent === 'routine') { handoff(intent, text); return; }
    if (intent === 'tidy') { layout.tidy(); return; }
    if (intent === 'reset') {
      contextSheet('위젯 배치와 연결 설정을 초기화할까요?', [
        ['초기화 확인', () => { onReset(); }],
      ]);
      return;
    }
    if (intent === 'summary' || intent === 'retry') {
      layout.select('core', true);
      const run = intent === 'summary' ? core.summarize : core.retry;
      const ok = await run?.();
      announce(ok ? (intent === 'summary' ? '요약을 요청했습니다.' : '마지막 질문을 다시 보냈습니다.')
        : '요약하거나 다시 실행할 응답이 없습니다. 먼저 질문하세요.');
      return;
    }
    if (intent === 'copy') {
      const ok = await core.copyResponse?.();
      announce(ok ? '응답을 복사했습니다.' : '복사할 응답이 없거나 클립보드가 막혀 있습니다.');
      return;
    }
    if (intent === 'stop') {
      actions.stop?.();
      announce('음성과 재생을 멈췄습니다.');
      return;
    }
    if (intent === 'camera-on' || intent === 'camera-off') {
      actions[intent === 'camera-on' ? 'cameraOn' : 'cameraOff']?.();
      announce(intent === 'camera-on' ? '카메라를 켭니다.' : '카메라를 껐습니다.');
      return;
    }
    if (intent === 'install') { actions.install?.(); return; }
    if (intent === 'export' || intent === 'import') {
      actions[intent === 'export' ? 'exportData' : 'importData']?.();
      return;
    }
    if (intent === 'help') {
      layout.select('core', true);
      core.answer('HUD', helpText);
      announce('명령 도움말을 열었습니다.');
      return;
    }

    const config = store.value.provider;
    const provider = providerDetails(config?.provider);
    if (!provider) {
      announce('날씨 / 일정 / 전체 정리를 입력하거나 연결 설정에서 AI를 추가하세요.');
      layout.select('settings', true);
      return;
    }

    layout.select('core', true);
    core.state('thinking');
    core.answer(provider.name, '응답을 기다리는 중입니다.');
    announce('AI 요청 · ' + provider.name);
    const controller = new AbortController();
    pending = controller;
    const timer = setTimeout(() => controller.abort(), 30000);
    try {
      const { text: answer } = await askProvider(config, prompt, { signal: controller.signal });
      if (pending !== controller) return;
      core.answer(provider.name, answer, true, prompt);
      core.state('idle');
      announce('AI 응답 · ' + provider.name);
      if (voice) core.playResponse();
    } catch (error) {
      if (pending !== controller) return;
      core.state('error');
      core.answer(provider.name, error.message);
      announce('AI 오류 · ' + error.message);
    } finally {
      clearTimeout(timer);
      if (pending === controller) pending = undefined;
    }
  }

  window.addEventListener('pagehide', cancel);
  return { execute, cancel, helpText };
}
