import { askProvider } from '../ai/providers.js';
import { button, element } from '../ui.js';

export function mountResponseTools({ notify, speaking, store, display }) {
  const toolbar = element('div', 'response-tools');
  const copy = button('응답 복사');
  const summaryButton = button('요약');
  const retry = button('재실행');
  const listen = button('응답 재생');
  const originalButton = button('원문');
  const metadata = element('p', 'response-meta muted technical');
  const errorLine = element('p', 'response-error alert');
  errorLine.setAttribute('role', 'status');
  toolbar.append(copy, summaryButton, retry, listen, originalButton);
  const synth = window.speechSynthesis;
  let original = '';
  let summary = '';
  let prompt = '';
  let showingSummary = false;
  let utterance;
  let work;
  const visible = () => showingSummary ? summary : original;

  function sync() {
    copy.disabled = !original;
    listen.disabled = !original;
    summaryButton.disabled = !original || !store.value.provider || Boolean(work);
    retry.disabled = !original || !prompt || !store.value.provider || Boolean(work);
    summaryButton.setAttribute('aria-busy', String(work?.kind === 'summary'));
    retry.setAttribute('aria-busy', String(work?.kind === 'retry'));
    summaryButton.textContent = work?.kind === 'summary' ? '요약 중…' : '요약';
    retry.textContent = work?.kind === 'retry' ? '재실행 중…' : '재실행';
    originalButton.hidden = !showingSummary;
    listen.setAttribute('aria-pressed', String(Boolean(utterance)));
    listen.textContent = utterance ? '재생 정지' : '응답 재생';
    const count = Array.from(visible()).length;
    metadata.hidden = !count;
    const seconds = Math.max(3, Math.round(count / 4.6));
    metadata.textContent = count ? count.toLocaleString('ko-KR') + '자 · 약 ' +
      (seconds < 60 ? seconds + '초' : Math.round(seconds / 60) + '분') : '';
  }

  function stop() {
    if (!utterance) return;
    utterance = undefined;
    synth.cancel();
    speaking(false);
    sync();
  }

  function play(text = visible()) {
    if (!text || utterance) return;
    if (!synth || !window.SpeechSynthesisUtterance) { notify('이 브라우저에서는 응답을 읽을 수 없습니다.'); return; }
    const next = new SpeechSynthesisUtterance(text);
    next.lang = 'ko-KR';
    utterance = next;
    sync();
    next.onstart = () => { if (utterance === next) speaking(true); };
    next.onend = next.onerror = event => {
      if (utterance !== next) return;
      utterance = undefined;
      speaking(false);
      sync();
      if (event.type === 'error') notify('응답을 읽을 수 없습니다. 기기의 음성 출력 설정을 확인하세요.');
    };
    try { synth.speak(next); }
    catch { stop(); notify('응답을 읽을 수 없습니다. 기기의 음성 출력 설정을 확인하세요.'); }
  }

  function cancel() {
    work?.controller.abort();
    work = undefined;
    stop();
    sync();
  }

  async function request(kind) {
    const config = store.value.provider;
    if (!config || !original || work || (kind === 'retry' && !prompt)) return;
    if (kind === 'summary' && summary) {
      stop();
      showingSummary = true;
      display(summary);
      errorLine.textContent = '';
      sync();
      return;
    }
    stop();
    errorLine.textContent = '';
    const controller = new AbortController();
    const operation = { controller, kind };
    work = operation;
    sync();
    const timer = setTimeout(() => controller.abort(), 30000);
    try {
      const question = kind === 'summary' ? '다음 답변을 한국어 3줄 이내로 요약해줘:\n\n' + original : prompt;
      const { text } = await askProvider(config, question, { signal: controller.signal });
      if (work !== operation || config !== store.value.provider) return;
      if (kind === 'summary') { summary = text; showingSummary = true; }
      else { original = text; summary = ''; showingSummary = false; }
      stop();
      display(visible());
    } catch (error) {
      if (work === operation) errorLine.textContent = (kind === 'summary' ? '요약 실패 · ' : '재실행 실패 · ') + error.message;
    } finally {
      clearTimeout(timer);
      if (work === operation) { work = undefined; sync(); }
    }
  }

  copy.onclick = async () => {
    if (!original) return;
    try {
      await navigator.clipboard.writeText(visible());
      notify('응답을 복사했습니다.');
    } catch { notify('복사할 수 없습니다. 응답 텍스트를 길게 눌러 복사하세요.'); }
  };
  listen.onclick = () => utterance ? stop() : play();
  summaryButton.onclick = () => request('summary');
  retry.onclick = () => request('retry');
  originalButton.onclick = () => {
    stop();
    showingSummary = false;
    display(original);
    sync();
    summaryButton.focus();
  };
  sync();
  return { toolbar, metadata, errorLine, play, stop, cancel,
    sample() { stop(); play('자비스 음성 출력 테스트입니다.'); },
    summarize() {
      if (!original || !store.value.provider || work) return false;
      request('summary');
      return true;
    },
    retry() {
      if (!original || !prompt || !store.value.provider || work) return false;
      request('retry');
      return true;
    },
    async copyNow() {
      if (!original) return false;
      try {
        await navigator.clipboard.writeText(visible());
        notify('응답을 복사했습니다.');
        return true;
      } catch { notify('복사할 수 없습니다. 응답 텍스트를 길게 눌러 복사하세요.'); return false; }
    },
    setResponse(text, question = '') {
      cancel();
      original = text;
      prompt = question;
      summary = '';
      showingSummary = false;
      errorLine.textContent = '';
      sync();
    },
  };
}
