const DEFAULT_MODEL = '@cf/meta/llama-3.1-8b-instruct';
const MAX_QUERY_LENGTH = 2000;
const DISCLAIMER = 'این پاسخ را مدل هوش مصنوعی و بدون بررسی منبع حقوقی زنده تولید کرده است؛ صحت قوانین و انطباق با پرونده را با منبع رسمی بررسی کنید.';

function allowedOrigin(request, env) {
  const origin = request.headers.get('Origin');
  if (!origin) return '';
  const allowed = String(env.ALLOWED_ORIGINS || 'https://legalmaziar.github.io')
    .split(',')
    .map(value => value.trim())
    .filter(Boolean);
  return allowed.includes(origin) ? origin : null;
}

function jsonResponse(request, env, body, status = 200) {
  const origin = allowedOrigin(request, env);
  const headers = new Headers({
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'Vary': 'Origin'
  });
  if (origin) {
    headers.set('Access-Control-Allow-Origin', origin);
    headers.set('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
    headers.set('Access-Control-Allow-Headers', 'Content-Type');
  }
  return new Response(JSON.stringify(body), { status, headers });
}

export default {
  async fetch(request, env) {
    const origin = allowedOrigin(request, env);
    if (origin === null) {
      return jsonResponse(request, env, { error: 'Origin not allowed.' }, 403);
    }

    if (request.method === 'OPTIONS') {
      return new Response(null, {
        status: 204,
        headers: {
          ...(origin ? { 'Access-Control-Allow-Origin': origin } : {}),
          'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
          'Access-Control-Allow-Headers': 'Content-Type',
          'Access-Control-Max-Age': '86400',
          'Vary': 'Origin'
        }
      });
    }

    const url = new URL(request.url);
    if (url.pathname === '/api/health' && request.method === 'GET') {
      return jsonResponse(request, env, {
        ok: true,
        aiAvailable: Boolean(env.AI),
        model: env.MODEL || DEFAULT_MODEL
      });
    }

    if (url.pathname !== '/api/search') {
      return jsonResponse(request, env, { error: 'Not found.' }, 404);
    }
    if (request.method !== 'POST') {
      return jsonResponse(request, env, { error: 'Method not allowed.' }, 405);
    }
    const contentType = request.headers.get('Content-Type')?.split(';', 1)[0].trim().toLowerCase();
    if (contentType !== 'application/json') {
      return jsonResponse(request, env, { error: 'Content-Type must be application/json.' }, 415);
    }
    const contentLength = Number(request.headers.get('Content-Length') || 0);
    if (contentLength > 12000) {
      return jsonResponse(request, env, { error: 'Request body is too large.' }, 413);
    }
    if (!env.AI || typeof env.AI.run !== 'function') {
      return jsonResponse(request, env, { error: 'Workers AI binding is not configured.' }, 503);
    }

    let payload;
    try {
      payload = await request.json();
    } catch {
      return jsonResponse(request, env, { error: 'Request body must be valid JSON.' }, 400);
    }

    const query = typeof payload?.query === 'string' ? payload.query.trim() : '';
    if (!query) {
      return jsonResponse(request, env, { error: 'A non-empty query is required.' }, 400);
    }
    if (query.length > MAX_QUERY_LENGTH) {
      return jsonResponse(request, env, { error: `Query must be at most ${MAX_QUERY_LENGTH} characters.` }, 413);
    }

    try {
      const result = await env.AI.run(env.MODEL || DEFAULT_MODEL, {
        messages: [
          {
            role: 'system',
            content: 'به فارسی پاسخ بده. تو فقط یک مدل زبانی بدون دسترسی زنده به اینترنت یا پایگاه قوانین هستی. متن قوانین، شماره مواد، آرا، تاریخ‌ها یا استنادهایی را که از پرسش کاربر به‌طور قطعی نمی‌دانی نساز؛ اگر منبع یا جزئیات کافی نداری، صریح بگو. پاسخ را اطلاعات عمومی بدان، نه مشاوره حقوقی قطعی. اطلاعات محرمانه یا شناسه‌های شخصی را درخواست نکن.'
          },
          { role: 'user', content: query }
        ],
        max_tokens: 1200,
        temperature: 0.2
      });
      const answer = typeof result === 'string' ? result : result?.response;
      if (typeof answer !== 'string' || !answer.trim()) {
        console.error('Workers AI returned an empty or unsupported response.');
        return jsonResponse(request, env, { error: 'The AI service returned no answer.' }, 502);
      }
      return jsonResponse(request, env, {
        answer: answer.trim(),
        model: env.MODEL || DEFAULT_MODEL,
        disclaimer: DISCLAIMER,
        sources: []
      });
    } catch (error) {
      console.error('Workers AI request failed:', error);
      return jsonResponse(request, env, { error: 'The AI service is temporarily unavailable.' }, 502);
    }
  }
};
