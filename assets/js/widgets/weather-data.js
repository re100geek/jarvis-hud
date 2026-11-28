export const conditions = new Map([
  [0, ['맑음', 'sun']], [1, ['대체로 맑음', 'sun']], [2, ['구름 조금', 'weather']],
  [3, ['흐림', 'weather']], [45, ['안개', 'weather']], [48, ['서리 안개', 'weather']],
  ...[51, 53, 55].map(code => [code, ['이슬비', 'rain']]),
  ...[56, 57].map(code => [code, ['어는 이슬비', 'rain']]),
  ...[61, 63, 65].map(code => [code, ['비', 'rain']]),
  ...[66, 67].map(code => [code, ['어는 비', 'rain']]),
  ...[71, 73, 75, 77, 85, 86].map(code => [code, ['눈', 'weather']]),
  ...[80, 81, 82].map(code => [code, ['소나기', 'rain']]),
  ...[95, 96, 99].map(code => [code, ['뇌우', 'rain']]),
]);

export async function fetchJSON(url, signal) {
  const response = await fetch(url, { signal, credentials: 'omit' });
  if (!response.ok) throw new Error('HTTP ' + response.status);
  return response.json();
}

export function forecast(city, signal) {
  const url = new URL('https://api.open-meteo.com/v1/forecast');
  url.search = new URLSearchParams({
    latitude: city.latitude, longitude: city.longitude, timezone: 'auto', forecast_days: 3,
    current: 'temperature_2m,apparent_temperature,relative_humidity_2m,wind_speed_10m,weather_code',
    hourly: 'temperature_2m,precipitation_probability',
    daily: 'temperature_2m_max,temperature_2m_min,weather_code,precipitation_probability_max',
  });
  return fetchJSON(url, signal);
}

export function searchCity(name, signal) {
  const url = new URL('https://geocoding-api.open-meteo.com/v1/search');
  url.search = new URLSearchParams({ name, count: 5, language: 'ko', format: 'json' });
  return fetchJSON(url, signal);
}

export function timedRequest() {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 10000);
  return { controller, signal: controller.signal, done: () => clearTimeout(timer) };
}
