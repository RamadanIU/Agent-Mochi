/* Провайдер TokenRouter (tokenrouter.com) — шлюз на New API: фальшивые открытый каталог цен (/api/pricing), единица счёта
   (/api/status), каталог ключа (/v1/models), расход ключа (/api/usage/token) и четыре формата запросов — Messages (Claude),
   Responses (GPT), generateContent (Gemini) и Chat Completions (остальные). Ошибки — в формате New API */
import { test, after, before } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { startPersonalComputer, registered } from './helpers.js';
import * as T from '../lib/tokenrouter.js';

const TB = 'https://api.tokenrouter.com/v1', KEY = 'sk-trtest0123456789abcdefXYZ';
let m, srv, url;
const S = { valid: new Set([KEY]), req: [], script: [], models: [], usage: null, only: null };
const row = (model_name, eps, o = {}) => ({ model_name, tags: 'Text', quota_type: 0, model_ratio: 1, model_price: 0, completion_ratio: 5, enable_groups: ['default'], supported_endpoint_types: eps, ...o });
const PRICING = () => ({
  success: true, group_ratio: { default: 1, vip: 1 },
  data: [
    row('anthropic/claude-sonnet-5.5', ['anthropic'], { model_ratio: 1.5, cache_ratio: 0.1, create_cache_ratio: 1.25 }),
    row('openai/gpt-6.1-sol', ['openai', 'openai-response'], { model_ratio: 0.625, completion_ratio: 8, cache_ratio: 0.1 }),
    row('google/gemini-3.8-flash', ['gemini'], { model_ratio: 0.15, completion_ratio: 8.333333 }),
    row('deepseek/deepseek-v4.1-flash', ['openai', 'openai-response'], { model_ratio: 0.075, completion_ratio: 4, cache_ratio: 0.02 }),
    row('deepseek/deepseek-v4.1-flash-1214', ['openai'], { model_ratio: 0.075, completion_ratio: 4 }),
    row('z-ai/glm-5.3-flash-free', ['openai'], { model_ratio: 0, completion_ratio: 1 }),
    row('qwen/qwen-4-max', ['openai'], { quota_type: 1, model_ratio: 0, model_price: 0.02 }),
    row('openai/gpt-image-2', ['image-generation'], { tags: 'Image' }),
    row('bytedance/seedance-3-pro', ['openai-video'], { tags: 'Video' }),
    row('openai/text-embedding-4-large', ['embeddings'], { tags: 'Embedding' }),
  ],
  /* у настоящего TokenRouter в ключе бывает лишняя кавычка — должна разбираться */
  tiered_pricing: { '"openai/gpt-6.1-sol': { input: [{ minTokens: 0, maxTokens: 272000, pricePerUnit: 1.25 }, { minTokens: 272000, maxTokens: null, pricePerUnit: 2.5 }], output: [{ minTokens: 0, maxTokens: 272000, pricePerUnit: 10 }, { minTokens: 272000, maxTokens: null, pricePerUnit: 15 }] } },
});
const MODELS = () => PRICING().data.map(r => ({ id: r.model_name, object: 'model', owned_by: 'custom', supported_endpoint_types: r.supported_endpoint_types }));
const NA = (message, type = 'new_api_error', code = '') => ({ error: { message: message + ' (request id: 20261215ABCDEF)', type, code } });

const bearer = q => (/^Bearer (.+)$/.exec(q.headers.authorization || '') || [])[1] || '';
before(async () => {
  srv = http.createServer(async (q, s) => {
    let b = ''; for await (const c of q) b += c;
    const u = new URL(q.url, 'http://x'), p = u.pathname, j = b ? JSON.parse(b) : {};
    const json = (st, o, h = {}) => { s.writeHead(st, { 'content-type': 'application/json', 'x-tokenrouter-request-id': 'rq-' + st, ...h }); s.end(JSON.stringify(o)); };
    const sse = () => s.writeHead(200, { 'content-type': 'text/event-stream' });
    const ev = (o, name) => s.write((name ? 'event: ' + name + '\n' : '') + 'data: ' + JSON.stringify(o) + '\n\n');
    if (p === '/api/pricing') return json(200, PRICING());
    if (p === '/api/status') return json(200, { success: true, data: { quota_per_unit: 500000, display_in_currency: true } });
    if (p === '/v1/models' && q.method === 'GET') {
      if (!S.valid.has(bearer(q))) return json(401, NA('Invalid token', 'new_api_error'));
      return json(200, { success: true, object: 'list', data: S.models.length ? S.models : MODELS() });
    }
    if (p === '/api/usage/token') {
      if (!S.valid.has(bearer(q))) return json(401, { success: false, message: 'Invalid token' });
      return json(200, { code: true, message: 'ok', data: S.usage || { object: 'token_usage', name: 'agent', total_granted: 2250000, total_used: 250000, total_available: 2000000, unlimited_quota: false, model_limits: {}, model_limits_enabled: false, expires_at: 0 } });
    }
    if (p === '/v1/embeddings') {
      S.req.push({ p, body: j, h: q.headers });
      if (!S.valid.has(bearer(q))) return json(401, NA('Invalid token'));
      return json(200, { object: 'list', data: [{ object: 'embedding', index: 0, embedding: [0.1, 0.2, 0.3] }], model: j.model, usage: { prompt_tokens: 3, total_tokens: 3 } });
    }
    /* запросы к моделям */
    if (q.method === 'POST' && (p.startsWith('/v1/') || p.startsWith('/v1beta/'))) {
      /* название чата (в фоне) — отдельно от сценария шагов */
      const title = b.includes('Придумай короткое название');
      if (!title) S.req.push({ p, body: j, h: q.headers, qs: u.search });
      if (!S.valid.has(bearer(q))) return json(401, NA('Invalid token'));
      /* модель не умеет этот формат — как отвечает шлюз */
      const fmt = p.endsWith('/messages') ? 'messages' : p.endsWith('/responses') ? 'responses' : p.includes(':streamGenerateContent') ? 'gemini' : 'chat';
      if (S.only && S.only !== fmt) return json(404, { error: { message: 'Not found.', type: 'invalid_request_error' } });
      const step = title ? { text: 'Тестовый чат' } : S.script.shift() || { text: 'конец' };
      if (step.err) return json(step.status || 400, step.err, step.h);
      sse();
      if (fmt === 'messages') {
        ev({ type: 'message_start', message: { usage: { input_tokens: 100, cache_read_input_tokens: 800, cache_creation_input_tokens: 100, output_tokens: 1 } } }, 'message_start');
        let i = 0;
        if (step.think) { ev({ type: 'content_block_start', index: i, content_block: { type: 'thinking', thinking: '' } }); ev({ type: 'content_block_delta', index: i, delta: { type: 'thinking_delta', thinking: step.think } }); ev({ type: 'content_block_delta', index: i, delta: { type: 'signature_delta', signature: 'SIG-' + step.think.length } }); i++; }
        if (step.text) { ev({ type: 'content_block_start', index: i, content_block: { type: 'text', text: '' } }); for (const w of step.text.match(/.{1,5}/gs)) ev({ type: 'content_block_delta', index: i, delta: { type: 'text_delta', text: w } }); i++; }
        for (const c of step.calls || []) { ev({ type: 'content_block_start', index: i, content_block: { type: 'tool_use', id: 'toolu_' + i, name: c.name, input: {} } }); ev({ type: 'content_block_delta', index: i, delta: { type: 'input_json_delta', partial_json: JSON.stringify(c.args) } }); i++; }
        ev({ type: 'message_delta', delta: { stop_reason: step.calls ? 'tool_use' : 'end_turn' }, usage: { output_tokens: 20 } });
        ev({ type: 'message_stop' });
      } else if (fmt === 'responses') {
        if (step.think) ev({ type: 'response.output_item.done', item: { type: 'reasoning', id: 'rs_1', encrypted_content: 'ENC-' + step.think, summary: [{ type: 'summary_text', text: step.think }] } });
        for (const w of (step.text || '').match(/.{1,5}/gs) || []) ev({ type: 'response.output_text.delta', delta: w });
        (step.calls || []).forEach((c, i) => ev({ type: 'response.output_item.done', item: { type: 'function_call', call_id: 'call_' + i, name: c.name, arguments: JSON.stringify(c.args) } }));
        ev({ type: 'response.completed', response: { output: [], usage: { input_tokens: 1000, output_tokens: 100, input_tokens_details: { cached_tokens: 600 }, output_tokens_details: { reasoning_tokens: 40 } } } });
      } else if (fmt === 'gemini') {
        ev({ candidates: [{ content: { role: 'model', parts: [{ text: step.text || 'ок' }] }, finishReason: 'STOP' }], usageMetadata: { promptTokenCount: 50, candidatesTokenCount: 5, thoughtsTokenCount: 7 } });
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
    json(404, { error: { message: 'Not found.', type: 'invalid_request_error' } });
  });
  await new Promise(ok => srv.listen(0, '127.0.0.1', ok));
  url = 'http://127.0.0.1:' + srv.address().port;
  const env = { PERSONALCOMPUTER_TR_URL: url };
  Object.assign(process.env, env);
  m = await startPersonalComputer(env);
});
after(async () => { await m?.stop(); srv?.close(); });

const logOf = evs => evs.flatMap(e => e.ev === 'log' ? [e.d] : e.ev === 'snap' ? e.d.log : []);
async function withKey(c, model = 'anthropic/claude-sonnet-5.5', o = {}) {
  const r = await c.json('/api/settings', { base: TB, key: 'TOKENROUTER_API_KEY=' + KEY, model, ...o }, 'PUT');
  assert.equal(r.status, 200, JSON.stringify(r.j));
  return r.j;
}
const outcome = (evs, text, want) => { const L = logOf(evs), i = L.findLastIndex(e => e.kind === 'user' && e.text === text); return i < 0 ? null : L.slice(i + 1).find(e => e.kind === 'error' || (e.kind === 'assistant' && e.text && (!want || e.text === want))); };
async function say(c, text, script, want) {
  S.req.length = 0; S.script = script;
  const done = c.events(evs => !!outcome(evs, text, want), 30000);
  assert.equal((await c.json('/api/chat', { text })).status, 200);
  return outcome(await done, text, want);
}
const msg = t => [{ role: 'user', content: t }];

test('разбор: адрес, ключ, каталог (форматы, цены, умения), стоимость, ошибки New API', async () => {
  assert.ok(T.isTokenRouter(TB) && T.isTokenRouter('https://api.tokenrouter.com') && T.isTokenRouter('https://tokenrouter.com/') && !T.isTokenRouter('https://tokenrouter.com.evil.io/v1') && !T.isTokenRouter('https://api.openai.com/v1'));
  assert.equal(T.parseKey(KEY), KEY);
  assert.equal(T.parseKey('export TOKENROUTER_API_KEY=' + KEY), KEY);
  assert.equal(T.parseKey('ANTHROPIC_AUTH_TOKEN="' + KEY + '"'), KEY);
  assert.equal(T.parseKey('Bearer ' + KEY), KEY);
  assert.throws(() => T.parseKey('просто текст'), /не API-ключ TokenRouter/);
  /* открытый каталог: только текстовые модели, без картинок, видео и эмбеддингов */
  const pub = await T.models('', { force: true });
  assert.equal(pub.live, false);
  const ids = pub.list.map(x => x.id);
  assert.ok(ids.includes('anthropic/claude-sonnet-5.5') && ids.includes('z-ai/glm-5.3-flash-free'));
  assert.ok(!ids.some(x => /gpt-image|seedance|embedding/.test(x)), ids.join());
  const by = Object.fromEntries(pub.list.map(x => [x.id, x]));
  /* родной формат каждой модели */
  assert.equal(by['anthropic/claude-sonnet-5.5'].proto, 'messages');
  assert.equal(by['openai/gpt-6.1-sol'].proto, 'responses');
  assert.deepEqual(by['openai/gpt-6.1-sol'].protos, ['responses', 'chat']);
  assert.equal(by['google/gemini-3.8-flash'].proto, 'gemini');
  assert.equal(by['deepseek/deepseek-v4.1-flash'].proto, 'chat');
  /* цены: model_ratio × 2 за 1 млн, ответ × completion_ratio, кэш × cache_ratio; цена за запрос; бесплатные */
  assert.deepEqual(by['anthropic/claude-sonnet-5.5'].price, { in: 3, out: 15, cache: 0.3, cw: 3.75 });
  assert.deepEqual(by['qwen/qwen-4-max'].price, { req: 0.02 });
  assert.equal(by['z-ai/glm-5.3-flash-free'].free, true);
  assert.equal(by['anthropic/claude-sonnet-5.5'].by, 'Anthropic');
  /* многоуровневые цены (ключ с лишней кавычкой) */
  const g = by['openai/gpt-6.1-sol'];
  assert.ok(g.tiers, 'уровни цен разобраны');
  assert.equal(T.priceAt(g, 1000).in, 1.25);
  assert.equal(T.priceAt(g, 300000).in, 2.5);
  /* стоимость шага: обычный вход, чтение и запись кэша, ответ */
  const cs = T.costOf(by['anthropic/claude-sonnet-5.5'], { in: 1000, out: 20, hit: 800, cw: 100 });
  assert.ok(Math.abs(cs.usd - (100 * 3 + 800 * 0.3 + 100 * 3.75 + 20 * 15) / 1e6) < 1e-12, String(cs.usd));
  assert.ok(Math.abs(cs.saved - 800 * 2.7 / 1e6) < 1e-12);
  assert.deepEqual(T.costOf(by['qwen/qwen-4-max'], { in: 5, out: 5 }), { usd: 0.02, saved: 0 });
  /* размышление: у каждого семейства своё */
  assert.equal(by['google/gemini-3.8-flash'].must, true);
  assert.equal(by['deepseek/deepseek-v4.1-flash'].off, 'thinking');
  assert.equal(by['deepseek/deepseek-v4.1-flash'].rf, 'reasoning_content');
  assert.ok(by['anthropic/claude-sonnet-5.5'].efforts.includes('max'));
  /* ошибки New API → по-человечески, без request id в тексте (он — в подробностях) */
  const au = T.fail(401, NA('Invalid token'));
  assert.ok(au.auth); assert.match(au.human, /не принял API-ключ/); assert.doesNotMatch(au.human, /request id/); assert.match(au.detail, /20261215ABCDEF/);
  assert.ok(T.fail(401, NA('token has expired')).auth);
  assert.match(T.fail(401, NA('token has expired')).human, /истёк/);
  const kq = T.fail(403, NA('token quota is not enough, token remain quota: ＄0.01, need quota: ＄0.5'));
  assert.ok(kq.quota); assert.match(kq.human, /лимит расходов/);
  const cr = T.fail(403, NA('user quota is not enough', 'new_api_error', 'insufficient_user_quota'), '', 'openai/gpt-6.1-sol');
  assert.ok(cr.credits && !cr.pre); assert.match(cr.human, /Пополни баланс/);
  assert.ok(T.fail(403, NA('pre_consume_token_quota_failed: 预扣费额度失败')).pre);
  assert.ok(T.fail(503, NA('当前分组 default 下对于模型 x 无可用渠道', 'new_api_error', 'model_not_found')).chan);
  assert.ok(T.fail(404, { error: { message: 'Not found.', type: 'invalid_request_error' } }).endpoint);
  assert.ok(T.fail(400, { error: { message: 'prompt is too long: 300000 tokens > 200000 maximum' } }).long);
  assert.ok(T.fail(400, { type: 'error', error: { type: 'invalid_request_error', message: 'messages.1.content.0: Invalid `signature` in `thinking` block' } }).sig);
  assert.equal(T.fail(400, { error: { message: 'tools.2.custom.input_schema: JSON schema is invalid' } }).badTool, 2);
  assert.ok(T.fail(400, { error: { message: 'Unrecognized request argument supplied: prompt_cache_key' } }).extra);
  const rl = T.fail(429, NA('当前分组上游负载已饱和，请稍后再试'), '', '', new Headers({ 'retry-after': '3' }));
  assert.ok(rl.retry); assert.equal(rl.waitMs, 3000);
  assert.ok(T.fail(502, NA('bad gateway')).retry);
  /* поставщик за шлюзом ответил ошибкой (как в живом TokenRouter) — временно: ждём и повторяем, текст без «пробую снова» */
  const up = T.fail(503, { error: { message: 'Service temporarily unavailable. Please try again later. (request id: 2026121519491535)', type: 'bad_response_status_code', code: 'bad_response_status_code' } }, '', 'anthropic/claude-sonnet-5.5');
  assert.ok(up.retry && up.wait); assert.match(up.human, /Поставщик модели «anthropic\/claude-sonnet-5.5» за TokenRouter временно недоступен \(HTTP 503\)/);
  assert.doesNotMatch(up.human, /пробую снова/); assert.match(up.why, /временно недоступен/);
});

test('API-ключ в настройках: без ключа — открытый каталог; неверный ключ; модели ключа, расход и остаток', async () => {
  const c = await registered(m, 'tr1');
  /* без ключа — каталог с ценами и просьба вставить ключ */
  let r = await c.json('/api/models', { base: TB });
  assert.equal(r.status, 200, JSON.stringify(r.j));
  assert.ok(r.j.needKey); assert.equal(r.j.live, false);
  assert.ok(r.j.models.includes('anthropic/claude-sonnet-5.5'));
  assert.equal(r.j.def, 'anthropic/claude-sonnet-5.5');
  /* не ключ — 400 */
  r = await c.json('/api/settings', { base: TB, key: 'просто текст' }, 'PUT');
  assert.equal(r.status, 400);
  assert.match(r.j.error, /не API-ключ TokenRouter/);
  /* чужой ключ */
  r = await c.json('/api/models', { base: TB, key: 'sk-wrong0123456789abcdef' });
  assert.equal(r.status, 401);
  assert.match(r.j.error, /не принял/);
  /* адрес без /v1 (как для Claude Code) — тот же провайдер */
  const st = await withKey(c, 'anthropic/claude-sonnet-5.5');
  assert.ok(st.provs.find(p => p.base === TB)?.hasKey);
  assert.ok(!JSON.stringify(st).includes(KEY), 'ключ наружу не отдаётся');
  r = await c.json('/api/models', { base: 'https://api.tokenrouter.com' });
  assert.equal(r.status, 200, JSON.stringify(r.j));
  assert.equal(r.j.live, true); assert.ok(!r.j.needKey);
  assert.ok(!r.j.models.includes('openai/gpt-image-2'));
  assert.deepEqual(r.j.usage && [r.j.usage.used, r.j.usage.left, r.j.usage.unlimited], [0.5, 4, false]);
  const cl = r.j.info.find(x => x.id === 'anthropic/claude-sonnet-5.5');
  assert.equal(cl.proto, 'messages'); assert.equal(cl.img, true); assert.ok(cl.ctx > 0);
});

test('чат с Claude (Messages): заголовки, размышления с подписями, кэш промпта, стоимость в сводке', async () => {
  const c = await registered(m, 'tr2');
  await withKey(c, 'anthropic/claude-sonnet-5.5', { think: true, effort: 'high' });
  await c.json('/api/models', { base: TB });
  const o = await say(c, 'проверь сервер', [
    { think: 'Посмотрю.', text: 'Сейчас проверю.', calls: [{ name: 'run_command', args: { action: 'Смотрю', command: 'echo привет' } }] },
    { text: 'Всё хорошо ^_^' },
  ], 'Всё хорошо ^_^');
  assert.equal(o.kind, 'assistant', o.text);
  const [a, b] = S.req.filter(x => x.p === '/v1/messages');
  assert.ok(a && b, S.req.map(x => x.p).join());
  assert.equal(a.body.model, 'anthropic/claude-sonnet-5.5');
  assert.equal(a.h.authorization, 'Bearer ' + KEY);
  assert.equal(a.h['anthropic-version'], '2023-06-01');
  assert.equal(a.h['x-api-key'], undefined, 'ключ — только заголовком Authorization');
  assert.match(a.h['user-agent'], /^PersonalComputer\//);
  assert.deepEqual(a.body.thinking, { type: 'adaptive' });
  assert.deepEqual(a.body.output_config, { effort: 'high' });
  assert.equal(a.body.stream, true);
  assert.deepEqual(a.body.system[0].cache_control, { type: 'ephemeral' });
  assert.ok(a.body.max_tokens > 0 && a.body.max_tokens <= 64000);
  const asst = b.body.messages.find(x => x.role === 'assistant');
  assert.deepEqual(asst.content[0], { type: 'thinking', thinking: 'Посмотрю.', signature: 'SIG-9' }, 'подписанное размышление — в цепочке инструментов');
  assert.equal(asst.content.at(-1).type, 'tool_use');
  /* сводка: стоимость шагов и карточка ключа */
  const ins = await c.json('/api/chat/insight', undefined, 'GET');
  assert.equal(ins.status, 200, JSON.stringify(ins.j));
  const d = ins.j;
  assert.equal(d.tot.calls, 2);
  assert.equal(d.tot.hit, 1600, 'чтение кэша — из usage');
  assert.ok(d.tot.usd > 0, 'стоимость посчитана: ' + JSON.stringify(d.tot));
  assert.equal(d.quota?.kind, 'tr');
  assert.equal(d.quota.price.in, 3);
});

test('GPT (Responses): зашифрованные размышления между шагами, prompt_cache_key; DeepSeek (Chat): thinking и reasoning_content', async () => {
  const c = await registered(m, 'tr3');
  await withKey(c, 'openai/gpt-6.1-sol', { think: true, effort: 'medium' });
  await c.json('/api/models', { base: TB });
  let o = await say(c, 'раз', [{ think: 'план', calls: [{ name: 'run_command', args: { action: 'x', command: 'echo 1' } }] }, { text: 'Готово один' }], 'Готово один');
  assert.equal(o.kind, 'assistant', o.text);
  let q = S.req.filter(x => x.p === '/v1/responses');
  assert.equal(q.length, 2, S.req.map(x => x.p).join());
  assert.deepEqual(q[0].body.reasoning, { effort: 'medium', summary: 'auto' });
  assert.match(q[0].body.prompt_cache_key, /^pc-[0-9a-f]{32}$/);
  assert.equal(q[0].body.prompt_cache_key, q[1].body.prompt_cache_key, 'один ключ кэша на чат');
  assert.equal(q[1].body.input.find(x => x.type === 'reasoning').encrypted_content, 'ENC-план');
  assert.ok(q[1].body.input.some(x => x.type === 'function_call_output'));
  await c.json('/api/settings', { base: TB, model: 'deepseek/deepseek-v4.1-flash', think: true, effort: 'high' }, 'PUT');
  o = await say(c, 'два', [{ think: 'хм', text: 'Смотрю.', calls: [{ name: 'run_command', args: { action: 'x', command: 'echo 2' } }] }, { text: 'Готово два' }], 'Готово два');
  assert.equal(o.kind, 'assistant', o.text);
  q = S.req.filter(x => x.p === '/v1/chat/completions');
  assert.equal(q[0].body.model, 'deepseek/deepseek-v4.1-flash');
  assert.deepEqual(q[0].body.thinking, { type: 'enabled' });
  assert.ok(q[0].body.max_tokens > 0, 'потолок ответа — max_tokens');
  const as = q[1].body.messages.filter(x => x.role === 'assistant');
  assert.equal(as.at(-1).reasoning_content, 'хм', 'reasoning_content — той же модели');
  assert.equal(as[0].reasoning_content, undefined, 'размышления другой модели (GPT) — не уходят');
});

test('Gemini (generateContent): путь /v1beta, Bearer; формат не принят — следующий из набора модели', async () => {
  S.script = [{ text: 'привет от Gemini' }];
  S.req.length = 0;
  let r = await T.turn({ key: KEY, model: 'google/gemini-3.8-flash', msgs: msg('привет'), think: true, effort: 'low', conv: 'g1' });
  assert.equal(r.text, 'привет от Gemini');
  const g = S.req.at(-1);
  assert.equal(g.p, '/v1beta/models/google/gemini-3.8-flash:streamGenerateContent');
  assert.equal(g.qs, '?alt=sse');
  assert.equal(g.h.authorization, 'Bearer ' + KEY);
  assert.equal(g.h['x-goog-api-key'], undefined);
  assert.equal(g.body.generationConfig.thinkingConfig.thinkingLevel, 'low');
  assert.deepEqual(r.use, { in: 50, out: 12, rs: 7, hit: 0, ck: 0 });
  assert.ok(r.usd > 0);
  /* GPT: шлюз не принимает Responses — повтор через Chat Completions, и дальше сразу им */
  S.only = 'chat'; S.req.length = 0; S.script = [{ text: 'через chat' }, { text: 'опять chat' }];
  try {
    r = await T.turn({ key: KEY, model: 'openai/gpt-6.1-sol', msgs: msg('x'), think: false, effort: '', conv: 'g2' });
    assert.equal(r.text, 'через chat');
    assert.deepEqual(S.req.map(x => x.p), ['/v1/responses', '/v1/chat/completions']);
    assert.ok(S.req[1].body.max_completion_tokens > 0, 'у GPT — max_completion_tokens');
    assert.equal(S.req[1].body.max_tokens, undefined);
    S.req.length = 0;
    r = await T.turn({ key: KEY, model: 'openai/gpt-6.1-sol', msgs: msg('y'), think: false, effort: '', conv: 'g2' });
    assert.equal(r.text, 'опять chat');
    assert.deepEqual(S.req.map(x => x.p), ['/v1/chat/completions'], 'сработавший формат запомнен');
  } finally { S.only = null; }
});

test('ошибки: не хватает на резерв — меньший потолок; 429 — ждём retry-after; баланс и ключ — сразу', async () => {
  /* резерв под потолок ответа не прошёл — повтор с потолком поменьше */
  S.req.length = 0;
  S.script = [{ err: NA('pre_consume_token_quota_failed: user quota is not enough'), status: 403 }, { text: 'хватило' }];
  let r = await T.turn({ key: KEY, model: 'anthropic/claude-sonnet-5.5', msgs: msg('x'), think: true, effort: 'high', conv: 'e1' });
  assert.equal(r.text, 'хватило');
  assert.ok(S.req[0].body.max_tokens > 8192 && S.req[1].body.max_tokens === 8192, S.req.map(x => x.body.max_tokens).join());
  /* перегрузка: ждём, сколько сказал шлюз, и повторяем */
  S.req.length = 0;
  S.script = [{ err: NA('concurrency limit exceeded'), status: 429, h: { 'retry-after': '1' } }, { text: 'дождался' }];
  const t0 = Date.now();
  r = await T.turn({ key: KEY, model: 'deepseek/deepseek-v4.1-flash', msgs: msg('x'), think: false, effort: '', conv: 'e2' });
  assert.equal(r.text, 'дождался');
  assert.ok(Date.now() - t0 >= 1000, 'retry-after соблюдён');
  /* баланс кончился — сразу и по-человечески */
  S.req.length = 0;
  S.script = [{ err: NA('user quota is not enough', 'new_api_error', 'insufficient_user_quota'), status: 403 }];
  await assert.rejects(T.turn({ key: KEY, model: 'deepseek/deepseek-v4.1-flash', msgs: msg('x'), conv: 'e3' }), e => e.credits && /Пополни баланс/.test(e.human));
  assert.equal(S.req.length, 1, 'без бесполезных повторов');
  /* ключ не принят */
  await assert.rejects(T.turn({ key: 'sk-wrong0000000000000000', model: 'deepseek/deepseek-v4.1-flash', msgs: msg('x'), conv: 'e4' }), e => e.auth === true);
  /* настройка размышления не принята — повтор без неё */
  S.req.length = 0;
  S.script = [{ err: { error: { message: 'Unrecognized request argument supplied: thinking', type: 'invalid_request_error' } }, status: 400 }, { text: 'без настройки' }];
  r = await T.turn({ key: KEY, model: 'deepseek/deepseek-v4.1-flash', msgs: msg('x'), think: true, effort: 'high', conv: 'e5' });
  assert.equal(r.text, 'без настройки');
  assert.ok(S.req[0].body.thinking && !S.req[1].body.thinking);
});

test('чат: ключ отозвали — так и говорим, без повторов; API для других проектов; «Отключить»', async () => {
  const c = await registered(m, 'tr4');
  await withKey(c, 'deepseek/deepseek-v4.1-flash');
  await c.json('/api/models', { base: TB });
  /* /v1 для других проектов — через TokenRouter */
  const k = await c.json('/api/keys', { name: 'бот' });
  assert.equal(k.status, 200, JSON.stringify(k.j));
  S.req.length = 0; S.script = [{ text: 'привет от TokenRouter' }];
  const v = await fetch(m.base + '/v1/chat/completions', { method: 'POST', headers: { authorization: 'Bearer ' + k.j.key, 'content-type': 'application/json' },
    body: JSON.stringify({ model: 'tokenrouter/deepseek/deepseek-v4.1-flash', messages: [{ role: 'user', content: 'привет' }] }) });
  const vj = await v.json();
  assert.equal(v.status, 200, JSON.stringify(vj));
  assert.match(JSON.stringify(vj), /привет от TokenRouter/);
  assert.equal(S.req[0].p, '/v1/chat/completions');
  assert.equal(S.req[0].body.model, 'deepseek/deepseek-v4.1-flash');
  assert.equal(S.req[0].h.authorization, 'Bearer ' + KEY);
  /* эмбеддинги — прямо в TokenRouter, тело как есть */
  S.req.length = 0;
  const e = await fetch(m.base + '/v1/embeddings', { method: 'POST', headers: { authorization: 'Bearer ' + k.j.key, 'content-type': 'application/json' },
    body: JSON.stringify({ model: 'tokenrouter/openai/text-embedding-4-large', input: 'привет', dimensions: 3 }) });
  const ej = await e.json();
  assert.equal(e.status, 200, JSON.stringify(ej));
  assert.deepEqual(ej.data[0].embedding, [0.1, 0.2, 0.3]);
  assert.equal(S.req[0].p, '/v1/embeddings');
  assert.deepEqual(S.req[0].body, { model: 'openai/text-embedding-4-large', input: 'привет', dimensions: 3 });
  assert.equal(S.req[0].h.authorization, 'Bearer ' + KEY);
  S.valid.delete(KEY);
  try {
    const o = await say(c, 'три', [{ text: 'не дойдёт' }]);
    assert.equal(o.kind, 'error');
    assert.match(o.text, /не принял API-ключ/);
    assert.equal(S.req.length, 1, 'ключ не принят — без повторов');
  } finally { S.valid.add(KEY); }
  let r = await c.json('/api/settings', { forget: TB }, 'PUT');
  assert.equal(r.status, 200);
  r = await c.json('/api/models', { base: TB });
  assert.equal(r.status, 200);
  assert.ok(r.j.needKey, 'ключ забыт — снова открытый каталог');
});

test('503 «Service temporarily unavailable» (bad_response_status_code): не застреваем — ждём, пишем в журнал и продолжаем', async () => {
  const c = await registered(m, 'tr5');
  await withKey(c, 'deepseek/deepseek-v4.1-flash');
  await c.json('/api/models', { base: TB });
  const down = { err: { error: { message: 'Service temporarily unavailable. Please try again later. (request id: 20261215X)', type: 'bad_response_status_code', param: '', code: 'bad_response_status_code' } }, status: 503 };
  S.req.length = 0; S.script = [down, down, { text: 'Продолжаю работу' }];
  const done = c.events(evs => logOf(evs).some(e => e.kind === 'assistant' && e.text === 'Продолжаю работу') || logOf(evs).some(e => e.kind === 'error'), 40000);
  assert.equal((await c.json('/api/chat', { text: 'Продолжай' })).status, 200);
  const L = logOf(await done);
  assert.ok(!L.some(e => e.kind === 'error'), 'без карточки ошибки: ' + JSON.stringify(L.filter(e => e.kind === 'error')));
  assert.ok(L.some(e => e.kind === 'assistant' && e.text === 'Продолжаю работу'));
  const notes = L.filter(e => e.kind === 'note' && /TokenRouter/.test(e.text));
  assert.equal(notes.length, 1, 'одна заметка, а не на каждую попытку');
  assert.match(notes[0].text, /временно недоступен \(HTTP 503\) — жду и повторяю/);
  assert.equal(S.req.length, 3);
});

test('сбой не проходит: честная ошибка — сколько ждали и что делать; та же модель через другой канал; «нет поставщика» — недолго', async () => {
  const saved = T.WAITS.splice(0, T.WAITS.length, 20, 20, 20, 20);
  try {
    await T.models(KEY, { force: true });
    const down = { err: { error: { message: 'Service temporarily unavailable.', type: 'bad_response_status_code', code: 'bad_response_status_code' } }, status: 503 };
    S.req.length = 0; S.script = Array(10).fill(down);
    const notes = [];
    await assert.rejects(T.turn({ key: KEY, model: 'deepseek/deepseek-v4.1-flash', msgs: msg('x'), conv: 'd1', onNote: t => notes.push(t) }), e => {
      assert.match(e.human, /временно недоступен \(HTTP 503\) — не прошло за 1 мин ожидания \(5 попыток\)/);
      assert.match(e.human, /та же модель через другой канал: deepseek\/deepseek-v4.1-flash-1214\)/);
      assert.ok(!e.retry); return true;
    });
    assert.equal(S.req.length, 5);
    assert.equal(notes.length, 1, notes.join(' | '));
    assert.match(notes[0], /жду и повторяю/);
    /* нет свободного поставщика: три попытки, не пять минут */
    S.req.length = 0; S.script = Array(10).fill({ err: NA('当前分组 default 下对于模型 x 无可用渠道', 'new_api_error', 'model_not_found'), status: 503 });
    await assert.rejects(T.turn({ key: KEY, model: 'deepseek/deepseek-v4.1-flash', msgs: msg('x'), conv: 'd2' }), /нет свободного поставщика/);
    assert.equal(S.req.length, 4);
    /* название чата — не дольше пары попыток */
    S.req.length = 0; S.script = Array(10).fill(down);
    await assert.rejects(T.ask({ key: KEY, model: 'deepseek/deepseek-v4.1-flash', prompt: 'x' }));
    assert.equal(S.req.length, 3);
  } finally { T.WAITS.splice(0, T.WAITS.length, ...saved); S.script = []; }
});
