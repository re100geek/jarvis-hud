import { conditions } from './weather-data.js';

const rainCodes = new Set([51, 53, 55, 56, 57, 61, 63, 65, 66, 67, 80, 81, 82, 95, 96, 99]);
const snowCodes = new Set([71, 73, 75, 77, 85, 86]);

function temperatureAdvice(value) {
  if (!Number.isFinite(value)) return null;
  if (value <= 0) return ['layer', '패딩·목도리'];
  if (value <= 7) return ['layer', '두꺼운 겉옷'];
  if (value <= 12) return ['layer', '얇은 겉옷'];
  if (value <= 19) return ['layer', '긴팔 한 장'];
  if (value <= 24) return ['layer', '얇은 긴팔이면 충분'];
  if (value <= 28) return ['sun', '반팔이 편함'];
  return ['sun', '가벼운 옷 · 물 챙기기'];
}

// One line, two facts: whether to carry an umbrella and what to wear.
export function adviceFor(data) {
  const current = data?.current;
  const daily = data?.daily;
  if (!current || !daily?.time?.length) return null;
  const chance = daily.precipitation_probability_max?.[0];
  const code = daily.weather_code?.[0] ?? current.weather_code;
  const [label] = conditions.get(code) ?? [];
  const parts = [];
  let tone = 'normal';
  let icon = 'sun';
  if (snowCodes.has(code)) {
    parts.push('눈 가능 · 미끄럼 주의');
    tone = 'alert';
    icon = 'weather';
  } else if (rainCodes.has(code) || (Number.isFinite(chance) && chance >= 60)) {
    parts.push('우산 필수' + (Number.isFinite(chance) ? ' · 강수 ' + Math.round(chance) + '%' : ''));
    tone = 'alert';
    icon = 'umbrella';
  } else if ((Number.isFinite(chance) && chance >= 30) || label === '흐림') {
    parts.push(Number.isFinite(chance) && chance >= 30 ? '접이식 우산 · 강수 ' + Math.round(chance) + '%' : '하늘 흐림 · 우산 확인');
    icon = 'umbrella';
  }
  const feeling = Number.isFinite(current.apparent_temperature)
    ? current.apparent_temperature
    : (Number.isFinite(daily.temperature_2m_max?.[0]) && Number.isFinite(daily.temperature_2m_min?.[0])
      ? (daily.temperature_2m_max[0] + daily.temperature_2m_min[0]) / 2 : undefined);
  const outfit = temperatureAdvice(feeling);
  if (outfit) {
    parts.push(outfit[1]);
    if (!rainCodes.has(code) && !snowCodes.has(code)) icon = outfit[0];
  }
  if (Number.isFinite(current.wind_speed_10m) && current.wind_speed_10m >= 35) parts.push('바람 강함');
  if (!parts.length) return null;
  return { icon, tone, text: parts.join(' · ') };
}
