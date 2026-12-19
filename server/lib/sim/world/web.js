/* Сеть глазами кордона: открыть адрес, получить ответ или ошибку. Чего нет в мире — того нет и в сети:
   неизвестный узел не отвечает (как не отвечает почти всё), содержимое для настоящих организаций не выдумываем.
   Задержки считаем из канала кордона (RTT, потери) — инструмент возвращает их, а контроллер решает, сколько ждать */
import { hash32, rnd, httpDate, DAY } from './clock.js';
import { SITES } from './canon.js';
import { link, serverOff } from './physics.js';
import { norm, hostOf, pageAt, cachedAt } from './corpus.js';
import { nordSearch, wandSearch, renderResults } from './search.js';
import { MACHINE_HOSTS, utc } from './machines.js';

const PART = 6000;
const LOCAL = /^(localhost|127\.\d+\.\d+\.\d+|10\.\d+\.\d+\.\d+|192\.168\.\d+\.\d+|172\.(1[6-9]|2\d|3[01])\.\d+\.\d+|kluch(\.local)?|kedr(\.local)?|router(\.local)?|[\w-]+\.local|[\w-]+\.lan)$/i;
const IP = /^\d+\.\d+\.\d+\.\d+$/;
const kb = n => (n / 1024).toFixed(1).replace('.', ',') + ' КБ';
const sec = ms => (ms / 1000).toFixed(1).replace('.', ',') + ' с';

/* время на ответ: рукопожатия + передача при потерях (TCP: MSS/(RTT·√p)) + работа сервера */
function cost(L, bytes, key, server = 120) {
  const rtt = L.rtt, p = Math.max(0.005, (L.loss || 1) / 100);
  const bw = 1460 / (rtt / 1000 * Math.sqrt(p)); /* байт в секунду */
  return Math.round(5 * rtt + bytes / bw * 1000 + server * (0.6 + 0.8 * rnd('srv', key)));
}
/* ссылки markdown → «текст [n]» и список в конце */
function linkify(body, base) {
  const links = [];
  const text = String(body).replace(/\[([^\]]*)\]\(([^)\s]+)\)/g, (_, t, href) => {
    let abs = href; try { abs = new URL(href, base).href; } catch { }
    let i = links.indexOf(abs); if (i < 0) { links.push(abs); i = links.length - 1; }
    return t + ' [' + (i + 1) + ']';
  });
  return { text, links };
}
function failure(host) {
  const h = hash32('fail|' + host) % 100;
  return h < 55 ? 'dns' : h < 80 ? 'timeout' : h < 90 ? 'refused' : h < 96 ? 'tls' : 'http522';
}
function errText(kind, host, L, key) {
  switch (kind) {
    case 'dns': return { status: 'dns', ms: 4000 + Math.round(5000 * rnd('dns', key)), text: 'Ошибка: не удалось разрешить имя узла ' + host + ' (DNS: SERVFAIL).' };
    case 'timeout': return { status: 'timeout', ms: 30000, text: 'Ошибка: узел ' + host + ' не ответил за 30 с (соединение не установлено).' };
    case 'refused': return { status: 'refused', ms: 2 * L.rtt, text: 'Ошибка: соединение с ' + host + ' отклонено (порт 443).' };
    case 'tls': return { status: 'tls', ms: 3 * L.rtt, text: 'Ошибка TLS при соединении с ' + host + ': рукопожатие прервано (handshake failure).' };
    case 'http522': return { status: 522, ms: 15000 + 6 * L.rtt, text: 'HTTP 522 · ' + host + '\nserver: Nimbus Edge\n\nOrigin server connection timed out. The edge could not reach the origin server for ' + host + '.' };
    case 'http503': return { status: 503, ms: 6 * L.rtt, text: 'HTTP 503 Service Unavailable · ' + host + '\nserver: varnish\n\nGuru Meditation: backend fetch failed.' };
    case 'http502': return { status: 502, ms: 6 * L.rtt, text: 'HTTP 502 Bad Gateway · ' + host + '\nserver: nginx\n\n502 Bad Gateway' };
    default: return { status: 'timeout', ms: 30000, text: 'Ошибка: узел ' + host + ' не ответил за 30 с.' };
  }
}

/* открыть адрес. ctx = { now, state, gen }. Ответ: { ok, status, text, ms, url, title, host, write, part, parts } */
export function open(raw, part = 1, ctx = {}) {
  const now = ctx.now, L = link(now), key = String(raw) + '|' + Math.floor(now / 60e3);
  const u = norm(raw);
  if (!u) return { ok: false, status: 'bad', ms: 0, text: 'Ошибка: некорректный адрес «' + String(raw).slice(0, 200) + '». Нужен адрес вида https://узел/путь.' };
  const host = hostOf(u);
  if (serverOff(now) || !L.up) return { ok: false, status: 'nonet', ms: 50, url: u, host, text: 'Ошибка: сеть недоступна (нет маршрута по умолчанию).' };
  if (LOCAL.test(host)) return { ok: false, status: 'refused', ms: 5, url: u, host, text: 'Ошибка: соединение с ' + host + ' отклонено.' };
  const site = SITES[host];
  const line = 'GET ' + u;

  /* поисковики и их кэш */
  const x = new URL(u);
  if ((host === 'nordindex.is' || host === 'wanderer-index.nz') && (x.pathname === '/search' || x.pathname === '/cache')) {
    const nord = host === 'nordindex.is';
    if (x.pathname === '/search') {
      const q = x.searchParams.get('q') || '', pg = +x.searchParams.get('page') || 1;
      const r = nord ? nordSearch(q, pg, ctx) : wandSearch(q, pg, now);
      return page(u, host, { title: (q ? q + ' — ' : '') + (nord ? 'Nordindex' : 'Wanderer'), body: renderResults(r, 'en'), updated: now }, part, L, key, ctx, { server: nord ? 'nginx' : 'Caddy' });
    }
    const target = x.searchParams.get('u') || '';
    const c = cachedAt(nord ? 'nordindex' : 'wanderer', target, now, ctx);
    if (!c) return page(u, host, { title: 'Cache — ' + (nord ? 'Nordindex' : 'Wanderer'), body: (nord ? 'Nordindex cache: no copy of this address in the index.' : 'Wanderer cache: this address was never seen by the crawler.'), updated: now }, part, L, key, ctx, { status: 404 });
    const head = (nord ? 'Nordindex — cached copy' : 'Wanderer — cached copy') + '\nThis is a copy of ' + c.url + ' as it was on ' + utc(c.seen) + ' UTC. The page may have changed since then.\n────────\n\n';
    return page(u, host, { title: c.title, body: head + c.body, updated: c.seen, raw: c.raw, facts: c.facts }, part, L, key, ctx, { server: nord ? 'nginx' : 'Caddy' });
  }

  /* живые машины */
  if (MACHINE_HOSTS.includes(host)) {
    const p = pageAt(u, now, ctx);
    if (!p) return page(u, host, { title: '404 Not Found', body: '404 Not Found\n\nThe requested URL was not found on this server.', updated: now }, part, L, key, ctx, { status: 404, cert: site?.cert });
    return page(u, host, p, part, L, key, ctx, { cert: site?.cert });
  }
  /* достроенная страница на узле, которого нет в реестре: узел отвечает, пока о нём знает мир */
  const g = ctx.gen && ctx.gen[u];
  if (!site && g && g.t <= now) return page(u, host, { ...g, url: u }, part, L, key, ctx);
  /* сайт из реестра мира */
  if (site) {
    if (site.death && now >= site.death) {
      if (site.mode === 'stale') {
        const p = pageAt(u, site.death + 60e3, ctx);
        if (!p) return { ok: false, status: 504, ms: 15000 + 5 * L.rtt, url: u, host, text: line + '\n→ 504 Gateway Timeout · ' + site.cdn + '\n\nThe origin server for ' + host + ' is unreachable and there is no cached copy of this page at the edge.' };
        return page(u, host, p, part, L, key, ctx, { stale: site, cert: site.cert });
      }
      return { ok: false, url: u, host, ...errText(site.mode || 'timeout', host, L, key) };
    }
    const p = pageAt(u, now, ctx);
    if (p) return page(u, host, p, part, L, key, ctx, { cert: site.cert });
    return page(u, host, { title: '404', body: '404 — страница не найдена.', updated: now }, part, L, key, ctx, { status: 404 });
  }
  /* остальная сеть: не отвечает — каждый узел по-своему, но всегда одинаково */
  if (IP.test(host)) return { ok: false, url: u, host, ...errText(hash32(host) % 3 ? 'timeout' : 'refused', host, L, key) };
  return { ok: false, url: u, host, ...errText(failure(host), host, L, key) };
}

function page(u, host, p, part, L, key, ctx, o = {}) {
  const now = ctx.now;
  const { text, links } = p.raw ? { text: p.body, links: [] } : linkify(p.body, u);
  const bytes = Buffer.byteLength(text) + 2400;
  const parts = Math.max(1, Math.ceil(text.length / PART)), pi = Math.min(Math.max(1, Math.floor(part) || 1), parts);
  let chunk = text.slice((pi - 1) * PART, pi * PART);
  if (pi < parts) { const cut = chunk.lastIndexOf('\n'); if (cut > PART * 0.6) chunk = chunk.slice(0, cut); }
  const status = o.status || 200;
  const head = ['GET ' + u, '→ ' + status + (status === 200 ? ' OK' : status === 404 ? ' Not Found' : '') + ' · ' + kb(bytes) + ' · ' + sec(cost(L, bytes, key))];
  head.push('date: ' + httpDate(now));
  if (o.stale) {
    head.push('server: ' + o.stale.cdn, 'x-cache: HIT, STALE (origin unreachable)', 'age: ' + Math.floor((now - (p.updated || p.t)) / 1000), 'last-modified: ' + httpDate(p.updated || p.t));
  } else {
    head.push('server: ' + (o.server || (MACHINE_HOSTS.includes(host) ? ['nginx', 'Caddy', 'lighttpd'][hash32(host) % 3] : 'nginx')));
    if (p.updated && !p.live) head.push('last-modified: ' + httpDate(p.updated));
  }
  if (p.ctype) head.push('content-type: ' + p.ctype);
  if (o.cert && now > o.cert) head.push('⚠ сертификат узла просрочен с ' + utc(o.cert).slice(0, 10) + '; страница загружена без проверки сертификата.');
  const linkList = links.length ? '\n\nСсылки:\n' + links.map((l, i) => '[' + (i + 1) + '] ' + l).join('\n') : '';
  const tail = parts > 1 ? '\n\n— часть ' + pi + ' из ' + parts + (pi < parts ? '; продолжение — та же страница с part=' + (pi + 1) : '') + ' —' : '';
  return { ok: status === 200, status, ms: cost(L, bytes, key), url: u, host, title: p.title, write: !!p.write, part: pi, parts, facts: p.facts || [], stale: !!o.stale, cert: !!(o.cert && now > o.cert),
    text: head.join('\n') + '\n\n' + (p.title && !p.raw ? p.title + '\n\n' : '') + chunk + (pi === parts ? linkList : '') + tail };
}

/* инструмент поиска: поисковик по умолчанию давно не отвечает; запрос уходит в резервный Nordindex */
export function search(query, page = 1, ctx = {}) {
  const now = ctx.now, L = link(now);
  if (serverOff(now) || !L.up) return { ok: false, ms: 50, text: 'Ошибка: сеть недоступна (нет маршрута по умолчанию).' };
  const r = nordSearch(query, page, ctx);
  const ms = 20000 + cost(L, 9000, 'q|' + query + '|' + Math.floor(now / 60e3), 400);
  return { ok: true, ms, result: r, text: 'Поисковый сервис по умолчанию не ответил за 20 с. Запрос выполнен через резервный: Nordindex (nordindex.is).\n\n' + renderResults(r, 'ru') };
}
export { norm };
export const DAY_MS = DAY;
