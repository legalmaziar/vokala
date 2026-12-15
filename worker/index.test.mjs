import assert from 'node:assert/strict';
import test from 'node:test';
import worker from './index.mjs';

const origin = 'https://legalmaziar.github.io';
const envWithAI = {
  ALLOWED_ORIGINS: origin,
  MODEL: '@cf/test/model',
  AI: { run: async () => ({ response: 'پاسخ آزمایشی' }) }
};

function request(path, { method = 'GET', body, originHeader = origin, headers = {} } = {}) {
  const requestHeaders = new Headers(headers);
  if (originHeader) requestHeaders.set('Origin', originHeader);
  if (body !== undefined) requestHeaders.set('Content-Type', 'application/json');
  return new Request(`https://worker.example${path}`, {
    method,
    headers: requestHeaders,
    body: body === undefined ? undefined : JSON.stringify(body)
  });
}

test('health endpoint reports configured model and allows the site origin', async () => {
  const response = await worker.fetch(request('/api/health'), envWithAI);
  assert.equal(response.status, 200);
  assert.equal(response.headers.get('Access-Control-Allow-Origin'), origin);
  assert.deepEqual(await response.json(), {
    ok: true,
    aiAvailable: true,
    model: '@cf/test/model'
  });
});

test('search passes the query to Workers AI and returns an explicit disclaimer', async () => {
  let receivedModel;
  let receivedQuery;
  const env = {
    ...envWithAI,
    AI: {
      run: async (model, options) => {
        receivedModel = model;
        receivedQuery = options.messages[1].content;
        return { response: 'پاسخ آزمایشی' };
      }
    }
  };
  const response = await worker.fetch(request('/api/search', {
    method: 'POST',
    body: { query: 'قانون مدنی' }
  }), env);
  const result = await response.json();

  assert.equal(response.status, 200);
  assert.equal(receivedModel, '@cf/test/model');
  assert.equal(receivedQuery, 'قانون مدنی');
  assert.equal(result.answer, 'پاسخ آزمایشی');
  assert.deepEqual(result.sources, []);
  assert.match(result.disclaimer, /بدون بررسی منبع حقوقی زنده/);
});

test('search rejects an empty query before calling Workers AI', async () => {
  let called = false;
  const env = {
    ...envWithAI,
    AI: { run: async () => { called = true; return { response: 'unexpected' }; } }
  };
  const response = await worker.fetch(request('/api/search', {
    method: 'POST',
    body: { query: '   ' }
  }), env);

  assert.equal(response.status, 400);
  assert.equal(called, false);
});

test('search rejects oversized queries before calling Workers AI', async () => {
  let called = false;
  const env = {
    ...envWithAI,
    AI: { run: async () => { called = true; return { response: 'unexpected' }; } }
  };
  const response = await worker.fetch(request('/api/search', {
    method: 'POST',
    body: { query: 'x'.repeat(2001) }
  }), env);

  assert.equal(response.status, 413);
  assert.equal(called, false);
});

test('search rejects origins outside the configured allowlist', async () => {
  const response = await worker.fetch(request('/api/search', {
    method: 'POST',
    body: { query: 'hello' },
    originHeader: 'https://attacker.example'
  }), envWithAI);

  assert.equal(response.status, 403);
  assert.equal(response.headers.get('Access-Control-Allow-Origin'), null);
});
