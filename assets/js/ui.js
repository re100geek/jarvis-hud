const paths = {
  weather: 'M7 18h10a4 4 0 0 0 0-8 5 5 0 0 0-9.6 1.5A3.3 3.3 0 0 0 7 18Z',
  sun: 'M12 2v3m0 14v3M2 12h3m14 0h3M5 5l2 2m10 10 2 2m0-14-2 2M7 17l-2 2M16 12a4 4 0 1 0-8 0 4 4 0 0 0 8 0Z',
  rain: 'M7 14h10a4 4 0 0 0 0-8 5 5 0 0 0-9.6 1.5A3.3 3.3 0 0 0 7 14Zm2 3-2 4m6-4-2 4m6-4-2 4',
  calendar: 'M4 6h16v14H4zM7 3v6m10-6v6M4 11h16m-12 4h3',
  launch: 'M13 4h7v7m0-7-9 9m6 0v7H4V7h7',
  settings: 'M4 6h16M4 12h16M4 18h16M8 3v6m8 0v6m-6 0v6',
  core: 'M12 3 21 8v8l-9 5-9-5V8Zm0 5 4 7H8Z',
  automation: 'M8 3h8v18H8zm4 13h.01m1-9-3 4h4l-2 3',
  camera: 'M3 6h12v12H3zm12 4 6-4v12l-6-4',
  tidy: 'M3 5h7v5H3zm11 0h7v5h-7zM3 14h7v5H3zm11 0h7v5h-7z',
  mic: 'M9 5a3 3 0 0 1 6 0v6a3 3 0 0 1-6 0Zm-3 6a6 6 0 0 0 12 0m-6 6v4m-4 0h8',
  audio: 'M3 10v4m4-7v10m5-14v18m5-14v10m4-7v4',
  volume: 'M3 9h4l5-4v14l-5-4H3zm13-1a6 6 0 0 1 0 8m3-11a10 10 0 0 1 0 14',
  chevron: 'm6 9 6 6 6-6',
  grip: 'M9 5h.01m5.99 0h.01M9 12h.01m5.99 0h.01M9 19h.01m5.99 0h.01',
  previous: 'm15 6-6 6 6 6',
  next: 'm9 6 6 6-6 6',
  up: 'm6 15 6-6 6 6',
  close: 'M6 6l12 12M18 6 6 18',
  plus: 'M12 5v14M5 12h14',
  routine: 'M12 7v5l3.5 2M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18Z',
  clock: 'M12 7v5l3.5 2M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18Z',
  umbrella: 'M12 3a9 9 0 0 1 9 9H3a9 9 0 0 1 9-9Zm0 9v6a2 2 0 0 0 4 0',
  layer: 'M8 4 4 6l2 5 2-1v10h8V10l2 1 2-5-4-2-4 3Z',
  download: 'M12 4v11m0 0 4-4m-4 4-4-4M5 19h14',
  upload: 'M12 20V9m0 0 4 4m-4-4-4 4M5 5h14',
  install: 'M12 3v11m0 0 4-4m-4 4-4-4M4 16v4h16v-4',
  update: 'M20 12a8 8 0 1 1-2.4-5.7M20 4v5h-5',
  lock: 'M6 11h12v9H6zM9 11V8a3 3 0 0 1 6 0v3',
  check: 'm5 13 4 4L19 7',
  help: 'M12 17h.01M9.5 9.2a2.5 2.5 0 1 1 3.6 2.2c-.7.4-1.1 1-1.1 1.8M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18Z',
  exam: 'M5 4h14v16H5zM8 8h8M8 12h8M8 16h4',
};

export function icon(name) {
  return `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${name === 'grip' ? 3 : 1.5}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${paths[name]}"/></svg>`;
}

export function element(tag, name, value) {
  const node = document.createElement(tag);
  if (name) node.className = name;
  if (value !== undefined) node.textContent = value;
  return node;
}

export function button(label, image, className) {
  const node = element('button', className);
  node.type = 'button';
  if (image) node.innerHTML = icon(image);
  if (label) {
    // Match the class, not the whole attribute: a caller may add its own class
    // next to icon-button, and an icon-only button must never grow a text label.
    const iconOnly = (className ?? '').split(/\s+/).includes('icon-button');
    if (iconOnly) node.setAttribute('aria-label', label);
    else if (image) {
      node.classList.add('icon-text-button');
      node.append(element('span', 'button-text', label));
    }
    else node.append(document.createTextNode(label));
    node.title = label;
  }
  return node;
}

export function field(label, input) {
  const node = element('label', 'field', label);
  node.append(input);
  return node;
}
