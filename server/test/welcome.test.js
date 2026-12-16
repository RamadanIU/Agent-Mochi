/* Приветствие нового чата (server/public/welcome.js): плашка «сегодня и сервер» (GET /api/welcome) и три вопроса,
   которые подбираются по времени, дню недели и состоянию сервера и сменяют друг друга */
import { test, after, before } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';
import { startPersonalComputer, registered, client } from './helpers.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(here, '..', '..');
let m;
before(async () => { m = await startPersonalComputer(); });
after(async () => { await m.stop(); });

/* welcome.js в песочнице: без страницы он только объявляет себя и отдаёт подбор вопросов и форматы (_t) */
function loadWelcome(store = {}) {
  const sb = {
    console, Intl, Date, Math, JSON, String, Array, Object, Set, Map, Number, encodeURIComponent,
    matchMedia: () => ({ matches: false }),
    localStorage: { getItem: k => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); }, removeItem: k => { delete store[k]; } },
    document: { createElement: () => ({}), head: { append() {} }, querySelector: () => null },
  };
  sb.window = sb;
  vm.runInNewContext(fs.readFileSync(path.join(root, 'server', 'public', 'welcome.js'), 'utf8'), sb);
  assert.equal(typeof sb.personalComputerWelcome, 'function');
  return sb.personalComputerWelcome._t;
}

test('/api/welcome — только после входа: имя, диск, память, процессор, сколько работает, ОС', async () => {
  assert.equal((await client(m.base)('/api/welcome')).status, 401);
  const c = await registered(m, 'hello');
  const r = await c.json('/api/welcome', undefined, 'GET');
  assert.equal(r.status, 200);
  const j = r.j;
  assert.equal(j.name, 'hello');
  assert.ok(j.mem.total > 0 && j.mem.free >= 0 && j.mem.free <= j.mem.total, JSON.stringify(j.mem));
  assert.ok(j.disk === null || (j.disk.total > 0 && j.disk.free >= 0 && j.disk.free <= j.disk.total), JSON.stringify(j.disk));
  assert.ok(Number.isInteger(j.cpus) && j.cpus > 0);
  assert.ok(j.cpu >= 0 && j.cpu <= 1);
  assert.ok(Number.isInteger(j.uptime) && j.uptime >= 0);
  assert.equal(typeof j.os, 'string'); assert.ok(j.os.length > 0);
  assert.equal(typeof j.docker, 'boolean');
  assert.ok(j.temp === null || typeof j.temp === 'number');
});

test('страница подключает welcome.js; старых захардкоженных кнопок в index.html нет', async () => {
  const r = await fetch(m.base + '/srv/welcome.js');
  assert.equal(r.status, 200);
  assert.match(r.headers.get('content-type'), /^text\/javascript/);
  assert.match(await r.text(), /window\.personalComputerWelcome = render/);
  const page = await (await fetch(m.base + '/')).text();
  assert.match(page, /<script src="srv\/welcome\.js"><\/script>/);
  const src = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
  assert.doesNotMatch(src, /const QUICK=/);
  assert.match(src, /personalComputerWelcome\(d\)/);
  /* стили «Современной» и «Космоса» для приветствия — в своих файлах */
  assert.match(fs.readFileSync(path.join(root, 'server', 'public', 'theme-modern.css'), 'utf8'), /:root\[data-theme=modern\] \.pcw-hero\{/);
  assert.match(fs.readFileSync(path.join(root, 'server', 'public', 'theme-cosmos.css'), 'utf8'), /\[data-cosmos\] \.pcw-hero\{/);
});

test('вопросы: всегда три из разных тем, только уместные сейчас; тексты и значки на месте', () => {
  const T = loadWelcome();
  const ids = T.POOL.map(q => q.id);
  assert.equal(new Set(ids).size, ids.length, 'id повторяются');
  assert.ok(T.POOL.length >= 25, 'вопросов ' + T.POOL.length);
  for (const q of T.POOL) {
    assert.ok(T.CAT[q.cat], q.id + ': нет темы ' + q.cat);
    assert.ok(q.t && q.s && q.p.length > 40, q.id + ': пустой текст');
    assert.match(q.i, /^(w|j)-[a-z0-9]+$/, q.id + ': значок');
  }
  const sys = (disk, mem, docker) => ({ disk: { total: 100, free: 100 - disk }, mem: { total: 100, free: 100 - mem }, docker });
  for (let i = 0; i < 400; i++) {
    const t = new Date(2026, i % 12, 1 + (i % 28), i % 24, 7);
    const c = T.ctxOf(i % 4 ? sys(i % 100, (i * 7) % 100, i % 2 === 0) : null, t);
    const qs = T.pickThree(c, ids.slice(0, i % 10));
    assert.equal(qs.length, 3, 'не три вопроса: ' + t);
    assert.equal(new Set(qs.map(q => q.g)).size, 3, 'темы повторяются: ' + qs.map(q => q.id));
    for (const q of qs) assert.ok(T.weight(q, c) > 0, q.id + ' не к месту в ' + t);
  }
});

test('вопросы: утром — брифинг, вечером — итоги дня; почти полный диск — первым, даже если недавно был', () => {
  const T = loadWelcome();
  const at = (h, d = 16) => T.ctxOf(null, new Date(2026, 11, d, h, 30)); /* 16.12.2026 — среда */
  assert.equal(T.pickThree(at(8), [])[0].id, 'd-am');
  const eve = T.pickThree(at(20), []);
  assert.ok(['n-eve', 'd-pm', 'w-now'].includes(eve[0].id), eve[0].id);
  assert.ok(!eve.some(q => q.id === 'd-am' || q.id === 'y-plan'));
  /* недавний вопрос не повторяется, если есть другие */
  const r1 = T.pickThree(at(8), ['d-am']);
  assert.ok(!r1.some(q => q.id === 'd-am'), r1.map(q => q.id).join());
  /* диск занят на 95% — «что занимает диск» первым */
  const full = T.ctxOf({ disk: { total: 100, free: 5 }, mem: { total: 100, free: 60 } }, new Date(2026, 5, 10, 14));
  assert.equal(T.pickThree(full, ['s-disk'])[0].id, 's-disk');
  /* Docker — только если он есть на сервере */
  const noDocker = T.ctxOf({ docker: false }, new Date(2026, 5, 10, 14));
  assert.equal(T.weight(T.POOL.find(q => q.id === 's-docker'), noDocker), 0);
  /* подарки — только в декабре */
  const gift = T.POOL.find(q => q.id === 'y-gift');
  assert.ok(T.weight(gift, at(12)) > 0);
  assert.equal(T.weight(gift, T.ctxOf(null, new Date(2026, 6, 16, 12))), 0);
  /* город и дата подставляются */
  assert.equal(T.fill('Погода · {city}, {date}', { city: 'Казань', date: '16 декабря' }), 'Погода · Казань, 16 декабря');
});

test('город для погоды: свой — из памяти браузера, иначе по часовому поясу', () => {
  assert.equal(loadWelcome({ 'pc-city': 'Казань' }).ctxOf(null).city, 'Казань');
  const T = loadWelcome();
  assert.equal(T.tzCity('Europe/Moscow'), 'Москва');
  assert.equal(T.tzCity('Asia/Yekaterinburg'), 'Екатеринбург');
  assert.equal(T.tzCity('America/Los_Angeles'), 'Los Angeles');
  assert.equal(T.tzCity(''), '');
  assert.ok(T.ctxOf(null).city.length > 0);
});

test('плашка: размеры, время работы, день недели и Новый год, ОС коротко', () => {
  const T = loadWelcome();
  assert.equal(T.fmtB(64391110656), '60 ГБ');
  assert.equal(T.fmtB(3.4 * 2 ** 30), '3,4 ГБ');
  assert.equal(T.fmtB(512 * 2 ** 20), '512 МБ');
  assert.equal(T.fmtB(2 * 2 ** 40), '2 ТБ');
  assert.equal(T.upt(30), '1 мин');
  assert.equal(T.upt(720), '12 мин');
  assert.equal(T.upt(5 * 3600 + 20 * 60), '5 ч 20 мин');
  assert.equal(T.upt(3 * 86400 + 4 * 3600), '3 дн 4 ч');
  assert.equal(T.upt(2 * 86400), '2 дн');
  assert.equal(T.daySub(new Date(2026, 11, 16)), 'среда · до Нового года 16 дней');
  assert.equal(T.daySub(new Date(2026, 11, 29)), 'вторник · до Нового года 3 дня');
  assert.equal(T.daySub(new Date(2026, 11, 31)), 'четверг · завтра Новый год!');
  assert.equal(T.daySub(new Date(2027, 0, 1)), 'пятница · с Новым годом!');
  assert.equal(T.daySub(new Date(2026, 5, 10)), 'среда · 24-я неделя');
  assert.equal(T.hello(8), 'Доброе утро'); assert.equal(T.hello(13), 'Добрый день');
  assert.equal(T.hello(19), 'Добрый вечер'); assert.equal(T.hello(2), 'Доброй ночи');
  assert.equal(T.osName('Debian GNU/Linux 12 (bookworm)'), 'Debian 12');
  assert.equal(T.osName('Ubuntu 24.04.5 LTS'), 'Ubuntu 24.04.5');
  assert.equal(T.osName(''), 'Linux');
});
