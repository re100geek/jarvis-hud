import { askProvider, providerDetails } from '../ai/providers.js';
import { contextSheet } from './touch.js';
import { intentFor } from './voice.js';
import { automationIntent } from '../automation/macrodroid.js';

export function createCommands({ layout, store, core, announce, automate, onReset }) {
  let pending;
  let spoken;
  const synth = window.speechSynthesis;

  function cancel() {
    pending?.abort();
    pending = undefined;
    if (spoken) synth.cancel();
    spoken = undefined;
  }

  function speak(text) {
    const Utterance = window.SpeechSynthesisUtterance;
    if (!synth || !Utterance) return;
    const utterance = new Utterance(text);
    utterance.lang = 'ko-KR';
    spoken = utterance;
    utterance.onstart = () => { if (spoken === utterance) core.state('speaking'); };
    utterance.onend = utterance.onerror = () => {
      if (spoken === utterance) { spoken = undefined; core.state('idle'); }
    };
    synth.speak(utterance);
  }

  async function execute(value, voice = false) {
    const prompt = value.trim();
    if (!prompt) return;
    cancel();
    core.state('idle');
    const automation = automationIntent(prompt, store.value.quickActions, store.value.automation);
    if (automation) { await automate(automation, true); return; }
    const intent = intentFor(prompt);
    if (intent === 'weather' || intent === 'schedule') {
      layout.select(intent, true);
      announce(intent === 'weather' ? '날씨 위젯을 열었습니다.' : '일정 위젯을 열었습니다.');
      return;
    }
    if (intent === 'tidy') { layout.tidy(); return; }
    if (intent === 'reset') {
      contextSheet('위젯 배치와 연결 설정을 초기화할까요?', [
        ['초기화 확인', () => { onReset(); }],
      ]);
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
      const { text } = await askProvider(config, prompt, { signal: controller.signal });
      if (pending !== controller) return;
      core.answer(provider.name, text);
      core.state('idle');
      announce('AI 응답 · ' + provider.name);
      if (voice) speak(text);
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
  return { execute, cancel };
}
