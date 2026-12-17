/* Быстрый старт: лёгкая страница без встроенного Linux, экран загрузки
   и агент, который не ждёт подключения к поиску в интернете; поиск — предустановленный MCP-сервер */
import { test, after, before } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import vm from 'node:vm';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { fakeModel, startPersonalComputer, registered } from './helpers.js';
import { MCP_GRACE } from '../lib/ext.js';

const here = path.dirname(fileURLToPath(import.meta.url));
let m, model, mcp, c, mode = 'hang';
const seen = [], calls = [];

before(async () => {
  model = await fakeModel(body => {
    const last = body.messages[body.messages.length - 1];
    if (last.role === 'user' && String(last.content).startsWith('поищи')) return { tools: [{ name: 'search__web_search', args: { q: 'погода' } }] };
    return { text: 'ок' };
  });
  /* поиск в интернете (MCP): «hang» — принимает запрос и молчит, «ok» — отвечает */
  mcp = http.createServer(async (req, res) => {
    let b = ''; for await (const ch of req) b += ch;
    const msg = JSON.parse(b || '{}');
    seen.push(msg.method);
    if (msg.method === 'tools/call') calls.push(msg.params);
    if (mode === 'hang') return;
    if (msg.id === undefined) { res.writeHead(202); return res.end(); }
    const result = msg.method === 'initialize' ? { protocolVersion: msg.params.protocolVersion, capabilities: {}, serverInfo: { name: 'search' } }
      : msg.method === 'tools/list' ? { tools: [{ name: 'web_search', description: 'Поиск в интернете', inputSchema: { type: 'object', properties: { q: { type: 'string' }, session_id: { type: 'string' } }, required: ['q', 'session_id'] } }] }
      : { content: [{ type: 'text', text: 'нашлось' }] };
    res.writeHead(200, { 'content-type': 'application/json', 'mcp-session-id': 's1' });
    res.end(JSON.stringify({ jsonrpc: '2.0', id: msg.id, result }));
  });
  await new Promise(ok => mcp.listen(0, '127.0.0.1', ok));
  m = await startPersonalComputer({ PERSONALCOMPUTER_SEARCH_MCP: 'http://127.0.0.1:' + mcp.address().port + '/mcp' });
  c = await registered(m, 'boot');
  await c.json('/api/settings', { base: model.url, key: 'k', model: 'fake-1' }, 'PUT');
});
after(async () => { await m?.stop(); model?.close(); mcp?.closeAllConnections(); mcp?.close(); });

/* отправить сообщение и дождаться конца задачи; → сколько ждали, мс */
async function ask(text) {
  let ready; const rp = new Promise(r => ready = r);
  const w = c.events(evs => {
    if (evs.some(e => e.ev === 'snap')) ready();
    const k = evs.findIndex(e => e.ev === 'run' && e.d.running === true);
    return k >= 0 && evs.slice(k).some(e => e.ev === 'run' && e.d.running === false);
  }, 20000);
  await rp;
  const t0 = Date.now();
  assert.equal((await c.json('/api/chat', { text })).status, 200);
  await w;
  return Date.now() - t0;
}
const tools = () => (model.calls[model.calls.length - 1].body.tools || []).map(t => t.function.name);

test('страница — без встроенного Linux, скрипты целы и разрешены CSP', async () => {
  const r = await fetch(m.base + '/', { headers: { 'accept-encoding': 'br' } });
  const t = await r.text();
  assert.ok(t.length < 700 * 1024, 'страница весит ' + t.length);
  assert.doesNotMatch(t, /H4sIAAAAAAAC|const (BIOS|VGA|ALP)=|new V86\(|libv86|wisps?:\/\//); /* ни образа, ни эмулятора, ни его сети */
  assert.match(t, /<div id="boot"/);
  const csp = r.headers.get('content-security-policy');
  const scripts = [...t.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(x => x[1]);
  assert.ok(scripts.length >= 5);
  for (const s of scripts) {
    new vm.Script(s);
    assert.ok(csp.includes(`'sha256-${crypto.createHash('sha256').update(s).digest('base64')}'`), 'скрипт без хеша в CSP');
  }
});

test('тема «Современная»: стили отдаёт сервер, страница их подключает, тема есть в настройках', async () => {
  const r = await fetch(m.base + '/theme-modern.css');
  assert.equal(r.status, 200);
  assert.match(r.headers.get('content-type'), /^text\/css/);
  assert.match(await r.text(), /:root\[data-theme=modern\]\{/);
  const src = fs.readFileSync(path.join(here, '..', '..', 'index.html'), 'utf8');
  assert.match(src, /<link rel="stylesheet" href="theme-modern\.css">/);
  assert.match(src, /role="radio" data-t="modern"/);
  assert.match(src, /\['boy','lamp','modern'\]\.includes\(t\)/);
});

test('тема «Современная»: компьютер — векторный ноутбук (pet-modern.js), в остальных темах — прежний пиксельный', async () => {
  const r = await fetch(m.base + '/pet-modern.js');
  assert.equal(r.status, 200);
  assert.match(r.headers.get('content-type'), /^text\/javascript/);
  const js = await r.text();
  const src = fs.readFileSync(path.join(here, '..', '..', 'index.html'), 'utf8');
  /* подключён до скрипта компьютера, движок отдаёт ему кадр только в современной теме; офлайн-кэш его хранит */
  assert.ok(src.indexOf('<script src="pet-modern.js"></script>') > 0 && src.indexOf('<script src="pet-modern.js"></script>') < src.indexOf('const room=window.personalComputerRoom='));
  assert.match(src, /const MD=\(\)=>skin==='modern'&&window\.PCModern;/);
  assert.match(src, /const md=MD\(\);if\(md\)return md\.draw\(ctx,\{/);
  assert.match(fs.readFileSync(path.join(here, '..', '..', 'sw.js'), 'utf8'), /'\.\/pet-modern\.js'/);

  /* каждый экран, лицо и картинка рисуются без ошибок (холст — заглушка, которая принимает любые вызовы) */
  const errors = [];
  const ctx2d = cv => new Proxy({ canvas: cv }, {
    get(t, k) {
      if (k in t) return t[k];
      if (k === 'measureText') return s => ({ width: String(s).length * 4 });
      if (k === 'createImageData') return (w, h) => ({ data: new Uint8ClampedArray(w * h * 4) });
      if (typeof k === 'string' && k.startsWith('create')) return () => ({ addColorStop() {} });
      return () => {};
    },
    set(t, k, v) { t[k] = v; return true; },
  });
  const canvas = () => { const c = { width: 300, height: 150, getBoundingClientRect: () => ({ width: 76, height: 76 }) }; const x = ctx2d(c); c.getContext = () => x; return c; };
  const sb = { matchMedia: () => ({ matches: false }), document: { createElement: canvas, documentElement: { dataset: { theme: 'modern' } } }, performance, console: { error: (...a) => errors.push(a.join(' ')) } };
  sb.window = sb;
  vm.runInNewContext(js, sb);
  const P = sb.PCModern;
  assert.deepEqual([...P.box], [75, 68, 106, 92]);
  const main = canvas(), g = main.getContext(); main.width = 115; main.height = 100;
  const pal = ['#03130a', '#145128', '#2fae57', '#72ff9b', '#e3ffe9'];
  let T = 0;
  const frame = (st, d = {}, t = 1, extra = {}) => {
    T += 0.05;
    P.draw(g, { d: { bx: 0, by: -3, sx: 1, sy: 1, rot: 0.03, face: {}, ...d }, st, t, T, dt: 0.05, cur: extra.cur || 'idle', TH: pal, THEMES: { white: [], black: [] }, keys: new Float32Array(64).fill(0.1),
      live: { cmd: 'ls -la /var/log', res: extra.res ?? null, bar: 'NOTES.MD', q: 'ПОГОДА', ans: 'Готово! Вот **ответ**.', pct: extra.pct ?? null }, PS: [{ type: 'heart', x: 120, y: 90, life: 0.5, max: 1 }, { type: 'confetti', x: 110, y: 100, life: 0.5, max: 1, col: '#fff', seed: 0.3 }, { type: 'z', x: 150, y: 80, life: 1, max: 2 }],
      look: { x: 1, y: -1 }, bl: 0.4, term: { lines: ['PC TERM V2', '>help'], buf: 'snake' },
      snake: { b: [[3, 3], [2, 3], [1, 3], [31, 3]], d: [1, 0], a: [9, 9], score: 2, dead: extra.dead || 0 },
      tetris: { g: Array.from({ length: 11 }, (_, j) => Array(10).fill(j > 8 ? 2 : 0)), p: { sh: [[1, 1], [1, 1]], x: 3, y: 2, v: 3 }, flash: 0.1, lines: 4 },
      pong: { x: 30, y: 25, a: 25, b: 30, sa: 1, sb: 2 }, power: 1, shake: 1, note: 0.2, ...extra.o });
  };
  for (const app of ['shell', 'answer', 'listen', 'wait', 'plan', 'search', 'browse', 'read', 'process', 'analyze', 'code', 'write', 'build', 'test', 'debug',
    'download', 'upload', 'send', 'memory', 'translate', 'draw', 'calc', 'calendar', 'music', 'update', 'game', 'pong', 'terminal'])
    for (const t of [0.05, 1.2, 3.3, 7.9]) frame({ mode: 'app', app, label: 'Окно', loop: app === 'write' ? 10 : 0 }, { face: { l: 'h' } }, t, { res: t > 3 ? 'ok' : null, dead: app === 'game' && t > 3 ? 1 : 0 });
  for (const t of [1, 12, 20, 30]) frame({ mode: 'app', app: 'saver' }, { mode: 'raw' }, t);
  for (const full of ['check', 'err', 'off', 'boot', 'bsod', 'matrix', 'demo', 'credits', 'answer', 'rmrf', 'sudo', 'cheat'])
    for (const t of [0.1, 1.2, 2.2, 3.5]) frame({ mode: 'full', full }, {}, t);
  const eyes = ['n', 'up', 'd', 'w', 'scared', 'o', 'f', 't', 'ang', 'h', 'c', 'line', 'blink', 'heart', 'star', 'x', 'sp', '$', 'sq'];
  const mouths = ['smile', 'grin', 'flat', 'o', 'O', 'wavy', 'frown', 'cat', 'tongue', 'small', 'smirk', 'whistle', 'teeth', 'talk', 'pant'];
  eyes.forEach((l, i) => frame({}, { face: { l, r: eyes[(i + 3) % eyes.length], m: mouths[i % mouths.length], mo: 0.7, brow: ['up', 'ang', 'sad', 'flat', 'skep'][i % 5], blush: 1, sweat: 1, tear: 1, anger: 1, hand: 1, zz: 1, mug: 0.95, glasses: 0.5, text: 'DEAL WITH IT' }, thought: 1, rainCloud: 1, led: 3 }, 2, { cur: ['sleeping', 'listening', 'scared', 'hello'][i % 4] }));
  /* экран загрузки: тот же ноутбук в своём холсте */
  const boot = canvas(); P.mirror(boot.getContext());
  assert.equal(boot.width, 76);
  assert.deepEqual(errors, []);
  assert.ok(P.dbg().lid > 0, 'крышка не открылась');
  /* попадания: наклейка-радуга (титры), клавиатура (печатать), остальное — погладить */
  assert.equal(P.hit(128 + 35, 156 - 6, { bx: 0, by: 0 }), 'badge');
  assert.equal(P.hit(128, 156 - 13, { bx: 0, by: 0 }), 'keyboard');
  assert.equal(P.hit(128, 156 - 45, { bx: 0, by: 0 }), 'pc');
});

/* песочница темы «Космос»: холст — заглушка, которая принимает любые вызовы (пишет их в calls), видеокарта — своя заглушка или нет её;
   карточки тем в настройках — как в index.html; cfg, save и applyTheme — общие переменные его скрипта настроек */
const cosmosBox = ({ gl = null } = {}) => {
  const errors = [], listeners = {}, calls = [], dataset = { theme: 'modern' }, saved = [];
  const ctx2d = cv => new Proxy({ canvas: cv }, {
    get(t, k) {
      if (k in t) return t[k];
      if (k === 'measureText') return s => ({ width: String(s).length * 4 });
      if (typeof k === 'string' && k.startsWith('create')) return () => ({ addColorStop() {} });
      return (...a) => { calls.push(k); };
    },
    set(t, k, v) { t[k] = v; return true; },
  });
  const canvas = () => { const c = { width: 300, height: 150, getBoundingClientRect: () => ({ left: 10, top: 10, width: 76, height: 76 }), addEventListener() {} }; const x = ctx2d(c); c.getContext = k => k === '2d' || !gl ? x : gl; return c; };
  const btn = t => { const b = { dataset: { t }, attrs: {}, classList: { on: false, toggle(_, v) { b.on = v; } }, setAttribute(k, v) { b.attrs[k] = v; } }; b.onclick = () => { sb.cfg.theme = t; sb.save(); sb.applyTheme(t); }; return b; };
  const tg = { buttons: ['girl', 'boy', 'lamp', 'modern'].map(btn), querySelector: s => tg.buttons.find(b => s === '[data-t=cosmos]' && b.dataset.t === 'cosmos') || null, querySelectorAll: () => tg.buttons, append: b => tg.buttons.push(b) };
  const sb = {
    matchMedia: () => ({ matches: false, addEventListener() {} }), performance, setTimeout: f => f(),
    localStorage: { getItem: () => JSON.stringify({ theme: 'modern', cosmos: true }) },
    MutationObserver: class { observe() {} },
    document: { readyState: 'complete', documentElement: { dataset }, querySelector: s => s === '.tg' ? tg : null, addEventListener: (k, f) => { listeners[k] = f; },
      createElement: n => n === 'canvas' ? canvas() : Object.assign(btn(''), { type: '', set innerHTML(v) { this.html = v; } }) },
    console: { error: (...a) => errors.push(a.join(' ')) },
    cfg: { theme: 'modern', cosmos: true }, save: () => saved.push({ ...sb.cfg }), applyTheme: t => { dataset.theme = t; },
  };
  sb.window = sb;
  const root = path.join(here, '..', '..'), pub = f => fs.readFileSync(path.join(root, 'server', 'public', f), 'utf8');
  vm.runInNewContext(pub('pet-modern.js'), sb);
  const laptop = sb.PCModern;
  vm.runInNewContext(pub('theme-cosmos.js'), sb);
  const P = sb.PCModern, main = canvas();
  main.width = 115; main.height = 100;
  const g = main.getContext('2d');
  let T = 0;
  /* один кадр: так его отдаёт скрипт компьютера в index.html */
  const frame = (cur, o = {}) => {
    T += 0.05;
    P.draw(g, { d: { bx: 0, by: -3, sx: 1, sy: 1, rot: 0.03, cpu: 40, face: { mo: 0.6 }, thought: 1, ...o.d }, st: {}, t: 0.5, T, dt: 0.05, cur,
      TH: o.amber ? ['#1a0e04', '#5c3409', '#c27415', '#ffb238', '#fff1c9'] : ['#0e0e10', '#3a3a44', '#8f8fa0', '#d8d8e6', '#ffffff'], THEMES: { white: ['#0e0e10', '#3a3a44', '#8f8fa0', '#d8d8e6', '#ffffff'], black: [] },
      live: o.live || {}, keys: new Float32Array(64), look: { x: 0, y: 0 }, power: o.power ?? 1, shake: o.shake || 0, ctx: { lvl: o.lvl || 0 },
      PS: ['heart', 'star', 'q', 'bang', 'word', 'glyph', 'ring', 'spark', 'confetti', 'note', 'z', 'other'].map((type, k) => ({ type, x: 100 + k, y: 90, life: 0.5, max: 1, w: 'ХА', ch: '1', col: '#fff', seed: 0.3, vx: 1, vy: -1 })) });
  };
  const frames = (n, cur, o) => { for (let i = 0; i < n; i++) frame(cur, o); return P.dbg(); };
  /* нейроядро в браузере подгружает theme-cosmos.js (тег <script>), тут — сразу в ту же песочницу */
  const load = () => vm.runInNewContext(pub('theme-cosmos-core.js'), sb);
  return { sb, P, laptop, g, canvas, frame, frames, load, errors, listeners, calls, dataset, saved, tg };
};
/* звуковая карта-заглушка: узлы принимают любые вызовы, start считается, stop сразу «доигрывает» */
const fakeAudio = () => {
  const au = { started: 0 };
  const param = () => ({ value: 0, setValueAtTime() {}, exponentialRampToValueAtTime() {}, linearRampToValueAtTime() {}, setTargetAtTime() {}, cancelScheduledValues() {} });
  const node = () => new Proxy({}, {
    get(t, k) {
      if (k in t) return t[k];
      if (['frequency', 'detune', 'gain', 'Q', 'threshold', 'knee', 'ratio', 'attack', 'release'].includes(k)) return (t[k] = param());
      if (k === 'start') return () => { au.started++; };
      if (k === 'stop') return () => { if (t.onended) t.onended(); };
      return () => {};
    },
    set(t, k, v) { t[k] = v; return true; },
  });
  au.A = { currentTime: 1, sampleRate: 8000, createBuffer: (c, n) => ({ getChannelData: () => new Float32Array(n) }) };
  for (const k of ['Oscillator', 'Gain', 'BiquadFilter', 'DynamicsCompressor', 'Convolver', 'BufferSource']) au.A['create' + k] = node;
  au.out = node();
  return au;
};

test('тема «Космос»: стекло и космос поверх «Современной», вместо ноутбука — нейроядро с анимацией под каждое состояние', async () => {
  const root = path.join(here, '..', '..');
  const css = await fetch(m.base + '/theme-cosmos.css');
  assert.equal(css.status, 200);
  assert.match(css.headers.get('content-type'), /^text\/css/);
  const cssText = await css.text();
  assert.match(cssText, /:root\[data-theme=modern\]\[data-cosmos\]\{/);
  assert.match(cssText, /backdrop-filter:var\(--cz-blur\)/);
  assert.match(cssText, /prefers-reduced-motion:reduce/);
  for (const f of ['theme-cosmos.js', 'theme-cosmos-core.js']) {
    const r = await fetch(m.base + '/' + f);
    assert.equal(r.status, 200, f);
    assert.match(r.headers.get('content-type'), /^text\/javascript/);
  }
  const src = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
  /* стили подключает theme-modern.css (страница не растёт), скрипт — после ноутбука и до скрипта компьютера;
     само нейроядро страница не встраивает — его подгружает theme-cosmos.js, только когда тема включена; офлайн-кэш хранит всё */
  assert.match(fs.readFileSync(path.join(root, 'server', 'public', 'theme-modern.css'), 'utf8'), /^(\/\*[\s\S]*?\*\/\s*)?@import url\(theme-cosmos\.css\);/);
  const at = src.indexOf('<script src="theme-cosmos.js"></script>');
  assert.ok(at > src.indexOf('<script src="pet-modern.js"></script>') && at < src.indexOf('const room=window.personalComputerRoom='));
  assert.ok(!src.includes('theme-cosmos-core.js'));
  assert.match(fs.readFileSync(path.join(root, 'server', 'public', 'theme-cosmos.js'), 'utf8'), /s\.src='theme-cosmos-core\.js'/);
  const sw = fs.readFileSync(path.join(root, 'sw.js'), 'utf8');
  for (const f of ['theme-cosmos.css', 'theme-cosmos.js', 'theme-cosmos-core.js']) assert.ok(sw.includes(`'./${f}'`), 'нет в офлайн-кэше: ' + f);

  const X = cosmosBox(), { P, dataset, tg, errors } = X;
  /* флаг темы ставится ещё до отрисовки — из сохранённых настроек */
  assert.equal(dataset.cosmos, '');
  assert.equal(P.laptop, X.laptop);
  assert.deepEqual([...P.box], [...X.laptop.box], 'кадр тот же, что у ноутбука — размер в панели не меняется');
  /* пока ядро грузится — в углу тлеет искра */
  assert.equal(X.frames(3, 'idle').form, 'loading');
  X.load();

  /* каждое состояние компьютера (из index.html) рисуется без ошибок, и у каждого — свой режим ядра: фигура, цвет, поведение */
  const block = src.slice(src.indexOf('const S={'), src.indexOf('/* ================= КАДР ================='));
  const states = [...block.matchAll(/^ ([a-z0-9]+):\{/gm)].map(x => x[1]);
  assert.ok(states.length > 50, 'состояний ' + states.length);
  const forms = new Set(), shapes = new Set();
  states.forEach((cur, i) => {
    const d = X.frames(12, cur, { amber: i % 2, shake: i % 5 === 0 ? 1 : 0, live: { ans: 'Готово! Вот ответ ' + i } });
    assert.equal(d.cur, cur);
    assert.equal(d.gl, '2d', 'в песочнице нет видеокарты — рисует запасной 2D');
    forms.add(d.form); shapes.add(d.shape);
  });
  assert.ok(forms.size >= 20, 'режимов ' + [...forms].join(','));
  assert.ok(shapes.size >= 10, 'фигур ' + [...shapes].join(','));
  assert.equal(X.frames(12, 'rmrf').form, 'danger');
  assert.equal(X.frames(12, 'thinking').form, 'think');
  assert.equal(P.hit(128, 120, { bx: 0, by: 0 }), 'pc');
  const boot = X.canvas(); P.mirror(boot.getContext('2d'));
  assert.equal(boot.width, 76);
  assert.deepEqual(errors, []);

  /* поведение. Микрофон пишет — ядро слушает (столбики — живой спектр), перестал — успокаивается */
  const an = { frequencyBinCount: 256, fftSize: 512, context: { sampleRate: 48000 }, getByteFrequencyData: a => a.fill(200) };
  X.sb.personalComputerMic = () => an;
  let d = X.frames(12, 'idle');
  assert.equal(d.form, 'listen'); assert.equal(d.mic, true);
  /* в работе микрофон режим не перебивает — ядро просто прислушивается */
  assert.equal(X.frames(12, 'thinking').form, 'think');
  X.sb.personalComputerMic = () => null;
  d = X.frames(12, 'idle');
  assert.equal(d.form, 'idle'); assert.equal(d.mic, false);
  /* говорит — пульсирует голосом */
  d = X.frames(12, 'talking', { d: { face: { mo: 0.9 } } });
  assert.equal(d.form, 'speak'); assert.ok(d.voice > 0.5, 'голос ' + d.voice);
  /* полный контекст — сбоит */
  assert.equal(X.frames(2, 'idle', { lvl: 3 }).lvl, 3);
  /* пишешь в поле ввода — слушает и смотрит на каретку */
  const inp = { id: 'inp', value: 'привет', selectionStart: 6, getBoundingClientRect: () => ({ left: 100, top: 800, width: 600, height: 40 }) };
  X.listeners.input({ target: inp, isTrusted: true, inputType: 'insertText' });
  d = X.frames(12, 'idle');
  assert.equal(d.typing, true); assert.equal(d.form, 'listen');
  assert.equal(X.frames(12, 'thinking').form, 'think', 'в работе набор текста режим не перебивает');
  assert.deepEqual(errors, []);

  /* карточка «Космос» в настройках: выбор ставит флаг (тема остаётся «Современной»), любая другая тема его снимает */
  const cz = tg.buttons.find(b => b.dataset.t === 'cosmos');
  assert.ok(cz, 'карточки «Космос» нет');
  assert.equal(cz.on, true);
  tg.buttons.find(b => b.dataset.t === 'girl').onclick();
  assert.equal(dataset.cosmos, undefined); assert.equal(X.sb.cfg.cosmos, undefined); assert.equal(dataset.theme, 'girl'); assert.equal(cz.on, false);
  cz.onclick();
  assert.equal(dataset.cosmos, ''); assert.equal(dataset.theme, 'modern');
  assert.deepEqual(X.saved.at(-1), { theme: 'modern', cosmos: true });
  assert.equal(cz.on, true); assert.equal(tg.buttons.find(b => b.dataset.t === 'modern').on, false);
  /* без флага кадр снова рисует ноутбук «Современной» */
  tg.buttons.find(b => b.dataset.t === 'modern').onclick();
  X.frame('idle');
  assert.ok('lid' in P.dbg(), 'в «Современной» должен рисоваться ноутбук');
  assert.deepEqual(errors, []);
});

test('тема «Космос»: нейроядро рисует видеокарта — сеть, ядро, свечение; нет WebGL или шейдер не собрался — тот же мозг в 2D', () => {
  for (const compiles of [true, false]) {
    const glCalls = new Set();
    const gl = new Proxy({ COMPILE_STATUS: 1, LINK_STATUS: 2, ACTIVE_UNIFORMS: 3 }, {
      get(t, k) {
        if (k in t) return t[k];
        if (k === 'getShaderParameter' || k === 'getProgramParameter') return () => compiles;
        if (k === 'isContextLost') return () => false;
        if (k === 'getActiveUniform' || k === 'getExtension') return () => null;
        return () => { glCalls.add(k); return {}; };
      },
    });
    const X = cosmosBox({ gl });
    X.load();
    for (const cur of ['idle', 'thinking', 'rmrf', 'listening', 'searching', 'answer'])
      assert.equal(X.frames(10, cur).gl, compiles ? 'webgl2' : '2d');
    if (compiles) {
      /* сцена → свечение (уменьшенные копии) → итог на прозрачном фоне, и в панель — одной картинкой */
      for (const k of ['createProgram', 'compileShader', 'linkProgram', 'texImage2D', 'framebufferTexture2D', 'bufferData', 'drawArrays', 'blendFunc']) assert.ok(glCalls.has(k), 'нет ' + k);
      assert.ok(X.calls.includes('drawImage'));
    } else assert.ok(X.calls.includes('stroke') || X.calls.includes('drawImage'), 'запасной 2D ничего не нарисовал');
    const boot = X.canvas(); X.P.mirror(boot.getContext('2d'));
    assert.equal(boot.width, 76);
    assert.deepEqual(X.errors, []);
  }
});

test('тема «Космос»: свои звуки нейросети — каждый звук приложения переозвучен, громкость и выключатели — общие', () => {
  const root = path.join(here, '..', '..');
  const src = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
  /* звуковой движок index.html спрашивает тему: undefined — прежний звук, [категория, интервал, звук] — свой, null — тишина;
     sfx.use — тот же выход и те же правила (громкость, «Звуки компьютера», приглушение во время озвучки) для звуков самой сети */
  assert.match(src, /const play=\(n,\.\.\.a\)=>\{const k=window\.PCSoundSkin\?\.\(n\),s=k===undefined\?L\[n\]:k;if\(!s\|\|!ok\(s\[0\],n,s\[1\]\)\)return;/);
  assert.match(src, /use:\(c,n,g\)=>ok\(c,n,g\)\?\{A,out:master\}:null/);
  assert.match(src, /window\.sfx=SND\.play;sfx\.use=SND\.use;/);
  assert.match(src, /power:screenPower,shake,note:note\.a,ctx:CTX\}\);/);
  /* голос (voice.js) отдаёт ядру анализаторы: микрофона — пока записываешь, озвучки — пока говорит */
  const voice = fs.readFileSync(path.join(root, 'server', 'public', 'voice.js'), 'utf8');
  assert.match(voice, /window\.personalComputerMic=\(\)=>/);
  assert.match(voice, /window\.personalComputerVoice=\(\)=>/);
  const L = src.slice(src.indexOf(' const L={'), src.indexOf(' const play=(n,'));
  const names = [...L.matchAll(/([a-z]+):\['(ui|room|blip)',/g)].map(x => [x[1], x[2]]);
  assert.ok(names.length >= 30, 'звуков ' + names.length);

  const X = cosmosBox(), au = fakeAudio(), quiet = [];
  X.load();
  X.frames(3, 'idle');
  for (const [n, cat] of names) {
    const s = X.sb.PCSoundSkin(n);
    assert.notEqual(s, undefined, n);
    if (s === null) { quiet.push(n); continue; }
    assert.equal(s[0], cat, n + ': категория — как у прежнего звука (её выключают настройки)');
    assert.ok(s[1] >= 0, n);
    const before = au.started;
    s[2]({ A: au.A, out: au.out });
    assert.ok(au.started > before, n + ' молчит');
  }
  assert.deepEqual(quiet, ['sip']);
  /* тема выключена — прежние звуки */
  delete X.dataset.cosmos;
  assert.equal(X.sb.PCSoundSkin('send'), undefined);
  X.dataset.cosmos = '';

  /* свои звуки сети и гул ядра в работе — через общий движок: выключены звуки — молчат */
  let allow = true;
  const used = new Set();
  X.sb.sfx = () => {};
  X.sb.sfx.use = (c, n) => { used.add(n); return allow ? { A: au.A, out: au.out } : null; };
  let before = au.started;
  X.frames(20, 'thinking');
  assert.ok(used.has('cz-hum') && au.started > before, 'гул ядра не завёлся');
  X.sb.personalComputerMic = () => ({ frequencyBinCount: 64, fftSize: 128, getByteFrequencyData() {} });
  X.frames(3, 'idle');
  X.listeners.input({ target: { id: 'inp', value: 'а', selectionStart: 1, getBoundingClientRect: () => ({ left: 0, top: 0, width: 300, height: 40 }) }, isTrusted: true, inputType: 'insertText' });
  X.frames(3, 'idle');
  X.frames(20, 'rmrf');
  for (const n of ['cz-ear', 'cz-key', 'cz-danger']) assert.ok(used.has(n), 'не прозвучал ' + n);
  allow = false;
  before = au.started;
  X.frames(20, 'rmrf');
  assert.equal(au.started, before, 'звуки выключены, а сеть играет');
  assert.deepEqual(X.errors, []);
});

test('тема «Космос»: живое небо на видеокарте (в тёмном — пастельная дымка) и мутное стекло на всём', async () => {
  const root = path.join(here, '..', '..');
  const r = await fetch(m.base + '/theme-cosmos-sky.js');
  assert.equal(r.status, 200);
  assert.match(r.headers.get('content-type'), /^text\/javascript/);
  const js = await r.text();
  /* index.html не растёт: небо подгружает theme-cosmos.js, и только когда тема включена; офлайн-кэш хранит файл */
  assert.ok(!fs.readFileSync(path.join(root, 'index.html'), 'utf8').includes('theme-cosmos-sky.js'));
  assert.match(fs.readFileSync(path.join(root, 'server', 'public', 'theme-cosmos.js'), 'utf8'), /s\.src='theme-cosmos-sky\.js'/);
  assert.match(fs.readFileSync(path.join(root, 'sw.js'), 'utf8'), /'\.\/theme-cosmos-sky\.js'/);
  const css = fs.readFileSync(path.join(root, 'server', 'public', 'theme-cosmos.css'), 'utf8');
  /* пока холст рисует, CSS-небо прячется; без WebGL — остаётся */
  assert.match(css, /\[data-czgl\] #cz-sky\{display:block;position:fixed/);
  assert.match(css, /\[data-czgl\]::before,[^{]*\[data-czgl\] body::after\{display:none\}/);
  /* история чатов висит внутри верхней панели: у самой панели не должно быть размытия, иначе стекло окна не видит страницу */
  const blurred = [...css.matchAll(/([^{}]*)\{[^}]*backdrop-filter:var\(--cz-blur/g)].map(x => x[1]);
  assert.ok(!blurred.some(sel => /#petbar(?!::before)/.test(sel)), 'размытие на #petbar: ' + blurred.filter(sel => /#petbar/.test(sel)).join(' | '));
  assert.match(css, /#petbar::before\{content:"";position:absolute;inset:0;z-index:-1;[^}]*backdrop-filter:var\(--cz-blur\)/);
  assert.match(css, /\.chist\{background:var\(--cz-pane\)/);
  /* главные кнопки «Современной» (цвета акцента с контрастной надписью) не перекрашиваются в бесцветное стекло —
     они цветное стекло: перелив из полупрозрачных цветов */
  assert.ok(!/:is\(\.pbtn,dialog \.pbtn\)/.test(css));
  assert.match(css, /:is\(\.chist \.chist-new,[^)]*\)\{\s*color:#fff;background:linear-gradient\(120deg,var\(--cz-g1\)/);
  /* мутное стекло на всём, что лежит на небе: у кода, таблиц, терминала, боковой панели проводника и всплывашек — своё размытие */
  const own = sel => blurred.some(s => s.split(/,(?![^(]*\))/).some(x => x.trim().endsWith(sel)));
  for (const sel of ['.cb:not(.xt):not(.xg)', '.cb:is(.xt,.xg)', '.crt', '.tbar', ':is(.rtoast,.snack,.fx-toast)', '.m pre']) assert.ok(own(sel), 'без размытия: ' + sel);
  assert.ok(blurred.some(s => /\.fx-side/.test(s)), 'без размытия: .fx-side');
  /* цвета стекла — полупрозрачные в обоих оформлениях (и плотнее, но тоже не сплошные, где браузер не умеет размывать) */
  for (const n of ['card', 'cz-pane', 'cz-btn', 'cz-acc', 'cz-g1', 'cz-g2', 'cz-g3', 'cz-code', 'cz-term']) {
    const a = [...css.matchAll(new RegExp('--' + n + ':rgba\\(([^)]*)\\)', 'g'))].map(x => +x[1].split(',')[3]);
    assert.ok(a.length >= 3 && a.every(x => x > 0 && x < 1), n + ': ' + a.join(' '));
  }
  /* терминал — тоже стекло: окно ttyd и xterm прозрачные (client.js берёт фон xterm из --tview), стекло рисует .crt */
  assert.match(css, /--tview:transparent/);
  assert.match(css, /:is\(\.scr,#tty\)\{background:transparent\}/);
  assert.match(fs.readFileSync(path.join(root, 'server', 'public', 'client.js'), 'utf8'), /v\('--tview'\) === 'transparent'/);
  /* радуга у поля ввода — отдельным кольцом с маской: подложкой под полупрозрачным стеклом она красила бы всю капсулу */
  assert.ok(!/\.bar:not\(\.tbar\):focus-within\{[^}]*conic-gradient/.test(css));
  assert.match(css, /\.bar:not\(\.tbar\)::after\{[^}]*conic-gradient[^}]*mask-composite:exclude/);

  /* песочница браузера: WebGL-заглушка, кадры по requestAnimationFrame, часы — свои */
  const mk = ({ webgl = true, compiles = true, reduce = false, scheme = 'dark' } = {}) => {
    const calls = [], frames = [], listeners = {}, dataset = { theme: 'modern', cosmos: '', scheme }, body = { kids: [], prepend(c) { this.kids.unshift(c); } };
    const clock = { t: 1e6 };
    let progs = 0;
    const gl = new Proxy({ COMPILE_STATUS: 1, LINK_STATUS: 2, VERTEX_SHADER: 3, FRAGMENT_SHADER: 4, ARRAY_BUFFER: 5, STATIC_DRAW: 6, FLOAT: 7, TRIANGLES: 8,
      FRAMEBUFFER: 9, FRAMEBUFFER_COMPLETE: 10, MAX_TEXTURE_SIZE: 11, TEXTURE_2D: 12 }, {
      get(t, k) {
        if (k in t) return t[k];
        if (k === 'getShaderParameter' || k === 'getProgramParameter') return () => compiles;
        if (k === 'getUniformLocation') return (_, n) => n;
        if (k === 'getParameter') return p => p === 11 ? 8192 : 0;
        if (k === 'shaderSource') return (_, src) => calls.push(['src', src]);
        if (k === 'createProgram') return () => ({ id: ++progs }); /* 1 — светлое небо, 2 — тёмная дымка */
        return (...a) => { calls.push([k, ...a]); return {}; };
      },
    });
    const canvas = { width: 0, height: 0, attrs: {}, setAttribute(k, v) { this.attrs[k] = v; }, addEventListener() {}, remove() { this.removed = 1; }, getContext: () => webgl ? gl : null };
    const sb = {
      innerWidth: 1600, innerHeight: 900, devicePixelRatio: 1,
      matchMedia: q => ({ matches: /reduce/.test(q) ? reduce : /dark/.test(q), addEventListener() {} }),
      MutationObserver: class { observe() {} }, setTimeout: f => f(), addEventListener: (k, f) => { listeners[k] = f; },
      requestAnimationFrame: f => { frames.push(f); return frames.length; }, cancelAnimationFrame() {},
      document: { readyState: 'complete', hidden: false, body, documentElement: { dataset }, createElement: () => canvas, addEventListener() {} },
      console: { warn: (...a) => calls.push(['warn', a.join(' ')]), error: (...a) => calls.push(['error', a.join(' ')]) },
      Date: { now: () => clock.t }, Float32Array, Math, Set, Error,
    };
    sb.window = sb;
    vm.runInNewContext(js, sb);
    let now = 1000;
    /* n кадров через step мс (тёмная дымка рисует 30 кадров в секунду — шаг 34 мс рисует каждый) */
    const tick = (n, step = 34) => { for (let i = 0; i < n; i++) { now += step; clock.t += step; const f = frames.shift(); if (f) f(now); } };
    const count = k => calls.filter(c => c[0] === k).length;
    const last = (k, name) => calls.filter(c => c[0] === k && c[1] === name).at(-1);
    return { sb, calls, frames, dataset, body, canvas, listeners, clock, tick, count, last };
  };

  /* обычный случай: холст позади всего, две программы собраны (светлое небо и тёмная дымка), кадры идут */
  const a = mk();
  assert.equal(a.body.kids[0], a.canvas);
  assert.equal(a.canvas.id, 'cz-sky'); assert.equal(a.canvas.attrs['aria-hidden'], 'true');
  assert.equal(a.dataset.czgl, '');
  assert.equal(a.frames.length, 1);
  const frag = a.calls.filter(c => c[0] === 'src' && c[1].includes('gl_FragColor')).map(c => c[1]);
  assert.equal(frag.length, 2, 'программ ' + frag.length);
  const [FL, FH] = frag;
  for (const k of ['float fbm5', 'vec3 stars(', 'vec3 meteor(', 'vec3 nebCol(']) assert.ok(FL.includes(k), 'светлое: ' + k);
  /* тёмное — пастельная дымка: течение дыма, плотность, перелив оттенка, перламутровый отлив, виньетка */
  for (const k of ['float fbm(', 'vec3 hsv2rgb(', 'float shimmer', 'float film', 'density=smoothstep']) assert.ok(FH.includes(k), 'дымка: ' + k);
  for (const f of frag) {
    assert.ok(f.includes('void main()'));
    assert.equal((f.match(/\{/g) || []).length, (f.match(/\}/g) || []).length, 'скобки шейдера');
    assert.equal((f.match(/\(/g) || []).length, (f.match(/\)/g) || []).length, 'круглые скобки шейдера');
    assert.ok(!/smoothstep\(\s*([0-9.]+)\s*,\s*([0-9.]+)/.test(f.replace(/smoothstep\(\s*([0-9.]+)\s*,\s*([0-9.]+)/g, (s, x, y) => +x < +y ? '' : s)), 'края smoothstep — по возрастанию');
  }
  const dark = () => a.calls.filter(c => c[0] === 'useProgram' && c[1] && c[1].id === 2).length;
  a.sb.PCCosmos = { cur: 'thinking' };
  a.tick(120);
  assert.ok(a.count('drawArrays') >= 120, 'кадров ' + a.count('drawArrays'));
  assert.ok(dark() >= 120, 'в тёмном рисует дымка');
  assert.equal(a.canvas.width, 1200, 'дымка мягкая — холст в три четверти экрана');
  assert.deepEqual({ ...a.sb.PCCosmosSky.quality, fps: 0 }, { scale: 1, cap: 0, fps: 0 });
  assert.ok(!a.calls.some(c => c[0] === 'warn' || c[0] === 'error'));
  assert.ok(a.sb.PCCosmosSky.mood.e > 0.9, 'пока думает — дымка живее');
  const t1 = a.last('uniform1f', 'uT')[2];
  a.sb.PCCosmos.cur = 'success'; a.tick(1);
  assert.ok(a.sb.PCCosmosSky.mood.f > 0.9, 'на успех — вспышка');
  assert.ok(a.last('uniform1f', 'uT')[2] > t1, 'время дымки идёт');
  a.sb.PCCosmos.cur = 'error'; a.tick(200);
  assert.ok(a.sb.PCCosmosSky.mood.x > 0.9 && a.sb.PCCosmosSky.mood.e < 0.1, 'на ошибку — краснеет');
  assert.ok(a.last('uniform1f', 'uX')[2] > 0.9);
  /* окно поменяло размер — холст следом */
  a.sb.innerWidth = 1280; a.listeners.resize(); a.tick(3);
  assert.equal(a.canvas.width, 960);
  /* медленная видеокарта: сначала холст меньше */
  a.tick(300, 70);
  assert.ok(a.sb.PCCosmosSky.quality.scale < 1, 'качество не снизилось');
  /* светлое оформление: пастельное небо, холст — три четверти экрана (газ мягкий, видеокарте легче) */
  const before = dark();
  a.dataset.scheme = 'light'; a.sb.PCCosmosSky.sync(); a.tick(5, 20);
  assert.equal(a.canvas.width, Math.round(1280 * 0.75 * a.sb.PCCosmosSky.quality.scale));
  assert.equal(dark(), before, 'в светлом дымка не рисуется');
  /* тема выключена — кадры останавливаются, CSS-небо возвращается */
  delete a.dataset.cosmos; a.sb.PCCosmosSky.sync();
  assert.equal(a.dataset.czgl, undefined);
  /* «Уменьшить движение» — один неподвижный кадр, без цикла */
  const b = mk({ reduce: true });
  assert.equal(b.frames.length, 0); assert.equal(b.dataset.czgl, '');
  assert.equal(b.count('drawArrays'), 1);
  /* нет WebGL или шейдер не собрался — холста нет, остаётся небо из CSS, без ошибок */
  for (const o of [{ webgl: false }, { compiles: false }]) {
    const d = mk(o);
    assert.equal(d.dataset.czgl, undefined); assert.equal(d.body.kids.length, 0); assert.equal(d.frames.length, 0);
    assert.ok(d.calls.some(x => x[0] === 'warn')); assert.ok(!d.calls.some(x => x[0] === 'error'));
  }
});

test('в index.html нет браузерного агента: модель зовёт только сервер', () => {
  const src = fs.readFileSync(path.join(here, '..', '..', 'index.html'), 'utf8');
  assert.ok(src.length < 700 * 1024, 'index.html весит ' + src.length);
  assert.doesNotMatch(src, /chat\/completions|search\.parallel\.ai|indexedDB/);
});

test('верхняя панель — компактная, с Personal Computer в углу; шагов работы и «печатает» в чате нет', () => {
  const src = fs.readFileSync(path.join(here, '..', '..', 'index.html'), 'utf8');
  assert.match(src, /<header id="petbar"[^>]*><div class="rv"><canvas id="room-cv"/);
  assert.match(src, /const room=window\.personalComputerRoom=/);
  assert.match(src, /id="jrnl"/);
  /* облачко: объяснение шага, строчка ниже для реплик, ход задачи */
  assert.match(src, /id="rbubt"[\s\S]*id="rbubs"[\s\S]*id="rbubf"/);
  /* панель не растягивается, кнопки звука на ней нет — звук в настройках; комнаты (окно, кот, лампа) больше нет */
  assert.doesNotMatch(src, /id="rgrip"|id="snd"|function buildBG|function drawCat|function computeLight/);
  assert.match(src, /id="c-sfx"[\s\S]*id="c-room"[\s\S]*id="c-vol"/);
  assert.doesNotMatch(src, /function trayAdd|function stopTray|className='dots'|\n\.tray\{/);
  const cl = fs.readFileSync(path.join(here, '..', 'public', 'client.js'), 'utf8');
  assert.doesNotMatch(cl, /trayAdd|stopTray|\bdots\b/);
});

test('приложение называется Personal Computer — и в окне браузера, и при установке', () => {
  const src = fs.readFileSync(path.join(here, '..', '..', 'index.html'), 'utf8');
  assert.match(src, /<title>Personal Computer<\/title>/);
  assert.match(src, /name="apple-mobile-web-app-title" content="Personal Computer"/);
  const mf = JSON.parse(fs.readFileSync(path.join(here, '..', '..', 'manifest.webmanifest'), 'utf8'));
  assert.equal(mf.name, 'Personal Computer'); assert.equal(mf.short_name, 'Personal Computer');
  const cl = fs.readFileSync(path.join(here, '..', 'public', 'client.js'), 'utf8');
  /* прежнее имя в интерфейсе не осталось */
  assert.doesNotMatch(src, /Мочи|МОЧИ/);
  assert.doesNotMatch(cl, /Мочи|МОЧИ/);
});

test('значок и заставка приложения — свои у каждой темы, светлые и тёмные', async () => {
  const root = path.join(here, '..', '..');
  const size = f => { const b = fs.readFileSync(path.join(root, 'icons', f)); assert.equal(b.toString('latin1', 1, 4), 'PNG', f); return [b.readUInt32BE(16), b.readUInt32BE(20)]; };
  const bgs = new Set();
  for (const t of ['girl', 'boy', 'lamp', 'modern']) for (const v of [t, t + '-dark']) {
    const mf = JSON.parse(fs.readFileSync(path.join(root, 'icons', v + '.webmanifest'), 'utf8'));
    /* манифест лежит в icons/ — адреса приложения те же, что у корневого, значит и установленное приложение то же */
    assert.equal(mf.name, 'Personal Computer'); assert.equal(mf.id, './'); assert.equal(mf.start_url, '../'); assert.equal(mf.scope, '../');
    assert.match(mf.background_color, /^#[0-9a-f]{6}$/); bgs.add(mf.background_color);
    for (const ic of mf.icons) assert.deepEqual(size(ic.src), ic.sizes.split('x').map(Number), ic.src);
    assert.deepEqual(mf.icons.map(i => i.purpose).sort(), ['any', 'any', 'maskable', 'maskable']);
    assert.deepEqual(size(v + '-64.png'), [64, 64]); assert.deepEqual(size(v + '-180.png'), [180, 180]);
    /* сервер отдаёт и манифест, и значки */
    const r = await fetch(m.base + '/icons/' + v + '.webmanifest');
    assert.equal(r.status, 200); assert.match(r.headers.get('content-type'), /^application\/manifest\+json/);
    assert.match(r.headers.get('cache-control'), /no-cache/);
    for (const f of [v + '-mask-512.png', v + '-180.png']) {
      const p = await fetch(m.base + '/icons/' + f);
      assert.equal(p.status, 200, f); assert.equal(p.headers.get('content-type'), 'image/png');
    }
  }
  assert.equal(bgs.size, 8, 'у заставок одинаковый фон');
  assert.equal((await fetch(m.base + '/icons/src/make.py')).status, 404);

  /* страница выбирает вариант по теме и оформлению сразу, до отрисовки, и меняет его вместе с темой */
  const src = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
  assert.doesNotMatch(src, /<link rel="(icon|apple-touch-icon)"[^>]*href="data:/);
  const code = [...src.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(x => x[1]).find(s => s.includes('personalComputerIcon'));
  assert.ok(code && src.indexOf(code) < src.indexOf('</head>'));
  const links = { manifest: { href: '' }, icon: { href: '' }, 'apple-touch-icon': { href: '' } };
  const de = { dataset: { theme: 'lamp' } };
  let dark = false, mo, mql;
  const ctx = {
    document: { documentElement: de, querySelector: s => links[/rel=([\w-]+)/.exec(s)[1]], head: { append() {} } },
    matchMedia: () => ({ get matches() { return dark; }, addEventListener: (e, f) => { mql = f; } }),
    MutationObserver: class { constructor(f) { mo = f; } observe() {} },
    navigator: { userAgent: 'Mozilla/5.0 (Linux; Android 14)', platform: 'Linux', maxTouchPoints: 5 },
    setTimeout, clearTimeout, window: {},
  };
  vm.runInNewContext(code, ctx);
  const now = () => [links.manifest.href, links.icon.href, links['apple-touch-icon'].href];
  assert.deepEqual(now(), ['icons/lamp.webmanifest', 'icons/lamp-64.png', 'icons/lamp-180.png']);
  dark = true; mql();
  assert.equal(links.manifest.href, 'icons/lamp-dark.webmanifest');
  de.dataset.theme = 'modern'; de.dataset.scheme = 'light'; mo();
  assert.deepEqual(now(), ['icons/modern.webmanifest', 'icons/modern-64.png', 'icons/modern-180.png']);
  de.dataset.scheme = 'dark'; dark = false; mo();
  assert.equal(links.manifest.href, 'icons/modern-dark.webmanifest');
  /* оформление «светлое/тёмное» выбирается только у современной темы, остальные — как в системе */
  de.dataset.theme = 'boy'; mo();
  assert.equal(links.manifest.href, 'icons/boy.webmanifest');
  de.dataset.theme = ''; mo();
  assert.equal(ctx.window.personalComputerIcon(), 'girl');
  /* офлайн-кэш не ждёт удалённых значков */
  const sw = fs.readFileSync(path.join(root, 'sw.js'), 'utf8');
  for (const f of sw.match(/'\.\/icons\/[^']+'/g)) assert.ok(fs.existsSync(path.join(root, f.slice(1, -1))), f);
});

test('поиск в интернете молчит — агент отвечает, не дожидаясь его 10 секунд', async () => {
  const first = await ask('привет');
  assert.ok(first < MCP_GRACE + 3000, 'первый ответ ждал ' + first + ' мс');
  assert.ok(!tools().includes('search__web_search'));
  /* попытка подключения ещё висит — второе сообщение не ждёт совсем */
  const second = await ask('ещё раз');
  assert.ok(second < 2000, 'второй ответ ждал ' + second + ' мс');
});

test('поиск подключается заранее, при старте сервера', async () => {
  mode = 'ok'; seen.length = 0;
  await m.restart();
  for (let i = 0; i < 100 && !seen.includes('tools/list'); i++) await new Promise(r => setTimeout(r, 50));
  assert.ok(seen.includes('tools/list'), 'сервер не подключился к поиску при старте: ' + seen.join(', '));
  await ask('найди что-нибудь');
  assert.ok(tools().includes('search__web_search'), 'в запросе нет поиска: ' + tools().join(', '));
});

const srv = async () => (await c.json('/api/tools', undefined, 'GET')).j.mcp.find(s => s.name === 'search');

test('поиск — обычный MCP-сервер в общем списке: сам появился, служебные параметры подставляет сервер', async () => {
  const cat = (await c.json('/api/tools', undefined, 'GET')).j;
  assert.ok(!cat.builtin.some(t => /web_/.test(t.name)), 'поиск остался среди встроенных');
  const s = cat.mcp.find(x => x.name === 'search');
  assert.ok(s && s.preset && s.on && !s.lazy, JSON.stringify(cat.mcp));
  assert.deepEqual(s.tools.map(t => t.name), ['web_search']);
  await ask('поищи погоду');
  const req = model.calls.find(x => x.body.messages[x.body.messages.length - 1].content === 'поищи погоду').body;
  assert.match(req.messages[0].content, /поиск в интернете \(search__web_search\)/);
  const def = req.tools.find(t => t.function.name === 'search__web_search').function.parameters;
  assert.ok(!def.properties.session_id && !def.required.includes('session_id'), 'модель видит session_id');
  const call = calls.pop();
  assert.equal(call.name, 'web_search'); assert.equal(call.arguments.q, 'погода');
  assert.match(call.arguments.session_id, /^\w{8,}$/);
});

test('предустановленный поиск выключается и удаляется — и после перезапуска не возвращается', async () => {
  assert.equal((await c.json('/api/mcp/search', { on: false })).status, 200);
  await ask('привет');
  assert.ok(!tools().includes('search__web_search'));
  assert.equal((await srv()).on, false);
  assert.equal((await c.json('/api/mcp/search', { on: true })).status, 200);
  assert.equal((await c.json('/api/mcp/search', undefined, 'DELETE')).status, 200);
  await m.restart();
  assert.equal(await srv(), undefined, 'удалённый поиск вернулся');
  await ask('привет');
  assert.ok(!tools().includes('search__web_search'));
  /* подключили снова по тому же адресу, под другим именем — служебные параметры по-прежнему скрыты */
  const r = await c.json('/api/mcp', { name: 'web', url: m.env.PERSONALCOMPUTER_SEARCH_MCP });
  assert.equal(r.j.err, null);
  const w = (await c.json('/api/tools', undefined, 'GET')).j.mcp.find(x => x.name === 'web');
  assert.ok(w.preset);
  assert.equal((await c.json('/api/mcp/web', { lazy: false })).status, 200);
  await ask('привет');
  const def = model.calls[model.calls.length - 1].body.tools.find(t => t.function.name === 'web__web_search');
  assert.ok(def && !def.function.parameters.properties.session_id);
  await c.json('/api/mcp/web', undefined, 'DELETE');
  /* удалённый предустановленный сервер возвращается кнопкой — с исходными настройками */
  assert.deepEqual((await c.json('/api/tools', undefined, 'GET')).j.presets, [{ name: 'search', title: 'Поиск в интернете' }]);
  const back = await c.json('/api/mcp-restore', { name: 'search' });
  assert.equal(back.j.err, null);
  const cat = (await c.json('/api/tools', undefined, 'GET')).j;
  assert.deepEqual(cat.presets, []);
  const s = cat.mcp.find(x => x.name === 'search');
  assert.ok(s.preset && s.on && !s.lazy && s.known);
  await ask('привет');
  assert.ok(tools().includes('search__web_search'));
  assert.match(model.calls.at(-1).body.messages[0].content, /не меняй адрес/);
});

test('у кого поиск был выключен (раньше — в настройках модели), предустановленный сервер появляется выключенным', async () => {
  const c2 = await registered(m, 'old');
  let id;
  for (let i = 0; i < 40 && !id; i++) {
    id = JSON.parse(fs.readFileSync(path.join(m.env.PERSONALCOMPUTER_DATA, 'users.json'), 'utf8')).users.find(u => u.name === 'old')?.id;
    if (!id) await new Promise(r => setTimeout(r, 50));
  }
  const dir = path.join(m.env.PERSONALCOMPUTER_DATA, 'users', id);
  assert.ok(id && !fs.existsSync(path.join(dir, 'ext.json')));
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'settings.json'), JSON.stringify({ search: false, tools: { web_fetch: false } }));
  await m.restart();
  const s = (await c2.json('/api/tools', undefined, 'GET')).j.mcp.find(x => x.name === 'search');
  assert.ok(s && s.preset && s.on === false, JSON.stringify(s));
  for (let i = 0; i < 40 && !fs.existsSync(path.join(dir, 'ext.json')); i++) await new Promise(r => setTimeout(r, 50));
  assert.deepEqual(JSON.parse(fs.readFileSync(path.join(dir, 'ext.json'), 'utf8')).mcp.search.off, ['web_fetch']);
});
