/* Набор для страниц корпуса: страница, время в поясе издания, дни недели — всё считается, руками не пишется */
import { T, loc, WD_RU, WD_RU_SHORT, MON_RU, dateIn } from './clock.js';

/* страница: url, момент публикации (местное UTC+7 строкой или мс), заголовок, тело (markdown: # заголовки, [текст](адрес)), опции */
export function P(url, t, title, body, o = {}) {
  return { url, t: T(t), title, body: String(body).replace(/^\n+|\s+$/g, ''), ...o, ...(o.updated ? { updated: T(o.updated) } : {}) };
}
/* «15:47» в поясе издания (часы от UTC) */
export function at(t, tzH = 7) {
  const d = new Date(T(t) + tzH * 3600e3);
  return String(d.getUTCHours()).padStart(2, '0') + ':' + String(d.getUTCMinutes()).padStart(2, '0');
}
/* дата в поясе издания на его языке */
export const dt = (t, lang, tzH = 7) => dateIn(T(t), lang, tzH * 3600e3);
/* день недели по-русски для местной даты: «среда» */
export const wd = t => WD_RU[loc(T(t)).wd];
export const wds = t => WD_RU_SHORT[loc(T(t)).wd];
/* «10 марта, среда» */
export const dwd = t => { const l = loc(T(t)); return l.d + ' ' + MON_RU[l.m - 1] + ', ' + WD_RU[l.wd]; };
/* дд.мм.гггг чч:мм в поясе издания */
export function stamp(t, tzH = 7) {
  const d = new Date(T(t) + tzH * 3600e3), p = n => String(n).padStart(2, '0');
  return p(d.getUTCDate()) + '.' + p(d.getUTCMonth() + 1) + '.' + d.getUTCFullYear() + ' ' + p(d.getUTCHours()) + ':' + p(d.getUTCMinutes());
}
/* сдвиг момента: t + минуты */
export const plus = (t, min) => T(t) + min * 60e3;
