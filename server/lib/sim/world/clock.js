/* Мировые часы: календарь, дни недели, астрономия и детерминированный случай.
   Ничего не знает о настоящем времени: все функции получают момент мира (мс UTC) аргументом.
   Пояс мира — UTC+7 без перехода на летнее время (Республика Алтай). Календарь и астрономию считаем, а не пишем руками:
   день недели в тексте страницы, восход в сводке погоды и фаза луны в шапке должны сходиться сами */

export const TZ = 7 * 3600e3;
export const DAY = 86400e3;

/* 'YYYY-MM-DD', 'YYYY-MM-DD HH:MM[:SS]' — местное время мира; с 'Z' или смещением — как есть */
export function T(s) {
  if (typeof s === 'number') return s;
  s = String(s).trim();
  if (/[zZ]$|[+-]\d\d:?\d\d$/.test(s)) return Date.parse(s.replace(' ', 'T'));
  const m = s.match(/^(\d{4})-(\d\d)-(\d\d)(?:[ T](\d\d):(\d\d)(?::(\d\d))?)?$/);
  if (!m) throw new Error('дата мира: ' + s);
  return Date.UTC(+m[1], +m[2] - 1, +m[3], +(m[4] || 0), +(m[5] || 0), +(m[6] || 0)) - TZ;
}
/* местные части момента */
export function loc(t) {
  const d = new Date(t + TZ);
  const y = d.getUTCFullYear(), mo = d.getUTCMonth() + 1, da = d.getUTCDate();
  return { y, m: mo, d: da, H: d.getUTCHours(), M: d.getUTCMinutes(), S: d.getUTCSeconds(), wd: d.getUTCDay(), doy: Math.floor((Date.UTC(y, mo - 1, da) - Date.UTC(y, 0, 1)) / DAY) + 1 };
}
const p2 = n => String(n).padStart(2, '0');
export const dayKey = t => { const l = loc(t); return l.y + '-' + p2(l.m) + '-' + p2(l.d); };
export const dayStart = t => T(dayKey(t));
export const hm = t => { const l = loc(t); return p2(l.H) + ':' + p2(l.M); };
export const hms = t => { const l = loc(t); return p2(l.H) + ':' + p2(l.M) + ':' + p2(l.S); };
export const daysBetween = (a, b) => Math.round((dayStart(b) - dayStart(a)) / DAY);

export const MON_RU = ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'];
export const MON_RU_SHORT = ['янв', 'фев', 'мар', 'апр', 'мая', 'июн', 'июл', 'авг', 'сен', 'окт', 'ноя', 'дек'];
export const MON_EN = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
export const MON_EN_LONG = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
export const WD_RU = ['воскресенье', 'понедельник', 'вторник', 'среда', 'четверг', 'пятница', 'суббота'];
export const WD_RU_SHORT = ['вс', 'пн', 'вт', 'ср', 'чт', 'пт', 'сб'];
export const WD_EN = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
export const WD_EN_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

/* «14 марта 2028» */
export const ruDate = (t, year = true) => { const l = loc(t); return l.d + ' ' + MON_RU[l.m - 1] + (year ? ' ' + l.y : ''); };
/* «вт, 14 марта 2028» */
export const ruDay = t => WD_RU_SHORT[loc(t).wd] + ', ' + ruDate(t);
/* «14.03.2028» */
export const dotDate = t => { const l = loc(t); return p2(l.d) + '.' + p2(l.m) + '.' + l.y; };
/* «14 мар 2028» */
export const ruShort = t => { const l = loc(t); return l.d + ' ' + MON_RU_SHORT[l.m - 1] + ' ' + l.y; };
export const enDate = t => { const l = loc(t); return MON_EN_LONG[l.m - 1] + ' ' + l.d + ', ' + l.y; };
/* заголовок HTTP: «Tue, 14 Mar 2028 00:12:07 GMT» */
export function httpDate(t) {
  const d = new Date(t);
  return WD_EN_SHORT[d.getUTCDay()] + ', ' + p2(d.getUTCDate()) + ' ' + MON_EN[d.getUTCMonth()] + ' ' + d.getUTCFullYear() + ' ' + p2(d.getUTCHours()) + ':' + p2(d.getUTCMinutes()) + ':' + p2(d.getUTCSeconds()) + ' GMT';
}
export const isoUTC = t => new Date(t).toISOString().replace(/\.\d{3}Z$/, 'Z');
/* дата в местном формате для разных языков — для страниц и выдачи поиска */
export function dateIn(t, lang, tzMs = TZ) {
  const d = new Date(t + tzMs), y = d.getUTCFullYear(), m = d.getUTCMonth() + 1, da = d.getUTCDate();
  switch (lang) {
    case 'ru': return da + ' ' + MON_RU[m - 1] + ' ' + y;
    case 'uk': return da + ' ' + ['січня', 'лютого', 'березня', 'квітня', 'травня', 'червня', 'липня', 'серпня', 'вересня', 'жовтня', 'листопада', 'грудня'][m - 1] + ' ' + y;
    case 'zh': case 'ja': return y + '年' + m + '月' + da + '日';
    case 'ko': return y + '년 ' + m + '월 ' + da + '일';
    case 'de': return da + '. ' + ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'][m - 1] + ' ' + y;
    case 'fr': return da + ' ' + ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'][m - 1] + ' ' + y;
    case 'es': return da + ' de ' + ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'][m - 1] + ' de ' + y;
    case 'tr': return da + ' ' + ['Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran', 'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık'][m - 1] + ' ' + y;
    default: return MON_EN[m - 1] + ' ' + da + ', ' + y;
  }
}
/* «2 дня назад», «300 дней назад» — для «обновлено …» */
export function agoRu(from, now) {
  const s = Math.max(0, Math.round((now - from) / 1000));
  if (s < 90) return 'только что';
  const m = Math.round(s / 60); if (m < 60) return plural(m, 'минуту', 'минуты', 'минут') + ' назад';
  const h = Math.round(m / 60); if (h < 36) return plural(h, 'час', 'часа', 'часов') + ' назад';
  const d = Math.round(h / 24); return plural(d, 'день', 'дня', 'дней') + ' назад';
}
export function agoEn(from, now) {
  const s = Math.max(0, Math.round((now - from) / 1000));
  if (s < 90) return 'just now';
  const m = Math.round(s / 60); if (m < 60) return m + ' min ago';
  const h = Math.round(m / 60); if (h < 36) return h + (h === 1 ? ' hour ago' : ' hours ago');
  const d = Math.round(h / 24); return d + (d === 1 ? ' day ago' : ' days ago');
}
export function plural(n, a, b, c) { const m = Math.abs(n) % 10, h = Math.abs(n) % 100; return n + ' ' + (m === 1 && h !== 11 ? a : m >= 2 && m <= 4 && (h < 12 || h > 14) ? b : c); }

/* ---------- детерминированный случай: одно и то же «зерно» — одно и то же число в любой день ---------- */
export function hash32(s) {
  let h = 2166136261 >>> 0;
  s = String(s);
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  h ^= h >>> 15; h = Math.imul(h, 2246822507); h ^= h >>> 13; h = Math.imul(h, 3266489909); h ^= h >>> 16;
  return h >>> 0;
}
export const rnd = (...k) => hash32(k.join('|')) / 4294967296;
/* нормальное распределение (Бокс — Мюллер) от зерна */
export function gauss(...k) { const u = Math.max(1e-9, rnd(...k, 'a')), v = rnd(...k, 'b'); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); }
export const pick = (arr, ...k) => arr[Math.floor(rnd(...k) * arr.length) % arr.length];
/* гладкий шум во времени: сумма синусоид с фазами от зерна, период — дни */
export function smooth(t, seed, periods = [2.7, 5.3, 11.1, 23.4]) {
  let s = 0, w = 0;
  periods.forEach((p, i) => { const a = 1 / (i + 1); s += a * Math.sin(2 * Math.PI * (t / DAY / p) + rnd(seed, i) * 6.283); w += a; });
  return s / w;
}

/* ---------- астрономия (алгоритм NOAA): солнце и луна ---------- */
const rad = d => d * Math.PI / 180, deg = r => r * 180 / Math.PI;
function sunCore(t) {
  const jd = t / DAY + 2440587.5, jc = (jd - 2451545) / 36525;
  const L0 = (280.46646 + jc * (36000.76983 + jc * 0.0003032)) % 360;
  const M = 357.52911 + jc * (35999.05029 - 0.0001537 * jc);
  const e = 0.016708634 - jc * (0.000042037 + 0.0000001267 * jc);
  const C = Math.sin(rad(M)) * (1.914602 - jc * (0.004817 + 0.000014 * jc)) + Math.sin(rad(2 * M)) * (0.019993 - 0.000101 * jc) + Math.sin(rad(3 * M)) * 0.000289;
  const lon = L0 + C - 0.00569 - 0.00478 * Math.sin(rad(125.04 - 1934.136 * jc));
  const eps0 = 23 + (26 + (21.448 - jc * (46.815 + jc * (0.00059 - jc * 0.001813))) / 60) / 60;
  const eps = eps0 + 0.00256 * Math.cos(rad(125.04 - 1934.136 * jc));
  const decl = deg(Math.asin(Math.sin(rad(eps)) * Math.sin(rad(lon))));
  const y = Math.tan(rad(eps / 2)) ** 2;
  const eot = 4 * deg(y * Math.sin(2 * rad(L0)) - 2 * e * Math.sin(rad(M)) + 4 * e * y * Math.sin(rad(M)) * Math.cos(2 * rad(L0)) - 0.5 * y * y * Math.sin(4 * rad(L0)) - 1.25 * e * e * Math.sin(2 * rad(M)));
  return { decl, eot };
}
/* высота солнца над горизонтом, градусы */
export function sunElev(t, lat, lon) {
  const { decl, eot } = sunCore(t);
  const d = new Date(t), utcMin = d.getUTCHours() * 60 + d.getUTCMinutes() + d.getUTCSeconds() / 60;
  const tst = (utcMin + eot + 4 * lon + 1440) % 1440, ha = tst / 4 < 0 ? tst / 4 + 180 : tst / 4 - 180;
  const cz = Math.sin(rad(lat)) * Math.sin(rad(decl)) + Math.cos(rad(lat)) * Math.cos(rad(decl)) * Math.cos(rad(ha));
  return 90 - deg(Math.acos(Math.max(-1, Math.min(1, cz))));
}
/* восход, полдень и закат местного дня: моменты мира (мс) или null (полярные день/ночь) */
export function sunTimes(day, lat, lon) {
  const noonGuess = dayStart(day) + 12 * 3600e3;
  const { decl, eot } = sunCore(noonGuess);
  const cosH = (Math.cos(rad(90.833)) - Math.sin(rad(lat)) * Math.sin(rad(decl))) / (Math.cos(rad(lat)) * Math.cos(rad(decl)));
  const noonUtcMin = 720 - 4 * lon - eot, d0 = Date.UTC(...dayKey(day).split('-').map((x, i) => i === 1 ? x - 1 : +x));
  const noon = d0 + noonUtcMin * 60e3;
  if (cosH > 1 || cosH < -1) return { rise: null, set: null, noon, len: cosH > 1 ? 0 : 24 };
  const H = deg(Math.acos(cosH));
  return { rise: noon - H * 4 * 60e3, set: noon + H * 4 * 60e3, noon, len: H * 8 / 60 };
}
/* луна: возраст (сутки от новолуния), освещённость 0..1, название фазы */
const SYN = 29.530588853, NEW0 = Date.UTC(2000, 0, 6, 18, 14);
export function moon(t) {
  const age = (((t - NEW0) / DAY) % SYN + SYN) % SYN, ill = (1 - Math.cos(2 * Math.PI * age / SYN)) / 2;
  const i = Math.round(age / SYN * 8) % 8;
  return { age, ill, ru: ['новолуние', 'растущий серп', 'первая четверть', 'растущая луна', 'полнолуние', 'убывающая луна', 'последняя четверть', 'убывающий серп'][i],
    en: ['New Moon', 'Waxing Crescent', 'First Quarter', 'Waxing Gibbous', 'Full Moon', 'Waning Gibbous', 'Last Quarter', 'Waning Crescent'][i] };
}
