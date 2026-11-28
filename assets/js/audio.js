export function createAudio() {
  let context;
  let analyser;
  let stream;
  let source;
  let generation = 0;
  let sound = false;

  async function start() {
    const ticket = ++generation;
    const Audio = window.AudioContext || window.webkitAudioContext;
    if (!Audio || !navigator.mediaDevices?.getUserMedia) throw new Error('오디오 입력을 지원하지 않습니다.');
    context ??= new Audio();
    await context.resume();
    const acquired = await navigator.mediaDevices.getUserMedia({ audio: true });
    if (ticket !== generation) { acquired.getTracks().forEach(track => track.stop()); return false; }
    stream = acquired;
    try {
      analyser = context.createAnalyser();
      analyser.fftSize = 256;
      analyser.smoothingTimeConstant = .76;
      source = context.createMediaStreamSource(stream);
      source.connect(analyser);
    } catch (error) {
      stop();
      throw error;
    }
    return true;
  }

  function stop() {
    generation++;
    source?.disconnect();
    stream?.getTracks().forEach(track => track.stop());
    analyser = stream = source = undefined;
    document.dispatchEvent(new Event('hud-spectrum-stop'));
  }

  async function blip() {
    if (!sound) return;
    const Audio = window.AudioContext || window.webkitAudioContext;
    if (!Audio) return;
    try {
      context ??= new Audio();
      await context.resume();
      if (!sound) return;
      const oscillator = context.createOscillator();
      const volume = context.createGain();
      const now = context.currentTime;
      oscillator.frequency.setValueAtTime(640, now);
      oscillator.frequency.exponentialRampToValueAtTime(380, now + .1);
      volume.gain.setValueAtTime(.035, now);
      volume.gain.exponentialRampToValueAtTime(.001, now + .13);
      oscillator.connect(volume).connect(context.destination);
      oscillator.start(now);
      oscillator.stop(now + .14);
    } catch {
      // Sound is optional when audio activation is unavailable.
    }
  }

  window.addEventListener('pagehide', stop);
  return { start, stop, blip, setSound(enabled) { sound = enabled; }, get analyser() { return analyser; } };
}
