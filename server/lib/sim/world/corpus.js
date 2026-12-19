/* Корпус целиком: страница по адресу «как она выглядела в момент asOf». Источники — рукописные страницы,
   ветки форумов и блоги, живые машины, снимок ленты, достроенные страницы пользователя (gen) */
import { T } from './clock.js';
import { ANCHOR, SITES } from './canon.js';
import { PAGES_RU, feedXml } from './pages-ru.js';
import { PAGES_INTL } from './pages-intl.js';
import { threadPage, threadDocs, THREAD_SITES } from './threads.js';
import { machine, MACHINE_HOSTS, MACHINE_ENTRIES } from './machines.js';

/* адрес к одному виду: https, без www, без хвостового «/», без меток рекламы и якоря */
export function norm(u) {
  let s = String(u || '').trim();
  if (!s) return null;
  if (!/^[a-z][a-z0-9+.-]*:\/\//i.test(s)) s = 'https://' + s.replace(/^\/+/, '');
  let x; try { x = new URL(s); } catch { return null; }
  if (!/^https?:$/.test(x.protocol) || !x.hostname || !/\./.test(x.hostname) && x.hostname !== 'localhost') return null;
  const host = x.hostname.toLowerCase().replace(/^www\./, '').replace(/\.$/, '');
  for (const k of [...x.searchParams.keys()]) if (/^utm_|^fbclid$|^yclid$/i.test(k)) x.searchParams.delete(k);
  const q = x.searchParams.toString();
  const path = (x.pathname.replace(/\/+$/, '') || '');
  return 'https://' + host + (x.port && x.port !== '443' && x.port !== '80' ? ':' + x.port : '') + (path || '/') + (q ? '?' + q : '');
}
export const hostOf = u => { try { return new URL(u).hostname; } catch { return ''; } };

const STATIC = new Map();
for (const p of [...PAGES_RU, ...PAGES_INTL]) {
  const u = norm(p.url), host = hostOf(u);
  STATIC.set(u, { ...p, url: u, site: host, lang: p.lang || SITES[host]?.lang || 'ru' });
}
export const staticPages = () => [...STATIC.values()];
const FEED = { url: 'https://svodka24.ru/rss', site: 'svodka24.ru', title: 'Сводка 24 — главное (RSS)', t: ANCHOR.feedFrozen, lang: 'ru', ctype: 'application/rss+xml; charset=utf-8', raw: true, stale: true };

/* главная страница мёртвого сайта, если её не написали руками: последние материалы на момент asOf */
function siteHome(host, asOf) {
  const site = SITES[host]; if (!site) return null;
  const list = staticPages().filter(p => p.site === host && p.t <= asOf).sort((a, b) => (b.updated || b.t) - (a.updated || a.t));
  if (!list.length) return null;
  const en = site.lang !== 'ru' && site.lang !== 'uk';
  return { url: 'https://' + host + '/', site: host, title: site.name, t: list[list.length - 1].t, updated: list[0].updated || list[0].t, lang: site.lang, home: true,
    body: site.name + '\n\n' + (en ? 'Latest' : 'Последние материалы') + '\n' + list.slice(0, 12).map(p => '[' + p.title + '](' + p.url + ')').join('\n') };
}

/* страница по адресу на момент asOf; ctx = { state, gen } — состояние мира пользователя и достроенные страницы */
export function pageAt(url, asOf, ctx = {}) {
  const u = norm(url); if (!u) return null;
  const x = new URL(u), host = x.hostname, path = x.pathname.replace(/\/+$/, '') || '/';
  if (MACHINE_HOSTS.includes(host)) {
    const r = machine(host, path, x.searchParams, asOf, ctx.state);
    return r && { url: u, site: host, lang: 'en', t: asOf, updated: asOf, live: true, ...r };
  }
  if (THREAD_SITES.includes(host)) {
    const r = threadPage(u, asOf);
    if (r) return { site: host, lang: SITES[host]?.lang || 'ru', ...r };
  }
  if (u === FEED.url || u === 'https://svodka24.ru/rss.xml') return asOf >= FEED.t ? { ...FEED, body: feedXml(), updated: FEED.t } : null;
  const p = STATIC.get(u);
  if (p && p.t <= asOf) return p;
  const g = ctx.gen && ctx.gen[u];
  if (g && g.t <= asOf) return { ...g, url: u, site: host, generated: true };
  if (path === '/') return siteHome(host, asOf);
  return null;
}

/* документы для индекса Nordindex: всё, что поисковик успел обойти к заморозке */
export function nordDocs(gen) {
  const frz = ANCHOR.indexFrozen, out = [];
  const ok = host => SITES[host] && SITES[host].indexed !== false;
  for (const p of staticPages()) if (p.t <= frz && (ok(p.site) || SITES[p.site]?.mode === 'stale')) out.push({ ...p, seen: Math.min(frz, SITES[p.site]?.death || frz) });
  for (const d of threadDocs(frz)) if (ok(d.site)) out.push({ lang: SITES[d.site]?.lang, ...d, seen: Math.min(frz, SITES[d.site]?.death || frz) });
  for (const host of Object.keys(SITES)) if (ok(host) && !STATIC.has('https://' + host + '/') && !THREAD_SITES.includes(host)) { const h = siteHome(host, frz); if (h) out.push({ ...h, seen: Math.min(frz, SITES[host].death || frz) }); }
  for (const e of MACHINE_ENTRIES) { const r = pageAt(e, frz - 3600e3); if (r) out.push({ ...r, url: norm(e), seen: frz - 3600e3 }); }
  for (const [u, g] of Object.entries(gen || {})) if (g.t <= frz && ok(hostOf(u))) out.push({ ...g, url: u, site: hostOf(u), seen: Math.min(frz, SITES[hostOf(u)]?.death || frz), generated: true });
  return out;
}
/* Wanderer начал обход 1 марта 2027: живые узлы навещает каждые шесть часов, хранит последнюю версию, которую видел */
const W0 = T('2027-03-01 12:00'), STEP = 6 * 3600e3;
export const wanderSeen = (death, now) => { const lim = Math.min(death ?? now, now); return lim < W0 ? null : W0 + Math.floor((lim - W0) / STEP) * STEP; };
export function wandererDocs(now) {
  const out = [];
  for (const host of Object.keys(SITES)) {
    const s = SITES[host], seen = wanderSeen(s.death, now);
    if (!seen || MACHINE_HOSTS.includes(host)) continue;
    if (s.death && s.death < T('2027-03-12')) continue; /* сайты, умершие в первую ночь, Wanderer застал только до войны — их он давно вычистил */
    for (const p of staticPages()) if (p.site === host && p.t <= seen) out.push({ ...p, seen });
    if (THREAD_SITES.includes(host)) for (const d of threadDocs(seen)) if (d.site === host && !d.light) out.push({ lang: s.lang, ...d, seen });
  }
  const last = wanderSeen(null, now);
  for (const e of MACHINE_ENTRIES) { const r = pageAt(e, last); if (r) out.push({ ...r, url: norm(e), seen: last }); }
  return out;
}
/* кэшированная копия: у Nordindex — на момент заморозки (или смерти сайта), у Wanderer — на последний обход */
export function cachedAt(engine, url, now, ctx = {}) {
  const u = norm(url); if (!u) return null;
  const host = hostOf(u), s = SITES[host];
  if (engine === 'nordindex') {
    if (!s || s.indexed === false && s.mode !== 'stale' && !MACHINE_HOSTS.includes(host)) return null;
    const seen = Math.min(ANCHOR.indexFrozen - 3600e3, s.death ? s.death : Infinity);
    const r = pageAt(u, seen, { gen: ctx.gen });
    return r && { ...r, seen };
  }
  if (!s) return null;
  if (s.death && s.death < T('2027-03-12')) return null;
  const seen = wanderSeen(s.death, now); if (!seen) return null;
  const r = pageAt(u, seen, { gen: ctx.gen });
  return r && { ...r, seen };
}
