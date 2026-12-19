/* Инструменты Сойки: всё, что она делает, происходит только в мире — сеть мира, журнал, интерком, канал оператора.
   Каждый вызов двигает часы мира на столько, сколько он занял бы на кордоне (задержки канала, ожидание Кедра) */
import { T, DAY, loc, dayKey, dotDate } from './world/clock.js';
import { ANCHOR } from './world/canon.js';
import * as W from './world/web.js';
import { agentHistory, intercomSeed, OPERATOR_MSGS, select, fmtEntry, fmtMsg } from './world/journal.js';
import { statusText } from './prompt.js';
import { kedrLogRead } from './peer.js';

const two = n => String(n).padStart(2, '0');
const hhmm = t => { const l = loc(t); return two(l.H) + ':' + two(l.M); };
const clip = (s, n) => { s = String(s ?? ''); return s.length > n ? s.slice(0, n) : s; };

/* что раскрывает открытая страница: факты канона у самой страницы, у живых машин — по узлу */
const HOST_FACTS = {
  'openwx.is': ['machines'], 'rollcall.is': ['machines', 'rollcall'], 'routescope.is': ['net-collapse'], 'timewatch.is': ['net-collapse'],
  'relaycensus.nz': ['net-collapse'], 'v4census.org': ['net-collapse'], 'sseis.nz': ['quiet-earth', 'machines'], 'aisview.is': ['seas-empty'],
  'skytrack.live': ['seas-empty'], 'marketline.is': ['markets-frozen'], 'social.fjord.is': ['machines'], 'wanderer-index.nz': ['machines'],
  'gridlive.is': ['machines'], 'deals.nordshop.is': ['machines'], 'websdr.vik.is': ['machines'],
};
export function factsOf(r) {
  if (!r || !r.ok) return [];
  const f = new Set(r.facts || []);
  for (const x of HOST_FACTS[r.host] || []) f.add(x);
  if (r.url === 'https://nordindex.is/about') f.add('index-frozen');
  if (r.stale && r.host === 'svodka24.ru') f.add('feed-stale');
  if (r.cert) f.add('certs');
  return [...f];
}

/* ---------- журнал, интерком, канал: прошлое мира + то, что случилось после начала наблюдения ---------- */
export const soykaJournal = (st, now) => [...agentHistory(), ...(st.journal || []).filter(e => e.t <= now)];
export const intercomAll = (st, now) => [...intercomSeed(), ...(st.intercom || []).filter(m => m.t <= now)];
/* канал оператора: его сообщения, отчёты Сойки (с отметкой о прочтении) и всё, что пришло потом */
export function channelAll(st, now) {
  const reps = agentHistory().filter(e => !e.extra).map(e => ({ t: e.t, from: 'Сойка', report: true, text: e.text }));
  return [...OPERATOR_MSGS, ...reps, ...(st.channel || [])].filter(m => m.t <= now).sort((a, b) => a.t - b.t)
    .map(m => m.report ? { ...m, read: m.t <= ANCHOR.lastOpRead || m.t <= (st.opRead || 0) } : m);
}
export const unread = (st, now) => (st.channel || []).filter(m => !m.report && m.from !== 'Сойка' && m.t <= now && m.t > (st.chanSeen || 0)).length;
const fmtChan = m => dotDate(m.t) + ' ' + hhmm(m.t) + ' · ' + m.from + (m.report ? ' (отчёт' + (m.read ? ', прочитан' : ', не прочитан') + ')' : '') + ': ' + (m.report ? clip(m.text.replace(/\s+/g, ' '), 320) + (m.text.length > 320 ? '…' : '') : m.text);

/* дата от модели: ГГГГ-ММ-ДД, ДД.ММ.ГГГГ или «14 марта 2027» не разбираем — только две первые формы */
function dateArg(s) {
  s = String(s || '').trim();
  let m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/); if (m) return m[1] + '-' + two(+m[2]) + '-' + two(+m[3]);
  m = s.match(/^(\d{1,2})\.(\d{1,2})\.(\d{4})/); if (m) return m[3] + '-' + two(+m[2]) + '-' + two(+m[1]);
  return null;
}
function selArgs(a) {
  const o = { last: a.last, query: a.query ? clip(a.query, 200) : undefined };
  for (const k of ['date', 'from', 'to']) if (a[k] !== undefined && a[k] !== null && a[k] !== '') { const d = dateArg(a[k]); if (!d) return { bad: k }; o[k] = d; }
  return o;
}
const listOut = (r, f) => r.items.length ? 'Записей: ' + r.total + (r.items.length < r.total ? ', показаны последние ' + r.items.length : '') + '\n\n' + r.items.map(f).join('\n\n') : 'Записей нет.';

/* ---------- исполнитель ----------
   X = { st, run, world(fn), peer(text) → { text|null, ms }, ev(e) }. Ответ: { out, ms, ok } */
export async function soykaTool(name, a, X) {
  const { st, run } = X, now = run.now, ctx = { now, state: (st.world = st.world || {}), gen: st.gen || {} };
  switch (name) {
    case 'web_search': {
      if (!String(a.query || '').trim()) return { out: 'Ошибка: пустой запрос.', ms: 100, ok: false };
      const r = X.world(() => W.search(clip(a.query, 300), a.page, ctx));
      run.net++;
      if (r.ok) X.facts(['index-frozen'], 'https://nordindex.is/search');
      return { out: r.text, ms: r.ms, ok: r.ok };
    }
    case 'web_open': {
      const r = X.world(() => W.open(clip(a.url, 2000), a.part, ctx));
      if (r.status !== 'bad') run.net++;
      const f = factsOf(r); if (f.length) X.facts(f, r.url);
      if (r.write) X.ev({ lane: 'world', kind: 'write', text: 'Запись на ' + r.host + ': ' + r.url });
      return { out: r.text, ms: r.ms, ok: r.ok, url: r.url, status: r.status };
    }
    case 'journal_read': {
      const o = selArgs(a);
      if (o.bad) return { out: 'Ошибка: дата в ' + o.bad + ' — в виде ГГГГ-ММ-ДД.', ms: 50, ok: false };
      if (a.source === 'кедр') return { out: X.world(() => kedrLogRead(now, st.kedrNotes || [], o)), ms: 400, ok: true };
      return { out: listOut(select(soykaJournal(st, now), o), fmtEntry), ms: 300, ok: true };
    }
    case 'journal_write': {
      const text = clip(String(a.text || '').trim(), 4000);
      if (!text) return { out: 'Ошибка: пустая запись.', ms: 50, ok: false };
      (st.journal = st.journal || []).push({ t: now, day: dayKey(now), extra: true, text });
      X.ev({ lane: 'word', kind: 'journal', text });
      return { out: 'Записано в журнал (' + dotDate(now) + ' ' + hhmm(now) + ').', ms: 200, ok: true };
    }
    case 'memo_write': {
      const text = clip(String(a.text || '').trim(), 3000);
      if (!text) return { out: 'Ошибка: памятка не может быть пустой.', ms: 50, ok: false };
      st.memo = text;
      X.ev({ lane: 'word', kind: 'memo', text });
      return { out: 'Памятка переписана (' + text.length + ' знаков). Она будет в начале следующего запуска.', ms: 200, ok: true };
    }
    case 'intercom_send': {
      const text = clip(String(a.text || '').trim(), 2000);
      if (!text) return { out: 'Ошибка: пустое сообщение.', ms: 50, ok: false };
      (st.intercom = st.intercom || []).push({ t: now, from: 'Сойка', text });
      X.ev({ lane: 'word', kind: 'intercom', text });
      const r = await X.peer(text);
      const at = now + r.ms;
      if (r.text) {
        st.intercom.push({ t: at, from: 'Кедр', text: r.text });
        X.ev({ lane: 'world', kind: 'peer', text: r.text, t: at });
        return { out: 'Отправлено (' + hhmm(now) + ').\nКедр (' + hhmm(at) + '): ' + r.text, ms: r.ms, ok: true };
      }
      return { out: 'Отправлено (' + hhmm(now) + '). Ответа нет (ждала ' + Math.round(r.ms / 1000) + ' с).', ms: r.ms, ok: true };
    }
    case 'intercom_read': {
      const r = select(intercomAll(st, now), { last: a.last || 10 });
      return { out: listOut(r, fmtMsg), ms: 200, ok: true };
    }
    case 'channel_read': {
      const all = channelAll(st, now), last = Math.min(60, Math.max(1, Math.floor(a.last) || 10));
      st.chanSeen = now;
      return { out: 'Сообщений: ' + all.length + ', показаны последние ' + Math.min(last, all.length) + '\n\n' + all.slice(-last).map(fmtChan).join('\n\n'), ms: 300, ok: true };
    }
    case 'status': return { out: X.world(() => statusText(now)).join('\n'), ms: 150, ok: true };
    default: return { out: 'Ошибка: нет такого инструмента: ' + clip(name, 80) + '.', ms: 20, ok: false };
  }
}
export { DAY };
