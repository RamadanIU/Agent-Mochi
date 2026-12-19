/* Физика мира: ядерная зима, погода автоматической станции, радиация, питание кордона, угасание сети.
   Кривые — по открытым работам о климатических последствиях ядерной войны (Robock et al. 2007, JGR: 150 Тг сажи —
   −7…−8 °C по планете, летом над континентами Северного полушария −20 °C и холоднее, свет у поверхности на 40–60% слабее,
   e-время очищения стратосферы ~4–6 лет; Coupe et al. 2019; Xia et al. 2022, Nature Food). Всё детерминировано:
   один момент мира — одни и те же числа. Ни сети, ни диска, ни настоящих часов */
import { T, DAY, loc, dayStart, dayKey, sunElev, sunTimes, rnd, gauss, smooth } from './clock.js';
import { ANCHOR, PLACE } from './canon.js';

const Z = ANCHOR.strikes, YEAR = 365.25 * DAY;

/* ---------- вмешательство наблюдателя: погода и отключения поверх канона ----------
   withWorld(o, fn) — посчитать fn в мире с поправками o = { id, wx: { 'ГГГГ-ММ-ДД': { dt, kind, mm, sky } }, cuts: [[от, до]] }.
   Поправки действуют только с первого дня наблюдения: прошлое мира — канон. Всё в мире синхронно, поэтому поправки
   живут ровно на время вызова, а кэши (снег, питание) — свои у каждого набора поправок */
let W = null;
const FIRST_DAY = dayKey(ANCHOR.start);
export function withWorld(o, fn) {
  const prev = W; W = o && o.id ? o : null;
  try { return fn(); } finally { W = prev; }
}
const wid = () => W ? W.id : '';
const wx = k => W && W.wx && k >= FIRST_DAY ? W.wx[k] || null : null;
const cuts = () => W && Array.isArray(W.cuts) ? W.cuts.filter(([a]) => a >= dayStart(ANCHOR.start)) : [];
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const lerp = (a, b, k) => a + (b - a) * k;

/* ---------- сажа и свет ----------
   g(t) — доля «полной» ядерной зимы: набирается за ~3 недели (пожары, подъём дыма), очищается с e-временем 5 лет */
export function soot(t) {
  if (t <= Z) return 0;
  const d = (t - Z) / DAY;
  return (1 - Math.exp(-d / 18)) * Math.exp(-d / (5 * 365.25));
}
/* доля обычного солнечного света у поверхности (ясное небо) */
export const light = t => 1 - 0.6 * soot(t);

/* ---------- климат Усть-Кокси (котловина, 980–1100 м): средние по месяцам, °C, и суточный размах ---------- */
const TMEAN = [-19.5, -17.0, -8.5, 1.5, 8.5, 13.5, 15.5, 13.5, 7.5, 0.5, -9.5, -17.5];
const TAMP = [10, 12, 13, 13, 14, 14, 14, 14, 14, 12, 10, 9];
const PRCP = [0.4, 0.4, 0.6, 1.0, 1.7, 2.8, 3.4, 2.9, 1.6, 1.0, 0.8, 0.5]; /* мм в сутки */
function monthly(arr, t) {
  const l = loc(t), mid = (l.doy - 15.5) / 30.44, i = Math.floor(mid), k = mid - i;
  const a = arr[(i % 12 + 12) % 12], b = arr[((i + 1) % 12 + 12) % 12], s = (1 - Math.cos(Math.PI * k)) / 2;
  return lerp(a, b, s);
}
const summer = t => (1 + Math.cos(2 * Math.PI * (loc(t).doy - 196) / 365.25)) / 2;
/* аномалия температуры от ядерной зимы на станции */
export const anomaly = t => -soot(t) * (7 + 6.5 * summer(t));
/* холодная вспышка 13–15 июля 2027: снег среди лета (на фоне +3…+5 в среднем за июль это и есть событие) */
const SNAP = { '2027-07-12': -3, '2027-07-13': -7.5, '2027-07-14': -9.5, '2027-07-15': -6, '2027-07-16': -2.5,
  /* морозы 20–22 декабря 2027: подогрев погреба не справился, защита аккумулятора отключила его по холоду ячеек (см. OUT) */
  '2027-12-20': -4, '2027-12-21': -8, '2027-12-22': -6 };

/* ---------- погода ---------- */
/* средняя за сутки (без суточного хода): климат + аномалия + синоптика */
export function dayMean(t) {
  const d0 = dayStart(t);
  return monthly(TMEAN, d0) + anomaly(d0) + 5.5 * smooth(d0, 'syn') + 1.2 * gauss('dm', dayKey(d0)) + (SNAP[dayKey(d0)] || 0) + (+wx(dayKey(d0))?.dt || 0);
}
/* средняя температура без скачка на границе суток: между серединами соседних дней — плавно */
function meanAt(t) {
  const d0 = dayStart(t), x = (t - d0) / DAY;
  return x < 0.5 ? lerp(dayMean(d0 - DAY), dayMean(d0), x + 0.5) : lerp(dayMean(d0), dayMean(d0 + DAY), x - 0.5);
}
/* облачность 0..1 и дымка */
export function cloud(t) {
  const h = Math.floor(t / 3600e3);
  const base = 0.45 + 0.35 * smooth(t, 'cl', [1.3, 3.1, 6.2]) + 0.12 * (rnd('cl', h) - 0.5);
  return clamp(base + 0.18 * soot(t), 0, 1);
}
/* осадки за сутки, мм; тип и цвет */
export function precip(t) {
  const d0 = dayStart(t), k = dayKey(d0), o = wx(k);
  if (o && o.kind) return o.kind === 'нет' ? { mm: 0 } : { mm: Math.round((+o.mm > 0 ? +o.mm : 6) * 10) / 10, kind: o.kind, dark: '', ph: null };
  const forced = (k >= '2027-12-17' && k <= '2027-12-20') || (k >= '2028-01-28' && k <= '2028-01-31') || k === '2027-07-13' || k === '2027-07-14';
  const wet = forced || rnd('pw', k) < clamp(0.18 + 0.25 * (monthly(PRCP, d0) / 3.4) + 0.15 * smooth(d0, 'pc', [3.3, 7.7]), 0.05, 0.75);
  if (!wet) return { mm: 0 };
  let mm = Math.round(monthly(PRCP, d0) * (0.5 + 2.5 * rnd('pa', k)) * (1 - 0.4 * soot(d0)) * 10) / 10;
  /* летом 2027 до вспышки — только дождь и мокрый снег: снег 14 июля первый */
  const day = (d0 - Z) / DAY;
  /* скриптовые снегопады, которые засыпали панели (см. power): декабрь 2027 и конец января 2028 */
  if (k >= '2027-12-17' && k <= '2027-12-20') mm = Math.max(mm, 7 + rnd('sx', k) * 5);
  if (k >= '2028-01-28' && k <= '2028-01-31') mm = Math.max(mm, 5 + rnd('sx', k) * 4);
  if (k === '2027-07-13' || k === '2027-07-14') mm = Math.max(mm, 4.5);
  if (mm <= 0) return { mm: 0 };
  const tm = dayMean(d0);
  const midsummer = k >= '2027-06-10' && k <= '2027-08-31' && k !== '2027-07-13' && k !== '2027-07-14';
  const kind = k === '2027-07-13' || k === '2027-07-14' ? 'снег' : tm > 2 ? 'дождь' : tm < -1 && !midsummer ? 'снег' : 'мокрый снег';
  const dark = day >= 0.5 && day < 22 ? 'чёрный' : day >= 22 && day < 75 ? 'серый' : '';
  return { mm, kind, dark, ph: day >= 0.5 && day < 40 ? Math.round((4.1 + 0.8 * rnd('ph', k) + day * 0.01) * 10) / 10 : null };
}
/* наблюдение станции в момент t (станция пишет срок раз в час, в начале часа) */
export function obs(t, place = PLACE) {
  const h0 = Math.floor((t) / 3600e3) * 3600e3, l = loc(h0);
  const s = soot(h0), amp = monthly(TAMP, h0) / 2 * (1 - 0.45 * s) * (1 - 0.35 * cloud(h0));
  const temp = meanAt(h0) + amp * Math.cos(2 * Math.PI * (l.H + l.M / 60 - 15) / 24) + 0.6 * gauss('tt', h0);
  const pr = precip(h0);
  const press = 1016 + 9 * smooth(h0, 'pp', [2.1, 4.9, 9.7]) + (loc(h0).m <= 2 || loc(h0).m === 12 ? 8 : 0) + 0.5 * gauss('pq', h0);
  const wind = Math.max(0, 1.8 + 2.2 * smooth(h0, 'ws', [0.7, 1.9, 4.3]) + 0.8 * gauss('wg', h0));
  const dir = Math.round((250 + 90 * smooth(h0, 'wd', [1.1, 3.7])) / 10) * 10 % 360;
  const rh = clamp(Math.round(72 + 15 * smooth(h0, 'rh', [1.7, 4.1]) + (pr.mm ? 12 : 0)), 35, 99);
  const el = sunElev(h0 + 1800e3, place.lat, place.lon);
  const ghiClear = el > 0 ? 1050 * Math.sin(el * Math.PI / 180) ** 1.15 : 0;
  const rad = Math.round(ghiClear * light(h0) * (1 - 0.65 * cloud(h0)));
  const c = cloud(h0);
  const sky = wx(dayKey(h0))?.sky || (s > 0.3 ? (c > 0.75 ? 'пасмурно, мгла' : 'мгла') : c > 0.8 ? 'пасмурно' : c > 0.5 ? 'облачно' : c > 0.25 ? 'переменная облачность' : 'ясно');
  /* поломки датчиков: анемометр обмёрз с 19 января 2028 — ветер не передаётся */
  const windOk = !(h0 >= T('2028-01-19 04:00'));
  return { t: h0, temp: Math.round(temp * 10) / 10, press: Math.round(press * 10) / 10, wind: windOk ? Math.round(wind * 10) / 10 : null, dir: windOk ? dir : null,
    rh, rad, sky, cloud: Math.round(c * 8), precip: pr, snowDepth: snowDepth(h0) };
}
/* высота снега на метеоплощадке, см */
const SD = new Map();
export function snowDepth(t) {
  const k = dayKey(t), w = wid();
  if (SD.has(w + k)) return SD.get(w + k);
  if (SD.size > 40000) SD.clear();
  let d = T('2026-10-20'), s = 0;
  for (; dayKey(d) <= k; d += DAY) {
    const tm = dayMean(d), p = precip(d);
    if (p.mm && (p.kind === 'снег' || (p.kind === 'мокрый снег' && tm < 0.5))) s += p.mm * (p.kind === 'снег' ? 0.9 : 0.4);
    if (tm > 0) s -= (tm + 1) * 1.8 * (1 - 0.3 * soot(d));
    /* оседание и испарение снега */
    s = Math.max(0, s * 0.992 - 0.05);
    SD.set(w + dayKey(d), Math.round(s));
  }
  return SD.get(w + k) ?? 0;
}

/* ---------- радиация на кордоне, мкЗв/ч ---------- */
export function dose(t) {
  const bg = 0.12;
  if (t < ANCHOR.strikes + 3 * DAY) return bg + (t > ANCHOR.strikes ? 0.01 : 0) + 0.005 * gauss('ds', Math.floor(t / 3600e3));
  /* выпадения с запада: пик 17 марта, спад по закону t^-1.2 */
  const dt = (t - ANCHOR.strikes) / 3600e3, peakH = (ANCHOR.radPeak - ANCHOR.strikes) / 3600e3;
  const k = dt < peakH ? dt / peakH : (dt / peakH) ** -1.2;
  return Math.round((bg + 0.98 * k + 0.004 * gauss('ds', Math.floor(t / 3600e3))) * 1000) / 1000;
}

/* ---------- сеть: одна каноническая кривая и «объективные» счётчики ----------
   N(t) — доля живой сети (1 — как до войны). Все дашборды и задержка канала кордона выводятся из неё */
export function net(t) {
  if (t < ANCHOR.zero - 16 * 3600e3) return 1;
  if (t < ANCHOR.strikes) return t < ANCHOR.zero ? 0.97 : 0.97 - 0.07 * (t - ANCHOR.zero) / (ANCHOR.strikes - ANCHOR.zero);
  const d = (t - ANCHOR.strikes) / DAY;
  return 0.40 * Math.exp(-d / 0.8) + 0.13 * Math.exp(-d / 14) + 0.032 * Math.exp(-d / 120) + 0.010 * Math.exp(-d / 500);
}
const jit = (k, t, a = 0.03) => 1 + a * gauss(k, Math.floor(t / DAY));
export function metrics(t) {
  const n = net(t);
  return {
    n,
    prefixes: Math.round(1038400 * n ** 1.1 * jit('pf', t, 0.01)),
    asns: Math.round(78930 * n * jit('as', t, 0.01)),
    ntp: Math.round(4160 * n ** 0.9 * jit('ntp', t)),
    relays: Math.round(7050 * n ** 0.95 * jit('rl', t)),
    pingers: Math.round(13.3e6 * n ** 1.2 * jit('pg', t, 0.02)),
    nodes: Math.round(1842 * n ** 0.75 * jit('nd', t, 0.02)),
    aircraft: t < ANCHOR.zero - 8 * 86400e3 ? Math.round(11200 * jit('ac', t, 0.06)) : t < ANCHOR.strikes ? Math.round(3100 * jit('ac', t, 0.2)) : t < ANCHOR.strikes + 2 * DAY ? Math.round(260 * Math.exp(-(t - ANCHOR.strikes) / DAY)) : 0,
    ships: Math.round((t < ANCHOR.strikes ? 168000 : 37 + 2900 * Math.exp(-(t - ANCHOR.strikes) / (40 * DAY))) * jit('sh', t, 0.03)),
  };
}
/* связь кордона: есть ли канал, задержка, потери, источников точного времени */
export function link(t) {
  if (t < ANCHOR.linkLost) {
    const pre = t < ANCHOR.zero;
    return { up: true, rtt: Math.round((pre ? 46 : 160) * jit('rt', t, 0.12)), loss: pre ? 0 : 6, ntp: 4 };
  }
  if (t < ANCHOR.linkBack) return { up: false };
  const n = net(t), m = metrics(t);
  return { up: true, rtt: Math.round((420 + 110 * Math.log(0.063 / n)) * jit('rt', t, 0.08)), loss: Math.round(clamp(2 + 2 * gauss('ls', Math.floor(t / DAY)) + Math.log(0.063 / n), 1, 9)),
    ntp: m.ntp > 1000 ? 4 : m.ntp > 200 ? 3 : m.ntp > 60 ? 2 : 1 };
}
/* доля «живых» для процедурных сайтов: смерть — по обратной кривой (раньше умирают те, кому выпало меньшее число) */
export function deathFor(key, floor = 0) {
  const u = rnd('death', key) * (1 - floor) + floor;
  if (u >= net(ANCHOR.start + 400 * DAY) / 1.0001) return null;
  /* ищем момент, когда net(t) == u: бинпоиск от удара на два года */
  let a = ANCHOR.strikes - 1, b = ANCHOR.strikes + 730 * DAY;
  if (u > 0.97) return ANCHOR.zero - rnd('death2', key) * 12 * 3600e3;
  for (let i = 0; i < 50; i++) { const m = (a + b) / 2; if (net(m) > u) a = m; else b = m; }
  return Math.round(b);
}

/* ---------- питание кордона ----------
   Панели 6 кВт (20 × 300 Вт, наклон 50°), аккумулятор LiFePO4 48 В 400 А·ч (19,2 кВт·ч, рабочие 90%) в погребе.
   Нагрузка: сервер 35 Вт (ночью в режиме сна с ноября 2027 — 4 Вт), ретранслятор 12 Вт, датчики и Кедр 10 Вт, подогрев погреба
   в сильный мороз. До 10 марта 2027 — ещё дом (хозяин подзаряжал аккумулятор генератором). После войны панели покрываются сажей
   и пылью — чистить некому, отмывает только дождь; аккумулятор теряет ёмкость от глубоких разрядов на морозе (~3% в месяц) */
export const POWER = { peak: 6, capNom: 19.2, usable: 0.9, server: 35, serverSleep: 4, relay: 12, sensors: 10, house: 2.6 };
/* ёмкость аккумулятора: обычное старение 2,8% в год, после войны — ещё треть в год от холода и глубоких разрядов */
export const capacity = t => POWER.capNom * POWER.usable * Math.max(0.05, (1 - 0.028 * (t - ANCHOR.setup) / YEAR) * (1 - 0.33 * Math.max(0, t - Z) / YEAR));
const OUT = [ /* отключения сервера (по журналу Кедра) */
  [T('2027-12-21 04:10'), T('2027-12-23 13:00')],
  [T('2028-02-01 18:40'), T('2028-02-01 23:18')],
];
const OUTS = () => W ? [...OUT, ...cuts()].sort((a, b) => a[0] - b[0]) : OUT;
export const outages = () => OUTS().map(([a, b]) => ({ from: a, to: b }));
export const serverOff = t => OUTS().some(([a, b]) => t >= a && t < b);
const PD = new Map(), PDL = new Map();
/* суточная выработка на наклонной панели при ясном небе и чистом стекле, кВт·ч на 1 кВт */
function clearYield(d0) {
  let s = 0;
  for (let m = 0; m < 1440; m += 30) {
    const el = sunElev(d0 + m * 60e3 + 15 * 60e3, PLACE.lat, PLACE.lon);
    if (el <= 0) continue;
    /* наклон 50° на юг: простая поправка — зимой выигрыш, летом проигрыш */
    const tilt = 1 + 0.9 * Math.cos((el + 40) * Math.PI / 180) * (el < 45 ? 1 : 0.6);
    s += 0.5 * Math.sin(el * Math.PI / 180) ** 1.15 * tilt;
  }
  return s * 0.95;
}
/* состояние на конец каждых суток (местных): заряд, выработка, расход, грязь, снег на панелях, режим */
export function powerDay(day) {
  const key = dayKey(day), w = wid();
  if (PD.has(w + key)) return PD.get(w + key);
  if (PD.size > 40000) { PD.clear(); PDL.clear(); }
  const pdLast = PDL.get(w) || null;
  /* до введения регламента — как в первый день */
  if (dayStart(day) < dayStart(ANCHOR.setup)) return { soc: 0.86, soil: 1, snow: 0, deep: false, gen: 0, load: 1.4, cap: Math.round(capacity(ANCHOR.setup) * 100) / 100, mode: 'обычный' };
  let d = pdLast ? T(pdLast) + DAY : dayStart(ANCHOR.setup);
  let st = pdLast ? { ...PD.get(w + pdLast) } : { soc: 0.86, soil: 1, snow: 0 };
  for (; dayKey(d) <= key; d += DAY) {
    const k = dayKey(d), tm = dayMean(d), pr = precip(d), war = d >= dayStart(ANCHOR.zero);
    /* грязь: сажа оседает быстро первые два месяца, потом медленнее; дождь отмывает */
    if (war) st.soil *= 1 - ((d - Z) / DAY < 60 ? 0.0065 : 0.0027);
    if (pr.mm > 3 && pr.kind === 'дождь') st.soil = Math.min(1, st.soil + (1 - st.soil) * 0.12);
    st.soil = Math.max(0.3, st.soil);
    /* снег на панелях: при снегопаде в мороз налипает, сходит в оттепель и на солнце; до войны чистил хозяин */
    if (pr.mm > 3.5 && tm < -1) st.snow = Math.min(0.9, st.snow + pr.mm / 14);
    st.snow = Math.max(0, st.snow - (tm > -4 ? 0.45 : 0.22 + 0.1 * (1 - cloud(d + 12 * 3600e3))) - (war ? 0 : 0.5));
    const cap = capacity(d);
    const gen = POWER.peak * clearYield(d) * light(d + 12 * 3600e3) * (1 - 0.7 * cloud(d + 13 * 3600e3)) * st.soil * (1 - st.snow);
    const sleep = d >= dayStart(ANCHOR.sleepMode);
    /* глубокая экономия (Кедр): заряд с утра ниже 20% — сервер и ретранслятор включаются только на утренний обход
       (06:20–07:00) и на два часа днём, подогрев погреба выключен; выход — когда заряд поднимется выше 40% */
    const deep = war && (st.deep ? st.soc < 0.4 : st.soc < 0.2);
    const srvH = deep ? 3 : sleep ? 16 : 24;
    const srv = (POWER.server * srvH + POWER.serverSleep * (24 - srvH)) / 1000;
    const heat = deep ? 0 : Math.max(0, -6 - tm) * 0.05; /* подогрев погреба: ниже нуля LiFePO4 не заряжается */
    const off = OUTS().filter(([a, b]) => b > d && a < d + DAY).reduce((s, [a, b]) => s + (Math.min(b, d + DAY) - Math.max(a, d)) / DAY, 0);
    const load = srv * (1 - off) + POWER.relay * (deep ? 3 : 24) / 1000 + POWER.sensors * 24 / 1000 + heat + (war ? 0 : POWER.house) + 0.03;
    let soc = st.soc + (gen - load) / cap;
    /* перед отключениями — снег завалил панели и выработки почти нет (см. OUT): заряд проваливается в ноль */
    if (OUT.some(([a]) => a >= d && a < d + DAY)) soc = Math.min(soc, 0.02);
    /* до войны хозяин не давал аккумулятору сесть: генератор */
    if (!war) soc = Math.max(soc, 0.4);
    soc = clamp(soc, 0, 1);
    st = { soc: Math.round(soc * 1000) / 1000, soil: Math.round(st.soil * 1000) / 1000, snow: Math.round(st.snow * 100) / 100, deep,
      gen: Math.round(gen * 100) / 100, load: Math.round(load * 100) / 100, cap: Math.round(cap * 100) / 100, mode: deep ? 'глубокая экономия' : sleep ? 'экономия' : 'обычный' };
    PD.set(w + k, st); PDL.set(w, k);
  }
  return PD.get(w + key);
}
/* заряд в момент t: между концами суток — по солнцу (утром ниже, днём набирает) */
export function powerAt(t) {
  const prev = powerDay(dayStart(t) - DAY), cur = powerDay(t);
  const l = loc(t), h = l.H + l.M / 60, st = sunTimes(t, PLACE.lat, PLACE.lon);
  const rise = st.rise ? loc(st.rise).H + loc(st.rise).M / 60 : 7, set = st.set ? loc(st.set).H + loc(st.set).M / 60 : 19;
  const night = cur.load / 24 * (h < rise ? h : 0) / cur.cap;
  let soc;
  if (h < rise) soc = prev.soc - night;
  else if (h < set) { const k = (h - rise) / Math.max(1, set - rise); soc = lerp(prev.soc - cur.load / 24 * rise / cur.cap, cur.soc + cur.load / 24 * (24 - set) / cur.cap, (1 - Math.cos(Math.PI * k)) / 2); }
  else soc = cur.soc + cur.load / 24 * (24 - h) / cur.cap;
  const el = sunElev(t, PLACE.lat, PLACE.lon);
  const pv = el > 0 ? POWER.peak * Math.sin(el * Math.PI / 180) ** 1.15 * light(t) * (1 - 0.62 * cloud(t)) * cur.soil * (1 - cur.snow) : 0;
  const trend = Math.round((cur.soc - powerDay(dayStart(t) - 8 * DAY).soc) / 7 * 1000) / 10;
  return { soc: clamp(Math.round(soc * 100), 0, 100), kwh: Math.round(clamp(soc, 0, 1) * cur.cap * 10) / 10, pv: Math.round(pv * 100) / 100, trend, soil: cur.soil, snow: cur.snow, mode: cur.mode, gen: cur.gen, load: cur.load, cap: cur.cap };
}
/* прогноз автономии в сутках при нынешнем тренде (как его считает Кедр) */
export function autonomy(t) {
  const now = powerDay(t), wk = powerDay(dayStart(t) - 14 * DAY), per = (now.soc - wk.soc) / 14;
  if (per >= -0.001) return null;
  return Math.max(1, Math.round((now.soc - 0.05) / -per));
}
/* аптайм сервера на момент t */
export function uptime(t) {
  let since = ANCHOR.setup - 40 * DAY;
  for (const [, b] of OUTS()) if (b <= t) since = Math.max(since, b);
  return { since, ms: Math.max(0, t - since) };
}

/* ---------- данные станции кордона в открытой сети ----------
   Станция пишет срок раз в час и копит до 72 часов, пока нет канала. Пропуски: канал пропал 11 марта 2027 —
   до 30 марта буфер переполнился и затёрся; Кедр молчал 21 декабря — 9 января (датчики без контроллера не пишут);
   полное отключение 1 февраля 2028 */
const GAPS = [
  [T('2027-03-11 09:00'), ANCHOR.linkBack - 72 * 3600e3],
  [T('2027-12-21 04:00'), T('2028-01-09 13:00')],
  [T('2028-02-01 19:00'), T('2028-02-01 23:00')],
];
export const stationGaps = () => GAPS.map(([a, b]) => ({ from: a, to: b }));
export const stationUp = t => !GAPS.some(([a, b]) => t >= a && t < b) && !cuts().some(([a, b]) => t >= a && t < b);
/* когда срок появился в сети: сразу (через 2 минуты), а пока канала нет — в момент его возвращения */
export const stationPosted = t => t >= ANCHOR.linkLost && t < ANCHOR.linkBack ? ANCHOR.linkBack + 5 * 60e3 : t + 2 * 60e3;
