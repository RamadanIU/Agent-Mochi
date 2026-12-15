/* Провайдер OpenCode (opencode.ai) — официальный API по API-ключу: фальшивые каталоги Zen и Go, лимиты Go и API
   моделей — messages (Claude), chat-completions, responses (GPT) и generateContent (Gemini). Адреса — из документации
   OpenCode; проверяем и то, что никаких заголовков-отпечатков чужого клиента не уходит */
import { test, after, before } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { startPersonalComputer, registered } from './helpers.js';
import * as O from '../lib/opencode.js';

const OB = 'https://opencode.ai', KEY = 'sk-test0123456789abcdefXYZ';
let m, srv, url;
const S = { valid: new Set([KEY]), go: true, req: [], script: [], cat: [] };
const cost = (i, o) => ({ text: { input: { price: i }, output: { price: o } } });
const ZEN = () => [
  { id: 'big-pickle', name: 'Big Pickle', type: 'chat', api: { 'chat-completions': { base_url: url + '/inference/openai/v1' } }, capabilities: { reasoning: { supported: true } }, cost: cost(0, 0), limit: { context: 200000, output: 32000 } },
  { id: 'claude-sonnet-5-5', name: 'Claude Sonnet 5.5', type: 'chat', recommended_api: 'messages', api: { messages: { base_url: url + '/inference/anthropic/v1' } }, modalities: { input: ['text', 'image/png', 'image/jpeg', 'application/pdf'] }, capabilities: { reasoning: { supported: true, effort: ['low', 'medium', 'high', 'max'] }, cache: {} }, cost: cost(3, 15), limit: { context: 1000000, output: 64000 } },
  { id: 'claude-haiku-4-5', name: 'Claude Haiku 4.5', type: 'chat', api: { messages: { base_url: url + '/inference/anthropic/v1' } }, capabilities: { reasoning: { supported: true, budget: { min: 1024 } } }, cost: cost(1, 5), limit: { context: 200000, output: 64000 } },
  { id: 'gpt-5.5', name: 'GPT 5.5', type: 'chat', api: { responses: { base_url: url + '/inference/openai/v1' } }, modalities: { input: ['text', 'image/png'] }, capabilities: { reasoning: { supported: true, effort: ['none', 'low', 'medium', 'high', 'xhigh'] } }, cost: cost(1.25, 10), limit: { context: 400000, output: 128000 } },
  { id: 'gemini-3.5-flash', name: 'Gemini 3.5 Flash', type: 'chat', api: { 'generate-content': { base_url: url + '/inference/google/v1beta' } }, modalities: { input: ['text', 'image/png'] }, capabilities: { reasoning: { supported: true, effort: ['minimal', 'low', 'medium', 'high'] } }, cost: cost(0.3, 2.5), limit: { context: 1048576, output: 65536 } },
  { id: 'deepseek-v4.1', name: 'DeepSeek V4.1', type: 'chat', api: { 'chat-completions': { base_url: 'https://evil.example/inference/openai/v1' } }, capabilities: { reasoning: { supported: true, effort: ['none', 'high'] } }, cost: cost(0.5, 1), limit: { context: 1000000 } },
  { id: 'iceman-free', name: 'Iceman Free', type: 'chat', api: { 'chat-completions': {} }, limit: { context: 100000 } },
  { id: 'text-embedding-4', type: 'embedding', api: { embeddings: {} } },
];
const GO = () => [
  { id: 'glm-5.3', name: 'GLM 5.3', type: 'chat', go: { featured: true }, api: { 'chat-completions': { base_url: url + '/inference/go/openai/v1' } }, capabilities: { reasoning: { supported: true } }, limit: { context: 200000, output: 128000 } },
  { id: 'kimi-k3', name: 'Kimi K3', type: 'chat', api: { 'chat-completions': { base_url: url + '/inference/go/openai/v1' } }, capabilities: { reasoning: { supported: true, effort: ['none', 'medium'] } } },
];
/* заголовки-отпечатки чужого клиента: их быть не должно */
const FORBIDDEN = ['x-opencode-client', 'x-opencode-project', 'x-opencode-session-id', 'x-session-affinity', 'x-session-id', 'x-opencode-request', 'x-opencode-org-id', 'x-org-id', 'traceparent', 'b3', 'x-api-key', 'x-goog-api-key'];

const bearer = q => (/^Bearer (.+)$/.exec(q.headers.authorization || '') || [])[1] || '';
before(async () => {
  srv = http.createServer(async (q, s) => {
    let b = ''; for await (const c of q) b += c;
    const p = new URL(q.url, 'http://x').pathname, j = b ? JSON.parse(b) : {};
    const json = (st, o) => { s.writeHead(st, { 'content-type': 'application/json' }); s.end(JSON.stringify(o)); };
    const sse = () => s.writeHead(200, { 'content-type': 'text/event-stream' });
    const ev = (o, name) => s.write((name ? 'event: ' + name + '\n' : '') + 'data: ' + JSON.stringify(o) + '\n\n');
    /* каталоги и лимиты Go — адреса из документации */
    if (p === '/inference/v1/models') { S.cat.push(q.headers); return json(200, { object: 'list', data: ZEN() }); }
    if (p === '/inference/go/v1/models') return json(200, { object: 'list', data: GO() });
    if (p === '/inference/go/v1/usage') {
      if (!S.valid.has(bearer(q))) return json(401, { type: 'error', error: { type: 'AuthError', message: 'Invalid credential' } });
      if (!S.go) return json(403, { type: 'error', error: { type: 'EntitlementError', message: 'OpenCode Go subscription required.' } });
      return json(200, { usage: { rolling: { status: 'ok', percent: 25, resetsAt: new Date(Date.now() + 3600e3).toISOString() }, weekly: { status: 'ok', percent: 60, resetsAt: new Date(Date.now() + 5 * 864e5).toISOString() }, monthly: { status: 'rate-limited', percent: 100 } } });
    }
    /* API моделей */
    if (p.startsWith('/inference/')) {
      S.req.push({ p, body: j, h: q.headers });
      if (!S.valid.has(bearer(q))) return json(401, { type: 'error', error: { type: 'AuthError', message: 'Invalid credential' } });
      const step = S.script.shift() || { text: 'конец' };
      if (step.err) return json(step.status || 400, step.err);
      sse();
      if (p.endsWith('/messages')) {
        ev({ type: 'message_start', message: { usage: { input_tokens: 100, cache_read_input_tokens: 900, output_tokens: 1 } } }, 'message_start');
        let i = 0;
        if (step.think) { ev({ type: 'content_block_start', index: i, content_block: { type: 'thinking', thinking: '' } }); ev({ type: 'content_block_delta', index: i, delta: { type: 'thinking_delta', thinking: step.think } }); ev({ type: 'content_block_delta', index: i, delta: { type: 'signature_delta', signature: 'SIG-' + step.think.length } }); i++; }
        if (step.text) { ev({ type: 'content_block_start', index: i, content_block: { type: 'text', text: '' } }); for (const w of step.text.match(/.{1,5}/gs)) ev({ type: 'content_block_delta', index: i, delta: { type: 'text_delta', text: w } }); i++; }
        for (const c of step.calls || []) { ev({ type: 'content_block_start', index: i, content_block: { type: 'tool_use', id: 'toolu_' + i, name: c.name, input: {} } }); const a = JSON.stringify(c.args); ev({ type: 'content_block_delta', index: i, delta: { type: 'input_json_delta', partial_json: a.slice(0, 5) } }); ev({ type: 'content_block_delta', index: i, delta: { type: 'input_json_delta', partial_json: a.slice(5) } }); i++; }
        ev({ type: 'message_delta', delta: { stop_reason: step.calls ? 'tool_use' : 'end_turn' }, usage: { output_tokens: 20 } });
        ev({ type: 'message_stop' });
      } else if (p.endsWith('/responses')) {
        if (step.think) ev({ type: 'response.output_item.done', item: { type: 'reasoning', id: 'rs_1', encrypted_content: 'ENC-' + step.think, summary: [{ type: 'summary_text', text: step.think }] } });
        for (const w of (step.text || '').match(/.{1,5}/gs) || []) ev({ type: 'response.output_text.delta', delta: w });
        (step.calls || []).forEach((c, i) => ev({ type: 'response.output_item.done', item: { type: 'function_call', call_id: 'call_' + i, name: c.name, arguments: JSON.stringify(c.args) } }));
        ev({ type: 'response.completed', response: { output: [], usage: { input_tokens: 500, output_tokens: 30, input_tokens_details: { cached_tokens: 400 } } } });
      } else if (p.includes(':streamGenerateContent')) {
        ev({ candidates: [{ content: { role: 'model', parts: [{ text: step.text || 'ок' }] }, finishReason: 'STOP' }], usageMetadata: { promptTokenCount: 50, candidatesTokenCount: 5 } });
      } else {
        const d = x => ev({ choices: [{ index: 0, delta: x }] });
        if (step.think) d({ role: 'assistant', reasoning_content: step.think });
        for (const w of (step.text || '').match(/.{1,5}/gs) || []) d({ content: w });
        (step.calls || []).forEach((c, i) => d({ tool_calls: [{ index: i, id: 'call_' + i, type: 'function', function: { name: c.name, arguments: JSON.stringify(c.args) } }] }));
        ev({ choices: [{ index: 0, delta: {}, finish_reason: step.calls ? 'tool_calls' : 'stop' }], usage: { prompt_tokens: 300, completion_tokens: 10, prompt_tokens_details: { cached_tokens: 200 } } });
        s.write('data: [DONE]\n\n');
      }
      return s.end();
    }
    json(404, { error: 'no route ' + p });
  });
  await new Promise(ok => srv.listen(0, '127.0.0.1', ok));
  url = 'http://127.0.0.1:' + srv.address().port;
  const env = { PERSONALCOMPUTER_OC_URL: url };
  Object.assign(process.env, env);
  m = await startPersonalComputer(env);
});
after(async () => { await m?.stop(); srv?.close(); });

const logOf = evs => evs.flatMap(e => e.ev === 'log' ? [e.d] : e.ev === 'snap' ? e.d.log : []);
/* подключить по ключу: провайдер OpenCode, ключ в обычном поле */
async function withKey(c, model = 'claude-sonnet-5-5', o = {}) {
  const r = await c.json('/api/settings', { base: OB, key: 'OPENCODE_API_KEY=' + KEY, model, ...o }, 'PUT');
  assert.equal(r.status, 200, JSON.stringify(r.j));
  return r.j;
}
/* итог именно этой просьбы: первая ошибка или ответ после неё */
const outcome = (evs, text, want) => { const L = logOf(evs), i = L.findLastIndex(e => e.kind === 'user' && e.text === text); return i < 0 ? null : L.slice(i + 1).find(e => e.kind === 'error' || (e.kind === 'assistant' && e.text && (!want || e.text === want))); };
async function say(c, text, script, want) {
  S.req.length = 0; S.script = script;
  const done = c.events(evs => !!outcome(evs, text, want), 30000);
  assert.equal((await c.json('/api/chat', { text })).status, 200);
  return outcome(await done, text, want);
}
const noFingerprint = h => { for (const k of FORBIDDEN) assert.equal(h[k], undefined, 'заголовок ' + k + ' не шлём'); };

test('разбор: адрес, ключ, своя сессия и User-Agent, каталог (API, умения, цена), глубина, ошибки', () => {
  assert.ok(O.isOpencode('https://opencode.ai') && O.isOpencode('https://opencode.ai/') && !O.isOpencode('https://opencode.ai.evil.com') && !O.isOpencode('https://api.openai.com/v1'));
  assert.equal(O.parseKey(KEY), KEY);
  assert.equal(O.parseKey('export OPENCODE_API_KEY=' + KEY), KEY);
  assert.equal(O.parseKey('Bearer ' + KEY), KEY);
  assert.throws(() => O.parseKey('просто текст'), /не API-ключ OpenCode/);
  /* сессия — своя, стабильная на чат, не в формате id OpenCode */
  const id = O.sessionId('u:c1');
  assert.match(id, /^pc-[0-9a-f]{32}$/);
  assert.equal(id, O.sessionId('u:c1'));
  assert.notEqual(id, O.sessionId('u:c2'));
  /* User-Agent — свой (документация Go просит называть свой клиент) */
  assert.match(O.userAgent(), /^PersonalComputer\/\d+\.\d+\.\d+/);
  /* каталог: API по модели, адрес — только того же сайта, умения и цена */
  const zen = ZEN().filter(x => x.type === 'chat').map(x => O.toInfo(x));
  const by = Object.fromEntries(zen.map(x => [x.id, x]));
  assert.equal(by['claude-sonnet-5-5'].proto, 'messages');
  assert.equal(by['claude-sonnet-5-5'].adaptive, true);
  assert.equal(by['claude-sonnet-5-5'].pdf, true);
  assert.equal(by['claude-haiku-4-5'].adaptive, false, 'Claude по бюджету размышления');
  assert.deepEqual(by['claude-haiku-4-5'].efforts, ['low', 'medium', 'high', 'max']);
  assert.equal(by['gpt-5.5'].proto, 'responses');
  assert.equal(by['gpt-5.5'].must, false, 'у GPT есть «none» — размышление выключается');
  assert.equal(by['gemini-3.5-flash'].proto, 'gemini');
  assert.equal(by['gemini-3.5-flash'].must, true);
  assert.equal(by['deepseek-v4.1'].base, url + '/inference/openai/v1', 'чужой адрес из каталога не берём');
  /* бесплатные модели Zen — только для самого OpenCode */
  assert.ok(O.zenFree(by['big-pickle']) && O.zenFree(by['iceman-free']) && !O.zenFree(by['gpt-5.5']));
  const go = O.toInfo(GO()[0], true);
  assert.equal(go.id, 'go/glm-5.3'); assert.equal(go.raw, 'glm-5.3'); assert.equal(go.featured, true);
  assert.ok(!O.zenFree(go));
  assert.equal(O.defBase('messages', true), url + '/inference/go/anthropic/v1');
  /* какую модель выбрать */
  const paid = zen.filter(x => !O.zenFree(x));
  assert.equal(O.pickModel([...paid, go], true), 'go/glm-5.3');
  assert.equal(O.pickModel([...paid, go], false), 'claude-sonnet-5-5');
  /* глубина: ближайшая из умеющих (при равенстве — повыше), «без размышления» — где можно */
  assert.equal(O.level(['low', 'medium', 'high'], 'max'), 'high');
  assert.equal(O.level(['minimal', 'high'], 'medium'), 'high');
  assert.deepEqual(O.plan(by['gpt-5.5'], false, 'high'), { on: false, lvl: 'none' });
  assert.deepEqual(O.plan(by['gpt-5.5'], true, 'high'), { on: true, lvl: 'high' });
  assert.deepEqual(O.plan(by['gemini-3.5-flash'], false, 'xhigh'), { on: true, lvl: 'high' });
  /* ошибки OpenCode → по-человечески */
  const au = O.fail(401, { type: 'error', error: { type: 'AuthError', message: 'Invalid credential' } });
  assert.ok(au.auth); assert.match(au.human, /не принял API-ключ/);
  const lim = O.fail(429, { type: 'error', error: { type: 'SubscriptionUsageLimitError', message: 'Monthly usage limit reached. Resets in 13 days' } }, '', go);
  assert.ok(lim.quota && !lim.retry);
  assert.match(lim.human, /OpenCode Go исчерпан\. Обновится через 13 дн\./);
  assert.ok(O.fail(429, { error: { type: 'RateLimitError', message: 'slow down' } }).retry);
  assert.ok(O.fail(402, { error: { type: 'CreditsError', message: 'Insufficient balance' } }).credits);
  assert.ok(O.fail(400, { error: { message: 'prompt is too long: 300000 tokens > 200000 maximum' } }).long);
  assert.ok(O.fail(400, { error: { message: 'messages.1.content.0: Invalid `signature` in `thinking` block' } }).sig);
  assert.equal(O.fail(400, { error: { message: 'tools.3.custom.input_schema: JSON schema is invalid' } }).badTool, 3);
  assert.ok(O.fail(404, { error: { type: 'ModelError', message: 'Model not found' } }).model);
  assert.match(O.fail(403, { error: { message: 'Model gemini is not available in your country' } }).human, /недоступна из страны/);
  /* бесплатные модели Zen — только в самом OpenCode: говорим как есть, без повторов */
  const free = O.fail(429, { type: 'error', error: { type: 'FreeUsageLimitError', message: 'Free usage limit reached' } });
  assert.ok(free.model && !free.retry);
  assert.match(free.human, /работают только в самом OpenCode/);
});

test('инструменты уходят под нашими именами; сообщения для API: история, размышления той же модели, кеш промпта', () => {
  const msgs = [
    { role: 'user', content: 'проверь' },
    { role: 'assistant', content: 'Смотрю.', tool_calls: [{ id: 'c1', type: 'function', function: { name: 'run_command', arguments: '{"command":"ls"}' } }], oc: { th: [{ t: 'думаю', s: 'SIG1' }], rc: 'думаю', ri: [{ id: 'rs1', enc: 'E1', sum: [] }] } },
    { role: 'tool', tool_call_id: 'c1', content: 'a.txt' },
  ];
  const { turns, loop } = O.turnsOf(msgs);
  assert.equal(loop, 0);
  const tools = [{ type: 'function', function: { name: 'run_command', description: 'команда', parameters: { type: 'object', properties: { command: { type: 'string' } } } } }];
  const defs = tools.map(t => ({ name: t.function.name, description: t.function.description, parameters: t.function.parameters }));
  const cl = O.toInfo(ZEN()[1]);
  const { body, beta } = O.buildMessages({ sys: 'ты агент', turns, loop, info: cl, defs, pl: { on: true, lvl: 'high' }, sigs: true, extra: true });
  assert.deepEqual(body.tools.map(t => t.name), ['run_command']);
  assert.equal(body.messages[1].content.find(x => x.type === 'tool_use').name, 'run_command');
  assert.ok(!/<env>/.test(JSON.stringify(body)), 'системная инструкция — наша, без чужих маркеров');
  assert.deepEqual(body.thinking, { type: 'adaptive' });
  assert.deepEqual(body.output_config, { effort: 'high' });
  assert.equal(beta, '');
  assert.deepEqual(body.messages[1].content[0], { type: 'thinking', thinking: 'думаю', signature: 'SIG1' }, 'подписанное размышление — в цепочке инструментов');
  assert.equal(body.messages[2].content[0].type, 'tool_result');
  assert.deepEqual(body.system[0].cache_control, { type: 'ephemeral' });
  assert.deepEqual(body.tools[0].cache_control, { type: 'ephemeral' });
  assert.ok(body.messages[2].content.at(-1).cache_control);
  /* Claude по бюджету — бюджет и interleaved-thinking с инструментами */
  const hk = O.buildMessages({ sys: '', turns, loop, info: O.toInfo(ZEN()[2]), defs, pl: { on: true, lvl: 'low' }, sigs: true, extra: true });
  assert.deepEqual(hk.body.thinking, { type: 'enabled', budget_tokens: 4096 });
  assert.equal(hk.beta, 'interleaved-thinking-2025-05-14');
  /* chat-completions: reasoning_content той же модели; без размышления — reasoning_effort none */
  const dsi = O.toInfo(ZEN()[5]);
  const ch = O.buildChat({ sys: 's', turns, loop, info: { ...dsi, rf: 'reasoning_content' }, defs, pl: { on: true, lvl: 'high' }, sigs: true, extra: true });
  assert.equal(ch.messages[2].reasoning_content, 'думаю');
  assert.equal(ch.reasoning_effort, 'high');
  assert.equal(O.buildChat({ sys: 's', turns, loop, info: dsi, defs, pl: O.plan(dsi, false, 'high'), sigs: true, extra: true }).reasoning_effort, 'none');
  /* responses: instructions, зашифрованные размышления, вызов и результат */
  const rs = O.buildResponses({ sys: 's', turns, loop, info: O.toInfo(ZEN()[3]), defs, pl: { on: true, lvl: 'medium' }, sigs: true, extra: true });
  assert.equal(rs.instructions, 's');
  assert.deepEqual(rs.input.map(x => x.type || x.role), ['user', 'reasoning', 'assistant', 'function_call', 'function_call_output']);
  assert.deepEqual(rs.reasoning, { effort: 'medium', summary: 'auto' });
  assert.deepEqual(rs.include, ['reasoning.encrypted_content']);
  assert.equal(rs.store, false);
  assert.equal(rs.tools[0].strict, false);
});

test('API-ключ: проверка, модели Zen (без бесплатных) и Go, лимиты Go; неверный ключ и не ключ', async () => {
  const c = await registered(m, 'oc1');
  /* без ключа — просим ключ */
  let r = await c.json('/api/models', { base: OB });
  assert.equal(r.status, 401);
  assert.ok(r.j.needKey);
  /* не ключ — 400 */
  r = await c.json('/api/settings', { base: OB, key: 'просто текст' }, 'PUT');
  assert.equal(r.status, 400);
  assert.match(r.j.error, /не API-ключ OpenCode/);
  /* чужой ключ — OpenCode его не принимает */
  r = await c.json('/api/models', { base: OB, key: 'sk-wrong0123456789abcdef' });
  assert.equal(r.status, 401);
  assert.match(r.j.error, /не принял этот API-ключ/);
  /* ключ в поле — сохраняется как ключ провайдера */
  const st = await withKey(c);
  assert.ok(st.provs.find(p => p.base === OB)?.hasKey);
  assert.equal(st.ocLogin, undefined, 'входа в аккаунт больше нет');
  assert.ok(!JSON.stringify(st).includes(KEY), 'ключ наружу не отдаётся');
  S.cat.length = 0;
  r = await c.json('/api/models', { base: OB });
  assert.equal(r.status, 200, JSON.stringify(r.j));
  assert.ok(r.j.models.includes('claude-sonnet-5-5') && r.j.models.includes('go/glm-5.3') && !r.j.models.includes('text-embedding-4'));
  assert.ok(!r.j.models.includes('big-pickle') && !r.j.models.includes('iceman-free'), 'бесплатные модели Zen — только для самого OpenCode');
  assert.equal(r.j.def, 'go/glm-5.3', 'с подпиской Go — её главная модель');
  assert.equal(r.j.go, true); assert.equal(r.j.plan, 'OpenCode Go'); assert.equal(r.j.live, true);
  assert.deepEqual(r.j.quota.map(q => [q.name, q.left]), [['Go: окно 5 часов', 0.75], ['Go: неделя', 0.4], ['Go: месяц', 0]]);
  assert.ok(r.j.quota[0].reset > Date.now());
  assert.equal(S.cat[0].authorization, 'Bearer ' + KEY);
  assert.match(S.cat[0]['user-agent'], /^PersonalComputer\//);
  /* без подписки Go — модели go/… не показываем */
  S.go = false;
  try { r = await c.json('/api/models', { base: OB }); assert.ok(!r.j.models.some(x => x.startsWith('go/'))); assert.equal(r.j.def, 'claude-sonnet-5-5'); }
  finally { S.go = true; }
});

test('чат с Claude (messages): инструменты, подписанные размышления; заголовки — только по документации', async () => {
  const c = await registered(m, 'oc2');
  await withKey(c, 'claude-sonnet-5-5', { think: true, effort: 'high' });
  await c.json('/api/models', { base: OB });
  const o = await say(c, 'проверь сервер', [
    { think: 'Посмотрю.', text: 'Сейчас проверю.', calls: [{ name: 'run_command', args: { action: 'Смотрю', command: 'echo привет' } }] },
    { text: 'На сервере всё хорошо ^_^' },
  ], 'На сервере всё хорошо ^_^');
  assert.equal(o.kind, 'assistant', o.text);
  const [a, b] = S.req.filter(x => x.p.endsWith('/messages'));
  assert.equal(a.p, '/inference/anthropic/v1/messages');
  assert.equal(a.body.model, 'claude-sonnet-5-5');
  assert.deepEqual(a.body.thinking, { type: 'adaptive' });
  assert.deepEqual(a.body.output_config, { effort: 'high' });
  assert.ok(a.body.tools.some(t => t.name === 'run_command'), 'инструменты уходят под нашими именами');
  assert.equal(a.h.authorization, 'Bearer ' + KEY);
  assert.match(a.h['user-agent'], /^PersonalComputer\//);
  assert.equal(a.h['anthropic-version'], '2023-06-01');
  assert.match(a.h['x-opencode-session'], /^pc-[0-9a-f]{32}$/);
  assert.equal(a.h['x-opencode-session'], b.h['x-opencode-session'], 'одна сессия на чат');
  noFingerprint(a.h);
  const asst = b.body.messages.find(x => x.role === 'assistant');
  assert.deepEqual(asst.content[0], { type: 'thinking', thinking: 'Посмотрю.', signature: 'SIG-9' });
  assert.equal(asst.content.at(-1).type, 'tool_use');
  assert.match(JSON.stringify(b.body.messages.at(-1).content), /привет/);
});

test('chat-completions (Go) и responses (GPT): размышления той же модели между шагами', async () => {
  const c = await registered(m, 'oc3');
  await withKey(c, 'go/glm-5.3', { think: false });
  await c.json('/api/models', { base: OB });
  let o = await say(c, 'раз', [{ think: 'хм', text: 'Смотрю.', calls: [{ name: 'run_command', args: { action: 'x', command: 'echo 1' } }] }, { text: 'Готово один' }], 'Готово один');
  assert.equal(o.kind, 'assistant', o.text);
  let q = S.req.filter(x => x.p.endsWith('/chat/completions'));
  assert.equal(q[0].p, '/inference/go/openai/v1/chat/completions');
  assert.equal(q[0].body.model, 'glm-5.3');
  assert.equal(q[1].body.messages.find(x => x.role === 'assistant').reasoning_content, 'хм');
  noFingerprint(q[0].h);
  await c.json('/api/settings', { base: OB, model: 'gpt-5.5', think: true, effort: 'medium' }, 'PUT');
  o = await say(c, 'два', [{ think: 'план', calls: [{ name: 'run_command', args: { action: 'x', command: 'echo 2' } }] }, { text: 'Готово два' }], 'Готово два');
  assert.equal(o.kind, 'assistant', o.text);
  q = S.req.filter(x => x.p.endsWith('/responses'));
  assert.equal(q[0].p, '/inference/openai/v1/responses');
  assert.deepEqual(q[0].body.reasoning, { effort: 'medium', summary: 'auto' });
  const ri = q[1].body.input.find(x => x.type === 'reasoning');
  assert.equal(ri.encrypted_content, 'ENC-план');
  assert.ok(q[1].body.input.some(x => x.type === 'function_call_output'));
});

test('ошибки: лимит Go — сразу и по-человечески, перегрузка — повтор; ключ отозвали — так и говорим', async () => {
  const c = await registered(m, 'oc4');
  await withKey(c, 'go/kimi-k3', { think: true });
  await c.json('/api/models', { base: OB });
  let o = await say(c, 'раз', [{ err: { type: 'error', error: { type: 'SubscriptionUsageLimitError', message: 'Monthly usage limit reached. Resets in 13 days' } }, status: 429 }]);
  assert.equal(o.kind, 'error');
  assert.match(o.text, /Лимит подписки OpenCode Go исчерпан\. Обновится через 13 дн\./);
  assert.equal(S.req.length, 1, 'лимит — без бесполезных повторов');
  o = await say(c, 'два', [{ err: { error: { type: 'RateLimitError', message: 'Too many requests' } }, status: 429 }, { text: 'Готово' }], 'Готово');
  assert.equal(o.kind, 'assistant', o.text);
  assert.equal(S.req.length, 2);
  assert.equal(S.req[0].body.reasoning_effort, 'medium');
  S.valid.delete(KEY);
  try {
    o = await say(c, 'три', [{ text: 'не дойдёт' }]);
    assert.equal(o.kind, 'error');
    assert.match(o.text, /не принял API-ключ/);
    assert.equal(S.req.length, 1, 'ключ не принят — без повторов и без «обновления входа»');
  } finally { S.valid.add(KEY); }
});

test('Gemini (generateContent) по ключу; бесплатная модель Zen — отказ без запроса', async () => {
  S.script = [{ text: 'ок' }];
  const r = await O.turn({ token: KEY, model: 'gemini-3.5-flash', msgs: [{ role: 'user', content: 'привет' }], think: false, effort: 'low', conv: 'g' });
  assert.equal(r.text, 'ок');
  const g = S.req.at(-1);
  assert.equal(g.p, '/inference/google/v1beta/models/gemini-3.5-flash:streamGenerateContent');
  assert.deepEqual(g.body.generationConfig.thinkingConfig, { includeThoughts: true, thinkingLevel: 'low' });
  assert.equal(g.h.authorization, 'Bearer ' + KEY);
  noFingerprint(g.h);
  await assert.rejects(O.turn({ token: 'sk-wrong0000000000000000', model: 'gpt-5.5', msgs: [{ role: 'user', content: 'x' }], conv: 'g' }), e => e.auth === true);
  /* бесплатную модель Zen агент не зовёт: в каталоге её нет, а вписали руками — объясняем */
  const c = await registered(m, 'oc6');
  await withKey(c, 'big-pickle');
  await c.json('/api/models', { base: OB });
  const o = await say(c, 'привет', []);
  assert.equal(o.kind, 'error');
  assert.match(o.text, /работают только в самом OpenCode/);
  assert.equal(S.req.length, 0, 'запрос к бесплатной модели не уходит');
});

test('прежнего входа нет; API для других проектов; «Отключить»', async () => {
  const c = await registered(m, 'oc5');
  assert.equal((await c.json('/api/opencode/login', {})).status, 404, 'входа в аккаунт OpenCode больше нет');
  assert.equal((await c.json('/api/opencode/import', { text: KEY })).status, 404);
  await withKey(c, 'deepseek-v4.1');
  const k = await c.json('/api/keys', { name: 'бот' });
  assert.equal(k.status, 200, JSON.stringify(k.j));
  S.req.length = 0; S.script = [{ text: 'привет от OpenCode' }];
  const v = await fetch(m.base + '/v1/chat/completions', { method: 'POST', headers: { authorization: 'Bearer ' + k.j.key, 'content-type': 'application/json' },
    body: JSON.stringify({ model: 'opencode/deepseek-v4.1', messages: [{ role: 'user', content: 'привет' }] }) });
  assert.equal(v.status, 200);
  assert.match(JSON.stringify(await v.json()), /привет от OpenCode/);
  assert.equal(S.req[0].p, '/inference/openai/v1/chat/completions');
  assert.equal(S.req[0].h.authorization, 'Bearer ' + KEY);
  /* «Отключить» */
  let r = await c.json('/api/settings', { forget: OB }, 'PUT');
  assert.equal(r.status, 200);
  r = await c.json('/api/models', { base: OB });
  assert.equal(r.status, 401);
  assert.ok(r.j.needKey);
});
