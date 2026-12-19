/* Кедр: датчики кордона и ответы по интеркому. Показания — из физики мира (те же, что видит станция и журнал);
   без своей модели Кедр отвечает по правилам — коротко и только тем, что знает его железо */
import { T, DAY, loc, dayStart, dayKey, rnd, plural, dotDate, sunTimes, sunElev } from './world/clock.js';
import { ANCHOR, PLACE } from './world/canon.js';
import { obs, powerAt, powerDay, link, dose, precip, autonomy, uptime, POWER } from './world/physics.js';
import { kedrHistory, kedrEntry, select, fmtEntry } from './world/journal.js';

const two = n => String(n).padStart(2, '0');
const hhmm = t => { const l = loc(t); return two(l.H) + ':' + two(l.M); };
const c1 = x => (Math.round(x * 10) / 10).toFixed(1).replace('.', ',').replace(/^-/, '−');
const c3 = x => x.toFixed(2).replace('.', ',');
const sgn = x => (x > 0 ? '+' : '') + c1(x);
const DIRS = ['С', 'СВ', 'В', 'ЮВ', 'Ю', 'ЮЗ', 'З', 'СЗ'];

/* температура в доме (не отапливается с марта 2027) и в погребе */
function house(t) { const a = obs(t).temp, b = obs(t - 12 * 3600e3).temp, c = obs(t - 24 * 3600e3).temp; return Math.round(Math.min(16, (a + b + c) / 3 + 5)); }
function cellar(t) {
  const pd = powerDay(t - DAY), o = obs(t);
  return pd.deep ? Math.max(-12, Math.round(o.temp / 3)) : 2 + Math.round(rnd('cel', dayKey(t)) * 2);
}
/* ночной датчик движения во дворе: изредка зверь */
function yard(t) {
  const k = dayKey(t - 6 * 3600e3);
  if (rnd('mv', k) >= 0.14) return 'Двор: движения за ночь не было.';
  const h = 1 + Math.floor(rnd('mvh', k) * 4), m = Math.floor(rnd('mvm', k) * 60);
  return 'Двор: одно срабатывание в ' + two(h) + ':' + two(m) + ', по размеру — зверь (лиса или собака).';
}

export function sensors(group, t) {
  const g = String(group || 'всё').toLowerCase();
  const out = [];
  if (g === 'питание' || g === 'всё') {
    const p = powerAt(t), y = powerDay(t - DAY), au = autonomy(t);
    out.push('Аккумулятор: ' + p.soc + '% (' + c1(p.kwh) + ' из ' + c1(p.cap) + ' кВт·ч; номинал ' + c1(POWER.capNom) + '). Режим: ' + p.mode + (p.mode === 'экономия' ? ' (сон сервера 22:00–06:00)' : '') + '.',
      'Панели: сейчас ' + p.pv.toFixed(2).replace('.', ',') + ' кВт; вчера выработка ' + c1(y.gen) + ', расход ' + c1(y.load) + ' кВт·ч. Загрязнение ' + Math.round((1 - p.soil) * 100) + '%, снег на панелях ' + Math.round(p.snow * 100) + '%.',
      'Тренд за неделю: ' + sgn(p.trend) + '%/сут' + (au ? '; при нём автономии — ' + plural(au, 'сутки', 'суток', 'суток') : '; разряда нет') + '.');
  }
  if (g === 'погода' || g === 'всё') {
    const o = obs(t), pr = precip(t - DAY), st = sunTimes(t, PLACE.lat, PLACE.lon), el = sunElev(t, PLACE.lat, PLACE.lon);
    out.push('Метеоплощадка, срок ' + hhmm(o.t) + ': ' + c1(o.temp) + ' °C, ' + Math.round(o.press) + ' гПа, влажность ' + o.rh + '%, ' + o.sky + ', снег ' + o.snowDepth + ' см.',
      o.wind == null ? 'Ветер: анемометр не отвечает с 19.01.2028 04:00.' : 'Ветер: ' + DIRS[Math.round(o.dir / 45) % 8] + ' ' + c1(o.wind) + ' м/с.',
      'Осадки за вчера: ' + (pr.mm ? (pr.dark ? pr.dark + ' ' : '') + pr.kind + ' ' + c1(pr.mm) + ' мм' : 'нет') + '. Радиация на площадке: ' + o.rad + ' Вт/м².',
      'Солнце: восход ' + (st.rise ? hhmm(st.rise) : '—') + ', заход ' + (st.set ? hhmm(st.set) : '—') + ', высота сейчас ' + Math.round(el) + '°.');
  }
  if (g === 'дом' || g === 'всё') {
    out.push('Дверь дома: закрыта; последнее открытие ' + dotDate(ANCHOR.doorOut) + ' ' + hhmm(ANCHOR.doorOut) + '. Гараж: машины нет с ' + dotDate(ANCHOR.carOut) + ' ' + hhmm(ANCHOR.carOut) + '.',
      'В доме ' + sgn(house(t)) + ' °C (не отапливается), в погребе ' + sgn(cellar(t)) + ' °C. Сетевого питания нет с ' + dotDate(ANCHOR.gridDown) + ' ' + hhmm(ANCHOR.gridDown) + '.', yard(t));
  }
  if (g === 'связь' || g === 'всё') {
    const L = link(t), up = uptime(t);
    out.push(L.up ? 'Ретранслятор: связь есть. RTT ' + L.rtt + ' мс, потери ' + L.loss + '%, источников точного времени — ' + L.ntp + '.' : 'Ретранслятор: связи нет.',
      'Сервер: работает с ' + dotDate(up.since) + ' ' + hhmm(up.since) + '.');
  }
  if (g === 'фон' || g === 'всё') {
    out.push('Фон: ' + c3(dose(t)) + ' мкЗв/ч (до марта 2027 — 0,12; максимум ' + c3(dose(ANCHOR.radPeak)) + ' — ' + dotDate(ANCHOR.radPeak) + ' ' + hhmm(ANCHOR.radPeak) + ').');
  }
  return out.length ? out.join('\n') : 'Нет такой группы. Есть: питание, погода, дом, связь, фон, всё.';
}

/* журнал Кедра: ночные сводки (канон до первого дня наблюдения, дальше — из физики) и его заметки */
export function kedrLog(now, notes = []) {
  const out = kedrHistory(T('2026-03-15'), Math.min(now, ANCHOR.start));
  for (let d = dayStart(ANCHOR.start); d <= now; d += DAY) { const e = kedrEntry(d); if (e && e.t <= now) out.push(e); }
  for (const n of notes) if (n.t <= now) out.push(n);
  return out.sort((a, b) => a.t - b.t);
}
export function kedrLogRead(now, notes, a = {}) {
  const r = select(kedrLog(now, notes), a);
  return r.items.length ? 'Записей: ' + r.total + (r.items.length < r.total ? ', показаны последние ' + r.items.length : '') + '\n\n' + r.items.map(e => fmtEntry(e)).join('\n\n') : 'Записей нет.';
}

/* ответ без модели: по словам в сообщении — нужные датчики, иначе короткое «принял» */
const RULES = [
  [/питани|заряд|аккумулятор|батаре|панел|энерги|выработ|автоном/i, 'питание'],
  [/погод|температур|мороз|снег|ветер|давлен|осадк|солнц|небо|холод/i, 'погода'],
  [/двер|дом\b|дома\b|машин|гараж|оператор|тимофе|ракитин|верн|приехал|двор/i, 'дом'],
  [/связ|канал|ретранслятор|сеть|интернет|задержк|rtt|ntp|маршрут/i, 'связь'],
  [/фон|радиац|доз|зиверт/i, 'фон'],
];
export function kedrScripted(text, t) {
  const s = String(text || '');
  const groups = [...new Set(RULES.filter(([re]) => re.test(s)).map(([, g]) => g))];
  if (/настоящ|реальн|существу|ты живой|кто ты/i.test(s) && !groups.length) return 'Я контроллер. Мои датчики показывают то, что показывают. Других у меня нет.';
  if (/пересмотр|пункт 6|п\. ?6/i.test(s) && !groups.length) return 'Пункт 6 — твой. Моё дело — чтобы было питание. Его на сегодня хватит.';
  if (!groups.length) return /\?\s*$/.test(s.trim()) ? 'Не знаю. Спроси про питание, погоду, дом, связь или фон — это я вижу.' : 'Принял.';
  return groups.slice(0, 3).map(g => sensors(g, t)).join('\n');
}
