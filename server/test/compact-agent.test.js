/* Сжатие контекста в работе агента (compact.js + agent.js): уровень A — старые результаты инструментов в архив,
   уровень B — сводка моделью, сжатие по ошибке провайдера «не влезло», кнопка «Сжать» (API), настройки сжатия,
   поиск по архиву (search_history) и полный вывод команды в файле */
import { test, after, before } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fakeModel, startPersonalComputer, registered, chatFile, sleep } from './helpers.js';

let m, model;
const SUM = 'Ты — модуль памяти агента', TAG = '[Сводка ранней части разговора]', OVF = 'МЕТКА-ПЕРЕПОЛНЕНИЯ';
const doneRun = evs => evs.some(e => e.ev === 'run' && e.d.running === false);
const txt = c => typeof c === 'string' ? c : Array.isArray(c) ? c.map(p => p?.text || '').join('\n') : '';
const isSum = b => txt(b.messages?.[0]?.content).startsWith(SUM);
const lastUser = b => { const i = b.messages.findLastIndex(x => x.role === 'user'); return { i, t: txt(b.messages[i]?.content) }; };
/* длинное сообщение пользователя: ~7 000 символов (~2 000 токенов по оценке) */
const long = tag => tag + ' ' + 'подробности задачи '.repeat(370);
const snap = async c => (await c.events(e => e.some(x => x.ev === 'snap'))).find(e => e.ev === 'snap').d;
const insight = async c => (await c.json('/api/chat/insight', undefined, 'GET')).j;
/* сообщение → дождаться конца работы */
const say = async (c, text) => {
  const p = c.events(doneRun, 30000);
  await sleep(150);
  assert.equal((await c.json('/api/chat', { text })).status, 200);
  await p;
};
const waitFor = async (f, ms = 15000) => { const t = Date.now() + ms; for (;;) { const r = await f(); if (r) return r; if (Date.now() > t) throw new Error('не дождались'); await sleep(100); } };
/* запросы модели после n-го: обычные (с инструментами) и запросы сводки */
const since = n => model.calls.slice(n).map(x => x.body);

before(async () => {
  model = await fakeModel(async body => {
    if (isSum(body)) return { text: '## Цель\nТЕСТОВАЯ-СВОДКА' };
    const { i, t } = lastUser(body), tools = body.messages.slice(i + 1).filter(x => x.role === 'tool').length;
    /* серия: шесть больших выводов, потом восемь мелких вызовов (их уровень A не трогает — последние), потом ответ */
    if (t.startsWith('серия')) {
      if (!tools) return { tools: [1, 2, 3, 4, 5, 6].map(k => ({ name: 'run_command', args: { action: 'Вывод ' + k, command: `seq 1 4000 | sed 's/^/партия-${k} строка /'` } })) };
      if (tools === 6) return { tools: [1, 2, 3, 4, 5, 6, 7, 8].map(k => ({ name: 'run_command', args: { action: 'Мелочь ' + k, command: 'echo мелочь-' + k } })) };
      return { text: 'серия готова' };
    }
    /* проверка: найти убранное в архиве и достать целиком по номеру из пометки */
    if (t.startsWith('проверка')) {
      if (!tools) return { tools: [{ name: 'search_history', args: { query: 'партия-1' } }] };
      if (tools === 1) {
        const ph = body.messages.map(x => txt(x.content)).find(s => s.includes('партия-1 строка') && /search_history с get: \d+/.test(s));
        return { tools: [{ name: 'search_history', args: { get: +ph.match(/get: (\d+)/)[1] } }] };
      }
      return { text: 'нашла' };
    }
    /* провайдер не принимает разговор, пока в нём есть метка из первого (длинного) сообщения */
    if (t.startsWith('переполни')) return body.messages.some(x => txt(x.content).includes(OVF))
      ? { status: 400, body: JSON.stringify({ error: { message: "This model's maximum context length is 100000 tokens. However, your messages resulted in 120000 tokens. Please reduce the length of the messages.", type: 'invalid_request_error', code: 'context_length_exceeded' } }) }
      : { text: 'влезло' };
    if (t.startsWith('медленно')) return { text: 'медленно готово', delay: 1500 };
    return { text: 'ответ: ' + t.slice(0, 12) };
  });
  m = await startPersonalComputer();
});
after(async () => { await m?.stop(); model?.close(); });

test('уровень A: старые результаты инструментов уходят в архив без вызова модели; search_history достаёт их; полный вывод — в файле', async () => {
  const c = await registered(m, 'cmpa');
  await c.json('/api/settings', { base: model.url, model: 'fake-1' }, 'PUT');
  await say(c, 'серия');
  /* полный вывод большой команды — в файле, путь — в результате */
  const res = since(0).find(b => b.messages.filter(x => x.role === 'tool').length === 6).messages.filter(x => x.role === 'tool');
  const file = txt(res[0].content).match(/весь вывод — в файле (.+?): read_file/)?.[1];
  assert.ok(file, 'путь к полному выводу: ' + txt(res[0].content).slice(3990, 4300));
  const full = fs.readFileSync(file, 'utf8').trim().split('\n');
  assert.equal(full.length, 4000);
  assert.equal(full.at(-1), 'партия-1 строка 4000');
  assert.ok(txt(res[0].content).length < 20000, 'в разговор — только начало и конец');

  /* до первого сжатия архива нет — и search_history модели не предлагается */
  let ins = await insight(c);
  assert.equal(ins.cmp.arc, false);
  assert.ok(!model.calls.at(-1).body.tools.some(t => t.function.name === 'search_history'));
  assert.equal(ins.cmp.full, true);
  /* окно модели — ровно текущий разговор: предел (80%) уже превышен, а результатов хватит, чтобы уложиться */
  const n0 = model.calls.length;
  assert.equal((await c.json('/api/chat/window', { n: ins.ctx.total })).status, 200);
  ins = await insight(c);
  assert.equal(ins.cmp.T, Math.round(ins.ctx.total * 0.8));
  await say(c, 'проверка');

  const reqs = since(n0);
  assert.ok(!reqs.some(isSum), 'уровень A обходится без модели');
  const first = reqs[0], tm = first.messages.filter(x => x.role === 'tool').map(x => txt(x.content));
  const gone = tm.filter(s => s.startsWith('[Результат run_command'));
  assert.ok(gone.length >= 3, 'убрано результатов: ' + gone.length);
  assert.match(gone[0], /^\[Результат run_command · seq 1 4000 \| sed 's\/\^\/партия-1 строка \/' убран из контекста, чтобы освободить место \(~\d+ токенов\)\. Нужен снова — повтори вызов или возьми его из архива: search_history с get: \d+\.\]$/);
  /* свежие (мелкие) результаты — как были; сводки нет; search_history теперь есть */
  for (let k = 1; k <= 8; k++) assert.ok(tm.some(s => s.includes('мелочь-' + k)), 'мелочь-' + k);
  assert.ok(!first.messages.some(x => txt(x.content).startsWith(TAG)));
  assert.ok(first.tools.some(t => t.function.name === 'search_history'));
  /* поиск и запись целиком */
  const found = txt(reqs[1].messages.at(-1).content), whole = txt(reqs[2].messages.at(-1).content);
  assert.match(found, /^Найдено в архиве: \d+/);
  assert.match(found, /#\d+ · результат run_command · seq 1 4000 \| sed 's\/\^\/партия-1 строка/);
  assert.match(whole, /^#\d+ · результат run_command · seq 1 4000/);
  assert.ok(whole.includes('партия-1 строка 1\n'), 'начало вывода');
  assert.ok(whole.includes('весь вывод — в файле ' + file), 'путь к полному выводу');

  const s = await snap(c);
  const note = s.log.find(e => e.kind === 'note' && e.cmp);
  assert.match(note.text, /^Контекст сжат: старые результаты инструментов убраны \(~[\d,]+k? → ~[\d,]+k? токенов\)\. Убранное — в архиве чата\.$/);
  assert.equal(note.cmp.how, 'A');
  assert.ok(note.cmp.after < note.cmp.before && !note.cmp.sum);
  assert.ok(s.log.some(e => e.kind === 'tool' && e.name === 'search_history' && e.state === 'ok' && /Ищу в архиве чата: партия-1/.test(e.label)));
  assert.equal(s.log.filter(e => e.kind === 'assistant').at(-1).text, 'нашла');
  ins = await insight(c);
  assert.equal(ins.cmp.last.how, 'A'); assert.equal(ins.cmp.last.reason, 'auto'); assert.equal(ins.cmp.arc, true);
  assert.ok(ins.cmp.last.after <= ins.cmp.T, 'после сжатия — в пределе');
  /* архив — рядом с чатом, только для сервера */
  const uid = (await c.json('/api/me', undefined, 'GET')).j.user.id, arc = chatFile(m.env.PERSONALCOMPUTER_DATA, uid).replace(/\.json$/, '.arc.jsonl');
  assert.equal(fs.statSync(arc).mode & 0o777, 0o600);
  const recs = fs.readFileSync(arc, 'utf8').trim().split('\n').map(l => JSON.parse(l));
  assert.ok(recs.some(r => r.k === 'res' && r.name === 'run_command' && r.text.startsWith('партия-1 строка 1\n')));
});

test('уровень B: ранняя часть разговора пересказывается моделью, свежий хвост — дословно', async () => {
  const c = await registered(m, 'cmpb');
  await c.json('/api/settings', { base: model.url, model: 'fake-1' }, 'PUT');
  for (let k = 1; k <= 6; k++) await say(c, long('длинное-B' + k));
  const n0 = model.calls.length;
  await c.json('/api/chat/window', { n: (await insight(c)).ctx.total });
  await say(c, 'итог');

  const reqs = since(n0), sums = reqs.filter(isSum), main = reqs.filter(b => !isSum(b));
  /* пересказывать много для такого окна — порциями: каждая следующая дополняет сводку предыдущей */
  assert.ok(sums.length >= 1);
  const asks = sums.map(b => txt(b.messages[1].content));
  assert.ok(asks[0].includes('### Пользователь\nдлинное-B1'), 'пересказ получает раннюю часть');
  for (const a of asks.slice(1)) assert.ok(a.startsWith('Прежняя сводка') && a.includes('ТЕСТОВАЯ-СВОДКА'));
  assert.ok(sums.every(b => !b.tools), 'у сводки нет инструментов');
  /* порция влезает в окно модели вместе с подсказкой и ответом */
  const W = (await insight(c)).cmp.W;
  assert.ok(sums.every(b => JSON.stringify(b.messages).length / 3.5 < W * 0.6), 'порции по окну');
  /* в запросе — сводка первым сообщением, ранних сообщений нет, свежие и последнее — как есть */
  const msgs = main[0].messages;
  assert.equal(msgs[1].role, 'user');
  assert.ok(txt(msgs[1].content).startsWith(TAG) && txt(msgs[1].content).includes('ТЕСТОВАЯ-СВОДКА'));
  assert.ok(!msgs.some(x => txt(x.content).startsWith('длинное-B1 ')));
  assert.ok(msgs.some(x => txt(x.content).startsWith('длинное-B6 ')));
  assert.equal(txt(msgs.at(-1).content), 'итог');

  const s = await snap(c);
  const tool = s.log.find(e => e.kind === 'tool' && e.name === 'compact'), note = s.log.find(e => e.kind === 'note' && e.cmp);
  assert.equal(tool.state, 'ok'); assert.ok(tool.st >= 1);
  assert.match(note.text, /^Контекст сжат: ранняя часть разговора \(\d+ сообщ\.\) пересказана, свежее — как есть/);
  assert.ok(note.cmp.sum.includes('ТЕСТОВАЯ-СВОДКА'));
  assert.equal(s.log.filter(e => e.kind === 'assistant').at(-1).text, 'ответ: итог');

  const ins = await insight(c);
  assert.match(ins.cmp.last.how, /B/); assert.ok(ins.cmp.last.msgs >= 2);
  assert.ok(ins.parts.some(p => p.k === 'sum' && p.n > 0));
  assert.ok(ins.tot.cmp.calls >= 1);
  assert.ok(ins.cmp.last.after <= ins.cmp.T, 'после сжатия — в пределе: ' + ins.cmp.last.after + ' / ' + ins.cmp.T);
  /* пересказанное — в архиве дословно */
  const uid = (await c.json('/api/me', undefined, 'GET')).j.user.id, cf = chatFile(m.env.PERSONALCOMPUTER_DATA, uid);
  const recs = fs.readFileSync(cf.replace(/\.json$/, '.arc.jsonl'), 'utf8').trim().split('\n').map(l => JSON.parse(l));
  assert.ok(recs.some(r => r.k === 'msg' && r.role === 'user' && r.text.startsWith('длинное-B1 ')));
  /* файл чата пишется с задержкой — ждём записи */
  const st = await waitFor(() => { const x = JSON.parse(fs.readFileSync(cf, 'utf8')); return x.hist?.[0]?._sum && x; });
  assert.ok(st.hist[0]._sum.n >= 2);
  /* новый чат: архив прежнего остаётся при нём, у нового его нет */
  await c.json('/api/chat/clear', {});
  assert.equal((await insight(c)).cmp.arc, false);
});

test('провайдер не принял длинный разговор: окно из ошибки запоминается, разговор сжимается и запрос повторяется', async () => {
  const c = await registered(m, 'cmpo');
  await c.json('/api/settings', { base: model.url, model: 'fake-2' }, 'PUT');
  await say(c, long(OVF + ' длинное-O1'));
  for (let k = 2; k <= 3; k++) await say(c, long('длинное-O' + k));
  /* окно неизвестно: заранее не сжимаем */
  assert.equal((await insight(c)).cmp.known, false);
  const n0 = model.calls.length;
  await say(c, 'переполни');
  const reqs = since(n0);
  assert.equal(reqs.filter(isSum).length, 1);
  assert.ok(txt(reqs.filter(b => !isSum(b)).at(-1).messages[1].content).startsWith(TAG));
  const s = await snap(c);
  assert.ok(!s.log.some(e => e.kind === 'error'), JSON.stringify(s.log.filter(e => e.kind === 'error')));
  assert.match(s.log.find(e => e.kind === 'note' && e.cmp).text, /^Модель не приняла такой длинный разговор — контекст сжат: /);
  assert.equal(s.log.filter(e => e.kind === 'assistant').at(-1).text, 'влезло');
  const ins = await insight(c);
  assert.equal(ins.cmp.learned, 100000); assert.equal(ins.cmp.W, 100000); assert.equal(ins.cmp.known, true);
  assert.equal(ins.cmp.last.reason, 'overflow');
  /* провайдер насчитал больше нашей оценки — поправка kx */
  assert.ok(ins.cmp.kx > 1);
});

test('сжатие выключено: ошибка «не влезло» — понятным текстом, без сжатия', async () => {
  const c = await registered(m, 'cmpoff');
  await c.json('/api/settings', { base: model.url, model: 'fake-1', cmp: { auto: false } }, 'PUT');
  await say(c, long(OVF + ' длинное-X1'));
  const n0 = model.calls.length;
  await say(c, 'переполни');
  assert.ok(!since(n0).some(isSum));
  const s = await snap(c);
  assert.match(s.log.filter(e => e.kind === 'error').at(-1).text, /Разговор не помещается в модель \(HTTP 400\)/);
  assert.ok(!s.log.some(e => e.kind === 'note' && e.cmp));
  const ins = await insight(c);
  assert.equal(ins.cmp.auto, false); assert.equal(ins.cmp.full, false); assert.equal(ins.cmp.last, null);
});

test('кнопка «Сжать»: короткий разговор не трогает; свободен — сжимает сразу, занят — после работы, прежняя сводка входит в новую', async () => {
  const c = await registered(m, 'cmpm');
  await c.json('/api/settings', { base: model.url, model: 'fake-1' }, 'PUT');
  let r = await c.json('/api/chat/compact', {});
  assert.equal(r.status, 200); assert.equal(r.j.nothing, true);
  for (let k = 1; k <= 3; k++) await say(c, long('длинное-M' + k));
  const n0 = model.calls.length;
  r = await c.json('/api/chat/compact', {});
  assert.equal(r.status, 200);
  assert.equal(r.j.done, true); assert.match(r.j.how, /B/); assert.ok(r.j.after < r.j.before, JSON.stringify(r.j));
  assert.equal(since(n0).filter(isSum).length, 1);
  let s = await snap(c);
  assert.ok(!s.running);
  assert.ok(s.log.some(e => e.kind === 'note' && e.cmp && e.cmp.sum.includes('ТЕСТОВАЯ-СВОДКА')));
  assert.equal((await insight(c)).cmp.last.reason, 'manual');
  /* следующий вопрос — уже со сводкой */
  const n1 = model.calls.length;
  await say(c, 'после');
  assert.ok(txt(since(n1)[0].messages[1].content).startsWith(TAG));

  /* занят: сожмёт, когда закончит */
  for (let k = 4; k <= 6; k++) await say(c, long('длинное-M' + k));
  const n2 = model.calls.length, p = c.events(doneRun, 30000);
  await sleep(150);
  await c.json('/api/chat', { text: 'медленно' });
  await sleep(300);
  r = await c.json('/api/chat/compact', {});
  assert.equal(r.status, 200); assert.equal(r.j.queued, true);
  await p;
  const last = await waitFor(async () => { const x = (await insight(c)).cmp.last; return x?.n === 2 && x; });
  assert.equal(last.reason, 'manual'); assert.match(last.how, /B/);
  const sums = since(n2).filter(isSum);
  assert.equal(sums.length, 1);
  const ask = txt(sums[0].messages[1].content);
  assert.ok(ask.startsWith('Прежняя сводка') && ask.includes('ТЕСТОВАЯ-СВОДКА'), 'прежняя сводка — в новой');
  assert.ok(ask.includes('длинное-M4'));
  s = await snap(c);
  assert.equal(s.log.filter(e => e.kind === 'assistant').at(-1).text, 'медленно готово');
  await waitFor(async () => !(await snap(c)).running);
});

test('настройки сжатия: проверка значений, неверное не меняет ничего; предел — в сводке', async () => {
  const c = await registered(m, 'cmps');
  await c.json('/api/settings', { base: model.url, model: 'fake-1' }, 'PUT');
  const get = async () => (await c.json('/api/settings', undefined, 'GET')).j;
  assert.deepEqual((await get()).cmp, { auto: true, at: 80, cap: 200000 });
  for (const [cmp, re] of [[{ at: 30 }, /Порог сжатия/], [{ at: 99 }, /Порог сжатия/], [{ cap: 5000 }, /Потолок контекста/], ['x', /объект/], [[1], /объект/]]) {
    const r = await c.json('/api/settings', { model: 'fake-9', cmp }, 'PUT');
    assert.equal(r.status, 400, JSON.stringify(cmp));
    assert.match(r.j.error, re);
  }
  assert.equal((await get()).model, 'fake-1');
  assert.equal((await c.json('/api/settings', { cmp: { auto: false, at: 70, cap: 50000 } }, 'PUT')).status, 200);
  assert.deepEqual((await get()).cmp, { auto: false, at: 70, cap: 50000 });
  /* что не прислали — как было; cap: null — без потолка */
  await c.json('/api/settings', { cmp: { auto: true, cap: null } }, 'PUT');
  assert.deepEqual((await get()).cmp, { auto: true, at: 70, cap: 0 });
  let ins = await insight(c);
  /* окно неизвестно — считаем от 128 000 */
  assert.equal(ins.cmp.W, 128000); assert.equal(ins.cmp.T, Math.round(128000 * 0.7)); assert.equal(ins.cmp.known, false);
  await c.json('/api/settings', { cmp: { cap: 50000 } }, 'PUT');
  ins = await insight(c);
  assert.equal(ins.cmp.T, 50000);
  /* окно задано — от него */
  await c.json('/api/chat/window', { n: 32000 });
  ins = await insight(c);
  assert.equal(ins.cmp.W, 32000); assert.equal(ins.cmp.T, Math.round(32000 * 0.7)); assert.equal(ins.cmp.known, true);
});
