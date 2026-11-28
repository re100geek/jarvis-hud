(() => {
  const cdn = 'https://cdn.jsdelivr.net/npm/@mediapipe/hands@0.4.1675469240/';
  const send = (type, points) => parent.postMessage({ type, points }, '*');
  if (typeof window.Hands !== 'function') { send('hand-unavailable'); return; }
  const canvas = document.createElement('canvas');
  canvas.width = 320;
  canvas.height = 240;
  const context = canvas.getContext('2d');
  let hands;
  async function initialize() {
    try {
      hands = new window.Hands({ locateFile: file => cdn + file });
      hands.setOptions({ maxNumHands: 1, modelComplexity: 0, minDetectionConfidence: .55, minTrackingConfidence: .55 });
      hands.onResults(({ multiHandLandmarks }) => {
        const points = multiHandLandmarks?.[0]?.map(({ x, y }) => ({ x, y }));
        send('hand-result', points);
      });
      await hands.initialize();
      send('hand-ready');
    } catch {
      send('hand-unavailable');
    }
  }

  window.addEventListener('message', async event => {
    if (event.source !== parent || event.data?.type !== 'hand-frame') return;
    const image = event.data.frame;
    try {
      context.drawImage(image, 0, 0, canvas.width, canvas.height);
      await hands.send({ image: canvas });
    } catch {
      send('hand-unavailable');
    } finally {
      image.close();
    }
  });
  initialize();
})();
