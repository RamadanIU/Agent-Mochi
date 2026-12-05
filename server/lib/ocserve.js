/* OpenCode serve как бэкенд (C): наш агент отдаёт задачу настоящему клиенту OpenCode, тот сам ходит
   в модели (проходит гейт бесплатных) и сам исполняет инструменты. Мы получаем стрим текста и итог.
   Это «чёрный ящик»: инструменты у OpenCode свои (shell/read/…), наш run_command не используется —
   поэтому такой режим подходит для задач, где достаточно самого OpenCode в его рабочей папке. */
import crypto from 'node:crypto';

const ORIGIN = () => (process.env.PERSONALCOMPUTER_OC_SERVE || 'http://127.0.0.1:4901').replace(/\/+$/, '');
const PW = () => String(process.env.PERSONALCOMPUTER_OC_SERVE_PASSWORD || '');
const auth = () => 'Basic ' + Buffer.from('opencode:' + PW()).toString('base64');

async function req(method, path, { body, signal } = {}) {
  const r = await fetch(ORIGIN() + path, {
    method, headers: { authorization: auth(), accept: 'application/json', ...(body ? { 'content-type': 'application/json' } : {}) },
    ...(body ? { body: JSON.stringify(body) } : {}), signal: signal || AbortSignal.timeout(30000),
  });
  const t = await r.text().catch(() => '');
  return { ok: r.ok, status: r.status, j: (() => { try { return JSON.parse(t); } catch { return null; } })(), t };
}
export const isServe = () => !!PW();
export async function alive() { try { const r = await req('GET', '/api/info'); return r.ok; } catch { return false; } }

/* Модель задаётся при создании сессии (Model.Ref: id, providerID, variant). В теле prompt её нет в схеме serve, и
   сервер её молча отбрасывает — тогда отвечает модель «по умолчанию» (на деле tinsel-alpha-free с единственной
   глубиной max), а выбранная в настройках не работает вовсе и каждый шаг думает на полную. */
export function modelRef(id, variant) {
  const raw = String(id || '').trim().replace(/^opencode\//, ''), go = raw.startsWith('go/');
  return { id: go ? raw.slice(3) : raw, providerID: go ? 'opencode-go' : 'opencode', ...(variant ? { variant } : {}) };
}
/* «варианты» модели в serve — это уровни размышления (low/high/max…); берём из его каталога, раз в 10 минут */
const LV = ['none', 'minimal', 'low', 'medium', 'high', 'xhigh', 'max'];
let cat = null;
async function variantsOf(ref) {
  if (!cat || Date.now() - cat.at > 600e3) {
    const r = await req('GET', '/api/model', { signal: AbortSignal.timeout(10000) }).catch(() => null);
    cat = { at: Date.now(), list: Array.isArray(r?.j?.data ?? r?.j) ? r.j.data ?? r.j : (cat?.list || []) };
  }
  const m = cat.list.find(x => x?.providerID === ref.providerID && (x.modelID || x.id) === ref.id);
  return (m?.variants || []).map(v => String(v?.id || '')).filter(v => LV.includes(v));
}
/* без размышления — самый лёгкий уровень (none, иначе minimal/low), с ним — ближайший к выбранному */
export function pickVariant(vars, think, effort) {
  if (!vars.length) return '';
  if (!think) return ['none', 'minimal', 'low'].find(v => vars.includes(v)) || '';
  const L = vars.filter(v => v !== 'none'); if (!L.length) return '';
  const want = LV.includes(effort) && effort !== 'none' ? effort : 'medium', d = v => Math.abs(LV.indexOf(v) - LV.indexOf(want));
  return L.includes(want) ? want : L.slice().sort((a, b) => d(a) - d(b) || LV.indexOf(b) - LV.indexOf(a))[0];
}
/* отказ serve по лимиту бесплатных — человеческим текстом (повтор сразу не поможет) */
function failText(d, model) {
  const e = d?.error, all = JSON.stringify(e || '');
  if (!/free-limit|FreeUsageLimit|Free usage limit/i.test(all)) return new Error('OpenCode: задача провалилась' + (e ? ': ' + all.slice(0, 200) : ''));
  const human = 'Бесплатный лимит модели «' + model + '» на сегодня исчерпан. Выбери другую бесплатную модель в настройках → Модель или подожди до обновления лимита.';
  return Object.assign(new Error(human), { human, gate: true });
}

/* одна задача через serve: stream — колбэк на кусок текста; возвращает { text, steps, cost } */
export async function run({ model, text, dir, think, effort, signal, onText }) {
  const ref = modelRef(model), vars = await variantsOf(ref).catch(() => []), variant = pickVariant(vars, !!think, effort);
  const mk = m => req('POST', '/api/session', { body: { title: 'Personal Computer', location: { directory: dir }, model: m }, signal });
  let S = await mk(modelRef(model, variant));
  /* serve не принял уровень — та же модель без него */
  if (!S.ok && variant) S = await mk(modelRef(model));
  if (!S.ok || !S.j?.data?.id) throw new Error('OpenCode serve не создал сессию: ' + (S.j?.message || S.status));
  const sid = S.j.data.id;
  /* подписываемся на поток до отправки задачи */
  const ev = await fetch(ORIGIN() + '/api/event', { headers: { authorization: auth(), accept: 'text/event-stream' }, signal });
  if (!ev.ok) throw new Error('OpenCode serve не открыл поток событий: ' + ev.status);
  let out = '', done = null, usage = null, dec = new TextDecoder(), buf = '';
  const P = await req('POST', `/api/session/${sid}/prompt`, { body: { text }, signal });
  if (!P.ok) throw new Error('OpenCode serve не принял задачу: ' + (P.j?.message || P.status));
  for await (const chunk of ev.body) {
    buf += dec.decode(chunk, { stream: true });
    let i;
    while ((i = buf.indexOf('\n')) >= 0) {
      const line = buf.slice(0, i); buf = buf.slice(i + 1);
      if (!line.startsWith('data:')) continue;
      let j; try { j = JSON.parse(line.slice(5)); } catch { continue; }
      const d = j.data || {};
      if (d.sessionID && d.sessionID !== sid) continue;
      if (j.type === 'session.text.delta' && typeof d.delta === 'string') { out += d.delta; onText?.(d.delta); }
      else if (j.type === 'session.usage.updated') usage = d;
      else if (j.type === 'session.execution.succeeded' || j.type === 'session.execution.failed') { done = j.type.split('.').pop(); if (done === 'failed') throw failText(d, ref.id); break; }
    }
    if (done) break;
  }
  /* итоговый текст — из сессии (вдруг поток опоздал с дельтой) */
  if (!out.trim()) {
    const R = await req('GET', `/api/session/${sid}/message`).catch(() => null);
    for (const x of R?.j?.data || []) if (x.type === 'assistant') for (const c of x.content || []) if (c.type === 'text') out += c.text;
  }
  return { text: out.trim(), sid, usage };
}
