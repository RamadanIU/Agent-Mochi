/* Провайдер TokenRouter (tokenrouter.com): единый API к моделям разных компаний (Claude, GPT, Gemini, DeepSeek, GLM,
   Kimi, Qwen, Grok, MiniMax…) по одному API-ключу sk-… из консоли tokenrouter.com → API Keys. Оплата — с баланса в долларах.

   Что сказано в документации TokenRouter (tokenrouter.com/docs) и видно по самому API:
   — адрес — https://api.tokenrouter.com/v1, ключ — заголовком Authorization: Bearer (так у всех путей, и у /v1/messages);
   — шлюз понимает четыре формата: OpenAI Chat Completions (/v1/chat/completions), OpenAI Responses (/v1/responses),
     Anthropic Messages (/v1/messages) и Gemini generateContent (/v1beta/models/{модель}:…). У каждой модели — свой набор:
     Claude — только Messages, новые GPT — только Responses, Gemini — только generateContent, остальные — Chat Completions.
     Набор приходит в каталоге (supported_endpoint_types): каждую модель зовём её родным форматом, а если формат вдруг
     не принят — следующим из её набора (и запоминаем, какой сработал);
   — каталог: /v1/models (по ключу: только модели, доступные этому ключу) и открытый /api/pricing — цены (вход, ответ,
     чтение и запись кэша, многоуровневые цены по длине запроса, цена за запрос), форматы и тип модели (текст, картинки,
     видео…). Агенту годятся только модели для текста: генерация картинок, видео, озвучка и эмбеддинги — не для чата.
     Контекст и умения (видит ли картинки и PDF, думает ли) TokenRouter не сообщает — они из таблицы ниже (по открытому
     каталогу models.dev на декабрь 2026); незнакомая модель — честное «контекст неизвестен», без картинок;
   — размышление — как понимает формат модели: Claude — adaptive + effort (кэш промпта cache_control — тоже), GPT —
     reasoning.effort с зашифрованными размышлениями между шагами, Gemini — thinkingLevel с подписями, DeepSeek, GLM,
     Kimi, Qwen — свой переключатель (thinking / enable_thinking), а их reasoning_content возвращается той же модели
     между шагами (иначе думающие модели теряют нить, а DeepSeek отвечает 400). Не приняла модель настройку — повтор без неё;
   — сколько потрачено ключом и сколько осталось на нём (если у ключа есть лимит) — /api/usage/token. Баланс кошелька
     виден только ключу управления (Management Key) — его здесь не просим: он даёт больше прав, чем нужно агенту;
   — одновременных запросов на аккаунт тем больше, чем больше баланс (до $10 — 5, $10–30 — 10, …): 429 — ждём и повторяем;
   — шлюз заранее резервирует оплату под потолок ответа (max_tokens): при маленьком балансе большой потолок может не
     пройти — тогда повтор с потолком поменьше;
   — ошибки шлюза (он построен на New API) — по-человечески: ключ, баланс, лимит ключа, нет доступа к модели, нет канала…
   Запросы идут через прокси из настроек → Сервер, если он включён. Ключ уходит только на api.tokenrouter.com. */
import crypto from 'node:crypto';
import { apiFetch, idleMs, idleText } from './net.js';
import { rid } from './store.js';
import * as OC from './opencode.js';
import * as AG from './antigravity.js';

export const TR_BASE = 'https://api.tokenrouter.com/v1';
const norm = b => String(b || '').trim().replace(/\/+$/, '');
/* в тестах — фальшивый TokenRouter по PERSONALCOMPUTER_TR_URL (адрес провайдера в настройках при этом — настоящий) */
const ORIGIN = () => norm(process.env.PERSONALCOMPUTER_TR_URL) || 'https://api.tokenrouter.com';
/* OpenAI-совместимый корень (для эмбеддингов в шлюзе /v1): вписали адрес без /v1 (как для Claude Code) — всё равно с /v1 */
export const apiBase = () => ORIGIN() + '/v1';
export const isTokenRouter = base => { const b = norm(base); if (!b) return false; try { return /^(www\.|api\.)?tokenrouter\.com$/i.test(new URL(b).hostname); } catch { return false; } };

/* ---------- общее ---------- */
const sleep = (ms, sig) => new Promise(ok => { const t = setTimeout(ok, ms); sig?.addEventListener('abort', () => { clearTimeout(t); ok(); }, { once: true }); });
const jparse = t => { try { return JSON.parse(t); } catch { return null; } };
const isObj = x => !!x && typeof x === 'object' && !Array.isArray(x);
const str = v => v === null || v === undefined ? '' : typeof v === 'string' ? v.trim() : typeof v === 'number' ? String(v) : '';
const num = x => x === null || x === undefined || x === '' || !Number.isFinite(+x) ? null : +x;
const E = (msg, o = {}) => Object.assign(new Error(msg), { human: msg, ...o });
const kh = k => crypto.createHash('sha256').update(String(k || '')).digest('hex').slice(0, 16);
const r6 = x => Math.round(x * 1e6) / 1e6;
const netHuman = e => 'Не достучался до TokenRouter (' + (e?.cause?.code || e?.message || 'сеть') + '). ' + (e?.proxy ? 'Проверь прокси: настройки → Сервер → «Прокси».' : 'Проверь интернет на сервере.');
const KEYWHERE = 'Ключ создаётся в консоли tokenrouter.com → API Keys и вставляется в настройках → Модель → TokenRouter.';
async function call(method, path, { key, signal } = {}) {
  const h = { Accept: 'application/json', 'User-Agent': OC.userAgent() };
  if (key) h.Authorization = 'Bearer ' + key;
  let r;
  try { r = await apiFetch(ORIGIN() + path, { method, headers: h, signal: signal || AbortSignal.timeout(20000) }); }
  catch (e) { throw E(netHuman(e), { status: 502, net: true }); }
  const t = await r.text().catch(() => '');
  return { status: r.status, ok: r.ok, j: jparse(t), t, h: r.headers };
}

/* ---------- API-ключ: sk-… как есть, «Bearer sk-…», строкой TOKENROUTER_API_KEY=… / ANTHROPIC_AUTH_TOKEN=… или целым .env ---------- */
export function parseKey(text) {
  let s = String(text || '').trim();
  const env = /(?:^|\n)\s*(?:export\s+|\$env:)?(?:TOKENROUTER_API_KEY|OPENAI_API_KEY|ANTHROPIC_AUTH_TOKEN|ANTHROPIC_API_KEY)\s*=\s*["']?([^\s"']+)/i.exec(s);
  if (env) s = env[1];
  s = s.replace(/^["'`]+|["'`,;]+$/g, '').replace(/^Bearer\s+/i, '').trim();
  const m = /\bsk-[A-Za-z0-9_-]{16,}/.exec(s);
  if (m) return m[0].slice(0, 300);
  /* ключ без приставки sk- (так его иногда копируют) — пусть его проверит сам TokenRouter */
  if (/^[A-Za-z0-9_-]{24,300}$/.test(s)) return s;
  throw E('Это не API-ключ TokenRouter: он выглядит как sk-…. ' + KEYWHERE, { status: 400 });
}

/* ====================================================================================================
   Модели: каталог по ключу (/v1/models) + открытые цены и форматы (/api/pricing) + известные умения (таблица)
   ==================================================================================================== */
export const EFFORTS = ['none', 'minimal', 'low', 'medium', 'high', 'xhigh', 'max'];
/* формат TokenRouter → наш протокол (как в opencode.js) */
const EP = { openai: 'chat', 'openai-response': 'responses', anthropic: 'messages', 'anthropic-compatible': 'messages', gemini: 'gemini' };
/* не для чата: генерация картинок и видео, озвучка, распознавание речи, эмбеддинги */
const NOT_CHAT = /(^|[\/-])(image|images|embedding|embeddings|embed|tts|whisper|transcribe|audio|video|seedance|seedream|dreamina|kling|hailuo|happyhorse|wan\d[\w.]*|banana|veo|sora|imagen|rerank|moderation)(?=$|[-:.\/\d])/i;

/* Что TokenRouter о моделях не сообщает — контекст, потолок ответа и умения: [контекст, потолок ответа, i — видит
   картинки, p — PDF, r — думает]. По открытому каталогу models.dev (декабрь 2026), для моделей каталога TokenRouter */
const KNOWN = {
  'deepseek/deepseek-v4.1-flash-1214-free': [1000000, 262144, 'ir'], 'deepseek/deepseek-v4.1-flash-1017-free': [1048576, 128000, 'ir'], 'z-ai/glm-5.3-flash-free': [1000000, 128000, 'ipr'],
  'moonshotai/kimi-k3.1-pro': [1048576, 770000, 'ir'], 'z-ai/glm-5.3': [1048576, 131072, 'r'], 'z-ai/glm-5.3-flash': [1048576, 131072, 'ir'], 'moonshotai/kimi-k3': [1048576, 1048576, 'ir'],
  'deepseek/deepseek-v4.1-flash-1214': [1048576, 393216, 'ir'], 'openai/gpt-6.3-astra': [1050000, 128000, 'ipr'], 
  'qwen/qwen3.8-max': [1048576, 131072, 'ir'], 'minimax/minimax-m4': [1000000, 524288, 'ir'], 'z-ai/glm-5.4': [1048576, 131072, 'ir'], 'meta/muse-spark-open': [1048576, 131072, 'ipr'],
  'mistralai/mistral-large-4-0': [1048576, 262144, 'ir'], 'meta/muse-wonder': [1048576, 131072, 'ipr'], 'meta/muse-ember': [1048576, 524288, 'ipr'], 'openai/gpt-6.1-terra': [1050000, 128000, 'ipr'],
  'google/gemini-4-hydrogen': [1048576, 65536, 'ipr'], 'google/gemini-4-carbon': [1048576, 65536, 'ipr'], 'amazon/ergo-1.0': [1048576, 131072, 'r'],
  'deepseek/deepseek-v4.1-flash': [1048576, 384000, 'ir'], 'deepseek/deepseek-v4-flash-0731': [1048576, 384000, 'r'], 'deepseek/deepseek-v4.1-flash-1017': [1048576, 384000, 'ir'],
  'google/gemini-4-neon': [1048576, 65536, 'ipr'],
  'openai/gpt-6.2-sol': [1050000, 128000, 'ipr'], 'openai/gpt-6.2-astra': [1050000, 128000, 'ipr'], 'tencent/hy4-flash': [1048576, 65536, 'ir'], 'tencent/hy4': [1048576, 65536, 'ir'],
  'qwen/qwen-4-max': [262144, 65536, 'ir'], 'anthropic/claude-fable-5.2': [1000000, 128000, 'ipr'], 'minimax/minimax-m3.1-flash': [1048576, 524288, 'ir'],
  'google/gemini-4-argon': [1048576, 65536, 'ipr'], 'anthropic/claude-haiku-5.5': [1000000, 128000, 'ipr'], 'openai/gpt-6.1-sol': [1050000, 128000, 'ipr'],
  'anthropic/claude-sonnet-5.5': [1000000, 128000, 'ipr'], 'openai/gpt-6-luna': [1050000, 128000, 'ipr'], 'openai/gpt-6-sol': [1050000, 128000, 'ipr'],
  'anthropic/claude-opus-5.5': [1000000, 128000, 'ipr'], 'x-ai/grok-4.7': [500000, 500000, 'ipr'], 'xiaomi/mimo-v2.6-pro-ultraspeed': [1048576, 131072, 'ir'],
  'xiaomi/mimo-v2.6-pro': [1048576, 131072, 'ir'], 'xiaomi/mimo-v2.6-flash': [1048576, 131072, 'ir'], 'z-ai/glm-5.3-flashx': [1048576, 131072, 'ir'], 'openai/gpt-6-astra': [1050000, 128000, 'ipr'],
  'google/gemini-3.8-flash': [1048576, 65536, 'ipr'], 'anthropic/claude-fable-5.1': [1000000, 128000, 'ipr'], 'qwen/qwen3.8-flash': [1000000, 131072, 'ir'],
  'deepseek/deepseek-v4-flash-vision-exp': [1048576, 262144, 'ir'], 'google/gemini-3.7-flash': [1048576, 65536, 'ipr'], 'deepseek/deepseek-v4-pro-0813': [1048576, 393216, 'r'],
  'nvidia/nemotron-3.5-lightning': [1048576, 262144, 'r'], 'x-ai/grok-4.6': [500000, 500000, 'ipr'], 'anthropic/claude-opus-5': [1000000, 128000, 'ipr'],
  'google/gemini-3.6-flash': [1048576, 65536, 'ipr'], 'google/gemini-3.5-flash-lite': [1048576, 65536, 'ipr'], 'z-ai/glm-5.2': [1048576, 131072, 'r'], 'openai/gpt-5.6-luna': [1050000, 128000, 'ipr'],
  'openai/gpt-5.6-terra': [1050000, 128000, 'ipr'], 'openai/gpt-5.6-sol': [1050000, 128000, 'ipr'], 'x-ai/grok-4.5': [500000, 500000, 'ipr'], 
  'anthropic/claude-fable-5': [1000000, 128000, 'ipr'], 'anthropic/claude-sonnet-5': [1000000, 128000, 'ipr'], 'sakana/fugu-ultra': [1000000, 128000, 'ir'],
  'moonshotai/kimi-k2.7-code': [262144, 262144, 'ir'], 'x-ai/grok-build-0.1': [256000, 256000, 'ir'], 'openai/gpt-5.5-pro': [1050000, 128000, 'ipr'],
  'mistralai/mistral-small-2603': [262144, 209715, 'ir'], 'mistralai/mistral-medium-3-5': [262144, 209715, 'ipr'], 'stepfun/step-3.7-flash': [256000, 256000, 'ir'],
  'mistralai/voxtral-small-24b-2507': [32768, 26214, 'p'], 'qwen/qwen3.7-plus': [1000000, 131072, 'ir'], 'minimax-m3': [1048576, 512000, 'ir'], 'anthropic/claude-opus-4.8': [1000000, 128000, 'ipr'],
  'seed-2-0-pro-260328': [262144, 262144, 'ir'], 'seed-2-0-mini-260428': [262144, 262144, 'ir'], 'seed-2-0-code-preview-260328': [262144, 262144, 'ir'], 'seed-2-0-lite-260428': [262144, 262144, 'ir'],
  'openai/gpt-5.4-mini': [400000, 128000, 'ipr'], 'qwen3.5-omni-plus': [262144, 65536, 'i'], 'openai/gpt-5.4-nano': [400000, 128000, 'ipr'], 'qwen/qwen3.7-max': [1000000, 131072, 'r'],
  'openai/gpt-oss-120b': [131072, 131072, 'r'], 'qwen3.6-flash': [1000000, 65536, 'ir'], 'google/gemini-3.5-flash': [1048576, 65536, 'ipr'], 'x-ai/grok-4.3': [1000000, 30000, 'ipr'],
  'nvidia/nemotron-3-nano-omni-30b-a3b-reasoning:free': [256000, 65536, 'ir'], 'openai/gpt-5.5': [1050000, 128000, 'ipr'], 'xiaomi/mimo-v2.5-pro': [1048576, 131072, 'r'],
  'z-ai/glm-5.1': [204800, 131072, 'r'], 'xiaomi/mimo-v2.5': [1000000, 128000, 'ir'], 'deepseek/deepseek-v4-pro': [1048576, 393216, 'r'], 'anthropic/claude-opus-4.7': [1000000, 128000, 'ipr'],
  'anthropic/claude-opus-4.6': [1000000, 128000, 'ipr'], 'anthropic/claude-sonnet-4.6': [1000000, 128000, 'ipr'], 'moonshotai/kimi-k2.6': [262144, 262144, 'ir'],
  'openai/gpt-5.2': [400000, 128000, 'ipr'], 'openai/gpt-5.3-codex': [400000, 128000, 'ipr'], 'qwen/qwen3.5-flash': [1020000, 1020000, 'ir'], 'qwen/qwen3.6-plus': [1000000, 65536, 'ir'],
  'z-ai/glm-4.6': [202752, 131072, 'r'], 'z-ai/glm-4.7': [202752, 131072, 'r'], 'minimax/minimax-m2.7': [196608, 131072, 'r'], 'stepfun/step-3.5-flash': [256000, 256000, 'r'],
  'xiaomi/mimo-v2-flash': [262144, 131072, 'r'], 'qwen/qwen3.5-9b': [262144, 40960, 'ir'], 'z-ai/glm-5': [204800, 131072, 'r'],
  'z-ai/glm-4.5-air': [131072, 98304, 'r'], 'x-ai/grok-4.1-fast': [2000000, 30000, 'i'], 'qwen/qwen3.5-plus-02-15': [1000000, 65536, 'ir'], 'qwen/qwen3.5-397b-a17b': [262144, 64000, 'ir'],
  'qwen/qwen3.5-35b-a3b': [262144, 81920, 'ir'], 'qwen/qwen3.5-122b-a10b': [262144, 65536, 'ir'], 'qwen/qwen3-coder-next': [262144, 65536, ''], 'z-ai/glm-4.6v': [131072, 32768, 'ir'],
  'openai/gpt-5.4': [1050000, 128000, 'ipr'], 'openai/gpt-4o-mini': [128000, 16384, 'ip'], 'moonshotai/kimi-k2.5': [262144, 262144, 'ir'], 'minimax/minimax-m2.7-highspeed': [204800, 131070, 'r'],
  'mistralai/devstral-2512': [262144, 262144, ''], 'minimax/minimax-m2.5': [65536, 65536, 'r'], 'minimax/minimax-m2.1': [204800, 131072, 'r'], 'google/gemini-3.1-pro-preview': [1048576, 65536, 'ipr'],
  'google/gemini-3-flash-preview': [1048576, 65536, 'ipr'], 'deepseek/deepseek-v3.2': [163840, 65536, 'r'], 'nvidia/nemotron-3-super-120b-a12b': [262144, 16384, 'r'],
};
/* модель из таблицы: точное имя, иначе — без приставок вида «-free», «-hy», «-max», даты в конце; «5-5» = «5.5» */
function known(id) {
  const l = String(id || '').toLowerCase(), dots = l.replace(/(\d)-(\d)(?=$|[-:])/g, '$1.$2');
  const strip = x => [x.replace(/(:free|-free)$/, ''), x.replace(/-(hy|neurospark|highspeed|ultraspeed|max|exp|preview|beta|latest)$/, ''), x.replace(/-\d{4,6}$/, '')];
  for (const x of [l, dots, ...strip(l), ...strip(dots)]) if (KNOWN[x]) return KNOWN[x];
  return null;
}
/* семейство модели — от него зависит, как она думает и какой формат ей родной */
export function family(id) {
  const l = String(id || '').toLowerCase();
  return /claude|^anthropic\//.test(l) ? 'claude' : /^openai\/|(^|\/)(gpt|o\d)(-|$)/.test(l) ? 'gpt' : /gemini|^google\//.test(l) ? 'gemini'
    : /deepseek/.test(l) ? 'deepseek' : /glm|^z-ai\//.test(l) ? 'glm' : /kimi|moonshot/.test(l) ? 'kimi' : /qwen/.test(l) ? 'qwen'
    : /minimax/.test(l) ? 'minimax' : /grok|^x-ai\//.test(l) ? 'grok' : /mimo|xiaomi/.test(l) ? 'mimo' : 'other';
}
/* в каком порядке пробовать форматы: родной для семейства — первым, дальше — что ещё умеет модель */
export function protosOf(id, eps) {
  const have = [...new Set((eps || []).map(e => EP[e]).filter(Boolean))], f = family(id);
  const pref = f === 'claude' ? ['messages', 'chat', 'responses'] : f === 'gpt' ? ['responses', 'chat'] : f === 'gemini' ? ['gemini', 'chat'] : ['chat', 'responses', 'messages', 'gemini'];
  if (!have.length) return [pref[0]];
  const out = pref.filter(p => have.includes(p));
  for (const p of have) if (!out.includes(p)) out.push(p);
  return out;
}
/* как модель думает: уровни (none — «без размышления»), думает ли всегда (must), как выключить в Chat Completions
   (off: thinking — { type: enabled | disabled }, enable_thinking — true | false) и поле размышлений в истории (rf) */
function thinking(id, k) {
  const l = String(id || '').toLowerCase(), f = family(id), r = k ? k[2].includes('r') : null;
  let think = r ?? true, efforts = [], must = false, off = '', rf = '';
  if (f === 'claude') { think = true; efforts = ['low', 'medium', 'high', 'xhigh', 'max']; }
  else if (f === 'gpt') {
    if (/(^|\/)gpt-(3|4)/.test(l)) think = false;
    else if (/gpt-oss/.test(l)) { think = must = true; efforts = ['low', 'medium', 'high']; }
    else if (/-pro($|-)/.test(l)) { think = must = true; efforts = ['medium', 'high', 'xhigh']; }
    else if (/codex/.test(l)) { think = must = true; efforts = ['low', 'medium', 'high', 'xhigh']; }
    else { think = true; efforts = ['none', 'low', 'medium', 'high', 'xhigh']; }
  } else if (f === 'gemini') { think = must = true; efforts = /pro/.test(l) ? ['low', 'medium', 'high'] : ['minimal', 'low', 'medium', 'high']; }
  else if (f === 'deepseek') { think = true; off = 'thinking'; rf = 'reasoning_content'; if (/v4/.test(l)) efforts = ['low', 'high', 'max']; }
  else if (f === 'glm' || f === 'kimi') { if (think) { off = 'thinking'; rf = 'reasoning_content'; } }
  else if (f === 'qwen') { if (think) { off = 'enable_thinking'; rf = 'reasoning_content'; } }
  else if (f === 'mimo') { if (think) { must = true; rf = 'reasoning_content'; } }
  else must = !!think;
  return { think, efforts, must: think && must, off, rf };
}
/* имя для экрана: «anthropic/claude-sonnet-5.5» → «Claude Sonnet 5.5» */
const WORD = { gpt: 'GPT', glm: 'GLM', oss: 'OSS', deepseek: 'DeepSeek', minimax: 'MiniMax', mimo: 'MiMo', vl: 'VL', ai: 'AI', hy: 'HY', hy3: 'HY3', hy4: 'HY4', flashx: 'FlashX' };
export function nameOf(id) {
  const tail = String(id || '').split('/').pop().replace(/:free$/i, '-free').replace(/(\d)-(\d)(?=-|$)/g, '$1.$2');
  return tail.split('-').filter(Boolean).map(w => WORD[w.toLowerCase()] || (/^[a-z]\d/i.test(w) && !/^(o|m)\d$/i.test(w) ? w.toUpperCase() : w[0].toUpperCase() + w.slice(1))).join(' ').slice(0, 80);
}

/* компания — для группы в окне выбора модели: по приставке id, у моделей без неё — по семейству */
const VENDOR = { anthropic: 'Anthropic', openai: 'OpenAI', google: 'Google', deepseek: 'DeepSeek', 'z-ai': 'Z.ai (GLM)', moonshotai: 'Moonshot (Kimi)', qwen: 'Qwen', minimax: 'MiniMax',
  'x-ai': 'xAI (Grok)', xiaomi: 'Xiaomi (MiMo)', meta: 'Meta', mistralai: 'Mistral', nvidia: 'NVIDIA', tencent: 'Tencent', stepfun: 'StepFun', sakana: 'Sakana', amazon: 'Amazon', 'bytedance-seed': 'ByteDance' };
export function vendorOf(id) {
  const l = String(id || '').toLowerCase(), k = l.includes('/') ? l.split('/')[0] : '';
  if (k) return VENDOR[k] || k[0].toUpperCase() + k.slice(1);
  const f = family(l);
  return f === 'minimax' ? 'MiniMax' : f === 'qwen' ? 'Qwen' : /^seed-/.test(l) ? 'ByteDance' : f === 'deepseek' ? 'DeepSeek' : f === 'glm' ? 'Z.ai (GLM)' : 'Другие';
}

/* ---------- цены (New API: ratio 1 = $2 за 1M входа; ответ = вход × completion_ratio; кэш — доля входа) ----------
   { in, out, cache?, cw? } — $ за 1M токенов (cache — чтение из кэша, cw — запись в кэш) или { req } — $ за запрос */
export function priceOf(r, gr = 1) {
  if (!isObj(r)) return null;
  if (+r.quota_type === 1) { const v = num(r.model_price); return v === null ? null : { req: r6(v * gr) }; }
  const mr = num(r.model_ratio); if (mr === null) return null;
  const i = mr * 2 * gr, cr = num(r.completion_ratio), c = num(r.cache_ratio), w = num(r.create_cache_ratio);
  return { in: r6(i), out: r6(i * (cr === null ? 1 : cr)), ...(c !== null ? { cache: r6(i * c) } : {}), ...(w !== null ? { cw: r6(i * w) } : {}) };
}
/* многоуровневые цены (по длине запроса): { input|output|cache_read|cache_write: [{ min, max, p }] } */
function tiersOf(t, gr = 1) {
  if (!isObj(t)) return null;
  const out = {};
  for (const k of ['input', 'output', 'cache_read', 'cache_write']) {
    const a = (Array.isArray(t[k]) ? t[k] : []).map(x => ({ min: num(x?.minTokens) || 0, max: num(x?.maxTokens), p: num(x?.pricePerUnit) })).filter(x => x.p !== null).map(x => ({ ...x, p: r6(x.p * gr) }));
    if (a.length) out[k] = a.sort((x, y) => x.min - y.min);
  }
  return Object.keys(out).length ? out : null;
}
/* цена для запроса такой длины: уровень по входным токенам, иначе — обычная */
export function priceAt(info, inTok = 0) {
  const p = info?.price; if (!p) return null;
  const T = info.tiers; if (!T) return p;
  const at = k => { const a = T[k]; if (!a) return null; const t = a.find(x => inTok >= x.min && (x.max === null || inTok < x.max)) || a.at(-1); return t ? t.p : null; };
  const i = at('input'), o = at('output'), c = at('cache_read'), w = at('cache_write');
  return { ...p, ...(i !== null ? { in: i } : {}), ...(o !== null ? { out: o } : {}), ...(c !== null ? { cache: c } : {}), ...(w !== null ? { cw: w } : {}) };
}
/* стоимость шага в долларах по точным токенам ответа: tok = { in (весь вход, с кэшем), out, hit, cw };
   saved — сколько сэкономило чтение из кэша (против цены обычного входа) */
export function costOf(info, tok) {
  if (!info?.price || !tok) return null;
  if (info.price.req != null) return { usd: info.price.req, saved: 0 };
  const p = priceAt(info, tok.in), inn = Math.max(0, +tok.in || 0);
  const hit = Math.min(Math.max(0, +tok.hit || 0), inn), cw = Math.min(Math.max(0, +tok.cw || 0), inn - hit), plain = inn - hit - cw;
  const pc = p.cache ?? p.in, pw = p.cw ?? p.in;
  return { usd: (plain * p.in + hit * pc + cw * pw + Math.max(0, +tok.out || 0) * p.out) / 1e6, saved: Math.max(0, hit * (p.in - pc)) / 1e6 };
}

/* ---------- открытые данные TokenRouter: цены и форматы (/api/pricing), единица счёта (/api/status) — час в памяти ---------- */
let PUB = null;
const EMPTY = { at: 0, rows: new Map(), order: new Map(), tiers: new Map(), qpu: 500000, gr: 1 };
export async function pub(force = false) {
  if (PUB && !force && Date.now() - PUB.at < 3600e3) return PUB;
  const [p, s] = await Promise.all([call('GET', '/api/pricing').catch(() => null), PUB?.qpu && !force ? null : call('GET', '/api/status').catch(() => null)]);
  if (!p?.ok || !Array.isArray(p.j?.data)) return PUB || EMPTY;
  const gr = num(p.j.group_ratio?.default) || 1, rows = new Map(), order = new Map(), tiers = new Map();
  p.j.data.forEach((r, i) => { const id = str(r?.model_name); if (id) { rows.set(id.toLowerCase(), r); order.set(id.toLowerCase(), i); } });
  for (const [k, v] of Object.entries(isObj(p.j.tiered_pricing) ? p.j.tiered_pricing : {})) { const t = tiersOf(v, gr); if (t) tiers.set(k.replace(/^["'\s]+|["'\s]+$/g, '').toLowerCase(), t); }
  const qpu = num(s?.j?.data?.quota_per_unit) || PUB?.qpu || 500000;
  return PUB = { at: Date.now(), rows, order, tiers, qpu, gr };
}

/* модель → что о ней знаем. m — строка /v1/models (id, supported_endpoint_types, иногда context_length…), r — из цен */
export function toInfo(m, P = PUB || EMPTY) {
  const id = str(m?.id), l = id.toLowerCase(), r = P.rows.get(l) || null, k = known(id);
  const eps = (Array.isArray(m?.supported_endpoint_types) && m.supported_endpoint_types.length ? m.supported_endpoint_types : Array.isArray(r?.supported_endpoint_types) ? r.supported_endpoint_types : []).map(String);
  const protos = protosOf(id, eps), th = thinking(id, k), f = family(id);
  const ctx = num(m?.context_length) || num(m?.context_window) || num(m?.max_context_length) || (k ? k[0] : 0);
  const out = num(m?.max_output_tokens) || num(m?.max_completion_tokens) || (k ? k[1] : 0);
  /* картинки: таблица, иначе — семейства, которые точно видят (Claude, GPT-5+, Gemini); PDF — только в родных форматах */
  const img = k ? k[2].includes('i') : f === 'claude' || f === 'gemini' || (f === 'gpt' && th.think);
  const pdf = k ? k[2].includes('p') : f === 'claude' || f === 'gemini';
  const price = priceOf(r, P.gr), tiers = P.tiers.get(l) || null;
  const claude = f === 'claude', adaptive = claude && !/claude-(3|(opus|sonnet|haiku)-4[.-][0-5](\b|$))/.test(l);
  return {
    id, raw: id, name: nameOf(id), vendor: l.includes('/') ? l.split('/')[0] : '', by: vendorOf(id), proto: protos[0], protos, eps,
    img, pdf, think: th.think, efforts: th.think ? th.efforts : [], must: th.must, off: th.off, rf: th.rf,
    claude, adaptive, budget: claude && !adaptive, cache: claude, tools: true, ctx: ctx || 0, out: out || 0,
    ...(price ? { price } : {}), ...(tiers ? { tiers } : {}), free: !!price && price.req == null && price.in === 0 && price.out === 0,
    known: !!k,
  };
}
/* годится ли модель агенту: текстовая, в одном из четырёх форматов чата */
export function usable(m, P = PUB || EMPTY) {
  const id = str(m?.id); if (!id || NOT_CHAT.test(id)) return false;
  const r = P.rows.get(id.toLowerCase()), tags = str(r?.tags);
  if (tags && !/\bText\b/i.test(tags)) return false;
  const eps = Array.isArray(m?.supported_endpoint_types) && m.supported_endpoint_types.length ? m.supported_endpoint_types : Array.isArray(r?.supported_endpoint_types) ? r.supported_endpoint_types : null;
  return !eps || eps.some(e => EP[e]);
}

/* каталог: с ключом — /v1/models (что доступно ключу) 10 минут на ключ; без ключа или без связи — открытые цены */
const cats = new Map();
let last = null;
const DEFS = ['anthropic/claude-sonnet-5.5', 'openai/gpt-6.1-sol', 'openai/gpt-6-sol', 'google/gemini-3.8-flash', 'deepseek/deepseek-v4.1-flash'];
export const pickModel = list => (DEFS.map(d => list.find(m => m.id === d)).find(Boolean) || list.find(m => m.claude) || list[0])?.id || DEFS[0];
function build(rows, P) {
  const list = rows.filter(m => usable(m, P)).map(m => toInfo(m, P));
  /* как на сайте: по компаниям, внутри — новые первыми (порядок цен TokenRouter) */
  const ord = m => P.order.get(m.id.toLowerCase()) ?? 1e6;
  const grp = m => m.by === 'Другие' ? '\uffff' : m.by.toLowerCase();
  return list.sort((a, b) => (grp(a) < grp(b) ? -1 : grp(a) > grp(b) ? 1 : 0) || ord(a) - ord(b) || (a.id < b.id ? -1 : 1));
}
export async function models(key, { force = false } = {}) {
  const P = await pub(force).catch(() => PUB || EMPTY);
  const pubList = () => build([...P.rows.values()].map(r => ({ id: str(r.model_name) })), P);
  if (!key) { const out = { at: Date.now(), live: false, list: pubList() }; if (!last) last = out; return out; }
  const c = cats.get(kh(key));
  if (c && !force && Date.now() - c.at < 600e3) return c;
  const r = await call('GET', '/v1/models', { key });
  if (r.status === 401 || r.status === 403) throw fail(r.status, r.j, r.t, '', r.h);
  if (!r.ok || !Array.isArray(r.j?.data)) {
    /* каталог по ключу не ответил — открытые цены (если и их нет — ошибка) */
    if (P.rows.size) { const out = { at: Date.now(), live: false, list: pubList() }; if (!last?.live) last = out; return out; }
    throw fail(r.status || 502, r.j, r.t, '', r.h);
  }
  const out = { at: Date.now(), live: true, list: build(r.j.data.filter(isObj), P) };
  cats.set(kh(key), out); if (cats.size > 50) cats.delete(cats.keys().next().value);
  last = out;
  return out;
}
/* что знаем о модели: из последнего каталога, иначе из цен, иначе — догадка по имени */
export function modelInfo(id) {
  id = str(id); if (!id) return null;
  const f = (last?.list || []).find(m => m.id === id);
  if (f) return f;
  const r = (PUB || EMPTY).rows.get(id.toLowerCase());
  return toInfo({ id, ...(r ? { supported_endpoint_types: r.supported_endpoint_types } : {}) });
}
/* модель из живого каталога ключа (не догадка) */
export const catInfo = id => (last?.live ? last.list : []).find(m => m.id === id) || null;

/* ---------- ключ: сколько им потрачено и сколько на нём осталось (/api/usage/token) ----------
   Суммы — в долларах (единица счёта TokenRouter — quota_per_unit на $1). left = null — у ключа нет своего лимита */
const USE = new Map();
export async function keyUsage(key) {
  const r = await call('GET', '/api/usage/token', { key, signal: AbortSignal.timeout(15000) }).catch(() => null);
  if (!r) return null;
  const d = r.j?.data;
  if (r.status === 401 || r.status === 403 || (r.j?.success === false && /invalid token|无效|令牌|unauthori[sz]ed|expired|disabled/i.test(str(r.j?.message)))) return { auth: true, msg: str(r.j?.message).slice(0, 200) };
  if (!r.ok || !isObj(d)) return null;
  const q = (PUB || EMPTY).qpu || 500000, unl = d.unlimited_quota === true;
  const u = { name: str(d.name).slice(0, 60), unlimited: unl, used: r6((num(d.total_used) || 0) / q), left: unl ? null : r6(Math.max(0, (num(d.total_available) || 0) / q)),
    exp: num(d.expires_at) > 0 ? num(d.expires_at) * 1000 : 0, at: Date.now() };
  USE.set(kh(key), u); if (USE.size > 50) USE.delete(USE.keys().next().value);
  return u;
}
export const usageOf = key => key ? USE.get(kh(key)) || null : null;
/* после шага — освежить (не чаще раза в минуту, в фоне) */
const touched = new Map();
export function touchUsage(key) {
  if (!key || Date.now() - (touched.get(kh(key)) || 0) < 60e3) return;
  touched.set(kh(key), Date.now()); if (touched.size > 50) touched.delete(touched.keys().next().value);
  keyUsage(key).catch(() => {});
}

/* проверка в настройках: ключ принят, модели (с умениями и ценой), сколько потрачено ключом и сколько на нём осталось */
export async function check(key, { force = true } = {}) {
  const pack = (c, extra = {}) => ({ models: c.list.map(m => m.id), info: c.list, def: pickModel(c.list), live: c.live, efforts: EFFORTS, ...extra });
  if (!key) return pack(await models('', { force }), { needKey: true });
  const [c, u] = await Promise.all([models(key, { force }), keyUsage(key)]);
  if (u?.auth) throw E('TokenRouter не принял этот API-ключ' + (u.msg ? ' (' + u.msg + ')' : '') + '. ' + KEYWHERE, { status: 401, auth: true });
  return pack(c, u ? { usage: u } : {});
}

/* ====================================================================================================
   Ошибки TokenRouter → по-человечески
   ==================================================================================================== */
/* Форматы: {error:{message,type,code}} (OpenAI), {type:"error",error:{type,message}} (Messages), {error:{code,status,
   message}} (Gemini), {success:false,message} (служебные пути). В сообщении шлюза — «(request id: …)»: человеку он ни к
   чему, но в подробностях остаётся — по нему поддержка TokenRouter найдёт запрос */
function errOf(j, t) {
  const x = Array.isArray(j) ? j[0] : j, e = x?.error, eo = isObj(e) ? e : {};
  const full = str(eo.message || (typeof e === 'string' ? e : '') || x?.message || x?.detail || (!x ? String(t || '').replace(/\s+/g, ' ').slice(0, 300) : ''));
  const id = /\(request id: ([\w-]+)\)/i.exec(full)?.[1] || '';
  const msg = full.replace(/\s*\(request id: [\w-]+\)\s*/i, ' ').trim();
  return { type: str(eo.type || eo.status || x?.type), code: str(eo.code), msg: msg.slice(0, 600), id, all: [eo.type, eo.status, eo.code, msg, String(t || '').slice(0, 1500)].join(' ') };
}
const nameFor = info => (typeof info === 'string' ? info : info?.id) || '';
export function fail(status, j, t, info, hdrs) {
  const g = errOf(j, t), all = g.all, model = nameFor(info), who = model ? '«' + model + '»' : '';
  const rqid = g.id || hdrs?.get?.('x-tokenrouter-request-id') || '';
  const o = { status, detail: ('HTTP ' + status + ' ' + (g.code || g.type ? (g.code || g.type) + ': ' : '') + g.msg + (rqid ? ' (request id: ' + rqid + ')' : '')).trim().slice(0, 400) };
  const ra = +hdrs?.get?.('retry-after'), waitMs = ra > 0 && ra <= 120 ? ra * 1000 : 0;
  const tail = g.msg ? ' (TokenRouter: ' + g.msg.slice(0, 200) + ')' : '';
  /* ключ: истёк, выключен, кончился его собственный лимит — разные причины и разные действия */
  if (/令牌已过期|token (has )?expired|key (has )?expired|expired token/i.test(all)) return E('Срок действия API-ключа TokenRouter истёк. Продли его или создай новый в консоли tokenrouter.com → API Keys.', { ...o, auth: true });
  if (/令牌额度已用尽|token quota (is )?(exhausted|used up)|TokenStatusExhausted|token (remain )?quota is not enough|令牌额度不足/i.test(all))
    return E('У API-ключа TokenRouter кончился его лимит расходов. Подними лимит ключа (или сними его) в консоли tokenrouter.com → API Keys.', { ...o, quota: true });
  if (/令牌状态不可用|已被禁用|token (is )?(disabled|not (enabled|available))|key (is |has been )?disabled|user (has been )?banned|用户已被封禁/i.test(all)) return E('Этот API-ключ TokenRouter выключен (или аккаунт заблокирован). Включи ключ в консоли tokenrouter.com → API Keys.', { ...o, auth: true });
  if (status === 401 || /invalid token|无效的令牌|invalid[_ ]api[_ ]key|authentication_error|incorrect api key|No Authorization|^\s*Unauthorized/i.test(all)) return E('TokenRouter не принял API-ключ. ' + KEYWHERE, { ...o, auth: true });
  /* деньги: баланс кончился, или не хватает на резерв под потолок ответа (pre) */
  if (status === 402 || /insufficient_user_quota|user quota is not enough|用户额度不足|余额不足|insufficient[_ ](balance|funds|quota|credit)|pre_consume|预扣费|not enough (balance|credit|quota)|balance (is )?(too )?low/i.test(all))
    return E('На балансе TokenRouter не хватает денег для модели ' + (who || 'этой модели') + '. Пополни баланс в консоли tokenrouter.com → Balance или выбери модель подешевле (есть и бесплатные — с «free» в названии).', { ...o, credits: true, pre: /pre_consume|预扣费/i.test(all) || !/insufficient_user_quota|用户额度不足/i.test(all) });
  if (/无权访问|not allowed to (use|access)|no (access|permission) (to|for) (the )?model|model .{0,60}(not allowed|forbidden)|model_limits|不允许使用/i.test(all))
    return E('Этому API-ключу TokenRouter не разрешена модель ' + (who || '') + '. Разреши её ключу в консоли tokenrouter.com → API Keys или выбери другую модель.', { ...o, model: true });
  if (/sensitive_words|敏感词|content (policy|filter)|safety system/i.test(all)) return E('TokenRouter или поставщик модели отклонил запрос фильтром содержимого' + tail + '. Переформулируй просьбу или выбери другую модель.', o);
  /* длинная переписка — ужать и повторить */
  if (/prompt is too long|context.{0,20}(length|window)|maximum context|too many (input )?tokens|input token count|exceeds? the (maximum|context)|request (entity )?(is )?too large|input is too long/i.test(all) || status === 413) return E('Разговор не помещается в модель — начни новый чат.', { ...o, long: true });
  if (status === 400 && /signature|encrypted_content|redacted_thinking|thinking block|expected `?thinking|reasoning_content|reasoning item|thought_?signature/i.test(all)) return E('Модель не приняла размышления из прошлых шагов.', { ...o, sig: true });
  const bad = /tools?\.(\d+)|tools\[(\d+)\]|function_declarations\[(\d+)\]/i.exec(all);
  if (status === 400 && (bad || /input_schema|(parameters|schema)[^.]{0,80}(invalid|unknown|not supported|must|should)|invalid (function|tool)/i.test(all)))
    return E('Модель не приняла описание одного из инструментов. Выключи лишние инструменты MCP в настройках → Инструменты или начни новый чат.', { ...o, badTool: bad ? +(bad[1] ?? bad[2] ?? bad[3]) : -1 });
  if ((status === 400 || status === 422) && /max_(completion_)?tokens|max_output_tokens|maxOutputTokens|output tokens? (limit|must|cannot|exceed)/i.test(all)) return E('Модель не приняла потолок ответа.', { ...o, cap: true });
  if ((status === 400 || status === 422) && /thinking|budget_tokens|output_config|reasoning[._]?effort|reasoning\.(effort|summary)|\breasoning\b|effort|include|thinking_?(config|level|budget)|include_?thoughts|stream_options|enable_thinking|prompt_cache_key|unknown (field|parameter)|unrecognized|extra (fields|inputs) not permitted/i.test(all)) return E('Модель не приняла настройку размышления.', { ...o, extra: true });
  /* формат (путь) не поддержан для этой модели — попробуем другой из её набора */
  if ((status === 404 && /^not found\.?$/i.test(g.msg)) || /(endpoint|path|route|url|api).{0,30}not (found|supported)|not supported (endpoint|api|for this (endpoint|api))|unsupported (endpoint|api|path)|does not support (this )?(endpoint|api|the \w+ api)|invalid (url|path)|not implemented|convert.{0,40}not (supported|implemented)/i.test(all))
    return E('TokenRouter не принимает модель ' + who + ' в этом формате' + tail + '.', { ...o, endpoint: true, model: true });
  /* у шлюза сейчас нет поставщика для модели (каналы заняты или выключены) — повторить разок, потом выбрать другую */
  if (/无可用渠道|no available channel|get_channel_failed|channel.{0,20}(not found|unavailable|disabled)|model_price_error|模型价格|price.{0,20}not (set|configured)/i.test(all))
    return E('У TokenRouter сейчас нет доступного поставщика для модели ' + who + '. Повтори чуть позже или выбери другую модель в настройках → Модель.', { ...o, chan: true, model: true, retry: true, wait: true, why: 'нет свободного поставщика для модели ' + who });
  if (status === 404 || /model_not_found|model[\s\S]{0,40}not (found|supported|available|exist)|unknown model|does not exist|invalid model/i.test(all))
    return E('TokenRouter не знает модель ' + who + tail + '. Выбери модель из списка в настройках → Модель.', { ...o, model: true });
  if (status === 429 || status === 529 || /rate.?limit|too many requests|concurren|overloaded|capacity|请求数限制|并发/i.test(all))
    return E('TokenRouter: слишком много запросов одновременно или модель перегружена. Сколько запросов можно делать одновременно, у TokenRouter зависит от баланса (до $10 — 5).', { ...o, retry: true, ...(waitMs ? { waitMs } : { wait: true }), why: 'слишком много запросов или модель ' + who + ' перегружена (HTTP ' + status + ')' });
  if (status === 403) return E('TokenRouter не пустил запрос' + tail + '. Проверь ключ и его права в консоли tokenrouter.com → API Keys.', o);
  /* 5xx: у шлюза или у поставщика модели сбой (bad_response_status_code — поставщик за шлюзом ответил ошибкой, «Service
     temporarily unavailable» — он перегружен или на обслуживании). Это проходит само — ждём и повторяем */
  if (status >= 500) {
    const up = /bad_response_status_code|temporarily unavailable|upstream|do_request_failed|上游|overload|busy/i.test(all);
    return E((up ? 'Поставщик модели ' + who + ' за TokenRouter временно недоступен' : 'TokenRouter сейчас не отвечает') + ' (HTTP ' + status + ')' + tail + '.',
      { ...o, retry: true, wait: true, ...(waitMs ? { waitMs } : {}), why: (up ? 'поставщик модели ' + who + ' временно недоступен' : 'TokenRouter не отвечает') + ' (HTTP ' + status + ')' });
  }
  if (status === 400) return E('TokenRouter не принял запрос' + tail + '.', o);
  return E('TokenRouter: ' + (g.msg || g.type || 'HTTP ' + status), o);
}

/* ====================================================================================================
   Запрос к модели
   ==================================================================================================== */
/* потолок ответа: шлюз резервирует оплату под него заранее — не больше, чем нужно; small — когда резерв не прошёл */
function capOf(info, proto, on, small) {
  const def = proto === 'gemini' ? 65536 : 32000, top = small ? 8192 : on ? 64000 : 32000;
  return Math.min(info.out || def, top);
}
/* сессия для кэша промпта: стабильная на чат, не раскрывает ни пользователя, ни чат */
const cacheKey = conv => 'pc-' + crypto.createHash('sha256').update('pc-tokenrouter\0' + String(conv || rid(8))).digest('hex').slice(0, 32);
/* формат, который сработал у модели после отказа родного (запоминаем, чтобы не спотыкаться на каждом шаге) */
const FIX = new Map();

/* один ответ модели: { text, calls, used, use, cache, think, rs, finish, usd, saved } — как у остальных провайдеров.
   rs — размышления, которые агент хранит у ответа и возвращает в следующих шагах той же модели (oc — Chat Completions,
   Messages, Responses; ag — Gemini). Ужимает переписку, если не влезла; временные сбои повторяет сам (пока
   пользователь ничего не увидел). Ключ не принят — ошибка с auth */
/* временные сбои (5xx, нет свободного поставщика, 429, обрыв связи) — терпеливо: паузы растут, всего около 5 минут.
   Короткий вопрос (название чата) — не дольше пары попыток */
export const WAITS = [3000, 6000, 10000, 15000, 20000, 30000, 45000, 60000, 60000, 60000];
/* та же модель под другим id (версия с датой, -free, -highspeed…) — её можно предложить, если эта не отвечает */
const baseId = id => String(id || '').toLowerCase().replace(/(\d)-(\d)(?=$|[-:])/g, '$1.$2').replace(/(:free|-free)$/, '').replace(/-(hy|neurospark|highspeed|ultraspeed|exp|preview|beta|latest)$/, '').replace(/-\d{4,6}$/, '');
export const twinsOf = id => { const b = baseId(id); return (last?.list || []).filter(m => m.id !== id && baseId(m.id) === b).map(m => m.id); };
export async function turn({ key, model, sys = '', tools = [], msgs = [], think, effort, conv, signal, onText, onNote, patient = true }) {
  if (!last?.live || !last.list.some(m => m.id === model)) await models(key).catch(() => {});
  const info0 = modelInfo(model);
  const order = FIX.has(model) ? [FIX.get(model), ...info0.protos.filter(p => p !== FIX.get(model))] : info0.protos;
  let pi = 0, shrink = 0, extra = true, sigs = true, noCap = false, small = false, tries = 0, wasted = 0, fixes = 0, waited = 0;
  for (;;) {
    const proto = order[pi], pl = OC.plan(info0, think, effort);
    const cap = capOf(info0, proto, pl.on, small);
    /* в Chat Completions PDF не шлём (файл лежит в inbox/ — агент прочтёт его сам) */
    const info = { ...info0, proto, out: cap, pdf: info0.pdf && proto !== 'chat' };
    const { names, defs } = OC.toolDefs(tools);
    const h = { 'Content-Type': 'application/json', Accept: 'text/event-stream', Authorization: 'Bearer ' + key, 'User-Agent': OC.userAgent() };
    let url, body, gfix = null, gnames = null;
    if (proto === 'gemini') {
      const g = OC.buildGemini({ sys, msgs, info, tools, pl, sigs, extra, shrink });
      body = g.body; gfix = g.fixes; gnames = g.names;
      url = ORIGIN() + '/v1beta/models/' + info.raw.split('/').map(encodeURIComponent).join('/') + ':streamGenerateContent?alt=sse';
    } else {
      const { turns, loop } = OC.turnsOf(msgs, { shrink });
      if (proto === 'messages') {
        const b = OC.buildMessages({ sys, turns, loop, info, defs, pl, sigs, extra });
        body = b.body; url = ORIGIN() + '/v1/messages'; h['anthropic-version'] = '2023-06-01';
        if (b.beta) h['anthropic-beta'] = b.beta;
      } else if (proto === 'responses') {
        body = OC.buildResponses({ sys, turns, loop, info, defs, pl, sigs, extra }); url = ORIGIN() + '/v1/responses';
        /* кэш промпта OpenAI: запросы одного чата — к одной машине, где лежит его кэш */
        if (extra && info.vendor === 'openai') body.prompt_cache_key = cacheKey(conv);
      } else {
        body = OC.buildChat({ sys, turns, loop, info, defs, pl, sigs, extra }); url = ORIGIN() + '/v1/chat/completions';
        if (extra) {
          /* размышление DeepSeek, GLM, Kimi — thinking { type }, Qwen — enable_thinking: включено или нет */
          if (info.off === 'thinking') body.thinking = { type: pl.on ? 'enabled' : 'disabled' };
          else if (info.off === 'enable_thinking') body.enable_thinking = !!pl.on;
        }
        /* потолок ответа: у GPT — max_completion_tokens (max_tokens новые GPT не принимают), у остальных — max_tokens */
        if (!noCap) body[info.vendor === 'openai' ? 'max_completion_tokens' : 'max_tokens'] = cap;
      }
    }
    /* тишина дольше настройки — связь оборвалась */
    const idle = new AbortController();
    let it = idleMs() ? setTimeout(() => idle.abort(), idleMs()) : null;
    const poke = () => { clearTimeout(it); if (idleMs()) it = setTimeout(() => idle.abort(), idleMs()); };
    const sig = signal ? AbortSignal.any([signal, idle.signal]) : idle.signal;
    let streamed = false;
    const emit = d => { streamed = true; onText?.(d); };
    const F = (st, j, t) => fail(st, j, t, info);
    try {
      const r = await apiFetch(url, { method: 'POST', headers: h, body: JSON.stringify(body), signal: sig });
      if (!r.ok) { const t = await r.text().catch(() => ''); throw fail(r.status, jparse(t), t, info, r.headers); }
      let res;
      if (proto === 'gemini') {
        const g = await AG.readStream(r, { poke, onText: emit, fail: F });
        if (!g.text.trim() && !g.calls.length && /MALFORMED_FUNCTION_CALL/.test(g.finish) && wasted++ < 2) continue;
        if (!g.text.trim() && !g.calls.length && /SAFETY|PROHIBITED|BLOCKLIST|SPII|RECITATION/.test(g.finish)) throw E('Google остановил ответ своим фильтром (' + g.finish + '). Переформулируй просьбу или выбери другую модель.', { detail: 'finishReason: ' + g.finish });
        const ag = { ...(g.tsig ? { ts: g.tsig } : {}), ...(g.calls.some(c => c.sig) ? { cs: Object.fromEntries(g.calls.filter(c => c.sig).map(c => [c.id, c.sig])) } : {}) };
        res = { text: g.text, think: g.think, finish: g.finish, used: g.used, cache: g.cache, tok: g.tok, rs: Object.keys(ag).length ? { ag } : null,
          calls: g.calls.filter(c => c.name).map(c => { const a = AG.fixArgs(c.args, gfix.get(c.name)); if (isObj(a)) delete a._placeholder; return { id: c.id, name: gnames.get(c.name) || c.name, args: a ?? {} }; }) };
      } else {
        const rd = proto === 'messages' ? OC.readMessages : proto === 'responses' ? OC.readResponses : OC.readChat;
        res = await rd(r, { poke, onText: emit, fail: F });
        res.calls = res.calls.map(c => ({ ...c, name: names.get(c.name) || c.name }));
      }
      const empty = !res.text.trim() && !res.calls.length;
      /* пустой ответ (бывает при перегрузке) — ещё раз, один */
      if (empty && !wasted++) continue;
      if (empty) throw E('TokenRouter вернул пустой ответ' + (/length|max_tokens|MAX_TOKENS|max_output_tokens/.test(res.finish) ? ': модель потратила весь ответ на размышления — выбери глубину пониже' : '') + '. Нажми «Повторить» или выбери другую модель.', { detail: res.finish ? 'finish: ' + res.finish : '' });
      if (pi > 0) FIX.set(model, proto);
      touchUsage(key);
      const calls = res.calls.map(c => ({ id: c.id, type: 'function', function: { name: c.name, arguments: JSON.stringify(c.args ?? {}) } }));
      const t = res.tok, cost = costOf(info0, t);
      return { text: res.text, calls, used: t ? t.in + t.out : res.used || 0, ...(t ? { use: { in: t.in, out: t.out, rs: t.rs || 0, hit: t.hit || 0, ck: res.cache ? 1 : 0 } } : {}),
        ...(res.cache ? { cache: res.cache } : {}), ...(res.think?.trim() ? { think: res.think.trim() } : {}), ...(res.rs ? { rs: res.rs } : {}), ...(res.finish ? { finish: res.finish } : {}),
        ...(cost ? { usd: cost.usd, saved: cost.saved } : {}) };
    } catch (e) {
      if (signal?.aborted) throw e;
      /* пока пользователь ничего не увидел, можно поправить запрос и повторить */
      if (!streamed) {
        if (e.endpoint && pi < order.length - 1) { pi++; continue; }
        if (e.long && shrink < 3) { shrink++; continue; }
        if (e.sig && sigs) { sigs = false; continue; }
        if (e.cap && !noCap && proto === 'chat') { noCap = true; continue; }
        if (e.cap && !small && proto !== 'chat') { small = true; continue; }
        if (e.extra && extra) { extra = false; continue; }
        /* не хватило на резерв под потолок ответа — с потолком поменьше (сам ответ обычно короче) */
        if (e.credits && e.pre && !small && cap > 8192) { small = true; continue; }
        /* схема инструмента не принята: упрощаем её (как у OpenCode) и запоминаем */
        if (e.badTool !== undefined && fixes < 8) {
          const sent = (tools || []).filter(t => (t.function || t)?.name), bad = e.badTool >= 0 ? [sent[e.badTool]].filter(Boolean) : fixes ? [] : sent;
          const up = bad.filter(t => (OC.PLAIN.get(OC.plainKey(t)) || 0) < 2);
          if (up.length) {
            if (OC.PLAIN.size > 500) OC.PLAIN.clear();
            for (const t of up) { OC.PLAIN.set(OC.plainKey(t), (OC.PLAIN.get(OC.plainKey(t)) || 0) + 1); console.warn('tokenrouter: схема инструмента ' + (t.function || t).name + ' не принята — упрощаю: ' + e.detail); }
            fixes++; continue;
          }
          if (bad.length === 1) e.human = e.message = 'Модель не приняла описание инструмента «' + (bad[0].function || bad[0]).name + '». Выключи его: настройки → Инструменты.';
        }
      }
      const net = !e.human && (e instanceof TypeError || idle.signal.aborted || e.name === 'AbortError');
      const transient = ((net && !idle.signal.aborted) || e.retry) && !streamed;
      /* «нет свободного поставщика» бывает и навсегда (модель не включена для аккаунта) — его ждём недолго */
      if (transient && tries < (!patient ? 2 : e.chan ? 3 : WAITS.length)) {
        const w = e.waitMs ? Math.min(e.waitMs + 500, 66000) : WAITS[tries];
        const why = e.why || (net ? 'нет связи с TokenRouter' : 'TokenRouter не ответил');
        /* в журнал — не на каждую попытку: в начале и изредка потом, чтобы было видно, что задача жива */
        if (tries === 0) onNote?.('TokenRouter: ' + why + ' — жду и повторяю (до 5 минут). Остановить — «Стоп».');
        else if (tries === 4 || tries === 7) onNote?.('TokenRouter: ' + why + ' — всё ещё жду, попытка ' + (tries + 2) + ' из ' + (WAITS.length + 1) + '.');
        tries++; waited += w;
        await sleep(w, signal);
        if (signal?.aborted) throw signal.reason;
        continue;
      }
      /* ждали долго и не дождались — честно: что случилось, сколько ждали и что можно сделать */
      if (transient && patient && tries) {
        const tw = twinsOf(model).slice(0, 2), min = Math.max(1, Math.round(waited / 60000));
        throw E('TokenRouter: ' + (e.why || (net ? 'нет связи' : 'сбой')) + ' — не прошло за ' + min + ' мин ожидания (' + (tries + 1) + ' попыток). Нажми «Повторить» чуть позже или выбери другую модель в настройках → Модель'
          + (tw.length ? ' (та же модель через другой канал: ' + tw.join(', ') + ')' : '') + '.', { detail: e.detail || (net ? netHuman(e) : ''), retry: false });
      }
      if (net) throw E(idle.signal.aborted ? idleText('TokenRouter') : netHuman(e), { detail: '' });
      throw e;
    } finally { clearTimeout(it); }
  }
}

/* короткий вопрос без инструментов (название чата): та же модель, без размышления */
export async function ask({ key, model, prompt, signal }) {
  const r = await turn({ key, model, think: false, effort: '', msgs: [{ role: 'user', content: prompt }], conv: 'title:' + rid(6), signal, patient: false });
  return r.text;
}
