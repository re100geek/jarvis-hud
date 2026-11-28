const fingers = [[5, 6, 8], [9, 10, 12], [13, 14, 16], [17, 18, 20]];
const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

export function handSignals(handlers) {
  let pinched = false;
  let palmStart;
  let acquired = false;
  let cooldownUntil = 0;
  let history = [];

  function reset() {
    if (pinched) handlers.release(false);
    pinched = acquired = false;
    palmStart = undefined;
    history = [];
  }

  function update(points, now) {
    if (!points?.length) { reset(); return false; }
    const wrist = points[0];
    const scale = Math.max(.025, distance(wrist, points[9]));
    const ratio = distance(points[4], points[8]) / scale;
    const isPinch = ratio < (pinched ? .46 : .32);
    const index = points[8];
    handlers.cursor(index);
    if (isPinch) {
      if (!pinched) handlers.grab(index);
      else handlers.drag(index);
      pinched = true;
      history = [];
      palmStart = undefined;
      acquired = false;
      return false;
    }
    if (pinched) { handlers.release(true); pinched = false; cooldownUntil = now + 280; }

    const extended = fingers.filter(([base, mid, tip]) =>
      distance(wrist, points[tip]) > distance(wrist, points[mid]) * 1.17 &&
      distance(points[base], points[tip]) > scale * .59).length;
    const palm = points[9];
    const resting = history.find(value => now - value.time <= 260);
    history = history.filter(value => now - value.time <= 260);
    history.push({ x: palm.x, y: palm.y, time: now });
    if (resting && now >= cooldownUntil && (extended >= 3 || extended === 0)) {
      const dx = palm.x - resting.x;
      const dy = palm.y - resting.y;
      if (Math.abs(dx) > .17 && Math.abs(dx) > Math.abs(dy) * 1.65) {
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

  return { update, reset };
}
