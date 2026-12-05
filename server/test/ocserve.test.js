/* Режим C: настоящий клиент OpenCode (opencode serve) как бэкенд провайдера.
   Фальшивый serve отдаёт: /api/info, /api/session (создание), /api/session/{id}/prompt, /api/event (SSE с текстом). */
import { test, after, before } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import * as S from '../lib/ocserve.js';

let srv, url;
const got = [];
before(async () => {
  srv = http.createServer(async (q, s) => {
    let b = ''; for await (const c of q) b += c;
    const p = new URL(q.url, 'http://x').pathname, j = b ? JSON.parse(b) : {};
    if (q.headers.authorization !== 'Basic ' + Buffer.from('opencode:pw').toString('base64')) return (s.writeHead(401), s.end('{}'));
    got.push({ p, j, h: q.headers });
    if (p === '/api/info') { s.writeHead(200, { 'content-type': 'application/json' }); return s.end(JSON.stringify({ version: '2.4.5' })); }
    if (p === '/api/model') { s.writeHead(200, { 'content-type': 'application/json' }); return s.end(JSON.stringify({ data: [
      { id: 'deepseek-v4.1-flash-free', modelID: 'deepseek-v4.1-flash-free', providerID: 'opencode', variants: [{ id: 'low' }, { id: 'high' }, { id: 'max' }] },
      { id: 'big-pickle', modelID: 'big-pickle', providerID: 'opencode', variants: [] }] })); }
    if (p === '/api/session' && q.method === 'POST') {
      if (!j.location?.directory) { s.writeHead(400, { 'content-type': 'application/json' }); return s.end(JSON.stringify({ message: 'Location not found: ' })); }
      s.writeHead(200, { 'content-type': 'application/json' }); return s.end(JSON.stringify({ data: { id: 'ses_test123' } }));
    }
    if (p === '/api/event') {
      s.writeHead(200, { 'content-type': 'text/event-stream' });
      const ev = o => s.write('data: ' + JSON.stringify(o) + '\n\n');
      ev({ type: 'server.connected', data: { stream: 'x' } });
      setTimeout(() => { ev({ type: 'session.text.delta', data: { sessionID: 'ses_test123', delta: 'при' } });
        ev({ type: 'session.text.delta', data: { sessionID: 'ses_other', delta: 'ЧУЖОЕ' } });
        ev({ type: 'session.text.delta', data: { sessionID: 'ses_test123', delta: 'вет' } });
        ev({ type: 'session.usage.updated', data: { sessionID: 'ses_test123', cost: 0, tokens: { input: 10, output: 5 } } });
        ev({ type: 'session.execution.succeeded', data: { sessionID: 'ses_test123' } }); s.end(); }, 30);
      return;
    }
    if (p.endsWith('/prompt') && q.method === 'POST') { s.writeHead(200, { 'content-type': 'application/json' }); return s.end(JSON.stringify({ data: { id: 'msg_1' } })); }
    s.writeHead(404); s.end('{}');
  });
  await new Promise(ok => srv.listen(0, '127.0.0.1', ok));
  url = 'http://127.0.0.1:' + srv.address().port;
});
after(() => srv?.close());

test('serve-бэкенд: модель задаётся при создании сессии, стрим собирается по своей сессии', async () => {
  process.env.PERSONALCOMPUTER_OC_SERVE = url;
  const had = process.env.PERSONALCOMPUTER_OC_SERVE_PASSWORD;
  process.env.PERSONALCOMPUTER_OC_SERVE_PASSWORD = had || 'pw';
  try {
    assert.equal(S.isServe(), true);
    assert.equal(await S.alive(), true);
    const chunks = [];
    const r = await S.run({ model: 'big-pickle', text: 'три цвета', dir: '/tmp', onText: d => chunks.push(d) });
    assert.equal(r.text, 'привет', 'чужие сессии в поток не попали');
    assert.deepEqual(chunks, ['при', 'вет'], 'текст приходил кусками');
    const p = got.find(x => x.p === '/api/session/ses_test123/prompt');
    assert.equal(p.j.model, undefined, 'в prompt модели нет: serve её там молча отбрасывает');
    assert.equal(p.j.text, 'три цвета');
    assert.deepEqual(got.find(x => x.p === '/api/session').j.model, { id: 'big-pickle', providerID: 'opencode' }, 'модель — в сессии, с провайдером');
    assert.ok(got.find(x => x.p === '/api/session').j.location.directory, 'рабочая папка передаётся');
  } finally { process.env.PERSONALCOMPUTER_OC_SERVE_PASSWORD = had || ''; }
});

test('serve-бэкенд: без размышления — самый лёгкий уровень модели, с ним — ближайший к выбранному', async () => {
  const had = process.env.PERSONALCOMPUTER_OC_SERVE_PASSWORD;
  process.env.PERSONALCOMPUTER_OC_SERVE = url; process.env.PERSONALCOMPUTER_OC_SERVE_PASSWORD = had || 'pw';
  try {
    got.length = 0;
    await S.run({ model: 'opencode/deepseek-v4.1-flash-free', text: 'x', dir: '/tmp', think: false });
    assert.deepEqual(got.find(x => x.p === '/api/session').j.model, { id: 'deepseek-v4.1-flash-free', providerID: 'opencode', variant: 'low' });
    got.length = 0;
    await S.run({ model: 'deepseek-v4.1-flash-free', text: 'x', dir: '/tmp', think: true, effort: 'xhigh' });
    assert.equal(got.find(x => x.p === '/api/session').j.model.variant, 'max', 'xhigh нет — ближайший сверху');
  } finally { process.env.PERSONALCOMPUTER_OC_SERVE_PASSWORD = had || ''; }
  assert.equal(S.pickVariant([], false, ''), '');
  assert.equal(S.pickVariant(['none', 'high'], false, ''), 'none');
  assert.equal(S.pickVariant(['max'], false, ''), '', 'единственный уровень max не понизить — не шлём');
  assert.deepEqual(S.modelRef('go/glm-5.3'), { id: 'glm-5.3', providerID: 'opencode-go' });
});

test('serve-бэкенд: без пароля режим выключен — провайдер идёт обычным путём', () => {
  const had = process.env.PERSONALCOMPUTER_OC_SERVE_PASSWORD;
  delete process.env.PERSONALCOMPUTER_OC_SERVE_PASSWORD;
  try { assert.equal(S.isServe(), false); }
  finally { if (had !== undefined) process.env.PERSONALCOMPUTER_OC_SERVE_PASSWORD = had; }
});
