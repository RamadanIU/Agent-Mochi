/* Сводка по долгому нажатию на компьютер: токены по шагам, из чего состоит окно, задачи → шаги → инструменты,
   размер окна модели (от провайдера или заданный самим пользователем) */
import { test, after, before } from 'node:test';
import assert from 'node:assert/strict';
import { fakeModel, startPersonalComputer, registered, sleep } from './helpers.js';
import { usageOf, splitMsgs, ctxWindow, noteCtx } from '../lib/agent.js';

test('usageOf: вход, выход, мысли и кэш у OpenAI, DeepSeek, Anthropic и Responses; нет сведений — null', () => {
  assert.deepEqual(usageOf({ prompt_tokens: 1000, completion_tokens: 300, completion_tokens_details: { reasoning_tokens: 120 }, prompt_tokens_details: { cached_tokens: 800 } }),
    { in: 1000, out: 300, rs: 120, hit: 800, ck: 1 });
  /* кэш не упомянут — ck 0: «0% из кэша» и «провайдер не сообщает» — разные вещи */
  assert.deepEqual(usageOf({ prompt_tokens: 50, completion_tokens: 5 }), { in: 50, out: 5, rs: 0, hit: 0, ck: 0 });
  assert.deepEqual(usageOf({ prompt_tokens: 5000, completion_tokens: 20, prompt_cache_hit_tokens: 4096 }), { in: 5000, out: 20, rs: 0, hit: 4096, ck: 1 });
  /* Anthropic: input_tokens — без кэша, к входу добавляются прочитанное и записанное в кэш */
  assert.deepEqual(usageOf({ input_tokens: 100, output_tokens: 40, cache_read_input_tokens: 900, cache_creation_input_tokens: 10 }), { in: 1010, out: 40, rs: 0, hit: 900, ck: 1 });
  /* Responses API: input_tokens уже с кэшем */
  assert.deepEqual(usageOf({ input_tokens: 700, output_tokens: 90, input_tokens_details: { cached_tokens: 512 }, output_tokens_details: { reasoning_tokens: 64 } }), { in: 700, out: 90, rs: 64, hit: 512, ck: 1 });
  /* мысли не больше выхода */
  assert.equal(usageOf({ prompt_tokens: 10, completion_tokens: 5, completion_tokens_details: { reasoning_tokens: 99 } }).rs, 5);
  assert.equal(usageOf(null), null);
  assert.equal(usageOf({}), null);
  assert.equal(usageOf({ prompt_tokens: 'x' }), null);
});

test('splitMsgs: твои сообщения, ответы и вызовы модели, результаты инструментов; свежие результаты — «ждут отправки»; тяжёлое — с подписью', () => {
  const big = 'x'.repeat(7000);
  const msgs = [
    { role: 'user', content: 'Покажи файл' },
    { role: 'assistant', content: 'Смотрю', tool_calls: [{ id: 'a', function: { name: 'read_file', arguments: JSON.stringify({ action: 'Читаю файл', path: 'server/lib/agent.js' }) } }] },
    { role: 'tool', tool_call_id: 'a', content: big },
    { role: 'assistant', content: 'Готово', tool_calls: [{ id: 'b', function: { name: 'run_command', arguments: JSON.stringify({ action: 'Проверяю', command: 'uname -r' }) } }] },
    { role: 'tool', tool_call_id: 'b', content: '6.1.0' },
  ];
  const r = splitMsgs(msgs);
  assert.ok(r.res >= 1900 && r.res <= 2200, 'результат на 7000 знаков ≈ 2000 токенов: ' + r.res);
  assert.ok(r.user > 0 && r.user < 20);
  assert.ok(r.ai > 0);
  /* после последнего ответа модели — только результат uname: он ещё не отправлен модели */
  assert.ok(r.pend > 0 && r.pend < 20, 'pend ' + r.pend);
  assert.equal(r.top[0].k, 'res');
  assert.equal(r.top[0].label, 'read_file · server/lib/agent.js');
  /* пусто и без ответов модели */
  assert.deepEqual(splitMsgs([]), { user: 0, ai: 0, res: 0, sum: 0, pend: 0, top: [] });
  /* сводка ранней части разговора (сжатие контекста) — своей строкой, а не «твоё сообщение» */
  const sm = splitMsgs([{ role: 'user', content: 'x'.repeat(3500), _sum: 1 }, { role: 'user', content: 'дальше' }, { role: 'assistant', content: 'ок' }]);
  assert.ok(sm.sum >= 900 && sm.user > 0 && sm.user < 20, JSON.stringify(sm));
  assert.equal(sm.top[0].k, 'sum');
  const only = splitMsgs([{ role: 'user', content: 'привет' }]);
  assert.equal(only.user, 0);
  assert.ok(only.pend > 0, 'сообщение, на которое модель ещё не отвечала, — в ожидании');
  /* результат без своего вызова (начало истории обрезано) — без падения */
  assert.doesNotThrow(() => splitMsgs([{ role: 'tool', tool_call_id: 'zz', content: big }, { role: 'assistant', content: 'ок' }]));
  /* вложения: оценка по размеру файла (_att) входит в «твои сообщения» */
  assert.ok(splitMsgs([{ role: 'user', content: 'смотри', _att: 900 }, { role: 'assistant', content: 'вижу' }]).user >= 900);
});

test('ctxWindow: окно от провайдера, заданное пользователем — главнее; без данных — не угадываем', () => {
  assert.deepEqual(ctxWindow({ base: 'https://api.deepseek.com/v1', model: 'deepseek-flash' }), { n: 1048576, src: 'api' });
  assert.deepEqual(ctxWindow({ base: 'https://api.openai.com/v1', model: 'gpt-4o-mini' }), { n: 0, src: '' });
  /* шлюзы вроде OpenRouter присылают context_length в списке моделей — server.js отдаёт его сюда */
  noteCtx('https://openrouter.ai/api/v1/', [{ id: 'vendor/model-x', context_length: 262144 }, { id: 'no-ctx' }, 'plain']);
  assert.deepEqual(ctxWindow({ base: 'https://openrouter.ai/api/v1', model: 'vendor/model-x' }), { n: 262144, src: 'api' });
  assert.deepEqual(ctxWindow({ base: 'https://openrouter.ai/api/v1', model: 'no-ctx' }), { n: 0, src: '' });
  const own = { base: 'https://openrouter.ai/api/v1', model: 'vendor/model-x', ctxWin: { 'https://openrouter.ai/api/v1|vendor/model-x': 100000 } };
  assert.deepEqual(ctxWindow(own), { n: 100000, src: 'user' });
});

let m, model, c;
/* мысли, которые модель присылает перед шагами (у DeepSeek/Kimi/Qwen — reasoning_content) */
const R1 = 'Нужно узнать версию ядра. Это одна команда: uname -r, больше ничего запускать не стоит.';
const R2 = 'Команда отработала, ядро известно — можно отвечать.';
before(async () => {
  model = await fakeModel(async (body) => {
    const last = body.messages[body.messages.length - 1];
    const asked = [...body.messages].reverse().find(x => x.role === 'user')?.content || '';
    /* «долго» — шаг с долгим инструментом (чтобы застать агента за работой); «подумай» — с размышлениями на обоих шагах */
    if (/долго/.test(asked)) return last.role === 'user'
      ? { text: 'Запускаю', tools: [{ name: 'run_command', args: { action: 'Жду долгую команду', command: 'sleep 20' } }], usage: { prompt_tokens: 3200, completion_tokens: 30 } }
      : { text: 'Готово' };
    const think = /подумай/.test(asked);
    if (last.role === 'user') return { ...(think ? { reasoning: R1 } : {}), text: 'Сейчас гляну', tools: [{ name: 'run_command', args: { action: 'Проверяю версию ядра', command: 'echo kernel-6.1' } }],
      usage: { prompt_tokens: 3000, completion_tokens: 40, completion_tokens_details: { reasoning_tokens: 25 }, prompt_tokens_details: { cached_tokens: 2048 } } };
    return { ...(think ? { reasoning: R2 } : {}), text: 'Ядро 6.1', usage: { prompt_tokens: 3100, completion_tokens: think ? 60 : 12, prompt_tokens_details: { cached_tokens: 3072 } } };
  });
  m = await startPersonalComputer();
  c = await registered(m, 'insighter');
  await c.json('/api/settings', { base: model.url, model: 'fake-1' }, 'PUT');
});
after(async () => { await m?.stop(); model?.close(); });

test('сводка: токены по шагам, задача → шаг → инструмент, состав окна подогнан под итог провайдера', async () => {
  const p = c.events(e => e.some(x => x.ev === 'run' && x.d.running === false));
  await sleep(200);
  await c.json('/api/chat', { text: 'какое ядро?' });
  await p;
  const { status, j } = await c.json('/api/chat/insight', undefined, 'GET');
  assert.equal(status, 200);
  /* итоги за чат: два запроса к модели, токены — ровно из usage */
  assert.equal(j.tot.calls, 2);
  assert.equal(j.tot.in, 3000 + 3100);
  assert.equal(j.tot.out, 40 + 12);
  assert.equal(j.tot.rs, 25);
  assert.equal(j.tot.hit, 2048 + 3072);
  assert.equal(j.tot.cin, 6100, 'кэш считаем от входа тех запросов, где провайдер о нём сообщил');
  assert.equal(j.tot.est, 0, 'оба ответа — с точным usage');
  assert.ok(j.tot.ms >= 0);
  /* одна задача, два шага; первый — с инструментом */
  assert.equal(j.tasks.length, 1);
  const t = j.tasks[0];
  assert.equal(t.text, 'какое ядро?');
  assert.equal(t.n, 2);
  assert.equal(t.tools, 1);
  assert.equal(t.bad, 0);
  assert.equal(t.in, 6100);
  const [s1, s2] = t.steps;
  assert.equal(s1.in, 3000); assert.equal(s1.out, 40); assert.equal(s1.rs, 25); assert.equal(s1.hit, 2048); assert.equal(s1.x, 2);
  assert.equal(s1.ctx, 3040);
  assert.equal(s1.say, 'Сейчас гляну');
  assert.equal(s1.tools.length, 1);
  assert.equal(s1.tools[0].name, 'run_command');
  assert.equal(s1.tools[0].label, 'Проверяю версию ядра');
  assert.equal(s1.tools[0].state, 'ok');
  assert.equal(s1.tools[0].hint, 'echo kernel-6.1');
  assert.ok(s1.tools[0].tok > 0, 'размер результата в токенах');
  assert.equal(s2.in, 3100); assert.equal(s2.tools.length, 0);
  assert.equal(s2.ctx, 3112);
  /* по инструментам */
  assert.equal(j.by.length, 1);
  assert.equal(j.by[0].name, 'run_command'); assert.equal(j.by[0].n, 1); assert.equal(j.by[0].bad, 0); assert.ok(j.by[0].tok > 0);
  /* окно: итог провайдера — 3112 токенов; состав сходится с ним (минус то, что ещё не отправлено — тут ничего) */
  assert.equal(j.ctx.exact, true);
  assert.equal(j.ctx.known, true);
  assert.equal(j.ctx.total, 3112);
  assert.equal(j.parts.reduce((a, x) => a + x.n, 0), 3112, 'сумма частей = итогу');
  const k = Object.fromEntries(j.parts.map(x => [x.k, x.n]));
  assert.ok(k.sys > 100, 'системная подсказка заметна: ' + k.sys);
  assert.ok(k.tool > 100, 'встроенные инструменты заметны: ' + k.tool);
  assert.ok(k.user > 0 && k.ai > 0 && k.res > 0);
  /* навыков и MCP нет — и частей с ними нет (а не «1 токен» от пустой строки) */
  assert.ok(!('skill' in k) && !('mcp' in k) && !('fix' in k), 'лишние части окна: ' + JSON.stringify(k));
  assert.equal(j.win.n, 0, 'окно у обычного адреса неизвестно — не угадываем');
  assert.equal(j.model.id, 'fake-1');
  assert.equal(j.run, null, 'работа закончена');
  assert.equal(j.lim.steps > 0, true);
  assert.deepEqual(j.curve.map(x => x.ctx), [3040, 3112]);
  /* мысли — только заголовком (модель их не присылала) */
  assert.equal(j.thN, 0);
  /* кэш: у второго шага 3072 из 3100 */
  assert.equal(s2.hit, 3072);
});

test('сводка: размер окна задаёт пользователь, ответ сразу учитывает его; 0 — сброс; неверное — 400', async () => {
  let r = await c.json('/api/chat/window', { n: 128000 });
  assert.equal(r.status, 200);
  assert.deepEqual(r.j.win, { n: 128000, src: 'user' });
  let j = (await c.json('/api/chat/insight', undefined, 'GET')).j;
  assert.deepEqual(j.win, { n: 128000, src: 'user' });
  assert.equal(j.ctx.free, 128000 - 3112);
  r = await c.json('/api/chat/window', { n: 12 });
  assert.equal(r.status, 400);
  r = await c.json('/api/chat/window', { n: 0 });
  assert.deepEqual(r.j.win, { n: 0, src: '' });
  j = (await c.json('/api/chat/insight', undefined, 'GET')).j;
  assert.equal(j.win.n, 0);
  assert.equal(j.ctx.free, undefined);
});

test('сводка: пустой чат и чат из истории по id; чужой или несуществующий id — сводка активного', async () => {
  await c.json('/api/chat/clear');
  let j = (await c.json('/api/chat/insight', undefined, 'GET')).j;
  assert.equal(j.tot, null);
  assert.deepEqual(j.tasks, []);
  assert.deepEqual(j.parts, []);
  assert.equal(j.ctx.total, 0);
  assert.equal((await c.json('/api/chat/insight?c=ffffffffffff', undefined, 'GET')).status, 200);
  /* прошлый чат — по id из истории, с теми же числами */
  const list = (await c.json('/api/chats', undefined, 'GET')).j.list;
  assert.ok(list.length >= 1);
  j = (await c.json('/api/chat/insight?c=' + list[0].id, undefined, 'GET')).j;
  assert.equal(j.c, list[0].id);
  assert.equal(j.tot.calls, 2);
  assert.equal(j.own, false);
  assert.equal(j.ctx.exact, true);
  assert.equal(j.ctx.total, 3112);
});

test('сводка: мысли привязаны к шагу — длина, начало и токены; полный текст отдаёт отдельный запрос', async () => {
  const p = c.events(e => e.some(x => x.ev === 'run' && x.d.running === false));
  await sleep(200);
  await c.json('/api/chat', { text: 'подумай и скажи ядро' });
  await p;
  const j = (await c.json('/api/chat/insight', undefined, 'GET')).j;
  assert.equal(j.thN, 2, 'мысли были на обоих шагах');
  const [s1, s2] = j.tasks[0].steps;
  assert.deepEqual(s1.th, { len: R1.length, tok: 25, snip: R1 }, 'провайдер назвал токены мыслей — они и показаны');
  assert.equal(s1.re, undefined);
  /* второй шаг: провайдер токены мыслей не назвал — оценка по тексту, помечена re */
  assert.equal(s2.re, 1);
  assert.ok(s2.rs > 0 && s2.rs <= s2.out);
  assert.equal(s2.th.tok, s2.rs);
  assert.equal(s2.th.len, R2.length);
  const L = (await c.json('/api/chat/thoughts', undefined, 'GET')).j.list;
  assert.deepEqual(L.map(x => x.n), [s1.n, s2.n], 'каждая мысль знает свой шаг');
  assert.equal(L[0].text, R1);
  assert.equal(L[0].tok, 25);
  assert.deepEqual(L[0].tools, ['Проверяю версию ядра'], 'что модель сделала после мысли');
  assert.equal(L[1].tools, undefined);
  /* чат из истории — без мыслей, и запрос по его id не падает */
  const old = (await c.json('/api/chats', undefined, 'GET')).j.list.find(x => x.id !== j.c);
  const r = await c.json('/api/chat/thoughts?c=' + old.id, undefined, 'GET');
  assert.equal(r.status, 200);
  assert.deepEqual(r.j.list, []);
  assert.equal((await c.json('/api/chat/insight?c=' + old.id, undefined, 'GET')).j.thN, 0);
});

test('сводка: пока агент работает — чем занят; в другом чате — «занят в другом», но без бегущей задачи', async () => {
  await c.json('/api/chat', { text: 'запусти долго' });
  let j;
  for (let i = 0; i < 100; i++) { j = (await c.json('/api/chat/insight', undefined, 'GET')).j; if (j.run?.act?.ph === 'tool') break; await sleep(100); }
  assert.equal(j.run.act.ph, 'tool', 'ждём инструмент: ' + JSON.stringify(j.run));
  assert.equal(j.run.act.label, 'Жду долгую команду');
  assert.ok(j.run.act.since > 0);
  assert.equal(j.own, true);
  assert.equal(j.busy, null, 'в своём чате «занят в другом» не показываем');
  const t = j.tasks.at(-1);
  assert.equal(t.run, 1);
  assert.equal(t.steps.at(-1).tools.at(-1).state, 'run');
  assert.ok(j.lim.done >= 1, 'сделано шагов из лимита');
  /* тот же агент, но смотрим чат из истории */
  const other = (await c.json('/api/chats', undefined, 'GET')).j.list.find(x => x.id !== j.c);
  assert.ok(other, 'в истории есть другой чат');
  const o = (await c.json('/api/chat/insight?c=' + other.id, undefined, 'GET')).j;
  assert.equal(o.own, false);
  assert.equal(o.run, null, 'бежит не этот чат');
  assert.equal(o.busy.c, j.c);
  assert.equal(typeof o.busy.t, 'string');
  assert.equal(o.tasks.some(x => x.run), false);
  /* стоп: сводка сразу видит, что работа кончилась */
  await c.json('/api/chat/stop', {});
  for (let i = 0; i < 100; i++) { j = (await c.json('/api/chat/insight', undefined, 'GET')).j; if (!j.run) break; await sleep(100); }
  assert.equal(j.run, null);
  assert.equal(j.tasks.at(-1).run, undefined);
  assert.equal((await c.json('/api/chat/insight?c=' + other.id, undefined, 'GET')).j.busy, null);
});
