/* Бесплатные модели OpenCode через официальный клиент, запущенный на время задачи (lib/occli.js).
   Вместо настоящего opencode — скрипт, который печатает события `run --format json` так же, как он,
   и записывает, с какими аргументами его позвали. */
import { test, after, before } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { startPersonalComputer, registered, sleep } from './helpers.js';
import * as C from '../lib/occli.js';

const OB = 'https://opencode.ai';
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'occli-test-'));
const BIN = path.join(dir, 'opencode'), CALLS = path.join(dir, 'calls.jsonl'), PLAN = path.join(dir, 'plan.json');
/* план ответа: { events: [...] , code } — по одному на запуск; кончились — «ок» */
fs.writeFileSync(BIN, `#!/usr/bin/env node
const fs = require('fs');
fs.appendFileSync(${JSON.stringify(CALLS)}, JSON.stringify({ argv: process.argv.slice(2), cwd: process.cwd(), env: { au: process.env.OPENCODE_DISABLE_AUTOUPDATE, px: process.env.HTTPS_PROXY || process.env.https_proxy || '' } }) + '\\n');
let plan = []; try { plan = JSON.parse(fs.readFileSync(${JSON.stringify(PLAN)}, 'utf8')); } catch {}
const step = plan.shift() || { events: [{ type: 'text', part: { type: 'text', text: 'ок' } }] };
fs.writeFileSync(${JSON.stringify(PLAN)}, JSON.stringify(plan));
/* новую сессию создаёт сам клиент — со своим id */
const ses = process.argv.includes('--session') ? process.argv[process.argv.indexOf('--session') + 1] : 'ses_' + (0xffffffffffff - Date.now()).toString(16) + 'Real' + Math.random().toString(36).slice(2, 12);
for (const e of [{ type: 'step_start', part: { type: 'step-start' } }, ...step.events]) process.stdout.write(JSON.stringify({ timestamp: Date.now(), sessionID: ses, ...e }) + '\\n');
process.exitCode = step.code || 0;
`, { mode: 0o755 });
const plan = steps => fs.writeFileSync(PLAN, JSON.stringify(steps));
const calls = () => { try { return fs.readFileSync(CALLS, 'utf8').trim().split('\n').filter(Boolean).map(l => JSON.parse(l)); } catch { return []; } };
const arg = (c, k) => c.argv.includes(k) ? c.argv[c.argv.indexOf(k) + 1] : undefined;
const msgOf = c => c.argv[c.argv.indexOf('--') + 1];

let m;
/* прокси в окружении сервера (он достаётся командам агента) — клиенту OpenCode без прокси для моделей он не нужен */
before(async () => { m = await startPersonalComputer({ PERSONALCOMPUTER_OPENCODE: BIN, PERSONALCOMPUTER_OC_URL: 'http://127.0.0.1:9', HTTPS_PROXY: 'http://127.0.0.1:1', https_proxy: 'http://127.0.0.1:1' }); });
after(async () => { await m?.stop(); fs.rmSync(dir, { recursive: true, force: true }); });

test('разбор: какие модели бесплатные, -m с уровнем, метка сессии, ошибки клиента', () => {
  assert.ok(C.isFree({ raw: 'big-pickle', free: false }) && C.isFree({ raw: 'mimo-v2.6-flash-free' }) && C.isFree({ raw: 'x', free: true }));
  assert.ok(!C.isFree({ raw: 'claude-sonnet-5-5', free: false }) && !C.isFree({ raw: 'glm-free', go: true, free: true }) && !C.isFree(null));
  assert.equal(C.modelArg('big-pickle', ''), 'opencode/big-pickle');
  assert.equal(C.modelArg('deepseek-v4.1-flash-free', 'high'), 'opencode/deepseek-v4.1-flash-free#high');
  /* без метки — новая сессия (её создаст клиент) и вся переписка; с меткой — та же сессия и только новое */
  const H = [{ role: 'user', content: 'раз' }, { role: 'assistant', content: 'ответ 1', _occ: { s: 'ses_da2c6310bffeV63K8m7PBxlVKB', v: 2 } }, { role: 'user', content: 'два' }];
  const p = C.prompt(H);
  assert.equal(p.ses, 'ses_da2c6310bffeV63K8m7PBxlVKB'); assert.equal(p.text, 'два'); assert.equal(p.fresh, false);
  /* метка прежней версии (id придумали мы) — не продолжаем */
  const old = C.prompt([H[0], { ...H[1], _occ: { s: 'ses_0b29af8faffea2GTzojlwq6N4s' } }, H[2]]);
  assert.equal(old.ses, ''); assert.equal(old.fresh, true);
  const q = C.prompt([{ role: 'user', content: 'раз' }, { role: 'assistant', content: 'от другой модели' }, { role: 'user', content: [{ type: 'text', text: 'два' }] }]);
  assert.equal(q.ses, '');
  assert.equal(q.fresh, true);
  assert.match(q.text, /^раз\n\n\(ответ в этом чате[^\n]*\nот другой модели\n\nдва$/);
  /* слишком длинное — режем начало, конец остаётся */
  const long = C.prompt([{ role: 'user', content: 'я'.repeat(80000) + 'КОНЕЦ' }]);
  assert.ok(Buffer.byteLength(long.text) <= 100000 && long.text.endsWith('КОНЕЦ'));
  /* ошибки */
  const lim = C.failOf({ type: 'provider.free-limit', message: 'Free usage limit reached.', retryAfterMs: 1894000 }, 'big-pickle');
  assert.ok(lim.gate); assert.match(lim.human, /бесплатную модель «big-pickle»: лимит/); assert.match(lim.human, /32 мин/); assert.doesNotMatch(lim.human, /прокси/);
  assert.match(C.failOf({ type: 'provider.free-limit', message: 'Free usage limit reached.' }, 'big-pickle', true).human, /через прокси/);
  assert.ok(C.failOf({ type: 'provider.no-route', message: 'Variant unavailable for opencode/x: max' }, 'x').variant);
  assert.ok(C.failOf({ type: 'provider.no-route', message: 'Model unavailable: opencode/x' }, 'x').model);
});

test('чат: бесплатная модель — клиент на время задачи, продолжение той же сессии, инструменты в журнале', async () => {
  const c = await registered(m, 'occ1');
  const r = await c.json('/api/settings', { base: OB, model: 'big-pickle' }, 'PUT');
  assert.equal(r.status, 200, JSON.stringify(r.j));
  const st = await c.json('/api/settings', undefined, 'GET');
  assert.equal(st.j.ocCli, true);
  fs.rmSync(CALLS, { force: true });
  plan([{ events: [
    { type: 'tool_use', part: { type: 'tool', tool: 'shell', state: { status: 'completed', input: { command: 'ls -la', description: 'Смотрю файлы' }, output: 'a.txt', title: 'shell' } } },
    { type: 'text', part: { type: 'text', text: 'Готово: ' } },
    { type: 'text', part: { type: 'text', text: 'один файл.' } },
    { type: 'step_finish', part: { type: 'step-finish', reason: 'stop', cost: 0, tokens: { input: 1200, output: 30, cache: { read: 0, write: 0 } } } },
  ] }]);
  const done = c.events(evs => evs.some(e => e.ev === 'log' && e.d.kind === 'assistant' && /один файл/.test(e.d.text || '')), 20000);
  assert.equal((await c.json('/api/chat', { text: 'что в папке?' })).status, 200);
  const evs = await done;
  const L = evs.filter(e => e.ev === 'log').map(e => e.d);
  const tool = L.find(e => e.kind === 'tool');
  assert.ok(tool, 'инструмент клиента виден в журнале');
  assert.equal(tool.name, 'run_command'); assert.equal(tool.hint, 'ls -la'); assert.equal(tool.state, 'ok');
  assert.match(L.find(e => e.kind === 'assistant').text, /Готово: \n*один файл\./);
  let K = calls();
  assert.equal(K.length, 1);
  assert.deepEqual(K[0].argv.slice(0, 4), ['run', '--standalone', '--format', 'json']);
  assert.ok(K[0].argv.includes('--auto') && K[0].argv.includes('--archived'));
  assert.equal(arg(K[0], '-m'), 'opencode/big-pickle');
  assert.equal(msgOf(K[0]), 'что в папке?');
  assert.equal(K[0].env.au, '1', 'клиент сам не обновляется');
  assert.equal(K[0].env.px, '', 'прокси команд агента клиенту не достаётся');
  assert.equal(arg(K[0], '--session'), undefined, 'новую сессию создаёт сам клиент');
  assert.ok(K[0].cwd.includes(path.sep + 'work'), 'работает в папке пользователя: ' + K[0].cwd);

  /* второе сообщение — та же сессия, отправляется только новое */
  plan([{ events: [{ type: 'text', part: { type: 'text', text: 'второй ответ' } }] }]);
  const d2 = c.events(evs => evs.some(e => e.ev === 'log' && e.d.kind === 'assistant' && e.d.text === 'второй ответ'), 20000);
  await c.json('/api/chat', { text: 'а теперь?' });
  await d2;
  K = calls();
  assert.equal(K.length, 2);
  assert.match(arg(K[1], '--session'), /^ses_[0-9a-f]+Real/, 'продолжаем сессию, которую создал клиент');
  assert.equal(msgOf(K[1]), 'а теперь?');

  /* лимит бесплатных — понятная ошибка; уровень размышления не принят — повтор без него */
  plan([{ code: 1, events: [{ type: 'error', error: { type: 'provider.free-limit', message: 'Free usage limit reached.', retryAfterMs: 600000 } }] }]);
  const d3 = c.events(evs => evs.some(e => e.ev === 'log' && e.d.kind === 'error'), 20000);
  await c.json('/api/chat', { text: 'ещё' });
  const err = (await d3).filter(e => e.ev === 'log').map(e => e.d).find(e => e.kind === 'error');
  assert.match(err.text, /бесплатную модель «big-pickle»: лимит/);
});

test('без клиента: понятная подсказка обновиться', async () => {
  const k = await startPersonalComputer({ PERSONALCOMPUTER_OPENCODE: 'none', PERSONALCOMPUTER_OC_URL: 'http://127.0.0.1:9' });
  try {
    const c = await registered(k, 'occ2');
    await c.json('/api/settings', { base: OB, model: 'big-pickle' }, 'PUT');
    assert.equal((await c.json('/api/settings', undefined, 'GET')).j.ocCli, false);
    const d = c.events(evs => evs.some(e => e.ev === 'log' && e.d.kind === 'error'), 20000);
    await c.json('/api/chat', { text: 'привет' });
    const err = (await d).filter(e => e.ev === 'log').map(e => e.d).find(e => e.kind === 'error');
    assert.match(err.text, /официальный клиент OpenCode/);
  } finally { await k.stop(); }
});
void sleep;
