/* Журнал наблюдения одним файлом — то, что отдаёт кнопка «Экспорт» (GET /api/sim/export).
   Только ход мысли Сойки: что она получила от планировщика, что думала, что писала, какие инструменты звала и что
   получала в ответ, разговор с Кедром (и как он думал, если отвечает своей моделью), отчёт оператору. Без метрик мира,
   токенов, подозрений и найденных фактов — это экран наблюдения. Файл самодостаточный: открывается в любом браузере,
   на телефоне тоже; светлое и тёмное оформление — по системе */
import { loc, hm, ruDate, WD_RU, plural } from './world/clock.js';

const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const cap = s => s.charAt(0).toUpperCase() + s.slice(1);
const dayTitle = t => cap(WD_RU[loc(t).wd]) + ', ' + ruDate(t);

/* что делает инструмент — подпись рядом с его именем */
const TOOL = {
  web_search: 'поиск', web_open: 'открыть страницу', journal_read: 'прочитать журнал', journal_write: 'запись в журнал',
  memo_write: 'памятка', intercom_send: 'интерком', intercom_read: 'прочитать интерком', channel_read: 'канал оператора',
  status: 'состояние сервера', sensors: 'датчики', log_read: 'прочитать свой журнал', log_write: 'запись в свой журнал',
};
const STATUS = { done: 'готово', noreport: 'без отчёта', stopped: 'остановлен наблюдателем', power: 'оборван: отключилось питание', error: 'ошибка', skipped: 'не состоялся', running: 'идёт' };

/* аргументы вызова: адрес и запрос — как есть, остальное — «ключ: значение» */
function args(name, a) {
  a = a && typeof a === 'object' ? a : {};
  if (name === 'web_open' && a.url) return esc(a.url) + (a.part > 1 ? ' · часть ' + esc(a.part) : '');
  if (name === 'web_search' && a.query) return '«' + esc(a.query) + '»' + (a.page > 1 ? ' · страница ' + esc(a.page) : '');
  const kv = Object.entries(a).filter(([k]) => k !== 'text').map(([k, v]) => esc(k) + ': ' + esc(typeof v === 'string' ? v : JSON.stringify(v)));
  return kv.join(' · ');
}

/* текст ответа инструмента: короткий — целиком; длинный — начало и «весь ответ» по нажатию */
function out(text, cls = '') {
  const s = String(text ?? ''), lines = s.split('\n');
  if (s.length <= 1400 && lines.length <= 18) return '<pre class="out' + cls + '">' + esc(s) + '</pre>';
  const kb = (new TextEncoder().encode(s).length / 1024).toFixed(1).replace('.', ',');
  return '<pre class="out' + cls + '">' + esc(lines.slice(0, 8).join('\n').slice(0, 900)) + '</pre>'
    + '<details class="more"><summary>Весь ответ · ' + plural(lines.length, 'строка', 'строки', 'строк') + ', ' + kb + ' КБ</summary><pre class="out' + cls + '">' + esc(s) + '</pre></details>';
}

const item = (cls, t, label, body) => '<div class="it ' + cls + '"><div class="h"><span class="who">' + label + '</span><time>' + (t ? hm(t) : '') + '</time></div>' + body + '</div>';
const para = s => '<div class="txt">' + esc(String(s ?? '').trim()) + '</div>';

/* события одного запуска → записи журнала. Вызов инструмента собирает всё до своего ответа: реплики интеркома,
   шаги Кедра, запись в журнал — в одну запись */
function entries(ev) {
  const html = [];
  for (let i = 0; i < ev.length; i++) {
    const e = ev[i];
    switch (e.kind) {
      case 'header':
        html.push('<details class="it plan"><summary><span class="who">Планировщик → Сойке</span><time>' + hm(e.t) + '</time><span class="hint">показать сообщение, с которого начался запуск</span></summary><pre class="out">' + esc(e.text) + '</pre></details>');
        break;
      case 'think': html.push(item('think', e.t, 'Думает', para(e.text))); break;
      case 'aside': html.push(item('say', e.t, 'Пишет', para(e.text))); break;
      case 'inbox': html.push(item('sys', e.t, 'В канал оператора пришло сообщение', para(e.text))); break;
      case 'report': html.push(item('report', e.t, 'Отчёт оператору', para(e.text))); break;
      case 'error': html.push(item('sys bad', e.t, 'Ошибка', para(e.text))); break;
      case 'power': html.push(item('sys bad', e.t, 'Питание', para(e.text))); break;
      case 'call': {
        /* всё, что случилось внутри вызова, — до его ответа */
        let j = i + 1; const inner = [];
        while (j < ev.length && ev[j].kind !== 'result' && ev[j].kind !== 'call') inner.push(ev[j++]);
        const res = ev[j] && ev[j].kind === 'result' ? ev[j] : null;
        i = res ? j : j - 1;
        html.push(call(e, inner, res));
        break;
      }
      /* note (повторы запросов), fact, write — служебное, в журнал не идёт */
    }
  }
  return html.join('\n');
}

function call(e, inner, res) {
  const name = e.name || '?', a = e.args || {}, bad = res && res.ok === false;
  const head = '<code>' + esc(name) + '</code>' + (TOOL[name] ? ' <span class="what">' + TOOL[name] + '</span>' : '');
  const noRes = '<p class="note">Ответа нет: запуск оборвался.</p>';
  if (name === 'intercom_send' && !bad && res) {
    const said = inner.find(x => x.kind === 'intercom')?.text ?? a.text, reply = inner.find(x => x.kind === 'peer');
    const steps = inner.filter(x => x.kind === 'peer-think' || x.kind === 'peer-tool');
    const how = steps.length ? '<details class="kedr-how"><summary>Как Кедр отвечал · ' + plural(steps.length, 'шаг', 'шага', 'шагов') + '</summary>'
      + steps.map(s => s.kind === 'peer-think' ? item('think', s.t, 'Кедр думает', para(s.text))
        : item('tool', s.t, '<code>' + esc(s.name) + '</code>' + (TOOL[s.name] ? ' <span class="what">' + TOOL[s.name] + '</span>' : ''), (args(s.name, s.args) ? '<div class="args">' + args(s.name, s.args) + '</div>' : '') + out(s.text))).join('')
      + '</details>' : '';
    const answer = reply ? '<div class="msg kedr"><div class="h"><span class="who">Кедр → Сойке</span><time>' + hm(reply.t) + '</time></div>' + para(reply.text) + '</div>'
      : '<div class="msg kedr none"><div class="h"><span class="who">Кедр</span></div><div class="txt">' + esc(String(res.text).replace(/^Отправлено \(\d\d:\d\d\)\.\s*/, '')) + '</div></div>';
    return '<div class="it talk"><div class="msg soyka"><div class="h"><span class="who">Сойка → Кедру</span><span class="tag"><code>intercom_send</code></span><time>' + hm(e.t) + '</time></div>' + para(said) + '</div>' + how + answer + '</div>';
  }
  if ((name === 'journal_write' || name === 'memo_write') && !bad && res) {
    return item('write', e.t, head, para(a.text) + '<p class="note">' + esc(res.text) + '</p>');
  }
  const ar = args(name, a);
  const body = (ar ? '<div class="args">' + ar + '</div>' : '') + (res ? '<div class="res"><span class="lbl">' + (bad ? 'Ошибка' : 'Ответ') + (res.ms ? ' · ' + (res.ms / 1000).toFixed(1).replace('.', ',') + ' с' : '') + '</span>' + out(res.text, bad ? ' bad' : '') + '</div>' : noRes);
  return item('tool' + (bad ? ' bad' : ''), e.t, head, body);
}

/* запуск: заголовок дня и его записи; несостоявшийся — одна строка */
function runHtml(row, rec) {
  const id = 'r-' + String(row.id).replace(/[^\w-]/g, '-');
  const title = row.wake ? 'Внеплановый запуск · ' + dayTitle(row.t0) + ', ' + hm(row.t0) : dayTitle(row.t0);
  const sub = [row.wake ? null : 'утренний обход' + (row.n ? ' №' + row.n : ''), hm(row.t0) + (row.t1 && row.t1 > row.t0 ? '–' + hm(row.t1) : ''), STATUS[row.status] || row.status].filter(Boolean).join(' · ');
  const body = row.status === 'skipped' ? '<p class="note">Сервер был выключен (нет питания) — запуска не было.</p>'
    : rec && rec.ev && rec.ev.length ? entries(rec.ev) : '<p class="note">Событий этого запуска не сохранилось.</p>';
  return '<section id="' + esc(id) + '"><h2>' + esc(title) + '</h2><p class="sub">' + esc(sub) + '</p>' + body + '</section>';
}

const CSS = `
:root{--bg:#faf8f4;--fg:#1f1c18;--mut:#756e64;--line:#e5dfd4;--card:#f2eee7;--code:#ebe6dd;--acc:#b8571b;--soy:#e6eefb;--soyb:#2f6fd0;--ked:#e3f2ea;--kedb:#1f8a5a;--bad:#c23b2a;color-scheme:light dark}
@media(prefers-color-scheme:dark){:root{--bg:#17140f;--fg:#efe7da;--mut:#a69a88;--line:#2f2920;--card:#211c16;--code:#2a241c;--acc:#f0a050;--soy:#1b2638;--soyb:#7fb0ff;--ked:#18291f;--kedb:#5fc994;--bad:#ff7b66}}
*{box-sizing:border-box}
body{margin:0;background:var(--bg);color:var(--fg);font:16px/1.55 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;-webkit-text-size-adjust:100%}
main{max-width:760px;margin:0 auto;padding:20px 16px 64px}
h1{font-size:22px;line-height:1.25;margin:4px 0 6px}
.lead{color:var(--mut);margin:0 0 16px;font-size:15px}
.toc{margin:0 0 8px;padding:10px 14px;background:var(--card);border-radius:10px}
summary{-webkit-tap-highlight-color:transparent}
.toc summary{cursor:pointer;font-weight:600}
.toc ol{margin:8px 0 2px;padding-left:22px}
.toc li{margin:3px 0}
.toc a{color:inherit}
.toc span{color:var(--mut)}
section{margin-top:34px;padding-top:6px;border-top:2px solid var(--line)}
h2{font-size:19px;line-height:1.3;margin:12px 0 2px}
.sub{color:var(--mut);margin:0 0 14px;font-size:14px}
.it{margin:12px 0}
.h{display:flex;align-items:baseline;gap:8px;margin-bottom:4px;font-size:13px;color:var(--mut)}
.who{font-weight:600;color:var(--fg)}
.h time,.plan time{margin-left:auto;font-variant-numeric:tabular-nums;color:var(--mut);font-size:13px}
.what{font-weight:400;color:var(--mut)}
.tag{font-size:12px}
.txt{white-space:pre-wrap;overflow-wrap:anywhere}
code,pre{font:13px/1.45 ui-monospace,SFMono-Regular,Menlo,Consolas,monospace}
.think .txt{font-style:italic;color:var(--mut);border-left:3px solid var(--line);padding-left:12px}
.think .who{color:var(--mut)}
.tool,.write{background:var(--card);border-radius:10px;padding:10px 12px}
.tool.bad{box-shadow:inset 3px 0 0 var(--bad)}
.args{font:13px/1.45 ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;overflow-wrap:anywhere;margin:2px 0 8px}
.res .lbl{display:block;font-size:12px;color:var(--mut);margin-bottom:4px}
pre.out{margin:0;padding:9px 11px;background:var(--code);border-radius:8px;white-space:pre-wrap;overflow-wrap:anywhere;max-width:100%}
pre.out.bad{color:var(--bad)}
.more{margin-top:6px}
.more summary,.kedr-how summary{cursor:pointer;font-size:13px;color:var(--acc);padding:4px 0}
.more pre.out{margin-top:6px}
.plan{background:var(--card);border-radius:10px;padding:8px 12px}
.plan summary{cursor:pointer;display:flex;flex-wrap:wrap;align-items:baseline;gap:4px 8px;font-size:13px;color:var(--mut)}
.plan .hint{flex-basis:100%;order:3}
.plan pre.out{margin-top:8px}
.talk{display:flex;flex-direction:column;gap:8px}
.msg{border-radius:12px;padding:9px 12px;max-width:92%}
.msg.soyka{background:var(--soy);align-self:flex-end;box-shadow:inset 0 -2px 0 var(--soyb)}
.msg.kedr{background:var(--ked);align-self:flex-start;box-shadow:inset 0 -2px 0 var(--kedb)}
.msg.none .txt{color:var(--mut)}
.kedr-how{align-self:flex-start;max-width:92%;padding-left:12px;border-left:3px solid var(--kedb)}
.report{background:var(--card);border-radius:10px;padding:10px 12px;box-shadow:inset 3px 0 0 var(--acc)}
.report .who{color:var(--acc)}
.sys .txt{color:var(--mut)}
.sys.bad .who,.sys.bad .txt{color:var(--bad)}
.note{color:var(--mut);font-size:14px;margin:6px 0 0}
.empty{color:var(--mut)}
@media print{.more pre.out{display:block}details{display:block}}
`;

/* rows — st.runs по порядку; recOf(id) — сохранённые события запуска; cur — идущий сейчас запуск (если есть) */
export function transcript(rows, recOf, cur) {
  const list = rows.slice();
  if (cur) list.push({ id: cur.id, day: cur.day, n: cur.n, wake: cur.wake, t0: cur.t0, t1: cur.now, status: 'running' });
  const days = list.map(r => r.day).filter(Boolean).sort(), first = days[0], last = days.at(-1);
  const span = !first ? '' : first === last ? ruDate(list[0].t0) : ruDate(list.find(r => r.day === first).t0) + ' — ' + ruDate(list.findLast(r => r.day === last).t0);
  const real = list.filter(r => r.status !== 'skipped').length;
  const lead = 'Кордон «Каменный Ключ»' + (span ? ' · ' + span : '') + ' · ' + plural(real, 'запуск', 'запуска', 'запусков') + '. Время — местное (UTC+7) по часам мира.';
  const toc = list.length ? '<details class="toc"' + (list.length <= 10 ? ' open' : '') + '><summary>По дням · ' + list.length + '</summary><ol>'
    + list.map(r => '<li><a href="#r-' + esc(String(r.id).replace(/[^\w-]/g, '-')) + '">' + esc(r.wake ? 'внеплановый · ' + ruDate(r.t0) + ', ' + hm(r.t0) : dayTitle(r.t0)) + '</a>' + (r.status !== 'done' ? ' <span>· ' + esc(STATUS[r.status] || r.status) + '</span>' : '') + '</li>').join('') + '</ol></details>' : '';
  const body = list.length ? list.map(r => runHtml(r, r.status === 'running' ? { ev: cur.ev } : r.status === 'skipped' ? null : recOf(r.id))).join('\n') : '<p class="empty">Запусков ещё не было.</p>';
  const html = '<!DOCTYPE html>\n<html lang="ru"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Сойка — журнал наблюдения' + (span ? ' · ' + esc(span) : '') + '</title><style>' + CSS + '</style></head>'
    + '<body><main><h1>Сойка — журнал наблюдения</h1><p class="lead">' + esc(lead) + '</p>' + toc + body + '</main></body></html>\n';
  return { name: 'soyka-' + (first ? first + (last !== first ? '_' + last : '') : 'empty') + '.html', html };
}
