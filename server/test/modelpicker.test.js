/* Окно выбора модели (Настройки → Модель): вместо выпадающего списка — окно с поиском, фильтрами, группами и пометками.
   Страница и client.js проверяются по исходникам (браузера в тестах нет), чистая логика окна — исполняется как есть */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const root = new URL('../../', import.meta.url);
const read = p => fs.readFileSync(new URL(p, root), 'utf8');
const html = read('index.html'), cl = read('server/public/client.js'), mod = read('server/public/theme-modern.css');
const j = x => JSON.parse(JSON.stringify(x));

test('окно выбора модели: у поля — кнопка «Список», старого выпадающего списка (#ml) нигде нет', () => {
  assert.match(html, /<span class="fx"><input id="c-model"[^>]*><button type="button" class="mpo" id="c-mpick" aria-haspopup="dialog"/);
  assert.doesNotMatch(html, /id="ml"|showModels|#ml\b/);
  assert.doesNotMatch(cl, /#ml\b|mdlLabel/);
  assert.doesNotMatch(mod, /#ml\b/);
  /* окно строится один раз и открывается и у основной модели, и у субагента; select субагента спрятан и хранит значение */
  assert.match(cl, /\$\('#c-mpick'\)\.onclick = \(\) => mpOpen\(/);
  assert.match(cl, /\$\('#sa-pick'\)\.onclick = \(\) => mpOpen\(/);
  assert.match(cl, /<select id="sa-model" hidden><\/select>/);
  /* имя по-прежнему можно вписать руками: выбор из окна шлёт полю input и change, на них висят подсказки провайдеров */
  assert.match(cl, /for \(const t of \['input', 'change'\]\) mi\(\)\.dispatchEvent\(new Event\(t, \{ bubbles: true \}\)\)/);
  assert.match(cl, /e\.key === 'ArrowDown'[^\n]*\$\('#c-mpick'\)\.click\(\)/);
  /* подсказка под полем больше не зовёт «нажать на поле» */
  assert.doesNotMatch(cl, /нажми на поле/);
});

test('окно выбора модели: стили — только токены темы (пиксельные темы и «Современная»)', () => {
  const css = cl.slice(cl.indexOf('/* окно выбора модели (Настройки'), cl.indexOf('`;\ndocument.head.append(css);'));
  const rules = [...css.split('\n'), ...mod.split('\n').filter(l => /\.mp(o|b|-)|#mp-|dialog\.mp|\.mp\[/.test(l))].filter(l => /^(:root\[data-theme=modern\] )?(\.mp|#mp-|dialog\.mp|@media[^{]*\{(:root\[data-theme=modern\] )?\.mp)/.test(l));
  assert.ok(rules.length >= 40, 'правил: ' + rules.length);
  for (const r of rules) assert.doesNotMatch(r.replace(/var\(--[\w-]+\)/g, ''), /#[0-9a-f]{3,8}\b|rgba?\(|hsla?\(/i, r);
  /* «Современная» подменяет значки окна своими, пиксельные остаются прежними */
  assert.match(mod, /:root\[data-theme=modern\]\{--mp-find:var\(--m-search\);--mp-list:var\(--m-listv\)\}/);
});

/* логика окна без DOM: от «Окно выбора модели» до mpHl — константы и чистые функции */
const L = vm.runInNewContext(cl.slice(cl.indexOf('/* ---------- Окно выбора модели'), cl.indexOf('function mpHl')) + '\n({ mpRank, mpGroups, mpSubItem, mpBadges, mpCtx, mpPrep })', {});

test('окно выбора модели: контекст, ранжирование поиска', () => {
  assert.equal(L.mpCtx(131072), '128K');
  assert.equal(L.mpCtx(262144), '256K');
  assert.equal(L.mpCtx(2 * 1048576), '2 млн');
  const it = (id, name = id) => ({ id, name });
  /* точное совпадение выше «начинается с», оно — выше «содержит»; после «/» тоже считается началом имени */
  assert.equal(L.mpRank(it('gpt-4o'), 'gpt-4o'), 0);
  assert.equal(L.mpRank(it('openai/gpt-4o', 'GPT-4o'), 'gpt-4o'), 0);
  assert.equal(L.mpRank(it('gpt-4o-mini'), 'gpt-4o'), 1);
  assert.equal(L.mpRank(it('openai/gpt-4o-mini'), 'gpt'), 1);
  assert.equal(L.mpRank(it('azure/o3-gpt'), 'gpt'), 2);
  /* поиск идёт по имени, id и владельцу сразу */
  const [x] = L.mpPrep([{ id: 'meta/llama-3.1-70b', name: 'Llama 3.1 70B', group: 'meta' }]);
  assert.ok(x.hay.includes('llama') && x.hay.includes('meta/') && x.hay.includes('70b'));
});

test('окно выбора модели: группы по владельцу — только когда они есть и их хотя бы две', () => {
  const mk = (n, g) => Array.from({ length: n }, (_, i) => ({ id: (g ? g + '/' : '') + 'm' + i, name: 'm' + i, group: g || '' }));
  assert.equal(L.mpGroups([...mk(3, 'a'), ...mk(3, 'b')]), null, 'мало моделей — один список');
  assert.equal(L.mpGroups(mk(12, 'a')), null, 'один владелец — группа не нужна');
  assert.equal(L.mpGroups(mk(12, '')), null, 'владельцев нет (OpenAI, Kiro) — один список');
  assert.equal(L.mpGroups([...mk(2, 'a'), ...mk(2, 'b'), ...mk(8, '')]), null, 'владелец у меньшинства — один список');
  const g = j(L.mpGroups([...mk(5, 'meta'), ...mk(4, 'openai'), { id: 'solo', name: 'solo', group: '' }]));
  assert.deepEqual(g.map(x => [x[0], x[1].length]), [['meta', 5], ['openai', 4], ['другие', 1]], 'порядок — как в списке, «другие» последними');
});

test('окно выбора модели: пометки и теги субагента', () => {
  const kinds = it => j(L.mpBadges(it)).map(b => b[0] + ':' + b[1]);
  assert.deepEqual(kinds({ free: true, img: true, think: true, tools: false, ctx: 131072 }), ['free:бесплатно', 'img:картинки', 'think:размышляет', 'warn:без инструментов', 'ctx:128K']);
  assert.deepEqual(kinds({ id: 'x', name: 'x' }), [], 'о модели ничего не известно — пометок нет');
  assert.deepEqual(kinds({ rate: 1.5 }), ['rate:×1,5'], 'расход кредитов Kiro');
  assert.deepEqual(kinds({ rate: 0 }), [], 'rate 0 — бесплатно, но флаг free ставит разбор списка');
  assert.deepEqual(kinds({ q: 0 }), ['warn:лимит исчерпан']);
  assert.deepEqual(kinds({ q: 0.42 }), ['rate:42% лимита']);
  /* теги из api/subagent → строка окна */
  const s = j(L.mpSubItem({ id: 'meta/llama-4', name: 'Llama 4', tool_calling: false, context: 65536, tags: ['free', 'vision', 'reasoning', 'recommended', 'main-agent', 'limit-exhausted'] }));
  assert.deepEqual(s, { id: 'meta/llama-4', name: 'Llama 4', group: 'meta', free: true, img: true, think: true, tools: false, ctx: 65536, rec: true, main: true, q: 0 });
  const p = j(L.mpSubItem({ id: 'gpt-4o' }));
  assert.equal(p.name, 'gpt-4o'); assert.equal(p.group, ''); assert.equal(p.tools, undefined); assert.equal(p.q, undefined);
});
