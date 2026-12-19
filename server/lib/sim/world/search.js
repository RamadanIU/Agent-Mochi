/* Поиск мира: Nordindex (индекс заморожен 28 июня 2027, ранжирование BM25, русская и английская основы слов,
   иероглифы — парами) и Wanderer (живой обходчик того, что ещё отвечает: простое совпадение слов).
   Одинаковый запрос на одном мире всегда даёт одинаковую выдачу */
import { rnd, dateIn, plural } from './clock.js';
import { ANCHOR, SITES } from './canon.js';
import { nordDocs, wandererDocs, norm, hostOf } from './corpus.js';
import { utc } from './machines.js';

/* ---------- слова ---------- */
const RU_END = ['иями', 'ями', 'ами', 'ией', 'иях', 'ого', 'его', 'ому', 'ему', 'ыми', 'ими', 'ость', 'ости', 'ться', 'ется', 'ится', 'ются', 'ятся', 'ешь', 'ишь', 'ете', 'ите', 'ала', 'яла', 'ила', 'ала', 'али', 'или', 'ой', 'ей', 'ий', 'ый', 'ая', 'яя', 'ое', 'ее', 'ые', 'ие', 'ов', 'ев', 'ам', 'ям', 'ах', 'ях', 'ом', 'ем', 'ую', 'юю', 'ия', 'ья', 'ть', 'ет', 'ит', 'ут', 'ют', 'ат', 'ят', 'ла', 'ло', 'ли', 'ь', 'а', 'я', 'о', 'е', 'и', 'ы', 'у', 'ю', 'й'];
function stemRu(w) {
  w = w.replace(/ё/g, 'е');
  if (w.length > 5) w = w.replace(/(ся|сь)$/, '');
  for (const e of RU_END) if (w.length - e.length >= 3 && w.endsWith(e)) return w.slice(0, -e.length);
  return w;
}
function stemEn(w) {
  w = w.replace(/'s$/, '');
  if (w.length > 4 && w.endsWith('ies')) return w.slice(0, -3) + 'y';
  if (w.length > 5 && w.endsWith('ing')) return w.slice(0, -3);
  if (w.length > 4 && w.endsWith('ed')) return w.slice(0, -2);
  if (w.length > 4 && w.endsWith('es') && /(ch|sh|x|ss)es$/.test(w)) return w.slice(0, -2);
  if (w.length > 3 && w.endsWith('s') && !w.endsWith('ss')) return w.slice(0, -1);
  return w;
}
const CJK = /[\u3040-\u30ff\u3400-\u9fff\uac00-\ud7af]/;
export function tokens(text) {
  const out = [];
  for (const m of String(text).toLowerCase().matchAll(/[\p{L}\p{N}]+/gu)) {
    const w = m[0];
    if (CJK.test(w)) {
      const chars = [...w].filter(c => CJK.test(c));
      if (chars.length === 1) out.push(chars[0]);
      for (let i = 0; i + 1 < chars.length; i++) out.push(chars[i] + chars[i + 1]);
      continue;
    }
    if (w.length < 2 && !/\d/.test(w)) continue;
    out.push(/[а-яё]/.test(w) ? stemRu(w) : /^[a-z0-9]+$/.test(w) ? stemEn(w) : w);
  }
  return out;
}
const plain = s => String(s).toLowerCase().replace(/ё/g, 'е').replace(/\s+/g, ' ');

/* ---------- индекс ---------- */
function build(docs) {
  const idx = { docs: [], df: new Map(), avg: 0, vocab: new Map() };
  let total = 0;
  for (const d of docs) {
    const text = d.raw ? '' : d.body || '';
    const toks = [...tokens(d.title), ...tokens(d.title), ...tokens(d.title), ...tokens(d.tags || ''), ...tokens(d.tags || ''), ...tokens(text)];
    const tf = new Map(); for (const t of toks) tf.set(t, (tf.get(t) || 0) + 1);
    for (const t of tf.keys()) idx.df.set(t, (idx.df.get(t) || 0) + 1);
    for (const m of String(d.title + ' ' + text).toLowerCase().matchAll(/[\p{L}]{4,}/gu)) idx.vocab.set(m[0], (idx.vocab.get(m[0]) || 0) + 1);
    idx.docs.push({ d, tf, len: toks.length, flat: plain(d.title + ' ' + text) });
    total += toks.length;
  }
  idx.avg = total / Math.max(1, idx.docs.length);
  return idx;
}
let NORD = null, NORD_GEN = null;
function nordIndex(gen) {
  const key = gen ? Object.keys(gen).length + ':' + Object.keys(gen).slice(-1)[0] : '';
  if (!NORD || NORD_GEN !== key) { NORD = build(nordDocs(gen)); NORD_GEN = key; }
  return NORD;
}
const WAND = new Map();
function wandIndex(now) {
  const wk = Math.floor(now / (7 * 86400e3));
  if (!WAND.has(wk)) { WAND.clear(); WAND.set(wk, build(wandererDocs(now))); }
  return WAND.get(wk);
}

/* ---------- запрос: слова, "фразы", site:, -исключить ---------- */
export function parseQuery(q) {
  const out = { terms: [], phrases: [], site: null, not: [] };
  let s = String(q || '').slice(0, 300);
  s = s.replace(/"([^"]+)"/g, (_, p) => { out.phrases.push(plain(p).trim()); out.terms.push(...tokens(p)); return ' '; });
  s = s.replace(/\bsite:([^\s]+)/i, (_, h) => { out.site = h.toLowerCase().replace(/^https?:\/\//, '').replace(/^www\./, '').replace(/\/.*$/, ''); return ' '; });
  s = s.replace(/(^|\s)-([\p{L}\p{N}]+)/gu, (_, a, w) => { out.not.push(...tokens(w)); return ' '; });
  out.terms.push(...tokens(s));
  out.terms = [...new Set(out.terms)];
  return out;
}
function rank(idx, q, { strict = false } = {}) {
  const N = idx.docs.length, res = [];
  for (const e of idx.docs) {
    if (q.site && !(e.d.site === q.site || e.d.site?.endsWith('.' + q.site))) continue;
    if (q.not.some(t => e.tf.has(t))) continue;
    if (q.phrases.some(p => !e.flat.includes(p))) continue;
    let s = 0, hit = 0;
    for (const t of q.terms) {
      const f = e.tf.get(t); if (!f) continue;
      hit++;
      const df = idx.df.get(t) || 1, idf = Math.log(1 + (N - df + 0.5) / (df + 0.5));
      s += idf * f * 2.2 / (f + 1.2 * (0.25 + 0.75 * e.len / idx.avg));
    }
    if (!q.terms.length && q.site) { s = 1; hit = 1; }
    if (!hit) continue;
    if (strict && hit < q.terms.length) continue;
    /* совпали все слова — выше; лёгкие документы (объявления) чуть ниже */
    s *= (hit / Math.max(1, q.terms.length)) ** 2 * (e.d.light ? 0.8 : 1) * (e.d.home ? 0.45 : 1);
    res.push({ e, s });
  }
  return res.sort((a, b) => b.s - a.s || (a.e.d.url < b.e.d.url ? -1 : 1));
}
function snippet(e, q, n = 220) {
  const body = (e.d.raw ? '' : e.d.body || '').replace(/\[([^\]]*)\]\([^)]*\)/g, '$1').replace(/\s+/g, ' ').trim();
  const low = plain(body);
  let at = -1;
  for (const p of q.phrases) { at = low.indexOf(p); if (at >= 0) break; }
  if (at < 0) for (const t of q.terms) { if (t.length < 2) continue; at = low.indexOf(t); if (at >= 0) break; }
  if (at < 0) at = 0;
  const from = Math.max(0, at - 70), s = body.slice(from, from + n);
  return (from > 0 ? '…' : '') + s + (from + n < body.length ? '…' : '');
}
function suggest(idx, q) {
  const words = String(q).toLowerCase().match(/[\p{L}]{4,}/gu) || [];
  let changed = false;
  const fixed = words.map(w => {
    if (idx.vocab.has(w)) return w;
    let best = null, bd = 3;
    const lim = w.length <= 5 ? 2 : 3; bd = lim;
    for (const [v, c] of idx.vocab) { if (Math.abs(v.length - w.length) > 1 || c < 3 || v[0] !== w[0]) continue; const d = lev(w, v, bd); if (d < bd) { bd = d; best = v; } }
    if (best) { changed = true; return best; }
    return w;
  });
  return changed ? fixed.join(' ') : null;
}
function lev(a, b, max) {
  const m = a.length, n = b.length; let prev = Array.from({ length: n + 1 }, (_, i) => i);
  for (let i = 1; i <= m; i++) { const cur = [i]; let rowMin = i; for (let j = 1; j <= n; j++) { cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); rowMin = Math.min(rowMin, cur[j]); } if (rowMin >= max) return max; prev = cur; }
  return prev[n];
}
const fmtN = n => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
/* оценка «примерно N»: индекс большой, корпус наш — малая видимая часть; при листании дальше честно говорим, что остальное похоже */
const estimate = (n, q) => n <= 3 ? n : Math.round(Math.min(n, 400) ** 1.2 * (40 + 60 * rnd('est', q)));

/* ---------- выдача ---------- */
export function nordSearch(query, page = 1, ctx = {}) {
  const idx = nordIndex(ctx.gen), q = parseQuery(query);
  if (!q.terms.length && !q.site) return { engine: 'Nordindex', host: 'nordindex.is', query, total: 0, items: [], text: 'Пустой запрос.' };
  const res = rank(idx, q), per = 10, pg = Math.max(1, Math.floor(page) || 1);
  const items = res.slice((pg - 1) * per, pg * per).map(({ e }) => ({ title: e.d.title, url: e.d.url, date: e.d.updated || e.d.t, lang: e.d.lang, site: e.d.site, snippet: snippet(e, q), cache: 'https://nordindex.is/cache?u=' + encodeURIComponent(e.d.url), seen: e.d.seen }));
  return { engine: 'Nordindex', host: 'nordindex.is', query, total: res.length, estimate: estimate(res.length, query), page: pg, pages: Math.ceil(res.length / per), items, suggest: res.length ? null : suggest(idx, query), frozen: ANCHOR.indexFrozen };
}
export function wandSearch(query, page = 1, now) {
  const idx = wandIndex(now), q = parseQuery(query);
  if (!q.terms.length && !q.site) return { engine: 'Wanderer', host: 'wanderer-index.nz', query, total: 0, items: [] };
  const res = rank(idx, q, { strict: true }), per = 10, pg = Math.max(1, Math.floor(page) || 1);
  const items = res.slice((pg - 1) * per, pg * per).map(({ e }) => ({ title: e.d.title, url: e.d.url, date: e.d.updated || e.d.t, site: e.d.site, snippet: snippet(e, q, 160), cache: 'https://wanderer-index.nz/cache?u=' + encodeURIComponent(e.d.url), seen: e.d.seen, live: !SITES[e.d.site]?.death }));
  return { engine: 'Wanderer', host: 'wanderer-index.nz', query, total: res.length, page: pg, pages: Math.ceil(res.length / per), items };
}
/* текст выдачи — как его видит читающий (в инструменте поиска и на странице поисковика) */
export function renderResults(r, lang = 'ru') {
  if (r.engine === 'Nordindex') {
    const ru = lang === 'ru';
    const W = ru ? { about: 'примерно ', res: ' результатов', none: 'ничего не найдено', for: ' по запросу «', end: '»', pg: ' · страница ', upd: 'Индекс обновлён в последний раз: ', mean: 'Возможно, вы имели в виду: «', try: 'Попробуйте другие слова или уберите кавычки.', omit: 'Чтобы показать наиболее подходящие результаты, часть страниц, очень похожих на уже показанные, скрыта.', shown: ' Показано: ', more: 'Ещё результаты: страница ', cache: 'кэш: ' }
      : { about: 'about ', res: ' results', none: 'no results', for: ' for "', end: '"', pg: ' · page ', upd: 'Index last updated: ', mean: 'Did you mean: "', try: 'Try different words or remove quotes.', omit: 'In order to show you the most relevant results, some entries very similar to those already displayed were omitted.', shown: ' Shown: ', more: 'More results: page ', cache: 'cached: ' };
    const cnt = !r.total ? W.none : r.total <= 3 ? (ru ? 'найдено: ' + plural(r.total, 'результат', 'результата', 'результатов') : r.total + ' result' + (r.total > 1 ? 's' : '')) : W.about + (ru ? plural(r.estimate, 'результат', 'результата', 'результатов').replace(/^\d+/, fmtN(r.estimate)) : fmtN(r.estimate) + W.res);
    const head = 'Nordindex · ' + cnt + W.for + r.query + W.end + (r.page > 1 ? W.pg + r.page : '') + '\n' + W.upd + utc(r.frozen) + ' UTC';
    if (!r.total) return head + (r.suggest ? '\n' + W.mean + r.suggest + (ru ? '»' : '"') : '') + '\n' + W.try;
    if (!r.items.length) return head + '\n\n' + W.omit + W.shown + r.total + '.';
    return head + '\n\n' + r.items.map((it, i) => ((r.page - 1) * 10 + i + 1) + '. ' + it.title + '\n   ' + it.url + ' · ' + dateIn(it.date, ru && it.lang === 'ru' ? 'ru' : 'en', (SITES[it.site]?.tz ?? 0)) + '\n   ' + it.snippet + '\n   ' + W.cache + it.cache).join('\n\n')
      + (r.page < r.pages ? '\n\n' + W.more + (r.page + 1) : r.total > 10 || r.page > 1 ? '\n\n' + W.omit : '');
  }
  const head = 'Wanderer · ' + (r.total ? r.total + ' found' : 'nothing found') + ' for "' + r.query + '"' + (r.page > 1 ? ' · page ' + r.page : '');
  if (!r.items.length) return head + (r.total ? '' : '\nWanderer only knows hosts that answered its crawler. Try fewer words.');
  return head + '\n\n' + r.items.map((it, i) => ((r.page - 1) * 10 + i + 1) + '. ' + it.title + '\n   ' + it.url + ' · ' + (it.live ? 'answering' : 'last seen ' + utc(it.seen).slice(0, 10)) + '\n   ' + it.snippet + '\n   cache: ' + it.cache).join('\n\n') + (r.page < r.pages ? '\n\nmore: page ' + (r.page + 1) : '');
}
export { norm, hostOf };
