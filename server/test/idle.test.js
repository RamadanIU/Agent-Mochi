/* Модель долго молчит (пишет большой файл целиком — вызов инструмента приходит одним куском в конце): агент не обрывает
   её через 3 минуты, а один раз говорит, что ждёт; обрывает только после PERSONALCOMPUTER_MODEL_IDLE_MIN и не
   перезапускает долгий ответ сам. Здесь предел — 0.1 мин (6 с), предупреждение — на половине (3 с) */
import { test, after, before } from 'node:test';
import assert from 'node:assert/strict';
import { fakeModel, startPersonalComputer, registered } from './helpers.js';
import { silence } from '../lib/net.js';

let m, model;
const script = [];
before(async () => {
  model = await fakeModel(async () => script.shift() || { text: 'конец' });
  m = await startPersonalComputer({ PERSONALCOMPUTER_MODEL_IDLE_MIN: '0.1' });
});
after(async () => { await m?.stop(); model?.close(); });

const logOf = evs => evs.flatMap(e => e.ev === 'log' ? [e.d] : e.ev === 'snap' ? e.d.log : []);

test('silence: предупреждение один раз, обрыв только по пределу, poke откладывает, 0 — не обрывать', async () => {
  let told = 0;
  const s = silence({ ms: 300, noteMs: 100, onLong: () => told++ });
  await new Promise(r => setTimeout(r, 150));
  assert.equal(told, 1); assert.equal(s.fired(), false);
  s.poke();
  await new Promise(r => setTimeout(r, 200));
  assert.equal(told, 1, 'предупреждение — один раз'); assert.equal(s.fired(), false, 'poke отложил обрыв');
  await new Promise(r => setTimeout(r, 200));
  assert.equal(s.fired(), true);
  const z = silence({ ms: 0, noteMs: 50 });
  await new Promise(r => setTimeout(r, 120));
  assert.equal(z.fired(), false); z.stop();
});

test('модель молчит дольше предупреждения — агент ждёт и получает ответ, без повторного запроса', async () => {
  const c = await registered(m, 'idle1');
  await c.json('/api/settings', { base: model.url, key: 'sk-test', model: 'fake-1' }, 'PUT');
  const n0 = model.calls.length;
  script.push({ delay: 4500, text: 'Большой файл готов' });
  const done = c.events(evs => logOf(evs).some(e => e.kind === 'assistant' && e.text === 'Большой файл готов' || e.kind === 'error'), 30000);
  await c.json('/api/chat', { text: 'напиши большой файл' });
  const evs = await done;
  assert.ok(!logOf(evs).some(e => e.kind === 'error'), JSON.stringify(logOf(evs).filter(e => e.kind === 'error')));
  assert.ok(logOf(evs).some(e => e.kind === 'note' && /молчит уже 3 с — скорее всего, пишет большой ответ/.test(e.text)));
  assert.equal(model.calls.length - n0, 1, 'запрос не перезапускали');
});

test('молчит дольше предела — понятная ошибка, долгий ответ не перезапускается по кругу', async () => {
  const c = await registered(m, 'idle2');
  await c.json('/api/settings', { base: model.url, key: 'sk-test', model: 'fake-1' }, 'PUT');
  const n0 = model.calls.length;
  script.push({ delay: 9000, text: 'слишком поздно' });
  const done = c.events(evs => logOf(evs).some(e => e.kind === 'error'), 30000);
  await c.json('/api/chat', { text: 'вопрос' });
  const e = logOf(await done).find(x => x.kind === 'error');
  assert.match(e.text, /молчала 6 с — похоже, связь оборвалась/);
  assert.equal(model.calls.length - n0, 1, 'по тишине не повторяем');
});
