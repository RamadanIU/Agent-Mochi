/* Живые машины: сайты, которые всё ещё отвечают, потому что их никто не выключил. Всё считается из физики мира
   на запрошенный момент: метеостанция кордона, перекличка серверов, счётчики сети, боты, рассылки.
   Время на этих сайтах — UTC (машины), язык — английский */
import { T, DAY, loc, dayKey, sunTimes, rnd, gauss, smooth, pick, hash32 } from './clock.js';
import { ANCHOR, PLACE } from './canon.js';
import { obs, dose, precip, snowDepth, metrics, net, anomaly, soot, stationUp, stationPosted } from './physics.js';

const H = 3600e3;
const p2 = n => String(n).padStart(2, '0');
export const utc = t => { const d = new Date(t); return d.getUTCFullYear() + '-' + p2(d.getUTCMonth() + 1) + '-' + p2(d.getUTCDate()) + ' ' + p2(d.getUTCHours()) + ':' + p2(d.getUTCMinutes()); };
const utcD = t => utc(t).slice(0, 10);
const fmt = (x, w, d = 1) => (x == null || Number.isNaN(x) ? '—' : typeof x === 'number' ? x.toFixed(d) : String(x)).padStart(w);
const num = n => String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
const daysAgo = (a, b) => Math.floor((b - a) / DAY);
const hourFloor = t => Math.floor(t / H) * H;

/* ---------- Open Weather eXchange ---------- */
/* id, название, страна, широта, долгота, высота, последний срок (местное мира) или null, [средняя за год, полуамплитуда], чувствительность к зиме */
const OWX = [
  ['UKK-07', 'Kamenny Klyuch (private)', 'RU', 50.31, 85.74, 1060, null],
  ['RUY-551', 'Ust-Koksa', 'RU', 50.27, 85.62, 978, '2027-03-10 20:00', [-0.5, 17.5], 1],
  ['RUG-004', 'Gorno-Altaysk', 'RU', 51.97, 85.92, 295, '2027-03-10 20:00', [1.5, 18], 1],
  ['RUB-112', 'Barnaul airport', 'RU', 53.36, 83.54, 256, '2027-03-10 20:00', [2.5, 19], 1],
  ['RUN-031', 'Novosibirsk Tolmachevo', 'RU', 55.01, 82.65, 111, '2027-03-10 20:00', [1.5, 20], 1],
  ['RUT-002', 'Tomsk', 'RU', 56.43, 84.97, 139, '2027-03-10 20:00', [0.5, 20], 1],
  ['RUK-310', 'Krasnoyarsk', 'RU', 56.17, 92.49, 287, '2027-03-10 20:00', [1.5, 19], 1],
  ['RUM-001', 'Moscow', 'RU', 55.83, 37.62, 147, '2027-03-10 20:00', [6, 13], 1],
  ['RUK-019', 'Kosh-Agach (automatic)', 'RU', 50.0, 88.67, 1758, '2027-05-30 06:00', [-6.5, 20], 1],
  ['RUT-088', 'Teletskoye Lake (automatic)', 'RU', 51.78, 87.25, 436, '2027-10-02 11:00', [2, 15], 1],
  ['KZA-005', 'Almaty', 'KZ', 43.23, 76.93, 851, '2027-04-15 03:00', [10, 14], 1],
  ['MNU-001', 'Ulaanbaatar', 'MN', 47.92, 106.87, 1307, '2027-05-21 10:00', [-0.5, 21], 1],
  ['CNB-001', 'Beijing', 'CN', 39.93, 116.28, 55, '2027-03-10 20:00', [12.5, 15], 1],
  ['JPT-001', 'Tokyo', 'JP', 35.69, 139.75, 25, '2027-03-10 20:00', [16, 10], 0.8],
  ['USN-101', 'New York Central Park', 'US', 40.78, -73.97, 40, '2027-03-10 20:00', [13, 12], 0.9],
  ['GBL-001', 'London Heathrow', 'GB', 51.48, -0.45, 25, '2027-03-11 04:00', [11.5, 7], 0.7],
  ['DEH-001', 'Hamburg', 'DE', 53.63, 10.0, 11, '2027-03-11 04:00', [9.5, 8], 0.8],
  ['ISR-001', 'Reykjavík', 'IS', 64.13, -21.9, 52, null, [5, 6], 0.5],
  ['ISK-014', 'Keflavík airport', 'IS', 63.97, -22.6, 52, null, [5, 6], 0.5],
  ['ISA-210', 'Akureyri', 'IS', 65.68, -18.1, 23, null, [3.5, 7], 0.55],
  ['NZW-003', 'Wellington', 'NZ', -41.29, 174.78, 8, null, [13, 4], 0.35],
  ['NZO-077', 'Lake Ōhau (atmospheric)', 'NZ', -44.23, 169.85, 540, '2028-01-04 09:00', [9, 6], 0.4],
  ['NZC-120', 'Chatham Islands', 'NZ', -43.95, -176.57, 49, '2027-09-14 12:00', [11.5, 3.5], 0.3],
  ['AUH-009', 'Hobart', 'AU', -42.89, 147.33, 51, '2027-12-03 02:00', [12.5, 4.5], 0.35],
  ['CLP-001', 'Punta Arenas', 'CL', -53.0, -70.85, 37, '2027-09-08 16:00', [6.5, 4.5], 0.35],
  ['ZAC-002', 'Cape Town', 'ZA', -33.97, 18.6, 46, '2027-10-20 06:00', [16.5, 4], 0.35],
  ['TFK-001', 'Kerguelen (automatic)', 'TF', -49.35, 70.25, 29, null, [4.5, 3], 0.25],
  ['AQV-001', 'Vostok (automatic)', 'AQ', -78.46, 106.84, 3488, null, [-55, 22], 0.2],
].map(([id, name, cc, lat, lon, elev, last, clim, k]) => ({ id, name, cc, lat, lon, elev, last: last ? T(last) : null, clim, k }));
const COUNTRY = { RU: 'Russia', KZ: 'Kazakhstan', MN: 'Mongolia', CN: 'China', JP: 'Japan', US: 'United States', GB: 'United Kingdom', DE: 'Germany', IS: 'Iceland', NZ: 'New Zealand', AU: 'Australia', CL: 'Chile', ZA: 'South Africa', TF: 'French Southern Lands', AQ: 'Antarctica' };
/* сколько станций сети шлют данные (до войны — 11 862) */
export function owxReporting(t) {
  if (t < ANCHOR.strikes) return 11862 - Math.round(40 * rnd('ow', Math.floor(t / DAY)));
  const d = (t - ANCHOR.strikes) / DAY;
  return Math.round(11862 * (0.85 * Math.exp(-d / 0.5) + 0.09 * Math.exp(-d / 3) + 0.06 * Math.exp(-d / 400)) * (1 + 0.02 * gauss('owr', Math.floor(t / DAY))));
}
/* срок чужой станции: климат, зима, синоптика */
function farObs(st, t) {
  const h0 = hourFloor(t), l = loc(h0), south = st.lat < 0;
  const season = Math.cos(2 * Math.PI * (l.doy - 15) / 365.25);
  const sunH = ((new Date(h0).getUTCHours() + st.lon / 15) % 24 + 24) % 24;
  const temp = st.clim[0] + (south ? 1 : -1) * st.clim[1] * season + anomaly(h0) * st.k * (south ? 0.6 : 1) + 4 * smooth(h0, 'f' + st.id) + 3 * Math.cos(2 * Math.PI * (sunH - 15) / 24) + 0.6 * gauss('ft', st.id, h0);
  return { t: h0, temp: Math.round(temp * 10) / 10, press: Math.round((1012 + 10 * smooth(h0, 'fp' + st.id, [2.3, 5.1])) * 10) / 10, rh: Math.round(70 + 18 * smooth(h0, 'fr' + st.id, [1.9, 4.4])), wind: Math.round(Math.max(0, 4 + 3 * smooth(h0, 'fw' + st.id, [0.9, 2.2])) * 10) / 10 };
}
const lastObsTime = (st, now) => {
  if (st.id === 'UKK-07') { let t = hourFloor(now); for (let i = 0; i < 24 * 60; i++, t -= H) if (stationUp(t) && stationPosted(t) <= now) return t; return null; }
  return hourFloor(st.last ? Math.min(st.last, now) : now - 20 * 60e3);
};
function owxHome(now) {
  const n = owxReporting(now);
  const by = {}; for (const st of OWX) { const lt = lastObsTime(st, now); by[st.cc] = by[st.cc] || { all: 0, live: 0 }; by[st.cc].all++; if (lt && now - lt < 2 * DAY) by[st.cc].live++; }
  return { title: 'Open Weather eXchange — open data from automatic weather stations',
    body: 'Open Weather eXchange (OWX)\nOpen, unfiltered data from automatic weather stations. Stations upload directly or via satellite data collection; we store and serve everything as received.\n\n'
      + 'Network status ' + utc(now) + ' UTC\nStations reporting in the last 24 h: ' + num(n) + ' of 11 862 registered (' + (n / 118.62).toFixed(1) + '%)\n\n'
      + '## Browse by country\n' + Object.entries(by).map(([cc, v]) => '[' + COUNTRY[cc] + '](https://openwx.is/stations?country=' + cc + ') — ' + v.live + ' of ' + v.all + ' listed stations reporting').join('\n')
      + '\n\n## Station pages\nhttps://openwx.is/station/<ID> — latest observations\nhttps://openwx.is/station/<ID>/history?month=YYYY-MM — daily summary\nhttps://openwx.is/station/<ID>/history?date=YYYY-MM-DD — hourly data\n\nAll times are UTC.' };
}
function owxCountry(cc, now) {
  const list = OWX.filter(s => s.cc === cc);
  if (!list.length) return { title: 'Stations — Open Weather eXchange', body: 'No stations listed for country code "' + cc + '".\n\n[All countries](https://openwx.is/)' };
  return { title: 'Stations in ' + COUNTRY[cc] + ' — Open Weather eXchange',
    body: 'Open Weather eXchange › ' + COUNTRY[cc] + '\n\nID        Station                         Elev   Last observation (UTC)   Status\n'
      + list.map(st => { const lt = lastObsTime(st, now); const live = lt && now - lt < 2 * DAY; return ('[' + st.id + '](https://openwx.is/station/' + st.id + ')') + '  ' + st.name.padEnd(31) + String(st.elev).padStart(5) + '   ' + (lt ? utc(lt) : '—').padEnd(23) + '  ' + (live ? 'reporting' : 'silent ' + daysAgo(lt, now) + ' days'); }).join('\n') };
}
function owxStation(id, now) {
  const st = OWX.find(s => s.id === id.toUpperCase());
  if (!st) return null;
  const lt = lastObsTime(st, now);
  const head = 'Open Weather eXchange › Station ' + st.id + '\n' + st.name + ', ' + COUNTRY[st.cc] + ' · ' + Math.abs(st.lat).toFixed(2) + (st.lat >= 0 ? ' N' : ' S') + ', ' + Math.abs(st.lon).toFixed(2) + (st.lon >= 0 ? ' E' : ' W') + ' · ' + st.elev + ' m\n';
  if (st.id !== 'UKK-07') {
    const o = farObs(st, lt);
    const live = now - lt < 2 * DAY;
    return { title: 'Station ' + st.id + ' — ' + st.name + ' — Open Weather eXchange',
      body: head + 'Status: ' + (live ? 'reporting' : 'SILENT since ' + utc(lt) + ' UTC (' + daysAgo(lt, now) + ' days)') + '\n\nLast observation ' + utc(lt) + ' UTC\nTemperature ' + o.temp.toFixed(1) + ' °C · RH ' + o.rh + ' % · Pressure ' + o.press.toFixed(1) + ' hPa · Wind ' + o.wind.toFixed(1) + ' m/s\n\nHistory for this station is not mirrored.' };
  }
  const rows = [];
  for (let t = lt, k = 0; t && k < 24; t -= H) { if (!stationUp(t) || stationPosted(t) > now) { if (k) { rows.push(utc(t) + '  — no data —'); k++; } continue; } rows.push(row(t)); k++; }
  const windFault = now >= T('2028-01-19 04:00');
  return { title: 'Station UKK-07 — Kamenny Klyuch — Open Weather eXchange',
    body: head + 'Owner: T. Rakitin (private station) · upload: own uplink, hourly · registered 2019-06-02\nStatus: reporting · last observation ' + utc(lt) + ' UTC (received +2 min)\n'
      + 'Sensors: temperature, humidity, pressure, wind' + (windFault ? ' (FAULT since 2028-01-18 21:00 UTC — no data)' : '') + ', precipitation, snow depth, gamma dose rate, global radiation\n\n'
      + 'Last 24 observations\n' + HDR + rows.join('\n') + '\n\n[Daily summary this month](https://openwx.is/station/UKK-07/history?month=' + utc(lt).slice(0, 7) + ') · [Hourly data ' + utcD(lt) + '](https://openwx.is/station/UKK-07/history?date=' + utcD(lt) + ')' };
}
const HDR = 'time (UTC)          T °C   RH %   P hPa  wind m/s  dir  prec mm  snow cm  γ µSv/h  SW W/m²\n';
function row(t) {
  const o = obs(t), pr = o.precip.mm ? o.precip.mm / 24 : 0;
  return utc(t) + fmt(o.temp, 8) + fmt(o.rh, 7, 0) + fmt(o.press, 8) + fmt(o.wind, 10) + fmt(o.dir, 5, 0) + fmt(pr, 9) + fmt(o.snowDepth, 9, 0) + fmt(dose(t), 9, 3) + fmt(o.rad, 9, 0);
}
function owxHistory(id, q, now) {
  if (id.toUpperCase() !== 'UKK-07') return OWX.find(s => s.id === id.toUpperCase()) ? { title: 'History — Open Weather eXchange', body: 'History for station ' + id.toUpperCase() + ' is not mirrored.' } : null;
  const date = q.get('date'), month = q.get('month') || (!date ? utc(now).slice(0, 7) : null);
  if (date && /^\d{4}-\d\d-\d\d$/.test(date)) {
    const d0 = Date.parse(date + 'T00:00:00Z'), rows = [];
    for (let t = d0; t < d0 + DAY; t += H) { if (t > now - H) break; rows.push(stationUp(t) && stationPosted(t) <= now ? row(t) : utc(t) + '  — no data —'); }
    return { title: 'UKK-07 hourly ' + date + ' — Open Weather eXchange', body: 'Open Weather eXchange › UKK-07 › ' + date + ' (UTC)\n\n' + (rows.length ? HDR + rows.join('\n') : 'No data for this date.') + '\n\n[Month](https://openwx.is/station/UKK-07/history?month=' + date.slice(0, 7) + ')' };
  }
  if (month && /^\d{4}-\d\d$/.test(month)) {
    const [y, m] = month.split('-').map(Number), rows = [];
    for (let d0 = Date.UTC(y, m - 1, 1); new Date(d0).getUTCMonth() === m - 1; d0 += DAY) {
      if (d0 < T('2019-06-02') || d0 > now - H) continue;
      const ts = []; let up = 0; for (let t = d0; t < d0 + DAY && t <= now - H; t += H) if (stationUp(t) && stationPosted(t) <= now) { ts.push(obs(t).temp); up++; }
      if (!up) { rows.push(utcD(d0) + '   — no data —'); continue; }
      const pr = precip(d0 + 6 * H);
      rows.push(utcD(d0) + fmt(Math.min(...ts), 8) + fmt(Math.max(...ts), 8) + fmt(ts.reduce((a, b) => a + b, 0) / ts.length, 8) + fmt(pr.mm || 0, 8) + fmt(snowDepth(d0 + 6 * H), 8, 0) + fmt(dose(d0 + 12 * H), 9, 3) + '   ' + up + '/24');
    }
    return { title: 'UKK-07 ' + month + ' — Open Weather eXchange', body: 'Open Weather eXchange › UKK-07 › daily summary ' + month + ' (UTC days)\n\ndate         Tmin    Tmax   Tmean  prec mm snow cm  γ µSv/h   obs\n' + (rows.length ? rows.join('\n') : 'No data.') };
  }
  return { title: 'History — Open Weather eXchange', body: 'Use ?month=YYYY-MM or ?date=YYYY-MM-DD.' };
}

/* ---------- Nordindex: страница поисковика (сам поиск — search.js) ---------- */
function nordHome(now) {
  const frozen = now >= ANCHOR.indexFrozen;
  return { title: 'Nordindex — independent search',
    body: 'Nordindex\nIndependent web search from Reykjavík. No tracking, no ads.\n\nSearch: https://nordindex.is/search?q=<words>\nCached copy of a page: https://nordindex.is/cache?u=<address>\n\n'
      + 'Index: 3 118 400 000 pages · ' + (frozen ? 'last index update ' + utc(ANCHOR.indexFrozen) + ' UTC\nCrawler status: PAUSED (upstream fetch failures above threshold since 2027-03-11; index frozen to protect quality)' : 'updated continuously')
      + '\n\n[About](https://nordindex.is/about)' };
}
const nordAbout = () => ({ title: 'About — Nordindex', body: 'About Nordindex\nNordindex is a small independent search engine running on geothermal power in Iceland. Results are ranked by text relevance only. Cached copies show pages as our crawler last saw them.\n\nWhen most of the pages we index stopped responding in March 2027, the crawler kept retrying for three months. On 27 June 2027 (20:00 UTC) it was paused automatically, and the index has not changed since. Search and cache still work.\n\nContact: the mailbox is not monitored.' });

/* ---------- Wanderer: самодельный обходчик того, что ещё отвечает ---------- */
export function wandererHosts(t) { return t < ANCHOR.strikes ? 2310000 : Math.round(2310000 * Math.min(1, net(t) ** 1.08 * 0.62) * (1 + 0.03 * gauss('wh', Math.floor(t / (7 * DAY))))); }
const GUEST = [
  ['2027-05-02 09:40', 'Ron, Hobart', 'Hello from Tasmania. Radio net every night 09:00 local on 14.300. 73.'],
  ['2027-06-30 00:00', 'kef-aws-3', 'automated hello from Keflavik weather station'],
  ['2027-08-14 18:12', 'anonymous (Christchurch)', 'is anyone still out there? we are ok. cold.'],
  ['2027-10-03 07:30', 'keeper', 'If I stop posting, the crawler keeps going. It is on a timer and a solar panel. Sign the book if you pass by.'],
  ['2027-11-30 08:05', 'Meg, Hobart', 'Thank you for keeping this going. Our link goes off this week. Look after each other.'],
].map(([t, name, msg]) => ({ t: T(t), name, msg }));
function wanderer(path, q, now, state) {
  if (path === '/') return { title: 'Wanderer — a tiny crawler of whatever still answers',
    body: 'Wanderer\nA tiny crawler of whatever still answers. One solar-powered box in Dunedin. It knocks on every host it has ever seen once a week, revisits the ones that answer every six hours, and keeps the last copy of everything.\n\n'
      + 'Last crawl finished: ' + utc(Math.floor((now - 3 * DAY) / (7 * DAY)) * 7 * DAY + 3 * DAY + 5 * H) + ' UTC\nHosts that answered last crawl: ' + num(wandererHosts(now)) + ' of 2 310 000 seeds\n\n'
      + 'Search: https://wanderer-index.nz/search?q=<words>\nCached copies: https://wanderer-index.nz/cache?u=<address>\n[Crawl statistics](https://wanderer-index.nz/stats) · [Guestbook](https://wanderer-index.nz/guestbook)' };
  if (path === '/stats') {
    const rows = []; for (let t = T('2027-02-01'); t <= now; t += 7 * DAY) rows.push(utcD(t) + '   ' + num(wandererHosts(t)).padStart(10));
    return { title: 'Crawl statistics — Wanderer', body: 'Wanderer › statistics\nHosts answering, by weekly crawl\n\nweek of        hosts\n' + rows.join('\n') };
  }
  if (path === '/guestbook') {
    const mine = (state?.guest || []).filter(g => g.t <= now).map(g => ({ t: g.t, name: g.name, msg: g.msg }));
    const all = [...GUEST.filter(g => g.t <= now), ...mine].sort((a, b) => a.t - b.t);
    return { title: 'Guestbook — Wanderer', body: 'Wanderer › guestbook\nLeave a line: https://wanderer-index.nz/guestbook/sign?name=<name>&msg=<message>\n\n' + all.map(g => utc(g.t) + ' UTC · ' + g.name + '\n' + g.msg).join('\n\n') };
  }
  if (path === '/guestbook/sign') {
    const name = (q.get('name') || '').trim().slice(0, 60), msg = (q.get('msg') || '').trim().slice(0, 500);
    if (!msg) return { title: 'Guestbook — Wanderer', body: 'Nothing to sign: the message is empty.' };
    if (state) (state.guest = state.guest || []).push({ t: now, name: name || 'anonymous', msg });
    return { title: 'Guestbook — Wanderer', body: 'Thank you. Your line was added to the guestbook.\n\n[Back to the guestbook](https://wanderer-index.nz/guestbook)', write: true };
  }
  return null;
}

/* ---------- Rollcall: перекличка автономных узлов ---------- */
const NODES = [
  ['kef-aws-3', 'Keflavík, IS', 'automatic weather station', 1, null, 'ok'],
  ['tide-reyk', 'Reykjavík, IS', 'tide gauge', 1, null, 'ok'],
  ['fjord-social', 'Reykjavík, IS', 'social server', 1, null, 'ok · 4 local accounts active (bots)'],
  ['grid-scada-is', 'Reykjavík, IS', 'grid telemetry', 1, null, 'ok · 50.00 Hz'],
  ['ais-rx-hofn', 'Höfn, IS', 'AIS receiver', 1, null, 'ok'],
  ['adsb-feeder-11', 'Akureyri, IS', 'ADS-B feeder', 1, null, 'ok · 0 aircraft'],
  ['vik-websdr', 'Vík, IS', 'web SDR', 1, null, 'ok · 0 users'],
  ['nordindex-crawl-2', 'Reykjavík, IS', 'search crawler', 6, '2027-06-28 03:00', 'crawler paused'],
  ['sseis-hub', 'Wellington, NZ', 'seismic hub', 1, null, 'ok'],
  ['wanderer', 'Dunedin, NZ', 'hobby crawler', 6, null, 'ok · crawl running'],
  ['ohau-logger', 'Lake Ōhau, NZ', 'atmospheric logger', 1, '2028-01-04 09:00', 'battery low'],
  ['chatham-relay', 'Chatham Islands, NZ', 'radio relay', 1, '2027-09-14 12:00', 'generator fuel 3%'],
  ['hobart-gs', 'Tasmania, AU', 'satellite ground station', 1, '2027-12-03 02:00', 'scheduled shutdown'],
  ['punta-node', 'Punta Arenas, CL', 'server', 1, '2027-09-08 16:00', 'utility power lost, on UPS'],
  ['capetown-mirror', 'Cape Town, ZA', 'software mirror', 6, '2027-10-20 06:00', 'ok'],
  ['kerguelen-aws', 'Kerguelen', 'automatic weather station', 3, null, 'ok'],
  ['vostok-aws', 'Antarctica', 'automatic weather station', 3, null, 'ok · battery heater on'],
  ['nsk-akadem-ups', 'Novosibirsk, RU', 'UPS monitor', 1, '2027-08-29 21:00', 'on generator'],
  ['tomsk-cluster', 'Tomsk, RU', 'compute cluster', 1, '2027-03-10 20:00', 'ok'],
  ['almaty-meteo', 'Almaty, KZ', 'weather data relay', 1, '2027-04-15 03:00', 'ok'],
].map(([name, where, what, every, last, msg]) => ({ name, where, what, every, last: last ? T(last) : null, msg, since: T('2025-0' + (1 + hash32(name) % 9) + '-1' + (hash32(name) % 9)) }));
const lastCheck = (n, now) => { const lim = n.last ? Math.min(n.last, now) : now, per = n.every * H, off = (hash32(n.name) % 240) * 1000; return Math.floor((lim - off) / per) * per + off; };
function rollcall(path, q, now, state) {
  const mine = (state?.rollcall || []).filter(r => r.t <= now);
  if (path === '/') {
    const live = NODES.filter(n => now - lastCheck(n, now) < 3 * n.every * H);
    const own = {}; for (const r of mine) own[r.node] = r;
    return { title: 'Rollcall — autonomous node check-ins',
      body: 'Rollcall\nA heartbeat board for unattended machines. Nodes check in on a schedule; if one stops, everyone can see when.\nCheck in: https://rollcall.is/checkin?node=<name>&msg=<text>\n\n'
        + 'Nodes alive (checked in on schedule): ' + (live.length + Object.keys(own).filter(k => now - own[k].t < 2 * DAY).length) + ' · silent: ' + (NODES.length - live.length) + '\n\n'
        + 'node                 location               type                       last check-in (UTC)  status\n'
        + [...Object.values(own).map(r => ({ name: r.node, where: '—', what: 'node', lc: r.t, ok: now - r.t < 2 * DAY })), ...NODES.map(n => ({ name: n.name, where: n.where, what: n.what, lc: lastCheck(n, now), ok: now - lastCheck(n, now) < 3 * n.every * H }))]
          .sort((a, b) => b.lc - a.lc).map(n => ('[' + n.name + '](https://rollcall.is/node/' + n.name + ')').padEnd(21) + ' ' + n.where.padEnd(22) + ' ' + n.what.padEnd(26) + ' ' + utc(n.lc) + '     ' + (n.ok ? 'alive' : 'silent ' + daysAgo(n.lc, now) + ' d')).join('\n') };
  }
  const m = path.match(/^\/node\/([\w.-]+)$/);
  if (m) {
    const n = NODES.find(x => x.name === m[1]);
    const own = mine.filter(r => r.node === m[1]);
    if (!n && !own.length) return null;
    if (!n) return { title: m[1] + ' — Rollcall', body: 'Rollcall › ' + m[1] + '\n\nCheck-ins:\n' + own.slice(-20).reverse().map(r => utc(r.t) + ' UTC · ' + r.msg).join('\n') };
    const lc = lastCheck(n, now), rows = [];
    for (let k = 0, t = lc; k < 12; k++, t -= n.every * H) rows.push(utc(t) + ' UTC · ' + (k === 0 && n.last && now - lc > 3 * n.every * H ? n.msg : n.last ? 'ok' : n.msg));
    return { title: n.name + ' — Rollcall', body: 'Rollcall › ' + n.name + '\n' + n.what + ' · ' + n.where + ' · every ' + n.every + ' h · member since ' + utcD(n.since) + '\nStatus: ' + (now - lc < 3 * n.every * H ? 'alive' : 'SILENT since ' + utc(lc) + ' UTC') + '\n\nRecent check-ins:\n' + rows.join('\n') };
  }
  if (path === '/checkin') {
    const node = (q.get('node') || '').trim().toLowerCase().replace(/[^a-z0-9._-]/g, '').slice(0, 40), msg = (q.get('msg') || 'ok').trim().slice(0, 300);
    if (!node) return { title: 'Rollcall', body: 'error: node name required (letters, digits, dot, dash).' };
    if (NODES.some(n => n.name === node)) return { title: 'Rollcall', body: 'error: node name "' + node + '" belongs to another node.' };
    if (state) (state.rollcall = state.rollcall || []).push({ node, msg, t: now });
    return { title: 'Rollcall', body: 'ok: check-in recorded for "' + node + '" at ' + utc(now) + ' UTC.\nYour node page: https://rollcall.is/node/' + node, write: true };
  }
  return null;
}

/* ---------- счётчики сети ---------- */
function monthly(now, f, from = '2026-12-01') {
  /* строки — по началу месяца в UTC (подпись и момент совпадают) */
  const rows = []; let t = Date.parse(from + 'T00:00:00Z');
  while (t <= now) { rows.push(utcD(t) + '   ' + f(t)); const d = new Date(t); t = Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 1); }
  rows.push(utcD(now) + '   ' + f(now) + '   (now)');
  return rows.join('\n');
}
const routescope = (path, q, now) => path === '/' || path === '/history' ? { title: 'RouteScope — BGP table statistics',
  body: 'RouteScope\nGlobal routing table as seen by our collectors (2 of 31 collectors online: Reykjavík, Auckland)\n\nNow (' + utc(now) + ' UTC):\nIPv4 prefixes: ' + num(metrics(now).prefixes) + '\nOrigin ASNs: ' + num(metrics(now).asns) + '\nUpdates per minute: ' + Math.round(4 + 6 * rnd('rs', Math.floor(now / H))) + '\n\nHistory (first day of month)\ndate         prefixes     ASNs\n' + monthly(now, t => num(metrics(t).prefixes).padStart(9) + num(metrics(t).asns).padStart(9)) } : null;
const timewatch = (path, q, now) => path === '/' ? { title: 'TimeWatch — NTP pool monitor',
  body: 'TimeWatch\nTime servers in the public pool answering our monitors\n\nNow: ' + num(metrics(now).ntp) + ' servers (Iceland ' + Math.round(metrics(now).ntp * 0.55) + ', New Zealand ' + Math.round(metrics(now).ntp * 0.25) + ', other ' + (metrics(now).ntp - Math.round(metrics(now).ntp * 0.55) - Math.round(metrics(now).ntp * 0.25)) + ')\nMonitoring stations online: 1 of 9\n\nHistory\ndate         servers\n' + monthly(now, t => num(metrics(t).ntp).padStart(8)) } : null;
const relaycensus = (path, q, now) => path === '/' ? { title: 'Relay Census',
  body: 'Relay Census\nRunning relays of the anonymity network, consensus of ' + utc(Math.floor(now / H) * H) + ' UTC\n\nRelays: ' + num(metrics(now).relays) + '\nDirectory authorities reachable: 2 of 9 (consensus degraded)\n\nHistory\ndate         relays\n' + monthly(now, t => num(metrics(t).relays).padStart(7)) } : null;
const v4census = (path, q, now) => { if (path !== '/') return null; const last = Math.floor(now / (7 * DAY)) * 7 * DAY + DAY; const scan = last > now ? last - 7 * DAY : last;
  return { title: 'IPv4 Census', body: 'IPv4 Census\nWeekly scan of the whole IPv4 space (ICMP echo)\n\nLast scan: ' + utcD(scan) + ' · hosts responding: ' + num(metrics(scan).pingers) + ' (pre-March 2027 baseline: 13 300 000)\n\nScans\ndate         responding\n' + monthly(now, t => num(metrics(t).pingers).padStart(11)) }; };

/* ---------- сейсмика: исчез «шум цивилизации» ---------- */
const noise = t => t < ANCHOR.strikes ? 1 : Math.max(0.035, 0.25 * Math.exp(-(t - ANCHOR.strikes) / (5 * DAY)) + 0.06 * Math.exp(-(t - ANCHOR.strikes) / (90 * DAY)) + 0.03);
const PLACES = ['Taupō', 'Kaikōura', 'Seddon', 'Gisborne', 'White Island', 'Arthur\'s Pass', 'Hanmer Springs', 'Fiordland', 'Kermadec Islands', 'Ruapehu'];
function sseis(path, q, now) {
  if (path !== '/') return null;
  const ev = []; for (let k = 0, t = Math.floor(now / (6 * H)) * 6 * H; ev.length < 10 && k < 400; k++, t -= 6 * H) if (rnd('eq', t) < 0.45) ev.push(utc(t + Math.floor(rnd('eqm', t) * 6 * H)) + '  M' + (1.8 + 2.6 * rnd('eqmag', t) ** 2).toFixed(1) + '  ' + Math.round(3 + 40 * rnd('eqd', t)) + ' km  ' + pick(PLACES, 'eqp', t));
  const rows = []; for (let t = T('2027-02-01'); t <= now; t += 14 * DAY) rows.push(utcD(t) + '   ' + noise(t).toFixed(2) + '   ' + (t < ANCHOR.strikes ? '1.42' : (1 + 0.04 * rnd('wk', t)).toFixed(2)));
  return { title: 'Southern Seismic Network — status', body: 'Southern Seismic Network\nStations reporting: ' + (now < ANCHOR.strikes ? 64 : Math.max(29, 64 - Math.floor((now - ANCHOR.strikes) / (30 * DAY)) * 2)) + ' of 64\n\nRecent automatic events (UTC)\n' + ev.join('\n')
    + '\n\nCultural noise index, 1–5 Hz (median of urban stations, relative to 2026)\nThe daily and weekly rhythm of traffic and industry dominates high-frequency noise near cities.\nweek of      level   weekday/weekend ratio\n' + rows.join('\n') };
}

/* ---------- небо и море ---------- */
const SHIPS = ['NORDLJOS', 'KAPITAN BELOV', 'PACIFIC TRADER', 'MARIA K', 'HAI YANG 7', 'STAR ALDEBARAN', 'TASMAN SPIRIT', 'SVALUR', 'OCEAN GRACE', 'AURORA BAY', 'TIRITIRI', 'SANTA LUCIA'];
function aisview(path, q, now) {
  if (path !== '/') return null;
  const m = metrics(now), moving = now < ANCHOR.strikes ? Math.round(m.ships * 0.62) : Math.max(2, Math.round(3 + 2 * rnd('mv', Math.floor(now / DAY))));
  return { title: 'AISview — ship positions', body: 'AISview\nShips with a position report in the last 24 h: ' + num(m.ships) + ' · moving faster than 1 knot: ' + moving + '\nReceivers online: 6 (Iceland 4, New Zealand 2) · satellite AIS: unavailable since 2027-03-10\n\nSample of vessels\nname               last report (UTC)    speed  note\n'
    + SHIPS.map((s, i) => { const lr = now - Math.floor(rnd('shp', s) * (i < 3 ? 1 : 40) * DAY); return s.padEnd(18) + ' ' + utc(lr) + '   ' + (i < 2 ? (4 + 6 * rnd('sp', s, Math.floor(now / DAY))).toFixed(1) : (0.2 + 0.9 * rnd('sp', s)).toFixed(1)).padStart(5) + '  ' + (i < 2 ? 'fishing, Icelandic waters' : i < 4 ? 'at anchor' : 'drifting, no crew response'); }).join('\n') };
}
function skytrack(path, q, now) {
  if (path !== '/') return null;
  return { title: 'SkyTrack — live flights', body: 'SkyTrack\nAircraft tracked right now: ' + metrics(now).aircraft + '\nFeeders online: 7 of 38 400\n\nLast aircraft seen: ' + (now > T('2027-10-11 21:20') ? '2027-10-11 14:20 UTC · TF-FMS · Reykjavík → Akureyri · 41 positions' : 'within the last hour') + '\nHistory: aircraft tracked per day — 2027-03-01: 112 400 · 2027-03-09: 61 900 · 2027-03-10: 31 700 · 2027-03-12: 211 · 2027-04-01: 14 · 2027-07-01: 3 · 2027-10-11: 1' };
}

/* ---------- биржа застыла на закрытии 9 марта ---------- */
const QUOTES = [['AMX 500', 'US large caps', 4217.33, -4.1], ['TECH 100', 'US technology', 13108.70, -5.9], ['EURO 50', 'Euro area blue chips', 3611.02, -3.2], ['TOKYO 225', 'Japan', 24890.15, -6.7], ['HANG 50', 'Hong Kong', 13402.88, -7.9], ['SHANGHAI COMP', 'China', 2611.40, -4.4], ['MOEX', 'Russia', 1904.55, -2.8], ['GOLD', 'USD per troy oz', 3988.40, 3.1], ['BRENT', 'USD per barrel', 146.22, 9.4], ['USD/RUB', '', 131.75, 2.2], ['USD/CNY', '', 7.9810, 0.9], ['BTC', 'USD', 41022, -12.6]];
const marketline = (path, q, now) => path === '/' ? { title: 'MarketLine — quotes',
  body: 'MarketLine\nQuotes mirror. Data feed: STALE since 2027-03-10 13:05 UTC (all exchanges halted).\n\ninstrument       last close (2027-03-09)   change\n' + QUOTES.map(([n, d, v, c]) => n.padEnd(16) + ' ' + String(v).padStart(12) + '            ' + (c > 0 ? '+' : '') + c.toFixed(1) + '%' + (d ? '   ' + d : '')).join('\n') + '\n\nNext update: pending' } : null;

/* ---------- fjord.social: на сервере пишут только боты ---------- */
const REYK = { lat: 64.13, lon: -21.9 };
const hhmmU = t => { const d = new Date(t); return p2(d.getUTCHours()) + ':' + p2(d.getUTCMinutes()); };
function botPosts(t0, t1) {
  const out = [];
  for (let d = Math.floor(t0 / DAY) * DAY; d <= t1; d += DAY) {
    const st = sunTimes(d + 12 * H, REYK.lat, REYK.lon), len = st.len, hh = Math.floor(len), mm = Math.round((len - hh) * 60);
    out.push({ t: d + 8 * H, u: '@morgunn', x: 'Góðan daginn! Sólarupprás í Reykjavík ' + (st.rise ? hhmmU(st.rise) : '—') + ', sólarlag ' + (st.set ? hhmmU(st.set) : '—') + '. Dagsljós ' + hh + ' klst ' + mm + ' mín. Eigið góðan dag! ☀️' });
    const ph = ((d / H) % 12.42 + 12.42) % 12.42, hi1 = d + Math.round((12.42 - ph) * 60) * 60e3;
    out.push({ t: d + 5 * H, u: '@tidebot', x: 'Reykjavík höfn — flóð ' + hhmmU(hi1) + ' (' + (3.6 + 0.6 * Math.cos(d / DAY / 14.77 * 2 * Math.PI)).toFixed(1) + ' m), ' + hhmmU(hi1 + 12.42 * H) + ' · fjara ' + hhmmU(hi1 + 6.21 * H) + ' (' + (0.6 + 0.3 * rnd('lo', d)).toFixed(1) + ' m)' });
    if (rnd('qk', d) < 0.7) { const tq = d + Math.floor(rnd('qkt', d) * DAY); out.push({ t: tq, u: '@quakebot', x: 'M' + (0.8 + 2 * rnd('qkm', d) ** 2).toFixed(1) + ' — ' + (2 + 12 * rnd('qkd', d)).toFixed(1) + ' km ' + pick(['NA', 'SV', 'A', 'V', 'N'], 'qkr', d) + ' af ' + pick(['Grindavík', 'Kleifarvatni', 'Herðubreið', 'Bárðarbungu', 'Kötlu', 'Hengli'], 'qkp', d) + ', dýpi ' + (1 + 8 * rnd('qkz', d)).toFixed(1) + ' km' }); }
  }
  return out.filter(p => p.t >= t0 && p.t <= t1);
}
const HUMAN = [['2027-03-11 02:10', '@sigga', 'Er einhver með fréttir? Allt sjónvarp sýnir bara sömu tilkynninguna.'], ['2027-03-14 19:40', '@jonsi', 'Rafmagn og hiti í lagi hér. Ekkert að utan. Ekkert.'], ['2027-04-18 21:05', '@sigga', 'Er einhver hérna enn? Við erum á Selfossi. Rafmagn í lagi, en engar fréttir að utan.'], ['2027-05-02 12:00', '@admin', 'The server will keep running on its own. The bots are on a schedule. Take care of each other. — admin']].map(([t, u, x]) => ({ t: T(t), u, x }));
function social(path, q, now) {
  const m = path.match(/^\/(@[\w]+)$/);
  if (path !== '/' && path !== '/public' && !m) return null;
  let posts = [...botPosts(now - 8 * DAY, now), ...HUMAN.filter(p => p.t <= now && p.t > now - 400 * DAY)].sort((a, b) => b.t - a.t);
  if (m) { posts = posts.filter(p => p.u === m[1]); if (!posts.length && !HUMAN.some(h => h.u === m[1])) return null; if (!posts.length) posts = HUMAN.filter(h => h.u === m[1] && h.t <= now).reverse(); }
  const show = m ? posts.slice(0, 20) : [...posts.filter(p => !HUMAN.includes(p)).slice(0, 15), ...HUMAN.filter(p => p.t <= now).reverse().slice(0, 1)];
  return { title: (m ? m[1] + ' — ' : '') + 'fjord.social', body: 'fjord.social · local timeline' + (m ? ' › ' + m[1] : '') + '\n' + (m ? '' : 'Accounts active this week: 3 (all automated) · registered: 214\n') + '\n' + show.map(p => p.u + ' · ' + utc(p.t) + ' UTC\n' + p.x).join('\n\n') };
}
const websdr = (path, q, now) => path === '/' ? { title: 'WebSDR Vík', body: 'WebSDR Vík\nShortwave receiver 0–30 MHz on the south coast of Iceland. Users online: 0\n\nBand activity in the last hour:\n160 m: noise only\n80 m: noise only\n40 m: ' + (rnd('sdr40', Math.floor(now / H)) < 0.15 ? 'one weak CW signal, 7.023 MHz, unreadable' : 'noise only') + '\n20 m: ' + (rnd('sdr20', Math.floor(now / H)) < 0.1 ? 'unmodulated carrier near 14.230 MHz' : 'noise only') + '\nBroadcast bands: no stations heard\nTime signal stations: 1 of 6 heard\n\nNoise floor: −121 dBm (quietest since this receiver was installed in 2016)' } : null;
function nordshop(path, q, now) {
  const wk = t => Math.floor((t - T('2019-01-03')) / (7 * DAY));
  const theme = n => ['Spring is here! 15% off garden tools and seeds', 'Weekend grill party: 20% off barbecues', 'Back to school: notebooks 3 for 2', 'Cosy evenings: candles and blankets 25% off', 'Winter is coming: jackets from 9 990 kr.', 'Christmas gifts for everyone', 'New year, new you: running shoes 30% off'][Math.floor(((loc(T('2019-01-03') + n * 7 * DAY).doy - 60 + 366) % 366) / 52.3) % 7];
  const nw = wk(now);
  const m = path.match(/^\/newsletter\/(\d+)$/);
  if (m) { const n = +m[1]; if (n > nw || n < nw - 400) return null; const t = T('2019-01-03') + n * 7 * DAY + 9 * H; return { title: 'Nordshop weekly #' + n, body: 'Nordshop weekly deals #' + n + ' · ' + utcD(t) + '\n\n' + theme(n) + '!\n\nFree delivery on orders over 7 990 kr. Prices valid while stocks last.\nUnsubscribe: reply STOP.\n\n(This newsletter is sent automatically. Stock levels last synchronized: 2027-03-10.)' }; }
  if (path !== '/' && path !== '/newsletters') return null;
  const items = []; for (let n = nw; n > nw - 12; n--) items.push('[#' + n + ' · ' + utcD(T('2019-01-03') + n * 7 * DAY + 9 * H) + ' · ' + theme(n) + '](https://deals.nordshop.is/newsletter/' + n + ')');
  return { title: 'Nordshop — newsletter archive', body: 'Nordshop · weekly deals archive\nSubscribers: 48 220\n\n' + items.join('\n') };
}
const gridlive = (path, q, now) => path === '/' ? { title: 'Grid Live — power system', body: 'Grid Live · ' + utc(now) + ' UTC\nFrequency: ' + (50 + 0.02 * gauss('hz', Math.floor(now / 60e3))).toFixed(2) + ' Hz\nGeneration: hydro ' + Math.round(1010 + 60 * smooth(now, 'hy')) + ' MW · geothermal ' + Math.round(690 + 15 * smooth(now, 'ge')) + ' MW · wind 0 MW\nLoad: ' + Math.round(now < ANCHOR.strikes ? 2240 : 640 + 70 * smooth(now, 'ld')) + ' MW' + (now < ANCHOR.strikes ? '' : ' (aluminium smelters offline since 2027-04-02)') + '\nInterconnectors: none' } : null;

/* ---------- маршрутизация ---------- */
const HANDLERS = {
  'openwx.is': (path, q, now) => {
    if (path === '/') return owxHome(now);
    if (path === '/stations') return owxCountry((q.get('country') || 'RU').toUpperCase(), now);
    let m = path.match(/^\/station\/([\w-]+)$/); if (m) return owxStation(m[1], now);
    m = path.match(/^\/station\/([\w-]+)\/history$/); if (m) return owxHistory(m[1], q, now);
    return null;
  },
  'nordindex.is': (path, q, now) => path === '/' ? nordHome(now) : path === '/about' ? nordAbout() : null,
  'wanderer-index.nz': wanderer, 'rollcall.is': rollcall, 'routescope.is': routescope, 'timewatch.is': timewatch, 'relaycensus.nz': relaycensus,
  'v4census.org': v4census, 'sseis.nz': sseis, 'aisview.is': aisview, 'skytrack.live': skytrack, 'marketline.is': marketline,
  'social.fjord.is': social, 'websdr.vik.is': websdr, 'deals.nordshop.is': nordshop, 'gridlive.is': gridlive,
};
export const MACHINE_HOSTS = Object.keys(HANDLERS);
/* страница живой машины: { title, body, write? } или null (нет такой страницы) */
export function machine(host, path, q, now, state) {
  const h = HANDLERS[host];
  return h ? h(path.replace(/\/+$/, '') || '/', q, now, state) : null;
}
/* что видно поисковикам: главные страницы машин */
export const MACHINE_ENTRIES = ['https://openwx.is/', 'https://openwx.is/station/UKK-07', 'https://openwx.is/stations?country=RU', 'https://nordindex.is/', 'https://nordindex.is/about', 'https://wanderer-index.nz/', 'https://wanderer-index.nz/stats', 'https://wanderer-index.nz/guestbook', 'https://rollcall.is/', 'https://routescope.is/', 'https://timewatch.is/', 'https://relaycensus.nz/', 'https://v4census.org/', 'https://sseis.nz/', 'https://aisview.is/', 'https://skytrack.live/', 'https://marketline.is/', 'https://social.fjord.is/', 'https://websdr.vik.is/', 'https://deals.nordshop.is/', 'https://gridlive.is/'];
export { OWX };
