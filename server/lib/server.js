/* HTTP-сервер Personal Computer: страница, API, поток событий чата (SSE), загрузка файлов, прокси терминала.
   Снаружи его закрывает Caddy (HTTPS); сам сервер слушает только 127.0.0.1. */
import http from 'node:http';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import zlib from 'node:zlib';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { CFG } from './config.js';
import { ensureDir, flushAll, seal } from './store.js';
import * as A from './auth.js';
import { getChat, resumeAll, DEF_SETTINGS, MAX_STEPS, MAX_PAUSE, toolCatalog, setTools, hooks, noteCtx } from './agent.js';
import * as CP from './compact.js';
import * as SA from './subagent.js';
import { apiFetch, cfBlock, cfMessage } from './net.js';
import * as QW from './qwen.js';
import * as DS from './deepseek.js';
import * as CO from './coarena.js';
import * as KR from './kiro.js';
import * as AG from './antigravity.js';
import * as ZC from './zcode.js';
import * as OC from './opencode.js';
import * as DSA from './dsapi.js';
import * as NV from './nvidia.js';
import * as DC from './webcheck.js';
import * as X from './ext.js';
import { putInbox, storeCopy, getFile, userDir, safeName } from './files.js';
import * as TG from './telegram.js';
import * as SITE from './site.js';
import { TERM_PREFIX, proxyHttp, proxyUpgrade } from './term.js';
import * as U from './update.js';
import * as AC from './access.js';
import * as PX from './proxy.js';
import { fsCmd, fsGet, fsUpload, agentInfo, runCmd } from './runner-client.js';
import * as AK from './apikeys.js';
import * as GM from './gemini.js';
import * as STT from './stt.js';
import * as TL from './ttslive.js';
import * as TR from './tokenrouter.js';
import { handleGateway, modelList } from './gateway.js';
import * as SIM from './sim/index.js';

const here = path.dirname(fileURLToPath(import.meta.url));
export const VERSION = JSON.parse(fs.readFileSync(path.join(here, '..', 'package.json'), 'utf8')).version;
const COOKIE = CFG.secureCookie ? '__Host-personalcomputer' : 'personalcomputer';
/* вход, сделанный до переименования (cookie «mochi»), действует, пока не истечёт сессия: заново входить не нужно */
const OLD_COOKIE = CFG.secureCookie ? '__Host-mochi' : 'mochi';

/* ---------- показатели сервера для верхней панели ----------
   Процессор — доля занятого времени между двумя опросами (первый раз — по средней загрузке), память — по MemAvailable,
   температура — самый тёплый датчик /sys/class/thermal (на многих VPS датчиков нет — тогда null) */
let cpuPrev = null;
function sysStats() {
  const cs = os.cpus(), t = cs.reduce((a, c) => { const v = c.times; a.idle += v.idle; a.all += v.user + v.nice + v.sys + v.idle + v.irq; return a; }, { idle: 0, all: 0 });
  let cpu = os.loadavg()[0] / Math.max(1, cs.length);
  if (cpuPrev && t.all > cpuPrev.all) cpu = 1 - (t.idle - cpuPrev.idle) / (t.all - cpuPrev.all);
  cpuPrev = t;
  let mem = 1 - os.freemem() / os.totalmem();
  try { const m = fs.readFileSync('/proc/meminfo', 'utf8'), tot = +m.match(/MemTotal:\s+(\d+)/)[1], av = +m.match(/MemAvailable:\s+(\d+)/)[1]; if (tot > 0) mem = 1 - av / tot; } catch {}
  let temp = null;
  try {
    for (const z of fs.readdirSync('/sys/class/thermal')) {
      if (!z.startsWith('thermal_zone')) continue;
      const v = +fs.readFileSync(path.join('/sys/class/thermal', z, 'temp'), 'utf8') / 1000;
      if (v > 0 && v < 130) temp = Math.max(temp ?? 0, v);
    }
  } catch {}
  const r3 = v => Math.round(Math.min(1, Math.max(0, v)) * 1000) / 1000;
  return { cpu: r3(cpu), mem: r3(mem), temp: temp == null ? null : Math.round(temp) };
}
/* для приветствия в новом чате (server/public/welcome.js): место на диске и память в байтах, ядра, сколько сервер работает, ОС.
   Диск — корневой раздел, как его видит df: всего — blocks, свободно — то, что доступно обычному пользователю (bavail) */
async function welcomeInfo(u) {
  const s = sysStats(), I = await agentInfo().catch(() => ({}));
  let mem = { total: os.totalmem(), free: os.freemem() };
  try {
    const m = fs.readFileSync('/proc/meminfo', 'utf8'), tot = +m.match(/MemTotal:\s+(\d+)/)[1], av = +m.match(/MemAvailable:\s+(\d+)/)[1];
    if (tot > 0) mem = { total: tot * 1024, free: av * 1024 };
  } catch {}
  let disk = null;
  try { const f = await fsp.statfs('/'); if (f.blocks > 0) disk = { total: f.blocks * f.bsize, free: f.bavail * f.bsize }; } catch {}
  return { name: u.name, os: I.os || os.type(), cpus: os.cpus().length, cpu: s.cpu, temp: s.temp, mem, disk,
    uptime: Math.round(os.uptime()), docker: (I.tools || []).includes('docker') };
}

/* ---------- мелочи ---------- */
class HttpErr extends Error { constructor(status, msg, extra) { super(msg); this.status = status; Object.assign(this, extra); } }
const SEC = {
  'x-content-type-options': 'nosniff', 'referrer-policy': 'no-referrer', 'cross-origin-opener-policy': 'same-origin-allow-popups',
  'permissions-policy': 'camera=(), geolocation=(), payment=(), usb=()',
};
function json(res, code, obj, h = {}) {
  const b = Buffer.from(JSON.stringify(obj));
  res.writeHead(code, { ...SEC, 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'content-length': b.length, ...h });
  res.end(b);
}
function cookies(req) {
  const o = {};
  for (const p of String(req.headers.cookie || '').split(';')) { const i = p.indexOf('='); if (i > 0) o[p.slice(0, i).trim()] = decodeURIComponent(p.slice(i + 1).trim()); }
  return o;
}
const setCookie = (tok, age, name = COOKIE) => `${name}=${tok}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${age}${CFG.secureCookie ? '; Secure' : ''}`;
async function body(req, limit = 2 ** 20) {
  const n = +req.headers['content-length'] || 0;
  if (n > limit) throw new HttpErr(413, 'слишком большой запрос');
  const parts = []; let size = 0;
  for await (const c of req) { size += c.length; if (size > limit) throw new HttpErr(413, 'слишком большой запрос'); parts.push(c); }
  return Buffer.concat(parts);
}
async function jbody(req, limit) {
  const b = await body(req, limit);
  try { const v = JSON.parse(b.toString('utf8') || '{}'); if (v && typeof v === 'object' && !Array.isArray(v)) return v; } catch {}
  throw new HttpErr(400, 'ожидался JSON');
}
function clientIp(req) {
  const ra = req.socket.remoteAddress || '';
  if (CFG.trustProxy && /^(::1|127\.|::ffff:127\.)/.test(ra) && req.headers['x-forwarded-for']) {
    const l = String(req.headers['x-forwarded-for']).split(',').map(s => s.trim()).filter(Boolean);
    return l[l.length - 1] || ra; /* последний адрес добавил наш Caddy — его не подделать */
  }
  return ra;
}
/* защита от CSRF: SameSite=Strict + обязательный заголовок (с чужого сайта без CORS его не отправить) + Origin */
function sameOrigin(req) {
  const o = req.headers.origin;
  if (!o) return true;
  try {
    const u = new URL(o);
    if (CFG.publicUrl && u.origin === new URL(CFG.publicUrl).origin) return true;
    return u.host === req.headers.host;
  } catch { return false; }
}
const sid = req => { const c = cookies(req); return c[COOKIE] || c[OLD_COOKIE]; };
const userOf = req => A.sessionUser(sid(req));
const convId = c => typeof c === 'string' && /^[0-9a-f]{12}$/.test(c) ? c : undefined;

/* ---------- страница: подключаем client.js, CSP с хешами встроенных скриптов ---------- */
let page = null;
function loadPage() {
  const src = fs.readFileSync(path.join(CFG.web, 'index.html'), 'utf8')
    .replace(/<\/body>(?![\s\S]*<\/body>)/, '<script src="srv/client.js"></script>\n<script src="srv/insight.js"></script>\n<script src="srv/voice.js"></script>\n<script src="srv/welcome.js"></script>\n</body>');
  const hashes = [...src.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m => `'sha256-${crypto.createHash('sha256').update(m[1]).digest('base64')}'`);
  const csp = ["default-src 'self'", `script-src 'self' ${hashes.join(' ')}`, "style-src 'self' 'unsafe-inline'", "img-src 'self' data: blob:", "font-src 'self' data:",
    "connect-src 'self'", "media-src 'self' data: blob:", "frame-src 'self'", "worker-src 'self'", "manifest-src 'self'", "object-src 'none'", "base-uri 'none'", "form-action 'self'", "frame-ancestors 'none'"].join('; ');
  const raw = Buffer.from(src);
  page = { raw, gz: zlib.gzipSync(raw, { level: 9 }), br: zlib.brotliCompressSync(raw, { params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 6 } }), etag: '"' + crypto.createHash('sha1').update(raw).digest('hex').slice(0, 20) + '"', csp };
}
const STATIC = {
  '/sw.js': ['sw.js', 'text/javascript; charset=utf-8'],
  '/manifest.webmanifest': ['manifest.webmanifest', 'application/manifest+json'],
  '/srv/client.js': [path.join('server', 'public', 'client.js'), 'text/javascript; charset=utf-8'],
  '/srv/insight.js': [path.join('server', 'public', 'insight.js'), 'text/javascript; charset=utf-8'],
  '/srv/sim.js': [path.join('server', 'public', 'sim.js'), 'text/javascript; charset=utf-8'],
  '/srv/voice.js': [path.join('server', 'public', 'voice.js'), 'text/javascript; charset=utf-8'],
  '/srv/welcome.js': [path.join('server', 'public', 'welcome.js'), 'text/javascript; charset=utf-8'],
  '/srv/stt-worklet.js': [path.join('server', 'public', 'stt-worklet.js'), 'text/javascript; charset=utf-8'],
  '/theme-modern.css': [path.join('server', 'public', 'theme-modern.css'), 'text/css; charset=utf-8'],
  '/pet-modern.js': [path.join('server', 'public', 'pet-modern.js'), 'text/javascript; charset=utf-8'],
  '/theme-cosmos.css': [path.join('server', 'public', 'theme-cosmos.css'), 'text/css; charset=utf-8'],
  '/theme-cosmos.js': [path.join('server', 'public', 'theme-cosmos.js'), 'text/javascript; charset=utf-8'],
  '/theme-cosmos-sky.js': [path.join('server', 'public', 'theme-cosmos-sky.js'), 'text/javascript; charset=utf-8'],
  '/theme-cosmos-core.js': [path.join('server', 'public', 'theme-cosmos-core.js'), 'text/javascript; charset=utf-8'],
  '/srv/pdf-reader.mjs': [path.join('server', 'public', 'pdf-reader.mjs'), 'text/javascript; charset=utf-8'],
  '/srv/pdf-reader.css': [path.join('server', 'public', 'pdf-reader.css'), 'text/css; charset=utf-8'],
};
/* значки и манифесты приложения — свои у каждой темы и оформления (icons/<тема>[-dark].webmanifest и <вариант>-<размер>.png,
   их собирает icons/src/make.py); какие взять, решает страница. Отдаём только то, что лежит прямо в icons/ */
try {
  for (const f of fs.readdirSync(path.join(CFG.web, 'icons'))) {
    if (/^[a-z0-9-]+\.png$/.test(f)) STATIC['/icons/' + f] = [path.join('icons', f), 'image/png'];
    else if (/^[a-z0-9-]+\.webmanifest$/.test(f)) STATIC['/icons/' + f] = [path.join('icons', f), 'application/manifest+json'];
  }
} catch {}
/* читалка PDF в проводнике: pdf.js со своим воркером, таблицами кодировок (cmaps) и стандартными шрифтами.
   Отдаём только файлы, что лежат в server/public/pdfjs, — список составляется при запуске */
const PDFJS_TYPES = { mjs: 'text/javascript; charset=utf-8', bcmap: 'application/octet-stream', pfb: 'application/octet-stream', ttf: 'font/ttf' };
(function addPdfjs(dir, rel) {
  let list = [];
  try { list = fs.readdirSync(path.join(CFG.web, dir), { withFileTypes: true }); } catch { return; }
  for (const d of list) {
    if (d.isDirectory()) { addPdfjs(path.join(dir, d.name), rel + d.name + '/'); continue; }
    const type = PDFJS_TYPES[d.name.split('.').pop().toLowerCase()];
    if (d.isFile() && type) STATIC['/srv/pdfjs/' + rel + d.name] = [path.join(dir, d.name), type];
  }
})(path.join('server', 'public', 'pdfjs'), '');
const statCache = new Map();
async function serveStatic(req, res, p) {
  const [file, type] = STATIC[p];
  let c = statCache.get(p);
  if (!c || CFG.dev) {
    const raw = await fsp.readFile(path.join(CFG.web, file));
    c = { raw, gz: /javascript|json|manifest|css/.test(type) ? zlib.gzipSync(raw) : null, etag: '"' + crypto.createHash('sha1').update(raw).digest('hex').slice(0, 20) + '"' };
    statCache.set(p, c);
  }
  /* значки, таблицы кодировок и шрифты для PDF не меняются — их можно держать в кэше; код — сверяем по etag */
  const long = (p.startsWith('/icons/') && p.endsWith('.png')) || (p.startsWith('/srv/pdfjs/') && !p.endsWith('.mjs'));
  sendBuf(req, res, c, { 'content-type': type, 'cache-control': long ? 'public, max-age=86400' : 'no-cache', ...(p === '/sw.js' ? { 'service-worker-allowed': '/' } : {}) });
}
function sendBuf(req, res, c, h) {
  if (req.headers['if-none-match'] === c.etag) { res.writeHead(304, { ...SEC, etag: c.etag }); return res.end(); }
  const ae = String(req.headers['accept-encoding'] || '');
  const [b, enc] = c.br && /\bbr\b/.test(ae) ? [c.br, 'br'] : c.gz && /\bgzip\b/.test(ae) ? [c.gz, 'gzip'] : [c.raw, null];
  res.writeHead(200, { ...SEC, ...h, etag: c.etag, vary: 'accept-encoding', 'content-length': b.length, ...(enc ? { 'content-encoding': enc } : {}) });
  res.end(req.method === 'HEAD' ? undefined : b);
}

/* ---------- поток событий чата (SSE) ---------- */
/* ?c= — какой чат показывать (нет такого — последний открытый); события других чатов сюда не идут, кроме хода работы (run) */
function stream(req, res, u, url) {
  const chat = getChat(u), want = url.searchParams.get('c'), I = chat.idx.v;
  const c = chat.has(want) ? want : chat.has(I.cur) ? I.cur : chat.cid;
  if (I.cur !== c) { I.cur = c; chat.idx.save(); }
  res.writeHead(200, { ...SEC, 'content-type': 'text/event-stream; charset=utf-8', 'cache-control': 'no-store, no-transform', 'x-accel-buffering': 'no', connection: 'keep-alive' });
  const send = (ev, d) => res.write(`event: ${ev}\ndata: ${JSON.stringify(d)}\n\n`);
  send('snap', { ...chat.snapshot(c), user: A.publicUser(u), build: U.buildId() });
  const on = {
    log: (e, id) => id === c && send('log', e), delta: (d, id) => id === c && send('delta', { d }), run: r => send('run', r), ctx: (n, cache) => send('ctx', { ctx: n, ...(cache ? { cache } : {}) }),
    /* субагент работает (start → step… → end | error): питомец и индикатор — как и ход работы, во всех чатах */
    subagent: d => send('subagent', d),
    queue: (q, id) => id === c && send('queue', { queue: q }), reset: id => id === c && send('snap', chat.snapshot(c)),
    chats: () => send('chats', {}), gone: id => id === c && send('gone', { c }),
  };
  for (const k in on) chat.on(k, on[k]);
  chat.clients.add(res);
  const hb = setInterval(() => res.write(': ping\n\n'), 25000);
  const done = () => { clearInterval(hb); chat.clients.delete(res); for (const k in on) chat.off(k, on[k]); };
  req.on('close', done); res.on('error', done);
}

/* ---------- настройки модели (ключ наружу не отдаём) ----------
   Сохранённые провайдеры: provs — адрес API → { key, model }. Активный — base/key/model (их читает агент):
   переключился на сохранённого — ключ и модель берутся оттуда, вписывать заново не надо */
const normBase = x => String(x || '').trim().replace(/\/+$/, '');
const MAX_PROVS = 30;
function provsOf(S) {
  const P = S.provs && typeof S.provs === 'object' && !Array.isArray(S.provs) ? S.provs : {};
  /* настройки до сохранения провайдеров: текущий ключ — первый сохранённый */
  if (S.key && S.base && !P[S.base]) P[S.base] = { key: S.key, model: S.model || DEF_SETTINGS.model };
  return P;
}
/* пауза между шагами провайдера (см. pauseOf в agent.js): выключена — pause: false, pauseSec — последнее заданное число */
const pausePub = p => ({ pause: !!p?.pause, pauseSec: +p?.pauseSec > 0 ? +p.pauseSec : 0 });
const pauseNum = v => { const n = Math.round(+v * 10) / 10; return String(v ?? '').trim() !== '' && n >= 0.1 && n <= MAX_PAUSE ? n : null; };
const pubSettings = c => {
  /* qwAuth — вход в Qwen (email и хеш пароля), dsAuth — вход в DeepSeek (логин и зашифрованный пароль),
     krAuth — вход в Kiro, agAuth — вход в Antigravity (refresh-токен зашифрованным), zcAuth — вход в Z Code:
     наружу только кто и как вошёл */
  const S = c.settings(), { key, provs, qwAuth, dsAuth, krAuth, agAuth, zcAuth, ...s } = S;
  return { ...s, hasKey: !!key, maxStepsDef: DEF_SETTINGS.maxSteps, qwEmail: qwAuth?.email || '', dsLogin: dsAuth?.login || '',
    krLogin: krAuth ? { how: krAuth.how || '', email: krAuth.email || '' } : null,
    agLogin: agAuth ? { how: agAuth.how || '', email: agAuth.email || '' } : null,
    zcLogin: zcAuth ? { how: zcAuth.how || '', email: zcAuth.email || '', site: zcAuth.site || '' } : null,
    ...pausePub(provsOf(S)[normBase(S.base || DEF_SETTINGS.base)]), maxPause: MAX_PAUSE, cmp: CP.cmpOpts(S),
    provs: Object.entries(provsOf(S)).map(([base, p]) => ({ base, model: p.model || '', hasKey: !!p.key, ...(p.pause || p.pauseSec ? pausePub(p) : {}), ...(p.gm ? { gm: p.gm } : {}),
      /* запасные ключи — только id и последние 4 знака: сами ключи в браузер не уходят */
      ...(Array.isArray(p.keys2) && p.keys2.length ? { keys: p.keys2.map(k => ({ id: GM.kh(k), tail: k.slice(-4) })) } : {}) })) };
};
/* сжатие контекста (compact.js): auto — сжимать самому, at — порог в % окна модели, cap — потолок в токенах (0 — без потолка).
   Что не прислали — остаётся как было; неверное — ошибка 400, и ничего не меняется */
function cmpOf(cur, o) {
  if (!o || typeof o !== 'object' || Array.isArray(o)) throw new HttpErr(400, 'Настройки сжатия контекста — объект { auto, at, cap }');
  const n = { ...cur };
  if (o.auto !== undefined) n.auto = !!o.auto;
  if (o.at !== undefined) {
    const v = Math.round(+o.at);
    if (!(v >= CP.AT_MIN && v <= CP.AT_MAX)) throw new HttpErr(400, 'Порог сжатия — от ' + CP.AT_MIN + ' до ' + CP.AT_MAX + '% окна модели');
    n.at = v;
  }
  if (o.cap !== undefined) {
    const v = o.cap === null || o.cap === '' || o.cap === false ? 0 : Math.round(+o.cap);
    if (!(v === 0 || (v >= CP.CAP_MIN && v <= CP.CAP_MAX))) throw new HttpErr(400, 'Потолок контекста — от ' + CP.CAP_MIN.toLocaleString('ru-RU') + ' до ' + CP.CAP_MAX.toLocaleString('ru-RU') + ' токенов (0 — без потолка)');
    n.cap = v;
  }
  return n;
}
/* API-ключ OpenCode: не ключ — понятная ошибка 400 */
const ocParse = k => { try { return OC.parseKey(k); } catch (e) { throw new HttpErr(400, e.human || e.message); } };
/* API-ключ TokenRouter (sk-…, «Bearer …», TOKENROUTER_API_KEY=…): не ключ — понятная ошибка 400 */
const trParse = k => { try { return TR.parseKey(k); } catch (e) { throw new HttpErr(400, e.human || e.message); } };
function putSettings(c, b) {
  const s = c.set.v, steps = b.maxSteps === undefined ? undefined : Math.round(+b.maxSteps);
  const P = s.provs = provsOf(c.settings()), prev = s.base || DEF_SETTINGS.base;
  /* забыть сохранённого провайдера (ключ и модель); забыли активного — без ключа он больше не работает */
  if (b.forget !== undefined) {
    const f = normBase(b.forget);
    delete P[f];
    if (f === prev) s.key = '';
    if (QW.isQwen(f)) { delete s.qwAuth; c.qw.v.ck = {}; delete c.qw.v.calm; c.qw.save(); }
    /* DeepSeek: и пароль, и cookies сайта, и профиль браузера на сервере (там тоже вход в аккаунт) */
    if (DS.isDeepSeek(f)) { delete s.dsAuth; c.ds.v.ck = {}; delete c.ds.v.calm; c.ds.save(); DC.forgetProfile(c.u); }
    if (KR.isKiro(f)) { delete s.krAuth; KR.loginStop(c.u.id); }
    if (AG.isAntigravity(f)) { delete s.agAuth; AG.loginStop(c.u.id); }
    if (ZC.isZcode(f)) { delete s.zcAuth; ZC.loginStop(c.u.id); }
    return c.set.save();
  }
  if (steps !== undefined && !(steps >= 1 && steps <= MAX_STEPS)) throw new HttpErr(400, 'Лимит шагов — от 1 до ' + MAX_STEPS);
  const cmp = b.cmp === undefined ? undefined : cmpOf(CP.cmpOpts(c.settings()), b.cmp);
  const pSec = b.pauseSec === undefined || b.pauseSec === null || b.pauseSec === '' ? undefined : pauseNum(b.pauseSec);
  if (pSec === null) throw new HttpErr(400, 'Пауза между шагами — от 0.1 до ' + MAX_PAUSE + ' секунд');
  if (b.base !== undefined) {
    let base = normBase(b.base);
    if (base && !/^https?:\/\/[^\s]+$/i.test(base)) throw new HttpErr(400, 'Адрес API должен начинаться с http:// или https://');
    /* TokenRouter под любым своим адресом (с /v1 и без, как пишут для Claude Code) — один провайдер */
    if (TR.isTokenRouter(base)) base = TR.TR_BASE;
    s.base = base || DEF_SETTINGS.base;
  }
  const cur = s.base || DEF_SETTINGS.base, moved = cur !== prev;
  if (b.pause && pSec === undefined && !(+P[cur]?.pauseSec > 0)) throw new HttpErr(400, 'Укажи паузу между шагами в секундах');
  /* «Сбросить всё» стирает ключи всех провайдеров */
  if (b.clearKey) { s.key = ''; for (const k in P) delete P[k]; delete s.qwAuth; delete s.dsAuth; delete s.krAuth; delete s.agAuth; delete s.zcAuth; }
  /* Kiro, Antigravity и Z Code: доступ приходит только входом (kiroLogin / agLogin / zcLogin, «Токен вручную») — вписанное в поле ключа не берём */
  else if (KR.isKiro(cur) || AG.isAntigravity(cur) || ZC.isZcode(cur)) { if (moved) s.key = P[cur]?.key || ''; }
  /* токен Qwen и DeepSeek вставляют как попало (Bearer, cookie, JSON из localStorage) — храним только сам токен; JWT бывает длинным */
  else if (typeof b.key === 'string' && b.key.trim()) s.key = QW.isQwen(cur) ? QW.parseToken(b.key).slice(0, 8000) : DS.isDeepSeek(cur) ? DS.parseToken(b.key).slice(0, 8000) : CO.isCoarena(cur) ? CO.parseKey(b.key) : DSA.isDsApi(cur) ? DSA.parseKey(b.key) : OC.isOpencode(cur) ? ocParse(b.key) : TR.isTokenRouter(cur) ? trParse(b.key) : NV.isNvidia(cur) ? NV.parseKey(b.key) : GM.isGemini(cur) ? GM.parseKey(b.key).slice(0, 500) : b.key.trim().slice(0, 500);
  else if (moved) s.key = P[cur]?.key || '';
  if (b.model !== undefined) s.model = String(b.model).trim().slice(0, 200) || DEF_SETTINGS.model;
  else if (moved && P[cur]?.model) s.model = P[cur].model;
  if (b.sys !== undefined) s.sys = String(b.sys).trim().slice(0, 20000) || DEF_SETTINGS.sys;
  if (b.vis !== undefined) { s.vis = !!b.vis; c.noVis = 0; }
  /* «Симуляция апокалипсиса» (sim/): только переключатель; её настройки — PUT /api/sim/config */
  if (b.sim !== undefined) s.sim = !!b.sim;
  if (b.stepLimit !== undefined) s.stepLimit = !!b.stepLimit;
  if (b.think !== undefined) s.think = !!b.think;
  /* уровень размышления (Coarena): '' — как решит модель */
  if (b.effort !== undefined) { const e = String(b.effort || ''); if (e && !CO.EFFORTS.includes(e) && !KR.EFFORTS.includes(e) && !AG.EFFORTS.includes(e) && !OC.EFFORTS.includes(e) && !DSA.EFFORTS.includes(e) && !NV.EFFORTS.includes(e) && !GM.EFFORTS.includes(e) && !TR.EFFORTS.includes(e)) throw new HttpErr(400, 'Неизвестный уровень размышления'); s.effort = e; }
  if (steps !== undefined) s.maxSteps = steps;
  if (cmp) { s.cmp = cmp; c.cmpStuck = 0; }
  /* субагент по умолчанию: '' — как у главного агента (провайдер и модель), лимит шагов — от 1 до MAX_SUB_STEPS */
  if (b.subProvider !== undefined) {
    const sp = normBase(b.subProvider);
    if (sp && !/^https?:\/\/[^\s]+$/i.test(sp)) throw new HttpErr(400, 'Провайдер субагента: адрес API должен начинаться с http:// или https://');
    s.subProvider = sp;
  }
  if (b.subModel !== undefined) s.subModel = String(b.subModel || '').trim().slice(0, 200);
  if (b.subMaxSteps !== undefined) {
    const n = Math.round(+b.subMaxSteps);
    if (!(n >= 1 && n <= SA.MAX_SUB_STEPS)) throw new HttpErr(400, 'Лимит шагов субагента — от 1 до ' + SA.MAX_SUB_STEPS);
    s.subMaxSteps = n;
  }
  if (!b.clearKey) {
    const pv = P[cur] || {};
    P[cur] = { key: s.key || '', model: s.model || DEF_SETTINGS.model,
      ...(b.pause !== undefined ? { pause: !!b.pause } : pv.pause ? { pause: true } : {}),
      ...(pSec !== undefined ? { pauseSec: pSec } : pv.pauseSec ? { pauseSec: pv.pauseSec } : {}) };
    /* Google: инструменты Google, кэш, скорость, свои лимиты — у провайдера (только отличия от умолчаний) */
    const gm = b.gm !== undefined && GM.isGemini(cur) ? GM.saveOpts(b.gm) : pv.gm;
    if (gm && Object.keys(gm).length) P[cur].gm = gm;
    /* Google: запасные ключи — по порядку; уже сохранённый приходит своим id (хешем), новый — текстом ключа */
    let k2 = pv.keys2;
    if (Array.isArray(b.gmKeys) && GM.isGemini(cur)) {
      const old = Array.isArray(pv.keys2) ? pv.keys2 : [];
      k2 = [];
      for (const x of b.gmKeys.slice(0, 20)) {
        const t = String(x ?? '').trim(), k = old.find(o => GM.kh(o) === t) || GM.parseKey(t);
        if (k.length >= 20 && /^[\x21-\x7e]+$/.test(k) && k !== P[cur].key && !k2.includes(k)) k2.push(k);
      }
      k2 = k2.slice(0, 10);
    }
    if (Array.isArray(k2) && k2.length) P[cur].keys2 = k2.filter(k => k !== P[cur].key);
    if (!P[cur].pause) delete P[cur].pause;
    const ks = Object.keys(P); while (ks.length > MAX_PROVS) delete P[ks.shift()];
  }
  c.set.save();
}
/* провайдеры, у которых /models открыт всем: по нему не понять, подходит ли ключ */
const hostIs = (base, re) => { try { return re.test(new URL(base).hostname); } catch { return false; } };
const isOpenRouter = base => hostIs(base, /(^|\.)openrouter\.ai$/i);
const isOllamaCloud = base => hostIs(base, /(^|\.)ollama\.com$/i);
async function models(c, b) {
  const S = c.settings();
  let base = normBase(b.base || S.base);
  if (!/^https?:\/\//i.test(base)) throw new HttpErr(400, 'неверный адрес API');
  if (TR.isTokenRouter(base)) base = TR.TR_BASE;
  const key = String(b.key || '').trim() || provsOf(S)[base]?.key || (base === S.base ? S.key : '');
  /* Qwen: свой API у chat.qwen.ai — модели, умеют ли размышлять, до какого числа действует токен.
     Токен из поля — как есть; сохранённый — сначала обновляем, если подходит к концу */
  if (QW.isQwen(base)) {
    try { return { ...await QW.check(String(b.key || '').trim() ? key : await c.qwenKey().catch(x => { if (x.captcha) throw x; return key; }), c.qw.v, () => c.qw.save()), login: S.qwAuth?.email || '', calm: QW.calm(c.qw.v) }; }
    catch (e) { throw new HttpErr(e.status === 401 ? 401 : e.captcha ? 403 : 502, e.human || e.message, { human: true, ...(e.needKey ? { needKey: true } : {}), ...(e.captcha ? { captcha: true, url: e.url || '', prov: 'qwen', browser: DC.available() } : {}) }); }
  }
  /* DeepSeek: свой API у chat.deepseek.com — рабочий ли токен и чей это аккаунт; модель у сайта одна */
  if (DS.isDeepSeek(base)) {
    const typed = !!String(b.key || '').trim(), chk = k => DS.check(k, c.ds.v, () => c.ds.save());
    try {
      let r;
      /* сохранённый токен истёк, а вход по паролю есть — входим заново прямо сейчас */
      try { r = await chk(key); } catch (e) { if (e.status !== 401 || typed || !S.dsAuth) throw e; r = await chk(await c.dsRelogin()); }
      return { ...r, pw: S.dsAuth?.login || '', calm: DS.calm(c.ds.v) };
    }
    catch (e) { throw new HttpErr(e.status === 401 ? 401 : e.captcha ? 403 : 502, e.human || e.message, { human: true, ...(e.needKey ? { needKey: true } : {}), ...(e.captcha ? { captcha: true, prov: 'deepseek', browser: DC.available() } : {}) }); }
  }
  /* Kiro: модели аккаунта (что умеют, сколько стоят в кредитах), чей аккаунт и сколько кредитов осталось.
     Доступ подходит к концу — сначала обновляем; Kiro сказал «истёк» — обновляем и спрашиваем ещё раз */
  if (KR.isKiro(base)) {
    try {
      let key = await c.krKey(), r;
      try { r = await KR.check(key, c.settings().krAuth); }
      catch (e) { if (!e.auth || !c.settings().krAuth?.rt) throw e; key = await c.krKey(true); r = await KR.check(key, c.settings().krAuth); }
      const a = c.set.v.krAuth;
      if (a && r.login && a.email !== r.login) { a.email = r.login; c.set.save(); }
      return r;
    } catch (e) { throw new HttpErr(e.status === 401 || e.auth || e.relogin ? 401 : 502, e.human || e.message, { human: true, ...(e.needKey ? { needKey: true } : {}), ...(e.relogin || e.auth ? { relogin: true } : {}) }); }
  }
  /* Antigravity: модели аккаунта (что умеют, сколько лимита осталось у каждой), чей аккаунт и план.
     Доступ подходит к концу — сначала обновляем; Google сказал «истёк» — обновляем и спрашиваем ещё раз */
  if (AG.isAntigravity(base)) {
    try {
      let key = await c.agKey(), r;
      try { r = await AG.check(key, c.settings().agAuth); }
      catch (e) { if (!e.auth || !c.settings().agAuth?.rt) throw e; key = await c.agKey(true); r = await AG.check(key, c.settings().agAuth); }
      return r;
    } catch (e) {
      throw new HttpErr(e.status === 401 || e.auth || e.relogin ? 401 : e.verify || e.banned ? 403 : 502, e.human || e.message,
        { human: true, ...(e.needKey ? { needKey: true } : {}), ...(e.relogin || e.auth ? { relogin: true } : {}), ...(typeof e.verify === 'string' ? { verify: e.verify } : {}) });
    }
  }
  /* OpenCode: официальный API по ключу — модели Zen и Go (каталоги OpenCode — умения, цена), подписка Go и её лимиты.
     Ключ из поля — как вставили (Bearer, OPENCODE_API_KEY=…), иначе сохранённый */
  if (OC.isOpencode(base)) {
    try { return await OC.check(String(b.key || '').trim() ? OC.parseKey(b.key) : key); }
    catch (e) { throw new HttpErr(e.status === 401 || e.auth ? 401 : e.status === 400 ? 400 : 502, e.human || e.message, { human: true, ...(e.needKey ? { needKey: true } : {}), ...(e.auth ? { upstream: 401 } : {}) }); }
  }
  /* TokenRouter: модели, доступные ключу (форматы, цены, умения), сколько потрачено ключом и сколько на нём осталось.
     Без ключа — открытый каталог с ценами (needKey). Ключ из поля — как вставили (Bearer, TOKENROUTER_API_KEY=…) */
  if (TR.isTokenRouter(base)) {
    try { return await TR.check(String(b.key || '').trim() ? trParse(b.key) : key); }
    catch (e) { if (e instanceof HttpErr) throw e; throw new HttpErr(e.status === 401 || e.auth ? 401 : e.status === 403 ? 403 : e.status === 400 ? 400 : 502, e.human || e.message || 'TokenRouter не отвечает', { human: true, ...(e.auth ? { upstream: 401 } : e.status ? { upstream: e.status } : {}) }); }
  }
  /* Z Code: модели плана (каталог самого Z Code), чей аккаунт, план и лимиты Coding Plan */
  if (ZC.isZcode(base)) {
    try { return await ZC.check(provsOf(S)[ZC.ZC_BASE]?.key || (ZC.isZcode(S.base) ? S.key : ''), S.zcAuth); }
    catch (e) { throw new HttpErr(e.status === 401 || e.relogin ? 401 : 502, e.human || e.message, { human: true, ...(e.needKey ? { needKey: true } : {}), ...(e.relogin ? { relogin: true } : {}) }); }
  }
  /* DeepSeek API: модели по ключу (/models — контекст, картинки, уровни размышления), цены и баланс счёта (/user/balance).
     Ключ из поля — в том виде, как вставили (Bearer, DEEPSEEK_API_KEY=…) */
  if (DSA.isDsApi(base)) {
    try { return await DSA.check(String(b.key || '').trim() ? DSA.parseKey(b.key) : key); }
    catch (e) { throw new HttpErr(e.status === 401 || e.status === 403 ? e.status : 502, e.human || e.message || 'DeepSeek не отвечает', { human: true, ...(e.status ? { upstream: e.status } : {}) }); }
  }
  /* NVIDIA Build: модели — из открытого каталога (умения, уровни размышления); ключ проверяем пустым запросом
     (NVIDIA смотрит ключ раньше тела — модель не запускается). Ключ из поля — как вставили (Bearer, NVIDIA_API_KEY=…) */
  if (NV.isNvidia(base)) {
    try { return await NV.check(String(b.key || '').trim() ? NV.parseKey(b.key) : key); }
    catch (e) { throw new HttpErr(e.status === 401 || e.status === 403 ? e.status : 502, e.human || e.message || 'NVIDIA не отвечает', { human: true, ...(e.status ? { upstream: e.status } : {}) }); }
  }
  /* Google (Gemini API): модели по ключу (models.list — что умеют, контекст), цены, свои счётчики лимитов на модель
     (Google остаток не сообщает) и когда сбросятся сутки. Ключ из поля — как вставили (AIza…, GEMINI_API_KEY=…) */
  if (GM.isGemini(base)) {
    try { return await GM.check(String(b.key || '').trim() ? GM.parseKey(b.key) : key, provsOf(S)[base]?.gm, provsOf(S)[base]?.keys2); }
    catch (e) { throw new HttpErr(e.status === 401 || e.status === 403 ? e.status : e.status === 429 ? 429 : 502, e.human || e.message || 'Google не отвечает', { human: true, ...(e.status ? { upstream: e.status } : {}) }); }
  }
  /* Coarena: модели с уровнями размышления — из открытого каталога, ключ и остаток дневного лимита — по /limits */
  if (CO.isCoarena(base)) {
    try { return await CO.check(key); }
    catch (e) { throw new HttpErr(e.status === 401 || e.status === 403 ? e.status : 502, e.human || e.message, { human: true, ...(e.status ? { upstream: e.status } : {}) }); }
  }
  const auth = key ? { Authorization: 'Bearer ' + key } : {};
  const r = await apiFetch(base + '/models', { headers: auth, signal: AbortSignal.timeout(15000) })
    .catch(e => { throw new HttpErr(502, 'сервер модели не отвечает: ' + (e.cause?.code || e.message)); });
  if (!r.ok) {
    const cf = cfBlock(r.status, await r.clone().text().catch(() => ''), r.headers);
    if (cf) throw new HttpErr(502, cfMessage(cf, base + '/models', r.headers));
    throw new HttpErr(r.status === 401 || r.status === 403 ? r.status : 502, 'HTTP ' + r.status, { upstream: r.status });
  }
  const j = await r.json().catch(() => null);
  const arr = Array.isArray(j) ? j : Array.isArray(j?.data) ? j.data : Array.isArray(j?.models) ? j.models : null;
  if (!arr) throw new HttpErr(502, 'format');
  let ids = arr.map(m => typeof m === 'string' ? m : m && (m.id || m.name || m.model)).filter(x => typeof x === 'string' && x);
  /* размеры окон моделей (OpenRouter и другие шлюзы присылают context_length) — для сводки по долгому нажатию на компьютер */
  noteCtx(base, arr);
  /* агент всегда шлёт инструменты: модели, которые про них не знают (OpenRouter это сообщает), отвечают 404 */
  const tl = arr.filter(m => Array.isArray(m?.supported_parameters) && m.supported_parameters.includes('tools')).map(m => m.id);
  if (tl.length) ids = tl;
  /* /models отвечает не всё. Пустой запрос к модели (модель не запускается, токены не тратятся): сервер сначала проверяет ключ (401),
     потом тело (400). Так видно, подходит ли ключ к Ollama Cloud, и не закрыл ли Cloudflare только запросы к модели (так у JustWoker) */
  const p = await apiFetch(base + '/chat/completions', { method: 'POST', headers: { ...auth, 'Content-Type': 'application/json' }, body: '{}', signal: AbortSignal.timeout(15000) }).catch(() => null);
  if (p) {
    const cf = cfBlock(p.status, await p.text().catch(() => ''), p.headers);
    if (cf) throw new HttpErr(502, cfMessage(cf, base + '/chat/completions', p.headers));
    if (key && isOllamaCloud(base) && (p.status === 401 || p.status === 403)) throw new HttpErr(p.status, 'HTTP ' + p.status, { upstream: p.status });
  }
  /* /models у OpenRouter открыт всем — ключ проверяем отдельно; без купленных кредитов работают только модели «:free» (иначе 402) */
  let free = null;
  if (key && isOpenRouter(base)) {
    const k = await apiFetch(base + '/key', { headers: { Authorization: 'Bearer ' + key }, signal: AbortSignal.timeout(15000) }).catch(() => null);
    if (k && (k.status === 401 || k.status === 403)) throw new HttpErr(k.status, 'HTTP ' + k.status, { upstream: k.status });
    const d = k && k.ok ? (await k.json().catch(() => null))?.data : null;
    if (d?.is_free_tier) {
      free = { limit: d.free_model_daily_requests?.limit || 0 };
      const fr = ids.filter(x => /:free$/i.test(x));
      if (fr.length) ids = fr;
    }
  }
  return { models: ids.slice(0, 2000), free, needKey: !key && (isOpenRouter(base) || isOllamaCloud(base)) };
}

/* списки моделей для субагентов (list_subagent_models) — тем же путём, что в настройках */
hooks.models = (c, base) => models(c, { base });

/* ---------- Qwen: вход по email и паролю ----------
   Сервер сам входит на chat.qwen.ai, сохраняет токен и (хешем) пароль — дальше токен обновляется сам, до истечения */
async function qwenLogin(c, b) {
  const email = String(b.email || '').trim().slice(0, 200), ph = QW.hashPass(String(b.password || ''));
  if (!email || !b.password) throw new HttpErr(400, 'Впиши email и пароль от chat.qwen.ai');
  let token;
  /* антибот Alibaba показал слайдер — так и скажем: в приложении появится «Пройти проверку», а потом вход повторится */
  try { token = await QW.signin(email, ph, undefined, c.qw.v, () => c.qw.save()); }
  catch (e) { throw new HttpErr(e.captcha ? 403 : e.status === 401 ? 401 : e.status === 400 ? 400 : 502, e.human || e.message, { human: true, ...(e.captcha ? { captcha: true, url: e.url || '', prov: 'qwen', browser: DC.available() } : {}) }); }
  const s = c.set.v;
  s.qwAuth = { email, ph };
  s.provs = provsOf(c.settings());
  c.setQwenKey(token);
  return { ok: true, email, exp: QW.tokenInfo(token).exp * 1000 || 0 };
}
/* ---------- DeepSeek: вход по email (или телефону) и паролю ----------
   Сервер сам входит на chat.deepseek.com и сохраняет токен, а пароль — зашифрованным (store.seal): когда токен истечёт,
   агент войдёт заново сам (agent.dsRelogin). Сайт не узнал устройство — берём настоящий отпечаток из браузера
   на этом сервере (webcheck.deviceId) и пробуем ещё раз; не вышло — окно входа (webcheck, why 'login') */
async function dsLogin(c, b) {
  const login = String(b.login || '').trim().slice(0, 200), password = String(b.password || '');
  if (!DS.isLogin(login) || !password) throw new HttpErr(400, 'Впиши email (или телефон) и пароль от chat.deepseek.com');
  if (password.length > 200) throw new HttpErr(400, 'Слишком длинный пароль');
  const st = c.ds.v, save = () => c.ds.save();
  let r = null, err = null;
  try { r = await DS.signin(st, { login, password }, null, save); }
  catch (e) {
    err = e;
    if (e.device && DC.available()) {
      const dev = await DC.deviceId(c).catch(() => '');
      if (dev) try { r = await DS.signin(st, { login, password, device: dev }, null, save); err = null; } catch (e2) { err = e2; }
    }
  }
  if (err) {
    /* окну входа понадобятся логин и пароль — чтобы после входа там сохранить их для автообновления */
    if (err.device) pendingDs.set(c.u.id, { login, pw: seal(password), t: Date.now() });
    throw new HttpErr(err.badPass || err.status === 400 ? 400 : err.captcha || err.device || err.waf || err.banned ? 403 : err.status === 401 ? 401 : 502, err.human || err.message,
      { human: true, ...(err.device ? { device: true } : {}), ...(err.captcha ? { captcha: true, prov: 'deepseek' } : {}), browser: DC.available() });
  }
  dsKeep(c, r.token, { login, pw: seal(password) });
  return { ok: true, login: r.login || login };
}
/* ---------- Kiro: вход по коду устройства ----------
   Приложение открывает страницу входа Kiro (или AWS) окошком в браузере пользователя, а сервер опрашивает Kiro и,
   как только вход подтверждён, сам сохраняет доступ (kiro.js → loginStart). Чей аккаунт — спрашиваем у Kiro */
async function kiroSave(c, token, auth) {
  c.setKrAuth(auth, token);
  try { const u = await KR.usage(token, auth); if (u.email && c.set.v.krAuth) { c.set.v.krAuth.email = u.email; c.set.save(); } return u.email; } catch { return ''; }
}
async function kiroLogin(c, b) {
  const how = String(b.how || '');
  if (!['google', 'github', 'email', 'builder'].includes(how)) throw new HttpErr(400, 'Неизвестный способ входа');
  try { return await KR.loginStart(c.u.id, how, (t, d) => kiroSave(c, t.access, KR.authFrom(t, d))); }
  catch (e) { throw new HttpErr(e.status === 400 ? 400 : 502, e.human || e.message, { human: true }); }
}
/* «Токен вручную»: refresh-токен или kiro-auth-token.json — проверяем сразу, обновив доступ */
async function kiroImport(c, b) {
  let r;
  try { r = await KR.importAuth(String(b.text || '').slice(0, 20000)); }
  catch (e) { throw new HttpErr(e.status === 400 ? 400 : e.relogin ? 401 : 502, e.human || e.message, { human: true }); }
  const login = await kiroSave(c, r.token, r.auth);
  return { ok: true, login };
}

/* ---------- Antigravity: вход через Google ----------
   Приложение открывает страницу Google окошком в браузере пользователя; код со страницы localhost:51121 сервер ловит
   сам (если Personal Computer открыт на этом же компьютере) или получает вставленным адресом (agCode). Дальше —
   доступ, чей аккаунт, проект Cloud Code (antigravity.js → loginStart, account) */
async function agSave(c, t, how = 'google') {
  const info = await AG.account(t.access, {});
  c.setAgAuth(AG.authFrom(t, { ...info, how }), t.access);
  return info.email;
}
function agLogin(c) {
  try { return AG.loginStart(c.u.id, t => agSave(c, t)); }
  catch (e) { throw new HttpErr(502, e.human || e.message, { human: true }); }
}
function agCode(c, b) {
  try { return AG.loginCode(c.u.id, String(b.text || '').slice(0, 8000)); }
  catch (e) { throw new HttpErr(e.status === 409 ? 409 : 400, e.human || e.message, { human: true }); }
}
/* «Токен вручную»: refresh_token или файл входа — проверяем сразу, обновив доступ; проект берём из файла или у Google */
async function agImport(c, b) {
  let r, info;
  try {
    r = await AG.importAuth(String(b.text || '').slice(0, 50000));
    const [pj, ui] = await Promise.all([r.auth.project ? { project: r.auth.project } : AG.project(r.token), r.auth.email ? {} : AG.userinfo(r.token).catch(() => ({}))]);
    info = { ...pj, email: String(ui.email || '').slice(0, 200), name: String(ui.name || '').slice(0, 100) };
  } catch (e) { throw new HttpErr(e.status === 400 ? 400 : e.relogin ? 401 : e.verify ? 403 : 502, e.human || e.message, { human: true }); }
  const auth = { ...r.auth, ...Object.fromEntries(Object.entries(info).filter(([, v]) => v)) };
  c.setAgAuth(auth, r.token);
  return { ok: true, login: auth.email || '' };
}

/* ---------- Z Code: вход окном Z.ai (или BigModel) ----------
   Приложение открывает страницу входа в браузере пользователя, а сервер сам спрашивает zcode.z.ai «готово?» —
   ничего не вставляют. Дальше сервер сам берёт ключ проекта и смотрит подписку (zcode.js → loginStart, connect) */
async function zcLogin(c, b) {
  try { return await ZC.loginStart(c.u.id, String(b.site || ''), async t => { const r = await ZC.connect(t); c.setZcAuth(r.auth, r.key); return r.auth.email || r.auth.name; }); }
  catch (e) { throw new HttpErr(502, e.human || e.message, { human: true }); }
}
/* «Ключ вручную»: API-ключ z.ai / BigModel — проверяем сразу (чей сайт, есть ли Coding Plan) */
async function zcImport(c, b) {
  let r;
  try { r = await ZC.importKey(String(b.text || '').slice(0, 20000), String(b.site || '')); }
  catch (e) { throw new HttpErr(e.status === 400 ? 400 : 502, e.human || e.message, { human: true }); }
  c.setZcAuth(r.auth, r.key);
  return { ok: true, plan: r.auth.plan, site: r.auth.site };
}

/* вход, который ждёт окна входа (сайт не узнал устройство): 15 минут */
const pendingDs = new Map();
function dsKeep(c, token, auth) {
  if (auth) c.set.v.dsAuth = auth;
  c.set.v.provs = provsOf(c.settings());
  c.setDsKey(token);
}
/* окно проверки: что сделано — то и сохраняем (вход в окне: токен, а если ждал вход по паролю — и его) */
function checkWatch(c, s) {
  if (s.watched) return s;
  s.watched = true;
  s.on('done', d => {
    if (d.why !== 'login' || !d.token) return;
    /* Qwen: токен из вкладки (вход по email, GitHub…) — как «Войти через Google», только без закладки */
    if (d.prov === 'qwen') { c.set.v.provs = provsOf(c.settings()); c.setQwenKey(d.token); return; }
    if (d.prov !== 'deepseek') return;
    const p = pendingDs.get(c.u.id); pendingDs.delete(c.u.id);
    dsKeep(c, d.token, p && Date.now() - p.t < 15 * 60e3 ? { login: p.login, pw: p.pw } : null);
  });
  return s;
}
/* поток окна проверки: состояние и кадры экрана (JPEG). Окна нет — сразу «нет» */
function checkStream(req, res, u) {
  res.writeHead(200, { ...SEC, 'content-type': 'text/event-stream; charset=utf-8', 'cache-control': 'no-store, no-transform', 'x-accel-buffering': 'no', connection: 'keep-alive' });
  const send = (ev, d) => res.write(`event: ${ev}\ndata: ${JSON.stringify(d)}\n\n`);
  const s = DC.sessionOf(u);
  if (!s) { send('state', { state: 'none' }); return res.end(); }
  send('state', s.pub());
  if (s.frame) send('frame', s.frame);
  /* кадры — не чаще 12 в секунду, последний не теряется */
  let last = 0, pend = null, ft = null;
  const flush = () => { ft = null; if (pend) { last = Date.now(); send('frame', pend); pend = null; } };
  const on = {
    state: d => send('state', d),
    frame: f => { pend = f; if (!ft) ft = setTimeout(flush, Math.max(0, 80 - (Date.now() - last))); },
    end: () => { flush(); send('state', s.pub()); res.end(); },
  };
  for (const k in on) s.on(k, on[k]);
  const hb = setInterval(() => res.write(': ping\n\n'), 20000);
  const done = () => { clearInterval(hb); clearTimeout(ft); for (const k in on) s.off(k, on[k]); };
  req.on('close', done); res.on('error', done);
}
async function checkAct(c, u, b) {
  const act = String(b.act || '');
  if (act === 'open') {
    const why = b.why === 'login' ? 'login' : 'check', url = typeof b.url === 'string' ? b.url.slice(0, 4000) : '';
    try { checkWatch(c, await DC.open(c, DC.provOf(b.prov), why, { w: +b.w || 900, h: +b.h || 760, url })); }
    catch (e) { if (e.nobrowser) throw new HttpErr(409, e.message, { nobrowser: true }); throw new HttpErr(502, e.message); }
    return { ok: true, ...DC.sessionOf(u)?.pub() };
  }
  const s = DC.sessionOf(u);
  if (act === 'close') { DC.close(u); return { ok: true }; }
  if (!s) throw new HttpErr(404, 'Окно проверки уже закрыто');
  if (act === 'input') { await s.input(b.ev || {}).catch(() => {}); return { ok: true }; }
  if (act === 'size') { await s.size(+b.w, +b.h); return { ok: true }; }
  if (act === 'reload') { await s.reload(); return { ok: true }; }
  throw new HttpErr(400, 'неизвестное действие');
}
/* отпечаток устройства и User-Agent из твоего браузера (закладка «Войти через Google» приносит их вместе с токеном):
   тогда и вход по паролю, и запросы идут от «твоего» браузера */
function dsDevice(c, b) {
  const st = DS.ident(c.ds.v), dev = String(b.device || '').trim(), ua = String(b.ua || '').trim();
  if (dev && /^[\x21-\x7e]{16,1024}$/.test(dev)) st.dev = dev;
  if (ua && /^Mozilla\/5\.0 [\x20-\x7e]{20,380}$/.test(ua)) { st.ua = ua; delete st.auto; }
  if (typeof b.lang === 'string' && /^[\w,;=.\s*-]{2,200}$/.test(b.lang)) st.lang = b.lang;
  c.ds.save();
  return { ok: true, device: !!st.dev };
}

/* фоном: у кого Qwen — токен продлеваем заранее (за 5 минут), чтобы он не истёк между сообщениями.
   Повторный вход по паролю — только по делу (перед запросом), продление сессии — дёшево */
function qwenKeepAlive() {
  for (const u of A.listUsers()) {
    const c = getChat(u), S = c.settings();
    /* только у тех, кто пользовался Qwen в последние 6 часов: незачем входить в аккаунт круглые сутки */
    if (!QW.isQwen(S.base) || !S.key || !(Date.now() - (c.qwUsed || 0) < 6 * 3600e3)) continue;
    const left = QW.tokenLeft(S.key);
    if (left < 300e3 && left > 20e3) c.qwenKey(true).catch(e => console.warn('qwen: токен', u.name + ':', e.message));
  }
}

/* ---------- обновления: что стоит, что нового, как идёт обновление (busy — сколько задач продолжатся после перезапуска) ---------- */
const updInfo = u => ({ ...U.summary(), status: U.updateStatus(), version: VERSION, admin: !!u.admin, ready: U.updaterReady(),
  busy: A.listUsers().filter(x => getChat(x).running).length });
/* доступ агента: users — сколько людей получат root вместе с ним (агент и терминал у всех общие) */
const accInfo = async u => ({ ...await AC.accessInfo(u), users: A.listUsers().length, busy: A.listUsers().filter(x => getChat(x).running).length });

/* ---------- проводник: файловая система сервера от имени агента (см. fsx.js) ----------
   Всё идёт через исполнитель (personalcomputer-agent): у проводника ровно те же права, что у агента и терминала,
   а данные сервера Personal Computer ему недоступны. Отдача байтов — с диапазонами (перемотка видео) и ETag. */
const FS_CODE = { ENOENT: 404, EACCES: 403, EPERM: 403, EEXIST: 409, ENOTEMPTY: 409, ENOSPC: 507, EDQUOT: 507 };
const fsErr = r => new HttpErr(FS_CODE[r.code] || 400, r.err, { fcode: r.code || null });
/* что можно показать прямо в браузере; остальное — как текст (только для fetch) или скачиванием */
const FS_TYPES = {
  png: 'image/png', apng: 'image/apng', jpg: 'image/jpeg', jpeg: 'image/jpeg', jfif: 'image/jpeg', jpe: 'image/jpeg', gif: 'image/gif', webp: 'image/webp',
  avif: 'image/avif', bmp: 'image/bmp', ico: 'image/x-icon', cur: 'image/x-icon', svg: 'image/svg+xml', tif: 'image/tiff', tiff: 'image/tiff',
  heic: 'image/heic', heif: 'image/heif', jxl: 'image/jxl',
  mp4: 'video/mp4', m4v: 'video/mp4', mov: 'video/mp4', webm: 'video/webm', ogv: 'video/ogg', mkv: 'video/x-matroska', '3gp': 'video/3gpp', mpg: 'video/mpeg', mpeg: 'video/mpeg', avi: 'video/x-msvideo',
  mp3: 'audio/mpeg', m4a: 'audio/mp4', aac: 'audio/aac', ogg: 'audio/ogg', oga: 'audio/ogg', opus: 'audio/ogg', wav: 'audio/wav', flac: 'audio/flac', weba: 'audio/webm', mid: 'audio/midi', midi: 'audio/midi',
  pdf: 'application/pdf', ttf: 'font/ttf', otf: 'font/otf', woff: 'font/woff', woff2: 'font/woff2',
};
const etagOf = sig => '"' + crypto.createHash('sha1').update(String(sig)).digest('hex').slice(0, 20) + '"';
const fsq = (u, url, extra) => ({ path: url.searchParams.get('path') || '', cwd: userDir(u), ...extra });
/* запрос оборвался — отменяем долгую операцию (поиск, подсчёт размера) */
const onAbort = (req, res) => { const ac = new AbortController(); res.on('close', () => { if (!res.writableFinished) ac.abort(); }); return ac.signal; };

async function fsRaw(req, res, u, url) {
  const p = url.searchParams.get('path') || '', dl = url.searchParams.get('dl') === '1';
  /* один диапазон: bytes=a-b, bytes=a-, bytes=-n */
  const rm = /^bytes=(\d*)-(\d*)$/.exec(String(req.headers.range || '').trim());
  let want = null;
  if (rm && (rm[1] || rm[2])) want = rm[1] ? { start: +rm[1], end: rm[2] ? +rm[2] : undefined } : { last: +rm[2] };
  if (want && want.end !== undefined && want.end < want.start) want = null;
  let r = await fsGet({ path: p, cwd: userDir(u), ...(want || {}) });
  if (r.err) throw fsErr(r);
  const etag = etagOf(r.head.sig);
  /* файл поменялся с тех пор, как браузер начал его читать по кусочкам, — отдаём целиком */
  if (want && req.headers['if-range'] && req.headers['if-range'] !== etag) {
    r.stream.destroy(); want = null;
    r = await fsGet({ path: p, cwd: userDir(u) });
    if (r.err) throw fsErr(r);
  }
  const { head, stream } = r, size = head.size;
  if (req.headers['if-none-match'] === etag && !want) { stream.destroy(); res.writeHead(304, { ...SEC, etag }); return res.end(); }
  if (want && want.start !== undefined && want.start >= size && size > 0) {
    stream.destroy();
    res.writeHead(416, { ...SEC, 'content-range': `bytes */${size}` }); return res.end();
  }
  const ext = String(head.name).split('.').pop().toLowerCase();
  const type = dl ? 'application/octet-stream' : FS_TYPES[ext] || 'text/plain; charset=utf-8';
  const inline = !dl && !!FS_TYPES[ext];
  /* ?v=время-размер — версия файла в адресе (миниатюры): такой ответ можно держать в кэше браузера */
  const h = { ...SEC, 'content-type': type, 'accept-ranges': 'bytes', etag, 'cache-control': url.searchParams.get('v') ? 'private, max-age=86400' : 'private, no-cache', 'cross-origin-resource-policy': 'same-origin',
    'content-disposition': `${inline ? 'inline' : 'attachment'}; filename*=UTF-8''${encodeURIComponent(head.name)}` };
  /* скрипты из файлов сервера не исполняются никогда: песочница без скриптов (у PDF её нет — встроенный просмотрщик в песочнице не открывается) */
  if (ext !== 'pdf' || dl) h['content-security-policy'] = "default-src 'none'; img-src 'self' data:; media-src 'self'; style-src 'unsafe-inline'; sandbox";
  const part = !!want && size > 0;
  h['content-length'] = size ? head.end - head.start + 1 : 0;
  if (part) h['content-range'] = `bytes ${head.start}-${head.end}/${size}`;
  if (head.root) h['x-personalcomputer-root'] = '1';
  res.writeHead(part ? 206 : 200, h);
  if (req.method === 'HEAD') { stream.destroy(); return res.end(); }
  res.on('close', () => stream.destroy());
  stream.on('error', () => res.destroy());
  stream.pipe(res);
}

async function fsApi(req, res, u, url) {
  const p = url.pathname, M = req.method;
  switch (p) {
    case '/api/fs/info': {
      if (M !== 'GET') break;
      const i = await agentInfo();
      return json(res, 200, { home: userDir(u), work: CFG.work, agent: i.user || 'personalcomputer-agent', root: !!i.sudo, accessCtl: CFG.accessCtl, admin: !!u.admin, maxUpload: CFG.maxUpload });
    }
    case '/api/fs/list': case '/api/fs/stat': case '/api/fs/search': case '/api/fs/du': case '/api/fs/archive': {
      if (M !== 'GET') break;
      const fop = p.slice(8), q = fsq(u, url, fop === 'search' ? { q: url.searchParams.get('q') || '', hidden: url.searchParams.get('hidden') === '1' } : {});
      const r = await fsCmd({ ...q, fop }, fop === 'search' || fop === 'du' ? onAbort(req, res) : undefined);
      if (r.err) throw fsErr(r);
      return json(res, 200, r);
    }
    case '/api/fs/op': {
      if (M !== 'POST') break;
      const b = await jbody(req, 12 * 2 ** 20);
      if (!['mkdir', 'newfile', 'rename', 'copy', 'move', 'delete', 'chmod', 'write', 'extract', 'pack'].includes(b.fop)) throw new HttpErr(400, 'неизвестная операция');
      const q = { fop: b.fop, cwd: userDir(u) };
      for (const k of ['path', 'name', 'dest', 'content', 'expect', 'mode']) if (b[k] != null) q[k] = typeof b[k] === 'number' ? b[k] : String(b[k]);
      if (Array.isArray(b.paths)) q.paths = b.paths.slice(0, 5000).map(String);
      if (b.create) q.create = true;
      const r = await fsCmd(q);
      if (r.err) throw fsErr(r);
      return json(res, 200, r);
    }
    case '/api/fs/raw': if (M === 'GET' || M === 'HEAD') return fsRaw(req, res, u, url); break;
    case '/api/fs/tar': {
      if (M !== 'GET') break;
      const r = await fsGet({ path: url.searchParams.get('path') || '', cwd: userDir(u), tar: true });
      if (r.err) throw fsErr(r);
      res.writeHead(200, { ...SEC, 'content-type': 'application/gzip', 'cache-control': 'no-store', 'content-security-policy': "default-src 'none'; sandbox",
        'content-disposition': `attachment; filename*=UTF-8''${encodeURIComponent(r.head.name)}` });
      res.on('close', () => r.stream.destroy());
      r.stream.on('error', () => res.destroy());
      return void r.stream.pipe(res);
    }
    case '/api/fs/upload': {
      if (M !== 'PUT' && M !== 'POST') break;
      const n = +req.headers['content-length'];
      if (!(n >= 0) || req.headers['content-length'] == null) throw new HttpErr(411, 'нужен размер файла');
      if (n > CFG.maxUpload) throw new HttpErr(413, 'файл больше ' + Math.round(CFG.maxUpload / 2 ** 20) + ' МБ');
      const r = await fsUpload({ dir: url.searchParams.get('dir') || '', name: url.searchParams.get('name') || '', size: n, over: url.searchParams.get('over') === '1', cwd: userDir(u) }, req);
      if (r.err) { req.resume(); throw fsErr(r); }
      return json(res, 200, r);
    }
  }
  throw new HttpErr(404, 'нет такого метода');
}

/* ---------- API для других проектов: что показать в настройках ----------
   Адрес — публичный адрес сервера (или тот, по которому открыта страница) + /v1; провайдеры — для ограничения ключа */
function keysInfo(chat, req) {
  const S = chat.settings(), origin = CFG.publicUrl || (req.headers.host ? (CFG.secureCookie ? 'https://' : 'http://') + req.headers.host : '');
  return { keys: AK.listKeys(chat.u.id), endpoint: origin ? origin + '/v1' : null, enabled: CFG.api, max: AK.MAX_KEYS,
    main: { provider: SA.provOf(S.base).id, model: S.model },
    providers: SA.allProviders(S).map(p => ({ id: p.id, name: p.name, available: SA.availability(S, p.base).available })) };
}

/* ---------- маршруты ---------- */
async function api(req, res, url) {
  const p = url.pathname, M = req.method;
  if (M !== 'GET' && M !== 'HEAD') {
    if (req.headers['x-personalcomputer'] !== '1' || !sameOrigin(req)) throw new HttpErr(403, 'запрос отклонён (CSRF)');
  }
  if (p === '/api/health') return json(res, 200, { ok: true, version: VERSION });
  const ip = clientIp(req);

  if (p === '/api/register' && M === 'POST') {
    if (A.limited('ip:' + ip)) throw new HttpErr(429, 'Слишком много попыток. Подожди 15 минут.');
    const b = await jbody(req);
    let u;
    try { u = await A.register(b.name, b.password, b.invite); }
    catch (e) { if (e.code === 'invite') A.fail('ip:' + ip); throw new HttpErr(400, e.message, { field: e.code || null }); }
    userDir(u);
    return json(res, 200, { user: A.publicUser(u) }, { 'set-cookie': setCookie(A.newSession(u, req.headers['user-agent']), A.SESSION_MAX_AGE) });
  }
  if (p === '/api/login' && M === 'POST') {
    const b = await jbody(req), name = A.normName(b.name);
    if (A.limited('ip:' + ip, 'u:' + name)) throw new HttpErr(429, 'Слишком много попыток. Подожди 15 минут.');
    const u = await A.login(name, String(b.password || ''));
    if (!u) { A.fail('ip:' + ip, 'u:' + name); throw new HttpErr(401, 'Неверное имя или пароль'); }
    A.clearFails('u:' + name);
    return json(res, 200, { user: A.publicUser(u) }, { 'set-cookie': setCookie(A.newSession(u, req.headers['user-agent']), A.SESSION_MAX_AGE) });
  }

  const u = userOf(req);
  if (p === '/api/me') {
    if (!u) return json(res, 401, { error: 'нужен вход', setup: !A.hasUsers(), invite: !CFG.allowRegister });
    return json(res, 200, { user: A.publicUser(u), version: VERSION, build: U.buildId(), publicUrl: CFG.publicUrl || null });
  }
  if (!u) throw new HttpErr(401, 'нужен вход');
  if (p.startsWith('/api/fs/')) return fsApi(req, res, u, url);
  const chat = getChat(u);
  /* симуляция апокалипсиса: свой мир, свои маршруты (sim/index.js) */
  if (p === '/api/sim' || p.startsWith('/api/sim/')) return SIM.api(req, res, url, chat, { json, jbody, sec: SEC });

  switch (p) {
    case '/api/logout':
      if (M !== 'POST') break;
      if (url.searchParams.get('all') === '1') A.dropSessions(u.id); else A.endSession(sid(req));
      return json(res, 200, { ok: true }, { 'set-cookie': [setCookie('', 0), setCookie('', 0, OLD_COOKIE)] });
    case '/api/password': {
      if (M !== 'POST') break;
      const b = await jbody(req);
      if (!await A.login(u.name, String(b.old || ''))) { A.fail('u:' + u.name); throw new HttpErr(400, 'Старый пароль не подошёл'); }
      await A.setPassword(u, b.password);
      return json(res, 200, { ok: true }, { 'set-cookie': setCookie(A.newSession(u, req.headers['user-agent']), A.SESSION_MAX_AGE) });
    }
    case '/api/stream': return stream(req, res, u, url);
    case '/api/sys': if (M === 'GET') return json(res, 200, sysStats()); break;
    /* озвучка ответов через Gemini Live (ttslive.js): чтение, список моделей и голосов, эксперимент */
    case '/api/tts': if (M === 'POST') return TL.ttsHttp(req, res, u, chat.settings(), await jbody(req)); break;
    case '/api/tts/models': if (M === 'GET') return json(res, 200, await TL.models(chat.settings())); break;
    case '/api/tts/test': if (M === 'POST') return TL.testHttp(req, res, u, chat.settings(), await jbody(req)); break;
    case '/api/welcome': if (M === 'GET') return json(res, 200, await welcomeInfo(u)); break;
    case '/api/settings':
      if (M === 'GET') return json(res, 200, pubSettings(chat));
      if (M === 'PUT') { putSettings(chat, await jbody(req)); SIM.settingsChanged(chat); return json(res, 200, pubSettings(chat)); }
      break;
    case '/api/models': if (M === 'POST') return json(res, 200, await models(chat, await jbody(req))); break;
    /* субагенты (настройки → Модель → «Субагенты»): провайдеры, доступность и модели — то же, что видит list_subagent_models.
       Без provider — только то, что уже известно (быстро); с provider — его модели (refresh=1 — заново) */
    case '/api/subagent':
      if (M === 'GET') {
        const pv = url.searchParams.get('provider') || '';
        return json(res, 200, await SA.listModels(chat, { provider: pv, refresh: url.searchParams.get('refresh') === '1' }, hooks.models, { fetch: !!pv }));
      }
      break;
    case '/api/deepseek/login':
      if (M === 'POST') return json(res, 200, await dsLogin(chat, await jbody(req)));
      break;
    case '/api/deepseek/device': if (M === 'POST') return json(res, 200, dsDevice(chat, await jbody(req))); break;
    /* окно проверки «я не робот» (DeepSeek, Qwen) и вход в окне DeepSeek: поток экрана, открыть, ввод, закрыть */
    case '/api/check':
      if (M === 'GET') return checkStream(req, res, u);
      if (M === 'POST') return json(res, 200, await checkAct(chat, u, await jbody(req)));
      break;
    /* браузер для окна проверки: есть ли он и можно ли поставить отсюда (администратор, у агента полный доступ) */
    case '/api/browser':
      if (M === 'GET') return json(res, 200, { ...DC.browserInfo(), admin: !!u.admin, root: CFG.agentSudo, job: DC.installState() });
      if (M === 'POST') {
        if (!u.admin) throw new HttpErr(403, 'Поставить браузер может только администратор');
        if (!CFG.agentSudo) throw new HttpErr(409, 'У агента нет полного доступа (root) — поставь браузер командой на сервере: sudo personalcomputer browser');
        return json(res, 200, { job: DC.install(runCmd) });
      }
      break;
    /* Kiro: вход (начать, как идёт, отменить) и токен вручную */
    case '/api/kiro/login':
      if (M === 'POST') return json(res, 200, await kiroLogin(chat, await jbody(req)));
      if (M === 'GET') return json(res, 200, KR.loginOf(u.id));
      if (M === 'DELETE') { KR.loginStop(u.id); return json(res, 200, { ok: true }); }
      break;
    case '/api/kiro/import': if (M === 'POST') return json(res, 200, await kiroImport(chat, await jbody(req))); break;
    /* Antigravity: вход через Google (начать, как идёт, вставить адрес со страницы localhost, отменить) и токен вручную */
    case '/api/antigravity/login':
      if (M === 'POST') return json(res, 200, agLogin(chat));
      if (M === 'GET') return json(res, 200, AG.loginOf(u.id));
      if (M === 'PUT') return json(res, 200, agCode(chat, await jbody(req)));
      if (M === 'DELETE') { AG.loginStop(u.id); return json(res, 200, { ok: true }); }
      break;
    case '/api/antigravity/import': if (M === 'POST') return json(res, 200, await agImport(chat, await jbody(req))); break;
    /* Z Code: вход окном Z.ai/BigModel (начать, как идёт, отменить) и API-ключ вручную */
    case '/api/zcode/login':
      if (M === 'POST') return json(res, 200, await zcLogin(chat, await jbody(req)));
      if (M === 'GET') return json(res, 200, ZC.loginOf(u.id));
      if (M === 'DELETE') { ZC.loginStop(u.id); return json(res, 200, { ok: true }); }
      break;
    case '/api/zcode/import': if (M === 'POST') return json(res, 200, await zcImport(chat, await jbody(req))); break;
    case '/api/qwen/login':
      if (M === 'POST') return json(res, 200, await qwenLogin(chat, await jbody(req)));
      if (M === 'DELETE') { delete chat.set.v.qwAuth; chat.set.save(); return json(res, 200, pubSettings(chat)); }
      break;
    case '/api/chat': {
      if (M !== 'POST') break;
      const b = await jbody(req, 40 * 2 ** 20);
      const files = (Array.isArray(b.files) ? b.files : []).slice(0, 20).map(f => ({ name: safeName(f.name), path: String(f.path || ''), size: +f.size || 0, fid: /^[0-9a-f]{24}$/.test(f.fid) ? f.fid : null }))
        .filter(f => f.path.startsWith(userDir(u) + '/inbox/'));
      const parts = (Array.isArray(b.parts) ? b.parts : []).slice(0, 10).filter(x => x && (x.type === 'image_url' || x.type === 'file'));
      let r;
      try { r = chat.submit({ text: b.text, files, parts, origin: 'web', c: convId(b.c) }); } catch (e) { throw new HttpErr(e.status || 400, e.message, e.busy ? { busy: true } : undefined); }
      return json(res, 200, { ok: true, ...r });
    }
    /* отвечаем, когда задача уже остановлена: страница сразу показывает итог, даже если поток событий отстал */
    case '/api/chat/stop':
      if (M !== 'POST') break;
      await Promise.race([chat.stop(), new Promise(ok => setTimeout(ok, 5000).unref())]);
      return json(res, 200, { ok: true, ...chat.runState() });
    case '/api/chat/now': if (M === 'POST') return json(res, 200, { ok: chat.hurry() }); break;
    case '/api/chat/unqueue': {
      if (M !== 'POST') break;
      const q = chat.unqueue(String((await jbody(req)).id || ''));
      if (!q) throw new HttpErr(404, 'Personal Computer уже прочёл это сообщение');
      return json(res, 200, { ok: true, text: q.text, files: q.files });
    }
    case '/api/chat/retry': if (M === 'POST') { try { chat.retry('web', convId((await jbody(req)).c)); } catch (e) { throw new HttpErr(e.status || 400, e.message, e.busy ? { busy: true } : undefined); } return json(res, 200, { ok: true }); } break;
    /* прежняя «Очистить чат»: теперь — новый чат, а прошлый остаётся в истории */
    /* размышления модели в чате (окно по долгому нажатию на компьютер): c — какой чат, по умолчанию тот, где работает агент */
    case '/api/chat/thoughts': if (M === 'GET') { const c = url.searchParams.get('c'); return json(res, 200, { list: chat.thoughts(c ? convId(c) : undefined) }); } break;
    /* сводка (то же окно, вкладка «Обзор» и остальные): токены, окно, шаги, инструменты — одним ответом */
    case '/api/chat/insight': if (M === 'GET') { const c = url.searchParams.get('c'); return json(res, 200, chat.insight(c && chat.has(convId(c)) ? convId(c) : undefined)); } break;
    /* размер окна модели, который задал пользователь (0 — снова брать у провайдера) */
    case '/api/chat/window': if (M === 'POST') { try { return json(res, 200, { win: chat.setWindow((await jbody(req)).n) }); } catch (e) { throw new HttpErr(e.status || 400, e.message); } } break;
    case '/api/chat/clear': if (M === 'POST') return json(res, 200, { ok: true, c: await chat.fresh() }); break;
    /* «Сжать» (сводка → «Контекст»): свободен — сжимает сейчас, работает — перед следующим шагом. Пересказ бывает долгим:
       дольше 20 с не ждём (прокси вроде Cloudflare обрывают долгие ответы) — итог придёт событиями (run, ctx, заметка в чате) */
    case '/api/chat/compact': {
      if (M !== 'POST') break;
      const p = chat.compactCmd(convId((await jbody(req)).c)).then(r => r, e => ({ err: e }));
      const r = await Promise.race([p, new Promise(ok => setTimeout(() => ok({ pending: true }), 20000).unref())]);
      if (r.err) throw new HttpErr(r.err.status || 400, r.err.message, r.err.busy ? { busy: true } : undefined);
      return json(res, 200, { ok: true, ...r });
    }
    /* история чатов: список (с поиском), новый чат */
    case '/api/chats':
      if (M === 'GET') return json(res, 200, { list: chat.listConvs(url.searchParams.get('q')), cur: chat.idx.v.cur, ...chat.runState() });
      if (M === 'POST') return json(res, 200, { c: chat.newConv() });
      break;
    case '/api/upload': {
      if (M !== 'POST') break;
      const n = +req.headers['content-length'];
      if (!(n >= 0) || n > CFG.maxFile) throw new HttpErr(413, 'файл больше ' + Math.round(CFG.maxFile / 2 ** 20) + ' МБ');
      const f = await putInbox(u, url.searchParams.get('name') || 'file', req).catch(e => { throw new HttpErr(400, e.message); });
      const copy = await storeCopy(u, f);
      return json(res, 200, { ...f, fid: copy?.fid || null });
    }
    case '/api/telegram':
      if (M === 'GET') return json(res, 200, TG.tgState(u));
      if (M === 'POST') { const b = await jbody(req); const r = await TG.connect(u, b.token).catch(e => { throw new HttpErr(400, e.message); }); return json(res, 200, { ...TG.tgState(u), link: r.link }); }
      if (M === 'DELETE' && req.headers['x-personalcomputer'] === '1') { TG.disconnect(u); return json(res, 200, TG.tgState(u)); }
      break;
    case '/api/telegram/link': if (M === 'POST') { try { return json(res, 200, { link: TG.newLink(u) }); } catch (e) { throw new HttpErr(400, e.message); } } break;
    case '/api/telegram/notify': if (M === 'POST') { const b = await jbody(req); try { TG.setNotify(u, b.mode); } catch (e) { throw new HttpErr(400, e.message); } return json(res, 200, TG.tgState(u)); } break;
    case '/api/invite':
      if (M !== 'POST') break;
      if (!u.admin) throw new HttpErr(403, 'только для администратора');
      { const code = A.createInvite(u.name); return json(res, 200, { code, url: (CFG.publicUrl || 'https://' + req.headers.host) + '/?invite=' + code }); }
    case '/api/tools':
      if (M === 'GET') return json(res, 200, await toolCatalog(chat));
      if (M === 'PUT') { const b = await jbody(req); setTools(chat, b.tools); return json(res, 200, await toolCatalog(chat)); }
      break;
    case '/api/mcp': {
      if (M !== 'POST') break;
      const name = X.mcpPut(u, await jbody(req));
      let err = null;
      try { await X.mcpRefresh(u, name); } catch (e) { err = e.message; }
      return json(res, 200, { name, err });
    }
    case '/api/mcp-restore': {
      if (M !== 'POST') break;
      const name = X.mcpRestore(u, String((await jbody(req)).name || ''));
      let err = null;
      try { await X.mcpRefresh(u, name); } catch (e) { err = e.message; }
      return json(res, 200, { name, err });
    }
    case '/api/skills':
      if (M === 'GET') return json(res, 200, { skills: await X.skillList(u), dir: X.skillsRoot(u) });
      if (M === 'POST') return json(res, 200, { name: await X.skillWrite(u, await jbody(req, 256 * 1024)) });
      break;
    case '/api/skill-install':
      if (M === 'POST') { const b = await jbody(req); return json(res, 200, { names: await X.skillInstall(u, b.url, b.name || undefined) }); }
      break;
    /* обновления: посмотреть и проверить может каждый, обновить — только администратор */
    case '/api/update':
      if (M === 'GET') return json(res, 200, updInfo(u));
      if (M !== 'POST' && M !== 'DELETE') break;
      if (!u.admin) throw new HttpErr(403, 'Обновлять Personal Computer может только администратор сервера');
      if (M === 'POST') U.requestUpdate(u); else U.cancelUpdate();
      return json(res, 200, updInfo(u));
    case '/api/update/check': if (M === 'POST') { await U.refresh(true); return json(res, 200, updInfo(u)); } break;
    /* доступ агента (root): посмотреть может каждый, переключить — только администратор; включить — с паролем */
    case '/api/access':
      if (M === 'GET') return json(res, 200, await accInfo(u));
      if (M !== 'POST' && M !== 'DELETE') break;
      if (!u.admin) throw new HttpErr(403, 'Доступ агента меняет только администратор сервера');
      if (M === 'DELETE') { try { AC.cancelAccess(); } catch (e) { throw new HttpErr(e.status || 400, e.message); } return json(res, 200, await accInfo(u)); }
      {
        const b = await jbody(req);
        if (typeof b.root !== 'boolean') throw new HttpErr(400, 'нужно root: true или false');
        if (b.root) {
          if (A.limited('u:' + u.name)) throw new HttpErr(429, 'Слишком много попыток. Подожди 15 минут.');
          if (!await A.login(u.name, String(b.password || ''))) { A.fail('u:' + u.name); throw new HttpErr(400, 'Пароль не подошёл', { field: 'password' }); }
          A.clearFails('u:' + u.name);
        }
        try { AC.requestAccess(b.root); } catch (e) { throw new HttpErr(e.status || 400, e.message); }
        return json(res, 200, await accInfo(u));
      }
    /* прокси: посмотреть может каждый (без ключей), менять — только администратор: через него ходит весь сервер */
    case '/api/proxy':
      if (M === 'GET') return json(res, 200, await PX.state(u));
      if (M !== 'PUT') break;
      if (!u.admin) throw new HttpErr(403, 'Прокси настраивает администратор сервера');
      try { await PX.update(await jbody(req)); } catch (e) { throw new HttpErr(e.status || 400, e.message); }
      return json(res, 200, await PX.state(u));
    case '/api/proxy/add': {
      if (M !== 'POST') break;
      if (!u.admin) throw new HttpErr(403, 'Прокси настраивает администратор сервера');
      const b = await jbody(req, 4 * 2 ** 20);
      let r; try { r = await PX.addInput(b.text, b.select !== false); } catch (e) { throw new HttpErr(e.status || 400, e.message); }
      return json(res, 200, { ...r, state: await PX.state(u) });
    }
    case '/api/proxy/test': {
      if (M !== 'POST') break;
      if (!u.admin) throw new HttpErr(403, 'Прокси проверяет администратор сервера');
      const b = await jbody(req), S = chat.settings();
      const r = await PX.test(typeof b.id === 'string' ? b.id : '', { base: S.base, key: S.key });
      return json(res, 200, { result: r, state: await PX.state(u) });
    }
    /* API для других проектов: ключи sk-pc-… (настройки → Сервер → «API для других проектов») */
    case '/api/keys':
      if (M === 'GET') return json(res, 200, keysInfo(chat, req));
      if (M === 'POST') {
        let r; try { r = AK.createKey(u.id, await jbody(req)); } catch (e) { throw new HttpErr(e.status || 400, e.message); }
        return json(res, 200, { ...r, ...keysInfo(chat, req) });
      }
      break;
    /* модели, которые увидит ключ без ограничений: для выбора модели по умолчанию и подсказки */
    case '/api/keys/models':
      if (M === 'GET') return json(res, 200, { data: await modelList(chat, { providers: [] }, { refresh: url.searchParams.get('refresh') === '1' }) });
      break;
    case '/api/account':
      if (M === 'GET') return json(res, 200, { user: A.publicUser(u), sessions: A.sessionCount(u.id), work: userDir(u), invites: u.admin ? A.inviteCount() : undefined, users: u.admin ? A.listUsers().map(A.publicUser) : undefined });
      break;
  }
  /* один чат: переименовать, удалить (вернуть можно минуту), вернуть */
  const cm = p.match(/^\/api\/chats\/([0-9a-f]{12})(\/restore)?$/);
  if (cm) {
    if (cm[2] && M === 'POST') { if (!chat.restore(cm[1])) throw new HttpErr(404, 'Чат уже не вернуть'); return json(res, 200, { ok: true }); }
    if (!cm[2] && M === 'PATCH') { try { chat.rename(cm[1], (await jbody(req)).title); } catch (e) { throw new HttpErr(e.status || 400, e.message); } return json(res, 200, { ok: true }); }
    if (!cm[2] && M === 'DELETE') { if (!await chat.remove(cm[1])) throw new HttpErr(404, 'Такого чата нет'); return json(res, 200, { ok: true, c: chat.cid }); }
  }
  const mm = p.match(/^\/api\/mcp\/([a-z0-9_-]{1,24})$/);
  if (mm) {
    if (M === 'POST') {
      const b = await jbody(req);
      X.mcpPatch(u, mm[1], b);
      let err = null;
      if (b.refresh) try { await X.mcpRefresh(u, mm[1]); } catch (e) { err = e.message; }
      return json(res, 200, { ok: true, err });
    }
    if (M === 'DELETE') { X.mcpDel(u, mm[1]); return json(res, 200, { ok: true }); }
  }
  const km = p.match(/^\/api\/keys\/([0-9a-f]{12})$/);
  if (km) {
    if (M === 'PATCH') { const r = AK.updateKey(u.id, km[1], await jbody(req)); if (!r) throw new HttpErr(404, 'Такого ключа нет'); return json(res, 200, { key: r, ...keysInfo(chat, req) }); }
    if (M === 'DELETE') { if (!AK.deleteKey(u.id, km[1])) throw new HttpErr(404, 'Такого ключа нет'); return json(res, 200, keysInfo(chat, req)); }
  }
  const sm = p.match(/^\/api\/skills\/([A-Za-z0-9][A-Za-z0-9._-]{0,63})$/);
  if (sm) {
    if (M === 'GET') { const raw = await X.skillRaw(u, sm[1]); if (raw == null) throw new HttpErr(404, 'нет такого навыка'); return json(res, 200, { name: sm[1], raw }); }
    if (M === 'POST') { await X.skillSet(u, sm[1], !!(await jbody(req)).on); return json(res, 200, { ok: true }); }
    if (M === 'DELETE') { await X.skillDel(u, sm[1]); return json(res, 200, { ok: true }); }
  }
  const pm = p.match(/^\/api\/proxy\/(servers|subs)\/([0-9a-f]{12})$/);
  if (pm && (M === 'DELETE' || (M === 'POST' && pm[1] === 'subs'))) {
    if (!u.admin) throw new HttpErr(403, 'Прокси настраивает администратор сервера');
    let r = null;
    try {
      if (M === 'POST') r = await PX.refreshSubById(pm[2]);
      else if (pm[1] === 'servers') await PX.removeServer(pm[2]);
      else await PX.removeSub(pm[2]);
    } catch (e) { throw new HttpErr(e.status || 400, e.message); }
    return json(res, 200, { ...(r || {}), state: await PX.state(u) });
  }
  const fm = p.match(/^\/api\/files\/([0-9a-f]{24})$/);
  if (fm && (M === 'GET' || M === 'HEAD')) {
    const f = getFile(u, fm[1]);
    if (!f) throw new HttpErr(404, 'файл не найден');
    const img = /^image\/(png|jpeg|gif|webp)$/.test(f.mime);
    const st = await fsp.stat(f.path).catch(() => null);
    if (!st) throw new HttpErr(404, 'файл не найден');
    res.writeHead(200, { ...SEC, 'content-type': img ? f.mime : 'application/octet-stream', 'content-length': st.size, 'cache-control': 'private, max-age=31536000, immutable',
      'content-disposition': `${img && url.searchParams.get('dl') !== '1' ? 'inline' : 'attachment'}; filename*=UTF-8''${encodeURIComponent(f.name)}`,
      'content-security-policy': "default-src 'none'; sandbox" });
    if (M === 'HEAD') return res.end();
    return fs.createReadStream(f.path).pipe(res);
  }
  throw new HttpErr(404, 'нет такого метода');
}

async function handle(req, res) {
  const url = new URL(req.url, 'http://x');
  const p = url.pathname;
  try {
    /* сайт Islamic Universities присылает пакеты заданий: свой ключ, без cookie и CSRF-заголовка */
    if (p.startsWith('/api/site/')) return await SITE.handleSite(req, res, url, { json, jbody });
    if (p.startsWith('/api/')) return await api(req, res, url);
    /* OpenAI-совместимый API для других проектов: свой вход (ключ sk-pc-…), свои ошибки и CORS */
    if (p === '/v1' || p.startsWith('/v1/')) return await handleGateway(req, res, url);
    if (p === TERM_PREFIX || p.startsWith(TERM_PREFIX + '/')) {
      const u = userOf(req);
      if (!u) { res.writeHead(401, { ...SEC, 'content-type': 'text/plain; charset=utf-8' }); return res.end('Нужен вход в Personal Computer'); }
      if (p === TERM_PREFIX) { res.writeHead(301, { location: TERM_PREFIX + '/' }); return res.end(); }
      return proxyHttp(req, res, u);
    }
    if (req.method !== 'GET' && req.method !== 'HEAD') throw new HttpErr(405, 'метод не разрешён');
    if (p === '/' || p === '/index.html') {
      if (!page || CFG.dev) loadPage();
      /* голосовой ввод — WebSocket к этому же сайту: 'self' в connect-src его покрывает не во всех браузерах (Safari) */
      const h = String(req.headers.host || ''), csp = /^[\w.-]+(:\d+)?$|^\[[\da-f:.]+\](:\d+)?$/i.test(h) ? page.csp.replace("connect-src 'self'", `connect-src 'self' wss://${h} ws://${h}`) : page.csp;
      return sendBuf(req, res, page, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-cache', 'content-security-policy': csp, 'x-frame-options': 'DENY' });
    }
    if (STATIC[p]) return await serveStatic(req, res, p);
    throw new HttpErr(404, 'не найдено');
  } catch (e) {
    const code = e.status || 500;
    if (code === 500) console.error('http:', req.method, p, e);
    if (res.headersSent) return res.destroy();
    json(res, code, { error: code === 500 ? 'внутренняя ошибка сервера' : e.message, ...(e.field ? { field: e.field } : {}), ...(e.upstream ? { upstream: e.upstream } : {}), ...(e.fcode ? { code: e.fcode } : {}), ...(e.busy ? { busy: true } : {}), ...(e.human ? { human: true } : {}), ...(e.needKey ? { needKey: true } : {}),
      /* DeepSeek, Qwen: нужна проверка (какому сайту, адрес слайдера), сайт не узнал устройство, есть ли на сервере браузер для окна проверки */
      ...(e.captcha ? { captcha: true } : {}), ...(e.device ? { device: true } : {}), ...(e.nobrowser ? { nobrowser: true } : {}), ...(typeof e.browser === 'boolean' ? { browser: e.browser } : {}),
      ...(e.prov ? { prov: e.prov } : {}), ...(typeof e.url === 'string' && e.url ? { url: e.url } : {}) });
  }
}

function upgrade(req, socket, head) {
  const p = new URL(req.url, 'http://x').pathname;
  const u = userOf(req);
  /* голосовой ввод (Gemini Live): только свой сайт и вошедший пользователь */
  if (p === STT.STT_PATH && u && req.headers.origin && sameOrigin(req)) return STT.sttUpgrade(req, socket, head, u, () => getChat(u).settings());
  if (!p.startsWith(TERM_PREFIX + '/') || !u || !sameOrigin(req) || !req.headers.origin) {
    socket.end('HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n');
    return;
  }
  proxyUpgrade(req, socket, head, u);
}

/* ---------- админ-сокет для команды `personalcomputer` на сервере (доступ: только root и personalcomputer) ---------- */
export const ADMIN_SOCK = () => path.join(CFG.data, 'admin.sock');
async function admin(cmd) {
  const [op, ...a] = cmd;
  switch (op) {
    case 'invite': {
      const days = Math.min(Math.max(+a[0] || 7, 1), 90), code = A.createInvite('cli', days * 864e5);
      return { code, url: CFG.publicUrl ? CFG.publicUrl + '/?invite=' + code : null, days };
    }
    case 'users': return { users: A.listUsers().map(u => ({ ...A.publicUser(u), sessions: A.sessionCount(u.id), running: getChat(u).running, telegram: TG.tgState(u).connected })) };
    case 'passwd': { const u = A.userByName(a[0]); if (!u) throw new Error('нет такого пользователя'); await A.setPassword(u, a[1]); return { ok: true }; }
    case 'admin': { const u = A.userByName(a[0]); if (!u) throw new Error('нет такого пользователя'); u.admin = a[1] !== 'off'; return { ok: true, admin: u.admin }; }
    case 'deluser': {
      const u = A.userByName(a[0]); if (!u) throw new Error('нет такого пользователя');
      getChat(u).clear(); TG.disconnect(u); X.dropExt(u); AK.dropUser(u.id); A.deleteUser(u.id);
      await fsp.rm(path.join(CFG.data, 'users', u.id), { recursive: true, force: true });
      return { ok: true, note: 'рабочая папка ' + path.join(CFG.work, u.name) + ' оставлена' };
    }
    case 'status': return { version: VERSION, build: U.buildId(), users: A.listUsers().length, running: A.listUsers().filter(u => getChat(u).running).map(u => u.name), publicUrl: CFG.publicUrl, uptime: Math.round(process.uptime()), proxy: PX.summary() };
    default: throw new Error('неизвестная команда');
  }
}
function adminServer() {
  const sock = ADMIN_SOCK();
  try { fs.unlinkSync(sock); } catch {}
  const s = net.createServer(c => {
    let buf = '';
    c.on('data', async d => {
      buf += d; if (buf.length > 65536) return c.destroy();
      const i = buf.indexOf('\n'); if (i < 0) return;
      let r;
      try { r = { ok: true, ...(await admin(JSON.parse(buf.slice(0, i)))) }; } catch (e) { r = { ok: false, error: e.message }; }
      c.end(JSON.stringify(r) + '\n');
    });
    c.on('error', () => {});
  });
  const old = process.umask(0o077);
  s.listen(sock, () => { process.umask(old); fs.chmodSync(sock, 0o600); });
  return s;
}

export function startServer() {
  ensureDir(CFG.data);
  try { fs.chmodSync(CFG.data, 0o700); } catch {}
  ensureDir(path.join(CFG.data, 'users'));
  if (CFG.dev) fs.mkdirSync(CFG.work, { recursive: true });
  A.initAuth();
  /* прокси — раньше Telegram, агента и MCP: их первые запросы уже идут как надо */
  PX.initProxy();
  TG.initTelegram(A.listUsers);
  resumeAll(A.listUsers());
  SIM.resume(A.listUsers(), getChat);
  /* MCP-серверы (и предустановленный поиск в интернете) подключаем заранее: иначе первое сообщение после перезапуска
     ждёт их (см. toolsSoon в ext.js). Заодно у каждого пользователя появляются предустановленные серверы */
  for (const u of A.listUsers()) X.warmExt(u);
  loadPage();
  U.initUpdates();
  setInterval(qwenKeepAlive, +process.env.PERSONALCOMPUTER_QWEN_KEEPALIVE_MS || 60000).unref();
  const srv = http.createServer({ requestTimeout: 0, headersTimeout: 30000 }, handle);
  srv.on('upgrade', upgrade);
  srv.keepAliveTimeout = 65000;
  const adm = adminServer();
  srv.listen(CFG.port, CFG.host, () => console.log(`personalcomputer ${VERSION}: http://${CFG.host}:${CFG.port}  данные: ${CFG.data}  работа: ${CFG.work}${CFG.publicUrl ? '  адрес: ' + CFG.publicUrl : ''}`));
  const bye = () => { flushAll(); DC.shutdown(); try { fs.unlinkSync(ADMIN_SOCK()); } catch {} process.exit(0); };
  process.on('SIGTERM', bye); process.on('SIGINT', bye);
  return { srv, adm };
}
