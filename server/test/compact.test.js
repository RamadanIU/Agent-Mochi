/* Сжатие контекста (compact.js): бюджет, распознавание переполнения, уровни A/B/C, сводка. Плюс то, на что оно опирается:
   полный вывод команд и ответов MCP в файле, сводка первой в новом чате на сайте (Qwen, DeepSeek) */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import * as CP from '../lib/compact.js';
import { tokens } from '../lib/ext.js';
import { execCommand, pruneOut, outFile, saveOut } from '../lib/runner.js';
import { fmtResult } from '../lib/mcp.js';
import { freshContent, names } from '../lib/webchat.js';

const call = (id, name, args) => ({ id, type: 'function', function: { name, arguments: JSON.stringify(args) } });
const big = (tag, n = 7000) => (tag + ' ').repeat(Math.ceil(n / (tag.length + 1))).slice(0, n);
/* пары «вызов → результат» не разорваны: у каждого результата его вызов — в той же части истории */
const paired = H => { const ids = new Set(); for (const m of H) { for (const c of m.tool_calls || []) ids.add(c.id); if (m.role === 'tool' && !ids.has(m.tool_call_id)) return false; } return true; };

test('настройки и бюджет: порог — доля окна с запасом на ответ, потолок, окно неизвестно — 128k, узнанное из ошибки — главнее', () => {
  assert.deepEqual(CP.cmpOpts({}), { auto: true, at: 80, cap: 200000 });
  assert.deepEqual(CP.cmpOpts({ cmp: { auto: false, at: 70, cap: 0 } }), { auto: false, at: 70, cap: 0 });
  /* мусор — значения по умолчанию */
  assert.deepEqual(CP.cmpOpts({ cmp: { at: 10, cap: 5 } }), { auto: true, at: 80, cap: 200000 });
  assert.deepEqual(CP.cmpOpts({ cmp: 'x' }), CP.CMP_DEF);
  const o = CP.cmpOpts({});
  assert.deepEqual(CP.budget(0, o), { W: 128000, T: 102400, known: false });
  /* миллион токенов — упираемся в потолок 200k: дальше каждый шаг слишком дорог */
  assert.equal(CP.budget(1048576, o).T, 200000);
  /* без потолка: 90% окна 8k — не больше, чем окно минус запас на ответ (1024) */
  assert.equal(CP.budget(8192, { at: 90, cap: 0 }).T, 7168);
  /* окно из ошибки провайдера меньше заявленного — считаем от него */
  const b = CP.budget(200000, o, 32768);
  assert.equal(b.W, 32768);
  assert.ok(b.known && b.T === Math.round(32768 * 0.8));
});

test('переполнение по тексту ошибки: окно и вход, но не потолок ответа и не лимит частоты', () => {
  const yes = [
    "This model's maximum context length is 128000 tokens. However, your messages resulted in 130123 tokens.",
    'prompt is too long: 210000 tokens > 200000 maximum',
    'Request Entity Too Large',
    'Range of input length should be [1, 98304]',
    'The input token count (1200000) exceeds the maximum number of tokens allowed (1048576).',
    'Request too large for gpt-4o in organization org-x on tokens per min (TPM): Limit 30000, Requested 45000. The input or output tokens must be reduced in order to run successfully.',
    '{"error":{"code":"context_length_exceeded"}}',
  ];
  const no = [
    'max_tokens is too large: 100000. This model supports at most 8192 completion tokens',
    'Rate limit reached for gpt-4o in organization org-x on tokens per min (TPM): Limit 30000, Used 29000, Requested 2000. Please try again in 2s.',
    'Too many tokens per minute, please slow down',
    /* vLLM: разговор занял 1000 из 32768 — не влез потолок ответа, сжатие не поможет */
    "This model's maximum context length is 32768 tokens. However, you requested 33000 tokens (1000 in the messages, 32000 in the completion).",
    'Invalid API key',
  ];
  for (const s of yes) assert.ok(CP.overflowText(s), s);
  for (const s of no) assert.ok(!CP.overflowText(s), s);
  assert.equal(CP.winFromError(yes[0]), 128000);
  assert.equal(CP.usedFromError(yes[0]), 130123);
  assert.equal(CP.winFromError(yes[1]), 200000);
  assert.equal(CP.usedFromError(yes[1]), 210000);
  assert.equal(CP.winFromError(yes[4]), 1048576);
  assert.equal(CP.winFromError(yes[5]), 30000);
  assert.equal(CP.usedFromError("maximum context length is 32768 tokens. However, you requested 40000 tokens (36000 in the messages, 4000 in the completion)."), 36000);
  /* модуль провайдера пометил сам (long) — верим; Cloudflare и «Стоп» — не переполнение */
  assert.ok(CP.isOverflow({ long: true, message: 'x' }));
  assert.ok(CP.isOverflow({ message: 'HTTP 400', detail: yes[0] }));
  assert.ok(!CP.isOverflow({ message: 'HTTP 400', detail: yes[0], cf: 'blocked' }));
  assert.ok(!CP.isOverflow({ name: 'AbortError', message: yes[0] }));
  assert.ok(!CP.isOverflow(null));
});

test('поправка оценки: только по большим запросам, плавно, в пределах 0,5–3', () => {
  assert.equal(CP.calib(0, 5000, 4000), 0, 'маленький запрос — не меряем');
  assert.equal(CP.calib(1.2, 5000, 4000), 1.2);
  assert.equal(CP.calib(0, 13000, 10000), 1.3);
  assert.equal(CP.calib(1, 20000, 10000), 1.3, 'новое значение весит 30%');
  assert.equal(CP.calib(0, 100000, 10000), 3, 'не больше 3');
  assert.equal(CP.calib(0, 1000, 10000), 0.5, 'не меньше 0,5');
});

test('уровень A: старые результаты → пометка с номером в архиве; свежие, непрочитанные и короткие — не трогаем', () => {
  const H = [{ role: 'user', content: 'сделай' }];
  /* три больших результата, потом восемь маленьких, потом ответ модели и результат, которого она ещё не видела */
  H.push({ role: 'assistant', content: '', tool_calls: [call('a', 'run_command', { command: 'cat a' }), call('b', 'read_file', { path: '/x/b.txt' }), call('c', 'run_command', { command: 'cat c' })] });
  for (const id of ['a', 'b', 'c']) H.push({ role: 'tool', tool_call_id: id, content: big('данные-' + id) });
  const small = Array.from({ length: 8 }, (_, i) => 's' + i);
  H.push({ role: 'assistant', content: '', tool_calls: small.map(id => call(id, 'run_command', { command: 'echo ' + id })) });
  for (const id of small) H.push({ role: 'tool', tool_call_id: id, content: 'ok ' + id });
  H.push({ role: 'assistant', content: 'ещё', tool_calls: [call('z', 'run_command', { command: 'cat z' })] });
  H.push({ role: 'tool', tool_call_id: 'z', content: big('свежее') });
  const before = JSON.stringify(H);
  const dry = CP.clearOld(H, { dry: true });
  assert.equal(dry.n, 3);
  assert.ok(dry.freed > 5000, 'освободится ' + dry.freed);
  assert.equal(JSON.stringify(H), before, 'dry ничего не меняет');
  const arc = [];
  const r = CP.clearOld(H, { need: 3000, arc: x => { arc.push(x); return arc.length; } });
  /* хватило двух — третий остался */
  assert.equal(r.n, 2);
  assert.equal(arc.length, 2);
  assert.deepEqual(arc.map(x => [x.k, x.name, x.arg]), [['res', 'run_command', 'cat a'], ['res', 'read_file', '/x/b.txt']]);
  assert.ok(arc[0].text.startsWith('данные-a'));
  const a = H.find(m => m.tool_call_id === 'a');
  assert.match(a.content, /^\[Результат run_command · cat a убран из контекста, чтобы освободить место \(~\d+ токенов\)\. Нужен снова — повтори вызов или возьми его из архива: search_history с get: 1\.\]$/);
  assert.deepEqual(Object.keys(a._clr).sort(), ['a', 'n']);
  assert.ok(H.find(m => m.tool_call_id === 'c').content.startsWith('данные-c'));
  assert.ok(H.find(m => m.tool_call_id === 'z').content.startsWith('свежее'), 'результат после последнего ответа модели не трогаем');
  assert.ok(small.every(id => H.find(m => m.tool_call_id === id).content === 'ok ' + id));
  /* второй проход не трогает уже убранное */
  CP.clearOld(H, { arc: x => { arc.push(x); return arc.length; } });
  assert.equal(arc.length, 3);
  assert.ok(paired(H));
});

test('уровень A: большие аргументы вызовов (содержимое write_file) → пометка, JSON остаётся корректным', () => {
  const H = [{ role: 'user', content: 'запиши' },
    { role: 'assistant', content: '', tool_calls: [call('w', 'write_file', { path: '/x/big.txt', content: big('строка', 9000) })] },
    { role: 'tool', tool_call_id: 'w', content: 'Записано: /x/big.txt' },
    { role: 'assistant', content: 'готово' }];
  const arc = [];
  const r = CP.clearOld(H, { keep: 0, arc: x => { arc.push(x); return 7; } });
  assert.equal(r.n, 1);
  const a = JSON.parse(H[1].tool_calls[0].function.arguments);
  assert.equal(a.path, '/x/big.txt');
  assert.equal(a.content, '[убрано из контекста: 9000 символов]');
  assert.equal(H[1]._clr.a, 7);
  assert.equal(arc[0].k, 'args');
  assert.ok(arc[0].text.includes('строка строка'));
});

test('где резать: по началу хода, пары «вызов → результат» не рвутся, сводка в хвост не попадает', () => {
  const H = [CP.sumMsg('прежняя', { n: 3 })];
  for (let i = 0; i < 6; i++) {
    H.push({ role: 'user', content: 'задача ' + i + ' ' + big('u' + i, 2000) });
    H.push({ role: 'assistant', content: '', tool_calls: [call('t' + i, 'run_command', { command: 'ls' })] });
    H.push({ role: 'tool', tool_call_id: 't' + i, content: big('r' + i, 3000) });
    H.push({ role: 'assistant', content: 'итог ' + i });
  }
  for (const keep of [10, 500, 2000, 5000, 100000]) {
    const cut = CP.pickCut(H, keep);
    assert.ok(cut > 0 && cut < H.length, 'keep ' + keep + ': ' + cut);
    assert.ok(['user', 'assistant'].includes(H[cut].role));
    assert.ok(paired(H.slice(cut)), 'хвост с целыми парами при keep ' + keep);
  }
  /* хвост ~ keep: предпочитаем начало сообщения пользователя */
  const cut = CP.pickCut(H, 2500);
  assert.equal(H[cut].role, 'user');
  assert.equal(CP.pickCut([{ role: 'user', content: 'одно' }], 10), -1, 'пересказывать нечего');
  assert.equal(CP.pickCut([CP.sumMsg('с', {}), { role: 'user', content: 'одно' }], 10), -1);
});

test('сводка: подсказка по разделам, порции по границам сообщений, оригинал убранного — из архива, ответ модели чистится', () => {
  const H = [{ role: 'user', content: '[во время работы] поправь', _mid: 1 }, { role: 'assistant', content: 'ок', tool_calls: [call('x', 'read_file', { path: '/a.txt' })] },
    { role: 'tool', tool_call_id: 'x', content: '[Результат read_file убран]', _clr: { a: 5, n: 900 } }];
  const fn = CP.callIndex(H);
  const one = m => CP.renderOne(m, { fn, orig: m => m._clr ? 'ОРИГИНАЛ ИЗ АРХИВА' : null });
  assert.equal(one(H[0]), '### Пользователь (написал во время работы)\nпоправь');
  assert.match(one(H[1]), /^### Агент\nок\n→ вызов read_file \{"path":"\/a\.txt"\}$/);
  assert.equal(one(H[2]), '### Результат read_file\nОРИГИНАЛ ИЗ АРХИВА');
  const parts = CP.chunks([...H, ...H, ...H], 40, one);
  assert.ok(parts.length >= 2);
  assert.equal(parts.flatMap(p => p.msgs).length, 9, 'каждое сообщение — ровно в одной порции');
  assert.ok(parts.every(p => p.tok > 0 && p.text));
  const ask = CP.sumAsk({ prev: 'старая сводка', part: 'кусок', words: 500, last: false });
  for (const s of ['старая сводка', 'кусок', '## Цель', '## Файлы и данные', '## Дальше', 'за ней будет продолжение', '[секрет]', 'не больше 500 слов']) assert.ok(ask.includes(s), s);
  assert.equal(CP.wordsFor(100), 300);
  assert.equal(CP.wordsFor(1e6), 2000);
  /* сводка — сообщение пользователя с меткой; текст достаётся обратно без шапки */
  const m = CP.sumMsg('## Цель\nX', { n: 4 });
  assert.equal(m.role, 'user');
  assert.ok(m.content.startsWith(CP.SUM_TAG) && m.content.includes('search_history'));
  assert.ok(!CP.sumMsg('Y', {}, { search: false }).content.includes('search_history'));
  assert.equal(CP.sumText(m), '## Цель\nX');
  assert.equal(CP.cleanSum('<think>хм</think>\n```markdown\n## Цель\nX\n```'), '## Цель\nX');
  assert.equal(CP.cleanSum('<think>только мысли'), '');
  assert.equal(CP.cleanSum(CP.SUM_TAG + ' шапка\n\n## Цель\nY'), '## Цель\nY');
  /* без модели — выдержки: сообщения пользователя и последние ответы */
  const d = CP.digest('прежнее', [{ role: 'user', content: 'первое' }, { role: 'assistant', content: 'ответ' }, { role: 'user', content: '[во время работы] второе' }], 'HTTP 500');
  for (const s of ['## Прежняя сводка', 'прежнее', '- первое', '- второе', '- ответ', 'HTTP 500', 'search_history']) assert.ok(d.includes(s), s);
});

test('уровень C: огромное сообщение — начало и конец, оригинал в архиве; ответ модели без лишнего — не трогаем', () => {
  const H = [{ role: 'user', content: big('вставка', 40000) }, { role: 'assistant', content: 'коротко' },
    { role: 'assistant', content: '', tool_calls: [call('q', 'run_command', { command: 'x' })] }, { role: 'tool', tool_call_id: 'q', content: big('вывод', 30000) }];
  const arc = [];
  const r = CP.clipHuge(H, { max: 2000, arc: x => { arc.push(x); return arc.length; } });
  assert.equal(r.n, 2);
  assert.equal(arc.length, 2);
  assert.ok(tokens(H[0].content) < 2600 && tokens(H[3].content) < 2600);
  assert.match(H[0].content, /сокращено \d+ символов, чтобы поместиться в контекст; целиком — search_history с get: 1/);
  assert.equal(H[3]._clr.a, 2, 'результат помнит, где оригинал');
  assert.equal(H[1].content, 'коротко');
  assert.ok(!H[2]._clr);
});

test('полный вывод команды — в файле: модели начало и конец со ссылкой; короткий — без файла; старые файлы уходят', async t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pc-out-')), out = path.join(dir, '.pc', 'out');
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const run = cmd => new Promise(ok => execCommand({ cmd, cwd: dir, out, root: dir }, ok));
  const r = await run("for i in $(seq 1 6000); do printf 'строка %s \\033[31mкрасная\\033[0m\\n' $i; done");
  assert.equal(r.code, 0);
  assert.ok(r.file && r.file.startsWith(out + path.sep), r.file);
  assert.ok(r.out.includes('весь вывод — в файле ' + r.file));
  assert.ok(r.out.length < 17000);
  const full = fs.readFileSync(r.file, 'utf8');
  assert.equal(full.split('\n').filter(Boolean).length, 6000);
  assert.ok(full.includes('строка 3000 красная') && !full.includes('\x1b'), 'целиком и без цветов');
  const s = await run('echo коротко');
  assert.equal(s.out, 'коротко');
  assert.equal(s.file, undefined);
  /* папка не разрастается: не больше заданного числа файлов */
  for (let i = 0; i < 5; i++) fs.writeFileSync(path.join(out, 'cmd-old-' + i + '.log'), 'x');
  pruneOut(out, 3);
  assert.equal(fs.readdirSync(out).length, 3);
  /* вне рабочей папки (root) — без файла, но вывод тот же */
  const o = await new Promise(ok => execCommand({ cmd: 'seq 1 9000', cwd: dir, out, root: path.join(dir, 'нет') }, ok));
  assert.equal(o.file, undefined);
  assert.match(o.out, /пропущено \d+ символов\)/);
});

test('папка для полного вывода — во владении агента: симлинк за пределы рабочей папки не проходит', t => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'pc-root-')), away = fs.mkdtempSync(path.join(os.tmpdir(), 'pc-away-'));
  t.after(() => { fs.rmSync(root, { recursive: true, force: true }); fs.rmSync(away, { recursive: true, force: true }); });
  const user = path.join(root, 'alice');
  fs.mkdirSync(user);
  /* обычный случай: папки создаются, файл пишется */
  const f = saveOut(path.join(user, '.pc', 'out'), 'весь ответ', 'mcp', 'txt', root);
  assert.ok(f && f.startsWith(path.join(user, '.pc', 'out') + path.sep), f);
  assert.equal(fs.readFileSync(f, 'utf8'), 'весь ответ');
  /* .pc → чужая папка: ни файла, ни новых папок, ни чистки там */
  fs.rmSync(path.join(user, '.pc'), { recursive: true });
  fs.writeFileSync(path.join(away, 'mcp-2020-01-01-00-00-00-aaaaaa.txt'), 'чужое');
  fs.symlinkSync(away, path.join(user, '.pc'));
  assert.equal(saveOut(path.join(user, '.pc', 'out'), 'x', 'mcp', 'txt', root), null);
  assert.equal(outFile(path.join(user, '.pc'), 'mcp', 'txt', root), null);
  assert.deepEqual(fs.readdirSync(away), ['mcp-2020-01-01-00-00-00-aaaaaa.txt']);
  /* симлинк-файл с подходящим именем чистка не трогает (и то, куда он ведёт) */
  fs.rmSync(path.join(user, '.pc'));
  const out = path.join(user, '.pc', 'out');
  fs.mkdirSync(out, { recursive: true });
  fs.symlinkSync(path.join(away, 'mcp-2020-01-01-00-00-00-aaaaaa.txt'), path.join(out, 'mcp-2019-01-01-00-00-00-bbbbbb.txt'));
  pruneOut(out, 0);
  assert.ok(fs.existsSync(path.join(away, 'mcp-2020-01-01-00-00-00-aaaaaa.txt')));
  assert.ok(fs.lstatSync(path.join(out, 'mcp-2019-01-01-00-00-00-bbbbbb.txt')).isSymbolicLink());
});

test('ответ MCP: длинный — начало и конец, целиком — в файле', () => {
  const text = 'НАЧАЛО ' + 'x'.repeat(30000) + ' КОНЕЦ';
  let saved = '';
  const r = fmtResult({ content: [{ type: 'text', text }] }, 14000, t => { saved = t; return '/w/.pc/out/mcp-1.txt'; });
  assert.equal(saved, text);
  assert.ok(r.startsWith('НАЧАЛО') && r.endsWith('КОНЕЦ'));
  assert.ok(r.includes('весь ответ — в файле /w/.pc/out/mcp-1.txt'));
  assert.ok(r.length < 14200);
  /* сохранить не вышло — просто начало и конец */
  assert.ok(!fmtResult({ content: [{ type: 'text', text }] }, 14000, () => { throw new Error('x'); }).includes('в файле'));
  assert.equal(fmtResult({ content: [{ type: 'text', text: 'ok' }], isError: true }), 'Ошибка: ok');
});

test('новый чат на сайте (Qwen, DeepSeek) после сжатия: сводка первой и целиком, даже когда места мало', () => {
  const H = [CP.sumMsg('СВОДКА-НАЧАЛО ' + 'с'.repeat(3000) + ' СВОДКА-КОНЕЦ', { n: 10 })];
  for (let i = 0; i < 30; i++) H.push({ role: 'user', content: 'вопрос ' + i + ' ' + 'в'.repeat(2000) }, { role: 'assistant', content: 'ответ ' + i });
  H.push({ role: 'user', content: 'сейчас' });
  const c = freshContent(H, 'ИНСТРУКЦИЯ', names(H), { max: 20000 });
  assert.ok(c.includes('СВОДКА-НАЧАЛО') && c.includes('СВОДКА-КОНЕЦ'));
  assert.ok(c.indexOf('СВОДКА-НАЧАЛО') < c.indexOf('ответ 29'), 'сводка — до остальной переписки');
  assert.ok(c.endsWith('сейчас'));
  assert.ok(!c.includes('### Пользователь\n' + CP.SUM_TAG), 'сводка — не «сообщение пользователя»');
});
