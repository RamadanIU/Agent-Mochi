/* Провайдер «DeepSeek API» (api.deepseek.com): официальный платный API DeepSeek по ключу sk-… с platform.deepseek.com.
   Не путать с «DeepSeek (chat.deepseek.com)» (deepseek.js) — тот ходит в бесплатный веб-чат от имени аккаунта.

   Запрос — обычный OpenAI-совместимый /chat/completions (поток SSE), его делает agent.js; здесь — всё, чем DeepSeek
   отличается от «просто OpenAI-совместимого» адреса:
   — модели (сейчас deepseek-flash — V4.1 Flash, видит картинки и PDF; deepseek-v4-pro — только текст) — из /models
     вместе с контекстом (до 1M), потолком ответа (до 384K), умением видеть картинки и уровнями размышления;
   — размышление включено по умолчанию: thinking { type: enabled | disabled } и reasoning_effort (low | high | max,
     none — без размышлений). Для названия чата и других служебных вопросов его выключаем — иначе платим за мысли;
   — в запросе с инструментами размышления (reasoning_content) ВСЕХ прошлых ответов модели нужно отправлять обратно,
     иначе API отвечает 400. Это делает agent.js (wire), а если DeepSeek всё же отказал из-за истории — один повтор
     без размышления (тогда reasoning_content не нужен);
   — баланс (/user/balance): сколько денег на счёте (подарено и пополнено) — в настройках рядом с моделью;
   — цены зависят от времени: «час пик» (пн–пт 01:00–04:00 и 06:00–10:00 UTC) вдвое дороже — показываем, какая цена сейчас;
   — кэш контекста работает сам: в usage — prompt_cache_hit_tokens (agent.js показывает долю из кэша);
   — finish_reason insufficient_system_resource — у DeepSeek кончились мощности: повторяем сами, а не «пустой ответ»;
   — ошибки по кодам (401 ключ, 402 нет денег, 422 параметры, 429 лимит одновременных запросов, 503 перегрузка)
     — по-человечески.
   Ключ к DeepSeek уходит только на api.deepseek.com (через прокси из настроек → Сервер, если он включён). */
import crypto from 'node:crypto';
import { apiFetch } from './net.js';

export const DSA_BASE = 'https://api.deepseek.com';
const envUrl = () => String(process.env.PERSONALCOMPUTER_DSAPI_URL || '').trim().replace(/\/+$/, '');
const norm = b => String(b || '').trim().replace(/\/+$/, '');
/* api.deepseek.com с любым путём (/v1, /beta) — этот провайдер; в тестах — фальшивый DeepSeek по PERSONALCOMPUTER_DSAPI_URL */
export const isDsApi = base => {
  const b = norm(base);
  if (!b) return false;
  if (envUrl() && b === envUrl()) return true;
  try { return new URL(b).hostname.toLowerCase() === 'api.deepseek.com'; } catch { return false; }
};
/* куда слать: /chat/completions, /models и /user/balance живут в корне (вписали …/v1 или …/beta — всё равно корень:
   строгий режим /beta требует схем без необязательных полей, а у инструментов агента они есть) */
export const apiBase = base => {
  if (envUrl() && norm(base) === envUrl()) return envUrl();
  return envUrl() || DSA_BASE;
};

/* ключ вставляют с «Bearer», в кавычках, строкой DEEPSEEK_API_KEY=… или целым .env */
export function parseKey(s) {
  s = String(s || '').trim();
  const env = /(?:^|\n)\s*(?:export\s+)?(?:DEEPSEEK_API_KEY|OPENAI_API_KEY|ANTHROPIC_AUTH_TOKEN|ANTHROPIC_API_KEY)\s*=\s*["']?([^\s"']+)/i.exec(s);
  if (env) s = env[1];
  s = s.replace(/^["']|["']$/g, '').replace(/^Bearer\s+/i, '').trim();
  const m = s.match(/\bsk-[A-Za-z0-9_-]{16,}/);
  return (m ? m[0] : s).slice(0, 500);
}

/* ---------- модели ----------
   Что известно заранее (по документации на декабрь 2026) — на случай, если /models пришлёт только id.
   Цены — $ за 1M токенов: hit — вход из кэша, miss — вход мимо кэша, out — ответ; в час пик всё вдвое дороже */
export const EFFORTS = ['none', 'low', 'high', 'max'];
export const EFFORT_NAMES = { none: 'Без размышлений', low: 'Низкий', high: 'Высокий', max: 'Максимальный' };
const KNOWN = {
  'deepseek-flash': { name: 'DeepSeek V4.1 Flash', ctx: 1048576, out: 393216, img: true, efforts: ['low', 'high', 'max'], def: 'high', price: { hit: 0.003, miss: 0.15, out: 0.6 } },
  'deepseek-v4-pro': { name: 'DeepSeek V4 Pro', ctx: 1048576, out: 393216, img: false, efforts: ['low', 'high', 'max'], def: 'high', price: { hit: 0.022, miss: 0.66, out: 1.98 } },
};
/* старые имена: DeepSeek их снимает (deepseek-chat и deepseek-reasoner — с 24.07.2026) и ведёт на V4.1 Flash */
export const LEGACY = { 'deepseek-chat': false, 'deepseek-reasoner': true, 'deepseek-v3': false, 'deepseek-r1': true, 'deepseek-v4-flash': null, 'deepseek-v4-flash-vision-exp': null };
export const DEF_MODEL = 'deepseek-flash';
const DEF_INFO = { ctx: 1048576, out: 393216, img: false, efforts: ['low', 'high', 'max'], def: 'high' };

/* сеть подвела — понятно, куда смотреть */
const get = (path, key) => apiFetch(apiBase() + path, { headers: { Authorization: 'Bearer ' + key, Accept: 'application/json' }, signal: AbortSignal.timeout(15000) })
  .catch(e => { const m = 'Не достучался до api.deepseek.com (' + (e?.cause?.code || e?.message || 'сеть') + '). ' + (e?.proxy ? 'Проверь прокси: настройки → Сервер → «Прокси».' : 'Проверь интернет на сервере.'); throw Object.assign(new Error(m), { human: m }); });
const num = x => x == null || x === '' || !Number.isFinite(+x) ? null : +x;
function rowOf(m) {
  const id = String(m.id), k = KNOWN[id] || {};
  const mods = Array.isArray(m.input_modalities) ? m.input_modalities : null;
  const ef = Array.isArray(m.effort?.supported_levels) ? m.effort.supported_levels.map(String).filter(e => EFFORTS.includes(e) && e !== 'none') : null;
  return {
    id, name: String(m.name || k.name || id).slice(0, 80),
    ctx: num(m.context_window) || num(m.context_length) || k.ctx || (id.startsWith('deepseek-') ? DEF_INFO.ctx : 0),
    out: num(m.max_output_tokens) || k.out || DEF_INFO.out,
    img: mods ? mods.includes('image') : k.img ?? false,
    efforts: ef && ef.length ? ef : k.efforts || DEF_INFO.efforts,
    def: EFFORTS.includes(m.effort?.default_level) ? m.effort.default_level : k.def || DEF_INFO.def,
    think: true, tools: true,
    ...(k.price ? { price: k.price } : {}),
  };
}
/* каталог: /models требует ключ — помним по хешу ключа 10 минут; без ключа или без связи — известные модели */
const cats = new Map();
const kh = key => crypto.createHash('sha256').update(String(key)).digest('hex').slice(0, 16);
let last = null;
export const fallback = () => Object.keys(KNOWN).map(id => rowOf({ id }));
export async function catalog(key, force) {
  if (!key) return last || fallback();
  const c = cats.get(kh(key));
  if (c && !force && Date.now() - c.at < 600e3) return c.list;
  const r = await get('/models', key);
  const j = await r.json().catch(() => null);
  if (!r.ok) throw Object.assign(new Error(human(r.status, j) || 'DeepSeek: HTTP ' + r.status), { status: r.status, human: human(r.status, j) });
  const arr = Array.isArray(j?.data) ? j.data : null;
  if (!arr) throw Object.assign(new Error('DeepSeek: /models ответил не списком моделей'), { status: 502 });
  /* только модели чата: у DeepSeek бывают и служебные (поиск, OCR, речь) — без них */
  let list = arr.filter(m => m && typeof m.id === 'string' && !(Array.isArray(m.output_modalities) && !m.output_modalities.includes('text')) && !/(^|-)(ocr|asr|tts|embed|search|fetch)(-|$)/i.test(m.id)).map(rowOf);
  if (!list.length) list = fallback();
  cats.set(kh(key), { at: Date.now(), list }); last = list;
  if (cats.size > 50) cats.delete(cats.keys().next().value);
  return list;
}
/* что знаем о модели: из последнего каталога, иначе из известного (старые имена — как V4.1 Flash) */
export function modelInfo(id, list = last) {
  id = String(id || '');
  const hit = (list || []).find(m => m.id === id);
  if (hit) return hit;
  if (KNOWN[id]) return rowOf({ id });
  if (id in LEGACY) return { ...rowOf({ id: DEF_MODEL }), id, name: id };
  return null;
}

/* ---------- запрос ----------
   think — включено ли размышление; effort — уровень ('' — как у модели по умолчанию, high); user — id для DeepSeek
   (разводит кэш и очередь разных пользователей, без имени и id пользователя). Потолок ответа — с запасом: платим
   только за написанное, а без него DeepSeek режет ответ на 8K (без размышления) — большой write_file обрывается */
export function effortFor(think, effort, info) {
  if (!think) return 'none';
  const e = String(effort || '');
  const list = info?.efforts || DEF_INFO.efforts;
  if (!e || e === 'none') return '';
  if (list.includes(e)) return e;
  /* привычные уровни других провайдеров — как их понимает DeepSeek */
  const m = { minimal: 'low', medium: 'high', xhigh: 'max', ultra: 'max' }[e];
  return m && list.includes(m) ? m : '';
}
export function extra({ model, think = true, effort = '', stream = true, user = '' }) {
  const info = modelInfo(model), e = effortFor(think, effort, info);
  const cap = info?.out || DEF_INFO.out;
  const max = !think ? 32768 : (e || info?.def || 'high') === 'max' ? 131072 : 65536;
  return {
    thinking: { type: think ? 'enabled' : 'disabled' },
    ...(think && e ? { reasoning_effort: e } : {}),
    max_tokens: Math.min(cap, max),
    ...(stream ? { stream_options: { include_usage: true } } : {}),
    ...(user && /^[\w-]{1,128}$/.test(user) ? { user_id: user } : {}),
  };
}
/* id для user_id: хеш, по которому нельзя узнать пользователя */
export const userTag = uid => 'pc-' + crypto.createHash('sha256').update('pc-dsapi|' + String(uid)).digest('hex').slice(0, 24);

/* часть-файл (PDF) в формате DeepSeek: { type: file, filename, file_data } — OpenAI кладёт то же внутрь file */
export const filePart = p => p && p.type === 'file' && p.file && typeof p.file === 'object' ? { type: 'file', filename: p.file.filename || 'file.pdf', file_data: p.file.file_data } : p;

/* ---------- цены и час пик ----------
   Пик: понедельник–пятница 01:00–04:00 и 06:00–10:00 по UTC (китайские праздники — вне пика, их не угадываем) */
export function peakNow(d = new Date()) {
  const wd = d.getUTCDay(), h = d.getUTCHours();
  return wd >= 1 && wd <= 5 && ((h >= 1 && h < 4) || (h >= 6 && h < 10));
}
export function priceNow(info, d = new Date()) {
  const p = info?.price; if (!p) return null;
  const k = peakNow(d) ? 2 : 1;
  return { peak: k === 2, hit: +(p.hit * k).toFixed(4), miss: +(p.miss * k).toFixed(4), out: +(p.out * k).toFixed(4) };
}

/* ---------- баланс ----------
   { ok: можно ли сейчас звать модели, list: [{ cur: CNY | USD, total, granted, topped }] } */
export async function balance(key) {
  const r = await get('/user/balance', key);
  const j = await r.json().catch(() => null);
  if (!r.ok) throw Object.assign(new Error(human(r.status, j) || 'DeepSeek: HTTP ' + r.status), { status: r.status, human: human(r.status, j) });
  const list = (Array.isArray(j?.balance_infos) ? j.balance_infos : []).filter(b => b && b.currency).map(b => ({ cur: String(b.currency).slice(0, 8), total: num(b.total_balance) ?? 0, granted: num(b.granted_balance) ?? 0, topped: num(b.topped_up_balance) ?? 0 }));
  return { ok: j?.is_available !== false, list };
}

/* проверка в настройках: модели с умениями и ценами; с ключом — подходит ли он и сколько денег на счёте.
   /models отвечает только с ключом: без ключа — известные модели и needKey */
export async function check(key) {
  const pack = (list, extraOut = {}) => ({ models: list.map(m => m.id), info: list, efforts: EFFORT_NAMES, def: list.some(m => m.id === DEF_MODEL) ? DEF_MODEL : list[0]?.id || DEF_MODEL, peak: peakNow(), ...extraOut });
  if (!key) return pack(fallback(), { needKey: true });
  const list = await catalog(key, true);
  let bal = null;
  try { bal = await balance(key); } catch (e) { if (e.status === 401) throw e; }
  return pack(list, bal ? { balance: bal } : {});
}

/* ---------- ошибки → по-человечески ----------
   j — тело ответа ({ error: { message, type, code } }) */
export function human(status, j) {
  const e = j && typeof j === 'object' ? (typeof j.error === 'object' && j.error ? j.error : j) : {};
  const msg = String(e.message || (typeof j?.error === 'string' ? j.error : '') || '').replace(/\s+/g, ' ').trim().slice(0, 300);
  const tail = msg ? ' (DeepSeek: ' + msg + ')' : '';
  if (status === 401) return 'Ключ DeepSeek API не подошёл. Создай ключ на platform.deepseek.com/api_keys и вставь его в настройках → Модель.';
  if (status === 402) return 'На счёте DeepSeek кончились деньги. Пополни баланс на platform.deepseek.com/top_up — и повтори.';
  if (status === 403) return 'DeepSeek не пускает этот ключ' + tail + '.';
  if (status === 404) return 'DeepSeek не знает такую модель' + tail + '. Выбери модель из списка в настройках → Модель.';
  if (status === 413) return 'Запрос слишком большой для DeepSeek' + tail + '. Начни новый чат или пришли файл поменьше.';
  if (status === 422) return 'DeepSeek не принял параметры запроса' + tail + '.';
  if (status === 429) return 'DeepSeek: слишком много одновременных запросов на аккаунте' + tail + '. Подожди немного и повтори.';
  if (status === 503) return 'Серверы DeepSeek сейчас перегружены. Повтори чуть позже.';
  if (status >= 500) return 'У DeepSeek что-то сломалось (HTTP ' + status + '). Повтори чуть позже.';
  if (status === 400) {
    if (/context|too long|maximum.*tokens|exceed/i.test(msg)) return 'Разговор не помещается в модель DeepSeek' + tail + '. Начни новый чат.';
    return 'DeepSeek не принял запрос' + tail + '.';
  }
  return msg ? 'DeepSeek: ' + msg : '';
}
/* DeepSeek отказал из-за размышлений в истории (их не вернули или вернули не так) — поможет повтор без размышления */
export const reasoningRefused = (status, j) => status === 400 && /reasoning|thinking/i.test(String(j?.error?.message || j?.message || j?.error || ''));

/* что сказать, если модель так ничего и не ответила */
export function emptyWhy({ finish, reasoning }) {
  if (finish === 'length') return 'Модель DeepSeek потратила весь лимит ответа на размышления и не успела ответить. Понизь уровень размышления или выключи его в настройках → Модель.';
  if (finish === 'content_filter') return 'DeepSeek: ответ остановил фильтр содержимого.';
  if (finish === 'insufficient_system_resource') return 'У DeepSeek сейчас не хватает мощностей, ответ прервался. Повтори чуть позже.';
  if (finish === 'aborted') return 'DeepSeek прервал ответ. Нажми «Повторить».';
  return 'Модель DeepSeek вернула пустой ответ' + (reasoning ? ' (только размышления)' : '') + '. Нажми «Повторить».';
}
