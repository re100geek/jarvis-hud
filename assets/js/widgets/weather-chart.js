const ns = 'http://www.w3.org/2000/svg';
export const metric = (value, unit) => Number.isFinite(value) ? Math.round(value) + unit : '—';

export function svgNode(tag, attrs, parent) {
  const node = document.createElementNS(ns, tag);
  for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, value);
  parent?.append(node);
  return node;
}

export function temperatureArc(value) {
  const svg = svgNode('svg', { viewBox: '0 0 100 68', 'aria-hidden': 'true' });
  const arc = 'M 8 59 A 42 42 0 0 1 92 59';
  svgNode('path', { d: arc, class: 'arc-track' }, svg);
  svgNode('path', { d: arc, pathLength: 100, class: 'arc-value',
    'stroke-dasharray': (Number.isFinite(value) ? Math.max(0, Math.min(100, (value + 25) / 70 * 100)) : 0) + ' 100' }, svg);
  for (let index = 0; index <= 6; index++) {
    const angle = Math.PI + index * Math.PI / 6;
    const x = Math.cos(angle);
    const y = Math.sin(angle);
    svgNode('line', { x1: 50 + x * 36, y1: 59 + y * 36, x2: 50 + x * 39, y2: 59 + y * 39, class: 'arc-tick' }, svg);
  }
  const text = svgNode('text', { x: 50, y: 57, 'text-anchor': 'middle', class: 'arc-readout' }, svg);
  text.textContent = metric(value, '°');
  return svg;
}

export function hourlyChart(hourly, currentTime) {
  const start = Math.max(0, hourly.time.findIndex(time => time.slice(0, 13) === currentTime.slice(0, 13)));
  const temps = hourly.temperature_2m.slice(start, start + 12);
  const rain = hourly.precipitation_probability.slice(start, start + 12);
  const readings = temps.filter(Number.isFinite);
  const min = Math.min(...readings) - 1;
  const span = Math.max(...readings) - min + 1;
  const svg = svgNode('svg', { viewBox: '0 0 240 72', role: 'img', 'aria-label':
    '12시간 기온 · ' + temps.map(value => metric(value, '°')).join(', ') +
    ' / 강수 확률 · ' + rain.map(value => metric(value, '%')).join(', ') });
  [20, 42, 64].forEach(y => svgNode('line', { x1: 0, x2: 240, y1: y, y2: y, class: 'plot-grid' }, svg));
  rain.forEach((chance, i) => {
    if (!Number.isFinite(chance)) return;
    const height = Math.max(2, chance * .45);
    svgNode('rect', { x: i * 20 + 6, y: 64 - height, width: 8, height, class: 'rain-bar' }, svg);
  });
  const points = temps.flatMap((value, i) => Number.isFinite(value) ? [i * 20 + 10 + ',' + (51 - (value - min) / span * 37)] : []);
  svgNode('polyline', { points: points.join(' '), class: 'temp-line' }, svg);
  return svg;
}
