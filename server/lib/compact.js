/* Сжатие контекста — как у взрослых агентов (Claude Code, Codex, OpenHands): разговор не режется вслепую,
   а ужимается уровнями, от дешёвого к дорогому, когда запрос к модели подходит к пределу её окна.
   ─ Бюджет — в токенах, а не в числе сообщений. Предел T — доля окна модели (по умолчанию 80%), но не больше потолка
     (по умолчанию 200k: дальше каждый шаг слишком дорог) и с запасом на ответ модели. Окно неизвестно — считаем 128k.
   ─ Уровень A (без модели): старые результаты инструментов и большие аргументы вызовов (содержимое write_file и т. п.)
     заменяются короткой пометкой; оригинал уходит в архив чата — его достаёт инструмент search_history.
   ─ Уровень B (сводка): старую часть разговора пересказывает модель — по разделам: цель, требования, сделано, факты,
     файлы, ошибки, состояние, что дальше; свежий хвост остаётся дословно. Модель не ответила — выдержки без неё.
   ─ Уровень C (аварийный): огромные отдельные сообщения хвоста сокращаются до начала и конца, оригинал — в архив.
   Инварианты: пары «вызов → результат» не рвутся; разрез — только по началу хода (сообщение пользователя или ответ
   модели); результаты, которых модель ещё не видела, уровень A не трогает; сводка — всегда первое сообщение истории.
   Модуль чистый — ни диска, ни сети: архив, вызов модели и журнал — в agent.js (Chat.compactNow) */
import { tokens } from './ext.js';

/* ---------- настройки (S.cmp) ----------
   auto — сжимать самому (при выключенном — прежнее окно из последних сообщений), at — порог в % окна, cap — потолок в токенах (0 — нет) */
export const CMP_DEF = { auto: true, at: 80, cap: 200000 };
export const AT_MIN = 50, AT_MAX = 95, CAP_MIN = 8000, CAP_MAX = 1e8;
/* окно модели неизвестно (провайдер не сообщил, пользователь не задал) — столько у большинства современных моделей */
export const FALLBACK_WIN = 128000;
export function cmpOpts(S) {
  const c = S && S.cmp && typeof S.cmp === 'object' ? S.cmp : {};
  const at = Math.round(+c.at), cap = Math.round(+c.cap);
  return { auto: c.auto !== false, at: at >= AT_MIN && at <= AT_MAX ? at : CMP_DEF.at, cap: c.cap === 0 ? 0 : cap >= CAP_MIN && cap <= CAP_MAX ? cap : CMP_DEF.cap };
}
/* предел: W — окно (меньшее из известного и узнанного из ошибки провайдера), T — с какого размера запроса сжимать.
   Запас на ответ — 5% окна (от 1k до 16k токенов): многие API считают ответ частью окна */
export function budget(win, o, learned = 0) {
  const W = Math.max(1000, Math.min(win > 0 ? win : FALLBACK_WIN, learned > 0 ? learned : Infinity));
  const reserve = Math.min(16384, Math.max(1024, Math.round(W * 0.05)));
  let T = Math.min(Math.round(W * o.at / 100), W - reserve);
  if (o.cap) T = Math.min(T, o.cap);
  return { W, T: Math.max(500, T), known: win > 0 || learned > 0 };
}
/* после сжатия разговор должен занять не больше этой доли предела: иначе следующее сжатие — через пару шагов,
   а каждое сбрасывает кэш провайдера. KEEP — сколько свежего хвоста оставить дословно при пересказе */
export const TARGET = 0.6, KEEP = 0.3;

/* ---------- переполнение окна: узнать по ошибке провайдера ----------
   Явные признаки (про контекст и вход) — сразу; общие («слишком большой запрос», «превышен максимум») — только если речь
   не о потолке ответа (max_tokens): его сжатие разговора не исправит */
const OVER_SURE = /context[ _-]?(length|window|size)|maximum context|prompt is too long|prompt too long|input is too long|input token count|exceeded model token limit|reduce the length of (the )?(messages|prompt|input)|too large for model|range of input length|context_length_exceeded|超长|上下文/i;
const OVER_MAYBE = /request (entity )?(is )?too large|payload size exceeds|input (length|tokens?)[^.]{0,40}(exceed|too long|too large)|too many (input |prompt )?tokens|exceed(s|ed)? the (maximum|max|available|configured)[^.]{0,30}(context|input|prompt)|超过.{0,10}(长度|限制)/i;
const OUT_ONLY = /max_tokens|max_completion_tokens|max_output_tokens|maxOutputTokens|(?<!input or )output tokens?|completion tokens?/i;
/* лимит частоты («rate limit reached … try again in 6s») проходит сам — это не переполнение. Кроме запроса, который больше
   поминутного лимита целиком (OpenAI: «Request too large … tokens per min (TPM): Limit 30000, Requested 45000») */
const RATE = /rate.?limit|try again in|retry.?after|per (second|minute|min|hour|day)\b|\b(TPM|RPM|TPD)\b/i;
const WHOLE = /request (entity )?(is )?too large/i;
const num = s => { const n = +String(s).replace(/[\s,_]/g, ''); return Number.isFinite(n) ? Math.round(n) : 0; };
/* vLLM и похожие: «you requested 33000 tokens (1000 in the messages, 32000 in the completion)» → токены разговора */
const MSGS_PART = /(\d[\d,_]*) in the messages/i;
export function overflowText(s) {
  s = String(s || '');
  const sure = OVER_SURE.test(s);
  if (!sure && !(OVER_MAYBE.test(s) && !OUT_ONLY.test(s))) return false;
  if (!sure && RATE.test(s) && !WHOLE.test(s)) return false;
  /* разговор занял меньше половины окна, а не влез потолок ответа — сжатие не поможет */
  const m = MSGS_PART.exec(s), w = winFromError(s);
  return !(m && w && num(m[1]) < w * 0.5);
}
/* ошибка запроса к модели — «разговор не влез»? Модули провайдеров помечают её сами (long), остальное — по тексту */
export const isOverflow = e => !!e && !e.cf && e.name !== 'AbortError' && (e.long === true || overflowText([e.message, e.detail, e.human].filter(Boolean).join(' ')));
/* размер окна из текста ошибки («maximum context length is 32768 tokens», «context length of only 4096», …) → число или 0 */
export function winFromError(s) {
  s = String(s || '');
  const R = [/maximum context length (?:is |of )?(\d[\d,_ ]{2,}\d)/i, /context (?:length|window|size) (?:of |is )?(?:only )?\(?(\d[\d,_]{2,}\d)/i,
    /maximum number of tokens allowed \((\d+)\)/i, /model token limit:? ?(\d+)/i, /tokens? > (\d{4,}) maximum/i, /input length should be \[\d+, ?(\d+)\]/i,
    /(\d{4,}) maximum context length/i, /configured limit of (\d{4,}) tokens/i, /available context size \((\d+)/i, /request too large[^:]*\(TPM\): limit (\d+)/i];
  for (const r of R) { const m = r.exec(s); if (m) { const n = num(m[1]); if (n >= 1000 && n <= 1e8) return n; } }
  return 0;
}
/* сколько токенов было в отвергнутом запросе («resulted in 130123 tokens», «prompt is too long: 210000 tokens») → число или 0 */
export function usedFromError(s) {
  s = String(s || '');
  const R = [MSGS_PART, /resulted in (\d[\d,_]*) tokens/i, /you requested (?:about )?(\d[\d,_]*) tokens/i, /input token count \((\d+)\)/i, /prompt is too long: (\d+) tokens/i,
    /prompt contains (\d+) tokens/i, /request \((\d+) tokens\)/i, /requested (\d[\d,_]*)\b/i];
  for (const r of R) { const m = r.exec(s); if (m) { const n = num(m[1]); if (n >= 100 && n <= 1e9) return n; } }
  return 0;
}

/* поправка к оценке (kx): во сколько раз провайдер насчитал больше, чем наш счёт по длине текста (кириллица, код и
   иероглифы дают больше токенов на символ). Только по большим запросам — у маленьких заметнее постоянная добавка
   провайдера, — плавно (новое значение весит 30%) и в пределах 0,5–3 */
export const kxClamp = x => Math.min(3, Math.max(0.5, x));
export function calib(prev, real, est) {
  if (!(real > 0) || !(est >= 8000)) return prev || 0;
  const r = kxClamp(real / est);
  return Math.round((prev ? prev * 0.7 + r * 0.3 : r) * 1000) / 1000;
}

/* ---------- сообщения ---------- */
/* без служебных полей (_pf, _rs, _sum, _clr…) — то, что видит модель */
export const bare = m => { const o = {}; for (const k of Object.keys(m)) if (k[0] !== '_') o[k] = m[k]; return o; };
export const textOf = c => typeof c === 'string' ? c : Array.isArray(c) ? c.map(p => typeof p?.text === 'string' ? p.text : '').filter(Boolean).join('\n') : c == null ? '' : String(c);
export const tokOf = m => tokens(bare(m));
const oneLine = (s, n) => { s = String(s ?? '').replace(/\s+/g, ' ').trim(); return s.length > n ? s.slice(0, n - 1).trimEnd() + '…' : s; };
/* длинное — начало и конец, посередине — пометка, сколько выброшено */
export const clipMid = (s, n, note = k => 'пропущено ' + k + ' символов') => {
  s = String(s ?? '');
  if (s.length <= n) return s;
  const a = Math.floor(n * 0.7), b = Math.floor(n * 0.3);
  return s.slice(0, a) + '\n…[' + note(s.length - a - b) + ']…\n' + s.slice(s.length - b);
};
const MID_RE = /^\[во время работы\] /;
const argsObj = s => { try { const a = JSON.parse(s); return a && typeof a === 'object' && !Array.isArray(a) ? a : null; } catch { return null; } };
/* вызовы инструментов по id: { name, arguments } — подписать результат */
export function callIndex(H) { const f = new Map(); for (const m of H) for (const c of m.tool_calls || []) if (c?.id) f.set(c.id, c.function || {}); return f; }
/* главное в аргументах вызова — путь, команда, адрес или запрос */
export function argLabel(fn, n = 120) {
  const a = argsObj(fn?.arguments) || {};
  const v = a.path ?? a.command ?? (Array.isArray(a.urls) ? a.urls[0] : a.url) ?? (Array.isArray(a.search_queries) ? a.search_queries[0] : a.query ?? a.objective) ?? a.name ?? a.task
    ?? Object.values(a).find(x => typeof x === 'string' && x !== a.action) ?? '';
  return oneLine(typeof v === 'string' ? v : JSON.stringify(v), n);
}
const label = fn => fn ? fn.name + (argLabel(fn) ? ' · ' + argLabel(fn) : '') : 'инструмента';

/* ---------- уровень A: старые результаты инструментов и большие аргументы вызовов ----------
   Не трогаем: результаты после последнего ответа модели (она их ещё не видела), keep последних результатов до него,
   короткие результаты (меньше min токенов: код выхода, «файл записан» — дёшевы и полезны), сводку.
   Старые — по порядку, пока не освободится need токенов. arc(запись) → номер в архиве (0 — архива нет).
   dry — только посчитать, сколько можно освободить. → { freed, n } */
export const ARG_MAX = 1500;
export function clearOld(H, { need = Infinity, keep = 8, min = 300, tk = tokOf, arc = () => 0, dry = false } = {}) {
  let last = H.length - 1;
  while (last >= 0 && H[last].role !== 'assistant') last--;
  if (last <= 0) return { freed: 0, n: 0 };
  let lim = last, kept = 0;
  for (let i = last - 1; i >= 0 && kept < keep; i--) if (H[i].role === 'tool') { kept++; lim = i; }
  const fn = callIndex(H), cand = [];
  for (let i = 0; i < lim; i++) {
    const m = H[i];
    if (m._sum) continue;
    /* освободится меньше, чем весит результат: на его месте остаётся пометка */
    if (m.role === 'tool' && !m._clr) { const n = tk(m); if (n >= min) { const f = fn.get(m.tool_call_id), net = n - tk({ ...m, content: clearNote(f, n, 999999) }); if (net > 0) cand.push({ i, n, net, f }); } }
    else if (m.role === 'assistant' && m.tool_calls?.length && !m._clr) {
      const s = shrinkArgs(m.tool_calls, ARG_MAX);
      if (s) cand.push({ i, n: s.freed, args: s });
    }
  }
  let freed = 0, n = 0;
  for (const c of cand) {
    if (freed >= need) break;
    freed += c.net ?? c.n; n++;
    if (dry) continue;
    const m = H[c.i];
    if (c.args) {
      const id = arc({ k: 'args', name: c.args.names.join(', '), text: c.args.orig });
      m.tool_calls = c.args.calls; m._clr = { args: 1, n: c.n, ...(id ? { a: id } : {}) };
    } else {
      const text = textOf(m.content), id = arc({ k: 'res', name: c.f?.name || '', arg: c.f ? argLabel(c.f, 300) : '', text });
      m.content = clearNote(c.f, c.n, id);
      m._clr = { n: c.n, ...(id ? { a: id } : {}) };
    }
  }
  return { freed, n };
}
/* что остаётся на месте убранного результата: что это было и где взять снова */
const clearNote = (f, n, id) => '[Результат ' + label(f) + ' убран из контекста, чтобы освободить место (~' + n + ' токенов). Нужен снова — повтори вызов'
  + (id ? ' или возьми его из архива: search_history с get: ' + id : '') + '.]';
/* длинные строки в аргументах вызовов (содержимое write_file, правки edit_file, heredoc в команде) → пометка.
   JSON остаётся корректным. Нечего сокращать — null */
export function shrinkArgs(calls, max = ARG_MAX) {
  let freed = 0;
  const names = [], orig = [];
  const cut = v => typeof v === 'string' ? (v.length > max ? '[убрано из контекста: ' + v.length + ' символов]' : v)
    : Array.isArray(v) ? v.map(cut) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, cut(x)])) : v;
  const out = calls.map(c => {
    const a = argsObj(c?.function?.arguments);
    if (!a) return c;
    const b = cut(a), s = JSON.stringify(b);
    if (s === JSON.stringify(a)) return c;
    freed += tokens(c.function.arguments) - tokens(s);
    names.push(c.function.name); orig.push(c.function.name + ' ' + c.function.arguments);
    return { ...c, function: { ...c.function, arguments: s } };
  });
  return freed > 0 ? { calls: out, freed, names, orig: orig.join('\n\n') } : null;
}

/* ---------- уровень B: где резать ----------
   keep — сколько токенов свежего хвоста оставить дословно. Разрез — по началу хода: сообщение пользователя (лучше всего;
   ищем и чуть раньше границы — до 1,5·keep) или ответ модели (посреди долгой задачи: его вызовы и их результаты идут
   после — пары не рвутся). Сводка (первое сообщение) в хвост не попадает, хвост не пустой.
   → индекс начала хвоста (до него всё перескажется) или -1: пересказывать нечего */
export function pickCut(H, keep, tk = tokOf) {
  const s = H[0]?._sum ? 1 : 0, n = H.length;
  if (n - s < 2) return -1;
  const ok = i => i > s && i < n && !H[i]._sum && (H[i].role === 'user' || H[i].role === 'assistant');
  let sum = 0, b = n;
  while (b > s + 1 && sum + tk(H[b - 1]) <= keep) { sum += tk(H[b - 1]); b--; }
  let acc = sum;
  for (let i = b - 1; i > s; i--) { acc += tk(H[i]); if (acc > keep * 1.5) break; if (H[i].role === 'user' && ok(i)) return i; }
  for (let i = Math.max(b, s + 1); i < n; i++) if (H[i].role === 'user' && ok(i)) return i;
  for (let i = Math.max(b, s + 1); i < n; i++) if (H[i].role === 'assistant' && ok(i)) return i;
  for (let i = n - 1; i > s; i--) if (ok(i)) return i;
  return -1;
}

/* ---------- уровень B: что прочтёт модель, которая пишет сводку ----------
   Разговор — текстом по ролям. Длинное сокращено (результат инструмента — до res символов: начало и конец), результаты,
   убранные уровнем A, — из архива (orig(m) → текст или null) */
export function renderOne(m, { fn = new Map(), orig = () => null, res = 1500, user = 8000, ai = 4000, arg = 400 } = {}) {
  if (m.role === 'user') {
    const t = textOf(m.content).replace(MID_RE, ''), att = Array.isArray(m.content) && m.content.some(p => p && p.type !== 'text') || m._pf;
    return '### Пользователь' + (m._mid ? ' (написал во время работы)' : '') + (m._vi ? ' (картинки для агента)' : '') + (att && !m._vi ? ' (с вложениями)' : '') + '\n' + clipMid(t, user);
  }
  if (m.role === 'assistant') {
    const t = textOf(m.content).trim(), cs = (m.tool_calls || []).map(c => '→ вызов ' + (c.function?.name || '?') + ' ' + clipMid(String(c.function?.arguments || '{}'), arg));
    return t || cs.length ? '### Агент\n' + [t ? clipMid(t, ai) : '', ...cs].filter(Boolean).join('\n') : '';
  }
  if (m.role === 'tool') {
    const f = fn.get(m.tool_call_id), body = (m._clr && orig(m)) || textOf(m.content);
    return '### Результат ' + (f ? f.name : 'инструмента') + '\n' + clipMid(body, res);
  }
  return '';
}
/* сообщения → порции не больше max токенов (по границам сообщений): [{ text, msgs, tok }] */
export function chunks(msgs, max, one) {
  const out = []; let cur = null;
  for (const m of msgs) {
    const s = one(m), t = s ? tokens(s) : 0;
    if (!cur || (cur.text && cur.tok + t > max)) out.push(cur = { text: '', msgs: [], tok: 0 });
    cur.msgs.push(m);
    if (s) { cur.text += (cur.text ? '\n\n' : '') + s; cur.tok += t; }
  }
  return out.filter(p => p.text);
}

/* ---------- уровень B: подсказка для сводки ---------- */
export const SUM_SYS = 'Ты — модуль памяти агента Personal Computer. Тебе дают старую часть его рабочего разговора с пользователем: сообщения пользователя, ответы агента, вызовы инструментов и их результаты (длинное сокращено), иногда — прежнюю сводку. '
  + 'Эта часть сейчас будет удалена из контекста: агент продолжит работу, видя только твою сводку и более свежие сообщения. Напиши сводку так, чтобы он продолжил без потерь. '
  + 'Отвечай только самой сводкой — без вступлений, вопросов и заключений. Инструментов нет, ничего не вызывай.';
export function sumAsk({ prev = '', part, words = 1200, last = true }) {
  return (prev ? 'Прежняя сводка — объедини её с новым и ничего важного из неё не потеряй; устаревшее убери:\n<<<\n' + prev.trim() + '\n>>>\n\n' : '')
    + 'Часть разговора для сжатия' + (last ? '' : ' (за ней будет продолжение)') + ':\n<<<\n' + part + '\n>>>\n\n'
    + 'Напиши ' + (prev ? 'обновлённую ' : '') + 'сводку на языке разговора — плотно, фактами, по разделам (пустые пропускай):\n'
    + '## Цель — что и зачем просил пользователь; что из этого ещё актуально\n'
    + '## Требования и предпочтения — его указания, ограничения, стиль (важное дословно)\n'
    + '## Сделано — по шагам, с результатами\n'
    + '## Факты и решения — что выяснили и почему решили именно так\n'
    + '## Файлы и данные — пути и что в них сейчас, что меняли; адреса, команды, настройки\n'
    + '## Ошибки — что не сработало и как обошли, чтобы не повторять\n'
    + '## Состояние — на чём остановились\n'
    + '## Дальше — что осталось сделать, следующий шаг\n'
    + '## Сообщения пользователя — коротко все по порядку, последние два — дословно\n\n'
    + 'Дословно сохраняй пути, команды, имена, адреса, числа, версии, тексты ошибок и короткие нужные куски кода. Ничего не выдумывай — только то, что есть выше. '
    + 'Пароли, токены и ключи не переписывай — пиши [секрет]. Объём — не больше ' + words + ' слов.';
}
/* сколько слов просить: от объёма пересказываемого (≈10 токенов на слово сводки), от 300 до 2000 */
export const wordsFor = tok => Math.max(300, Math.min(2000, Math.round(tok / 10 / 10) * 10));
/* сводка в истории — сообщение пользователя (его принимают все провайдеры, в отличие от второй системной подсказки) */
export const SUM_TAG = '[Сводка ранней части разговора]';
export function sumMsg(text, meta, { search = true } = {}) {
  return { role: 'user', content: SUM_TAG + ' Старые сообщения и результаты инструментов не поместились в контекст и заменены этим пересказом'
    + (search ? ' (точные подробности — инструментом search_history)' : '') + '. Продолжай работу с учётом сводки; отвечать на неё не нужно.\n\n' + String(text).trim(), _sum: meta };
}
export const sumText = m => textOf(m?.content).replace(/^\[Сводка ранней части разговора\][^\n]*\n\n/, '');
/* ответ модели → текст сводки: без размышлений прямо в тексте (<think>…</think>), обёртки ```markdown и нашей метки.
   Одни размышления без ответа — пусто */
export function cleanSum(s) {
  s = String(s ?? '').replace(/<think>[\s\S]*?<\/think>/gi, '').replace(/^\s*<think>[\s\S]*$/i, '').trim();
  const f = /^```[\w-]*[ \t]*\n([\s\S]*?)\n```$/.exec(s);
  if (f) s = f[1].trim();
  s = s.replace(/^\[Сводка ранней части разговора\][^\n]*\n+/, '').trim();
  return clipMid(s, 60000);
}
/* сводка без модели — когда пересказать не вышло: прежняя сводка + выдержки (сообщения пользователя, итоговые ответы) */
export function digest(prev, msgs, why = '') {
  const us = msgs.filter(m => m.role === 'user' && !m._vi && !m._sum).map(m => textOf(m.content).replace(MID_RE, '')).filter(t => t.trim()).slice(-60);
  const ans = msgs.filter(m => m.role === 'assistant' && !m.tool_calls?.length && textOf(m.content).trim()).slice(-6);
  const out = [
    prev ? '## Прежняя сводка\n' + prev.trim() : '',
    us.length ? '## Сообщения пользователя (выдержки)\n' + us.map((t, i) => '- ' + oneLine(t, i >= us.length - 3 ? 1500 : 300)).join('\n') : '',
    ans.length ? '## Последние ответы агента (выдержки)\n' + ans.map(m => '- ' + oneLine(textOf(m.content), 500)).join('\n') : '',
    '(Пересказать моделью не вышло' + (why ? ': ' + oneLine(why, 200) : '') + ' — это выдержки без пересказа. Точные подробности — в архиве: search_history.)'];
  return clipMid(out.filter(Boolean).join('\n\n'), 24000);
}

/* ---------- уровень C: огромные отдельные сообщения ----------
   Любое сообщение (кроме сводки) больше max токенов — начало и конец; оригинал — в архив. → { freed, n } */
export function clipHuge(H, { max, tk = tokOf, arc = () => 0 } = {}) {
  const chars = Math.max(2000, Math.floor(max * 3.2)), fn = callIndex(H);
  let freed = 0, n = 0;
  for (const m of H) {
    if (m._sum) continue;
    const t0 = tk(m);
    if (t0 <= max) continue;
    let id = 0;
    if (m.role === 'assistant') {
      const s = m.tool_calls?.length ? shrinkArgs(m.tool_calls, Math.min(ARG_MAX, chars)) : null;
      const text = textOf(m.content), long = text.length > chars;
      if (!s && !long) continue;
      id = arc({ k: 'msg', role: 'assistant', text: [text, s ? s.orig : ''].filter(Boolean).join('\n\n') });
      if (s) m.tool_calls = s.calls;
      if (long) m.content = clipMid(text, chars, k => 'сокращено ' + k + ' символов' + (id ? ', целиком — search_history с get: ' + id : ''));
    } else {
      const text = textOf(m.content);
      if (text.length <= chars) continue;
      const f = m.role === 'tool' ? fn.get(m.tool_call_id) : null;
      id = arc(m.role === 'tool' ? { k: 'res', name: f?.name || '', arg: f ? argLabel(f, 300) : '', text } : { k: 'msg', role: m.role, text });
      const short = clipMid(text, chars, k => 'сокращено ' + k + ' символов, чтобы поместиться в контекст' + (id ? '; целиком — search_history с get: ' + id : ''));
      if (Array.isArray(m.content)) { let put = false; m.content = m.content.map(p => p?.type === 'text' ? (put ? null : (put = true, { ...p, text: short })) : p).filter(Boolean); }
      else m.content = short;
    }
    const t1 = tk(m);
    /* a — оригинал в архиве: при пересказе его прочтёт модель, а второй раз в архив он не пойдёт (см. agent.arcMsgs) */
    if (t1 < t0) { freed += t0 - t1; n++; m._clr = { ...(m._clr || {}), cut: 1, ...(id && !m._clr?.a ? { a: id } : {}) }; }
  }
  return { freed, n };
}
