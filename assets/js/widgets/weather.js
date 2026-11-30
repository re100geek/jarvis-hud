import { button, element, icon } from '../ui.js';
import { conditions, forecast, searchCity, timedRequest } from './weather-data.js';
import { hourlyChart, metric, temperatureArc } from './weather-chart.js';
import { adviceFor } from './weather-advice.js';

function condition(code) { return conditions.get(code) ?? ['기상 정보 없음', 'weather']; }

export function mountWeather(card, store, announce, onChange) {
  const readings = element('div', 'stack weather-readings');
  const stamp = element('p', 'weather-stamp muted technical');
  const cityForm = element('form', 'city-form');
  const cityInput = element('input');
  cityInput.setAttribute('aria-label', '도시 이름');
  cityInput.placeholder = '도시 이름';
  cityInput.required = true;
  cityInput.minLength = 2;
  cityInput.maxLength = 80;
  const search = button('검색');
  search.type = 'submit';
  cityForm.append(cityInput, search);
  const results = element('div', 'search-results');
  const status = element('p', 'muted');
  status.setAttribute('role', 'status');
  const controls = element('div', 'actions');
  const locate = button('내 위치');
  const refresh = button('새로고침');
  controls.append(locate, refresh);
  const credit = element('p', 'weather-credit');
  const creditLink = element('a', 'button-link', 'Open-Meteo');
  creditLink.href = 'https://open-meteo.com/';
  creditLink.target = '_blank';
  creditLink.rel = 'noopener noreferrer';
  credit.append(creditLink);
  const meta = element('div', 'weather-meta');
  meta.append(stamp, credit);
  card.body.append(readings, cityForm, results, controls, status, meta);
  let activeForecast;
  let activeSearch;
  let cityRevision = 0;

  function render(data, state) {
    const { city } = store.value;
    const current = data?.current;
    const [label, symbol] = condition(current?.weather_code);
    const above = element('div', 'weather-current');
    const about = element('div');
    const description = element('p', 'weather-condition');
    description.innerHTML = icon(symbol);
    description.append(document.createTextNode(current ? label : '데이터 대기'));
    about.append(element('h3', 'city-name', city.name), description);
    above.append(about, temperatureArc(current?.temperature_2m));
    const metrics = element('dl', 'weather-metrics');
    const hour = data?.hourly?.time.findIndex(time => time.slice(0, 13) === current?.time.slice(0, 13));
    const chance = data?.hourly?.precipitation_probability[hour];
    for (const [labelText, value] of [
      ['체감', metric(current?.apparent_temperature, '°C')], ['습도', metric(current?.relative_humidity_2m, '%')],
      ['바람', metric(current?.wind_speed_10m, ' km/h')], ['강수', metric(chance, '%')],
    ]) {
      const cell = element('div');
      cell.append(element('dt', 'muted', labelText), element('dd', 'technical', value));
      metrics.append(cell);
    }
    readings.replaceChildren(above, metrics);
    const advice = current ? adviceFor(data) : null;
    if (advice) {
      const line = element('p', 'weather-advice');
      line.dataset.tone = advice.tone;
      line.innerHTML = icon(advice.icon);
      line.append(document.createTextNode(advice.text));
      readings.append(line);
    }
    if (current && data.hourly && data.daily) {
      const figure = element('figure', 'weather-figure');
      const caption = element('figcaption', 'eyebrow', '향후 12시간 · 기온 / 강수');
      figure.append(caption, hourlyChart(data.hourly, current.time));
      const days = element('div', 'forecast-days');
      data.daily.time.forEach((date, i) => {
        const entry = element('div');
        const [weather, image] = condition(data.daily.weather_code[i]);
        entry.append(element('p', 'technical muted', date.slice(5).replace('-', '/')));
        const sign = element('span', 'forecast-icon');
        sign.innerHTML = icon(image);
        sign.append(element('span', 'sr-only', weather));
        entry.append(sign, element('p', 'technical', metric(data.daily.temperature_2m_min[i], '°') + ' / ' +
          metric(data.daily.temperature_2m_max[i], '°')), element('p', 'technical muted', metric(data.daily.precipitation_probability_max[i], '%')));
        days.append(entry);
      });
      readings.append(figure, days);
    }
    const time = data?.updatedAt ? new Date(data.updatedAt).toLocaleTimeString('ko-KR', { hour: '2-digit', minute: '2-digit' }) : '—';
    onChange({ updatedAt: data?.updatedAt, failed: state === '오프라인', loading: state === '갱신 중' });
    stamp.textContent = '마지막 갱신 ' + time + ' · ' + state;
    card.dot.classList.toggle('ready', state === '최신');
    card.dot.classList.toggle('warning', state === '오프라인');
    card.summary.textContent = city.name + ' · ' + (current ? metric(current.temperature_2m, '°C') + ' · ' + label : state);
  }

  async function load() {
    activeForecast?.controller.abort();
    const { city, weather } = store.value;
    if (!navigator.onLine) { activeForecast = undefined; render(weather, '오프라인'); return; }
    const request = timedRequest();
    activeForecast = request;
    render(weather, '갱신 중');
    try {
      const data = await forecast(city, request.signal);
      if (activeForecast !== request) return;
      if (!data.current?.time || !data.hourly?.time || !data.daily?.time) throw new Error('Invalid forecast');
      const updated = { ...data, updatedAt: Date.now() };
      store.update({ weather: updated });
      render(updated, '최신');
    } catch {
      if (activeForecast === request) render(weather, '오프라인');
    } finally {
      request.done();
    }
  }

  function selectCity(city) {
    cityRevision++;
    activeSearch?.controller.abort();
    store.update({ city, weather: null });
    results.replaceChildren();
    status.textContent = '';
    cityInput.value = '';
    announce('날씨 위치 · ' + city.name);
    load();
  }

  cityForm.addEventListener('submit', async event => {
    event.preventDefault();
    activeSearch?.controller.abort();
    const request = timedRequest();
    const revision = ++cityRevision;
    activeSearch = request;
    results.replaceChildren();
    status.textContent = '도시 검색 중';
    try {
      const { results: cities = [] } = await searchCity(cityInput.value.trim(), request.signal);
      if (revision !== cityRevision) return;
      status.textContent = cities.length ? '날씨를 볼 도시를 선택하세요.' : '검색 결과가 없습니다.';
      cities.forEach(({ name, latitude, longitude, admin1, country }) => {
        const option = button([...new Set([name, admin1, country].filter(Boolean))].join(' · '));
        option.addEventListener('click', () => selectCity({ name, latitude, longitude }));
        results.append(option);
      });
    } catch {
      if (revision === cityRevision) status.textContent = '도시 검색에 연결할 수 없습니다.';
    } finally {
      request.done();
    }
  });

  locate.addEventListener('click', () => {
    const revision = ++cityRevision;
    if (!navigator.geolocation) { status.textContent = '기기에서 위치 기능을 지원하지 않습니다.'; return; }
    status.textContent = '위치 권한 확인 중';
    navigator.geolocation.getCurrentPosition(({ coords }) => {
      if (revision !== cityRevision) return;
      selectCity({ name: '내 위치', latitude: Number(coords.latitude.toFixed(2)), longitude: Number(coords.longitude.toFixed(2)) });
    }, () => { if (revision === cityRevision) status.textContent = '위치를 확인할 수 없습니다. 도시 이름으로 검색하세요.'; },
    { timeout: 8000, maximumAge: 60000 });
  });
  refresh.addEventListener('click', load);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) load(); });
  window.addEventListener('online', load);
  window.addEventListener('offline', load);
  setInterval(() => { if (!document.hidden) load(); }, 600000);
  load();
  return { load, clear() { cityRevision++; activeSearch?.controller.abort(); results.replaceChildren(); status.textContent = ''; cityForm.reset(); load(); } };
}
