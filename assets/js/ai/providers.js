export const providers = Object.freeze({
  openrouter: { name: 'OpenRouter / OmniRoute', baseUrl: 'https://openrouter.ai/api/v1', model: 'openrouter/auto', custom: true },
  openai: { name: 'OpenAI', baseUrl: 'https://api.openai.com/v1', model: 'gpt-4o-mini' },
  gemini: { name: 'Google Gemini', baseUrl: 'https://generativelanguage.googleapis.com/v1beta', model: 'gemini-2.0-flash' },
});

export function providerDetails(id) {
  return Object.hasOwn(providers, id) ? providers[id] : undefined;
}

function cleanEndpoint(raw) {
  if (!raw || raw.length > 2048) return null;
  try {
    const url = new URL(raw);
    const loopback = ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname);
    if ((url.protocol !== 'https:' && !(url.protocol === 'http:' && loopback)) ||
        url.username || url.password || url.search || url.hash) return null;
    return url.origin + url.pathname.replace(/\/+$/, '');
  } catch {
    return null;
  }
}

export function parseProvider(input) {
  const id = String(input.provider ?? '').toLowerCase();
  const provider = providerDetails(id);
  if (!provider) return { issues: ['프로바이더'], config: null };
  const issues = [];
  const key = String(input.key ?? '').trim();
  if (!key || key.length > 1024 || /[^!-~]/.test(key) || key === 'YOUR_API_KEY') issues.push('API 키');
  const model = String(input.model ?? '').trim() || provider.model;
  const validModel = provider.custom ? /^[\w./:@+-]{1,120}$/.test(model) : /^[\w.-]{1,120}$/.test(model);
  if (!validModel) issues.push('모델');
  const baseInput = String(input.baseUrl ?? '').trim() || provider.baseUrl;
  const endpoint = cleanEndpoint(baseInput);
  const validEndpoint = endpoint && (provider.custom || endpoint === provider.baseUrl);
  if (!validEndpoint) issues.push('Base URL');
  const config = issues.includes('API 키') || (provider.custom && !validEndpoint) ? null : {
    provider: id, key, model: validModel ? model : provider.model,
    baseUrl: validEndpoint ? endpoint : provider.baseUrl,
  };
  return { issues, config };
}

const httpMessages = {
  400: '요청 형식과 모델 이름을 확인하세요.',
  401: 'API 키를 확인하세요.',
  403: '키의 모델 사용 권한을 확인하세요.',
  404: 'Base URL과 모델 이름을 확인하세요.',
  429: '요청 한도 또는 사용량을 확인하세요.',
};

export async function askProvider(config, prompt, { test = false, signal } = {}) {
  const { config: safe, issues } = parseProvider(config);
  if (!safe || issues.length) throw new Error('API 연결 설정을 확인하세요.');
  const { provider, key, model, baseUrl } = safe;
  const gemini = provider === 'gemini';
  const endpoint = baseUrl + (gemini ? '/models/' + encodeURIComponent(model) + ':generateContent' : '/chat/completions');
  const headers = { 'Content-Type': 'application/json' };
  if (gemini) headers['x-goog-api-key'] = key;
  else headers.Authorization = ['Bearer', key].join(' ');
  const body = gemini ? {
    contents: [{ parts: [{ text: prompt }] }],
    ...(test ? { generationConfig: { maxOutputTokens: 16 } } : {}),
  } : {
    model, messages: [{ role: 'user', content: prompt }],
    ...(test ? { [provider === 'openai' ? 'max_completion_tokens' : 'max_tokens']: 16 } : {}),
  };
  let response;
  try {
    response = await fetch(endpoint, {
      method: 'POST', credentials: 'omit', cache: 'no-store', redirect: 'error',
      referrerPolicy: 'no-referrer', headers, body: JSON.stringify(body), signal,
    });
  } catch (error) {
    if (error.name === 'AbortError') throw new Error('요청이 취소되었거나 응답 시간이 초과되었습니다.');
    throw new Error('연결 실패 · 네트워크, CORS 허용 설정 또는 리디렉션을 확인하세요.');
  }
  if (!response.ok) throw new Error('HTTP ' + response.status + ' · ' +
    (httpMessages[response.status] ?? '프로바이더에서 요청을 처리하지 못했습니다.'));
  if (test) return { status: response.status };
  const data = await response.json().catch(() => null);
  const text = gemini
    ? data?.candidates?.[0]?.content?.parts?.filter(part => !part.thought).map(part => part.text ?? '').join('')
    : data?.choices?.[0]?.message?.content;
  if (typeof text !== 'string' || !text.trim()) throw new Error('HTTP ' + response.status + ' · 텍스트 응답이 없습니다.');
  return { status: response.status, text: text.split(key).join('[키 숨김]') };
}
