import { button, element } from '../ui.js';

export function mountResponseTools(notify, speaking) {
  const toolbar = element('div', 'response-tools');
  const copy = button('응답 복사');
  const listen = button('응답 재생');
  const synth = window.speechSynthesis;
  let response = '';
  let utterance;
  toolbar.append(copy, listen);

  function sync() {
    copy.disabled = !response;
    listen.disabled = !response;
    listen.setAttribute('aria-pressed', String(Boolean(utterance)));
    listen.textContent = utterance ? '재생 정지' : '응답 재생';
  }

  function stop() {
    if (!utterance) return;
    utterance = undefined;
    synth.cancel();
    speaking(false);
    sync();
  }

  function play() {
    if (!response || utterance) return;
    if (!synth || !window.SpeechSynthesisUtterance) { notify('이 브라우저에서는 응답을 읽을 수 없습니다.'); return; }
    const next = new SpeechSynthesisUtterance(response);
    next.lang = 'ko-KR';
    utterance = next;
    sync();
    next.onstart = () => { if (utterance === next) speaking(true); };
    next.onend = next.onerror = event => {
      if (utterance !== next) return;
      utterance = undefined;
      speaking(false);
      sync();
      if (event.type === 'error') notify('응답을 읽을 수 없습니다.');
    };
    try { synth.speak(next); }
    catch { stop(); notify('응답을 읽을 수 없습니다.'); }
  }

  copy.onclick = async () => {
    if (!response) return;
    try {
      await navigator.clipboard.writeText(response);
      notify('응답을 복사했습니다.');
    } catch { notify('복사할 수 없습니다. 응답 텍스트를 길게 눌러 복사하세요.'); }
  };
  listen.onclick = () => utterance ? stop() : play();
  sync();
  return { toolbar, play, stop, setResponse(text) { stop(); response = text; sync(); } };
}
