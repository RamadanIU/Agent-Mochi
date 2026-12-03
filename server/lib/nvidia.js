/* Провайдер «NVIDIA Build» (build.nvidia.com): каталог моделей NVIDIA NIM на integrate.api.nvidia.com по ключу nvapi-…
   Ключ бесплатный (для прототипов), лимит — около 40 запросов в минуту на ключ.

   Запрос — обычный OpenAI-совместимый /chat/completions (поток SSE), его делает agent.js; здесь — всё, чем NVIDIA
   отличается от «просто OpenAI-совместимого» адреса:
   — модели — из открытого /v1/models (без ключа). У части моделей там же умения: context_window, model_type (vlm —
     видит картинки), supports_thinking, supports_tools, supports_structured_output; у остальных — что известно по
     документации (таблица RULES). Служебные модели (эмбеддинги, ранжирование, модерация, OCR, перевод…) — не для чата;
   — размышление у каждого семейства включается по-своему: reasoning_effort (Nemotron 3.5 Super, Nemotron 3 Ultra,
     Mistral Large 4, Inkling, GLM-5.3, gpt-oss), chat_template_kwargs.enable_thinking (Nemotron 3 / 3.5, Qwen3, GLM,
     Laguna), chat_template_kwargs.thinking (DeepSeek, Kimi, Nemotron v1), thinking_mode (MiniMax M3), бюджет
     размышлений reasoning_budget (Nemotron 3), «/think» в системной подсказке (Nemotron Nano v2); есть модели, которые
     думают всегда (Step, gpt-oss, QwQ, Cosmos Reason). Размышления приходят в reasoning_content (agent.js);
   — у части моделей схема запроса строгая (лишнее поле — 400/422): тогда повторяем без настроек размышления и помним
     это для модели; не принят потолок ответа — повторяем с меньшим; не приняты размышления в истории — без них;
   — долгий запрос NVIDIA может принять в очередь: 202 + заголовок NVCF-REQID, результат — GET /v1/status/{id};
   — неверный ключ — 403 «Authorization failed», нет ключа — 401, кончились кредиты — 402, ключ не допущен к модели —
     403, лимит запросов в минуту — 429 (ждём и повторяем), модель снята — 404. Ошибки бывают трёх видов
     ({ error: {…} }, { message, type, code } и problem+json { title, detail, status }) — всё по-человечески.
   Ключ к NVIDIA уходит только на integrate.api.nvidia.com (через прокси из настроек → Сервер, если он включён). */
import crypto from 'node:crypto';
import { apiFetch } from './net.js';

export const NV_BASE = 'https://integrate.api.nvidia.com/v1';
const envUrl = () => String(process.env.PERSONALCOMPUTER_NVIDIA_URL || '').trim().replace(/\/+$/, '');
const norm = b => String(b || '').trim().replace(/\/+$/, '');
/* integrate.api.nvidia.com с любым путём — этот провайдер; в тестах — фальшивый NVIDIA по PERSONALCOMPUTER_NVIDIA_URL */
export const isNvidia = base => {
  const b = norm(base);
  if (!b) return false;
  if (envUrl() && b === envUrl()) return true;
  try { return new URL(b).hostname.toLowerCase() === 'integrate.api.nvidia.com'; } catch { return false; }
};
/* куда слать: /chat/completions, /models и /status живут под /v1 (вписали без /v1 — всё равно /v1) */
export const apiBase = () => envUrl() || NV_BASE;

/* ключ вставляют с «Bearer», в кавычках, строкой NVIDIA_API_KEY=… или целым .env */
export function parseKey(s) {
  s = String(s || '').trim();
  const env = /(?:^|\n)\s*(?:export\s+)?(?:NVIDIA_API_KEY|NVIDIA_NIM_API_KEY|NGC_API_KEY|NIM_API_KEY|OPENAI_API_KEY)\s*=\s*["']?([^\s"']+)/i.exec(s);
  if (env) s = env[1];
  s = s.replace(/^["']|["']$/g, '').replace(/^Bearer\s+/i, '').trim();
  const m = s.match(/\bnvapi-[A-Za-z0-9_-]{16,}/);
  return (m ? m[0] : s).slice(0, 500);
}

/* ---------- уровни размышления ----------
   Общие имена для настроек; у каждой модели — свой набор (и свой способ передать уровень) */
export const EFFORTS = ['none', 'minimal', 'low', 'medium', 'high', 'xhigh', 'max'];
export const EFFORT_NAMES = { none: 'Без размышлений', minimal: 'Минимальный', low: 'Низкий', medium: 'Средний', high: 'Высокий', xhigh: 'Очень высокий', max: 'Максимальный' };
const ORDER = ['minimal', 'low', 'medium', 'high', 'xhigh', 'max'];
/* бюджет размышлений (reasoning_budget, токены) по уровню — у Nemotron 3; по умолчанию у NVIDIA — 16384 */
const BUDGET = { minimal: 1024, low: 4096, medium: 8192, high: 16384, xhigh: 32768, max: 32768 };

/* ---------- что известно о моделях (документация build.nvidia.com, декабрь 2026) ----------
   think — как включается размышление:
     effort  — reasoning_effort (efforts — уровни, def — уровень по умолчанию, off — можно ли выключить: значение none);
     kw      — chat_template_kwargs[key] = true / false (+ kwOn — что добавить, когда включено; budget — понимает reasoning_budget);
     mode    — chat_template_kwargs.thinking_mode = enabled / disabled (MiniMax M3);
     sys     — «/think» и «/no_think» в системной подсказке (Nemotron Nano v2);
     always  — думает всегда, выключить нельзя (pres — preserve_thinking: размышления из истории модель читает сама);
     null    — не думает.
   img — видит картинки; tools — умеет инструменты (null — неизвестно); ctx — контекст; out — потолок ответа */
const RULES = [
  [/nemotron-3\.5-super/, { think: 'effort', efforts: ['low', 'high'], def: 'high', off: true, img: /-vl/, tools: true, out: 131072, ctx: 262144 }],
  [/nemotron-3-ultra/, { think: 'effort', efforts: ['medium', 'high'], def: 'high', off: true, budget: true, tools: true, out: 32768, ctx: 262144 }],
  [/nemotron-3\.5-lightning/, { think: 'kw', key: 'enable_thinking', budget: true, def: 'high', efforts: ['low', 'medium', 'high', 'max'], tools: null, out: 32768 }],
  [/nemotron-3\.5-bolt/, { think: 'kw', key: 'enable_thinking', tools: true, out: 65536 }],
  [/nemotron-3-nano-omni/, { think: 'kw', key: 'enable_thinking', budget: true, def: 'high', efforts: ['low', 'medium', 'high', 'max'], img: true, tools: null, out: 65536 }],
  [/nemotron-3-(nano|super)/, { think: 'kw', key: 'enable_thinking', kwOn: { force_nonempty_content: true }, budget: true, def: 'high', efforts: ['low', 'medium', 'high', 'max'], tools: true, out: 32768, ctx: 262144 }],
  [/nemotron-nano-(9b|12b)-v2/, { think: 'sys', tools: true, out: 32768, ctx: 131072, img: /-vl/ }],
  [/llama-3\.[13]-nemotron-(super-49b|ultra-253b)/, { think: 'kw', key: 'thinking', tools: true, out: 32768, ctx: 131072 }],
  [/mistral-large-4/, { think: 'effort', efforts: ['high'], def: 'high', off: true, img: true, tools: true, out: 262144, ctx: 262144 }],
  [/step-5/, { think: 'always', pres: true, img: true, tools: true, out: 65536, ctx: 1048576 }],
  [/step-3\.5/, { think: 'always', tools: true, out: 65536, ctx: 262144 }],
  [/inkling/, { think: 'effort', efforts: ['low', 'medium', 'high', 'xhigh', 'max'], def: '', off: false, img: true, tools: true, out: 131072, ctx: 1048576 }],
  [/laguna/, { think: 'kw', key: 'enable_thinking', tools: null, out: 16384 }],
  [/glm-?5\.3/, { think: 'effort', efforts: ['low', 'high', 'max'], def: 'max', off: false, img: /flash/, tools: true, out: 131072, ctx: 1048576 }],
  [/glm-?(5|4\.[5-9])/, { think: 'kw', key: 'enable_thinking', kwOn: { clear_thinking: false }, tools: true, out: 32768, ctx: 131072 }],
  [/deepseek-v4/, { think: 'kw', key: 'thinking', kwEffort: ['high', 'max'], tools: true, out: 65536, ctx: 1048576 }],
  [/deepseek-r1/, { think: 'always', tools: false, out: 32768, ctx: 131072 }],
  [/deepseek-v3/, { think: 'kw', key: 'thinking', tools: true, out: 32768, ctx: 131072 }],
  [/kimi-k2-thinking/, { think: 'always', tools: true, out: 32768, ctx: 262144 }],
  [/kimi-k2-instruct/, { think: null, tools: true, out: 16384, ctx: 131072 }],
  [/kimi-k(2\.[5-9]|3)/, { think: 'kw', key: 'thinking', img: true, tools: true, out: 65536, ctx: 262144 }],
  [/minimax-m3/, { think: 'mode', img: true, tools: true, out: 65536, ctx: 1048576 }],
  [/minimax-m2/, { think: 'always', tools: true, out: 32768, ctx: 1048576 }],
  [/qwq|qwen3.*-thinking/, { think: 'always', tools: true, out: 32768, ctx: 131072 }],
  [/qwen3/, { think: 'kw', key: 'enable_thinking', img: /qwen3\.[5-9]|-vl/, tools: true, out: 32768, ctx: 262144 }],
  [/gpt-oss/, { think: 'effort', efforts: ['low', 'medium', 'high'], def: 'medium', off: false, tools: true, out: 32768, ctx: 131072 }],
  [/phi-4-mini-flash-reasoning|magistral/, { think: 'always', tools: false, out: 32768, ctx: 131072 }],
  [/cosmos-reason/, { think: 'always', img: true, tools: false, out: 8192, ctx: 262144 }],
  [/gemma-3|gemma-4/, { think: null, img: /gemma-3-(4|12|27)b|gemma-4/, tools: null, out: 8192, ctx: 131072 }],
  [/vision|multimodal|-vl\b|-vl-|vlm/, { think: null, img: true, tools: null, out: 8192 }],
];
/* не для чата: эмбеддинги, ранжирование, модерация и защита, распознавание, перевод, детекторы, автодополнение кода */
const NOT_CHAT = /(embed|rerank|retriever|nemoguard|safety|guard|jailbreak|clip|detector|gliner|-pii|calibration|reward|parse|ocr|asr|tts|riva-|translate|starcoder|codegemma|usdcode|deplot|paligemma|kosmos|fuyu|neva|vila|bge|arctic-embed|nv-embed|sdxl|flux|cosmos-predict|cosmos-transfer)/i;
export const isChat = id => !NOT_CHAT.test(String(id));
const DEF_INFO = { think: null, img: false, tools: null, out: 16384, ctx: 131072 };
export const DEF_MODEL = 'nvidia/nemotron-3.5-super-vl-120b-a12b';
/* если нужной модели нет в каталоге — первая из этих, что в нём есть */
const PREFER = ['nvidia/nemotron-3.5-super-vl-120b-a12b', 'moonshotai/kimi-k3.1-pro', 'z-ai/glm-5.3-flash', 'minimaxai/minimax-m3.1-flash', 'nvidia/nemotron-3-ultra-550b-a55b', 'stepfun-ai/step-5-preview'];

/* красивое имя из id: «z-ai/glm-5.3-flash» → «GLM 5.3 Flash» */
const UP = { glm: 'GLM', gpt: 'GPT', oss: 'OSS', vl: 'VL', it: 'IT', omni: 'Omni', qwq: 'QwQ', ai: 'AI', minimax: 'MiniMax', deepseek: 'DeepSeek' };
export function prettyName(id) {
  const n = String(id).split('/').pop();
  return n.split('-').map(w => UP[w.toLowerCase()] || (/^[a-z]?\d+(\.\d+)?[bkmt]$/i.test(w) || /^a\d+b$/i.test(w) ? w.toUpperCase() : /^[kmv]\d/i.test(w) ? w.toUpperCase() : w.charAt(0).toUpperCase() + w.slice(1))).join(' ').replace(/^GLM (\d)/, 'GLM-$1').slice(0, 80);
}
const num = x => x == null || x === '' || !Number.isFinite(+x) ? null : +x;
const ruleOf = id => { const s = String(id).toLowerCase(); for (const [re, r] of RULES) if (re.test(s)) return r; return null; };
/* строка каталога: что умеет модель (метаданные /models главнее таблицы) */
export function rowOf(m) {
  const id = String(m.id), r = ruleOf(id) || {}, s = id.toLowerCase();
  const img = typeof m.model_type === 'string' ? /vlm|vision|multimodal|omni/i.test(m.model_type) || (r.img instanceof RegExp ? r.img.test(s) : !!r.img)
    : r.img instanceof RegExp ? r.img.test(s) : r.img ?? DEF_INFO.img;
  let think = 'think' in r ? r.think : DEF_INFO.think;
  /* NVIDIA сказал «умеет думать», а как включать — неизвестно: самый частый способ, enable_thinking */
  if (m.supports_thinking === true && !think) think = 'kw';
  if (m.supports_thinking === false) think = null;
  const row = {
    id, name: prettyName(id), owner: String(m.owned_by || id.split('/')[0] || '').slice(0, 40),
    ctx: num(m.context_window) || num(m.context_length) || num(m.max_model_len) || r.ctx || DEF_INFO.ctx,
    out: num(m.max_output_tokens) || r.out || DEF_INFO.out,
    img, tools: typeof m.supports_tools === 'boolean' ? m.supports_tools : r.tools ?? DEF_INFO.tools,
    think: !!think, style: think || '', must: think === 'always' || (think === 'effort' && r.off === false),
    efforts: think === 'effort' || r.budget ? (r.efforts || []).slice() : think === 'kw' && r.kwEffort ? r.kwEffort.slice() : [],
    def: r.def || '', ...(m.supports_structured_output === true ? { json: true } : {}),
  };
  if (think === 'kw' && !r.key) row.key = 'enable_thinking'; else if (r.key) row.key = r.key;
  return row;
}
/* как передать размышление модели — из таблицы (rowOf отдаёт только то, что нужно экрану) */
const how = id => { const r = ruleOf(id) || {}; return { ...r, key: r.key || 'enable_thinking' }; };

/* ---------- каталог ----------
   /models открыт всем; с ключом NVIDIA может показать больше — помним по хешу ключа 10 минут.
   Без связи — последний полученный, а если его нет — известные модели */
const cats = new Map();
const kh = key => crypto.createHash('sha256').update(String(key || '-')).digest('hex').slice(0, 16);
let last = null;
const reach = e => { const m = 'Не достучался до integrate.api.nvidia.com (' + (e?.cause?.code || e?.message || 'сеть') + '). ' + (e?.proxy ? 'Проверь прокси: настройки → Сервер → «Прокси».' : 'Проверь интернет на сервере.'); return Object.assign(new Error(m), { human: m }); };
const get = (path, key, ms = 15000) => apiFetch(apiBase() + path, { headers: { ...(key ? { Authorization: 'Bearer ' + key } : {}), Accept: 'application/json' }, signal: AbortSignal.timeout(ms) }).catch(e => { throw reach(e); });
export const fallback = () => PREFER.map(id => rowOf({ id }));
export async function catalog(key, force) {
  const c = cats.get(kh(key));
  if (c && !force && Date.now() - c.at < 600e3) return c.list;
  let r = await get('/models', key);
  /* чужой или неверный ключ — список и без него тот же: просим без ключа (ключ проверит check) */
  if (key && (r.status === 401 || r.status === 403)) r = await get('/models', '');
  const j = await r.json().catch(() => null);
  if (!r.ok) throw Object.assign(new Error(human(r.status, j) || 'NVIDIA: HTTP ' + r.status), { status: r.status, human: human(r.status, j) });
  const arr = Array.isArray(j?.data) ? j.data : null;
  if (!arr) throw Object.assign(new Error('NVIDIA: /models ответил не списком моделей'), { status: 502 });
  let list = arr.filter(m => m && typeof m.id === 'string' && isChat(m.id) && m.model_type !== 'embedding').map(rowOf);
  /* сначала те, что умеют инструменты (агенту без них никак), потом — по имени */
  list.sort((a, b) => (b.tools === true) - (a.tools === true) || (a.tools === false) - (b.tools === false) || a.id.localeCompare(b.id));
  if (!list.length) list = fallback();
  cats.set(kh(key), { at: Date.now(), list }); last = list;
  if (cats.size > 50) cats.delete(cats.keys().next().value);
  return list;
}
/* что знаем о модели: из последнего каталога, иначе — из таблицы */
export function modelInfo(id, list = last) {
  id = String(id || '');
  if (!id) return null;
  return (list || []).find(m => m.id === id) || rowOf({ id });
}
export const pickDefault = list => PREFER.find(id => list.some(m => m.id === id)) || list.find(m => m.tools === true)?.id || list[0]?.id || DEF_MODEL;

/* ---------- строгая схема ----------
   Модели, которые не приняли поля размышления (схема с additionalProperties: false), — помним на час и шлём без них */
const plain = new Map();
export const isPlain = id => { const t = plain.get(String(id)); return !!t && Date.now() - t < 3600e3; };
export const markPlain = id => { plain.set(String(id), Date.now()); if (plain.size > 200) plain.delete(plain.keys().next().value); };

/* ---------- запрос ----------
   think: true / false — переключатель «Размышление», null — как у модели по умолчанию (субагент, /v1);
   effort — уровень ('' — как у модели); tools — есть ли в запросе инструменты; max — свой потолок ответа (повтор).
   Отдаёт { body — что добавить к телу запроса, sys — что дописать в системную подсказку } */
export function nearest(want, list) {
  if (!list.length) return '';
  if (list.includes(want)) return want;
  const map = { ultra: 'max' }, w = map[want] || want, i = ORDER.indexOf(w);
  if (i < 0) return '';
  /* ближайший уровень, при равенстве — повыше */
  let best = '', d = 99;
  for (const e of list) { const k = Math.abs(ORDER.indexOf(e) - i) - (ORDER.indexOf(e) > i ? 0.1 : 0); if (k < d) { d = k; best = e; } }
  return best;
}
export function extra({ model, think = null, effort = '', tools = false, stream = true, max = 0 }) {
  const info = modelInfo(model) || {}, h = how(model), body = {};
  let sys = '';
  const cap = info.out || DEF_INFO.out;
  const want = String(effort || '');
  /* потолок ответа: без него у части моделей ответ режется на 1–4K — большой write_file обрывается.
     Платить не за что (ключ бесплатный), а размышлениям нужен запас */
  body.max_tokens = max > 0 ? Math.min(cap, max) : Math.min(cap, think === false || !info.think ? 16384 : 32768);
  if (stream) body.stream_options = { include_usage: true };
  if (isPlain(model) || !info.think || think === null && !want) return { body, sys };
  const on = think !== false && want !== 'none';
  const lvl = on && want ? nearest(want, info.efforts) : '';
  const kw = {};
  switch (h.think) {
    case 'effort':
      /* выключить нельзя (Inkling, GLM-5.3, gpt-oss) — самый низкий уровень */
      if (!on) { if (h.off) body.reasoning_effort = 'none'; else if (info.efforts.length) body.reasoning_effort = info.efforts[0]; }
      else if (lvl || h.def) body.reasoning_effort = lvl || h.def;
      if (on && h.budget && lvl && BUDGET[lvl]) body.reasoning_budget = BUDGET[lvl];
      break;
    case 'kw':
      kw[h.key] = on;
      if (on && h.kwOn) Object.assign(kw, h.kwOn);
      if (on && h.kwEffort && lvl) kw.reasoning_effort = lvl;
      if (on && h.budget && lvl && BUDGET[lvl]) body.reasoning_budget = BUDGET[lvl];
      if (!on && h.budget) body.reasoning_budget = -1;
      break;
    case 'mode': kw.thinking_mode = on ? 'enabled' : 'disabled'; break;
    case 'sys': sys = on ? '/think' : '/no_think'; break;
    case 'always': if (h.pres) kw.preserve_thinking = true; break;
  }
  /* Nemotron 3: с инструментами и размышлением — ответ не пустой (иначе вызов инструмента теряется в размышлениях) */
  if (Object.keys(kw).length) body.chat_template_kwargs = kw;
  if (!tools && kw.force_nonempty_content) delete kw.force_nonempty_content;
  return { body, sys };
}

/* ---------- очередь NVCF: 202 + NVCF-REQID → GET /v1/status/{id}, пока не будет ответа ----------
   onWait — каждый опрос (agent.js сбрасывает таймер «тишины»). Ответ на опрос — обычный ответ модели (JSON) */
export async function settle(r, { key, signal, onWait } = {}) {
  for (let i = 0; r.status === 202; i++) {
    const id = r.headers.get('nvcf-reqid');
    if (!id) break;
    await r.body?.cancel().catch(() => {});
    await new Promise((ok, no) => { const t = setTimeout(ok, i < 5 ? 1000 : 3000); signal?.addEventListener('abort', () => { clearTimeout(t); no(Object.assign(new Error('aborted'), { name: 'AbortError' })); }, { once: true }); });
    onWait?.();
    r = await apiFetch(apiBase() + '/status/' + encodeURIComponent(id), { headers: { ...(key ? { Authorization: 'Bearer ' + key } : {}), Accept: 'application/json' }, signal });
  }
  return r;
}

/* ---------- почему NVIDIA не принял запрос: что поменять и повторить ----------
   rs — размышления в истории; extras — поля размышления (строгая схема); max — потолок ответа; tools — модель без инструментов */
const textOf = (j, raw) => {
  const e = j && typeof j === 'object' ? j : {};
  const err = typeof e.error === 'object' && e.error ? e.error : e;
  const parts = [typeof e.error === 'string' ? e.error : '', err.message, err.detail, err.title !== 'Bad Request' ? err.title : '', Array.isArray(err.detail) ? JSON.stringify(err.detail) : ''];
  const s = parts.filter(x => typeof x === 'string' && x).join(' — ') || (typeof raw === 'string' && !/^\s*</.test(raw) ? raw : '');
  return s.replace(/\s+/g, ' ').trim().slice(0, 400);
};
export const message = textOf;
export function diagnose(status, j, raw = '') {
  if (![400, 422].includes(status)) return null;
  const t = (textOf(j, raw) + ' ' + (typeof raw === 'string' ? raw.slice(0, 2000) : '')).toLowerCase();
  if (/reasoning_content/.test(t)) return 'rs';
  if (/chat_template_kwargs|reasoning_effort|reasoning_budget|enable_thinking|thinking_mode|preserve_thinking|force_nonempty/.test(t)) return 'extras';
  if (/max_tokens|max_completion_tokens|maximum.*(tokens|length)|completion budget/.test(t) && !/context|prompt is too long|input.*too long/.test(t)) return 'max';
  if (/\btools?\b|tool_choice|function.?call/.test(t) && /support|not allowed|extra|unexpected|unrecognized|permitted|invalid/.test(t)) return 'tools';
  if (/additional ?propert|extra (fields|inputs) not permitted|unrecognized|unexpected (field|keyword|property)/.test(t)) return 'extras';
  return null;
}

/* ---------- проверка в настройках ----------
   Модели — из открытого каталога; ключ NVIDIA проверяет раньше тела запроса, поэтому пустой запрос (messages: [])
   к модели каталога говорит, подходит ли ключ, не запуская модель: 401/403 — нет, 400/422 — да */
export async function verify(key, model) {
  const r = await apiFetch(apiBase() + '/chat/completions', { method: 'POST', headers: { Authorization: 'Bearer ' + key, 'Content-Type': 'application/json', Accept: 'application/json' }, body: JSON.stringify({ model, messages: [], max_tokens: 1, stream: false }), signal: AbortSignal.timeout(20000) }).catch(e => { throw reach(e); });
  const raw = await r.text().catch(() => '');
  let j = null; try { j = JSON.parse(raw); } catch {}
  if (r.status === 401 || r.status === 403 && /authoriz|forbidden|invalid|expired/i.test(textOf(j, raw) || 'authorization failed')) throw Object.assign(new Error(human(r.status, j, raw)), { status: r.status, human: human(r.status, j, raw) });
  if (r.status === 402) return { ok: true, credits: false };
  if (r.status === 429) return { ok: true, limited: true };
  return { ok: true };
}
export async function check(key) {
  const pack = (list, x = {}) => ({ models: list.map(m => m.id), info: list, efforts: EFFORT_NAMES, def: pickDefault(list), rpm: 40, ...x });
  let list;
  try { list = await catalog(key, true); } catch (e) { if (!last) throw e; list = last; }
  if (!key) return pack(list, { needKey: true });
  const probe = list.find(m => m.tools === true)?.id || list[0]?.id || DEF_MODEL;
  const v = await verify(key, probe);
  return pack(list, { key: v });
}

/* ---------- ошибки → по-человечески ---------- */
export function human(status, j, raw = '') {
  const msg = textOf(j, raw);
  const tail = msg ? ' (NVIDIA: ' + msg.slice(0, 300) + ')' : '';
  if (status === 401) return 'Нет ключа NVIDIA или он не подошёл. Создай ключ на build.nvidia.com (кнопка «Get API Key», вида nvapi-…) и вставь его в настройках → Модель.';
  if (status === 403) return /authorization failed|invalid|expired/i.test(msg) || !msg
    ? 'Ключ NVIDIA не подошёл (истёк или удалён). Создай новый на build.nvidia.com («Get API Key») и вставь его в настройках → Модель.'
    : 'Ключ NVIDIA не допущен к этой модели' + tail + '. Выбери другую модель в настройках → Модель.';
  if (status === 402) return 'У ключа NVIDIA кончились кредиты' + tail + '. Проверь аккаунт на build.nvidia.com или выбери другую модель.';
  if (status === 404) return 'NVIDIA не нашёл эту модель — её сняли или переименовали' + tail + '. Выбери модель из списка в настройках → Модель.';
  if (status === 413) return 'Запрос слишком большой для NVIDIA' + tail + '. Начни новый чат или пришли файл поменьше.';
  if (status === 422) return 'NVIDIA не принял параметры запроса' + tail + '.';
  if (status === 429) return 'NVIDIA: превышен лимит запросов в минуту (у бесплатного ключа — около 40)' + tail + '. Подожди минуту и повтори.';
  if (status === 503) return 'Модель NVIDIA сейчас перегружена или запускается. Повтори чуть позже.';
  if (status >= 500) return 'У NVIDIA что-то сломалось (HTTP ' + status + ')' + tail + '. Повтори чуть позже или выбери другую модель.';
  if (status === 400) {
    if (/context|too long|maximum context|exceed|max_model_len|prompt.*tokens/i.test(msg)) return 'Разговор не помещается в модель NVIDIA' + tail + '. Начни новый чат или выбери модель с контекстом побольше.';
    return 'NVIDIA не принял запрос' + tail + '.';
  }
  return msg ? 'NVIDIA: ' + msg : '';
}
export const noTools = model => 'Модель ' + model + ' на NVIDIA не умеет вызывать инструменты, а без них агент не может работать. Выбери модель с инструментами в настройках → Модель (в списке они первые).';

/* что сказать, если модель так ничего и не ответила */
export function emptyWhy({ finish, reasoning }) {
  if (finish === 'length') return 'Модель NVIDIA потратила весь лимит ответа' + (reasoning ? ' на размышления' : '') + ' и не успела ответить. Понизь уровень размышления или выключи его в настройках → Модель.';
  if (finish === 'content_filter') return 'NVIDIA: ответ остановил фильтр содержимого.';
  return 'Модель NVIDIA вернула пустой ответ' + (reasoning ? ' (только размышления)' : '') + '. Нажми «Повторить» или выбери другую модель.';
}

/* размышления прямо в тексте (<think>…</think> — MiniMax M2 и старые модели): отделяем от ответа */
export function splitThink(text) {
  const m = /^\s*<think>([\s\S]*?)(<\/think>|$)\s*/.exec(String(text || ''));
  if (!m) return null;
  return { think: m[1].trim(), text: String(text).slice(m[0].length) };
}
