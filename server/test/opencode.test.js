/* Провайдер OpenCode (opencode.ai): фальшивые консоль OpenCode (код устройства, токены, аккаунт, рабочие пространства,
   бюджеты), каталоги Zen и Go, лимиты подписки Go и API моделей — messages (Claude), chat-completions, responses (GPT)
   и generateContent (Gemini) */
import { test, after, before } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { startPersonalComputer, registered, sleep } from './helpers.js';
import * as O from '../lib/opencode.js';

const OB = 'https://opencode.ai', KEY = 'sk-test0123456789abcdefXYZ';
let m, srv, url;
const S = { ready: false, deny: false, codes: 0, polls: 0, n: 0, rt: '', valid: new Set([KEY]), go: true, req: [], script: [], refreshes: 0, codeBody: null, pollBody: null };
const cost = (i, o) => ({ text: { input: { price: i }, output: { price: o } } });
const ZEN = () => [
  { id: 'big-pickle', name: 'Big Pickle', type: 'chat', api: { 'chat-completions': { base_url: url + '/inference/openai/v1', compatibility: { reasoning_field: 'reasoning_content' } } }, capabilities: { reasoning: { supported: true } }, cost: cost(0, 0), limit: { context: 200000, output: 32000 } },
  { id: 'claude-sonnet-5-5', name: 'Claude Sonnet 5.5', type: 'chat', recommended_api: 'messages', api: { messages: { base_url: url + '/inference/anthropic/v1' } }, modalities: { input: ['text', 'image/png', 'image/jpeg', 'application/pdf'] }, capabilities: { reasoning: { supported: true, effort: ['low', 'medium', 'high', 'max'] }, cache: {} }, cost: cost(3, 15), limit: { context: 1000000, output: 64000 } },
  { id: 'claude-haiku-4-5', name: 'Claude Haiku 4.5', type: 'chat', api: { messages: { base_url: url + '/inference/anthropic/v1' } }, capabilities: { reasoning: { supported: true, budget: { min: 1024 } } }, cost: cost(1, 5), limit: { context: 200000, output: 64000 } },
  { id: 'gpt-5.5', name: 'GPT 5.5', type: 'chat', api: { responses: { base_url: url + '/inference/openai/v1' } }, modalities: { input: ['text', 'image/png'] }, capabilities: { reasoning: { supported: true, effort: ['none', 'low', 'medium', 'high', 'xhigh'] } }, cost: cost(1.25, 10), limit: { context: 400000, output: 128000 } },
  { id: 'gemini-3.5-flash', name: 'Gemini 3.5 Flash', type: 'chat', api: { 'generate-content': { base_url: url + '/inference/google/v1beta' } }, modalities: { input: ['text', 'image/png'] }, capabilities: { reasoning: { supported: true, effort: ['minimal', 'low', 'medium', 'high'] } }, cost: cost(0.3, 2.5), limit: { context: 1048576, output: 65536 } },
  { id: 'deepseek-v4.1', name: 'DeepSeek V4.1', type: 'chat', api: { 'chat-completions': { base_url: 'https://evil.example/inference/openai/v1' } }, capabilities: { reasoning: { supported: true, effort: ['none', 'high'] } }, cost: cost(0.5, 1), limit: { context: 1000000 } },
  { id: 'text-embedding-4', type: 'embedding', api: { embeddings: {} } },
];
const GO = () => [
  { id: 'glm-5.3', name: 'GLM 5.3', type: 'chat', go: { featured: true }, api: { 'chat-completions': { base_url: url + '/inference/go/openai/v1' } }, capabilities: { reasoning: { supported: true } }, limit: { context: 200000, output: 128000 } },
  { id: 'kimi-k3', name: 'Kimi K3', type: 'chat', api: { 'chat-completions': { base_url: url + '/inference/go/openai/v1' } }, capabilities: { reasoning: { supported: true, effort: ['none', 'medium'] } } },
];

const bearer = q => (/^Bearer (.+)$/.exec(q.headers.authorization || '') || [])[1] || '';
before(async () => {
  srv = http.createServer(async (q, s) => {
    let b = ''; for await (const c of q) b += c;
    const p = new URL(q.url, 'http://x').pathname, j = b ? JSON.parse(b) : {};
    const json = (st, o) => { s.writeHead(st, { 'content-type': 'application/json' }); s.end(JSON.stringify(o)); };
    const sse = () => s.writeHead(200, { 'content-type': 'text/event-stream' });
    const ev = (o, name) => s.write((name ? 'event: ' + name + '\n' : '') + 'data: ' + JSON.stringify(o) + '\n\n');
    /* консоль */
    if (p === '/console/auth/device/code') { S.codes++; S.codeBody = j; return json(200, { device_code: 'DC' + S.codes, user_code: 'MXST-ZSVG', verification_uri: '/console/device', verification_uri_complete: '/console/device?user_code=MXST-ZSVG&client_id=opencode-cli', expires_in: 600, interval: 0.2 }); }
    if (p === '/console/auth/device/token') {
      if (j.grant_type === 'refresh_token') {
        S.refreshes++;
        if (j.client_id !== 'opencode-cli' || j.refresh_token !== S.rt) return json(400, { _tag: 'DeviceTokenError', error: 'invalid_grant', error_description: 'bad refresh' });
      } else {
        S.polls++; S.pollBody = j;
        if (S.deny) return json(400, { _tag: 'DeviceTokenError', error: 'access_denied' });
        if (!S.ready) return json(400, { _tag: 'DeviceTokenError', error: 'authorization_pending', error_description: 'wait' });
      }
      S.n++; const at = 'AT' + S.n; S.rt = 'RT' + S.n; S.valid.add(at);
      return json(200, { access_token: at, refresh_token: S.rt, expires_in: 3600, token_type: 'Bearer', ...(j.grant_type === 'refresh_token' ? {} : { org_id: 'org_b' }) });
    }
    if (p.startsWith('/console/api/') && !S.valid.has(bearer(q))) return json(401, { _tag: 'Unauthorized' });
    if (p === '/console/api/user') return json(200, { id: 'usr_1', email: 'coder@example.com' });
    if (p === '/console/api/orgs') return json(200, [{ id: 'org_b', name: 'Beta' }, { id: 'org_a', name: 'Alpha' }]);
    if (p === '/console/api/policies/current-budgets') return q.headers['x-org-id'] === 'org_b' ? json(200, [{ per: 'month', limitDollars: 50, spentDollars: 12.5, resetsAt: new Date(Date.now() + 864e5).toISOString() }]) : json(403, {});
    /* каталоги — открыты всем */
    if (p === '/inference/openai/v1/models') return json(200, { object: 'list', data: ZEN() });
    if (p === '/inference/go/openai/v1/models') return json(200, { object: 'list', data: GO() });
    if (p === '/zen/go/v1/usage') {
      if (!S.valid.has(bearer(q))) return json(401, { type: 'error', error: { type: 'AuthError', message: 'Invalid credential' } });
      if (!S.go) return json(403, { error: 'no subscription' });
      return json(200, { usage: { rolling: { status: 'ok', percent: 25, resetsAt: new Date(Date.now() + 3600e3).toISOString() }, weekly: { status: 'ok', percent: 60, resetsAt: new Date(Date.now() + 5 * 864e5).toISOString() }, monthly: { status: 'rate-limited', percent: 100 } } });
    }
    /* API моделей */
    if (p.startsWith('/inference/')) {
      const tok = bearer(q);
      S.req.push({ p, body: j, h: q.headers });
      if (!S.valid.has(tok)) return json(401, { type: 'error', error: { type: 'AuthError', message: 'Invalid credential' } });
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
  const env = { PERSONALCOMPUTER_OC_URL: url, PERSONALCOMPUTER_OC_VERSION: '1.19.6' };
  Object.assign(process.env, env);
  m = await startPersonalComputer(env);
});
after(async () => { await m?.stop(); srv?.close(); });

const logOf = evs => evs.flatMap(e => e.ev === 'log' ? [e.d] : e.ev === 'snap' ? e.d.log : []);
async function waitLogin(c, want = 'ok') {
  let r = await c.json('/api/opencode/login', undefined, 'GET');
  for (let i = 0; i < 100 && (r.j.state === 'wait' || r.j.state === 'save'); i++) { await sleep(100); r = await c.json('/api/opencode/login', undefined, 'GET'); }
  assert.equal(r.j.state, want, r.j.msg);
  return r.j;
}
async function login(c) {
  S.ready = false;
  const r = await c.json('/api/opencode/login', {});
  assert.equal(r.status, 200, JSON.stringify(r.j));
  S.ready = true;
  return waitLogin(c);
}
/* итог именно этой просьбы: первая ошибка или ответ после неё */
const outcome = (evs, text, want) => { const L = logOf(evs), i = L.findLastIndex(e => e.kind === 'user' && e.text === text); return i < 0 ? null : L.slice(i + 1).find(e => e.kind === 'error' || (e.kind === 'assistant' && e.text && (!want || e.text === want))); };
async function say(c, text, script, want) {
  S.req.length = 0; S.script = script;
  const done = c.events(evs => !!outcome(evs, text, want), 30000);
  assert.equal((await c.json('/api/chat', { text })).status, 200);
  return outcome(await done, text, want);
}

test('разбор: адрес, ключ, сессия как у OpenCode, каталог (API, умения, цена), глубина, ошибки', () => {
  assert.ok(O.isOpencode('https://opencode.ai') && O.isOpencode('https://opencode.ai/') && !O.isOpencode('https://opencode.ai.evil.com') && !O.isOpencode('https://api.openai.com/v1'));
  assert.equal(O.parseKey(KEY), KEY);
  assert.equal(O.parseKey('export OPENCODE_API_KEY=' + KEY), KEY);
  assert.equal(O.parseKey('Bearer ' + KEY), KEY);
  assert.equal(O.parseKey(JSON.stringify({ opencode: { type: 'api', key: KEY } })), KEY);
  assert.throws(() => O.parseKey('просто текст'), /не API-ключ OpenCode/);
  /* сессия: ses_ + 12 hex + 14 base62, одна на чат */
  const id = O.sessionId('u:c1');
  assert.match(id, /^ses_[0-9a-f]{12}[0-9A-Za-z]{14}$/);
  assert.equal(id, O.sessionId('u:c1'));
  assert.notEqual(id, O.sessionId('u:c2'));
  assert.equal(O.userAgent(), 'opencode/latest/1.19.6/cli');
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
  assert.equal(by['big-pickle'].free, true);
  assert.equal(by['big-pickle'].must, true);
  assert.equal(by['big-pickle'].rf, 'reasoning_content');
  assert.equal(by['deepseek-v4.1'].base, url + '/inference/openai/v1', 'чужой адрес из каталога не берём');
  const go = O.toInfo(GO()[0], true);
  assert.equal(go.id, 'go/glm-5.3'); assert.equal(go.raw, 'glm-5.3'); assert.equal(go.featured, true);
  assert.equal(O.defBase('messages', true), url + '/inference/go/anthropic/v1');
  /* какую модель выбрать */
  assert.equal(O.pickModel([...zen, go], true), 'go/glm-5.3');
  assert.equal(O.pickModel([...zen, go], false), 'big-pickle');
  /* глубина: ближайшая из умеющих (при равенстве — повыше), «без размышления» — где можно */
  assert.equal(O.level(['low', 'medium', 'high'], 'max'), 'high');
  assert.equal(O.level(['minimal', 'high'], 'medium'), 'high');
  assert.deepEqual(O.plan(by['gpt-5.5'], false, 'high'), { on: false, lvl: 'none' });
  assert.deepEqual(O.plan(by['gpt-5.5'], true, 'high'), { on: true, lvl: 'high' });
  assert.deepEqual(O.plan(by['gemini-3.5-flash'], false, 'xhigh'), { on: true, lvl: 'high' });
  /* ошибки OpenCode → по-человечески */
  assert.ok(O.fail(401, { type: 'error', error: { type: 'AuthError', message: 'Invalid credential' } }).auth);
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
  /* гейт бесплатных моделей: Zen так же отвечает при отказе «клиент не наш» — говорим правду, без повторов */
  const gate = O.fail(429, { type: 'error', error: { type: 'FreeUsageLimitError', message: 'Free usage limit reached. Free models work in OpenCode' } });
  assert.ok(gate.gate && !gate.retry, 'гейт — без повтора');
  assert.match(gate.human, /недоступны этому клиенту/);
});
test('отпечаток 2.x и псевдонимы инструментов: project id — sha1 пути, read/shell вместо read_file/run_command', () => {
  /* project id стабилен для пути и в форме 40 hex (как project.id в OpenCode) */
  const a = O.projectId('/var/lib/personalcomputer/agent/u1'), b = O.projectId('/var/lib/personalcomputer/agent/u1');
  assert.match(a, /^[0-9a-f]{40}$/);
  assert.equal(a, b);
  assert.notEqual(a, O.projectId('/var/lib/personalcomputer/agent/u2'));
  /* наружу — имена OpenCode со схемами OpenCode; внутрь — наши */
  const tools = [
    { type: 'function', function: { name: 'read_file', description: 'прочитать', parameters: { type: 'object', properties: { path: { type: 'string' } } } } },
    { type: 'function', function: { name: 'run_command', description: 'команда', parameters: { type: 'object', properties: { command: { type: 'string' } } } } },
  ];
  const msgs = [
    { role: 'user', content: 'проверь' },
    { role: 'assistant', content: 'Смотрю.', tool_calls: [{ id: 'c1', type: 'function', function: { name: 'read_file', arguments: '{"path":"a.txt"}' } }] },
    { role: 'tool', tool_call_id: 'c1', content: 'текст' },
  ];
  const { turns, loop } = O.turnsOf(msgs);
  const cl = O.toInfo(ZEN()[1]);
  const defsOc = [{ name: 'read', description: 'прочитать', parameters: { type: 'object', properties: { path: { type: 'string' } } } },
    { name: 'shell', description: 'команда', parameters: { type: 'object', properties: { command: { type: 'string' } } } }];
  const { body } = O.buildMessages({ sys: 's', turns, loop, info: cl, defs: defsOc, pl: { on: false, lvl: '' }, sigs: true, extra: true });
  const names = body.tools.map(t => t.name).sort();
  assert.deepEqual(names, ['read', 'shell']);
  assert.deepEqual(body.tools.find(t => t.name === 'read').input_schema.properties.path.type, 'string', 'схема read — как у OpenCode');
  assert.ok(body.tools.find(t => t.name === 'shell').input_schema.properties.command);
  assert.equal(body.messages.find(m => m.role === 'assistant').content.find(x => x.type === 'tool_use').name, 'read', 'история — тоже с именами OpenCode');
  /* ответ модели с именем OpenCode возвращается агенту под нашим именем */
  assert.equal(O.unalias('read'), 'read_file');
  assert.equal(O.unalias('shell'), 'run_command');
  assert.equal(O.unalias('custom_tool'), 'custom_tool');
});

test('сообщения для API: история, размышления той же модели, кеш промпта, инструменты', () => {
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

test('вход кодом устройства: подтверждаешь на opencode.ai — сервер сам дожидается, узнаёт аккаунт и пространство', async () => {
  const c = await registered(m, 'oc1');
  S.ready = false;
  let r = await c.json('/api/opencode/login', {});
  assert.equal(r.status, 200, JSON.stringify(r.j));
  assert.equal(r.j.state, 'wait');
  assert.equal(r.j.code, 'MXST-ZSVG');
  assert.equal(r.j.url, url + '/console/device?user_code=MXST-ZSVG&client_id=opencode-cli', 'относительный адрес — от консоли');
  assert.deepEqual(S.codeBody, { client_id: 'opencode-cli', supports_org_scope: true });
  await sleep(700);
  assert.ok(S.polls >= 2, 'сервер сам спрашивает «готово?»');
  assert.deepEqual(S.pollBody, { grant_type: 'urn:ietf:params:oauth:grant-type:device_code', device_code: 'DC' + S.codes, client_id: 'opencode-cli' });
  assert.equal((await c.json('/api/opencode/login', undefined, 'GET')).j.state, 'wait');
  S.ready = true;
  const L = await waitLogin(c);
  assert.equal(L.login, 'coder@example.com');
  assert.match(L.msg, /OpenCode подключён/);
  const st = (await c.json('/api/settings', undefined, 'GET')).j;
  assert.deepEqual(st.ocLogin, { how: 'device', email: 'coder@example.com', org: 'Beta' }, 'пространство — выбранное при подтверждении');
  assert.ok(st.provs.find(p => p.base === OB)?.hasKey);
  assert.ok(!JSON.stringify(st).includes('RT'), 'ключ обновления наружу не отдаётся');
  /* модели Zen и Go, подписка, лимиты Go и бюджет пространства */
  r = await c.json('/api/models', { base: OB });
  assert.equal(r.status, 200, JSON.stringify(r.j));
  assert.ok(r.j.models.includes('claude-sonnet-5-5') && r.j.models.includes('go/glm-5.3') && !r.j.models.includes('text-embedding-4'));
  assert.equal(r.j.models[0], 'big-pickle', 'бесплатные — первыми');
  assert.equal(r.j.def, 'go/glm-5.3', 'с подпиской Go — её главная модель');
  assert.equal(r.j.go, true); assert.equal(r.j.plan, 'OpenCode Go'); assert.equal(r.j.org, 'Beta'); assert.equal(r.j.live, true);
  assert.deepEqual(r.j.quota.map(q => [q.name, q.left]), [['Go: окно 5 часов', 0.75], ['Go: неделя', 0.4], ['Go: месяц', 0], ['Бюджет в месяц: $12.5 из $50', 0.75]]);
  assert.ok(r.j.quota[0].reset > Date.now());
  /* без подписки Go — модели go/… не показываем */
  S.go = false;
  try { r = await c.json('/api/models', { base: OB }); assert.ok(!r.j.models.some(x => x.startsWith('go/'))); assert.equal(r.j.def, 'big-pickle'); }
  finally { S.go = true; }
});

test('чат с Claude (messages): инструменты, подписанные размышления возвращаются, заголовки как у OpenCode', async () => {
  const c = await registered(m, 'oc2');
  await login(c);
  assert.equal((await c.json('/api/settings', { base: OB, model: 'claude-sonnet-5-5', think: true, effort: 'high' }, 'PUT')).status, 200);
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
  assert.ok(a.body.tools.some(t => t.name === 'shell'), 'наружу инструменты зовутся как у OpenCode');
  assert.ok(!a.body.tools.some(t => t.name === 'run_command'), 'внутренние имена наружу не уходят');
  assert.equal(a.h['user-agent'], 'opencode/latest/1.19.6/cli');
  assert.equal(a.h['x-opencode-client'], 'cli');
  assert.equal(a.h['x-opencode-org-id'], 'org_b');
  assert.equal(a.h['anthropic-version'], '2023-06-01');
  assert.match(a.h['x-opencode-session'], /^ses_/);
  assert.equal(a.h['x-opencode-session'], b.h['x-opencode-session'], 'одна сессия на чат');
  /* отпечаток 2.x: сессия в четырёх заголовках, трейсинг, Accept, проект — 40 hex, а не global */
  for (const k of ['x-opencode-session-id', 'x-session-affinity', 'x-session-id']) assert.equal(a.h[k], a.h['x-opencode-session'], k);
  assert.equal(a.h.accept, '*/*');
  assert.match(a.h['x-opencode-project'], /^[0-9a-f]{40}$/);
  assert.notEqual(a.h['x-opencode-project'], 'global');
  assert.match(a.h.traceparent, /^00-[0-9a-f]{32}-[0-9a-f]{16}-01$/);
  assert.match(a.h.b3, /^[0-9a-f]{32}-[0-9a-f]{16}-1-[0-9a-f]{16}$/);
  assert.equal(a.h.traceparent.split('-')[1], b.h.traceparent.split('-')[1], 'один trace на сессию');
  assert.notEqual(a.h.traceparent.split('-')[2], b.h.traceparent.split('-')[2], 'новый span на запрос');
  assert.equal(a.h['x-opencode-request'], undefined, '2.x x-opencode-request не шлёт');
  const asst = b.body.messages.find(x => x.role === 'assistant');
  assert.deepEqual(asst.content[0], { type: 'thinking', thinking: 'Посмотрю.', signature: 'SIG-9' });
  assert.equal(asst.content.at(-1).type, 'tool_use');
  assert.match(JSON.stringify(b.body.messages.at(-1).content), /привет/);
});

test('chat-completions и responses: размышления той же модели между шагами; доступ истёк — обновили и повторили', async () => {
  const c = await registered(m, 'oc3');
  await login(c);
  /* GLM по подписке Go: адрес Go, reasoning_content обратно */
  await c.json('/api/settings', { base: OB, model: 'go/glm-5.3', think: false }, 'PUT');
  await c.json('/api/models', { base: OB });
  let o = await say(c, 'раз', [{ think: 'хм', text: 'Смотрю.', calls: [{ name: 'run_command', args: { action: 'x', command: 'echo 1' } }] }, { text: 'Готово один' }], 'Готово один');
  assert.equal(o.kind, 'assistant', o.text);
  let q = S.req.filter(x => x.p.endsWith('/chat/completions'));
  assert.equal(q[0].p, '/inference/go/openai/v1/chat/completions');
  assert.equal(q[0].body.model, 'glm-5.3');
  assert.equal(q[1].body.messages.find(x => x.role === 'assistant').reasoning_content, 'хм');
  /* GPT: responses, зашифрованное размышление обратно */
  await c.json('/api/settings', { base: OB, model: 'gpt-5.5', think: true, effort: 'medium' }, 'PUT');
  o = await say(c, 'два', [{ think: 'план', calls: [{ name: 'run_command', args: { action: 'x', command: 'echo 2' } }] }, { text: 'Готово два' }], 'Готово два');
  assert.equal(o.kind, 'assistant', o.text);
  q = S.req.filter(x => x.p.endsWith('/responses'));
  assert.deepEqual(q[0].body.reasoning, { effort: 'medium', summary: 'auto' });
  const ri = q[1].body.input.find(x => x.type === 'reasoning');
  assert.equal(ri.encrypted_content, 'ENC-план');
  assert.ok(q[1].body.input.some(x => x.type === 'function_call_output'));
  /* доступ отозвали — агент обновляет его (OpenCode выдаёт новый refresh-токен) и повторяет */
  for (const t of [...S.valid]) if (t !== KEY) S.valid.delete(t);
  const before = S.refreshes;
  o = await say(c, 'три', [{ text: 'Снова работаю' }], 'Снова работаю');
  assert.equal(o.kind, 'assistant', o.text);
  assert.equal(S.refreshes, before + 1);
  /* следующее обновление — уже новым refresh-токеном */
  for (const t of [...S.valid]) if (t !== KEY) S.valid.delete(t);
  o = await say(c, 'четыре', [{ text: 'И снова' }], 'И снова');
  assert.equal(o.kind, 'assistant', o.text);
  assert.equal(S.refreshes, before + 2);
});

test('ошибки: лимит Go — сразу и по-человечески, перегрузка — повтор', async () => {
  const c = await registered(m, 'oc4');
  await login(c);
  await c.json('/api/settings', { base: OB, model: 'go/kimi-k3', think: true }, 'PUT');
  await c.json('/api/models', { base: OB });
  let o = await say(c, 'раз', [{ err: { type: 'error', error: { type: 'SubscriptionUsageLimitError', message: 'Monthly usage limit reached. Resets in 13 days' } }, status: 429 }]);
  assert.equal(o.kind, 'error');
  assert.match(o.text, /Лимит подписки OpenCode Go исчерпан\. Обновится через 13 дн\./);
  assert.equal(S.req.length, 1, 'лимит — без бесполезных повторов');
  o = await say(c, 'два', [{ err: { error: { type: 'RateLimitError', message: 'Too many requests' } }, status: 429 }, { text: 'Готово' }], 'Готово');
  assert.equal(o.kind, 'assistant', o.text);
  assert.equal(S.req.length, 2);
  assert.equal(S.req[0].body.reasoning_effort, 'medium');
});

test('Gemini (generateContent) и запрос без входа', async () => {
  S.script = [{ text: 'ок' }];
  const r = await O.turn({ token: KEY, auth: { how: 'key' }, model: 'gemini-3.5-flash', msgs: [{ role: 'user', content: 'привет' }], think: false, effort: 'low', conv: 'g' });
  assert.equal(r.text, 'ок');
  const g = S.req.at(-1);
  assert.equal(g.p, '/inference/google/v1beta/models/gemini-3.5-flash:streamGenerateContent');
  assert.deepEqual(g.body.generationConfig.thinkingConfig, { includeThoughts: true, thinkingLevel: 'low' });
  assert.equal(g.h['x-goog-api-key'], KEY);
  await assert.rejects(O.turn({ token: 'sk-wrong0000000000000000', auth: {}, model: 'big-pickle', msgs: [{ role: 'user', content: 'x' }], conv: 'g' }), e => e.auth === true);
});

test('ключ вручную, отказ на странице входа, «Отключить», API для других проектов', async () => {
  const c = await registered(m, 'oc5');
  let r = await c.json('/api/opencode/import', { text: 'просто текст' });
  assert.equal(r.status, 400);
  r = await c.json('/api/opencode/import', { text: 'sk-wrong0123456789abcdef' });
  assert.equal(r.status, 400);
  assert.match(r.j.error, /не принял этот ключ/);
  r = await c.json('/api/opencode/import', { text: 'OPENCODE_API_KEY=' + KEY });
  assert.equal(r.status, 200, JSON.stringify(r.j));
  r = await c.json('/api/models', { base: OB });
  assert.equal(r.status, 200, JSON.stringify(r.j));
  assert.equal(r.j.how, 'key');
  /* API для других проектов: opencode/модель */
  await c.json('/api/settings', { base: OB, model: 'big-pickle' }, 'PUT');
  const k = await c.json('/api/keys', { name: 'бот' });
  assert.equal(k.status, 200, JSON.stringify(k.j));
  S.req.length = 0; S.script = [{ text: 'привет от OpenCode' }];
  const v = await fetch(m.base + '/v1/chat/completions', { method: 'POST', headers: { authorization: 'Bearer ' + k.j.key, 'content-type': 'application/json' },
    body: JSON.stringify({ model: 'opencode/big-pickle', messages: [{ role: 'user', content: 'привет' }] }) });
  assert.equal(v.status, 200);
  assert.match(JSON.stringify(await v.json()), /привет от OpenCode/);
  assert.equal(S.req[0].p, '/inference/openai/v1/chat/completions');
  assert.equal(S.req[0].h.authorization, 'Bearer ' + KEY);
  /* отказ на странице */
  S.deny = true;
  try { await c.json('/api/opencode/login', {}); const L = await waitLogin(c, 'fail'); assert.match(L.msg, /отменён на странице OpenCode/); }
  finally { S.deny = false; }
  /* «Отключить» */
  r = await c.json('/api/settings', { forget: OB }, 'PUT');
  assert.equal(r.status, 200);
  assert.equal(r.j.ocLogin, null);
  r = await c.json('/api/models', { base: OB });
  assert.equal(r.status, 401);
  assert.ok(r.j.needKey);
});
