/* Провайдер OpenCode (opencode.ai): модели OpenCode Zen и подписки OpenCode Go по твоему аккаунту OpenCode — тем же
   входом и тем же API, что у самого OpenCode, без сторонних шлюзов (включён прокси в настройках → Сервер — запросы идут
   через него).

   Вход — как у OpenCode («OpenCode account»): сервер просит у консоли OpenCode код устройства (auth/device/code,
   client_id opencode-cli), приложение открывает страницу подтверждения opencode.ai/console/device окошком в ТВОЁМ
   браузере — там входишь как обычно (GitHub, Google, почта), сверяешь код и нажимаешь «Подтвердить». Ничего не нужно ни
   копировать, ни вставлять: наш сервер сам спрашивает консоль «готово?» (auth/device/token) и получает доступ. Дальше —
   чей аккаунт (api/user) и рабочее пространство (api/orgs; если их несколько — то, что выбрал при подтверждении).
   Доступ обновляется сам по refresh-токену (он лежит на сервере зашифрованным, store.seal; OpenCode выдаёт новый при
   каждом обновлении — сохраняем и его). «Ключ вручную» — API-ключ OpenCode (sk-…, opencode.ai → API Keys).

   Модели — живой каталог самого OpenCode (inference/openai/v1/models и для Go — inference/go/openai/v1/models): у
   каждой модели сказано, по какому API её звать, что она видит (картинки, PDF), как думает (уровни, бюджет), контекст и
   цена. Модели подписки Go — с приставкой «go/» (go/glm-5.3): у них свой адрес и свои лимиты (5 часов, неделя, месяц —
   в карточке). Бесплатные модели Zen помечены «бесплатно».

   Запрос — родным для модели API, как делает сам OpenCode:
     • chat-completions (OpenAI-совместимый) — DeepSeek, GLM, Kimi, MiniMax, бесплатные; размышления (reasoning_content)
       возвращаются той же модели между шагами — иначе думающие модели теряют нить (а DeepSeek отвечает 400);
     • messages (Anthropic) — Claude, Qwen: размышления с подписями возвращаются в цепочке инструментов, кеш промпта
       (cache_control) — дешевле и быстрее на длинных задачах; глубина — adaptive + effort или бюджет размышления;
     • responses (OpenAI) — GPT, Grok, Muse: reasoning с effort, зашифрованные размышления возвращаются между шагами;
     • generateContent (Gemini) — подписи вызовов (thoughtSignature), thinkingLevel; схема инструментов — как у Antigravity.
   Заголовки — как у OpenCode CLI: его User-Agent (версия — из npm, раз в 6 часов), сессия разговора (x-opencode-session —
   одна на чат: так провайдер держит общее начало переписки в кеше), рабочее пространство (x-opencode-org-id).
   Анонимного «бесплатного доступа без аккаунта» здесь нет — только твой аккаунт или ключ. */
import crypto from 'node:crypto';
import { apiFetch, idleMs, idleText } from './net.js';
import { seal, unseal, rid } from './store.js';
import { cleanSchema, plainSchema, thinkSplit } from './kiro.js';
import * as AG from './antigravity.js';

export const OC_BASE = 'https://opencode.ai';
export const isOpencode = base => {
  const b = String(base || '').trim().replace(/\/+$/, '');
  if (!b) return false;
  try { return /^(www\.)?opencode\.ai$/i.test(new URL(b).hostname); } catch { return false; }
};

/* ---------- адреса (для тестов — переменные окружения) ---------- */
const envUrl = k => String(process.env[k] || '').trim().replace(/\/+$/, '');
const ORIGIN = () => envUrl('PERSONALCOMPUTER_OC_URL') || 'https://opencode.ai';
const CONSOLE = () => envUrl('PERSONALCOMPUTER_OC_CONSOLE_URL') || ORIGIN() + '/console';
const CLIENT_ID = 'opencode-cli';
/* адреса API по умолчанию (если каталог не пришёл): у Go — свои */
const PATHS = { chat: '/openai/v1', responses: '/openai/v1', messages: '/anthropic/v1', gemini: '/google/v1beta' };
export const defBase = (proto, go) => ORIGIN() + '/inference' + (go ? '/go' : '') + (PATHS[proto] || PATHS.chat);
/* адрес из каталога — только на том же сайте: токен не уйдёт на чужой адрес, даже если каталог подменят */
const sameSite = u => { try { const x = new URL(u), o = new URL(ORIGIN()); return x.origin === o.origin; } catch { return false; } };

/* ---------- версия OpenCode ----------
   Запросы идут «от имени» OpenCode CLI. Свежую версию берём там же, откуда его ставят, — из npm (opencode-ai, раз в
   6 часов); своя версия — PERSONALCOMPUTER_OC_VERSION */
/* Свежая версия — из апдейтера самого OpenCode (так же узнаёт её и он сам); npm-пакет opencode-ai —
   заброшенная ветка 1.x (застыла на 1.19.6), настоящий клиент 2.x живёт в @opencode/cli */
const VER_KNOWN = '2.4.5';
const VER_URL = () => envUrl('PERSONALCOMPUTER_OC_VERSION_URL') || 'https://opencode.ai/update/api/latest/cli/npm';
const semver = v => /^\d{1,6}\.\d{1,6}\.\d{1,6}$/.test(String(v || '')) ? String(v) : '';
const cmpv = (a, b) => { const x = a.split('.').map(Number), y = b.split('.').map(Number); for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return x[i] - y[i]; return 0; };
let VER = VER_KNOWN, verAt = 0, verPend = null;
export const appVersion = () => semver(process.env.PERSONALCOMPUTER_OC_VERSION) || VER;
export function version(force) {
  if (semver(process.env.PERSONALCOMPUTER_OC_VERSION)) return Promise.resolve(appVersion());
  if (!force && Date.now() - verAt < 6 * 3600e3) return Promise.resolve(VER);
  return verPend ||= (async () => {
    try {
      const r = await apiFetch(VER_URL(), { headers: { Accept: 'application/json' }, signal: AbortSignal.timeout(8000) });
      /* апдейтер отдаёт {version}, npm — {version} в корне; принимаем оба */
      const j = r.ok ? jparse(await r.text()) : null, v = semver(j?.version);
      if (v) VER = v;
      verAt = Date.now();
    } catch { verAt = Date.now() - 5 * 3600e3; /* сеть подвела — спросим снова через час */ }
    finally { verPend = null; }
    return VER;
  })();
}
export const userAgent = () => 'opencode/latest/' + appVersion() + '/cli';

/* ---------- общее ---------- */
const sleep = (ms, sig) => new Promise(ok => { const t = setTimeout(ok, ms); sig?.addEventListener('abort', () => { clearTimeout(t); ok(); }, { once: true }); });
const jparse = t => { try { return JSON.parse(t); } catch { return null; } };
const isObj = x => !!x && typeof x === 'object' && !Array.isArray(x);
const str = v => v === null || v === undefined ? '' : typeof v === 'string' ? v.trim() : typeof v === 'number' ? String(v) : '';
const num = x => x === null || x === undefined || x === '' || !Number.isFinite(+x) ? null : +x;
const E = (msg, o = {}) => Object.assign(new Error(msg), { human: msg, ...o });
const netHuman = e => 'Не достучался до OpenCode (' + (e?.cause?.code || e?.message || 'сеть') + '). ' + (e?.proxy ? 'Проверь прокси: настройки → Сервер → «Прокси».' : 'Проверь интернет на сервере.');
const AGAIN = 'Войди снова: настройки → Модель → OpenCode → «Войти в OpenCode».';
const okUrl = u => { try { const x = new URL(u); return x.protocol === 'https:' || (x.protocol === 'http:' && /^(localhost|127\.0\.0\.1)$/.test(x.hostname)); } catch { return false; } };
async function call(method, url, { token, org, body, signal, headers } = {}) {
  const h = { Accept: 'application/json', 'User-Agent': userAgent(), ...headers };
  if (body !== undefined) h['Content-Type'] = 'application/json';
  if (token) h.Authorization = 'Bearer ' + token;
  if (org) h['x-org-id'] = org;
  let r;
  try { r = await apiFetch(url, { method, headers: h, ...(body !== undefined ? { body: JSON.stringify(body) } : {}), signal: signal || AbortSignal.timeout(25000) }); }
  catch (e) { throw E(netHuman(e), { status: 502, net: true }); }
  const t = await r.text().catch(() => '');
  return { status: r.status, ok: r.ok, j: jparse(t), t };
}

/* ====================================================================================================
   Вход: код устройства — подтверждаешь на opencode.ai в своём браузере, сервер сам спрашивает «готово?»
   ==================================================================================================== */
const logins = new Map();
const pubLogin = s => s ? { state: s.st, url: s.url, code: s.code, exp: s.exp, msg: s.msg, login: s.login || '' } : { state: 'none' };
export const loginOf = uid => pubLogin(logins.get(uid));
export function loginStop(uid) {
  const s = logins.get(uid);
  if (s) { s.stopped = true; clearTimeout(s.timer); logins.delete(uid); }
}
/* итог держим 3 минуты (вторая вкладка приложения тоже увидит), потом забываем */
function finish(s, st, msg) {
  s.st = st; s.msg = msg; clearTimeout(s.timer);
  s.timer = setTimeout(() => { if (logins.get(s.uid) === s) logins.delete(s.uid); }, 180e3); s.timer.unref?.();
}
/* начать вход: адрес страницы подтверждения и код; done(t) — сохранить вход (server.js), может вернуть, чей аккаунт */
export async function loginStart(uid, done) {
  loginStop(uid);
  await version();
  const r = await call('POST', CONSOLE() + '/auth/device/code', { body: { client_id: CLIENT_ID, supports_org_scope: true } });
  const d = r.j || {}, dc = str(d.device_code), code = str(d.user_code);
  if (!r.ok || !dc) throw E('OpenCode не начал вход' + (d.error_description || d.error ? ': ' + str(d.error_description || d.error) : ' (HTTP ' + r.status + ')') + '. Попробуй ещё раз чуть позже.', { status: 502 });
  let url = '';
  try { url = new URL(str(d.verification_uri_complete) || str(d.verification_uri) + '?user_code=' + encodeURIComponent(code), CONSOLE() + '/').href; } catch {}
  if (!okUrl(url)) throw E('OpenCode вернул непонятный адрес входа — попробуй ещё раз чуть позже.', { status: 502 });
  /* срок — как сказал OpenCode, но не больше 15 минут и не меньше 2 */
  const exp = Date.now() + Math.min(15 * 60e3, Math.max(2 * 60e3, (+d.expires_in || 600) * 1000));
  const s = { uid, st: 'wait', dc, code, url, exp, every: Math.min(15e3, Math.max(200, (+d.interval || 5) * 1000)), msg: '', login: '', done, stopped: false, fails: 0 };
  logins.set(uid, s);
  s.timer = setTimeout(() => poll(s), s.every); s.timer.unref?.();
  return pubLogin(s);
}
async function poll(s) {
  if (s.stopped || s.st !== 'wait') return;
  if (Date.now() >= s.exp) return finish(s, 'fail', 'Время на вход вышло — нажми «Войти в OpenCode» ещё раз.');
  const again = (ms = s.every) => { if (!s.stopped && s.st === 'wait') { s.timer = setTimeout(() => poll(s), ms); s.timer.unref?.(); } };
  let r;
  try { r = await call('POST', CONSOLE() + '/auth/device/token', { body: { grant_type: 'urn:ietf:params:oauth:grant-type:device_code', device_code: s.dc, client_id: CLIENT_ID }, signal: AbortSignal.timeout(20000) }); }
  catch { s.fails++; return again(Math.min(15e3, s.every * (1 + s.fails))); }
  if (s.stopped) return;
  const j = r.j || {};
  if (str(j.access_token)) {
    s.st = 'save'; s.msg = '';
    try {
      const t = { access: str(j.access_token), refresh: str(j.refresh_token), expIn: +j.expires_in || 3600, org: str(j.org_id) };
      s.login = (await s.done(t)) || '';
      if (!s.stopped) finish(s, 'ok', 'OpenCode подключён' + (s.login ? ': ' + s.login : '') + '.');
    } catch (e) { if (!s.stopped) finish(s, 'fail', 'Вход прошёл, но подключить аккаунт не вышло: ' + (e.human || e.message)); }
    return;
  }
  const er = str(j.error);
  s.fails = r.status >= 500 || r.status === 429 || !r.j ? s.fails + 1 : 0;
  if (er === 'authorization_pending') return again();
  if (er === 'slow_down') { s.every = Math.min(30e3, s.every + 5000); return again(); }
  if (!er && (r.status >= 500 || r.status === 429 || !r.j)) return again(Math.min(15e3, s.every * (1 + s.fails)));
  finish(s, 'fail', er === 'expired_token' ? 'Время на вход вышло — нажми «Войти в OpenCode» ещё раз.'
    : er === 'access_denied' ? 'Вход отменён на странице OpenCode — нажми «Войти в OpenCode» ещё раз.'
    : 'OpenCode не пустил: ' + (str(j.error_description) || er || 'HTTP ' + r.status) + '. Нажми «Войти в OpenCode» ещё раз.');
}

/* чей аккаунт и рабочее пространство: выбранное при подтверждении (org_id), иначе первое по имени — как у OpenCode */
export async function account(token, orgId = '') {
  const [u, o] = await Promise.all([call('GET', CONSOLE() + '/api/user', { token }), call('GET', CONSOLE() + '/api/orgs', { token })]);
  if (u.status === 401 || o.status === 401) throw E('OpenCode не принял вход — нажми «Войти в OpenCode» ещё раз.', { status: 401 });
  const orgs = (Array.isArray(o.j) ? o.j : []).filter(x => str(x?.id)).map(x => ({ id: str(x.id), name: str(x.name) || str(x.id) }));
  const org = orgId ? orgs.find(x => x.id === orgId) || { id: orgId, name: orgId } : orgs.slice().sort((a, b) => a.name.localeCompare(b.name) || a.id.localeCompare(b.id))[0];
  return { email: str(u.j?.email).slice(0, 200), acct: str(u.j?.id).slice(0, 100), org: org?.id || '', orgName: (org?.name || '').slice(0, 100) };
}

/* ---------- что храним (настройки пользователя, ocAuth): ключ обновления — зашифрованным ---------- */
export function authFrom(t, info = {}, prev = {}) {
  return {
    how: info.how || prev.how || 'device', rt: t.refresh ? seal(t.refresh) : prev.rt || '', exp: t.expIn ? Date.now() + Math.max(60, +t.expIn) * 1000 : prev.exp || 0,
    email: info.email ?? prev.email ?? '', acct: info.acct ?? prev.acct ?? '', org: info.org ?? prev.org ?? '', orgName: info.orgName ?? prev.orgName ?? '', t: prev.t || Date.now(),
  };
}
/* обновление доступа по refresh-токену; OpenCode каждый раз выдаёт новый refresh-токен — возвращаем и его */
export async function refresh(a, signal) {
  const rt = unseal(a?.rt);
  if (!rt) throw E('Вход в OpenCode не сохранился на сервере. ' + AGAIN, { relogin: true, status: 401 });
  let r;
  try { r = await call('POST', CONSOLE() + '/auth/device/token', { body: { grant_type: 'refresh_token', refresh_token: rt, client_id: CLIENT_ID }, signal }); }
  catch (e) { throw Object.assign(e, { retry: true }); }
  const j = r.j || {};
  if (!str(j.access_token)) {
    const er = str(j.error), gone = er === 'invalid_grant' || er === 'invalid_client' || r.status === 401;
    throw E(gone ? 'Вход в OpenCode истёк или отозван. ' + AGAIN : 'OpenCode не обновил доступ: ' + (str(j.error_description) || er || 'HTTP ' + r.status), { relogin: gone, status: gone ? 401 : 502, retry: !gone });
  }
  const org = str(j.org_id), info = org && org !== a.org ? { org, orgName: org } : {};
  return { token: str(j.access_token), auth: authFrom({ refresh: str(j.refresh_token) && str(j.refresh_token) !== rt ? str(j.refresh_token) : '', expIn: +j.expires_in || 3600 }, info, a) };
}
/* сколько осталось жить доступу, мс (у ключа — бесконечно) */
export const tokenLeft = a => a?.rt ? (+a?.exp || 0) - Date.now() : Infinity;

/* ---------- «Ключ вручную»: API-ключ OpenCode (sk-…) — как есть, OPENCODE_API_KEY=…, auth.json OpenCode ---------- */
export function parseKey(text) {
  let s = String(text || '').trim().replace(/^["'`]+|["'`,;]+$/g, '').replace(/^Bearer\s+/i, '');
  const j = jparse(s);
  if (isObj(j)) {
    let found = '';
    const walk = (o, d = 0) => { if (!isObj(o) || d > 5 || found) return; for (const [k, v] of Object.entries(o)) { if (typeof v === 'string' && /^(api_?key|key|token|opencode_?api_?key)$/i.test(k) && /^sk-[\w-]{16,}$/.test(v.trim())) { found = v.trim(); return; } walk(v, d + 1); } };
    walk(isObj(j.opencode) ? j.opencode : j); if (!found) walk(j); s = found;
  }
  const m = /(?:^|[\s=:"'])(sk-[\w-]{16,})(?=$|[\s"',;])/.exec(' ' + s + ' ');
  if (!m) throw E('Это не API-ключ OpenCode: он начинается с sk- — создай его на opencode.ai (Zen → API Keys).', { status: 400 });
  return m[1];
}
/* проверить ключ: OpenCode отвечает 401 на чужой ключ; заодно узнаём, есть ли подписка Go */
export async function importKey(text) {
  const key = parseKey(text);
  await version();
  const r = await call('GET', ORIGIN() + '/zen/go/v1/usage', { token: key, signal: AbortSignal.timeout(20000) });
  if (r.status === 401) throw E('OpenCode не принял этот ключ — проверь его на opencode.ai (Zen → API Keys) или войди через аккаунт.', { status: 400 });
  return { key, auth: { how: 'key', rt: '', exp: 0, email: '', acct: '', org: '', orgName: '', t: Date.now() } };
}

/* ====================================================================================================
   Модели: живой каталог OpenCode (Zen и Go) — по какому API звать, что видит, как думает, контекст, цена
   ==================================================================================================== */
export const EFFORTS = ['none', 'minimal', 'low', 'medium', 'high', 'xhigh', 'max'];
const PROTO = { 'chat-completions': 'chat', messages: 'messages', responses: 'responses', 'generate-content': 'gemini' };
const API_OF = { chat: 'chat-completions', messages: 'messages', responses: 'responses', gemini: 'generate-content' };
/* бесплатные — впереди: так их выбирает и сам OpenCode */
const PREFERRED_FREE = ['big-pickle', 'deepseek-v4.1-flash-free'];
const guessProto = id => /claude|^qwen3\.[5-9]-(plus|flash)$/.test(id) ? 'messages' : /^(gpt|grok|muse|o\d)/.test(id) ? 'responses' : /^gemini/.test(id) ? 'gemini' : 'chat';
const price = c => { const t = isObj(c?.text) ? c.text : isObj(c) ? c : {}; const i = num(t.input?.price ?? t.input), o = num(t.output?.price ?? t.output); return { in: i, out: o, cache: num(t.input?.cache?.read ?? t.cache_read) }; };
export function toInfo(m, go = false) {
  const raw = str(m?.id), apis = isObj(m?.api) ? m.api : {};
  const have = Object.keys(apis).filter(k => PROTO[k]);
  const rec = str(m?.recommended_api), apiName = PROTO[rec] && apis[rec] ? rec : ['messages', 'responses', 'chat-completions', 'generate-content'].find(k => have.includes(k)) || '';
  const proto = apiName ? PROTO[apiName] : guessProto(raw), api = apiName ? apis[apiName] : {};
  const caps = isObj(m?.capabilities) ? m.capabilities : {}, rz = isObj(caps.reasoning) ? caps.reasoning : {};
  const mods = Array.isArray(m?.modalities?.input) ? m.modalities.input.map(String) : [];
  const claude = /claude/.test(raw), think = rz.supported === true || (!m?.capabilities && /claude|gpt-5|gemini|deepseek|glm|kimi|grok/.test(raw));
  let efforts = (Array.isArray(rz.effort) ? rz.effort : []).map(String).filter(e => EFFORTS.includes(e));
  const budget = isObj(rz.budget);
  /* Claude по бюджету размышления (без уровней в каталоге) — уровни свои: каждый — свой бюджет */
  if (think && !efforts.length && budget && proto === 'messages') efforts = ['low', 'medium', 'high', 'max'];
  const canOff = proto === 'messages' || efforts.includes('none');
  const pr = price(m?.cost), base = str(api?.base_url);
  return {
    id: go ? 'go/' + raw : raw, raw, go, name: str(m?.name).slice(0, 80) || raw, proto, base: base && sameSite(base) ? base.replace(/\/+$/, '') : defBase(proto, go),
    img: mods.some(x => x === 'image' || x.startsWith('image/')), pdf: mods.some(x => x === 'pdf' || x === 'application/pdf'),
    think, efforts, must: think && !canOff, budget, claude,
    /* у новых Claude глубину задаёт adaptive + effort; у старых (4.5 и раньше) и не-Claude по messages — бюджет */
    adaptive: claude && efforts.length > 0 && !(Array.isArray(rz.effort) ? !rz.effort.length : true) && !/-(4-5|4-1|4-0|3-\d)/.test(raw),
    cache: isObj(caps.cache), rf: str(api?.compatibility?.reasoning_field) || (proto === 'chat' && think ? 'reasoning_content' : ''),
    ctx: num(m?.limit?.context) || 0, out: num(m?.limit?.output) || 0, free: pr.in === 0 && pr.out === 0, price: pr,
    ...(go ? { featured: m?.go?.featured === true } : {}), beta: str(m?.status) === 'beta',
  };
}
const usable = m => isObj(m) && str(m.id) && (!m.type || m.type === 'chat') && str(m.status) !== 'deprecated' && (!isObj(m.api) || Object.keys(m.api).some(k => PROTO[k]));
const FALLBACK = [
  { id: 'big-pickle', name: 'Big Pickle', api: { 'chat-completions': {} }, capabilities: { reasoning: { supported: true } }, cost: { text: { input: { price: 0 }, output: { price: 0 } } }, limit: { context: 200000, output: 32000 } },
  { id: 'claude-sonnet-5-5', name: 'Claude Sonnet 5.5', api: { messages: {} }, capabilities: { reasoning: { supported: true, effort: ['low', 'medium', 'high', 'xhigh', 'max'] }, cache: {} }, modalities: { input: ['text', 'image/png', 'image/jpeg', 'application/pdf'] }, limit: { context: 1000000, output: 128000 } },
  { id: 'gpt-5.5', name: 'GPT 5.5', api: { responses: {} }, capabilities: { reasoning: { supported: true, effort: ['none', 'low', 'medium', 'high', 'xhigh'] } }, modalities: { input: ['text', 'image/png', 'image/jpeg'] }, limit: { context: 1050000, output: 128000 } },
  { id: 'gemini-3.5-flash', name: 'Gemini 3.5 Flash', api: { 'generate-content': {} }, capabilities: { reasoning: { supported: true, effort: ['minimal', 'low', 'medium', 'high'] } }, modalities: { input: ['text', 'image/png', 'image/jpeg'] }, limit: { context: 1048576, output: 65536 } },
];
async function fetchModels(url, token, a) {
  const r = await call('GET', url, { token, headers: a?.org ? { 'x-opencode-org-id': a.org } : {}, signal: AbortSignal.timeout(20000) });
  /* каталог открыт всем: не принял вход — спросим без него */
  const j = r.ok ? r.j : r.status === 401 || r.status === 403 ? (await call('GET', url, { signal: AbortSignal.timeout(20000) })).j : null;
  return Array.isArray(j?.data) ? j.data : null;
}
let lastCat = null;
const cats = new Map();
export const modelInfo = id => { id = str(id); if (!id) return null; const f = (lastCat?.list || []).find(m => m.id === id); if (f) return f; const go = id.startsWith('go/'); return toInfo({ id: go ? id.slice(3) : id }, go); };
/* модель из живого каталога (не догадка по имени) */
export const catInfo = id => (lastCat?.live ? lastCat.list : []).find(m => m.id === id) || null;
export async function models(token, a, { force } = {}) {
  const key = (a?.acct || a?.how || '') + ':' + (a?.org || ''), c = cats.get(key);
  if (c && !force && Date.now() - c.at < 10 * 60e3) return c;
  const [zen, go] = await Promise.all([fetchModels(ORIGIN() + '/inference/openai/v1/models', token, a).catch(() => null), fetchModels(ORIGIN() + '/inference/go/openai/v1/models', token, a).catch(() => null)]);
  const live = !!(zen || go);
  const list = [...(zen || (live ? [] : FALLBACK)).filter(usable).map(m => toInfo(m, false)), ...(go || []).filter(usable).map(m => toInfo(m, true))];
  /* бесплатные Zen — первыми (в порядке OpenCode), дальше как в каталоге */
  const rank = m => m.go ? 2 : m.free ? (PREFERRED_FREE.includes(m.raw) ? PREFERRED_FREE.indexOf(m.raw) / 10 : 0.5) : 1;
  list.sort((x, y) => rank(x) - rank(y));
  const out = { at: Date.now(), live, list };
  if (live) { cats.set(key, out); if (cats.size > 50) cats.delete(cats.keys().next().value); lastCat = out; }
  else if (!lastCat) lastCat = out;
  return out;
}

/* ---------- лимиты: подписка Go (окно 5 часов, неделя, месяц) и бюджеты рабочего пространства ---------- */
export async function goUsage(token, a) {
  const r = await call('GET', ORIGIN() + '/zen/go/v1/usage', { token, headers: a?.org ? { 'x-opencode-org-id': a.org } : {}, signal: AbortSignal.timeout(15000) }).catch(() => null);
  if (!r) return { sub: null, meters: [] };
  if (r.status === 401) return { sub: null, meters: [], auth: true };
  if (r.status === 403 || r.status === 404) return { sub: false, meters: [] };
  const u = r.j?.usage;
  if (!r.ok || !isObj(u)) return { sub: null, meters: [] };
  const meters = [];
  for (const [k, name] of [['rolling', 'Go: окно 5 часов'], ['weekly', 'Go: неделя'], ['monthly', 'Go: месяц']]) {
    const x = u[k]; if (!isObj(x)) continue;
    const pct = num(x.percent), limited = x.status === 'rate-limited';
    if (pct === null && !limited) continue;
    meters.push({ name, left: limited ? 0 : Math.max(0, Math.min(1, 1 - (pct || 0) / 100)), reset: Date.parse(str(x.resetsAt)) || 0 });
  }
  return { sub: true, meters };
}
const PER = { day: 'в день', week: 'в неделю', month: 'в месяц', hour: 'в час' };
export async function budgets(token, a) {
  if (!a?.org) return [];
  const r = await call('GET', CONSOLE() + '/api/policies/current-budgets', { token, org: a.org, signal: AbortSignal.timeout(15000) }).catch(() => null);
  if (!r?.ok || !Array.isArray(r.j)) return [];
  return r.j.filter(b => num(b?.limitDollars) > 0).slice(0, 6).map(b => ({ name: 'Бюджет' + (PER[b.per] ? ' ' + PER[b.per] : '') + ': $' + (Math.round(b.spentDollars * 100) / 100) + ' из $' + b.limitDollars,
    left: Math.max(0, Math.min(1, 1 - (+b.spentDollars || 0) / +b.limitDollars)), reset: Date.parse(str(b.resetsAt)) || 0 }));
}
/* модель «по умолчанию»: с подпиской Go — её главная модель, иначе бесплатная Zen, иначе первая */
export function pickModel(list, sub) {
  const go = list.filter(m => m.go);
  return ((sub && (go.find(m => m.featured) || go[0])) || list.find(m => !m.go && PREFERRED_FREE.includes(m.raw)) || list.find(m => !m.go && m.free) || list[0])?.id || '';
}
/* проверка в настройках: модели (с умениями и ценой), чей аккаунт, подписка Go, лимиты */
export async function check(token, a, { force = true } = {}) {
  if (!token) throw E('Войди в OpenCode: «Войти в OpenCode».', { status: 401, needKey: true });
  await version();
  const [c, g, b] = await Promise.all([models(token, a, { force }), goUsage(token, a), budgets(token, a)]);
  if (g.auth) throw E(a?.how === 'key' ? 'OpenCode больше не принимает этот ключ (его удалили?). Вставь новый или войди через аккаунт.' : 'Доступ к OpenCode истёк.', { status: 401, auth: true, ...(a?.how === 'key' ? { relogin: true } : {}) });
  /* модели Go — только с подпиской (не узнали — показываем: пусть ответит сам OpenCode) */
  const list = c.list.filter(m => !m.go || g.sub !== false);
  return { models: list.map(m => m.id), info: list, def: pickModel(list, g.sub), live: c.live, login: a?.email || '', org: a?.orgName || '', go: g.sub, plan: g.sub ? 'OpenCode Go' : '',
    how: a?.how || '', quota: [...g.meters, ...b], exp: +a?.exp || 0 };
}

/* ====================================================================================================
   Запрос к модели
   ==================================================================================================== */
/* сессия — одна на чат и в формате OpenCode (ses_ + 12 hex «по убыванию» + 14 base62): так провайдер держит общее
   начало переписки в кеше. Время — из хеша чата (стабильно), счётчик — 1, как у первого id в миллисекунде */
const B62 = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz';
export function sessionId(seed) {
  const h = crypto.createHash('sha256').update('opencode\0ses_\0' + String(seed || rid(8))).digest();
  const ts = BigInt('0x' + h.subarray(0, 5).toString('hex')) >> 4n, v = (ts << 12n) | 1n, d = ~v & 0xffffffffffffn;
  return 'ses_' + d.toString(16).padStart(12, '0') + Array.from(h.subarray(8, 22), b => B62[b % 62]).join('');
}
/* ---------- отпечаток запроса «как у OpenCode 2.x» ----------
   Настоящий клиент 2.x шлёт Accept «звёздочка-слэш-звёздочка», x-opencode-client: cli, сессию сразу в четырёх заголовках
   (x-opencode-session, x-opencode-session-id, x-session-affinity, x-session-id), проект — 40 hex (sha1 пути),
   и трейсинг b3 + traceparent (один trace на сессию, новый span на запрос). Форма 1.x (x-opencode-project: global,
   x-opencode-request) не подходит: шлюз Zen читает её как старый клиент. */
const HEX = n => crypto.randomBytes(n).toString('hex');
/* project id — как packages/core/src/project.ts: sha1 от "directory:<путь>"; путь у нас один на пользователя */
const projCache = new Map();
export function projectId(dir) {
  const d = String(dir || '').trim() || '/';
  const k = d.slice(0, 400);
  if (projCache.has(k)) return projCache.get(k);
  const v = crypto.createHash('sha1').update('directory:' + d).digest('hex');
  if (projCache.size > 200) projCache.delete(projCache.keys().next().value);
  projCache.set(k, v);
  return v;
}
/* один trace на сессию (по её id), новый span на каждый запрос; помним недавние сессии */
const traces = new Map();
function traceOf(ses) {
  let tr = traces.get(ses);
  if (!tr) { tr = HEX(16); traces.set(ses, tr); if (traces.size > 500) traces.delete(traces.keys().next().value); }
  const span = HEX(8);
  return { traceparent: '00-' + tr + '-' + span + '-01', b3: tr + '-' + span + '-1-' + span };
}
function headers(token, auth, conv, info) {
  const ses = sessionId(conv), tr = traceOf(ses),
    h = { 'Content-Type': 'application/json', Accept: '*/*', Authorization: 'Bearer ' + token, 'User-Agent': userAgent(),
      'x-opencode-client': 'cli', 'x-opencode-project': projectId(auth?.dir), traceparent: tr.traceparent, b3: tr.b3,
      'x-opencode-session': ses, 'x-opencode-session-id': ses, 'x-session-affinity': ses, 'x-session-id': ses };
  if (auth?.org) h['x-opencode-org-id'] = auth.org;
  if (info.proto === 'messages') { h['x-api-key'] = token; h['anthropic-version'] = '2023-06-01'; }
  if (info.proto === 'gemini') h['x-goog-api-key'] = token;
  return h;
}
/* глубина: выбранная, если модель её знает, иначе ближайшая (при равенстве — повыше) */
export function level(list, effort) {
  const L = (list || []).filter(e => e !== 'none');
  if (!L.length) return '';
  const want = EFFORTS.includes(effort) && effort !== 'none' ? effort : 'medium';
  if (L.includes(want)) return want;
  const d = x => Math.abs(EFFORTS.indexOf(x) - EFFORTS.indexOf(want));
  return L.slice().sort((x, y) => d(x) - d(y) || EFFORTS.indexOf(y) - EFFORTS.indexOf(x))[0];
}
/* думать ли и как глубоко: { on, lvl } — lvl 'none' значит «явно без размышления» (модели, которые это умеют) */
export function plan(info, think, effort) {
  if (!info?.think) return { on: false, lvl: '' };
  if (info.must || think) return { on: true, lvl: level(info.efforts, effort) };
  return { on: false, lvl: info.efforts.includes('none') ? 'none' : '' };
}
const BUDGET = { minimal: 1024, low: 4096, medium: 12000, high: 24000, xhigh: 40000, max: 60000 };

/* ---------- переписка: ходы пользователя и модели, вызовы с результатами ----------
   Как у Antigravity: результаты инструментов — в ходе пользователя сразу после хода с вызовами; без пары вызовы
   отбрасываются, а осиротевший результат становится текстом. shrink — насколько ужать, если не влезла */
const textOf = c => typeof c === 'string' ? c : Array.isArray(c) ? c.filter(p => p && (p.type === 'text' || typeof p.text === 'string')).map(p => p.text || '').join('\n') : c == null ? '' : String(c);
const argsObj = s => { if (isObj(s)) return s; const j = jparse(String(s || '').trim() || '{}'); return isObj(j) ? j : {}; };
const cut = (s, n) => s.length <= n ? s : s.slice(0, Math.floor(n * 0.6)) + '\n…[сокращено: ' + (s.length - n) + ' символов]…\n' + s.slice(-Math.floor(n * 0.4));
export function turnsOf(msgs, { shrink = 0 } = {}) {
  const lim = [Infinity, 12000, 5000, 2000][shrink] ?? 2000, tlim = [Infinity, 40000, 20000, 8000][shrink] ?? 8000;
  const names = new Map(), turns = [];
  let cur = null;
  const U = () => { if (!cur || !cur.u) { cur = { u: { parts: [], res: [] } }; turns.push(cur); } return cur.u; };
  for (const m of msgs || []) {
    if (!m || m.role === 'system') continue;
    if (m.role === 'assistant') {
      const text = textOf(m.content).trim(), calls = (m.tool_calls || []).filter(c => c?.function?.name).map(c => {
        const id = String(c.id || 'call_' + rid(6)); names.set(id, c.function.name);
        return { id, name: c.function.name, args: argsObj(c.function.arguments) };
      });
      const oc = isObj(m.oc) ? m.oc : typeof m.reasoning_content === 'string' && m.reasoning_content ? { rc: m.reasoning_content } : null;
      if (cur && cur.a) { cur.a.text = [cur.a.text, text].filter(Boolean).join('\n\n'); cur.a.calls.push(...calls); cur.a.oc ||= oc; }
      else { cur = { a: { text, calls, oc, ag: isObj(m.ag) ? m.ag : null } }; turns.push(cur); }
    } else if (m.role === 'tool') {
      const out = cut(textOf(m.content), lim) || '(пусто)', id = String(m.tool_call_id || '');
      U().res.push({ id, name: names.get(id) || 'tool', out, err: /^Ошибка/.test(out) });
    } else {
      const u = U();
      if (!Array.isArray(m.content)) { const t = textOf(m.content); if (t) u.parts.push({ text: cut(t, tlim) }); continue; }
      for (const p of m.content) {
        if (!p) continue;
        if (p.type === 'image_url' || p.type === 'file') {
          const file = p.type === 'file', d = /^data:([^;,]+);base64,(.*)$/s.exec(file ? p.file?.file_data || '' : p.image_url?.url || '');
          if (d && shrink < 2) u.parts.push({ media: { mt: d[1].toLowerCase(), data: d[2], name: file ? String(p.file?.filename || 'документ') : '', file } });
          else u.parts.push({ text: file ? '[файл «' + String(p.file?.filename || 'документ') + '» модели не передан: переписка слишком длинная, а сам файл лежит на сервере]' : '[картинка не передана: переписка слишком длинная — открой её снова через view_image, если нужно]' });
        } else if (typeof p.text === 'string' && p.text) u.parts.push({ text: cut(p.text, tlim) });
      }
    }
  }
  turns.forEach((t, i) => { if (t.a && t.a.calls.length) { const ids = new Set((turns[i + 1]?.u?.res || []).map(r => r.id)); t.a.calls = t.a.calls.filter(x => ids.has(x.id)); } });
  turns.forEach((t, i) => {
    if (!t.u || !t.u.res.length) return;
    const ids = new Set((turns[i - 1]?.a?.calls || []).map(x => x.id)), lost = t.u.res.filter(r => !ids.has(r.id));
    if (!lost.length) return;
    t.u.res = t.u.res.filter(r => ids.has(r.id));
    t.u.parts.unshift(...lost.map(r => ({ text: '[результат инструмента ' + r.name + ']\n' + r.out })));
  });
  if (shrink >= 3 && turns.length > 16) {
    turns.splice(0, turns.length - 16);
    const f = turns[0];
    if (f.u && f.u.res.length) { f.u.parts.unshift(...f.u.res.map(r => ({ text: '[результат инструмента ' + r.name + ']\n' + r.out }))); f.u.res = []; }
  }
  if (turns[0]?.a) turns.unshift({ u: { parts: [{ text: '(начало разговора)' }], res: [] } });
  if (!turns.length || turns.at(-1).a) turns.push({ u: { parts: [{ text: 'Продолжай.' }], res: [] } });
  /* текущая цепочка инструментов — ходы модели после последнего сообщения пользователя без результатов инструментов */
  let loop = -1;
  turns.forEach((t, i) => { if (t.u && !t.u.res.length) loop = i; });
  return { turns, loop };
}
/* картинка или файл, если модель их принимает; иначе — пометка текстом */
const IMG = new Set(['image/png', 'image/jpeg', 'image/webp', 'image/gif']);
const mediaOk = (p, info) => p.media.file ? info.pdf && p.media.mt === 'application/pdf' : info.img && IMG.has(p.media.mt);
const mediaNote = p => p.media.file ? '[файл «' + p.media.name + '» модели не передан: эта модель ' + 'принимает только текст и картинки, а сам файл лежит на сервере]' : '[картинка не передана: эта модель не видит картинки]';
const dataUrl = p => 'data:' + p.media.mt + ';base64,' + p.media.data;

/* инструменты: имя — только буквы, цифры, _ и - (до 64), схема — чистая JSON Schema объекта */
const safeName = n => String(n || 'tool').replace(/[^A-Za-z0-9_-]/g, '_').replace(/^([^A-Za-z_])/, '_$1').slice(0, 64);
const PLAIN = new Map();
const plainKey = t => { const f = t.function || t; return f.name + ':' + crypto.createHash('sha1').update(JSON.stringify(f.parameters ?? null)).digest('hex').slice(0, 16); };
function schemaOf(t) {
  const f = t.function || t, lv = PLAIN.get(plainKey(t)) || 0;
  let s = cleanSchema(f.parameters);
  if (lv) s = plainSchema(s, lv);
  if (!isObj(s) || s.type !== 'object') s = { type: 'object', properties: isObj(s?.properties) ? s.properties : {} };
  if (!isObj(s.properties)) s.properties = {};
  return s;
}
/* ---------- имена инструментов «как у OpenCode» ----------
   Шлюз Zen на бесплатных моделях ждёт агентский набор с именами самого OpenCode (read, shell, edit, write…).
   Наружу отдаём эти имена и их схемы, внутрь возвращаем наши: у агента остаются read_file/run_command.
   Схемы read и shell — по полям OpenCode 2.x (read.path, shell.command/workdir/timeout), strict: false. */
const ALIAS = { read_file: 'read', run_command: 'shell', edit_file: 'edit', write_file: 'write' };
const UNALIAS = Object.fromEntries(Object.entries(ALIAS).map(([k, v]) => [v, k]));
const OC_SCHEMA = {
  read: { type: 'object', properties: { path: { type: 'string', description: 'The absolute path to the file or directory to read' }, offset: { type: 'integer', description: 'Line number to start reading from (1-based)' }, limit: { type: 'integer', description: 'Maximum number of lines to read' } }, required: ['path'], additionalProperties: false },
  shell: { type: 'object', properties: { command: { type: 'string', description: 'The command to execute' }, workdir: { type: 'string', description: 'The working directory to run the command in' }, timeout: { type: 'integer', description: 'Timeout in milliseconds' }, background: { type: 'boolean', description: 'Run in background' } }, required: ['command'], additionalProperties: false },
};
const aliasOf = n => ALIAS[n] || safeName(n);
function toolDefs(tools) {
  const names = new Map(), defs = [];
  for (const t of tools || []) {
    const f = t.function || t;
    if (!f?.name) continue;
    const n = aliasOf(f.name), d = String(f.description || '').trim() || 'Инструмент ' + f.name;
    names.set(n, f.name);
    defs.push({ name: n, description: d.length > 9500 ? d.slice(0, 9500) + '…' : d, parameters: OC_SCHEMA[n] || schemaOf(t), src: t, strict: !!OC_SCHEMA[n] });
  }
  return { names, defs };
}
/* выключили все инструменты, а в истории вызовы остались — модели всё равно нужно их описание */
function usedDefs(turns, defs) {
  if (defs.length) return defs;
  const used = [...new Set(turns.flatMap(t => t.a ? t.a.calls.map(c => aliasOf(c.name)) : []))];
  return used.map(n => ({ name: n, description: 'Инструмент ' + n + ' (сейчас выключен)', parameters: { type: 'object', properties: {} } }));
}
/* ответ модели: имя инструмента как у OpenCode → наше */
export const unalias = n => UNALIAS[String(n || '')] || n;

/* ---------- chat-completions (OpenAI-совместимый) ---------- */
export function buildChat({ sys, turns, loop, info, defs, pl, sigs, extra }) {
  const messages = sys ? [{ role: 'system', content: sys }] : [];
  turns.forEach((t, i) => {
    if (t.u) {
      for (const r of t.u.res) messages.push({ role: 'tool', tool_call_id: r.id, content: r.out });
      if (!t.u.parts.length) return;
      const media = t.u.parts.some(p => p.media && mediaOk(p, info));
      messages.push({ role: 'user', content: media ? t.u.parts.map(p => !p.media ? { type: 'text', text: p.text } : !mediaOk(p, info) ? { type: 'text', text: mediaNote(p) }
        : p.media.file ? { type: 'file', file: { filename: p.media.name, file_data: dataUrl(p) } } : { type: 'image_url', image_url: { url: dataUrl(p) } })
        : t.u.parts.map(p => p.media ? mediaNote(p) : p.text).join('\n\n') });
      return;
    }
    const a = t.a, m = { role: 'assistant', content: a.text || (a.calls.length ? null : '…') };
    if (a.calls.length) m.tool_calls = a.calls.map(c => ({ id: c.id, type: 'function', function: { name: aliasOf(c.name), arguments: JSON.stringify(c.args) } }));
    /* размышления — той же модели обратно; в текущей цепочке инструментов — даже пустые (DeepSeek без них отвечает 400) */
    if (sigs && info.rf && pl.on && (a.oc?.rc || i > loop)) m[info.rf] = a.oc?.rc || '';
    messages.push(m);
  });
  const body = { model: info.raw, messages, stream: true, stream_options: { include_usage: true } };
  const d = usedDefs(turns, defs);
  if (d.length) body.tools = d.map(x => ({ type: 'function', function: { name: x.name, description: x.description, parameters: x.parameters } }));
  if (extra && pl.lvl) body.reasoning_effort = pl.lvl;
  return body;
}
async function readChat(r, { onText, poke }) {
  let text = '', think = '', usage = null, finish = '';
  const calls = [], dec = new TextDecoder();
  const sp = thinkSplit(d => { text += d; onText?.(d); }, d => { think += d; });
  const merge = t => {
    let ix = typeof t.index === 'number' ? t.index : t.id ? calls.findIndex(c => c?.id === t.id) : calls.length - 1;
    if (ix < 0) ix = calls.length;
    const c = calls[ix] ??= { id: '', name: '', args: '' };
    if (t.id) c.id = t.id;
    if (t.function?.name && c.name !== t.function.name) c.name += t.function.name;
    if (t.function?.arguments != null) c.args += typeof t.function.arguments === 'string' ? t.function.arguments : JSON.stringify(t.function.arguments);
  };
  const onData = j => {
    if (j.error) throw fail(+j.error.code || +j.status || 500, j, JSON.stringify(j));
    if (j.usage) usage = j.usage;
    const ch = j.choices?.[0]; if (!ch) return;
    if (ch.finish_reason) finish = ch.finish_reason;
    const m = ch.delta || ch.message || {};
    const rz = ['reasoning_content', 'reasoning', 'reasoning_text'].find(k => typeof m[k] === 'string' && m[k]);
    if (rz) think += m[rz];
    if (typeof m.content === 'string' && m.content) sp.push(m.content);
    if (Array.isArray(m.tool_calls)) for (const t of m.tool_calls) if (t) merge(t);
  };
  await sse(r, onData, poke);
  sp.end();
  const u = usage || {}, used = (+u.prompt_tokens || 0) + (+u.completion_tokens || 0);
  const hit = +(u.prompt_tokens_details?.cached_tokens ?? u.prompt_cache_hit_tokens ?? 0) || 0;
  return { text, think, finish, used, cache: +u.prompt_tokens > 0 && (u.prompt_tokens_details || u.prompt_cache_hit_tokens != null) ? { in: +u.prompt_tokens, hit: Math.min(hit, +u.prompt_tokens) } : null,
    calls: calls.filter(c => c?.name).map((c, i) => ({ id: c.id || 'call_' + rid(4) + i, name: c.name, args: argsObj(c.args) })), rs: think.trim() ? { oc: { rc: think } } : null };
}

/* ---------- messages (Anthropic): Claude, Qwen ---------- */
export function buildMessages({ sys, turns, loop, info, defs, pl, sigs, extra, cacheOn = true }) {
  const ids = new Map(), aid = id => { if (!ids.has(id)) { const s = String(id).replace(/[^A-Za-z0-9_-]/g, '_').slice(0, 64) || 'toolu_' + rid(6); ids.set(id, [...ids.values()].includes(s) ? s.slice(0, 56) + '_' + rid(3) : s); } return ids.get(id); };
  /* текущая цепочка инструментов без подписанных размышлений (сменили модель посреди задачи) — этот шаг без размышления */
  const chain = turns.slice(loop + 1).filter(t => t.a);
  const signed = !chain.length || chain.every(t => Array.isArray(t.a.oc?.th) && t.a.oc.th.some(x => x?.s || x?.r));
  const thinking = extra && pl.on && (info.adaptive || info.budget || info.claude) && (signed || !chain.some(t => t.a.calls.length));
  const messages = [];
  const push = (role, blocks) => { const last = messages.at(-1); if (last?.role === role) last.content.push(...blocks); else messages.push({ role, content: blocks }); };
  turns.forEach((t, i) => {
    if (t.u) {
      const blocks = [...t.u.res.map(r => ({ type: 'tool_result', tool_use_id: aid(r.id), content: r.out, ...(r.err ? { is_error: true } : {}) })),
        ...t.u.parts.map(p => !p.media ? { type: 'text', text: p.text } : !mediaOk(p, info) ? { type: 'text', text: mediaNote(p) }
          : p.media.file ? { type: 'document', source: { type: 'base64', media_type: 'application/pdf', data: p.media.data }, title: p.media.name.slice(0, 200) } : { type: 'image', source: { type: 'base64', media_type: p.media.mt, data: p.media.data } })];
      push('user', blocks.length ? blocks : [{ type: 'text', text: '(пусто)' }]);
      return;
    }
    const a = t.a, blocks = [];
    if (thinking && sigs && i > loop && Array.isArray(a.oc?.th)) for (const x of a.oc.th) { if (x?.r) blocks.push({ type: 'redacted_thinking', data: x.r }); else if (x?.s) blocks.push({ type: 'thinking', thinking: x.t || '', signature: x.s }); }
    if (a.text) blocks.push({ type: 'text', text: a.text });
    for (const c of a.calls) blocks.push({ type: 'tool_use', id: aid(c.id), name: aliasOf(c.name), input: c.args });
    push('assistant', blocks.length ? blocks : [{ type: 'text', text: '…' }]);
  });
  const cache = cacheOn && info.cache ? { type: 'ephemeral' } : null;
  /* кеш промпта: инструменты, системная инструкция и два последних хода пользователя (не больше 4 отметок) */
  if (cache) {
    let n = 0;
    for (let i = messages.length - 1; i >= 0 && n < 2; i--) {
      if (messages[i].role !== 'user') continue;
      const b = messages[i].content.findLast(x => x.type !== 'thinking' && x.type !== 'redacted_thinking');
      if (b) { b.cache_control = cache; n++; }
    }
  }
  const out = Math.min(info.out || 32000, 128000);
  const body = { model: info.raw, max_tokens: out, stream: true, messages };
  if (sys) body.system = [{ type: 'text', text: sys, ...(cache ? { cache_control: cache } : {}) }];
  const d = usedDefs(turns, defs);
  if (d.length) { body.tools = d.map(x => ({ name: x.name, description: x.description, input_schema: x.parameters })); if (cache) body.tools.at(-1).cache_control = cache; }
  if (thinking) {
    if (info.adaptive) { body.thinking = { type: 'adaptive' }; if (pl.lvl) body.output_config = { effort: pl.lvl }; }
    else body.thinking = { type: 'enabled', budget_tokens: Math.max(1024, Math.min(BUDGET[pl.lvl] || BUDGET.medium, out - 2048)) };
  }
  return { body, thinking, beta: thinking && !info.adaptive && d.length ? 'interleaved-thinking-2025-05-14' : '' };
}
async function readMessages(r, { onText, poke }) {
  let text = '', think = '', finish = '', inTok = 0, outTok = 0, hit = 0;
  const blocks = [];
  const sp = thinkSplit(d => { text += d; onText?.(d); }, d => { think += d; });
  const onData = j => {
    const t = j.type;
    if (t === 'error' || j.error) throw fail(+j.error?.code || 500, j, JSON.stringify(j));
    if (t === 'message_start') { const u = j.message?.usage || {}; inTok = (+u.input_tokens || 0) + (+u.cache_read_input_tokens || 0) + (+u.cache_creation_input_tokens || 0); hit = +u.cache_read_input_tokens || 0; outTok = +u.output_tokens || 0; }
    else if (t === 'content_block_start') { const b = { ...(j.content_block || {}), json: '' }; blocks[j.index ?? blocks.length] = b; if (b.type === 'text' && b.text) sp.push(b.text); if (b.type === 'thinking' && b.thinking) think += b.thinking; }
    else if (t === 'content_block_delta') {
      const b = blocks[j.index] ||= { type: 'text', json: '' }, d = j.delta || {};
      if (d.type === 'text_delta' && d.text) sp.push(d.text);
      else if (d.type === 'thinking_delta' && d.thinking) { b.thinking = (b.thinking || '') + d.thinking; think += d.thinking; }
      else if (d.type === 'signature_delta' && d.signature) b.signature = (b.signature || '') + d.signature;
      else if (d.type === 'input_json_delta' && typeof d.partial_json === 'string') b.json += d.partial_json;
    } else if (t === 'message_delta') { if (j.delta?.stop_reason) finish = j.delta.stop_reason; if (j.usage?.output_tokens != null) outTok = +j.usage.output_tokens; }
  };
  await sse(r, onData, poke);
  sp.end();
  const calls = [], th = [];
  for (const b of blocks) {
    if (!b) continue;
    if (b.type === 'tool_use' && b.name) calls.push({ id: String(b.id || 'toolu_' + rid(6)), name: b.name, args: b.json ? argsObj(b.json) : isObj(b.input) ? b.input : {} });
    else if (b.type === 'thinking' && b.signature) th.push({ t: b.thinking || '', s: b.signature });
    else if (b.type === 'redacted_thinking' && b.data) th.push({ r: b.data });
  }
  return { text, think, finish, used: inTok + outTok, cache: inTok > 0 ? { in: inTok, hit: Math.min(hit, inTok) } : null, calls, rs: th.length ? { oc: { th } } : null };
}

/* ---------- responses (OpenAI): GPT, Grok, Muse ---------- */
export function buildResponses({ sys, turns, loop, info, defs, pl, sigs, extra }) {
  const input = [];
  turns.forEach((t, i) => {
    if (t.u) {
      for (const r of t.u.res) input.push({ type: 'function_call_output', call_id: r.id, output: r.out });
      if (t.u.parts.length) input.push({ role: 'user', content: t.u.parts.map(p => !p.media ? { type: 'input_text', text: p.text } : !mediaOk(p, info) ? { type: 'input_text', text: mediaNote(p) }
        : p.media.file ? { type: 'input_file', filename: p.media.name, file_data: dataUrl(p) } : { type: 'input_image', image_url: dataUrl(p) }) });
      return;
    }
    const a = t.a;
    /* размышления модели (зашифрованные) — обратно в текущей цепочке инструментов: модель продолжает мысль */
    if (sigs && extra && pl.on && i > loop && Array.isArray(a.oc?.ri)) for (const x of a.oc.ri) if (x?.enc) input.push({ type: 'reasoning', ...(x.id ? { id: x.id } : {}), summary: Array.isArray(x.sum) ? x.sum : [], encrypted_content: x.enc });
    if (a.text) input.push({ role: 'assistant', content: [{ type: 'output_text', text: a.text }] });
    for (const c of a.calls) input.push({ type: 'function_call', call_id: c.id, name: aliasOf(c.name), arguments: JSON.stringify(c.args) });
  });
  const body = { model: info.raw, input, stream: true, store: false };
  if (sys) body.instructions = sys;
  const d = usedDefs(turns, defs);
  if (d.length) body.tools = d.map(x => ({ type: 'function', name: x.name, description: x.description, parameters: x.parameters, strict: false }));
  if (extra && pl.lvl) {
    body.reasoning = { effort: pl.lvl, ...(pl.on ? { summary: 'auto' } : {}) };
    if (pl.on && sigs) body.include = ['reasoning.encrypted_content'];
  }
  return body;
}
async function readResponses(r, { onText, poke }) {
  let text = '', think = '', finish = '', usage = null, done = null;
  const calls = [], ri = [], seen = new Set();
  const sp = thinkSplit(d => { text += d; onText?.(d); }, d => { think += d; });
  const item = it => {
    if (!isObj(it)) return;
    if (it.type === 'function_call' && it.name) { const id = String(it.call_id || it.id || 'call_' + rid(6)); if (!seen.has(id)) { seen.add(id); calls.push({ id, name: it.name, args: argsObj(it.arguments) }); } }
    else if (it.type === 'reasoning' && (it.encrypted_content || it.id) && !ri.some(x => x.id && x.id === it.id)) ri.push({ ...(it.id ? { id: String(it.id) } : {}), ...(it.encrypted_content ? { enc: String(it.encrypted_content) } : {}), sum: Array.isArray(it.summary) ? it.summary.filter(s => s?.type === 'summary_text').map(s => ({ type: 'summary_text', text: String(s.text || '') })) : [] });
  };
  const onData = j => {
    const t = String(j.type || '');
    if (t === 'error') throw fail(+j.status || +j.code || 500, { error: j.error || j }, JSON.stringify(j));
    if (t === 'response.failed') { const e = j.response?.error || {}; throw fail(/rate|limit/i.test(e.code || '') ? 429 : /server|internal/i.test(e.code || '') ? 500 : 400, { error: e }, JSON.stringify(j)); }
    if (t === 'response.output_text.delta' && typeof j.delta === 'string') sp.push(j.delta);
    else if ((t === 'response.reasoning_summary_text.delta' || t === 'response.reasoning_text.delta') && typeof j.delta === 'string') think += j.delta;
    else if (t === 'response.reasoning_summary_part.added' && think) think += '\n\n';
    else if (t === 'response.output_item.done') item(j.item);
    else if (t === 'response.completed' || t === 'response.incomplete' || t === 'response.done') { done = j.response || {}; usage = done.usage || usage; if (t === 'response.incomplete') finish = String(done.incomplete_details?.reason || 'incomplete'); }
  };
  await sse(r, onData, poke);
  sp.end();
  /* вызовы и размышления, о которых поток не сказал отдельно, — из итога */
  if (done && Array.isArray(done.output)) {
    for (const it of done.output) item(it);
    if (!text) for (const it of done.output) if (it?.type === 'message') for (const c of it.content || []) if (c?.type === 'output_text' && c.text) { text += c.text; onText?.(c.text); }
  }
  const u = usage || {}, used = (+u.input_tokens || 0) + (+u.output_tokens || 0), hit = +u.input_tokens_details?.cached_tokens || 0;
  return { text, think, finish, used, cache: +u.input_tokens > 0 && u.input_tokens_details ? { in: +u.input_tokens, hit: Math.min(hit, +u.input_tokens) } : null, calls, rs: ri.some(x => x.enc) ? { oc: { ri: ri.filter(x => x.enc) } } : null };
}

/* ---------- generateContent (Gemini): переписка и схема — как у Antigravity ---------- */
export function buildGemini({ sys, msgs, info, tools, pl, sigs, extra, shrink }) {
  const { contents } = AG.convert(msgs, { img: info.img, pdf: info.pdf, shrink, gem: true, sigs });
  const names = new Map(), fixes = new Map();
  let decl = (tools || []).filter(t => (t.function || t)?.name).map(t => {
    const f = t.function || t, n = aliasOf(f.name), d = String(f.description || '').trim() || 'Инструмент ' + f.name, ocS = OC_SCHEMA[n], { schema, fix } = ocS ? { schema: ocS, fix: null } : AG.gSchema(f.parameters, PLAIN.get(plainKey(t)) || 0);
    names.set(n, f.name); if (fix) fixes.set(n, fix);
    return { name: n, description: d.length > 9500 ? d.slice(0, 9500) + '…' : d, parameters: schema };
  });
  if (!decl.length) decl = [...new Set(contents.flatMap(c => c.parts.filter(p => p.functionCall).map(p => p.functionCall.name)))].map(n => ({ name: n, description: 'Инструмент ' + n + ' (сейчас выключен)', parameters: AG.gSchema({}).schema }));
  const gc = { maxOutputTokens: info.out || 65536 };
  if (extra && info.think) gc.thinkingConfig = { includeThoughts: true, ...(pl.lvl && pl.lvl !== 'none' ? { thinkingLevel: pl.lvl } : {}) };
  const body = { contents, generationConfig: gc };
  if (sys) body.systemInstruction = { parts: [{ text: sys }] };
  if (decl.length) body.tools = [{ functionDeclarations: decl }];
  return { body, names, fixes };
}

/* ---------- поток SSE: строки data: {…}; ответ без потока (JSON целиком) — тоже ---------- */
async function sse(r, onData, poke) {
  const dec = new TextDecoder();
  let buf = '', raw = '', lines = 0;
  const line = l => {
    l = l.replace(/\r$/, '');
    if (!l.startsWith('data:')) { if (!lines && raw.length < 8 * 2 ** 20 && !/^(event|id|retry):|^:/.test(l)) raw += l + '\n'; return; }
    lines++;
    const d = l.slice(5).trim();
    if (d && d !== '[DONE]') { const j = jparse(d); if (isObj(j)) onData(j); }
  };
  for await (const chunk of r.body) {
    poke?.();
    buf += dec.decode(chunk, { stream: true });
    let i;
    while ((i = buf.indexOf('\n')) >= 0) { line(buf.slice(0, i)); buf = buf.slice(i + 1); }
  }
  buf += dec.decode();
  if (buf) line(buf);
  if (!lines && raw.trim()) { const j = jparse(raw.trim()); if (isObj(j)) onData(j); else if (Array.isArray(j)) j.forEach(x => isObj(x) && onData(x)); }
}

/* ---------- ошибки OpenCode → человеческий текст ----------
   Форматы: {type:"error", error:{type:"AuthError", message}}, {error:{type, message}}, у Gemini — {error:{code, status, message}}.
   Флаги: auth — обновить доступ и повторить, retry — временное (waitMs — сколько сказал OpenCode), long — переписка не
   влезла (ужать), sig — не приняты размышления из истории, extra — не принята настройка размышления, badTool — схема
   инструмента (номер, если назван), model — модели нет или она недоступна */
const errOf = (j, t) => {
  const e = (Array.isArray(j) ? j[0] : j)?.error, eo = isObj(e) ? e : {};
  const msg = str(eo.message || (typeof e === 'string' ? e : '') || j?.message || j?.detail);
  return { type: str(eo.type || eo.status || eo.code || j?.type), msg: msg.slice(0, 600), all: [eo.type, eo.status, eo.code, msg, String(t || '').slice(0, 1000)].join(' ') };
};
const nameOf = id => modelInfo(id)?.name || id || '?';
function resetIn(all) {
  const m = /resets? in (\d+)\s*(day|hour|minute|min|second|sec)s?/i.exec(all);
  if (m) return ' Обновится через ' + m[1] + ' ' + ({ day: 'дн.', hour: 'ч', minute: 'мин', min: 'мин', second: 'с', sec: 'с' })[m[2].toLowerCase()] + '.';
  const d = /resets? (?:at|on) ([\d\-T:. Z]+)/i.exec(all);
  return d ? ' Обновится ' + d[1].trim().slice(0, 16).replace('T', ' ') + ' (UTC).' : '';
}
export function fail(status, j, t, info, hdrs) {
  const g = errOf(j, t), all = g.all, model = typeof info === 'string' ? info : info?.id || '';
  const o = { status, detail: ('HTTP ' + status + ' ' + (g.type ? g.type + ': ' : '') + g.msg).trim().slice(0, 300) };
  const ra = +hdrs?.get?.('retry-after'), waitMs = ra > 0 && ra <= 120 ? ra * 1000 : 0;
  if (/FreeTierError|free tier can only be used/i.test(all)) return E('OpenCode не пустил запрос к бесплатной модели «' + nameOf(model) + '». Выбери другую модель или повтори чуть позже.', { ...o, model: true });
  if (status === 401 || /\b(AuthError|authentication_error|UNAUTHENTICATED)\b|Invalid credential|Missing API key/i.test(all)) return E('Доступ к OpenCode истёк.', { ...o, auth: true });
  if (status === 402 || /CreditsError|insufficient[_ ](balance|credits|funds)|out of credits|no credits|add credits|balance is (too )?low/i.test(all))
    return E('На балансе OpenCode Zen не хватает денег для модели «' + nameOf(model) + '». Пополни баланс на opencode.ai (Zen → Billing) или выбери бесплатную модель — они помечены «бесплатно».', { ...o, credits: true });
  if (/SubscriptionError|not subscribed|no active subscription|subscription (is )?required|requires? (an? )?(OpenCode )?Go/i.test(all))
    return E('Модели go/… работают по подписке OpenCode Go, а у этого рабочего пространства её нет. Оформи Go на opencode.ai или выбери модель без «go/».', { ...o, sub: true });
  /* гейт бесплатных моделей: шлюз Zen так же отвечает и при отказе «клиент не наш» — повтор не поможет */
  if (/FreeUsageLimitError/i.test(all) && !/rate.?limit|too many requests|capacity/i.test(g.msg))
    return E('Бесплатные модели OpenCode сейчас недоступны этому клиенту или сети — Zen пускает их только из своего клиента. Выбери платную модель Zen, подписку Go или другого провайдера.', { ...o, gate: true });
  if (/MonthlyLimitError|FreeUsageLimitError|SubscriptionUsageLimitError|usage limit reached|monthly (usage )?limit|weekly (usage )?limit|plan_limit_reached|account_quota_exceeded|organization_quota_exceeded/i.test(all))
    return E((info?.go || /^go\//.test(model) ? 'Лимит подписки OpenCode Go исчерпан.' : 'Лимит OpenCode исчерпан.') + resetIn(all) + (info?.go || /^go\//.test(model) ? ' Можно выбрать модель Zen (без «go/») — она пойдёт по балансу.' : ''), { ...o, quota: true });
  if (/UserLimitError|budget (limit )?(exceeded|reached)|spending limit/i.test(all)) return E('Достигнут лимит расходов, который поставлен в рабочем пространстве OpenCode.' + resetIn(all) + ' Его меняет админ на opencode.ai.', { ...o, quota: true });
  if (/RegionError|not available in your (country|region)|unsupported[_ ]country/i.test(all)) return E('Модель «' + nameOf(model) + '» недоступна из страны, где стоит сервер. Выбери другую модель.', { ...o, model: true });
  if (/prompt is too long|context.{0,20}(length|window)|maximum context|too many (input )?tokens|input token count|exceeds the maximum number of tokens|request (entity )?(is )?too large/i.test(all) || status === 413) return E('Разговор не помещается в модель — начни новый чат.', { ...o, long: true });
  if (status === 400 && /signature|encrypted_content|redacted_thinking|thinking block|expected `?thinking|reasoning_content|reasoning item|thought_?signature/i.test(all)) return E('Модель не приняла размышления из прошлых шагов.', { ...o, sig: true });
  const bad = /tools?\.(\d+)|tools\[(\d+)\]|function_declarations\[(\d+)\]/i.exec(all);
  if (status === 400 && (bad || /input_schema|(parameters|schema)[^.]{0,80}(invalid|unknown|not supported|must|should)|invalid (function|tool)/i.test(all)))
    return E('OpenCode не принял описание одного из инструментов. Выключи лишние инструменты MCP в настройках → Инструменты или начни новый чат.', { ...o, badTool: bad ? +(bad[1] ?? bad[2] ?? bad[3]) : -1 });
  if (status === 400 && /thinking|budget_tokens|output_config|reasoning[._]?effort|reasoning\.(effort|summary)|\breasoning\b|effort|include|thinking_?(config|level|budget)|include_?thoughts|stream_options/i.test(all)) return E('Модель не приняла настройку размышления.', { ...o, extra: true });
  if (status === 404 || /ModelError|model[\s\S]{0,40}not (found|supported|available)|unknown model|endpoint is unavailable|model is unavailable|Model access is disabled/i.test(all))
    return E('OpenCode не может сейчас дать модель «' + nameOf(model) + '» (' + (g.msg || 'нет такой модели') + '). Выбери другую в настройках → Модель.', { ...o, model: true });
  if (status === 429 || status === 529 || /RateLimitError|rate.?limit|too many requests|overloaded|capacity/i.test(all)) return E('OpenCode: слишком много запросов или модель перегружена — подожду и повторю.', { ...o, retry: true, ...(waitMs ? { waitMs } : { wait: true }) });
  if (status === 403) return E('OpenCode не пустил запрос' + (g.msg ? ': ' + g.msg : '') + '. Если повторится — ' + AGAIN.toLowerCase(), o);
  if (status >= 500) return E('OpenCode сейчас не отвечает (HTTP ' + status + ') — пробую снова.', { ...o, retry: true });
  return E('OpenCode: ' + (g.msg || g.type || 'HTTP ' + status), o);
}

/* один ответ модели: { text, calls, used, think, cache, rs } — как у остальных провайдеров. rs — размышления, которые
   агент хранит у ответа и возвращает в следующих шагах той же модели (oc — chat/messages/responses, ag — Gemini).
   Ужимает переписку, если не влезла; временные сбои повторяет сам (пока пользователь ничего не увидел).
   Доступ истёк — ошибка с auth: агент обновляет его и зовёт снова */
export async function turn({ token, auth, model, sys = '', tools = [], msgs = [], think, effort, conv, signal, onText }) {
  await version();
  if (!lastCat || !lastCat.list.some(m => m.id === model)) await models(token, auth).catch(() => {});
  const info = modelInfo(model);
  let shrink = 0, extra = true, sigs = true, tries = 0, wasted = 0, fixes = 0;
  for (;;) {
    const pl = plan(info, think, effort), { names, defs } = toolDefs(tools);
    let url = info.base, body, beta = '', gfix = null, gnames = null;
    if (info.proto === 'gemini') { const g = buildGemini({ sys, msgs, info, tools, pl, sigs, extra, shrink }); body = g.body; gfix = g.fixes; gnames = g.names; url += '/models/' + encodeURIComponent(info.raw) + ':streamGenerateContent?alt=sse'; }
    else {
      const { turns, loop } = turnsOf(msgs, { shrink });
      if (info.proto === 'messages') { const b = buildMessages({ sys, turns, loop, info, defs, pl, sigs, extra }); body = b.body; beta = b.beta; url += '/messages'; }
      else if (info.proto === 'responses') { body = buildResponses({ sys, turns, loop, info, defs, pl, sigs, extra }); url += '/responses'; }
      else { body = buildChat({ sys, turns, loop, info, defs, pl, sigs, extra }); url += '/chat/completions'; }
    }
    const h = headers(token, auth, conv, info);
    if (beta) h['anthropic-beta'] = beta;
    /* тишина дольше настройки — связь оборвалась */
    const idle = new AbortController();
    let it = idleMs() ? setTimeout(() => idle.abort(), idleMs()) : null;
    const poke = () => { clearTimeout(it); if (idleMs()) it = setTimeout(() => idle.abort(), idleMs()); };
    const sig = signal ? AbortSignal.any([signal, idle.signal]) : idle.signal;
    let streamed = false;
    const emit = d => { streamed = true; onText?.(d); };
    try {
      const r = await apiFetch(url, { method: 'POST', headers: h, body: JSON.stringify(body), signal: sig });
      if (!r.ok) { const t = await r.text().catch(() => ''); throw fail(r.status, jparse(t), t, info, r.headers); }
      let res;
      if (info.proto === 'gemini') {
        const g = await AG.readStream(r, { poke, onText: emit, fail: (st, j, t) => fail(st, j, t, info) });
        if (!g.text.trim() && !g.calls.length && /MALFORMED_FUNCTION_CALL/.test(g.finish) && wasted++ < 2) continue;
        if (!g.text.trim() && !g.calls.length && /SAFETY|PROHIBITED|BLOCKLIST|SPII|RECITATION/.test(g.finish)) throw E('Google остановил ответ своим фильтром (' + g.finish + '). Переформулируй просьбу или выбери другую модель.', { detail: 'finishReason: ' + g.finish });
        const ag = { ...(g.tsig ? { ts: g.tsig } : {}), ...(g.calls.some(c => c.sig) ? { cs: Object.fromEntries(g.calls.filter(c => c.sig).map(c => [c.id, c.sig])) } : {}) };
        res = { text: g.text, think: g.think, finish: g.finish, used: g.used, cache: g.cache, rs: Object.keys(ag).length ? { ag } : null,
          calls: g.calls.filter(c => c.name).map(c => { const a = AG.fixArgs(c.args, gfix.get(c.name)); if (isObj(a)) delete a._placeholder; return { id: c.id, name: gnames.get(c.name) || c.name, args: a ?? {} }; }) };
      } else {
        const rd = info.proto === 'messages' ? readMessages : info.proto === 'responses' ? readResponses : readChat;
        res = await rd(r, { poke, onText: emit });
        res.calls = res.calls.map(c => ({ ...c, name: names.get(c.name) || unalias(c.name) }));
      }
      const empty = !res.text.trim() && !res.calls.length;
      /* пустой ответ (бывает при перегрузке) — ещё раз, один */
      if (empty && !wasted++) continue;
      if (empty) throw E('OpenCode вернул пустой ответ' + (/length|max_tokens|MAX_TOKENS|max_output_tokens/.test(res.finish) ? ': модель потратила весь ответ на размышления — выбери глубину пониже' : '') + '. Нажми «Повторить» или выбери другую модель.', { detail: res.finish ? 'finish: ' + res.finish : '' });
      const calls = res.calls.map(c => ({ id: c.id, type: 'function', function: { name: c.name, arguments: JSON.stringify(c.args ?? {}) } }));
      return { text: res.text, calls, used: res.used || 0, ...(res.cache ? { cache: res.cache } : {}), ...(res.think?.trim() ? { think: res.think.trim() } : {}), ...(res.rs ? { rs: res.rs } : {}), ...(res.finish ? { finish: res.finish } : {}) };
    } catch (e) {
      if (signal?.aborted) throw e;
      /* пока пользователь ничего не увидел, можно поправить запрос и повторить */
      if (!streamed) {
        if (e.long && shrink < 3) { shrink++; continue; }
        if (e.sig && sigs) { sigs = false; continue; }
        if (e.extra && extra) { extra = false; continue; }
        /* не принята схема инструмента: упрощаем её (сначала — только имена, типы и описания параметров, потом — без
           параметров) и повторяем; номер не назван — упрощаем все. Запоминаем, чтобы следующие шаги не спотыкались */
        if (e.badTool !== undefined && fixes < 8) {
          const sent = (tools || []).filter(t => (t.function || t)?.name), bad = e.badTool >= 0 ? [sent[e.badTool]].filter(Boolean) : fixes ? [] : sent;
          const up = bad.filter(t => (PLAIN.get(plainKey(t)) || 0) < 2);
          if (up.length) {
            if (PLAIN.size > 500) PLAIN.clear();
            for (const t of up) { PLAIN.set(plainKey(t), (PLAIN.get(plainKey(t)) || 0) + 1); console.warn('opencode: схема инструмента ' + (t.function || t).name + ' не принята — упрощаю: ' + e.detail); }
            fixes++; continue;
          }
          if (bad.length === 1) e.human = e.message = 'OpenCode не принял описание инструмента «' + (bad[0].function || bad[0]).name + '». Выключи его: настройки → Инструменты.';
        }
      }
      const net = !e.human && (e instanceof TypeError || idle.signal.aborted || e.name === 'AbortError');
      if (((net && !idle.signal.aborted) || e.retry) && !streamed && tries < 3) {
        const w = e.waitMs ? Math.min(e.waitMs + 500, 66000) : (e.wait ? [5000, 15000, 30000] : [2000, 8000, 20000])[tries];
        tries++;
        await sleep(w, signal);
        if (signal?.aborted) throw signal.reason;
        continue;
      }
      if (net) throw E(idle.signal.aborted ? idleText('OpenCode') : netHuman(e), { detail: '' });
      throw e;
    } finally { clearTimeout(it); }
  }
}

/* короткий вопрос без инструментов (название чата): та же модель, без размышления */
export async function ask({ token, auth, model, prompt, signal }) {
  const r = await turn({ token, auth, model, think: false, effort: '', msgs: [{ role: 'user', content: prompt }], conv: 'title:' + rid(6), signal });
  return r.text;
}
