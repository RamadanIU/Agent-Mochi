/* Провайдер «Google (Gemini API)» — официальный API Google AI Studio по ключу (aistudio.google.com/apikey).
   Не путать с «Antigravity (Google)» (antigravity.js) — тот ходит в API Cloud Code от имени Google-аккаунта.

   Запрос — родной generateContent (поток SSE: models/{модель}:streamGenerateContent?alt=sse, ключ в x-goog-api-key),
   а не OpenAI-совместимый адрес: только так доступны подписи размышлений, кэш, встроенные инструменты Google и точный
   учёт токенов. По документации Google (декабрь 2026):
   — модели — из models.list (окно, потолок ответа, думает ли), а то, чего список не говорит (уровни размышления, цены,
     бесплатный тариф, явный кэш), — из таблицы KNOWN; незнакомую модель понимаем по семейству (gemini-4, gemini-3.x…);
   — размышление: у Gemini 3 и 4 — thinkingConfig.thinkingLevel (MINIMAL…XHIGH, у каждой модели свой набор: Gemini 4 и
     3.8 Flash «minimal» не принимают), у Gemini 2.5 — thinkingBudget (0 — выключено). includeThoughts — краткие мысли
     модели для окна «Мысли». temperature / topP / topK не шлём: новые модели их игнорируют или отвергают;
   — подписи размышлений (thoughtSignature): ход модели возвращается ей ДОСЛОВНО — те же части в том же порядке, с теми же
     подписями (агент хранит их у ответа, см. agent.wire → m.gm). Чужие вызовы (другая модель или провайдер) в текущей
     цепочке инструментов уходят текстом: заглушки для подписи в документации нет, а без подписи Gemini 3+ отвечает 400;
   — кэш. Неявный (у всех моделей 2.5+, без настройки): Google берёт из кэша общее НАЧАЛО запроса (от 4 096 токенов у
     Gemini 3 и 4, от 2 048 у 2.5) со скидкой 90% (Gemini 4 — 95%). Поэтому начало запроса не меняется от шага к шагу:
     системная инструкция (дата без часов), инструменты в одном порядке и с одинаковым JSON, тот же уровень размышления,
     история только дописывается в конец. Явный (cachedContents, «гарантированный кэш» в настройках; Gemini 3.x и 2.5 —
     у Gemini 4 его нет): сервер сам создаёт кэш из начала разговора, продлевает его и заменяет, когда хвост вырос вдвое;
     запрос с кэшем не шлёт systemInstruction/tools/toolConfig — они в кэше. Сколько взято из кэша — cachedContentTokenCount;
   — встроенные инструменты Google (поиск, чтение ссылок, запуск кода, Карты) — вместе с нашими (toolConfig.
     includeServerSideToolInvocations) у Gemini 3+; их вызовы (toolCall / toolResponse, executableCode / codeExecutionResult)
     тоже возвращаются модели дословно, а в журнал агента попадают отдельными строками; источники поиска — под ответом;
   — лимиты (RPM, TPM, RPD — на проект, по каждой модели; сутки — до полуночи по Тихоокеанскому времени). Своего API
     остатка у Google нет: считаем запросы и токены сами, а потолки берём из ответа 429 (QuotaFailure: quotaId,
     quotaValue) или из настроек пользователя. Упёрлись в минутный лимит — ждём, сколько сказал Google, и повторяем;
   — цены — по таблице (вход, ответ вместе с размышлениями, вход из кэша, хранение явного кэша в час; Flex — вдвое
     дешевле, Priority — ×1,8), из них — стоимость каждого шага и сколько сэкономил кэш;
   — ошибки — по-человечески: ключ, оплата (402), регион и проверка аккаунта (403), модель (404), лимиты (429),
     перегрузка (503) — с повтором, где он поможет.
   Ключ уходит только на generativelanguage.googleapis.com (через прокси из настроек → Сервер, если он включён). */
import crypto from 'node:crypto';
import path from 'node:path';
import { apiFetch, idleMs, idleText } from './net.js';
import { CFG } from './config.js';
import { Doc, rid } from './store.js';
import { cleanSchema, plainSchema } from './kiro.js';
import { gSchema, fixArgs } from './antigravity.js';

export const GM_BASE = 'https://generativelanguage.googleapis.com/v1beta';
const envUrl = () => String(process.env.PERSONALCOMPUTER_GEMINI_URL || '').trim().replace(/\/+$/, '');
const norm = b => String(b || '').trim().replace(/\/+$/, '');
/* generativelanguage.googleapis.com с любым путём (/v1beta, /v1beta/openai) — этот провайдер; в тестах — фальшивый Google */
export const isGemini = base => {
  const b = norm(base);
  if (!b) return false;
  if (envUrl() && b === envUrl()) return true;
  try { return new URL(b).hostname.toLowerCase() === 'generativelanguage.googleapis.com'; } catch { return false; }
};
/* куда слать: всегда v1beta (там и cachedContents, и подписи, и встроенные инструменты) */
export const apiBase = () => envUrl() || GM_BASE;

/* ключ вставляют с «Bearer», в кавычках, строкой GEMINI_API_KEY=… / GOOGLE_API_KEY=… или целым .env */
export function parseKey(s) {
  s = String(s || '').trim();
  const env = /(?:^|\n)\s*(?:export\s+)?(?:GEMINI_API_KEY|GOOGLE_API_KEY|GOOGLE_GENERATIVE_AI_API_KEY|GOOGLE_AI_API_KEY)\s*=\s*["']?([^\s"']+)/i.exec(s);
  if (env) s = env[1];
  s = s.replace(/^["']|["']$/g, '').replace(/^Bearer\s+/i, '').replace(/^x-goog-api-key\s*:\s*/i, '').trim();
  const m = s.match(/\bAIza[0-9A-Za-z_-]{30,}/);
  return (m ? m[0] : s).slice(0, 500);
}

const isObj = x => !!x && typeof x === 'object' && !Array.isArray(x);
const jparse = t => { try { return JSON.parse(t); } catch { return null; } };
const num = x => x == null || x === '' || !Number.isFinite(+x) ? null : +x;
const sleep = (ms, sig) => new Promise(ok => { const t = setTimeout(ok, ms); sig?.addEventListener('abort', () => { clearTimeout(t); ok(); }, { once: true }); });
const E = (msg, o = {}) => Object.assign(new Error(msg), { human: msg, ...o });
export const kh = key => crypto.createHash('sha256').update('pc-gemini|' + String(key)).digest('hex').slice(0, 16);

/* ====================================================================================================
   Модели
   ==================================================================================================== */
export const EFFORTS = ['minimal', 'low', 'medium', 'high', 'xhigh'];
export const EFFORT_NAMES = { minimal: 'Минимальная', low: 'Низкая', medium: 'Средняя', high: 'Высокая', xhigh: 'Очень высокая' };
/* цены — $ за 1M токенов (обычный тариф): in — вход, out — ответ вместе с размышлениями, hit — вход из кэша, store — хранение
   явного кэша за час; *2 — для запроса длиннее 200K токенов. next — цены с даты (Google объявил повышение) */
const P38 = { in: 0.75, out: 3.75, hit: 0.075, store: 0.5, next: { at: '2027-01-01', in: 1.5, out: 7.5, hit: 0.15, store: 1 } };
const L4 = ['low', 'medium', 'high'], L4X = ['low', 'medium', 'high', 'xhigh'], L3 = ['minimal', 'low', 'medium', 'high'];
/* lv — уровни размышления, def — уровень модели по умолчанию; free — есть бесплатный тариф; x — явный кэш (cachedContents);
   min — сколько токенов начала нужно для неявного кэша; disc — его скидка; v — поколение (для правил по семейству) */
const KNOWN = {
  'gemini-4-hydrogen': { name: 'Gemini 4 Hydrogen', lv: L4X, def: 'high', free: true, rec: true, price: { in: 1.5, out: 7.5, hit: 0.075 } },
  'gemini-4-neon': { name: 'Gemini 4 Neon', lv: L4X, def: 'high', free: false, price: { in: 3, out: 15, hit: 0.15 } },
  'gemini-4-carbon': { name: 'Gemini 4 Carbon', lv: L4, def: 'medium', free: false, price: { in: 4, out: 20, hit: 0.2 } },
  'gemini-4-argon': { name: 'Gemini 4 Argon', lv: L4, def: 'medium', free: false, price: { in: 4, out: 20, hit: 0.2 }, old: 'Google снимает модель: с 15.12.2026 запросы идут в Gemini 4 Carbon' },
  'gemini-3.8-flash': { name: 'Gemini 3.8 Flash', lv: L4, def: 'medium', free: true, price: P38 },
  'gemini-3.6-flash': { name: 'Gemini 3.6 Flash', lv: L3, def: 'medium', free: true, price: P38 },
  'gemini-3.5-flash-lite': { name: 'Gemini 3.5 Flash-Lite', lv: L3, def: 'minimal', free: true, price: { in: 0.3, out: 2.5, hit: 0.03, store: 1 } },
  'gemini-3.1-pro-preview': { name: 'Gemini 3.1 Pro Preview', lv: L4, def: 'high', free: false, price: { in: 2, out: 12, hit: 0.2, store: 4.5, in2: 4, out2: 18, hit2: 0.4 } },
  'gemini-3.1-flash-lite': { name: 'Gemini 3.1 Flash-Lite', lv: L3, def: 'minimal', free: true, price: { in: 0.25, out: 1.5, hit: 0.025, store: 1 }, old: 'Google выключит модель 07.05.2027 — замена: Gemini 3.5 Flash-Lite' },
  'gemini-3-flash-preview': { name: 'Gemini 3 Flash Preview', lv: L3, def: 'high', free: true, price: { in: 0.5, out: 3, hit: 0.05, store: 1 } },
  'gemini-2.5-flash-lite': { name: 'Gemini 2.5 Flash-Lite', budget: [512, 24576], off: true, free: true, price: { in: 0.1, out: 0.4, hit: 0.01, store: 1 } },
};
/* снятые модели: Google ведёт их на замену сам — подсказываем, на какую */
const GONE = { 'gemini-2.5-flash': 'gemini-3.5-flash-lite', 'gemini-2.5-pro': 'gemini-3.8-flash', 'gemini-3.5-flash': 'gemini-3.6-flash', 'gemini-3.7-flash': 'gemini-3.8-flash',
  'gemini-3-pro-preview': 'gemini-3.1-pro-preview', 'gemini-2.0-flash': 'gemini-3.5-flash-lite', 'gemini-2.0-flash-lite': 'gemini-3.5-flash-lite' };
export const DEF_MODEL = 'gemini-4-hydrogen';
/* не для агента: картинки, речь, живой разговор, видео, музыка, эмбеддинги, роботы, управление компьютером */
const NONCHAT = /(?:^|[-_.])(image|imagen|tts|audio|native-audio|embedding|embed|live|translate|veo|lyria|robotics|computer-use|nano-banana|aqa|transcribe|genie|omni|decision|learnlm|banana)(?:[-_.]|$)/i;
/* поколение модели: gemini-4-… → 4, gemini-3.1-… → 3.1; псевдонимы «-latest» — как свежие (3.9) */
const genOf = id => { const m = /^gemini-(\d+(?:\.\d+)?)/.exec(id); return m ? +m[1] : /^gemini-.*latest$/.test(id) ? 3.9 : 0; };
export function caps(id, m = {}) {
  id = String(id || '').replace(/^models\//, '');
  const k = KNOWN[id] || {}, v = genOf(id), gemma = /^gemma/i.test(id), lite = /lite/.test(id), pro = /pro/.test(id);
  /* уровни: известные — по таблице; незнакомая Gemini 4 / 3.8+ — без minimal; 3.x lite/flash — с minimal; 2.5 — бюджет */
  const lv = k.lv || (v >= 3.8 || (v >= 3 && pro) ? L4 : v >= 3 ? L3 : []);
  const budget = k.budget || (v >= 2.5 && v < 3 ? (pro ? [128, 32768] : [lite ? 512 : 0, 24576]) : null);
  const think = typeof m.thinking === 'boolean' ? m.thinking || !!k.lv : !gemma && v >= 2.5;
  return {
    id, name: String(m.displayName || k.name || id).slice(0, 80), v, gemma,
    ctx: num(m.inputTokenLimit) || (v >= 2.5 ? 1048576 : gemma ? 131072 : 0), out: num(m.outputTokenLimit) || (v >= 2.5 ? 65536 : 8192),
    img: !gemma || /gemma-[34]/.test(id), pdf: !gemma, think, lv: think && !budget ? lv : [], def: k.def || '', budget: think ? budget : null, off: !!k.off || (!!budget && budget[0] === 0),
    tools: !gemma, sys: !gemma,
    /* встроенные инструменты Google; вместе с нашими (combo) — у Gemini 3 и новее */
    search: v >= 2.5, url: v >= 2.5, code: v >= 2, maps: v >= 2.5, combo: v >= 3,
    x: v >= 2.5 && v < 4 && !/latest/.test(id), min: v >= 3 ? 4096 : 2048, disc: v >= 4 ? 0.95 : 0.9,
    free: typeof k.free === 'boolean' ? k.free : null, rec: !!k.rec, price: k.price || null, ...(k.old ? { old: k.old } : {}),
    ...(GONE[id] ? { old: 'Google сняла модель — запросы идут в ' + GONE[id] } : {}),
  };
}

/* каталог: models.list по ключу (постранично), помним 10 минут по хешу ключа; без ключа или без связи — известные модели */
const cats = new Map();
let last = null;
export const fallback = () => Object.keys(KNOWN).map(id => caps(id));
const rank = m => [m.gemma ? 1 : 0, m.old ? 1 : 0, -(m.rec ? 1 : 0), -Math.floor(m.v), /preview/.test(m.id) ? 1 : 0, /latest/.test(m.id) ? 1 : 0, /lite/.test(m.id) ? 1 : 0];
const byRank = (a, b) => { const x = rank(a), y = rank(b); for (let i = 0; i < x.length; i++) if (x[i] !== y[i]) return x[i] - y[i]; return b.v - a.v || a.id.localeCompare(b.id); };
const hdr = key => ({ 'x-goog-api-key': key, Accept: 'application/json' });
const netErr = e => { const m = 'Не достучался до Google (' + (e?.cause?.code || e?.message || 'сеть') + '). ' + (e?.proxy ? 'Проверь прокси: настройки → Сервер → «Прокси».' : 'Проверь интернет на сервере.'); return E(m, { net: true }); };
export async function catalog(key, force) {
  if (!key) return last || fallback();
  const c = cats.get(kh(key));
  if (c && !force && Date.now() - c.at < 600e3) return c.list;
  const raw = [];
  let page = '';
  for (let i = 0; i < 6; i++) {
    let r;
    try { r = await apiFetch(apiBase() + '/models?pageSize=1000' + (page ? '&pageToken=' + encodeURIComponent(page) : ''), { headers: hdr(key), signal: AbortSignal.timeout(15000) }); }
    catch (e) { throw netErr(e); }
    const t = await r.text().catch(() => ''), j = jparse(t);
    if (!r.ok) throw fail(r.status, j, t, '');
    if (!Array.isArray(j?.models)) throw E('Google: models.list ответил не списком моделей', { status: 502 });
    raw.push(...j.models);
    page = typeof j.nextPageToken === 'string' ? j.nextPageToken : '';
    if (!page) break;
  }
  let list = raw.filter(m => isObj(m) && typeof m.name === 'string' && (!Array.isArray(m.supportedGenerationMethods) || m.supportedGenerationMethods.includes('generateContent')))
    .map(m => ({ m, id: m.name.replace(/^models\//, '') })).filter(({ id }) => /^(gemini|gemma)-/.test(id) && !NONCHAT.test(id))
    .map(({ m, id }) => caps(id, m)).sort(byRank);
  if (!list.length) list = fallback();
  cats.set(kh(key), { at: Date.now(), list }); last = list;
  if (cats.size > 50) cats.delete(cats.keys().next().value);
  return list;
}
/* что знаем о модели: из последнего каталога, иначе по таблице и семейству */
export function modelInfo(id, list = last) {
  id = String(id || '').replace(/^models\//, '');
  if (!id) return null;
  return (list || []).find(m => m.id === id) || caps(id);
}
export const pickModel = list => (list.find(m => m.id === DEF_MODEL) || list.find(m => m.rec) || list.find(m => /flash/.test(m.id) && !m.old) || list[0])?.id || DEF_MODEL;

/* ---------- цены ----------
   tier: '' / standard — обычный, flex — вдвое дешевле (медленнее, по остаточному принципу), priority — ×1,8 (быстрее) */
export const TIERS = { '': 'Обычная', flex: 'Экономная (Flex)', priority: 'Быстрая (Priority)' };
const TIER_K = { flex: 0.5, priority: 1.8 };
export function priceOf(info, { tier = '', at = Date.now(), long = false } = {}) {
  let p = info?.price; if (!p) return null;
  if (p.next && at >= Date.parse(p.next.at)) p = { ...p, ...p.next };
  const k = TIER_K[tier] || 1, pick = (a, b) => (long && b != null ? b : a);
  return { in: pick(p.in, p.in2) * k, out: pick(p.out, p.out2) * k, hit: pick(p.hit, p.hit2) * k, store: p.store ?? null, ...(p.next && at < Date.parse(p.next.at) ? { next: p.next } : {}) };
}
/* Gemini 4: с 12.01.2027 запись в неявный кэш — ×1,25 от входа (чтение — 5%) */
const W4 = Date.parse('2027-01-12');
/* стоимость шага по usage: u — { in (весь вход, вместе с кэшем и инструментами Google), hit, out (с размышлениями) } */
export function costOf(u, info, { tier = '', at = Date.now(), explicit = false } = {}) {
  const p = priceOf(info, { tier, at, long: (u?.in || 0) > 200000 });
  if (!p || !u) return null;
  const miss = Math.max(0, u.in - u.hit), w = info.v >= 4 && at >= W4 && !explicit ? 1.25 : 1;
  const usd = (miss * p.in * w + u.hit * p.hit + u.out * p.out) / 1e6;
  return { usd, saved: Math.max(0, u.hit * (p.in - p.hit) / 1e6) };
}

/* ====================================================================================================
   Лимиты: RPM, TPM (вход), RPD — на проект и модель. Счётчик свой (у Google нет API остатка), потолки — из 429
   (QuotaFailure.quotaValue) или из настроек. Лежит в data/gemini-limits.json: сутки переживают перезапуск сервера
   ==================================================================================================== */
let LD = null;
const ldoc = () => LD ||= new Doc(path.join(CFG.data, 'gemini-limits.json'), { keys: {} }, 1000);
/* сутки Google — по Тихоокеанскому времени (сброс в полночь PT) */
const PT = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Los_Angeles', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' });
const ptParts = t => Object.fromEntries(PT.formatToParts(new Date(t)).filter(x => x.type !== 'literal').map(x => [x.type, +x.value]));
export const ptDay = (t = Date.now()) => { const p = ptParts(t); return p.year + '-' + String(p.month).padStart(2, '0') + '-' + String(p.day).padStart(2, '0'); };
/* когда следующая полночь по Тихоокеанскому времени (с учётом перехода на летнее время) */
export function ptReset(t = Date.now()) {
  const p = ptParts(t), off = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second) - Math.floor(t / 1000) * 1000;
  let r = Date.UTC(p.year, p.month - 1, p.day + 1) - off;
  const q = ptParts(r); if (q.hour) r -= (q.hour > 12 ? q.hour - 24 : q.hour) * 3600e3;
  return r;
}
const slot = (key, model) => {
  const K = ldoc().v.keys, k = K[kh(key)] ||= { tier: '', m: {} }, m = k.m[model] ||= { day: '', rpd: 0, lim: {}, w: [] };
  if (m.day !== ptDay()) { m.day = ptDay(); m.rpd = 0; delete m.stop; }
  m.w = (m.w || []).filter(x => Date.now() - x[0] < 60e3);
  return { k, m };
};
/* запрос ушёл: +1 к минуте и суткам; tokens — вход (TPM считает вход, кэш тоже входит) — дописывается по ответу */
function noteReq(key, model) { const { m } = slot(key, model); const row = [Date.now(), 0]; m.w.push(row); m.rpd++; m.at = Date.now(); ldoc().save(); return row; }
const noteTok = (row, n) => { if (row && n > 0) { row[1] = n; ldoc().save(); } };
/* запрос отбит лимитом (429) — Google его не засчитал, и мы не считаем */
function unnote(key, model, row) { const { m } = slot(key, model), i = m.w.indexOf(row); if (i >= 0) { m.w.splice(i, 1); m.rpd = Math.max(0, m.rpd - 1); ldoc().save(); } }
/* 429 → чему научились: какой потолок (запросов в минуту / токенов в минуту / запросов в сутки), сколько, бесплатный ли тариф */
export function quotaOf(j) {
  const det = Array.isArray(j?.error?.details) ? j.error.details : [], out = [];
  for (const d of det) for (const v of Array.isArray(d?.violations) ? d.violations : []) {
    const id = String(v.quotaId || ''), met = String(v.quotaMetric || ''), val = num(v.quotaValue), s = id + ' ' + met;
    const kind = /PerDay|per_day|daily/i.test(s) ? (/token/i.test(s) ? 'tpd' : 'rpd') : /token/i.test(s) ? 'tpm' : /PerMinute|per_minute|requests/i.test(s) ? 'rpm' : '';
    if (kind) out.push({ kind, lim: val, free: /FreeTier|free_tier/i.test(s), model: String(v.quotaDimensions?.model || '') });
  }
  const rd = det.find(d => d?.retryDelay)?.retryDelay, m = /^([\d.]+)s$/.exec(String(rd || '').trim());
  const said = /retry in ([\d.]+)\s*(ms|s)/i.exec(String(j?.error?.message || ''));
  const wait = m ? Math.ceil(+m[1] * 1000) : said ? Math.ceil(+said[1] * (said[2] === 'ms' ? 1 : 1000)) : 0;
  return { v: out, wait };
}
function learn(key, model, q, minute) {
  const { k, m } = slot(key, model);
  /* лимит в минуту: ключ «остывает», пока Google не разрешит снова (запасной ключ берётся сразу) */
  if (minute) m.cool = Date.now() + Math.min(Math.max(q.wait || 60e3, 1000), 120e3);
  for (const x of q.v) {
    if (x.lim != null && x.lim >= 0) m.lim[x.kind] = x.lim;
    if (x.free) k.tier = 'free'; else if (x.lim > 0 && !k.tier) k.tier = 'paid';
    if (x.kind === 'rpd' || x.kind === 'tpd') m.stop = ptReset();
  }
  m.last = Date.now();
  ldoc().save();
}
/* сколько осталось у модели: own — потолки, которые задал пользователь ({ rpm, tpm, rpd }), важнее узнанных у Google */
export function limits(key, model, own = {}) {
  if (!key || !model) return null;
  const { k, m } = slot(key, model), L = m.lim || {}, o = isObj(own) ? own : {};
  const lim = x => +o[x] > 0 ? { n: +o[x], src: 'user' } : L[x] != null ? { n: L[x], src: 'google' } : { n: null, src: '' };
  const rpm = lim('rpm'), tpm = lim('tpm'), rpd = lim('rpd');
  const reqMin = m.w.length, tokMin = m.w.reduce((a, x) => a + x[1], 0), first = m.w[0]?.[0] || 0;
  return {
    tier: k.tier || '', day: { used: m.rpd, lim: rpd.n, src: rpd.src, reset: ptReset() },
    rpm: { used: reqMin, lim: rpm.n, src: rpm.src, free: first ? first + 60e3 : 0 }, tpm: { used: tokMin, lim: tpm.n, src: tpm.src },
    stop: m.stop && m.stop > Date.now() ? m.stop : 0, cool: m.cool && m.cool > Date.now() ? m.cool : 0, at: m.at || 0,
  };
}
/* ---------- запасные ключи ----------
   Основной ключ и запасные (до 10) — по кругу. Работаем на текущем ключе, пока он не упрётся в лимит (исчерпал сутки,
   «остывает» после лимита в минуту, набрал свой потолок в минуту или отвергнут Google), тогда — следующий готовый.
   Лимиты Google — на проект, поэтому запасной ключ помогает, только если он из другого проекта Google */
const BADK = new Map();
export const keysOf = (key, keys = []) => [...new Set([key, ...(Array.isArray(keys) ? keys : [])].map(k => String(k || '').trim()).filter(Boolean))].slice(0, 11);
/* насколько ключ сейчас годится: 0 — готов, 1 — ждёт минуту, 2 — исчерпал сутки, 3 — Google его не принимает */
export function keyState(key, model, own = {}) {
  const now = Date.now();
  if ((BADK.get(kh(key))?.until || 0) > now) return 3;
  const { m } = slot(key, model);
  if (m.stop > now) return 2;
  if (m.cool > now || waitFor(key, model, own, 0) > 0) return 1;
  return 0;
}
/* текущий ключ набора: на нём работаем, пока он не упрётся в лимит; потом — следующий по кругу (после последнего — снова первый).
   Запоминается в data/gemini-limits.json (набор узнаётся по основному ключу) */
export function curKey(keys) {
  const c = (ldoc().v.cur || {})[kh(keys[0] || '')], i = c ? keys.findIndex(k => kh(k) === c) : -1;
  return keys[i >= 0 ? i : 0] || '';
}
export function useKey(keys, k) {
  if (!keys.length || !k || curKey(keys) === k) return;
  const c = ldoc().v.cur ||= {};
  c[kh(keys[0])] = kh(k); ldoc().save();
}
/* какой ключ пойдёт: текущий, если не упёрся в лимит; иначе первый готовый следующий по кругу; готовых нет — наименее занятый */
export function pickKey(keys, model, own = {}, skip = null) {
  const n = keys.length, at = Math.max(0, keys.indexOf(curKey(keys)));
  let best = '', bs = 9;
  for (let i = 0; i < n; i++) { const k = keys[(at + i) % n]; if (k === skip) continue; const st = keyState(k, model, own); if (st < bs) { best = k; bs = st; } if (!st) break; }
  return best || keys[at] || '';
}
export const keyBad = key => { const b = BADK.get(kh(key)); return b && b.until > Date.now() ? b.why : ''; };
/* все модели ключа, о которых что-то известно (для карточки в настройках) */
export function limitsAll(key, own = {}) {
  if (!key) return [];
  const k = ldoc().v.keys[kh(key)];
  return Object.keys(k?.m || {}).map(id => ({ id, ...limits(key, id, own[id]) })).filter(x => x.day.used || x.rpm.used || x.day.lim != null || x.rpm.lim != null);
}
/* до отправки: свой потолок в минуту уже набран — подождать, пока окно освободится (а не ловить 429) */
function waitFor(key, model, own, est) {
  const L = limits(key, model, own);
  if (!L) return 0;
  const { m } = slot(key, model), now = Date.now();
  let w = 0;
  if (L.rpm.lim > 0 && L.rpm.used >= L.rpm.lim && m.w.length) w = Math.max(w, m.w[m.w.length - L.rpm.lim][0] + 60e3 - now);
  if (L.tpm.lim > 0 && L.tpm.used + est > L.tpm.lim) {
    let sum = L.tpm.used + est;
    for (const x of m.w) { sum -= x[1]; if (sum <= L.tpm.lim) { w = Math.max(w, x[0] + 60e3 - now); break; } }
  }
  return Math.max(0, Math.min(w, 65e3));
}
/* тестам и «забыть провайдера» */
export function forgetKey(key) { if (key) { delete ldoc().v.keys[kh(key)]; ldoc().save(); } }

/* ====================================================================================================
   Запрос
   ==================================================================================================== */
const textOf = c => typeof c === 'string' ? c : Array.isArray(c) ? c.filter(p => p && (p.type === 'text' || typeof p.text === 'string')).map(p => p.text || '').join('\n') : c == null ? '' : String(c);
const cut = (s, n) => s.length <= n ? s : s.slice(0, Math.floor(n * 0.6)) + '\n…[сокращено: ' + (s.length - n) + ' символов]…\n' + s.slice(-Math.floor(n * 0.4));
const argsObj = s => { if (isObj(s)) return s; const j = jparse(String(s || '').trim() || '{}'); return isObj(j) ? j : {}; };
/* имя функции: буквы, цифры, _ . : -, до 64 символов, начинается с буквы или _ */
export const safeName = n => String(n || 'tool').replace(/[^A-Za-z0-9_.:-]/g, '_').replace(/^([^A-Za-z_])/, '_$1').slice(0, 64);
const IMG = new Set(['image/png', 'image/jpeg', 'image/webp', 'image/heic', 'image/heif', 'image/gif']);
const callLine = c => '[вызов инструмента ' + c.name + ': ' + JSON.stringify(c.args).slice(0, 4000) + ']';

/* переписка (OpenAI-вид, как её хранит агент) → contents Gemini.
   m.gm у ответа модели — её же ход в том виде, как его вернул Google ({ p: части, ids: id наших вызовов по порядку
   functionCall-частей }): он уходит дословно — с подписями размышлений и вызовами инструментов Google. Ответы без m.gm
   (другая модель, другой провайдер, чат до обновления): текст и вызовы; вызовы в текущей цепочке инструментов — текстом
   (без подписи Gemini 3+ их не примет). plain — всё текстом (Google не принял подписи). shrink — насколько ужать */
export function contentsOf(msgs, { info = {}, shrink = 0, plain = false } = {}) {
  const lim = [Infinity, 12000, 5000, 2000][shrink] ?? 2000, tlim = [Infinity, 40000, 20000, 8000][shrink] ?? 8000;
  const turns = [];
  let cur = null;
  const U = () => { if (!cur || !cur.u) { cur = { u: { parts: [], res: [] } }; turns.push(cur); } return cur.u; };
  for (const m of msgs || []) {
    if (!m) continue;
    if (m.role === 'assistant') {
      const text = textOf(m.content).trim(), calls = (m.tool_calls || []).filter(c => c?.function?.name).map(c => ({ id: String(c.id || 'call_' + rid(6)), name: c.function.name, args: argsObj(c.function.arguments) }));
      const gm = !plain && isObj(m.gm) && Array.isArray(m.gm.p) ? m.gm : null;
      if (cur && cur.a) { cur.a.text = [cur.a.text, text].filter(Boolean).join('\n\n'); cur.a.calls.push(...calls); cur.a.gm = null; }
      else { cur = { a: { text, calls, gm } }; turns.push(cur); }
    } else if (m.role === 'tool') {
      const out = cut(textOf(m.content), lim) || '(пусто)';
      U().res.push({ id: String(m.tool_call_id || ''), out, err: /^Ошибка/.test(out) });
    } else {
      const u = U();
      if (!Array.isArray(m.content)) { const t = textOf(m.content); if (t) u.parts.push({ text: cut(t, tlim) }); continue; }
      for (const p of m.content) {
        if (!p) continue;
        if (p.type === 'image_url' || p.type === 'file') {
          const isFile = p.type === 'file', d = /^data:([^;,]+);base64,(.*)$/s.exec(isFile ? p.file?.file_data || '' : p.image_url?.url || ''), mt = d ? d[1].toLowerCase() : '';
          const can = d && shrink < 2 && (isFile ? info.pdf !== false && mt === 'application/pdf' : info.img !== false && IMG.has(mt));
          if (can) u.parts.push({ inlineData: { mimeType: mt, data: d[2] } });
          else if (isFile) u.parts.push({ text: '[файл «' + String(p.file?.filename || 'документ') + '» модели не передан' + (shrink >= 2 ? ': переписка слишком длинная' : '') + ', а сам файл лежит на сервере]' });
          else u.parts.push({ text: shrink >= 2 ? '[картинка не передана: переписка слишком длинная — открой её снова через view_image, если нужно]' : '[картинка не передана: эта модель не видит картинки]' });
        } else if (typeof p.text === 'string' && p.text) u.parts.push({ text: cut(p.text, tlim) });
      }
    }
  }
  /* вызовы без результатов и результаты без вызова — такую историю модель не примет */
  turns.forEach((t, i) => { if (t.a && t.a.calls.length) { const ids = new Set((turns[i + 1]?.u?.res || []).map(r => r.id)); t.a.calls = t.a.calls.filter(x => ids.has(x.id)); } });
  turns.forEach((t, i) => {
    if (!t.u || !t.u.res.length) return;
    const prev = turns[i - 1]?.a, ids = new Set((prev?.calls || []).map(x => x.id)), lost = t.u.res.filter(r => !ids.has(r.id));
    if (!lost.length) return;
    t.u.res = t.u.res.filter(r => ids.has(r.id));
    t.u.parts.unshift(...lost.map(r => ({ text: '[результат инструмента]\n' + r.out })));
  });
  if (shrink >= 3 && turns.length > 16) {
    turns.splice(0, turns.length - 16);
    const f = turns[0];
    if (f.u && f.u.res.length) { f.u.parts.unshift(...f.u.res.map(r => ({ text: '[результат инструмента]\n' + r.out }))); f.u.res = []; }
    if (f.a) turns.unshift({ u: { parts: [{ text: '(начало разговора сокращено)' }], res: [] } });
  }
  /* текущая цепочка инструментов — ходы модели после последнего сообщения пользователя (не результатов инструментов) */
  let loop = -1;
  turns.forEach((t, i) => { if (t.u && !t.u.res.length) loop = i; });
  /* как уходит каждый ход модели: дословно (gm), вызовами без подписи или текстом */
  const how = turns.map((t, i) => !t.a ? '' : t.a.gm ? 'gm' : plain || i > loop ? 'text' : 'fc');
  const contents = [], add = (role, parts) => { if (!parts.length) return; const l = contents.at(-1); if (l && l.role === role) l.parts.push(...parts); else contents.push({ role, parts }); };
  turns.forEach((t, i) => {
    if (t.u) {
      const a = turns[i - 1]?.a, mode = how[i - 1], byId = new Map((a?.calls || []).map(c => [c.id, c]));
      /* id и имя вызова — как их видел Google: у дословного хода — из его functionCall-частей */
      const gfc = new Map();
      if (mode === 'gm') { const fcs = a.gm.p.filter(p => p?.functionCall); (a.gm.ids || []).forEach((id, k) => { if (fcs[k]) gfc.set(id, fcs[k].functionCall); }); }
      const res = t.u.res.map(r => {
        const c = byId.get(r.id), g = gfc.get(r.id);
        if (mode === 'text') return { text: '[результат инструмента ' + (c?.name || '') + ']\n' + r.out };
        return { functionResponse: { name: g?.name || safeName(c?.name), ...(g?.id ? { id: g.id } : {}), response: r.err ? { error: r.out } : { output: r.out } } };
      });
      add('user', [...res, ...t.u.parts]);
      if (!res.length && !t.u.parts.length) add('user', [{ text: '(пусто)' }]);
      return;
    }
    const a = t.a, mode = how[i];
    if (mode === 'gm') {
      const keep = new Set(a.calls.map(c => c.id)), ids = a.gm.ids || [];
      let k = 0;
      const parts = a.gm.p.filter(p => {
        if (!isObj(p)) return false;
        if (p.functionCall) return keep.has(ids[k++]);
        /* мысли без подписи модели не нужны — только место занимают; пустой текст без подписи — тоже */
        if (p.thought === true && !p.thoughtSignature) return false;
        if (typeof p.text === 'string' && !p.text && !p.thoughtSignature && Object.keys(p).length === 1) return false;
        return true;
      });
      add('model', parts.length ? parts : [{ text: a.text || '…' }]);
      return;
    }
    const parts = a.text ? [{ text: a.text }] : [];
    if (mode === 'text') { if (a.calls.length) parts.push({ text: a.calls.map(callLine).join('\n') }); }
    else for (const c of a.calls) parts.push({ functionCall: { name: safeName(c.name), args: c.args } });
    add('model', parts.length ? parts : [{ text: '…' }]);
  });
  if (contents[0]?.role === 'model') contents.unshift({ role: 'user', parts: [{ text: '(начало разговора)' }] });
  if (!contents.length || contents.at(-1).role === 'model') contents.push({ role: 'user', parts: [{ text: 'Продолжай.' }] });
  return contents;
}

/* схема инструмента: mode 0 — полная JSON Schema (parametersJsonSchema), 1 — схема Google (parameters, как у Antigravity),
   2 и 3 — упрощённая (имена, типы и описания / без параметров) — если Google не принял настоящую */
const JS_DROP = new Set(['examples', 'dependentRequired', 'not', 'contentMediaType', 'contentEncoding', 'deprecated', 'readOnly', 'writeOnly', '$schema', '$id']);
const jsClean = n => Array.isArray(n) ? n.map(jsClean) : !isObj(n) ? n : Object.fromEntries(Object.entries(n).filter(([k]) => !JS_DROP.has(k)).map(([k, v]) => [k, k === 'properties' && isObj(v) ? Object.fromEntries(Object.entries(v).map(([p, x]) => [p, jsClean(x)])) : jsClean(v)]));
function decl(t, mode) {
  const f = t.function || t, d = String(f.description || '').trim() || 'Инструмент ' + f.name, n = safeName(f.name);
  const base = { name: n, description: d.length > 9500 ? d.slice(0, 9500) + '…' : d };
  if (mode === 0) return { d: { ...base, parametersJsonSchema: jsClean(cleanSchema(f.parameters)) }, fix: null };
  const { schema, fix } = gSchema(mode >= 2 ? plainSchema(cleanSchema(f.parameters), mode - 1) : f.parameters);
  return { d: { ...base, parameters: schema }, fix };
}
/* что не приняли: уровень размышления, схемы, встроенные инструменты — помним по модели (на время работы сервера) */
const BAD = { lv: new Set(), schema: new Map(), combo: new Set(), x: new Map() };
const SAFETY = ['HARM_CATEGORY_HARASSMENT', 'HARM_CATEGORY_HATE_SPEECH', 'HARM_CATEGORY_SEXUALLY_EXPLICIT', 'HARM_CATEGORY_DANGEROUS_CONTENT'];
const MEDIA = { low: 'MEDIA_RESOLUTION_LOW', medium: 'MEDIA_RESOLUTION_MEDIUM', high: 'MEDIA_RESOLUTION_HIGH' };
/* уровень размышления для модели: выбранный, если модель его знает, иначе ближайший (при равенстве — выше); '' — как у модели */
export function levelFor(info, effort) {
  const L = info?.lv || [];
  if (!L.length || !effort || effort === 'none') return '';
  if (L.includes(effort)) return effort;
  const want = EFFORTS.indexOf(effort === 'max' ? 'xhigh' : effort);
  if (want < 0) return '';
  return L.slice().sort((x, y) => Math.abs(EFFORTS.indexOf(x) - want) - Math.abs(EFFORTS.indexOf(y) - want) || EFFORTS.indexOf(y) - EFFORTS.indexOf(x))[0];
}
const BUDGET = { minimal: 512, low: 2048, medium: 8192, high: 24576, xhigh: 32768 };
/* настройки провайдера (provs[адрес].gm): встроенные инструменты, кэш, скорость, картинки, фильтры, свои лимиты */
export function optsOf(o) {
  o = isObj(o) ? o : {};
  return { search: o.search === true, url: o.url === true, code: o.code === true, maps: o.maps === true, cache: o.cache === 'explicit' ? 'explicit' : 'auto',
    tier: TIERS[o.tier] && o.tier ? o.tier : '', media: MEDIA[o.media] ? o.media : '', safety: o.safety === 'off' ? 'off' : '', lim: limOf(o.lim) };
}
/* свои лимиты по моделям: { модель: { rpm, tpm, rpd } } — целые от 1 до миллиарда, не больше 60 моделей */
const LIM_KEYS = ['rpm', 'tpm', 'rpd'];
function limOf(l) {
  const out = {};
  if (!isObj(l)) return out;
  for (const [m, v] of Object.entries(l).slice(0, 60)) {
    if (!/^[\w.:-]{1,120}$/.test(m) || !isObj(v)) continue;
    const r = {};
    for (const k of LIM_KEYS) { const n = Math.round(+v[k]); if (n >= 1 && n <= 1e9) r[k] = n; }
    if (Object.keys(r).length) out[m] = r;
  }
  return out;
}
/* что хранить в настройках: только отличия от умолчаний */
export function saveOpts(o) {
  const x = optsOf(o), out = {};
  for (const k of ['search', 'url', 'code', 'maps']) if (x[k]) out[k] = true;
  if (x.cache === 'explicit') out.cache = 'explicit';
  for (const k of ['tier', 'media', 'safety']) if (x[k]) out[k] = x[k];
  if (Object.keys(x.lim).length) out.lim = x.lim;
  return out;
}
/* тело generateContent: { body, names (наше имя функции по имени у Google), fixes (где чинить аргументы), info } */
export function build({ sys = '', msgs = [], tools = [], model, think = true, effort = '', opts = {}, shrink = 0, plain = false, extra = true, schema } = {}) {
  const info = modelInfo(model) || caps(model), o = optsOf(opts);
  const contents = contentsOf(msgs, { info, shrink, plain });
  const sm = schema ?? (BAD.schema.get(model) || 0);
  const names = new Map(), fixes = new Map();
  let fns = info.tools ? (tools || []).filter(t => (t.function || t)?.name).map(t => { const { d, fix } = decl(t, sm); names.set(d.name, (t.function || t).name); if (fix) fixes.set(d.name, fix); return d; }) : [];
  /* выключили все инструменты, а в истории вызовы остались — модели всё равно нужно их описание */
  if (!fns.length && info.tools) {
    const used = [...new Set(contents.flatMap(c => c.parts.filter(p => p.functionCall).map(p => p.functionCall.name)))];
    fns = used.map(n => ({ name: n, description: 'Инструмент ' + n + ' (сейчас выключен)', ...(sm === 0 ? { parametersJsonSchema: { type: 'object', properties: {} } } : { parameters: gSchema({}).schema }) }));
  }
  /* встроенные инструменты Google: вместе с нашими — только где модель это умеет (Gemini 3+), иначе — без них */
  const combo = info.combo && !BAD.combo.has(model), gt = [];
  if (!fns.length || combo) {
    if (o.search && info.search) gt.push({ googleSearch: {} });
    if (o.url && info.url) gt.push({ urlContext: {} });
    if (o.code && info.code) gt.push({ codeExecution: {} });
    if (o.maps && info.maps) gt.push({ googleMaps: {} });
  }
  const toolsOut = [...(fns.length ? [{ functionDeclarations: fns }] : []), ...gt];
  const gc = { maxOutputTokens: Math.min(info.out || 65536, 65536) };
  if (extra && info.think) {
    const tc = { includeThoughts: true };
    if (info.budget) {
      if (!think && info.off) tc.thinkingBudget = 0;
      else { const b = BUDGET[effort]; tc.thinkingBudget = b ? Math.max(info.budget[0] || 0, Math.min(b, info.budget[1])) : -1; }
    } else if (!BAD.lv.has(model)) {
      const l = levelFor(info, effort);
      if (l) tc.thinkingLevel = l.toUpperCase();
    }
    gc.thinkingConfig = tc;
  }
  if (o.media) gc.mediaResolution = MEDIA[o.media];
  const body = { contents, ...(sys ? info.sys ? { systemInstruction: { parts: [{ text: sys }] } } : {} : {}), ...(toolsOut.length ? { tools: toolsOut } : {}), generationConfig: gc };
  /* у Gemma нет системной инструкции — она уходит первым сообщением */
  if (sys && !info.sys) body.contents = [{ role: 'user', parts: [{ text: sys }] }, { role: 'model', parts: [{ text: 'Понял.' }] }, ...contents];
  if (gt.length && fns.length) body.toolConfig = { includeServerSideToolInvocations: true };
  if (o.safety === 'off') body.safetySettings = SAFETY.map(category => ({ category, threshold: 'OFF' }));
  if (o.tier) body.serviceTier = o.tier;
  return { body, names, fixes, info, builtin: gt.length };
}

/* ---------- явный кэш (cachedContents) ----------
   Одна запись на чат: что закэшировано (хеш модели, инструкции и инструментов + хеш первых n ходов), сколько токенов,
   до какого времени. Шаг использует кэш, пока начало разговора то же; хвост вырос вдвое — создаём новый (старый удаляем).
   Создание стоит как обычный вход этих токенов, хранение — store $ за 1M токенов в час (5–10 минут между шагами — копейки) */
const XC = new Map(), TTL = 600;
const hsh = x => crypto.createHash('sha256').update(JSON.stringify(x)).digest('hex').slice(0, 24);
/* оценка токенов: текст — ~3,5 символа на токен, картинка — ~1 000, PDF — по размеру */
const estTok = cs => { let n = 0; for (const c of cs) for (const p of c.parts || []) n += p.inlineData ? (/pdf/.test(p.inlineData.mimeType) ? Math.ceil(p.inlineData.data.length / 3000) : 1100) : Math.ceil(JSON.stringify(p).length / 3.5); return n; };
async function xreq(method, url, key, body, signal) {
  const r = await apiFetch(url, { method, headers: { ...hdr(key), 'Content-Type': 'application/json' }, ...(body ? { body: JSON.stringify(body) } : {}), signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(60000)]) : AbortSignal.timeout(60000) });
  const t = await r.text().catch(() => '');
  return { ok: r.ok, status: r.status, j: jparse(t), t };
}
const xdrop = (key, name) => { if (name) xreq('DELETE', apiBase() + '/' + name, key).catch(() => {}); };
/* body → тело с кэшем (или как было): { body, x: { tok, made, stored } } */
async function explicit(body, { key, model, conv, info, signal, onNote }) {
  if (!info.x || !conv) return { body };
  const head = { model: 'models/' + model, ...(body.systemInstruction ? { systemInstruction: body.systemInstruction } : {}), ...(body.tools ? { tools: body.tools } : {}), ...(body.toolConfig ? { toolConfig: body.toolConfig } : {}) };
  const hh = hsh(head), cs = body.contents, n = cs.length - 1, st = XC.get(conv), now = Date.now();
  const ok = st && st.kk === kh(key) && st.hh === hh && st.n <= n && st.exp - now > 30e3 && hsh(cs.slice(0, st.n)) === st.ch;
  const tail = ok ? estTok(cs.slice(st.n, n)) : 0, min = BAD.x.get(model) || info.min;
  let use = ok ? st : null, made = 0;
  /* нужен новый кэш: старого нет (или начало другое), либо хвост вырос вдвое */
  if (n > 0 && (!ok || (tail >= Math.max(min, st.tok) && n > st.n))) {
    const pre = cs.slice(0, n), est = estTok(pre) + estTok([{ parts: head.systemInstruction?.parts || [] }]) + (head.tools ? Math.ceil(JSON.stringify(head.tools).length / 3.5) : 0);
    if (est >= min * 1.1) {
      const r = await xreq('POST', apiBase() + '/cachedContents', key, { ...head, contents: pre, ttl: TTL + 's', displayName: 'personal-computer' }, signal).catch(() => null);
      if (r?.ok && typeof r.j?.name === 'string') {
        if (st && st.name !== r.j.name) xdrop(st.key || key, st.name);
        use = { name: r.j.name, key, kk: kh(key), hh, n, ch: hsh(pre), tok: num(r.j.usageMetadata?.totalTokenCount) || est, exp: Date.parse(r.j.expireTime) || now + TTL * 1000 };
        XC.set(conv, use); made = use.tok;
        if (XC.size > 200) { const [k0, v0] = XC.entries().next().value; XC.delete(k0); xdrop(v0.key || key, v0.name); }
      } else if (r && r.status === 400 && /min|small|at least|too few|token count/i.test(r.t)) {
        /* мало токенов для кэша этой модели — запомним порог повыше и пока без явного кэша */
        BAD.x.set(model, Math.round(Math.max(min, est) * 1.5));
      } else if (r && !r.ok) {
        const m = (gerr(r.j, r.t).msg || 'HTTP ' + r.status).slice(0, 160);
        if (!st?.told) onNote?.('Google не создал явный кэш (' + m + ') — работаю с обычным');
        if (st) st.told = true;
      }
    }
  }
  if (!use) return { body };
  /* продлеваем, пока кэшем пользуемся */
  if (use.exp - now < 180e3) {
    const r = await xreq('PATCH', apiBase() + '/' + use.name, key, { ttl: TTL + 's' }, signal).catch(() => null);
    if (r?.ok) use.exp = Date.parse(r.j?.expireTime) || now + TTL * 1000;
  }
  const { systemInstruction, tools, toolConfig, ...rest } = body;
  return { body: { ...rest, cachedContent: use.name, contents: cs.slice(use.n) }, x: { tok: use.tok, made, name: use.name } };
}
export function dropCache(conv, key) { const st = XC.get(conv); if (st) { XC.delete(conv); xdrop(st.key || key, st.name); } }

/* ---------- ошибки Google → человеческий текст ----------
   флаги: retry — временное (подождать: waitMs — сколько сказал Google), long — переписка не влезла (ужать), sig — подписи,
   lv — уровень размышления, schema — схема инструмента (bad — номер), combo — встроенные инструменты вместе с нашими,
   cache — явный кэш, quota — лимит ({ kind, lim, free }), auth — ключ */
export const gerr = (j, t) => {
  const e = (Array.isArray(j) ? j[0] : j)?.error || {}, det = Array.isArray(e.details) ? e.details : [];
  const reason = String(det.find(d => d?.reason)?.reason || '');
  return { msg: String(e.message || '').replace(/\s+/g, ' ').trim().slice(0, 600), status: String(e.status || ''), reason, all: [e.message, e.status, reason, JSON.stringify(det), String(t || '').slice(0, 1500)].join(' ') };
};
const AISTUDIO = 'aistudio.google.com';
export function fail(status, j, t, model) {
  const g = gerr(j, t), all = g.all, info = modelInfo(model), nm = info?.name || model || '?';
  const o = { status, detail: ('HTTP ' + status + ' ' + (g.status ? g.status + ': ' : '') + g.msg).trim().slice(0, 400) };
  if (/API_KEY_INVALID|API key not valid|API key expired|invalid api key/i.test(all)) return E('Ключ Google не подошёл (неверный или истёк). Создай ключ на ' + AISTUDIO + '/apikey и вставь его в настройках → Модель.', { ...o, auth: true, status: 401 });
  if (/reported as leaked|API_KEY_SERVICE_BLOCKED|API key.*(blocked|revoked)/i.test(all)) return E('Google заблокировал этот ключ (он попал в открытый доступ или отозван). Создай новый на ' + AISTUDIO + '/apikey.', { ...o, auth: true, status: 401 });
  if (status === 401) return E('Google не принял ключ. Проверь его в настройках → Модель.', { ...o, auth: true });
  if (status === 402 || /payment_required|prepay|credit balance/i.test(all)) return E('На счёте Google AI Studio кончились деньги (предоплата). Пополни баланс на ' + AISTUDIO + '/billing — и повтори.', { ...o, money: true });
  if (/FREE_TIER_VERIFICATION_REQUIRED|verif(y|ication) (your|required)/i.test(all)) return E('Google просит подтвердить аккаунт: открой ' + AISTUDIO + ' (лучше с телефона) и пройди проверку — или подключи оплату. Потом повтори.', { ...o, verify: true });
  if (/User location is not supported|location is not supported|not available in your (country|region)/i.test(all)) return E('Google не обслуживает этот регион (сервер в стране, где Gemini API недоступен). Включи прокси в другой стране: настройки → Сервер → «Прокси».', { ...o, region: true });
  if (/billing.*(not enabled|disabled|required)|FAILED_PRECONDITION.*billing|free tier.*not available/i.test(all)) return E('Для этой модели или региона нужна оплата: подключи биллинг в ' + AISTUDIO + '/billing (или выбери модель с пометкой «бесплатно»).', { ...o, money: true });
  if (status === 403) return E('Google не пускает этот ключ' + (g.msg ? ' (' + g.msg.slice(0, 200) + ')' : '') + '. Проверь ключ и проект на ' + AISTUDIO + '/apikey.', { ...o, auth: true });
  /* лимиты */
  if (status === 429 || g.status === 'RESOURCE_EXHAUSTED') {
    const q = quotaOf(j), day = q.v.find(x => x.kind === 'rpd' || x.kind === 'tpd'), zero = q.v.find(x => x.lim === 0);
    if (zero) return E('Модель «' + nm + '» недоступна на бесплатном тарифе (лимит 0). Выбери модель с пометкой «бесплатно» или подключи оплату на ' + AISTUDIO + '/billing.', { ...o, quota: { kind: zero.kind, lim: 0, free: zero.free }, q });
    if (/spend|spending cap|billing cap|monthly.*(cap|limit)/i.test(all)) return E('Достигнут потолок расходов Google AI Studio' + (/10.?min/i.test(all) ? ' за 10 минут — подожди немного' : ' на месяц — подними его в ' + AISTUDIO + '/billing или жди 1-го числа') + '.', { ...o, quota: { kind: 'spend' }, q, ...(/10.?min/i.test(all) ? { retry: true, waitMs: 60e3 } : {}) });
    if (day) return E('Дневной лимит модели «' + nm + '» исчерпан' + (day.lim ? ' (' + day.lim + (day.kind === 'rpd' ? ' запросов' : ' токенов') + ' в сутки)' : '') + '. Он обновится в полночь по Тихоокеанскому времени — ' + whenRu(ptReset()) + '. У каждой модели свой лимит: можно выбрать другую в настройках → Модель.', { ...o, quota: day, q });
    return E('Google: лимит запросов в минуту у модели «' + nm + '». Жду и повторяю.', { ...o, quota: q.v[0] || { kind: 'rpm' }, q, retry: true, waitMs: q.wait || 0 });
  }
  if (status === 404 || /is not found for API version|models\/[\w.-]+ is not found|not supported for generateContent/i.test(all)) return E('Google не знает модель «' + (model || '?') + '» или она недоступна этому ключу. Выбери модель из списка в настройках → Модель.', { ...o, model: true });
  if (status === 400 || status === 413) {
    if (/thought_?signature|MISSING_THOUGHT_SIGNATURE/i.test(all)) return E('Модель не приняла подписи размышлений из прошлых шагов.', { ...o, sig: true });
    if (/thinking_?level|thinkingLevel|thinking_?budget|thinkingBudget|thinking_?config|include_?thoughts|thinking is not supported/i.test(all)) return E('Модель не приняла настройку размышления.', { ...o, lv: true });
    if (/cached_?content|cachedContent|CachedContent/i.test(all)) return E('Google не принял явный кэш.', { ...o, cache: true });
    if (/server_?side_?tool|include_?server_?side|google_?search|url_?context|code_?execution|google_?maps|Tool use with function calling is unsupported|built-?in tool/i.test(all)) return E('Модель не умеет встроенные инструменты Google вместе с нашими.', { ...o, combo: true });
    const bad = /function_?declarations\[(\d+)\]/i.exec(all);
    if (bad || /(parameters|parameters_?json_?schema|schema)[^.]{0,80}(invalid|unknown name|cannot find field|missing field|should be non-empty|not supported|unsupported)/i.test(all)) return E('Google не принял описание одного из инструментов.', { ...o, schema: true, bad: bad ? +bad[1] : -1 });
    if (/Function calling is not enabled|function calling is not supported|tools? (is|are) not supported/i.test(all)) return E('Модель «' + nm + '» не умеет вызывать инструменты — агенту она не подойдёт. Выбери модель Gemini в настройках → Модель.', { ...o, notools: true });
    if (/Developer instruction is not enabled|system_?instruction.*not supported/i.test(all)) return E('Модель «' + nm + '» не принимает системную инструкцию.', { ...o, nosys: true });
    if (/exceeds the maximum number of tokens|input token count|too many tokens|context.{0,20}(length|window)|request (entity )?(is )?too large|payload size exceeds/i.test(all) || status === 413) return E('Разговор не помещается в модель — начни новый чат.', { ...o, long: true });
    if (/temperature|top_?p|top_?k|candidate_?count/i.test(all)) return E('Google не принял параметры выборки (' + g.msg.slice(0, 200) + ').', o);
    return E('Google не принял запрос' + (g.msg ? ': ' + g.msg.slice(0, 300) : '') + '.', o);
  }
  if (status === 503 || /UNAVAILABLE|overloaded|high demand/i.test(all)) return E('Модель «' + nm + '» сейчас перегружена у Google — повторяю.', { ...o, retry: true, wait: true });
  if (status === 504 || /DEADLINE_EXCEEDED/i.test(all)) return E('Google не успел ответить (таймаут) — повторяю.', { ...o, retry: true });
  if (status >= 500 || /INTERNAL/.test(g.status)) return E('У Google что-то сломалось (HTTP ' + status + ') — повторяю.', { ...o, retry: true });
  return E('Google: ' + (g.msg || g.status || 'HTTP ' + status), o);
}
const HM = new Intl.DateTimeFormat('ru-RU', { hour: '2-digit', minute: '2-digit' });
/* «в 11:00 (через 3 ч 20 мин)» — по времени сервера */
export function whenRu(t) {
  const d = Math.max(0, t - Date.now()), mi = Math.max(1, Math.round(d / 60000));
  return 'в ' + HM.format(new Date(t)) + ' по времени сервера (через ' + (mi < 60 ? mi + ' мин' : Math.floor(mi / 60) + ' ч' + (mi % 60 ? ' ' + (mi % 60) + ' мин' : '')) + ')';
}

/* ---------- поток ответа (SSE: data: GenerateContentResponse) ----------
   Части ответа собираются так, как их вернуть модели дословно (raw): соседние куски текста — в одну часть, мысли — в
   одну (с подписью, если пришла), вызовы — отдельно со своей подписью, вызовы инструментов Google и запуск кода — как есть.
   Картинки (графики из запуска кода) в историю не идут — они тяжёлые */
export async function readStream(r, { onText, poke, model }) {
  const raw = [], calls = [], runs = [], dec = new TextDecoder();
  let text = '', think = '', usage = null, finish = '', fmsg = '', block = '', grounding = null, urls = null, ver = '', status = null, tx = null, th = null, lines = 0, rawBody = '';
  const onData = x => {
    if (Array.isArray(x)) { x.forEach(onData); return; }
    if (!isObj(x)) return;
    if (x.error) throw fail(+x.error.code || 500, x, JSON.stringify(x), model);
    if (x.usageMetadata) usage = x.usageMetadata;
    if (x.modelVersion) ver = String(x.modelVersion);
    if (x.modelStatus) status = x.modelStatus;
    if (x.promptFeedback?.blockReason) block = String(x.promptFeedback.blockReason);
    const cand = x.candidates?.[0] || {}, parts = Array.isArray(cand.content?.parts) ? cand.content.parts : [];
    for (const p of parts) {
      if (!isObj(p)) continue;
      const sig = typeof p.thoughtSignature === 'string' && p.thoughtSignature ? p.thoughtSignature : '';
      if (p.thought === true) {
        tx = null;
        const t = typeof p.text === 'string' ? p.text : '';
        if (!th) { th = { text: '', thought: true }; raw.push(th); }
        th.text += t; think += t;
        if (sig) { th.thoughtSignature = sig; th = null; }
        continue;
      }
      th = null;
      if (typeof p.text === 'string' && !p.functionCall && !p.inlineData && !p.executableCode && !p.codeExecutionResult && !p.toolCall && !p.toolResponse) {
        if (!tx || (sig && tx.thoughtSignature)) { tx = { text: '' }; raw.push(tx); }
        if (p.text) { tx.text += p.text; text += p.text; onText?.(p.text); }
        if (sig) tx.thoughtSignature = sig;
        continue;
      }
      tx = null;
      if (p.functionCall) {
        const fc = p.functionCall;
        raw.push({ functionCall: { ...(fc.id ? { id: fc.id } : {}), name: fc.name, args: isObj(fc.args) ? fc.args : argsObj(fc.args) }, ...(sig ? { thoughtSignature: sig } : {}) });
        calls.push({ id: String(fc.id || 'call_' + rid(6)), name: String(fc.name || ''), args: isObj(fc.args) ? fc.args : argsObj(fc.args) });
        continue;
      }
      if (p.inlineData) { if (/^image\//.test(p.inlineData.mimeType || '')) runs.push({ kind: 'img', mime: p.inlineData.mimeType, data: p.inlineData.data }); continue; }
      /* вызовы инструментов Google и запуск кода — модели обратно дословно, в журнал — строкой */
      if (p.executableCode || p.codeExecutionResult || p.toolCall || p.toolResponse) {
        raw.push({ ...p });
        if (p.executableCode) runs.push({ kind: 'code', id: p.executableCode.id || '', code: String(p.executableCode.code || '') });
        else if (p.codeExecutionResult) { const rr = p.codeExecutionResult, c = runs.findLast(x => x.kind === 'code' && !x.done && (!rr.id || x.id === rr.id)); if (c) { c.done = true; c.outcome = String(rr.outcome || ''); c.output = String(rr.output || ''); } }
        else if (p.toolCall) runs.push({ kind: 'tool', id: p.toolCall.id || '', type: String(p.toolCall.toolType || ''), name: String(p.toolCall.toolName || ''), args: p.toolCall.args || {} });
        else if (p.toolResponse) { const c = runs.findLast(x => x.kind === 'tool' && !x.done && (!p.toolResponse.id || x.id === p.toolResponse.id)); if (c) { c.done = true; c.res = p.toolResponse.response; } }
      }
    }
    if (cand.finishReason) finish = String(cand.finishReason);
    if (cand.finishMessage) fmsg = String(cand.finishMessage).slice(0, 300);
    if (cand.groundingMetadata) grounding = cand.groundingMetadata;
    if (cand.urlContextMetadata) urls = cand.urlContextMetadata;
  };
  let buf = '';
  const line = l => { l = l.replace(/\r$/, ''); if (!l.startsWith('data:')) { if (!lines && rawBody.length < 8 * 2 ** 20) rawBody += l + '\n'; return; } lines++; const d = l.slice(5).trim(); if (d && d !== '[DONE]') { const j = jparse(d); if (j) onData(j); } };
  for await (const chunk of r.body) {
    poke?.();
    buf += dec.decode(chunk, { stream: true });
    let i;
    while ((i = buf.indexOf('\n')) >= 0) { line(buf.slice(0, i)); buf = buf.slice(i + 1); }
  }
  if (buf) line(buf);
  if (!lines && rawBody.trim()) { const j = jparse(rawBody.trim()); if (j) onData(j); }
  return { text, think: think.trim(), calls, raw, usage, finish, fmsg, block, grounding, urls, runs, ver, status };
}

/* usage Google → учёт агента: вход (вместе с кэшем и подсказками встроенных инструментов), выход (с размышлениями) */
export function useOf(u) {
  if (!isObj(u)) return null;
  const n = x => { x = +x; return Number.isFinite(x) && x > 0 ? Math.round(x) : 0; };
  const inn = n(u.promptTokenCount) + n(u.toolUsePromptTokenCount), rs = n(u.thoughtsTokenCount), out = n(u.candidatesTokenCount) + rs;
  if (!inn && !out) return null;
  return { in: inn, out, rs, hit: Math.min(inn, n(u.cachedContentTokenCount)), ck: 1, total: n(u.totalTokenCount) || inn + out };
}
/* источники поиска Google — под ответом, ссылками */
export function sourcesOf(g) {
  const ch = Array.isArray(g?.groundingChunks) ? g.groundingChunks : [], seen = new Set(), out = [];
  for (const c of ch) {
    const w = c?.web || c?.maps || c?.retrievedContext;
    const uri = typeof w?.uri === 'string' ? w.uri : '';
    if (!/^https?:\/\//.test(uri) || seen.has(uri)) continue;
    seen.add(uri);
    out.push({ uri, title: String(w.title || w.domain || '').replace(/[[\]\n]/g, ' ').trim().slice(0, 100) || (() => { try { return new URL(uri).hostname; } catch { return 'источник'; } })() });
    if (out.length >= 8) break;
  }
  return out;
}
/* строки журнала о работе инструментов Google (поиск, ссылки, код) — их показывает агент */
const TT = { GOOGLE_SEARCH_WEB: 'Google: ищу', GOOGLE_SEARCH_IMAGE: 'Google: ищу картинки', URL_CONTEXT: 'Google: читаю страницу', GOOGLE_MAPS: 'Google Карты', FILE_SEARCH: 'Google: ищу в файлах' };
export function toolRows(res) {
  const rows = [], q = Array.isArray(res.grounding?.webSearchQueries) ? res.grounding.webSearchQueries : [];
  const seenQ = new Set();
  for (const r of res.runs) {
    if (r.kind === 'code') rows.push({ name: 'google_code', label: 'Google: запускаю код', hint: r.code.slice(0, 2000), tail: (r.output || '').slice(-2000), ok: !r.outcome || r.outcome === 'OUTCOME_OK' });
    else if (r.kind === 'tool') {
      const a = isObj(r.args) ? r.args : {}, qq = [].concat(a.queries || a.query || a.q || []).map(String), u = [].concat(a.urls || a.url || []).map(String);
      qq.forEach(x => seenQ.add(x));
      let host = ''; try { host = u[0] ? new URL(u[0]).hostname.replace(/^www\./, '') : ''; } catch {}
      rows.push({ name: 'google_' + (r.type || 'tool').toLowerCase(), label: ((TT[r.type] || 'Google: ' + (r.name || r.type || 'инструмент')) + (qq[0] ? ' «' + qq[0] + '»' : host ? ' ' + host : '')).slice(0, 80), hint: JSON.stringify(a).slice(0, 1000), ok: true });
    }
  }
  for (const x of q) if (!seenQ.has(x)) rows.push({ name: 'google_search', label: ('Google: ищу «' + x + '»').slice(0, 80), hint: x, ok: true });
  for (const u of Array.isArray(res.urls?.urlMetadata) ? res.urls.urlMetadata : []) {
    let host = ''; try { host = new URL(u.retrievedUrl).hostname.replace(/^www\./, ''); } catch {}
    const ok = /SUCCESS/.test(String(u.urlRetrievalStatus || 'SUCCESS'));
    if (!rows.some(r => r.name === 'google_url_context' && r.hint === u.retrievedUrl)) rows.push({ name: 'google_url_context', label: ('Google: читаю страницу ' + host).slice(0, 80), hint: String(u.retrievedUrl || ''), ok });
  }
  return rows;
}

/* что сказать, если модель так ничего и не ответила */
export function emptyWhy({ finish, think, block, fmsg }) {
  if (block) return 'Google не принял сообщение своим фильтром (' + block + '). Переформулируй просьбу' + (block === 'SAFETY' ? ' или выключи фильтры Google в настройках → Модель → «Дополнительно»' : '') + '.';
  if (/SAFETY|PROHIBITED|BLOCKLIST|SPII|IMAGE_SAFETY/.test(finish)) return 'Google остановил ответ своим фильтром (' + finish + '). Переформулируй просьбу или выключи фильтры Google в настройках → Модель → «Дополнительно».';
  if (finish === 'RECITATION') return 'Google остановил ответ: он слишком похож на защищённый текст из интернета (RECITATION). Попроси пересказать своими словами.';
  if (finish === 'MAX_TOKENS') return 'Модель Google потратила весь лимит ответа на размышления. Понизь глубину размышления в настройках → Модель.';
  if (finish === 'TOO_MANY_TOOL_CALLS') return 'Модель Google вызвала слишком много инструментов за один ответ. Нажми «Повторить».';
  if (finish === 'LANGUAGE') return 'Модель Google не поддерживает язык запроса.';
  return 'Модель Google вернула пустой ответ' + (think ? ' (только размышления)' : '') + (fmsg ? ' (' + fmsg + ')' : '') + '. Нажми «Повторить».';
}

/* один ответ модели: { text, calls, used, use, cache, think, rs: { gm }, finish, usd } — как у остальных провайдеров.
   rs.gm — ход модели дословно (части + id наших вызовов по порядку) — агент вернёт его модели в следующих шагах.
   Сам повторяет то, что повтором лечится (пока пользователь ничего не увидел): лимит в минуту, перегрузка, сеть, схемы
   инструментов, уровень размышления, подписи, встроенные инструменты, явный кэш, слишком длинная переписка.
   onNote — заметка в журнал агента, onTool — строка журнала о работе инструментов Google */
export async function turn({ key, keys = [], model, sys, tools = [], msgs = [], think = true, effort = '', opts = {}, conv = '', signal, onText, onNote, onTool, retries = true }) {
  const K = keysOf(key, keys), no = k => K.indexOf(k) ? 'запасной ключ ' + K.indexOf(k) : 'основной ключ';
  const o0 = optsOf(opts), WHY = ['', 'упёрся в лимит в минуту', 'исчерпал лимит на сутки', 'не принят Google'];
  /* переход на другой ключ: одна заметка в чат, дальше работаем на нём молча, пока и он не упрётся в лимит */
  const go = (nx, why) => { if (!nx || nx === key) return; onNote?.('Google: ' + no(key) + ' ' + why + ' — дальше работаю через ' + no(nx)); key = nx; useKey(K, nx); };
  key = curKey(K);
  if (K.length > 1) { const nx = pickKey(K, model, o0.lim[model] || {}); go(nx, WHY[keyState(key, model, o0.lim[model] || {})] || 'упёрся в лимит'); }
  if (!key) throw E('Вставь ключ Google (Gemini API): настройки → Модель → «Google (Gemini API)». Ключ бесплатно создаётся на ' + AISTUDIO + '/apikey.', { status: 401, auth: true, detail: '' });
  await catalog(key).catch(() => {});
  const o = optsOf(opts), own = o.lim[model] || {};
  let shrink = 0, plain = false, extra = true, tries = 0, waits = 0, wasted = 0, malformed = 0, schemaFix = 0, xOff = false, schema;
  for (;;) {
    const B = build({ sys, msgs, tools, model, think, effort, opts: o, shrink, plain, extra, schema });
    const info = B.info;
    if (!info.tools && tools.length && !B.body.tools) throw E('Модель «' + info.name + '» не умеет вызывать инструменты — агенту она не подойдёт. Выбери модель Gemini в настройках → Модель.', { notools: true, detail: '' });
    let body = B.body, xc = null;
    if (o.cache === 'explicit' && !xOff) { const r = await explicit(body, { key, model, conv, info, signal, onNote }); body = r.body; xc = r.x || null; }
    /* свой потолок в минуту набран — ждём, пока окно освободится */
    const w = waitFor(key, model, own, estTok(B.body.contents));
    if (w > 1000) { onNote?.('Google: лимит в минуту у «' + info.name + '» — жду ' + Math.ceil(w / 1000) + ' с'); await sleep(w, signal); if (signal?.aborted) throw signal.reason; }
    const idle = new AbortController();
    let it = idleMs() ? setTimeout(() => idle.abort(), idleMs()) : null;
    const poke = () => { clearTimeout(it); if (idleMs()) it = setTimeout(() => idle.abort(), idleMs()); };
    const sig = signal ? AbortSignal.any([signal, idle.signal]) : idle.signal;
    let streamed = false, row = null;
    try {
      row = noteReq(key, model);
      const r = await apiFetch(apiBase() + '/models/' + encodeURIComponent(model) + ':streamGenerateContent?alt=sse', { method: 'POST', signal: sig, body: JSON.stringify(body),
        headers: { ...hdr(key), Accept: 'text/event-stream', 'Content-Type': 'application/json' } });
      if (!r.ok) { const t = await r.text().catch(() => ''); throw fail(r.status, jparse(t), t, model); }
      const res = await readStream(r, { poke, model, onText: d => { streamed = true; onText?.(d); } });
      const use = useOf(res.usage);
      noteTok(row, use ? use.in : estTok(body.contents));
      if (res.status?.message && !NOTED.has(model)) { NOTED.add(model); onNote?.('Google о модели «' + info.name + '»: ' + String(res.status.message).slice(0, 300)); }
      for (const x of toolRows(res)) onTool?.(x);
      const empty = !res.text.trim() && !res.calls.length;
      if (empty && res.finish === 'MISSING_THOUGHT_SIGNATURE' && !plain) { plain = true; continue; }
      if (empty && /MALFORMED_FUNCTION_CALL|UNEXPECTED_TOOL_CALL|MALFORMED_RESPONSE/.test(res.finish) && malformed++ < 2) continue;
      if (empty && !res.block && !/SAFETY|PROHIBITED|BLOCKLIST|SPII|RECITATION|MAX_TOKENS|LANGUAGE/.test(res.finish) && !wasted++) continue;
      if (empty) throw E(emptyWhy(res), { detail: res.finish ? 'finishReason: ' + res.finish : res.block ? 'blockReason: ' + res.block : '', finish: res.finish });
      const calls = res.calls.filter(c => c.name).map(c => {
        const a = fixArgs(c.args, B.fixes.get(c.name));
        if (isObj(a)) delete a._placeholder;
        return { id: c.id, type: 'function', function: { name: B.names.get(c.name) || c.name, arguments: JSON.stringify(a ?? {}) } };
      });
      /* id наших вызовов — по порядку functionCall-частей (так их найдёт contentsOf) */
      const gm = { p: res.raw, ids: calls.map(c => c.id) };
      const src = sourcesOf(res.grounding), text = res.text + (src.length && res.text.trim() ? '\n\n— Источники: ' + src.map(s => '[' + s.title + '](' + s.uri + ')').join(' · ') : '');
      const cost = use ? costOf(use, info, { tier: o.tier, explicit: !!xc }) : null;
      /* хранение явного кэша: токены × время до следующего продления (оценка) */
      const store = xc && info.price && priceOf(info)?.store ? xc.tok * priceOf(info).store * (TTL / 3600) / 1e6 * (xc.made ? 1 : 0) : 0;
      const made = xc?.made && info.price ? xc.made * (priceOf(info, { tier: o.tier }).in) / 1e6 : 0;
      return { text, calls, used: use?.total || 0, ...(use ? { use: { in: use.in, out: use.out, rs: use.rs, hit: use.hit, ck: 1 }, cache: { in: use.in, hit: use.hit } } : {}),
        ...(res.think ? { think: res.think } : {}), rs: { gm }, finish: res.finish,
        ...(cost ? { usd: cost.usd + store + made, saved: cost.saved } : {}), ...(xc ? { xcache: xc.tok } : {}), ...(res.ver ? { ver: res.ver } : {}), ...(K.length > 1 ? { keyNo: K.indexOf(key) } : {}) };
    } catch (e) {
      if (signal?.aborted) throw e;
      if (e.quota) { unnote(key, model, row); learn(key, model, e.q || { v: [] }, !!e.retry); }
      /* ключ отвергнут Google (неверный, заблокирован, нет денег, не подтверждён) — запомним на 10 минут */
      if (!streamed && (e.auth || e.money || e.verify) && K.length > 1) BADK.set(kh(key), { until: Date.now() + 600e3, why: e.human || e.message });
      /* упёрлись в лимит или ключ не принят — сразу на следующий ключ, который ещё может */
      if (!streamed && K.length > 1 && (e.quota || e.auth || e.money || e.verify)) {
        const nx = pickKey(K, model, own, key);
        if (nx && nx !== key && keyState(nx, model, own) < (e.quota && !e.retry ? 2 : e.quota ? 1 : 3)) {
          go(nx, e.quota ? (e.retry ? WHY[1] : WHY[2]) : 'не принят (' + String(e.human || e.message).slice(0, 120) + ')');
          continue;
        }
      }
      if (!streamed && retries) {
        if (e.long && shrink < 3) { shrink++; continue; }
        if (e.sig && !plain) { plain = true; continue; }
        if (e.lv && extra) { if (!BAD.lv.has(model) && !info.budget) BAD.lv.add(model); else extra = false; continue; }
        if (e.cache && !xOff) { xOff = true; dropCache(conv, key); onNote?.('Google не принял явный кэш — этот шаг без него'); continue; }
        if (e.combo && B.builtin && !BAD.combo.has(model)) { BAD.combo.add(model); onNote?.('Модель «' + info.name + '» не умеет встроенные инструменты Google вместе с нашими — шлю без них'); continue; }
        /* схема инструмента: полная JSON Schema → схема Google → упрощённая → без параметров */
        if (e.schema && schemaFix < 3) { schema = Math.min(3, (schema ?? (BAD.schema.get(model) || 0)) + 1); BAD.schema.set(model, schema); schemaFix++; console.warn('gemini: схема инструментов не принята — упрощаю до уровня ' + schema + ': ' + e.detail); continue; }
        /* лимит в минуту — ждём, сколько сказал Google (до 6 раз) */
        if (e.quota && e.retry && waits < 6) {
          const ms = Math.min(Math.max(e.waitMs || [5000, 10000, 20000, 30000, 60000, 60000][waits], 1000) + 500, 66000);
          if (!waits) onNote?.('Google: лимит в минуту у «' + info.name + '» — жду ' + Math.ceil(ms / 1000) + ' с и повторяю');
          waits++; await sleep(ms, signal); if (signal?.aborted) throw signal.reason;
          if (K.length > 1) go(pickKey(K, model, own), WHY[1]);
          continue;
        }
      }
      const net = !e.human && (e instanceof TypeError || idle.signal.aborted || e.name === 'AbortError');
      if (((net && !idle.signal.aborted) || (e.retry && !e.quota)) && !streamed && retries && tries < 3) {
        if (!tries && e.wait) onNote?.(e.human);
        const ms = e.wait ? [5000, 15000, 30000][tries] : [2000, 8000, 20000][tries];
        tries++; await sleep(ms, signal); if (signal?.aborted) throw signal.reason; continue;
      }
      if (net) throw E(idle.signal.aborted ? idleText('Google') : netErr(e).human, { detail: '' });
      if (e.quota && !e.retry && K.length > 1) e.human = e.message = 'Google: у всех ключей (' + K.length + ') закончился лимит на сутки. ' + e.message;
      if (e.quota && e.retry) e.human = e.message = 'Google: лимит запросов в минуту у модели «' + info.name + '» так и не освободился' + (K.length > 1 ? ' ни на одном из ключей (' + K.length + ')' : '') + '. Подожди минуту и нажми «Повторить» — или задай паузу между шагами в настройках → Модель.';
      throw e;
    } finally { clearTimeout(it); }
  }
}
const NOTED = new Set();

/* короткий вопрос без инструментов (название чата): самая дешёвая быстрая модель, без размышлений (или минимальных) */
export async function ask({ key, keys = [], model, prompt, opts = {}, signal }) {
  const L = last || [];
  const fast = ['gemini-3.5-flash-lite', 'gemini-3.1-flash-lite', 'gemini-2.5-flash-lite'].find(id => L.some(m => m.id === id)) || model;
  const info = modelInfo(fast);
  const r = await turn({ key, keys, model: fast, msgs: [{ role: 'user', content: prompt }], think: false, effort: info?.lv?.[0] || 'minimal', opts: { ...optsOf(opts), search: false, url: false, code: false, maps: false, cache: 'auto' }, signal, retries: true });
  return r.text;
}

/* проверка в настройках: модели (умения, цены, бесплатный ли тариф), подходит ли ключ, тариф и лимиты */
export async function check(key, opts = {}, backups = []) {
  const pack = (list, x = {}) => ({ models: list.map(m => m.id), info: list, efforts: EFFORT_NAMES, tiers: TIERS, def: pickModel(list), ...x });
  if (!key) return pack(fallback(), { needKey: true });
  const list = await catalog(key, true), o = optsOf(opts);
  /* запасные ключи: подходит ли (список моделей — из памяти на 10 минут), что с лимитами у каждого */
  const keys = await Promise.all(keysOf(key, backups).map(async (k, i) => {
    let err = i ? '' : keyBad(k);
    if (i) { try { await catalog(k); BADK.delete(kh(k)); } catch (e) { err = e.human || e.message || 'не подошёл'; if (e.auth || e.money || e.verify) BADK.set(kh(k), { until: Date.now() + 600e3, why: err }); } }
    return { id: kh(k), tail: k.slice(-4), main: !i, ...(err ? { err: String(err).slice(0, 300) } : {}), tier: (ldoc().v.keys[kh(k)] || {}).tier || '', limits: limitsAll(k, o.lim) };
  }));
  return pack(list, { limits: limitsAll(key, o.lim), tier: (ldoc().v.keys[kh(key)] || {}).tier || '', ptReset: ptReset(), ...(keys.length > 1 ? { keys } : {}) });
}
