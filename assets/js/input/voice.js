const wakeWord = /^(?:헤이\s*|헤이,?\s*)?(?:자비스|jarvis|피클)(?:야|아)?[,.\s]*/iu;

// Speech recognition adds punctuation, wake words and filler endings. Strip
// those first so "자비스, 오늘 날씨 알려줘." and "오늘 날씨" are the same command.
export function normalizeCommand(value) {
  return String(value ?? '')
    .normalize('NFC')
    .replace(/[\u200b-\u200d\ufeff]/g, '')
    .replace(wakeWord, '')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/[.!?。？！,]+$/u, '')
    .trim();
}

const intents = [
  ['stop', /^(?:그만|멈춰|멈춰줘|정지|중지|조용히|조용히\s*해|쉿)$/u],
  ['weather', /^(?:(?:오늘|내일|모레|이번\s*주)\s*)?(?:날씨|기온|온도|일기\s*예보)(?:\s*(?:어때|어때요|알려줘|알려줄래|보여줘|어떻게))?$/u],
  ['weather', /^(?:우산|우산\s*필요해|비\s*와|비\s*오나|옷차림|옷\s*뭐\s*입지|추워|더워)$/u],
  ['schedule', /^(?:(?:오늘|내일|이번\s*주|다음)\s*)?(?:일정|스케줄)(?:\s*(?:알려줘|알려줄래|보여줘|어때|어떻게))?$/u],
  ['routine', /^(?:(?:오늘|내일)\s*)?(?:시간표|수업|다음\s*수업|무슨\s*수업)(?:\s*(?:알려줘|보여줘|뭐야|어때))?$/u],
  ['routine', /^(?:시험|디데이|디\s*데이|d\s*-?\s*day)$/u],
  ['tidy', /^(?:전체\s*)?(?:정리|배치\s*정리|화면\s*정리)(?:\s*해줘)?$/u],
  ['reset', /^(?:초기화|리셋|처음\s*상태로|초기\s*상태로)(?:\s*해줘)?$/u],
  ['summary', /^(?:요약|요약해줘|짧게|간단히|한\s*줄로)(?:\s*해줘)?$/u],
  ['retry', /^(?:다시|다시\s*해줘|재실행|다시\s*실행)(?:\s*해줘)?$/u],
  ['copy', /^(?:복사|복사해줘|답\s*복사|응답\s*복사)$/u],
  ['camera-on', /^카메라\s*(?:켜|켜줘|시작|온|on)$/u],
  ['camera-off', /^카메라\s*(?:꺼|꺼줘|정지|오프|off|끄기)$/u],
  ['install', /^(?:설치|앱\s*설치|홈\s*화면에\s*추가)(?:\s*해줘)?$/u],
  ['export', /^(?:백업|내보내기)(?:\s*해줘)?$/u],
  ['import', /^(?:복원|가져오기|불러오기)(?:\s*해줘)?$/u],
  ['help', /^(?:도움말|도와줘|명령어|뭐\s*할\s*수\s*있어|사용법)$/u],
];

export function parseCommand(value) {
  const text = normalizeCommand(value);
  for (const [intent, pattern] of intents) if (pattern.test(text)) return { intent, text };
  return { intent: 'question', text };
}

export function intentFor(value) {
  return parseCommand(value).intent;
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
    if (!Speech) { onState('warning', { kind: 'microphone' }); announce('브라우저에서 음성 인식을 지원하지 않습니다. 명령을 입력하세요.'); return; }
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
      if (['not-allowed', 'service-not-allowed', 'audio-capture', 'network'].includes(event.error)) {
        onState('warning', { kind: 'microphone', denied: event.error === 'not-allowed' });
      }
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
      onState('warning', { kind: 'microphone' });
      announce('음성 인식을 시작할 수 없습니다. 명령을 입력하세요.');
    }
  });
  return { stop };
}
