const commands = new Map([
  ['날씨', 'weather'], ['일정', 'schedule'], ['전체정리', 'tidy'], ['초기화', 'reset'],
]);

export function intentFor(value) {
  return commands.get(value.trim().replace(/[\s.!?。？！]+/g, '')) ?? 'question';
}

export function mountVoice(input, execute, { button, announce, setState, onListen, onState }) {
  const Speech = window.SpeechRecognition || window.webkitSpeechRecognition;
  let active;
  let draft = '';
  function clearPreview() {
    if (!input.classList.contains('voice-interim')) return;
    input.classList.remove('voice-interim');
    input.value = draft;
  }
  function stop() {
    if (!active) return;
    const recognition = active;
    active = null;
    clearPreview();
    recognition.abort();
    button.setAttribute('aria-pressed', 'false');
  }
  button.setAttribute('aria-pressed', 'false');
  button.addEventListener('click', () => {
    if (!Speech) { onState('warning'); announce('브라우저에서 음성 인식을 지원하지 않습니다. 명령을 입력하세요.'); return; }
    if (active) { stop(); setState('idle'); announce('음성 인식을 중지했습니다.'); return; }
    const recognition = new Speech();
    active = recognition;
    draft = input.value;
    recognition.lang = 'ko-KR';
    recognition.interimResults = true;
    recognition.continuous = false;
    let finished = false;
    recognition.onstart = () => {
      if (active !== recognition) return;
      setState('listening');
      onState('ready');
      announce('듣는 중 · 한국어');
    };
    recognition.onresult = event => {
      if (active !== recognition || finished) return;
      const results = Array.from(event.results);
      const transcript = results.map(result => result[0].transcript).join(' ').trim();
      const final = results.length > 0 && results.every(result => result.isFinal);
      if (!final) {
        input.value = transcript;
        input.classList.add('voice-interim');
        announce('듣는 중 · ' + transcript);
        return;
      }
      finished = true;
      clearPreview();
      announce('음성 명령 · ' + transcript);
      execute(transcript, true);
    };
    recognition.onerror = event => {
      if (active !== recognition) return;
      finished = true;
      clearPreview();
      const errors = {
        'not-allowed': '마이크 권한을 허용하거나 명령을 입력하세요.',
        'service-not-allowed': '이 브라우저에서 음성 서비스를 사용할 수 없습니다.',
        'audio-capture': '마이크를 찾을 수 없습니다.',
        'no-speech': '음성을 감지하지 못했습니다. 다시 말하거나 명령을 입력하세요.',
      };
      setState('error');
      if (['not-allowed', 'service-not-allowed', 'audio-capture', 'network'].includes(event.error)) onState('warning');
      announce(errors[event.error] ?? '음성 인식에 연결할 수 없습니다. 명령을 입력하세요.');
    };
    recognition.onend = () => {
      if (active !== recognition) return;
      active = null;
      clearPreview();
      button.setAttribute('aria-pressed', 'false');
      if (!finished) setState('idle');
    };
    try {
      onListen();
      button.setAttribute('aria-pressed', 'true');
      announce('마이크 연결 중 · 한국어');
      recognition.start();
    } catch {
      active = null;
      button.setAttribute('aria-pressed', 'false');
      onState('warning');
      announce('음성 인식을 시작할 수 없습니다. 명령을 입력하세요.');
    }
  });
  return { stop };
}
