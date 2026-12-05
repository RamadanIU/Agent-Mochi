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

/* одна задача через serve: stream — колбэк на кусок текста; возвращает { text, steps, cost } */
export async function run({ model, text, dir, signal, onText }) {
  const S = await req('POST', '/api/session', { body: { title: 'Personal Computer', location: { directory: dir } }, signal });
  if (!S.ok || !S.j?.data?.id) throw new Error('OpenCode serve не создал сессию: ' + (S.j?.message || S.status));
  const sid = S.j.data.id, m = model.startsWith('opencode/') ? model : 'opencode/' + model;
  /* подписываемся на поток до отправки задачи */
  const ev = await fetch(ORIGIN() + '/api/event', { headers: { authorization: auth(), accept: 'text/event-stream' }, signal });
  if (!ev.ok) throw new Error('OpenCode serve не открыл поток событий: ' + ev.status);
  let out = '', done = null, usage = null, dec = new TextDecoder(), buf = '';
  const P = await req('POST', `/api/session/${sid}/prompt`, { body: { model: m, text }, signal });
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
      else if (j.type === 'session.execution.succeeded' || j.type === 'session.execution.failed') { done = j.type.split('.').pop(); if (done === 'failed') throw new Error('OpenCode: задача провалилась' + (d.error ? ': ' + JSON.stringify(d.error).slice(0, 200) : '')); break; }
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
