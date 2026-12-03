/* Провайдер «NVIDIA Build» (integrate.api.nvidia.com): фальшивый NVIDIA — открытый /models с умениями у части моделей,
   /chat/completions с размышлениями в потоке, очередь NVCF (202 + NVCF-REQID → /status/{id}), строгая схема
   (лишнее поле — 422), лимит запросов (429). Как настоящий: без ключа — 401 текстом, чужой ключ — 403 problem+json,
   и ключ проверяется раньше тела запроса */
import { test, after, before } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { startPersonalComputer, registered } from './helpers.js';
import * as NV from '../lib/nvidia.js';

const KEY = 'nvapi-' + 'Ab3_dE5-'.repeat(6);
const SUPER = 'nvidia/nemotron-3.5-super-vl-120b-a12b', KIMI = 'moonshotai/kimi-k3.1-pro', STRICT = 'nvidia/nemotron-3.5-lightning-30b-a3b';
const MODELS = [
  { id: SUPER, object: 'model', owned_by: 'nvidia' },
  { id: KIMI, object: 'model', owned_by: 'moonshotai', context_window: 1048576, model_type: 'vlm', supports_structured_output: true, supports_thinking: true, supports_tools: true },
  { id: 'z-ai/glm-5.3-flash', object: 'model', owned_by: 'z-ai' },
  { id: STRICT, object: 'model', owned_by: 'nvidia' },
  { id: 'nvidia/nv-embedqa-mistral-7b-v2', object: 'model', owned_by: 'nvidia' },
  { id: 'nvidia/llama-3.1-nemotron-safety-guard-8b-v3', object: 'model', owned_by: 'nvidia' },
];
let m, srv, base;
const calls = [], titles = [], polls = [], embeds = [];
let script = [];
const pending = new Map();

before(async () => {
  srv = http.createServer(async (q, s) => {
    let b = ''; for await (const c of q) b += c;
    const json = (st, j, h = {}) => { s.writeHead(st, { 'content-type': 'application/json', ...h }); s.end(JSON.stringify(j)); };
    const prob = (st, title, detail) => { s.writeHead(st, { 'content-type': 'application/problem+json' }); s.end(JSON.stringify({ status: st, title, detail })); };
    if (q.method === 'GET' && q.url === '/models') return json(200, { object: 'list', data: MODELS });
    const auth = q.headers.authorization;
    if (!auth) { s.writeHead(401); return s.end('Unauthorized access'); }
    if (auth !== 'Bearer ' + KEY) return prob(403, 'Forbidden', 'Authorization failed');
    if (q.method === 'GET' && q.url.startsWith('/status/')) {
      const id = q.url.slice(8), p = pending.get(id);
      polls.push(id);
      if (!p) return prob(404, 'Not Found', 'no such request');
      if (p.left-- > 0) { s.writeHead(202, { 'nvcf-reqid': id, 'nvcf-status': 'pending-evaluation' }); return s.end(); }
      pending.delete(id);
      return json(200, { id: 'chatcmpl-1', object: 'chat.completion', choices: [{ index: 0, message: { role: 'assistant', content: p.text, reasoning_content: 'подумал в очереди' }, finish_reason: 'stop' }], usage: { prompt_tokens: 10, completion_tokens: 5 } });
    }
    if (q.url === '/embeddings') { const body = JSON.parse(b || '{}'); embeds.push(body); return json(200, { object: 'list', data: [{ object: 'embedding', index: 0, embedding: [0.1, 0.2] }], usage: { prompt_tokens: 2, total_tokens: 2 } }); }
    if (q.url !== '/chat/completions') return json(404, { error: { message: 'Not Found' } });
    const body = JSON.parse(b || '{}');
    if (!Array.isArray(body.messages) || !body.messages.length) return json(400, { message: "The 'messages' field cannot be empty.", type: 'Bad Request', code: 400 });
    /* строгая схема: про размышление эта модель ничего не знает */
    if (body.model === STRICT && (body.chat_template_kwargs || body.reasoning_effort)) return prob(422, 'Unprocessable Entity', "body.chat_template_kwargs: Extra inputs are not permitted");
    if (body.stream === false && !body.tools) { titles.push(body); return json(200, { choices: [{ message: { role: 'assistant', content: 'Проверка сервера' }, finish_reason: 'stop' }] }); }
    calls.push(body);
    const step = script.shift() || { text: 'конец' };
    if (step.err) return json(step.err, { error: { message: step.msg || 'x' } }, step.err === 429 ? { 'retry-after': '1' } : {});
    if (step.pending) {
      const id = '00000000-0000-4000-8000-' + String(calls.length).padStart(12, '0');
      pending.set(id, { left: 1, text: step.pending });
      s.writeHead(202, { 'nvcf-reqid': id, 'nvcf-status': 'pending-evaluation' }); return s.end();
    }
    s.writeHead(200, { 'content-type': 'text/event-stream' });
    const ev = (d, fin, usage) => s.write('data: ' + JSON.stringify({ object: 'chat.completion.chunk', choices: [{ index: 0, delta: d, finish_reason: fin || null }], ...(usage ? { usage } : {}) }) + '\n\n');
    for (const w of (step.think || '').match(/.{1,6}/gs) || []) ev({ reasoning_content: w });
    for (const w of (step.text || '').match(/.{1,6}/gs) || []) ev({ content: w });
    (step.tools || []).forEach((t, i) => ev({ tool_calls: [{ index: i, id: 'call_' + i, type: 'function', function: { name: t.name, arguments: JSON.stringify(t.args) } }] }));
    ev({}, step.finish || (step.tools ? 'tool_calls' : 'stop'));
    s.write('data: ' + JSON.stringify({ object: 'chat.completion.chunk', choices: [], usage: { prompt_tokens: 1000, completion_tokens: 50, prompt_tokens_details: { cached_tokens: 600 } } }) + '\n\n');
    s.end('data: [DONE]\n\n');
  });
  await new Promise(ok => srv.listen(0, '127.0.0.1', ok));
  base = 'http://127.0.0.1:' + srv.address().port;
  m = await startPersonalComputer({ PERSONALCOMPUTER_NVIDIA_URL: base });
});
after(async () => { await m?.stop(); srv?.close(); });

const logOf = evs => evs.flatMap(e => e.ev === 'log' ? [e.d] : e.ev === 'snap' ? e.d.log : []);
const said = (evs, t) => logOf(evs).some(e => e.kind === 'assistant' && e.text === t);

test('ключ, адрес, умения моделей и как у каждой включается размышление', () => {
  assert.equal(NV.parseKey('Bearer ' + KEY), KEY);
  assert.equal(NV.parseKey('export NVIDIA_API_KEY="' + KEY + '"'), KEY);
  assert.equal(NV.parseKey('# .env\nFOO=1\nNGC_API_KEY=' + KEY + '\n'), KEY);
  assert.ok(NV.isNvidia('https://integrate.api.nvidia.com/v1') && NV.isNvidia('https://integrate.api.nvidia.com/') && !NV.isNvidia('https://build.nvidia.com') && !NV.isNvidia('https://api.openai.com/v1'));
  assert.equal(NV.prettyName('z-ai/glm-5.3-flash'), 'GLM-5.3 Flash');
  assert.equal(NV.prettyName(SUPER), 'Nemotron 3.5 Super VL 120B A12B');
  assert.ok(!NV.isChat('nvidia/nv-embedqa-mistral-7b-v2') && !NV.isChat('nvidia/llama-3.1-nemoguard-8b-topic-control') && !NV.isChat('nvidia/riva-translate-4b-instruct-v2') && NV.isChat(KIMI));
  /* метаданные /models главнее таблицы */
  const k = NV.rowOf(MODELS[1]);
  assert.equal(k.img, true); assert.equal(k.tools, true); assert.equal(k.ctx, 1048576); assert.equal(k.think, true);
  const sv = NV.rowOf({ id: SUPER });
  assert.equal(sv.img, true); assert.deepEqual(sv.efforts, ['low', 'high']); assert.equal(sv.must, false);
  assert.equal(NV.rowOf({ id: 'z-ai/glm-5.3-flash' }).must, true);
  assert.equal(NV.rowOf({ id: 'stepfun-ai/step-5-preview' }).must, true);
  /* Nemotron 3.5 Super — reasoning_effort (none, low, high) */
  let x = NV.extra({ model: SUPER, think: true, effort: 'max', tools: true });
  assert.equal(x.body.reasoning_effort, 'high'); assert.equal(x.body.max_tokens, 32768);
  assert.equal(NV.extra({ model: SUPER, think: true, effort: 'minimal' }).body.reasoning_effort, 'low');
  assert.equal(NV.extra({ model: SUPER, think: false }).body.reasoning_effort, 'none');
  /* Mistral Large 4: без reasoning_effort — без размышлений, поэтому «включено» — high явно */
  assert.equal(NV.extra({ model: 'mistralai/mistral-large-4-1t-a52b', think: true }).body.reasoning_effort, 'high');
  /* Kimi, DeepSeek — chat_template_kwargs.thinking; Qwen3, GLM — enable_thinking */
  assert.deepEqual(NV.extra({ model: KIMI, think: false }).body.chat_template_kwargs, { thinking: false });
  assert.deepEqual(NV.extra({ model: 'qwen/qwen3-next-80b-a3b-instruct', think: true }).body.chat_template_kwargs, { enable_thinking: true });
  assert.deepEqual(NV.extra({ model: 'deepseek-ai/deepseek-v4-pro', think: true, effort: 'xhigh' }).body.chat_template_kwargs, { thinking: true, reasoning_effort: 'max' });
  /* Nemotron 3: с инструментами — force_nonempty_content, уровень — бюджетом размышлений; выключено — бюджет -1 */
  x = NV.extra({ model: 'nvidia/nemotron-3-super-120b-a12b', think: true, effort: 'low', tools: true });
  assert.deepEqual(x.body.chat_template_kwargs, { enable_thinking: true, force_nonempty_content: true });
  assert.equal(x.body.reasoning_budget, 4096);
  assert.equal(NV.extra({ model: 'nvidia/nemotron-3-nano-30b-a3b', think: false }).body.reasoning_budget, -1);
  /* выключить нельзя — самый низкий уровень; MiniMax M3 — thinking_mode; Nano v2 — /no_think в системной подсказке */
  assert.equal(NV.extra({ model: 'z-ai/glm-5.3-flash', think: false }).body.reasoning_effort, 'low');
  assert.deepEqual(NV.extra({ model: 'minimaxai/minimax-m3.1-flash', think: true }).body.chat_template_kwargs, { thinking_mode: 'enabled' });
  assert.equal(NV.extra({ model: 'nvidia/nvidia-nemotron-nano-9b-v2', think: false }).sys, '/no_think');
  /* как у модели по умолчанию (субагент) — ничего не шлём */
  assert.equal(NV.extra({ model: KIMI, think: null }).body.chat_template_kwargs, undefined);
  /* модель, не принявшая поля размышления, — дальше без них */
  NV.markPlain('x/strict-1');
  assert.deepEqual(Object.keys(NV.extra({ model: 'x/strict-1', think: true }).body).sort(), ['max_tokens', 'stream_options']);
  /* что не понравилось NVIDIA */
  assert.equal(NV.diagnose(422, { title: 'Unprocessable Entity', detail: 'body.chat_template_kwargs: Extra inputs are not permitted' }), 'extras');
  assert.equal(NV.diagnose(400, { error: { message: 'max_tokens must be less than or equal to 16384' } }), 'max');
  assert.equal(NV.diagnose(400, { error: { message: "This model's maximum context length is 131072 tokens" } }), null);
  assert.equal(NV.diagnose(400, { message: 'Tool calling is not supported for this model' }), 'tools');
  assert.equal(NV.diagnose(400, { detail: 'reasoning_content is not allowed in messages' }), 'rs');
  assert.match(NV.human(403, { status: 403, title: 'Forbidden', detail: 'Authorization failed' }), /Ключ NVIDIA не подошёл/);
  assert.match(NV.human(403, { detail: 'The credential is not authorized for this model' }), /не допущен к этой модели/);
  assert.match(NV.human(429, null, ''), /лимит запросов в минуту/);
  assert.match(NV.human(402, null, ''), /кончились кредиты/);
  assert.deepEqual(NV.splitThink('<think>хм</think>\n\nОтвет'), { think: 'хм', text: 'Ответ' });
  assert.equal(NV.splitThink('Просто ответ'), null);
});

test('настройки: без ключа — модели каталога; чужой ключ — понятная ошибка; свой — проверен без запуска модели', async () => {
  const c = await registered(m, 'nv1');
  let r = await c.json('/api/models', { base });
  assert.equal(r.status, 200);
  assert.equal(r.j.needKey, true);
  /* служебные модели (эмбеддинги, модерация) — не для чата; с инструментами — первые */
  assert.ok(!r.j.models.includes('nvidia/nv-embedqa-mistral-7b-v2') && !r.j.models.some(x => /safety-guard/.test(x)));
  assert.ok(r.j.models.includes(SUPER) && r.j.models.includes(KIMI));
  assert.notEqual(r.j.models[0], STRICT);
  assert.equal(r.j.def, SUPER);
  r = await c.json('/api/models', { base, key: 'nvapi-' + 'x'.repeat(40) });
  assert.equal(r.status, 403);
  assert.match(r.j.error, /Ключ NVIDIA не подошёл/);
  r = await c.json('/api/models', { base, key: 'NVIDIA_API_KEY=' + KEY });
  assert.equal(r.status, 200, JSON.stringify(r.j));
  assert.equal(r.j.key.ok, true);
  assert.equal(r.j.info.find(x => x.id === KIMI).ctx, 1048576);
  /* ключ сохраняется без «Bearer», уровни NVIDIA принимаются */
  r = await c.json('/api/settings', { base, key: 'Bearer ' + KEY, model: SUPER, think: true, effort: 'xhigh' }, 'PUT');
  assert.equal(r.status, 200, JSON.stringify(r.j));
  r = await c.json('/api/models', { base });
  assert.equal(r.status, 200);
  assert.equal(r.j.key.ok, true);
});

test('чат: размышление по-своему у модели, размышления — обратно той же модели, название — без размышлений', async () => {
  const c = await registered(m, 'nv2');
  assert.equal((await c.json('/api/settings', { base, key: KEY, model: SUPER, think: true, effort: 'low' }, 'PUT')).status, 200);
  calls.length = 0; titles.length = 0;
  script = [{ think: 'Сначала гляну сервер.', tools: [{ name: 'run_command', args: { action: 'Смотрю', command: 'echo привет' } }] }, { think: 'Вижу вывод.', text: 'Готово ^_^' }];
  const done = c.events(evs => said(evs, 'Готово ^_^'), 30000);
  assert.equal((await c.json('/api/chat', { text: 'проверь сервер' })).status, 200);
  await done;
  const b0 = calls[0];
  assert.equal(b0.model, SUPER);
  assert.equal(b0.reasoning_effort, 'low');
  assert.equal(b0.chat_template_kwargs, undefined);
  assert.equal(b0.max_tokens, 32768);
  assert.deepEqual(b0.stream_options, { include_usage: true });
  assert.ok(Array.isArray(b0.tools) && b0.tools.length);
  const a = calls[1].messages.find(x => x.role === 'assistant' && x.tool_calls);
  assert.equal(a.reasoning_content, 'Сначала гляну сервер.');
  const snap = (await c.events(e => e.some(x => x.ev === 'snap'))).find(e => e.ev === 'snap').d;
  assert.deepEqual(snap.cache, { in: 1000, hit: 600 });

  /* другая модель: размышления Nemotron ей не нужны; у Kimi размышление — chat_template_kwargs.thinking */
  await c.json('/api/settings', { model: KIMI, think: false }, 'PUT');
  script = [{ text: 'Kimi тут' }];
  const d2 = c.events(evs => said(evs, 'Kimi тут'), 30000);
  await c.json('/api/chat', { text: 'а ты кто' });
  await d2;
  const b2 = calls.at(-1);
  assert.deepEqual(b2.chat_template_kwargs, { thinking: false });
  assert.equal(b2.max_tokens, 16384);
  assert.ok(!b2.messages.some(x => 'reasoning_content' in x));
  /* название чата (после второго ответа) — без размышлений и с коротким потолком */
  for (let i = 0; i < 100 && !titles.length; i++) await new Promise(r => setTimeout(r, 100));
  assert.ok(titles.length, 'был запрос названия');
  assert.equal(titles[0].model, KIMI);
  assert.deepEqual(titles[0].chat_template_kwargs, { thinking: false });
  assert.equal(titles[0].max_tokens, 256);
});

test('строгая схема — повтор без полей размышления; очередь NVCF (202) — ждём ответ; лимит в минуту — ждём и повторяем', async () => {
  const c = await registered(m, 'nv3');
  await c.json('/api/settings', { base, key: KEY, model: STRICT, think: true }, 'PUT');
  calls.length = 0;
  script = [{ text: 'Без настроек' }];
  let done = c.events(evs => said(evs, 'Без настроек'), 30000);
  await c.json('/api/chat', { text: 'привет' });
  let evs = await done;
  assert.ok(logOf(evs).some(x => x.kind === 'note' && /не приняла настройки размышления/.test(x.text)));
  assert.equal(calls.length, 1);
  assert.equal(calls[0].chat_template_kwargs, undefined);

  const c2 = await registered(m, 'nv4');
  await c2.json('/api/settings', { base, key: KEY, model: KIMI, think: true }, 'PUT');
  polls.length = 0;
  script = [{ pending: 'Из очереди' }];
  done = c2.events(evs => said(evs, 'Из очереди'), 30000);
  await c2.json('/api/chat', { text: 'долгий вопрос' });
  await done;
  assert.equal(polls.length, 2, 'опрос /status до ответа');
  const th = (await c2.json('/api/chat/thoughts', undefined, 'GET')).j.list;
  assert.equal(th[0].text, 'подумал в очереди');

  script = [{ err: 429, msg: 'Too Many Requests' }, { text: 'Дождался' }];
  done = c2.events(evs => said(evs, 'Дождался'), 30000);
  await c2.json('/api/chat', { text: 'ещё' });
  evs = await done;
  assert.ok(logOf(evs).some(x => x.kind === 'note' && /лимит запросов в минуту/.test(x.text)));
});

test('кончились кредиты и ключ не подошёл — понятные ошибки, без повторов', async () => {
  const c = await registered(m, 'nv5');
  await c.json('/api/settings', { base, key: KEY, model: KIMI, think: true }, 'PUT');
  calls.length = 0;
  script = [{ err: 402, msg: 'Insufficient API credits' }];
  let done = c.events(evs => logOf(evs).some(e => e.kind === 'error'), 30000);
  await c.json('/api/chat', { text: 'вопрос' });
  let e = logOf(await done).find(x => x.kind === 'error');
  assert.match(e.text, /кончились кредиты/);
  assert.equal(calls.length, 1);

  const c2 = await registered(m, 'nv6');
  await c2.json('/api/settings', { base, key: 'nvapi-' + 'z'.repeat(40), model: KIMI }, 'PUT');
  done = c2.events(evs => logOf(evs).some(e => e.kind === 'error'), 30000);
  await c2.json('/api/chat', { text: 'вопрос' });
  e = logOf(await done).find(x => x.kind === 'error');
  assert.match(e.text, /Ключ NVIDIA не подошёл/);
});

test('API /v1: модели NVIDIA с владельцем в id, reasoning_effort → как понимает модель, embeddings', async () => {
  const c = await registered(m, 'nv7');
  await c.json('/api/settings', { base, key: KEY, model: SUPER, think: true }, 'PUT');
  const key = (await c.json('/api/keys', { name: 'проект' })).j.key;
  const v1 = (p, body) => fetch(m.base + '/v1' + p, { method: body ? 'POST' : 'GET', headers: { authorization: 'Bearer ' + key, 'content-type': 'application/json' }, body: body && JSON.stringify(body) });
  const L = await (await v1('/models')).json();
  assert.ok(L.data.some(x => x.id === 'nvidia/' + KIMI), JSON.stringify(L.data.map(x => x.id)));
  assert.ok(L.data.some(x => x.id === 'nvidia/' + KIMI + ':thinking'));
  calls.length = 0; titles.length = 0;
  /* «nvidia/nemotron-…» — это id модели (владелец nvidia), а не «провайдер nvidia + модель nemotron-…» */
  let r = await v1('/chat/completions', { model: SUPER, stream: false, max_completion_tokens: 500, messages: [{ role: 'user', content: 'Привет' }] });
  assert.equal(r.status, 200, await r.clone().text());
  assert.equal(titles.at(-1).model, SUPER);
  assert.equal(titles.at(-1).max_tokens, 500);
  assert.equal(titles.at(-1).max_completion_tokens, undefined);
  /* Kimi не знает reasoning_effort — переводим в chat_template_kwargs.thinking */
  r = await v1('/chat/completions', { model: 'nvidia/' + KIMI, stream: true, reasoning_effort: 'high', messages: [{ role: 'user', content: 'Подумай' }] });
  assert.equal(r.status, 200);
  await r.text();
  assert.equal(calls.at(-1).model, KIMI);
  assert.deepEqual(calls.at(-1).chat_template_kwargs, { thinking: true });
  assert.equal(calls.at(-1).reasoning_effort, undefined);
  assert.deepEqual(calls.at(-1).stream_options, { include_usage: true });
  assert.ok(calls.at(-1).max_tokens > 0);
  /* очередь NVCF и для /v1: клиент получает готовый ответ */
  script = [{ pending: 'Из очереди для API' }];
  r = await v1('/chat/completions', { model: KIMI, stream: true, messages: [{ role: 'user', content: 'долго' }] });
  assert.equal(r.status, 200);
  assert.equal((await r.json()).choices[0].message.content, 'Из очереди для API');
  /* embeddings: input_type по умолчанию */
  r = await v1('/embeddings', { model: 'nvidia/nvidia/nv-embedqa-mistral-7b-v2', input: 'привет' });
  assert.equal(r.status, 200, await r.clone().text());
  assert.equal(embeds.at(-1).input_type, 'query');
  assert.equal(embeds.at(-1).model, 'nvidia/nv-embedqa-mistral-7b-v2');
});
