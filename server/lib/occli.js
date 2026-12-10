/* Бесплатные модели OpenCode — через официальный клиент, запущенный на время задачи.

   OpenCode пускает к бесплатным моделям (big-pickle, …-free) только свой клиент, поэтому их запрос делает он сам:
   `opencode run --standalone --format json` от имени personalcomputer-agent (через исполнитель, как run_command),
   в папке пользователя. Процесс живёт, пока идёт задача, и сразу завершается — ни службы, ни порта, ни пароля,
   в простое памяти не занимает. Платные модели Zen и подписка Go идут обычным путём (opencode.js) с нашими инструментами.

   Клиент — агент со своими инструментами (shell, read, edit…): он сам выполняет их в папке пользователя
   с правами personalcomputer-agent, а мы получаем его текст и показываем, какие инструменты он вызывал.

   Один чат Personal Computer = одна сессия OpenCode (--session). Под ответом в истории лежит скрытая метка _occ
   (id сессии); следующий раз отправляем только то, что появилось после неё, — так не гоняем всю переписку
   заново и бережём бесплатный лимит. Метки нет — новая сессия, в неё уходит вся переписка. */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { spawnProc } from './runner-client.js';
import { sessionId } from './opencode.js';

/* где лежит клиент: PERSONALCOMPUTER_OPENCODE (пишет установщик), иначе /opt/personalcomputer/bin и PATH */
let found;
export function bin() {
  if (found !== undefined && (!found || fs.existsSync(found))) return found;
  const env = process.env.PERSONALCOMPUTER_OPENCODE;
  if (env === 'none') return found = '';
  const c = [env, '/opt/personalcomputer/bin/opencode', ...String(process.env.PATH || '').split(':').filter(Boolean).map(d => path.join(d, 'opencode'))].filter(Boolean);
  return found = c.find(p => { try { fs.accessSync(p, fs.constants.X_OK); return fs.statSync(p).isFile(); } catch { return false; } }) || '';
}
export const available = () => !!bin();
export const resetBin = () => { found = undefined; };

/* бесплатная модель Zen: по каталогу (цена 0), а без каталога — по имени */
export const isFree = info => !!info && !info.go && (info.free === true || /-free$|^big-pickle$/.test(String(info.raw || info.id || '')));

/* «модель#уровень» для -m: уровень размышления — из каталога Zen (plan в opencode.js) */
export const modelArg = (id, lvl) => 'opencode/' + String(id || '').replace(/^opencode\//, '') + (lvl ? '#' + lvl : '');

/* ---------- что отправить ---------- */
const textOf = c => typeof c === 'string' ? c : Array.isArray(c) ? c.filter(p => p && typeof p.text === 'string').map(p => p.text).join('\n') : '';
/* последняя метка сессии в истории */
export function anchorOf(H) {
  for (let i = (H || []).length - 1; i >= 0; i--) { const q = H[i]?._occ; if (H[i].role === 'assistant' && q?.s) return { i, s: q.s }; }
  return null;
}
/* сообщения → текст: пользователь как есть, ответы других моделей — с пометкой (OpenCode их не видел) */
function render(msgs) {
  const out = [];
  for (const m of msgs) {
    if (!m || m.role === 'system' || m._pf || m._vi) continue;
    const t = textOf(m.content).trim();
    if (!t) continue;
    if (m.role === 'user') out.push(t);
    else if (m.role === 'assistant') out.push('(ответ в этом чате, пока ты не участвовал)\n' + t);
  }
  return out.join('\n\n');
}
/* аргумент командной строки — до 128 КБ: старое режем, последнее оставляем целиком */
const MAX = 100000;
function fit(s) {
  const b = Buffer.from(s, 'utf8');
  if (b.length <= MAX) return s;
  return '…[начало переписки не поместилось]…\n' + b.subarray(b.length - MAX + 200).toString('utf8').replace(/^�+/, '');
}
/* → { ses, text, fresh }: продолжаем сессию с меткой или начинаем новую со всей перепиской */
export function prompt(H, { seed = '' } = {}) {
  const a = anchorOf(H);
  if (a) return { ses: a.s, text: fit(render(H.slice(a.i + 1))), fresh: false };
  const all = render(H);
  return { ses: sessionId('occ:' + seed + ':' + crypto.randomBytes(8).toString('hex')), text: fit(all), fresh: true };
}

/* ---------- ошибки клиента — человеческим текстом ---------- */
export function failOf(e, model) {
  const t = String(e?.type || ''), msg = String(e?.message || ''), all = t + ' ' + msg + ' ' + JSON.stringify(e?.response || '');
  const err = (human, o = {}) => Object.assign(new Error('OpenCode: ' + (msg || t || 'ошибка')), { human, detail: all.slice(0, 600), ...o });
  if (/free-limit|FreeUsageLimit|Free usage limit/i.test(all)) {
    const ms = +e?.retryAfterMs || 0, when = ms > 0 ? ' Лимит обновится примерно через ' + (ms >= 3600e3 ? Math.round(ms / 3600e3) + ' ч' : Math.max(1, Math.round(ms / 60e3)) + ' мин') + '.' : '';
    return err('Бесплатный лимит модели «' + model + '» сейчас исчерпан.' + when + ' Выбери другую бесплатную модель (настройки → Модель) или подожди.', { gate: true, status: 429 });
  }
  if (/Variant unavailable/i.test(msg)) return err('OpenCode не знает такой уровень размышления у модели «' + model + '».', { variant: true });
  if (/Model unavailable|no-route/i.test(all)) return err('OpenCode сейчас не даёт модель «' + model + '». Выбери другую в настройках → Модель.', { model: true });
  if (t === 'aborted') return err('Задача OpenCode прервана.', { aborted: true });
  return err('OpenCode не справился с задачей: ' + (msg || t || 'неизвестная ошибка').slice(0, 300));
}

/* ---------- одна задача ----------
   onText — новый кусок текста; onTool — клиент вызвал инструмент ({ name, title, ok }).
   → { text, ses, used, cost } */
const ENV = {
  /* клиент лежит в /opt — обновляет его установщик, а не он сам; чужие настройки Claude Code не подхватываем;
     за файлами не следим (меньше памяти) */
  OPENCODE_DISABLE_AUTOUPDATE: '1', OPENCODE_DISABLE_CLAUDE_CODE: '1', OPENCODE_DISABLE_FILEWATCHER: '1',
};
const CMD = 'exec "$OC_BIN" run --standalone --format json --auto --archived --session "$OC_SES" -m "$OC_MODEL" -- "$OC_MSG" </dev/null';
export function run({ model, lvl = '', H, seed = '', dir, signal, onText, onTool }) {
  const B = bin();
  if (!B) return Promise.reject(Object.assign(new Error('нет клиента OpenCode'), { human: 'Бесплатные модели OpenCode работают через официальный клиент OpenCode, а он на сервере не установлен. Обнови Personal Computer (настройки → Сервер → «Обновить» или sudo personalcomputer update) — клиент поставится сам. Платные модели Zen и подписка Go работают и без него.', detail: '' }));
  const P = prompt(H, { seed });
  if (!P.text.trim()) return Promise.reject(Object.assign(new Error('пустая задача'), { human: 'Нечего отправить OpenCode: напиши сообщение.', detail: '' }));
  const once = l => attempt(B, P, model, l, dir, signal, onText, onTool);
  /* уровень размышления клиент не принял — та же модель без него (до того, как что-то показали) */
  return once(lvl).catch(e => { if (e.variant && lvl) return once(''); throw e; });
}
function attempt(B, P, model, lvl, dir, signal, onText, onTool) {
  return new Promise((ok, no) => {
    if (signal?.aborted) return no(Object.assign(new Error('aborted'), { name: 'AbortError' }));
    let text = '', used = 0, cost = 0, fail = null, done = false;
    const end = f => { if (done) return; done = true; signal?.removeEventListener('abort', stop); f(); };
    const p = spawnProc({ cmd: CMD, cwd: dir, env: { ...ENV, OC_BIN: B, OC_SES: P.ses, OC_MODEL: modelArg(model, lvl), OC_MSG: P.text } }, line => {
      let j; try { j = JSON.parse(line); } catch { return; }
      const part = j?.part || {};
      if (j.type === 'text' && typeof part.text === 'string' && part.text) {
        /* новый блок текста после инструментов — с новой строки */
        const d = (text && !/\n$/.test(text) && !/^\n/.test(part.text) ? '\n\n' : '') + part.text;
        text += d; onText?.(d);
      } else if (j.type === 'tool_use') {
        const st = part.state || {};
        onTool?.({ name: String(part.tool || 'tool'), title: String(st.title || ''), ok: st.status !== 'error', input: st.input });
      } else if (j.type === 'step_finish') {
        const t = part.tokens || {};
        used = (+t.input || 0) + (+t.output || 0) + (+t.cache?.read || 0) || used;
        cost += +part.cost || 0;
      } else if (j.type === 'error') fail = j.error || { message: 'ошибка' };
    }, (code, err) => end(() => {
      if (signal?.aborted) return no(Object.assign(new Error('aborted'), { name: 'AbortError' }));
      if (fail) return no(failOf(fail, model));
      if (code !== 0 && !text.trim()) return no(Object.assign(new Error('opencode: код ' + code), { human: 'Клиент OpenCode завершился с ошибкой (код ' + code + ').' + (err ? ' ' + String(err).split('\n').filter(Boolean).slice(-2).join(' ').slice(0, 300) : ''), detail: String(err || '').slice(-1500) }));
      ok({ text: text.trim(), ses: P.ses, used, cost, fresh: P.fresh });
    }));
    const stop = () => p.kill();
    signal?.addEventListener('abort', stop, { once: true });
  });
}
