/* Провайдер «DeepSeek API» (api.deepseek.com): фальшивый официальный API — /models по ключу, /user/balance,
   /chat/completions с размышлениями в потоке. Как настоящий DeepSeek, он отвечает 400, если в запросе с инструментами
   и размышлением у ответа модели нет reasoning_content */
import { test, after, before } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { startPersonalComputer, registered } from './helpers.js';
import * as DSA from '../lib/dsapi.js';

const KEY = 'sk-' + 'a1b2c3d4'.repeat(4), POOR = 'sk-' + 'f'.repeat(32);
const MODELS = [
  { id: 'deepseek-flash', object: 'model', owned_by: 'deepseek', name: 'DeepSeek-V4.1-Flash', context_window: 1048576, max_output_tokens: 393216, input_modalities: ['text', 'image'], output_modalities: ['text'], effort: { supported_levels: ['low', 'high', 'max'], default_level: 'high' } },
  { id: 'deepseek-v4-pro', object: 'model', owned_by: 'deepseek', name: 'DeepSeek-V4-Pro', context_window: 1048576, max_output_tokens: 393216, input_modalities: ['text'], output_modalities: ['text'], effort: { supported_levels: ['low', 'high', 'max'], default_level: 'high' } },
];
let m, srv, base;
const calls = [], titles = [];
let script = [];

before(async () => {
  srv = http.createServer(async (q, s) => {
    let b = ''; for await (const c of q) b += c;
    const json = (st, j) => { s.writeHead(st, { 'content-type': 'application/json' }); s.end(JSON.stringify(j)); };
    const auth = q.headers.authorization;
    if (auth !== 'Bearer ' + KEY && auth !== 'Bearer ' + POOR) return json(401, { error: { message: 'Authentication Fails, Your api key: ****abcd is invalid', type: 'authentication_error', code: 'invalid_request_error' } });
    if (q.url === '/models') return json(200, { object: 'list', data: MODELS });
    if (q.url === '/user/balance') return json(200, auth === 'Bearer ' + POOR
      ? { is_available: false, balance_infos: [{ currency: 'USD', total_balance: '0.00', granted_balance: '0.00', topped_up_balance: '0.00' }] }
      : { is_available: true, balance_infos: [{ currency: 'USD', total_balance: '12.50', granted_balance: '2.50', topped_up_balance: '10.00' }] });
    if (q.url !== '/chat/completions') return json(404, { error: { message: 'Not Found' } });
    const body = JSON.parse(b || '{}');
    if (auth === 'Bearer ' + POOR) return json(402, { error: { message: 'Insufficient Balance', type: 'unknown_error' } });
    if (body.stream === false) { titles.push(body); return json(200, { choices: [{ message: { role: 'assistant', content: 'Проверка сервера' }, finish_reason: 'stop' }] }); }
    calls.push(body);
    /* как настоящий DeepSeek: с инструментами и размышлением — reasoning_content у каждого ответа модели обязателен */
    if (body.tools && body.thinking?.type !== 'disabled' && body.messages.some(x => x.role === 'assistant' && typeof x.reasoning_content !== 'string'))
      return json(400, { error: { message: 'The reasoning_content in the thinking mode must be passed back to the API.', type: 'invalid_request_error' } });
    const step = script.shift() || { text: 'конец' };
    if (step.err) return json(step.err, { error: { message: step.msg || 'x' } });
    s.writeHead(200, { 'content-type': 'text/event-stream' });
    s.write(': keep-alive\n\n');
    const ev = (d, fin, usage) => s.write('data: ' + JSON.stringify({ object: 'chat.completion.chunk', choices: [{ index: 0, delta: d, finish_reason: fin || null }], ...(usage ? { usage } : { usage: null }) }) + '\n\n');
    if (body.thinking?.type !== 'disabled') for (const w of (step.think || '').match(/.{1,6}/gs) || []) ev({ reasoning_content: w });
    for (const w of (step.text || '').match(/.{1,6}/gs) || []) ev({ content: w });
    (step.tools || []).forEach((t, i) => ev({ tool_calls: [{ index: i, id: 'call_' + i, type: 'function', function: { name: t.name, arguments: JSON.stringify(t.args) } }] }));
    /* usage — в последнем куске вместе с finish_reason, отдельного куска нет */
    ev({}, step.finish || (step.tools ? 'tool_calls' : 'stop'), { prompt_tokens: 1000, completion_tokens: 50, prompt_cache_hit_tokens: 800, prompt_cache_miss_tokens: 200, completion_tokens_details: { reasoning_tokens: 30 } });
    s.end('data: [DONE]\n\n');
  });
  await new Promise(ok => srv.listen(0, '127.0.0.1', ok));
  base = 'http://127.0.0.1:' + srv.address().port;
  m = await startPersonalComputer({ PERSONALCOMPUTER_DSAPI_URL: base });
});
after(async () => { await m?.stop(); srv?.close(); });

const logOf = evs => evs.flatMap(e => e.ev === 'log' ? [e.d] : e.ev === 'snap' ? e.d.log : []);
const said = (evs, t) => logOf(evs).some(e => e.kind === 'assistant' && e.text === t);

test('ключ вставляют как попало — храним только sk-…; адрес, уровни, потолок ответа, час пик', () => {
  assert.equal(DSA.parseKey('Bearer ' + KEY), KEY);
  assert.equal(DSA.parseKey('export DEEPSEEK_API_KEY="' + KEY + '"'), KEY);
  assert.equal(DSA.parseKey('# .env\nFOO=1\nDEEPSEEK_API_KEY=' + KEY + '\n'), KEY);
  assert.ok(DSA.isDsApi('https://api.deepseek.com') && DSA.isDsApi('https://api.deepseek.com/v1/') && !DSA.isDsApi('https://chat.deepseek.com') && !DSA.isDsApi('https://api.openai.com/v1'));
  const info = { efforts: ['low', 'high', 'max'] };
  assert.equal(DSA.effortFor(false, 'max', info), 'none');
  assert.equal(DSA.effortFor(true, '', info), '');
  assert.equal(DSA.effortFor(true, 'medium', info), 'high');
  assert.equal(DSA.effortFor(true, 'xhigh', info), 'max');
  let x = DSA.extra({ model: 'deepseek-flash', think: true, effort: 'max', user: 'pc-abc' });
  assert.deepEqual(x.thinking, { type: 'enabled' });
  assert.equal(x.reasoning_effort, 'max');
  assert.equal(x.max_tokens, 131072);
  assert.equal(x.user_id, 'pc-abc');
  x = DSA.extra({ model: 'deepseek-flash', think: false, stream: false });
  assert.deepEqual(x.thinking, { type: 'disabled' });
  assert.equal(x.reasoning_effort, undefined);
  assert.equal(x.stream_options, undefined);
  assert.equal(x.max_tokens, 32768);
  /* пик — пн–пт 01–04 и 06–10 UTC */
  assert.equal(DSA.peakNow(new Date('2026-12-02T07:30:00Z')), true);
  assert.equal(DSA.peakNow(new Date('2026-12-02T05:00:00Z')), false);
  assert.equal(DSA.peakNow(new Date('2026-12-05T07:30:00Z')), false);
  assert.equal(DSA.priceNow(DSA.modelInfo('deepseek-flash'), new Date('2026-12-02T07:30:00Z')).out, 1.2);
  assert.match(DSA.human(402, { error: { message: 'Insufficient Balance' } }), /кончились деньги/);
  assert.equal(DSA.filePart({ type: 'file', file: { filename: 'a.pdf', file_data: 'data:application/pdf;base64,AA' } }).file_data, 'data:application/pdf;base64,AA');
});

test('настройки: без ключа — известные модели; чужой ключ — понятная ошибка; свой — модели, умения и баланс', async () => {
  const c = await registered(m, 'da1');
  let r = await c.json('/api/models', { base });
  assert.equal(r.status, 200);
  assert.equal(r.j.needKey, true);
  assert.ok(r.j.models.includes('deepseek-flash'));
  r = await c.json('/api/models', { base, key: 'sk-' + '0'.repeat(32) });
  assert.equal(r.status, 401);
  assert.match(r.j.error, /Ключ DeepSeek API не подошёл/);
  r = await c.json('/api/models', { base, key: 'DEEPSEEK_API_KEY=' + KEY });
  assert.equal(r.status, 200, JSON.stringify(r.j));
  assert.deepEqual(r.j.models, ['deepseek-flash', 'deepseek-v4-pro']);
  assert.equal(r.j.def, 'deepseek-flash');
  const pro = r.j.info.find(x => x.id === 'deepseek-v4-pro'), flash = r.j.info.find(x => x.id === 'deepseek-flash');
  assert.equal(pro.img, false); assert.equal(flash.img, true);
  assert.equal(flash.ctx, 1048576); assert.deepEqual(flash.efforts, ['low', 'high', 'max']);
  assert.ok(flash.price.out > 0);
  assert.equal(r.j.balance.list[0].total, 12.5);
  assert.equal(r.j.balance.list[0].granted, 2.5);
  /* ключ сохраняется без «Bearer», уровень размышления DeepSeek принимается */
  r = await c.json('/api/settings', { base, key: 'Bearer ' + KEY, model: 'deepseek-flash', think: true, effort: 'max' }, 'PUT');
  assert.equal(r.status, 200);
  r = await c.json('/api/models', { base });
  assert.equal(r.status, 200);
  assert.equal(r.j.balance.ok, true);
});

test('чат: размышление и уровень в запросе, размышления — обратно модели после инструмента, название — без размышлений', async () => {
  const c = await registered(m, 'da2');
  assert.equal((await c.json('/api/settings', { base, key: KEY, model: 'deepseek-flash', think: true, effort: 'max' }, 'PUT')).status, 200);
  calls.length = 0; titles.length = 0;
  script = [{ think: 'Сначала гляну сервер.', tools: [{ name: 'run_command', args: { action: 'Смотрю', command: 'echo привет' } }] }, { think: 'Вижу вывод.', text: 'Готово ^_^' }];
  let done = c.events(evs => said(evs, 'Готово ^_^'), 30000);
  assert.equal((await c.json('/api/chat', { text: 'проверь сервер' })).status, 200);
  await done;
  const b0 = calls[0];
  assert.deepEqual(b0.thinking, { type: 'enabled' });
  assert.equal(b0.reasoning_effort, 'max');
  assert.equal(b0.max_tokens, 131072);
  assert.deepEqual(b0.stream_options, { include_usage: true });
  assert.match(b0.user_id, /^pc-[0-9a-f]{24}$/);
  const a = calls[1].messages.find(x => x.role === 'assistant' && x.tool_calls);
  assert.equal(a.reasoning_content, 'Сначала гляну сервер.');
  /* второе сообщение: в истории — ответы прошлого хода со своими размышлениями */
  script = [{ think: 'Отвечаю.', text: 'Ещё раз готово' }];
  done = c.events(evs => said(evs, 'Ещё раз готово'), 30000);
  await c.json('/api/chat', { text: 'и ещё' });
  await done;
  const as = calls[2].messages.filter(x => x.role === 'assistant');
  assert.deepEqual(as.map(x => x.reasoning_content), ['Сначала гляну сервер.', 'Вижу вывод.']);
  /* окно размышлений по шагам */
  const th = (await c.json('/api/chat/thoughts', undefined, 'GET')).j.list;
  assert.equal(th[0].text, 'Сначала гляну сервер.');
  /* название чата — без размышлений */
  for (let i = 0; i < 50 && !titles.length; i++) await new Promise(r => setTimeout(r, 100));
  assert.ok(titles.length, 'был запрос названия');
  assert.deepEqual(titles[0].thinking, { type: 'disabled' });
  /* сколько входа из кэша — DeepSeek сообщает prompt_cache_hit_tokens */
  const snap = (await c.events(e => e.some(x => x.ev === 'snap'))).find(e => e.ev === 'snap').d;
  assert.deepEqual(snap.cache, { in: 1000, hit: 800 });
});

test('размышление выключено — thinking disabled, reasoning_content не шлём; история от другого провайдера не мешает', async () => {
  const c = await registered(m, 'da3');
  await c.json('/api/settings', { base, key: KEY, model: 'deepseek-flash', think: false }, 'PUT');
  calls.length = 0;
  script = [{ tools: [{ name: 'run_command', args: { action: 'Смотрю', command: 'true' } }] }, { text: 'Ок' }];
  let done = c.events(evs => said(evs, 'Ок'), 30000);
  await c.json('/api/chat', { text: 'сделай' });
  await done;
  assert.deepEqual(calls[0].thinking, { type: 'disabled' });
  assert.equal(calls[0].reasoning_effort, undefined);
  assert.ok(!calls[1].messages.some(x => 'reasoning_content' in x));
  /* включили размышление: прошлые ответы без мыслей уходят с пустыми — DeepSeek принимает историю */
  await c.json('/api/settings', { think: true }, 'PUT');
  script = [{ think: 'хм', text: 'Теперь думаю' }];
  done = c.events(evs => said(evs, 'Теперь думаю'), 30000);
  await c.json('/api/chat', { text: 'а теперь' });
  await done;
  assert.ok(calls[2].messages.filter(x => x.role === 'assistant').every(x => x.reasoning_content === ''));
});

test('нет денег — понятная ошибка; DeepSeek перегружен посреди ответа — повтор сам', async () => {
  const c = await registered(m, 'da4');
  await c.json('/api/settings', { base, key: POOR, model: 'deepseek-flash', think: true }, 'PUT');
  let done = c.events(evs => logOf(evs).some(e => e.kind === 'error'), 30000);
  await c.json('/api/chat', { text: 'вопрос' });
  const e = logOf(await done).find(x => x.kind === 'error');
  assert.match(e.text, /На счёте DeepSeek кончились деньги/);

  const c2 = await registered(m, 'da5');
  await c2.json('/api/settings', { base, key: KEY, model: 'deepseek-flash', think: true }, 'PUT');
  calls.length = 0;
  script = [{ think: 'начинаю', finish: 'insufficient_system_resource' }, { text: 'Получилось' }];
  done = c2.events(evs => said(evs, 'Получилось'), 30000);
  await c2.json('/api/chat', { text: 'вопрос' });
  const evs = await done;
  assert.equal(calls.length, 2);
  assert.ok(logOf(evs).some(x => x.kind === 'note' && /не хватило мощностей/.test(x.text)));
});

test('API /v1: deepseek-chat → DeepSeek API (deepseek-flash без размышлений), список моделей', async () => {
  const c = await registered(m, 'da6');
  await c.json('/api/settings', { base, key: KEY, model: 'deepseek-flash', think: true }, 'PUT');
  const key = (await c.json('/api/keys', { name: 'проект' })).j.key;
  const v1 = (p, body) => fetch(m.base + '/v1' + p, { method: body ? 'POST' : 'GET', headers: { authorization: 'Bearer ' + key, 'content-type': 'application/json' }, body: body && JSON.stringify(body) });
  const L = await (await v1('/models')).json();
  assert.ok(L.data.some(x => x.id === 'deepseek-api/deepseek-flash'), JSON.stringify(L.data.map(x => x.id)));
  assert.ok(L.data.some(x => x.id === 'deepseek-api/deepseek-reasoner'));
  calls.length = 0; titles.length = 0;
  let r = await v1('/chat/completions', { model: 'deepseek-chat', stream: false, messages: [{ role: 'user', content: 'Привет' }] });
  assert.equal(r.status, 200);
  assert.equal(titles.at(-1).model, 'deepseek-flash');
  assert.deepEqual(titles.at(-1).thinking, { type: 'disabled' });
  r = await v1('/chat/completions', { model: 'deepseek-api/deepseek-reasoner', stream: true, messages: [{ role: 'user', content: 'Подумай' }] });
  assert.equal(r.status, 200);
  await r.text();
  assert.equal(calls.at(-1).model, 'deepseek-flash');
  assert.deepEqual(calls.at(-1).thinking, { type: 'enabled' });
  assert.deepEqual(calls.at(-1).stream_options, { include_usage: true });
});
