/* Провайдер «Google (Gemini API)»: фальшивый generativelanguage.googleapis.com — models.list по ключу (x-goog-api-key),
   streamGenerateContent (SSE) с подписями размышлений, cachedContents, 429 с QuotaFailure и RetryInfo.
   Как настоящий Google, он отвечает 400, если вызов функции из прошлого ответа вернули без его подписи (thoughtSignature) */
import { test, after, before } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { startPersonalComputer, registered } from './helpers.js';
import * as GM from '../lib/gemini.js';

const KEY = 'AIza' + 'Sy' + 'b1c2d3e4f5'.repeat(3) + 'xyz', KEY2 = 'AIza' + 'Sy' + 'k9j8h7g6f5'.repeat(3) + 'zz2', KEY3 = 'AIza' + 'Sy' + 'q1w2e3r4t5'.repeat(3) + 'zz3', BAD = 'AIza' + 'Sy' + '0'.repeat(33);
const MODELS = [
  { name: 'models/gemini-4-hydrogen', displayName: 'Gemini 4 Hydrogen', inputTokenLimit: 1048576, outputTokenLimit: 65536, supportedGenerationMethods: ['generateContent', 'countTokens', 'createCachedContent'], thinking: true },
  { name: 'models/gemini-3.6-flash', displayName: 'Gemini 3.6 Flash', inputTokenLimit: 1048576, outputTokenLimit: 65536, supportedGenerationMethods: ['generateContent', 'countTokens', 'createCachedContent'], thinking: true },
  { name: 'models/gemini-3.1-flash-lite', displayName: 'Gemini 3.1 Flash-Lite', inputTokenLimit: 1048576, outputTokenLimit: 65536, supportedGenerationMethods: ['generateContent'], thinking: true },
  { name: 'models/gemini-2.5-flash-lite', displayName: 'Gemini 2.5 Flash-Lite', inputTokenLimit: 1048576, outputTokenLimit: 65536, supportedGenerationMethods: ['generateContent'], thinking: true },
  { name: 'models/gemini-embedding-002', displayName: 'Gemini Embedding', supportedGenerationMethods: ['embedContent'] },
  { name: 'models/gemini-3.6-flash-tts', displayName: 'TTS', supportedGenerationMethods: ['generateContent'] },
];
let m, srv, base;
const gen = [], caches = [], cacheOps = [];
let script = [];
/* подписи, которые выдал «Google»: id вызова → подпись (обязана вернуться с тем же вызовом) */
const sigs = new Map();

before(async () => {
  srv = http.createServer(async (q, s) => {
    let b = ''; for await (const c of q) b += c;
    const json = (st, j) => { s.writeHead(st, { 'content-type': 'application/json' }); s.end(JSON.stringify(j)); };
    const key = q.headers['x-goog-api-key'];
    if (key !== KEY && key !== KEY2 && key !== KEY3) return json(400, { error: { code: 400, message: 'API key not valid. Please pass a valid API key.', status: 'INVALID_ARGUMENT', details: [{ '@type': 'type.googleapis.com/google.rpc.ErrorInfo', reason: 'API_KEY_INVALID', domain: 'googleapis.com' }] } });
    const u = new URL(q.url, 'http://x');
    assert.ok(u.pathname.startsWith('/v1beta/'), 'всё — в v1beta: ' + u.pathname);
    u.pathname = u.pathname.slice(7);
    if (q.method === 'GET' && u.pathname === '/models') return json(200, { models: MODELS });
    if (u.pathname === '/cachedContents' && q.method === 'POST') {
      const body = JSON.parse(b); caches.push(body);
      return json(200, { name: 'cachedContents/c' + caches.length, model: body.model, expireTime: new Date(Date.now() + 600e3).toISOString(), usageMetadata: { totalTokenCount: 6000 } });
    }
    if (u.pathname.startsWith('/cachedContents/')) { cacheOps.push(q.method + ' ' + u.pathname); return json(200, q.method === 'DELETE' ? {} : { name: u.pathname.slice(1), expireTime: new Date(Date.now() + 600e3).toISOString() }); }
    const mm = /^\/models\/([^:]+):(streamGenerateContent|generateContent)$/.exec(u.pathname);
    if (!mm) return json(404, { error: { code: 404, message: 'Not found', status: 'NOT_FOUND' } });
    const body = JSON.parse(b || '{}'), model = decodeURIComponent(mm[1]);
    /* название чата — короткий запрос без инструментов: в gen сценария не попадает */
    const title = !body.tools && !body.cachedContent && /назван|заголов|title/i.test(JSON.stringify(body.contents).slice(0, 4000)) && JSON.stringify(body).length < 6000;
    if (!title) gen.push({ model, body, key });
    /* как настоящий Google: вызов функции из истории — с той же подписью, что выдали */
    for (const c of body.contents || []) for (const p of c.parts || []) if (p.functionCall?.id && sigs.has(p.functionCall.id) && p.thoughtSignature !== sigs.get(p.functionCall.id))
      return json(400, { error: { code: 400, message: 'Function call is missing a thought_signature in functionCall parts.', status: 'INVALID_ARGUMENT' } });
    const step = title ? { text: 'Тестовый чат' } : script.shift() || { text: 'конец' };
    if (step.err) return json(step.err, step.j || { error: { code: step.err, message: 'x', status: 'INTERNAL' } });
    s.writeHead(200, { 'content-type': 'text/event-stream' });
    const ev = (parts, extra = {}) => s.write('data: ' + JSON.stringify({ candidates: [{ content: { role: 'model', parts }, index: 0, ...extra }], modelVersion: model, responseId: 'r1' }) + '\n\r\n');
    if (step.think) ev([{ text: step.think, thought: true }]);
    if (step.text) for (const w of step.text.match(/.{1,7}/gs)) ev([{ text: w }]);
    (step.tools || []).forEach((t, i) => { const id = 'fc_' + (sigs.size + 1); const sg = i === 0 ? 'sig-' + id : undefined; if (sg) sigs.set(id, sg); ev([{ functionCall: { id, name: t.name, args: t.args }, ...(sg ? { thoughtSignature: sg } : {}) }]); });
    for (const p of step.parts || []) ev([p]);
    const last = { finishReason: step.finish || 'STOP', ...(step.grounding ? { groundingMetadata: step.grounding } : {}) };
    s.write('data: ' + JSON.stringify({ candidates: [{ content: { role: 'model', parts: step.sig ? [{ text: '', thoughtSignature: step.sig }] : [] }, index: 0, ...last }],
      usageMetadata: { promptTokenCount: 10000, cachedContentTokenCount: step.hit ?? 8000, candidatesTokenCount: 50, thoughtsTokenCount: 30, totalTokenCount: 10080 }, modelVersion: model }) + '\n\r\n');
    s.end();
  });
  await new Promise(ok => srv.listen(0, '127.0.0.1', ok));
  base = 'http://127.0.0.1:' + srv.address().port + '/v1beta';
  process.env.PERSONALCOMPUTER_GEMINI_URL = base;
  m = await startPersonalComputer({ PERSONALCOMPUTER_GEMINI_URL: base });
});
after(async () => { await m?.stop(); srv?.close(); });

const logOf = evs => evs.flatMap(e => e.ev === 'log' ? [e.d] : e.ev === 'snap' ? e.d.log : []);
const said = (evs, t) => logOf(evs).some(e => e.kind === 'assistant' && e.text.includes(t));
const ask = async (c, text, want, ms = 30000) => { const done = c.events(evs => said(evs, want) || logOf(evs).some(e => e.kind === 'error'), ms); assert.equal((await c.json('/api/chat', { text })).status, 200); return done; };

test('ключ, адрес, умения моделей, уровни размышления, сутки по тихоокеанскому времени', () => {
  assert.equal(GM.parseKey('Bearer ' + KEY), KEY);
  assert.equal(GM.parseKey('export GEMINI_API_KEY="' + KEY + '"'), KEY);
  assert.equal(GM.parseKey('# .env\nX=1\nGOOGLE_API_KEY=' + KEY + '\n'), KEY);
  assert.ok(GM.isGemini('https://generativelanguage.googleapis.com/v1beta') && GM.isGemini('https://generativelanguage.googleapis.com/v1beta/openai/'));
  assert.ok(!GM.isGemini('https://api.openai.com/v1') && !GM.isGemini('https://cloudcode-pa.googleapis.com'));
  const h = GM.caps('gemini-4-hydrogen'), f36 = GM.caps('gemini-3.6-flash'), l25 = GM.caps('gemini-2.5-flash-lite'), gemma = GM.caps('gemma-4-27b-it');
  assert.deepEqual(h.lv, ['low', 'medium', 'high', 'xhigh']);
  assert.equal(h.x, false, 'Gemini 4 явный кэш не умеет');
  assert.equal(f36.x, true); assert.ok(f36.lv.includes('minimal'));
  assert.deepEqual(GM.caps('gemini-3.9-flash').lv, ['low', 'medium', 'high'], 'незнакомая 3.8+ — без minimal');
  assert.equal(l25.off, true); assert.ok(l25.budget);
  assert.equal(gemma.tools, false); assert.equal(gemma.sys, false);
  /* полночь по Лос-Анджелесу: зимой — 08:00 UTC */
  const r = GM.ptReset(new Date('2026-12-15T10:00:00Z'));
  assert.equal(new Date(r).toISOString(), '2026-12-16T08:00:00.000Z');
  assert.equal(GM.ptDay(new Date('2026-12-15T07:59:00Z')), '2026-12-14');
  /* 429 → какой лимит, сколько, бесплатный ли тариф, сколько ждать */
  const q = GM.quotaOf({ error: { code: 429, status: 'RESOURCE_EXHAUSTED', message: 'Quota exceeded. Please retry in 7.5s.', details: [
    { '@type': 'type.googleapis.com/google.rpc.QuotaFailure', violations: [{ quotaMetric: 'generativelanguage.googleapis.com/generate_content_free_tier_requests', quotaId: 'GenerateRequestsPerMinutePerProjectPerModel-FreeTier', quotaDimensions: { model: 'gemini-4-hydrogen', location: 'global' }, quotaValue: '10' }] },
    { '@type': 'type.googleapis.com/google.rpc.RetryInfo', retryDelay: '7s' }] } });
  assert.deepEqual(q.v, [{ kind: 'rpm', lim: 10, free: true, model: 'gemini-4-hydrogen' }]);
  assert.equal(q.wait, 7000);
  assert.equal(GM.quotaOf({ error: { details: [{ violations: [{ quotaId: 'GenerateRequestsPerDayPerProjectPerModel-FreeTier', quotaValue: '250' }] }] } }).v[0].kind, 'rpd');
  assert.equal(GM.quotaOf({ error: { details: [{ violations: [{ quotaId: 'GenerateContentInputTokensPerModelPerMinute-FreeTier', quotaValue: '250000' }] }] } }).v[0].kind, 'tpm');
  /* настройки провайдера: только известное и только отличия от умолчаний */
  assert.deepEqual(GM.saveOpts({ search: true, url: 'yes', cache: 'explicit', tier: 'turbo', media: 'low', safety: 'off', lim: { 'gemini-4-hydrogen': { rpm: '15', tpm: -5, rpd: 1e12 }, 'bad model!': { rpm: 5 } }, junk: 1 }),
    { search: true, cache: 'explicit', media: 'low', safety: 'off', lim: { 'gemini-4-hydrogen': { rpm: 15 } } });
  /* деньги: кэш у Gemini 4 — 5% цены входа, скидка видна отдельно */
  const c = GM.costOf({ in: 10000, out: 100, hit: 8000 }, GM.caps('gemini-4-hydrogen'));
  assert.ok(Math.abs(c.usd - (2000 * 1.5 + 8000 * 0.075 + 100 * 7.5) / 1e6) < 1e-9, JSON.stringify(c));
  assert.ok(c.saved > 0);
  assert.ok(GM.costOf({ in: 1e6, out: 0, hit: 0 }, GM.caps('gemini-4-hydrogen'), { tier: 'flex' }).usd < GM.costOf({ in: 1e6, out: 0, hit: 0 }, GM.caps('gemini-4-hydrogen')).usd);
});

test('тело запроса: инструкция, функции, встроенные инструменты Google, уровень размышления, без temperature', () => {
  const tools = [{ type: 'function', function: { name: 'run_command', description: 'Выполнить', parameters: { type: 'object', properties: { command: { type: 'string' } }, required: ['command'], additionalProperties: false } } }];
  let B = GM.build({ sys: 'Ты агент', msgs: [{ role: 'user', content: 'привет' }], tools, model: 'gemini-4-hydrogen', effort: 'xhigh', opts: { search: true, code: true } });
  assert.deepEqual(B.body.systemInstruction, { parts: [{ text: 'Ты агент' }] });
  assert.equal(B.body.tools[0].functionDeclarations[0].name, 'run_command');
  assert.ok(B.body.tools.some(t => t.googleSearch) && B.body.tools.some(t => t.codeExecution));
  assert.deepEqual(B.body.toolConfig, { includeServerSideToolInvocations: true });
  assert.equal(B.body.generationConfig.thinkingConfig.thinkingLevel, 'XHIGH');
  assert.equal(B.body.generationConfig.thinkingConfig.includeThoughts, true);
  for (const k of ['temperature', 'topP', 'topK']) assert.equal(B.body.generationConfig[k], undefined);
  /* minimal у Gemini 4 нет — ближайший доступный */
  B = GM.build({ msgs: [{ role: 'user', content: 'x' }], model: 'gemini-4-hydrogen', effort: 'minimal' });
  assert.equal(B.body.generationConfig.thinkingConfig.thinkingLevel, 'LOW');
  /* 2.5: бюджет; выключили размышление — 0 */
  B = GM.build({ msgs: [{ role: 'user', content: 'x' }], model: 'gemini-2.5-flash-lite', think: false });
  assert.equal(B.body.generationConfig.thinkingConfig.thinkingBudget, 0);
  /* скорость и фильтры */
  B = GM.build({ msgs: [{ role: 'user', content: 'x' }], model: 'gemini-3.6-flash', opts: { tier: 'flex', safety: 'off', media: 'low' } });
  assert.equal(B.body.serviceTier, 'flex');
  assert.ok(B.body.safetySettings.every(x => x.threshold === 'OFF'));
  assert.equal(B.body.generationConfig.mediaResolution, 'MEDIA_RESOLUTION_LOW');
  /* прошлый ответ модели (m.gm) уходит как был — с подписями и мыслями; результат инструмента — с id вызова */
  const raw = [{ text: 'думаю', thought: true, thoughtSignature: 'S0' }, { functionCall: { id: 'g1', name: 'run_command', args: { command: 'ls' } }, thoughtSignature: 'S1' }];
  B = GM.build({ msgs: [{ role: 'user', content: 'x' }, { role: 'assistant', content: null, tool_calls: [{ id: 'call_a', type: 'function', function: { name: 'run_command', arguments: '{"command":"ls"}' } }], gm: { p: raw, ids: ['call_a'] } },
    { role: 'tool', tool_call_id: 'call_a', content: 'a.txt' }], tools, model: 'gemini-4-hydrogen' });
  assert.deepEqual(B.body.contents[1], { role: 'model', parts: raw });
  const fr = B.body.contents[2].parts[0].functionResponse;
  assert.equal(fr.id, 'g1'); assert.equal(fr.name, 'run_command');
});

test('настройки: без ключа — известные модели; чужой ключ — понятная ошибка; свой — модели, цены, лимиты', async () => {
  const c = await registered(m, 'gm1');
  let r = await c.json('/api/models', { base });
  assert.equal(r.status, 200);
  assert.equal(r.j.needKey, true);
  assert.ok(r.j.models.includes('gemini-4-hydrogen'));
  r = await c.json('/api/models', { base, key: BAD });
  assert.equal(r.status, 401, JSON.stringify(r.j));
  assert.match(r.j.error, /Ключ Google не подошёл/);
  r = await c.json('/api/models', { base, key: 'GEMINI_API_KEY=' + KEY });
  assert.equal(r.status, 200, JSON.stringify(r.j));
  assert.ok(!r.j.models.includes('gemini-embedding-002') && !r.j.models.includes('gemini-3.6-flash-tts'), 'без embeddings и озвучки: ' + r.j.models);
  assert.equal(r.j.def, 'gemini-4-hydrogen');
  const h = r.j.info.find(x => x.id === 'gemini-4-hydrogen');
  assert.equal(h.free, true); assert.equal(h.ctx, 1048576); assert.ok(h.price.in > 0);
  assert.ok(r.j.ptReset > Date.now());
  /* ключ — без «Bearer», уровень Google и настройки провайдера сохраняются; чужие поля не проходят */
  r = await c.json('/api/settings', { base, key: 'Bearer ' + KEY, model: 'gemini-4-hydrogen', think: true, effort: 'xhigh', gm: { search: true, tier: 'priority', lim: { 'gemini-4-hydrogen': { rpm: 12 } }, evil: '<x>' } }, 'PUT');
  assert.equal(r.status, 200, JSON.stringify(r.j));
  const p = r.j.provs.find(x => x.base === base);
  assert.deepEqual(p.gm, { search: true, tier: 'priority', lim: { 'gemini-4-hydrogen': { rpm: 12 } } });
  assert.equal(r.j.effort, 'xhigh');
  /* сохранили без gm (например, сменили модель) — настройки Google не теряются */
  r = await c.json('/api/settings', { model: 'gemini-3.6-flash' }, 'PUT');
  assert.deepEqual(r.j.provs.find(x => x.base === base).gm.tier, 'priority');
});

test('чат: подписи размышлений и вызовы — обратно как были, результат — с id вызова, кэш и цена — в итоге', async () => {
  const c = await registered(m, 'gm2');
  assert.equal((await c.json('/api/settings', { base, key: KEY, model: 'gemini-4-hydrogen', think: true, effort: 'high' }, 'PUT')).status, 200);
  gen.length = 0;
  script = [{ think: 'Сначала гляну сервер.', tools: [{ name: 'run_command', args: { action: 'Смотрю', command: 'echo привет' } }] }, { think: 'Вижу вывод.', text: 'Готово ^_^', sig: 'tail-sig' }];
  let evs = await ask(c, 'проверь сервер', 'Готово ^_^');
  assert.ok(!logOf(evs).some(e => e.kind === 'error'), JSON.stringify(logOf(evs).filter(e => e.kind === 'error')));
  const b0 = gen[0].body;
  assert.equal(gen[0].model, 'gemini-4-hydrogen');
  assert.match(b0.systemInstruction.parts[0].text, /\S/);
  assert.equal(b0.generationConfig.thinkingConfig.thinkingLevel, 'HIGH');
  assert.ok(b0.tools[0].functionDeclarations.some(f => f.name === 'run_command'));
  assert.equal(b0.toolConfig, undefined, 'без встроенных инструментов флаг не нужен');
  /* второй запрос: ответ модели — с мыслью и подписью у вызова; результат — functionResponse с тем же id */
  const turn = gen[1].body.contents.find(x => x.role === 'model');
  const fc = turn.parts.find(p => p.functionCall);
  assert.equal(fc.thoughtSignature, 'sig-' + fc.functionCall.id);
  const fr = gen[1].body.contents.flatMap(x => x.parts).find(p => p.functionResponse);
  assert.equal(fr.functionResponse.id, fc.functionCall.id);
  assert.match(JSON.stringify(fr.functionResponse.response), /привет/);
  /* следующее сообщение: вся история — с подписями (и подпись в конце ответа без вызова тоже) */
  script = [{ text: 'Ещё раз готово' }];
  await ask(c, 'и ещё', 'Ещё раз готово');
  const parts = gen[2].body.contents.filter(x => x.role === 'model').flatMap(x => x.parts);
  assert.ok(parts.some(p => p.thoughtSignature === 'tail-sig'), JSON.stringify(parts));
  /* итог: вход с кэшем (cachedContentTokenCount), стоимость */
  const ins = (await c.json('/api/chat/insight', undefined, 'GET')).j;
  assert.ok(ins.tot.hit >= 8000, JSON.stringify(ins.tot));
  assert.ok(ins.tot.usd > 0);
  assert.equal(ins.quota.kind, 'gm');
  assert.ok(ins.quota.day.used >= 3);
  assert.ok(ins.quota.reset || ins.quota.day.reset);
});

test('встроенные инструменты Google: флаг сервера, ход поиска — в журнал, источники — под ответом', async () => {
  const c = await registered(m, 'gm3');
  await c.json('/api/settings', { base, key: KEY, model: 'gemini-4-hydrogen', think: true, gm: { search: true, code: true } }, 'PUT');
  gen.length = 0;
  script = [{ parts: [{ toolCall: { toolType: 'GOOGLE_SEARCH_WEB', id: 'ts1', args: { queries: ['погода москва'] } }, thoughtSignature: 'srch' }, { toolResponse: { toolType: 'GOOGLE_SEARCH_WEB', id: 'ts1', response: {} } }],
    text: 'Сегодня солнечно', grounding: { webSearchQueries: ['погода москва'], groundingChunks: [{ web: { uri: 'https://example.org/w', title: 'Погода' } }] } }];
  const evs = await ask(c, 'какая погода', 'Сегодня солнечно');
  const b = gen[0].body;
  assert.ok(b.tools.some(t => t.googleSearch) && b.tools.some(t => t.codeExecution));
  assert.deepEqual(b.toolConfig, { includeServerSideToolInvocations: true });
  const ans = logOf(evs).find(e => e.kind === 'assistant' && e.text.includes('Сегодня солнечно'));
  assert.match(ans.text, /example\.org\/w/);
  /* следующий запрос: шаги поиска возвращаются Google как были */
  script = [{ text: 'ок' }];
  await ask(c, 'спасибо', 'ок');
  const p = gen[1].body.contents.filter(x => x.role === 'model').flatMap(x => x.parts);
  assert.ok(p.some(x => x.toolCall && x.thoughtSignature === 'srch') && p.some(x => x.toolResponse), JSON.stringify(p));
});

test('лимит в минуту (429) — ждёт и повторяет сам, потолок запоминается; лимит на сутки — понятная ошибка', async () => {
  const c = await registered(m, 'gm4');
  await c.json('/api/settings', { base, key: KEY, model: 'gemini-3.6-flash', think: true }, 'PUT');
  gen.length = 0;
  const q429 = (id, v, delay) => ({ err: 429, j: { error: { code: 429, status: 'RESOURCE_EXHAUSTED', message: 'You exceeded your current quota.', details: [
    { '@type': 'type.googleapis.com/google.rpc.QuotaFailure', violations: [{ quotaMetric: 'generativelanguage.googleapis.com/generate_content_free_tier_requests', quotaId: id, quotaDimensions: { model: 'gemini-3.6-flash' }, quotaValue: v }] },
    ...(delay ? [{ '@type': 'type.googleapis.com/google.rpc.RetryInfo', retryDelay: delay }] : [])] } } });
  script = [q429('GenerateRequestsPerMinutePerProjectPerModel-FreeTier', '15', '1s'), { text: 'Дождался' }];
  let evs = await ask(c, 'вопрос', 'Дождался');
  assert.equal(gen.length, 2);
  assert.ok(logOf(evs).some(x => x.kind === 'note' && /в минуту/i.test(x.text)), JSON.stringify(logOf(evs).filter(x => x.kind === 'note')));
  let r = await c.json('/api/models', { base });
  const L = r.j.limits.find(x => x.id === 'gemini-3.6-flash');
  assert.equal(L.rpm.lim, 15); assert.equal(L.rpm.src, 'google');
  assert.equal(r.j.tier, 'free');
  assert.equal(L.day.used, 1, '429 не засчитан: ' + JSON.stringify(L));

  script = [q429('GenerateRequestsPerDayPerProjectPerModel-FreeTier', '250')];
  const done = c.events(e => logOf(e).some(x => x.kind === 'error' && /сутки|сутк/i.test(x.text)), 30000);
  await c.json('/api/chat', { text: 'ещё вопрос' });
  const err = logOf(await done).find(x => x.kind === 'error' && /сутк/i.test(x.text));
  assert.match(err.text, /250/);
  r = await c.json('/api/models', { base });
  const L2 = r.j.limits.find(x => x.id === 'gemini-3.6-flash');
  assert.equal(L2.day.lim, 250);
  assert.ok(L2.stop > Date.now());
});

test('гарантированный кэш: начало разговора — в cachedContents, шаг — с cachedContent и без инструкции и инструментов', async () => {
  const c = await registered(m, 'gm5');
  await c.json('/api/settings', { base, key: KEY, model: 'gemini-3.6-flash', think: true, gm: { cache: 'explicit' } }, 'PUT');
  gen.length = 0; caches.length = 0;
  script = [{ tools: [{ name: 'run_command', args: { action: 'Смотрю', command: 'true' } }] }, { text: 'С кэшем', hit: 6000 }];
  const big = 'Длинное задание. '.repeat(1500);
  await ask(c, big, 'С кэшем');
  assert.equal(caches.length, 1, 'кэш создан один раз');
  assert.equal(caches[0].model, 'models/gemini-3.6-flash');
  assert.equal(caches[0].ttl, '600s');
  assert.ok(caches[0].systemInstruction && caches[0].tools);
  const b1 = gen[1].body;
  assert.equal(b1.cachedContent, 'cachedContents/c1');
  assert.equal(b1.systemInstruction, undefined);
  assert.equal(b1.tools, undefined);
  assert.equal(b1.toolConfig, undefined);
  assert.ok(b1.contents.length < gen[0].body.contents.length + 2, 'в запросе только хвост');
});

test('API /v1: google/модель — через Google, уровень размышления из reasoning_effort, подписи помнит шлюз', async () => {
  const c = await registered(m, 'gm6');
  await c.json('/api/settings', { base, key: KEY, model: 'gemini-4-hydrogen', think: true }, 'PUT');
  const key = (await c.json('/api/keys', { name: 'проект' })).j.key;
  const v1 = (p, body) => fetch(m.base + '/v1' + p, { method: body ? 'POST' : 'GET', headers: { authorization: 'Bearer ' + key, 'content-type': 'application/json' }, body: body && JSON.stringify(body) });
  const L = await (await v1('/models')).json();
  assert.ok(L.data.some(x => x.id === 'google/gemini-4-hydrogen'), JSON.stringify(L.data.map(x => x.id)));
  gen.length = 0;
  script = [{ tools: [{ name: 'get_weather', args: { city: 'Москва' } }] }];
  const tools = [{ type: 'function', function: { name: 'get_weather', parameters: { type: 'object', properties: { city: { type: 'string' } } } } }];
  let r = await v1('/chat/completions', { model: 'google/gemini-4-hydrogen', reasoning_effort: 'low', tools, messages: [{ role: 'user', content: 'Погода?' }] });
  assert.equal(r.status, 200);
  const j = await r.json();
  const call = j.choices[0].message.tool_calls[0];
  assert.equal(call.function.name, 'get_weather');
  assert.equal(gen[0].body.generationConfig.thinkingConfig.thinkingLevel, 'LOW');
  assert.ok(j.usage.prompt_tokens_details.cached_tokens > 0);
  /* клиент присылает историю без подписей — шлюз возвращает их Google сам */
  script = [{ text: 'Солнечно' }];
  r = await v1('/chat/completions', { model: 'google/gemini-4-hydrogen', reasoning_effort: 'low', tools, messages: [{ role: 'user', content: 'Погода?' }, j.choices[0].message, { role: 'tool', tool_call_id: call.id, content: '{"t":20}' }] });
  assert.equal(r.status, 200, await r.clone().text());
  assert.match((await r.json()).choices[0].message.content, /Солнечно/);
});

test('запасные ключи: в браузер — только хвост; основной упёрся в сутки — шаг идёт через запасной, дальше сразу через него', async () => {
  const c = await registered(m, 'gm7');
  let r = await c.json('/api/settings', { base, key: KEY, model: 'gemini-2.5-flash-lite', think: true, gmKeys: ['GEMINI_API_KEY=' + KEY2, 'мусор', KEY] }, 'PUT');
  assert.equal(r.status, 200, JSON.stringify(r.j));
  const p = r.j.provs.find(x => x.base === base);
  assert.deepEqual(p.keys.map(k => k.tail), [KEY2.slice(-4)], 'только запасной, без мусора и без основного');
  assert.ok(!JSON.stringify(r.j).includes(KEY2), 'сам ключ в браузер не уходит');
  /* сохранили без gmKeys — запасные на месте; список по id — тот же ключ */
  r = await c.json('/api/settings', { think: true }, 'PUT');
  assert.equal(r.j.provs.find(x => x.base === base).keys.length, 1);
  r = await c.json('/api/settings', { gmKeys: [p.keys[0].id] }, 'PUT');
  assert.equal(r.j.provs.find(x => x.base === base).keys[0].id, p.keys[0].id);

  gen.length = 0;
  const day = { err: 429, j: { error: { code: 429, status: 'RESOURCE_EXHAUSTED', message: 'You exceeded your current quota.', details: [
    { '@type': 'type.googleapis.com/google.rpc.QuotaFailure', violations: [{ quotaId: 'GenerateRequestsPerDayPerProjectPerModel-FreeTier', quotaDimensions: { model: 'gemini-2.5-flash-lite' }, quotaValue: '20' }] }] } } };
  script = [day, { text: 'Через запасной' }];
  const evs = await ask(c, 'вопрос', 'Через запасной');
  assert.deepEqual(gen.map(g => g.key), [KEY, KEY2]);
  assert.ok(logOf(evs).some(x => x.kind === 'note' && /дальше работаю через запасной ключ 1/.test(x.text)), JSON.stringify(logOf(evs).filter(x => x.kind === 'note')));
  /* основной исчерпал сутки — следующий шаг сразу через запасной, без лишнего 429 */
  script = [{ text: 'Снова запасной' }];
  await ask(c, 'ещё', 'Снова запасной');
  assert.equal(gen.at(-1).key, KEY2);
  assert.equal(gen.length, 3);
  /* проверка в настройках: оба ключа и что с ними */
  r = await c.json('/api/models', { base });
  assert.equal(r.j.keys.length, 2);
  assert.ok(r.j.keys[0].main && r.j.keys[0].limits.find(x => x.id === 'gemini-2.5-flash-lite').stop > Date.now());
  assert.ok(!r.j.keys[1].err && r.j.keys[1].limits.find(x => x.id === 'gemini-2.5-flash-lite').day.used >= 2);
  const ins = (await c.json('/api/chat/insight', undefined, 'GET')).j;
  assert.equal(ins.quota.keyNo, 1); assert.equal(ins.quota.keys, 2);
  /* убрали запасные — пусто */
  r = await c.json('/api/settings', { gmKeys: [] }, 'PUT');
  assert.equal(r.j.provs.find(x => x.base === base).keys, undefined);
});

test('запасные ключи по кругу: на ключе работаем до его лимита, одна заметка на переход, все исчерпаны — так и пишем', async () => {
  const c = await registered(m, 'gm8'), model = 'gemini-3.1-flash-lite';
  let r = await c.json('/api/settings', { base, key: KEY3, model, think: true, gmKeys: [KEY, KEY2] }, 'PUT');
  assert.equal(r.status, 200, JSON.stringify(r.j));
  const q = (id, extra = []) => ({ err: 429, j: { error: { code: 429, status: 'RESOURCE_EXHAUSTED', message: 'You exceeded your current quota.', details: [
    { '@type': 'type.googleapis.com/google.rpc.QuotaFailure', violations: [{ quotaId: id, quotaDimensions: { model }, quotaValue: '20' }] }, ...extra] } } });
  const day = q('GenerateRequestsPerDayPerProjectPerModel-FreeTier'), minute = q('GenerateRequestsPerMinutePerProjectPerModel-FreeTier', [{ '@type': 'type.googleapis.com/google.rpc.RetryInfo', retryDelay: '1s' }]);
  gen.length = 0;
  /* основной исчерпал сутки — на запасной 1, и дальше шаги идут через него */
  script = [day, { text: 'Раз' }]; await ask(c, 'один', 'Раз');
  script = [{ text: 'Два' }]; await ask(c, 'два', 'Два');
  script = [{ text: 'Три' }]; await ask(c, 'три', 'Три');
  assert.deepEqual(gen.map(g => g.key), [KEY3, KEY, KEY, KEY]);
  /* запасной 1 упёрся в минуту — на запасной 2; минута у первого прошла, но работаем на втором, пока он может */
  script = [minute, { text: 'Четыре' }]; await ask(c, 'четыре', 'Четыре');
  await new Promise(ok => setTimeout(ok, 1500));
  script = [{ text: 'Пять' }]; await ask(c, 'пять', 'Пять');
  assert.deepEqual(gen.slice(4).map(g => g.key), [KEY, KEY2, KEY2]);
  /* запасной 2 исчерпал сутки — по кругу: основной исчерпан, значит запасной 1 */
  script = [day, { text: 'Шесть' }]; await ask(c, 'шесть', 'Шесть');
  assert.deepEqual(gen.slice(7).map(g => g.key), [KEY2, KEY]);
  /* запасной 1 исчерпал сутки — больше ключей нет */
  script = [day]; await ask(c, 'семь', 'никогда');
  assert.equal(gen.at(-1).key, KEY);
  const log = (await c.events(e => e.some(x => x.ev === 'snap'))).find(e => e.ev === 'snap').d.log;
  const sw = log.filter(x => x.kind === 'note' && /Google: .*ключ/.test(x.text)).map(x => x.text);
  assert.deepEqual(sw, [
    'Google: основной ключ исчерпал лимит на сутки — дальше работаю через запасной ключ 1',
    'Google: запасной ключ 1 упёрся в лимит в минуту — дальше работаю через запасной ключ 2',
    'Google: запасной ключ 2 исчерпал лимит на сутки — дальше работаю через запасной ключ 1',
  ]);
  const err = log.filter(x => x.kind === 'error').at(-1);
  assert.match(err.text, /у всех ключей \(3\) закончился лимит на сутки/);
});
