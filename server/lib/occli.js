/* Бесплатные модели OpenCode — через официальный клиент, запущенный на время задачи.

   OpenCode пускает к бесплатным моделям (big-pickle, …-free) только свой клиент, поэтому их запрос делает он сам:
   `opencode run --standalone --format json` от имени personalcomputer-agent (через исполнитель, как run_command),
   в папке пользователя. Процесс живёт, пока идёт задача, и сразу завершается — ни службы, ни порта, ни пароля,
   в простое памяти не занимает. Платные модели Zen и подписка Go идут обычным путём (opencode.js) с нашими инструментами.

   Клиент — агент со своими инструментами (shell, read, edit…): он сам выполняет их в папке пользователя
   с правами personalcomputer-agent, а мы получаем его текст и показываем, какие инструменты он вызывал.

   Один чат Personal Computer = одна сессия OpenCode. Новую сессию создаёт сам клиент: её id уходит в Zen в заголовках
   и несёт время создания, а придуманный нами id шлюз бесплатных моделей не пропускает (отвечает заглушкой 429).
   Id берём из его событий и кладём скрытой меткой _occ под ответ; следующий раз продолжаем ту же сессию (--session)
   и отправляем только то, что появилось после метки, — так не гоняем всю переписку заново и бережём бесплатный лимит.

   Сеть — как у запросов к моделям (прокси по маршруту «модели»), а не как у команд агента: у бесплатных моделей
   лимит на IP, и общий выход прокси или VPN обычно давно его выел. */
import fs from 'node:fs';
import path from 'node:path';
import { spawnProc } from './runner-client.js';
import { modelEnv } from './proxy.js';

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
  /* v: 2 — сессию создал сам клиент; прежние метки (v нет) — с придуманным нами id, их не продолжаем */
  for (let i = (H || []).length - 1; i >= 0; i--) { const q = H[i]?._occ; if (H[i].role === 'assistant' && q?.s && q.v === 2) return { i, s: q.s }; }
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
/* → { ses, text, fresh }: продолжаем сессию с меткой или (ses: '') новую — её создаст клиент — со всей перепиской */
export const okSes = s => /^ses_[0-9A-Za-z]{10,60}$/.test(String(s || ''));
export function prompt(H) {
  const a = anchorOf(H);
  if (a && okSes(a.s)) return { ses: a.s, text: fit(render(H.slice(a.i + 1))), fresh: false };
  return { ses: '', text: fit(render(H)), fresh: true };
}

/* ---------- ошибки клиента — человеческим текстом ---------- */
export function failOf(e, model, proxied = false) {
  const t = String(e?.type || ''), msg = String(e?.message || ''), all = t + ' ' + msg + ' ' + JSON.stringify(e?.response || '');
  const err = (human, o = {}) => Object.assign(new Error('OpenCode: ' + (msg || t || 'ошибка')), { human, detail: all.slice(0, 600), ...o });
  if (/free-limit|FreeUsageLimit|Free usage limit/i.test(all)) {
    const ms = +e?.retryAfterMs || 0, when = ms > 0 ? ' Лимит обновится примерно через ' + (ms >= 3600e3 ? Math.round(ms / 3600e3) + ' ч' : Math.max(1, Math.round(ms / 60e3)) + ' мин') + '.' : '';
    return err('OpenCode не дал бесплатную модель «' + model + '»: лимит исчерпан.' + when + (proxied ? ' Запрос шёл через прокси (настройки → Сервер → «Прокси», маршрут «модели»): лимит бесплатных считается на IP, а общий выход прокси обычно его уже выел — попробуй без прокси для моделей.' : ' Выбери другую бесплатную модель (настройки → Модель) или подожди.'), { gate: true, status: 429 });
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
/* новая сессия — без --session (её создаст клиент); прокси нет — убираем и переменные, что достались от команд агента */
const CMD = '[ -n "$OC_NOPROXY" ] && unset HTTP_PROXY HTTPS_PROXY http_proxy https_proxy ALL_PROXY all_proxy OC_NOPROXY; '
  + 'exec "$OC_BIN" run --standalone --format json --auto --archived ${OC_SES:+--session "$OC_SES"} -m "$OC_MODEL" -- "$OC_MSG" </dev/null';
export const ORIGIN = () => (process.env.PERSONALCOMPUTER_OC_URL || 'https://opencode.ai').replace(/\/+$/, '');
export async function run({ model, lvl = '', H, dir, signal, onText, onTool }) {
  const B = bin();
  if (!B) return Promise.reject(Object.assign(new Error('нет клиента OpenCode'), { human: 'Бесплатные модели OpenCode работают через официальный клиент OpenCode, а он на сервере не установлен. Обнови Personal Computer (настройки → Сервер → «Обновить» или sudo personalcomputer update) — клиент поставится сам. Платные модели Zen и подписка Go работают и без него.', detail: '' }));
  const P = prompt(H);
  if (!P.text.trim()) return Promise.reject(Object.assign(new Error('пустая задача'), { human: 'Нечего отправить OpenCode: напиши сообщение.', detail: '' }));
  let px;
  try { px = await modelEnv(ORIGIN() + '/'); }
  catch (e) { throw Object.assign(new Error(e.message), { human: 'Прокси для моделей включён, но не работает (' + e.message + '). Проверь его: настройки → Сервер → «Прокси».', detail: '', proxy: true }); }
  const net = px || { OC_NOPROXY: '1' };
  const once = l => attempt(B, P, model, l, dir, signal, onText, onTool, net);
  /* уровень размышления клиент не принял — та же модель без него (до того, как что-то показали) */
  return once(lvl).catch(e => { if (e.variant && lvl) return once(''); throw e; });
}
function attempt(B, P, model, lvl, dir, signal, onText, onTool, net) {
  return new Promise((ok, no) => {
    if (signal?.aborted) return no(Object.assign(new Error('aborted'), { name: 'AbortError' }));
    let text = '', used = 0, cost = 0, fail = null, done = false, ses = P.ses;
    const end = f => { if (done) return; done = true; signal?.removeEventListener('abort', stop); f(); };
    const p = spawnProc({ cmd: CMD, cwd: dir, env: { ...ENV, ...net, OC_BIN: B, OC_SES: P.ses, OC_MODEL: modelArg(model, lvl), OC_MSG: P.text } }, line => {
      let j; try { j = JSON.parse(line); } catch { return; }
      const part = j?.part || {};
      /* id сессии, которую создал клиент: под ответ — меткой, следующий раз продолжим её */
      if (!ses && okSes(j?.sessionID)) ses = j.sessionID;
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
      if (fail) return no(failOf(fail, model, !net.OC_NOPROXY));
      if (code !== 0 && !text.trim()) return no(Object.assign(new Error('opencode: код ' + code), { human: 'Клиент OpenCode завершился с ошибкой (код ' + code + ').' + (err ? ' ' + String(err).split('\n').filter(Boolean).slice(-2).join(' ').slice(0, 300) : ''), detail: String(err || '').slice(-1500) }));
      ok({ text: text.trim(), ses, used, cost, fresh: P.fresh });
    }));
    const stop = () => p.kill();
    signal?.addEventListener('abort', stop, { once: true });
  });
}
