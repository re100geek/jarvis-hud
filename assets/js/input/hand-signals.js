const fingers = [[5, 6, 8], [9, 10, 12], [13, 14, 16], [17, 18, 20]];
const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const clamp = (value, low, high) => Math.min(high, Math.max(low, value));
const median = values => {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)];
};

// Hand landmarks arrive in normalized screen space, so every gesture has to be
// measured against the palm itself. The palm span (wrist→middle knuckle and
// index→pinky knuckle) is stable under rotation, which makes a pinch ratio and
// a swipe distance mean the same thing for a small hand far from the camera and
// a large hand close to it.
export function handSignals(handlers) {
  let pinched = false;
  let pinchFrames = 0;
  let palmStart;
  let acquired = false;
  let cooldownUntil = 0;
  let history = [];
  let restSamples = [];
  let rest = null;
  let smallSince = 0;
  const needed = 8;

  function reset() {
    if (pinched) handlers.release(false);
    pinched = acquired = false;
    pinchFrames = 0;
    palmStart = undefined;
    history = [];
    smallSince = 0;
  }

  function thresholds() {
    if (rest === null) return { enter: .32, exit: .46 };
    const enter = clamp(rest * .3, .2, .5);
    return { enter, exit: Math.min(.66, enter * 1.35) };
  }

  function read() {
    const mode = rest === null ? 'calibrating' : 'ready';
    return { mode, rest, progress: Math.min(100, Math.round(restSamples.length / needed * 100)) };
  }

  function update(points, now) {
    if (!points?.length) { reset(); return false; }
    const wrist = points[0];
    const span = (distance(wrist, points[9]) + distance(points[5], points[17])) / 2;
    // A hand taking up less than ~3.5% of the frame gives noisy landmarks.
    if (!Number.isFinite(span) || span < .035) {
      smallSince ||= now;
      if (pinched) { handlers.release(false); pinched = false; }
      palmStart = undefined;
      acquired = false;
      history = [];
      return false;
    }
    smallSince = 0;
    const scale = span;
    const ratio = distance(points[4], points[8]) / scale;
    const index = points[8];
    handlers.cursor(index);

    const extended = fingers.filter(([base, mid, tip]) =>
      distance(wrist, points[tip]) > distance(wrist, points[mid]) * 1.17 &&
      distance(points[base], points[tip]) > scale * .59).length;
    const open = extended >= 3;

    if (open && !pinched) {
      restSamples.push(ratio);
      if (restSamples.length > 10) restSamples.shift();
      if (restSamples.length >= needed) {
        const next = median(restSamples);
        rest = rest === null ? next : rest * .9 + next * .1;
      }
    }

    const { enter, exit } = thresholds();
    const closing = ratio < (pinched ? exit : enter);
    pinchFrames = closing ? pinchFrames + 1 : 0;
    if (closing && (pinched || pinchFrames >= 2)) {
      if (!pinched) handlers.grab(index);
      else handlers.drag(index);
      pinched = true;
      history = [];
      palmStart = undefined;
      acquired = false;
      return false;
    }
    if (pinched) { handlers.release(true); pinched = false; cooldownUntil = now + 280; }

    const palm = points[9];
    const resting = history.find(value => now - value.time <= 260);
    history = history.filter(value => now - value.time <= 260);
    history.push({ x: palm.x, y: palm.y, time: now });
    if (resting && now >= cooldownUntil && open) {
      const dx = palm.x - resting.x;
      const dy = palm.y - resting.y;
      if (Math.abs(dx) > .17 && Math.abs(dx) > Math.abs(dy) * 1.5) {
        handlers.swipe(dx > 0 ? 1 : -1);
        cooldownUntil = now + 550;
        history = [];
        palmStart = undefined;
        acquired = false;
        return false;
      }
    }

    if (extended !== 4 || (resting && Math.abs(palm.x - resting.x) > .08)) {
      palmStart = undefined;
      acquired = false;
    } else if (now >= cooldownUntil) {
      palmStart ??= now;
      if (!acquired && now - palmStart >= 600) { acquired = true; handlers.palm(); }
    }
    return palmStart !== undefined && !acquired;
  }

  return { update, reset, read, get small() { return Boolean(smallSince); } };
}
