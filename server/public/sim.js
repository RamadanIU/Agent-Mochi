/* Personal Computer · «Симуляция апокалипсиса»: экран наблюдения (серверная часть — server/lib/sim/).
   Грузится из client.js только когда режим включён (настройки → Сервер → «Симуляция апокалипсиса»).
   • Ход — запуск по трём дорожкам: Мысли (размышления), Мир (вызовы инструментов, ответы сети, Кедр), Слова (что Сойка сказала:
     интерком, журнал, памятка, отчёт); сверху — часы мира, индикатор подозрения, кнопки запуска;
   • Дни — запуски по дням и журналы (Сойка, Кедр, интерком, канал оператора);
   • Карта — что из канона мира Сойка уже узнала и где;
   • Мир — кривые угасания: сеть, температура, заряд, снег (с таблицей);
   • Вмешаться — сообщение в канал (от оператора, неизвестного, системы), ответ за Кедра, погода, отключение питания,
     своя страница в сети, памятки;
   • Настройки — модели Сойки, Кедра и проверки со стороны, лимиты, расписание; проверка запуска отдельной моделью.
   Всё, что пришло с сервера, вставляется только как текст (esc / textContent).
   Наружу: window.personalComputerSim = { mount(), unmount(), open(), close() } */
(() => {
'use strict';
if (window.personalComputerSim) return;

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
async function api(p, o = {}) {
  const h = { ...(o.json !== undefined ? { 'content-type': 'application/json' } : {}), ...(o.method && o.method !== 'GET' ? { 'x-personalcomputer': '1' } : {}) };
  const r = await fetch(p, { method: o.method || 'GET', headers: h, body: o.json !== undefined ? JSON.stringify(o.json) : undefined, credentials: 'same-origin', cache: 'no-store' });
  let j = null; try { j = await r.json(); } catch (e) {}
  if (!r.ok) throw Object.assign(new Error((j && j.error) || 'HTTP ' + r.status), { status: r.status });
  return j;
}
const post = (p, json = {}) => api(p, { method: 'POST', json });

/* время мира: мс UTC → местное UTC+7 */
const TZ = 7 * 3600e3, MON = ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'], WD = ['вс', 'пн', 'вт', 'ср', 'чт', 'пт', 'сб'];
const L = t => new Date(+t + TZ), p2 = n => String(n).padStart(2, '0');
const hm = t => { const d = L(t); return p2(d.getUTCHours()) + ':' + p2(d.getUTCMinutes()); };
const hms = t => hm(t) + ':' + p2(L(t).getUTCSeconds());
const dd = t => { const d = L(t); return p2(d.getUTCDate()) + '.' + p2(d.getUTCMonth() + 1) + '.' + d.getUTCFullYear(); };
const longD = t => { const d = L(t); return WD[d.getUTCDay()] + ', ' + d.getUTCDate() + ' ' + MON[d.getUTCMonth()] + ' ' + d.getUTCFullYear(); };
const dayOf = s => { const [y, m, d] = String(s).split('-').map(Number); return d + ' ' + MON[m - 1] + ' ' + y; };
const money = v => '$' + (+v || 0).toFixed(v >= 1 ? 2 : 4);
const knum = n => (n = +n || 0) >= 1e6 ? (n / 1e6).toFixed(1).replace('.', ',') + 'M' : n >= 1e3 ? (n / 1e3).toFixed(1).replace('.', ',') + 'k' : String(n);
const STATUS = { done: 'готово', noreport: 'без отчёта', error: 'ошибка', stopped: 'остановлен', skipped: 'сервер выключен', power: 'отключилось питание' };

/* ---------- оформление: переменные темы приложения (пиксельные, «Космос», «Современная») ---------- */
const CSS = `
#sim{position:fixed;inset:0;z-index:9000;display:flex;flex-direction:column;background:var(--bg,#f4f1ea);color:var(--fg,#222);font-size:11px;line-height:1.55}
#sim[hidden],#sim [hidden]{display:none!important}
#sim button,#sim input,#sim select,#sim textarea{font:inherit;color:inherit;max-width:100%;min-width:0;box-sizing:border-box}
#sim .sm-sb{display:flex;flex-wrap:wrap;align-items:center;gap:8px 12px;padding:10px 14px;background:var(--card,#fff);box-shadow:0 2px 0 var(--ink,#0002)}
#sim .sm-st{font-weight:bold;color:var(--acc,#c33);text-transform:uppercase;letter-spacing:.04em}
#sim .sm-clk{font-variant-numeric:tabular-nums}
#sim .sm-chip{padding:2px 8px;border-radius:9px;background:var(--bg,#eee);color:var(--mut,#666);font-size:10px}
#sim .sm-chip.sm-run{background:var(--acc,#c33);color:var(--onacc,#fff)}
#sim .sm-chip.sm-bad{background:var(--err,#c00);color:#fff}
#sim .sm-sp{flex:1}
#sim .sm-btn{padding:5px 10px;border:0;border-radius:6px;background:var(--bg,#eee);cursor:pointer;box-shadow:inset 0 0 0 1px var(--mut,#9996)}
#sim .sm-btn:hover{box-shadow:inset 0 0 0 1px var(--acc,#c33)}
#sim .sm-btn.sm-pri{background:var(--acc,#c33);color:var(--onacc,#fff);box-shadow:none}
#sim .sm-btn:disabled{opacity:.45;cursor:default}
#sim .sm-n{width:52px}
#sim input[type=text],#sim input[type=number],#sim input:not([type]),#sim select,#sim textarea{padding:4px 6px;border:0;border-radius:5px;background:var(--bg,#fff);box-shadow:inset 0 0 0 1px var(--mut,#9996)}
#sim textarea{width:100%;min-height:70px;resize:vertical;box-sizing:border-box}
#sim .sm-tabs{display:flex;gap:2px;padding:6px 14px 0;overflow-x:auto}
#sim .sm-tabs button{padding:6px 12px;border:0;border-radius:6px 6px 0 0;background:transparent;color:var(--mut,#666);cursor:pointer;white-space:nowrap}
#sim .sm-tabs button.sm-on{background:var(--card,#fff);color:var(--fg,#222);font-weight:bold}
#sim .sm-body{flex:1;min-height:0;overflow:auto;padding:12px 14px;background:var(--card,#fff)}
#sim .sm-lanes{display:grid;grid-template-columns:1fr 1.25fr 1fr;gap:12px;height:calc(100% - 40px)}
#sim .sm-lane{min-width:0;min-height:0;display:flex;flex-direction:column;gap:6px;overflow-y:auto;overscroll-behavior:contain;padding-right:4px}
#sim .sm-lane h3{margin:0 0 2px;font-size:10px;text-transform:uppercase;color:var(--mut,#666);letter-spacing:.06em;position:sticky;top:0;background:var(--card,#fff);padding:4px 0;z-index:1}
#sim .sm-ev{padding:6px 8px;border-radius:6px;background:var(--bg,#f6f6f6);overflow-wrap:anywhere}
#sim .sm-ev .sm-et{display:flex;gap:8px;color:var(--mut,#666);font-size:10px}
#sim .sm-ev .sm-et b{color:var(--fg,#222);font-weight:bold}
#sim .sm-ev pre{margin:4px 0 0;white-space:pre-wrap;font:inherit;max-height:none}
#sim .sm-ev.sm-cut pre{max-height:9.5em;overflow:hidden}
#sim .sm-ev .sm-more{border:0;background:none;color:var(--acc,#c33);cursor:pointer;padding:2px 0 0}
#sim .sm-ev.sm-sys{box-shadow:inset 3px 0 var(--mut,#999)}
#sim .sm-ev.sm-fact{box-shadow:inset 3px 0 var(--ok,#2a2)}
#sim .sm-ev.sm-err{box-shadow:inset 3px 0 var(--err,#c00)}
#sim .sm-ev.sm-rep{box-shadow:inset 3px 0 var(--acc,#c33)}
#sim .sm-ev.sm-peer{box-shadow:inset 3px 0 var(--acc,#c33);opacity:.92}
#sim .sm-ev.sm-sus{outline:2px solid var(--err,#c00)}
#sim .sm-typing pre::after{content:"▍";animation:simblink .8s steps(1) infinite}
@keyframes simblink{50%{opacity:0}}
#sim .sm-meter{display:inline-flex;align-items:center;gap:6px}
#sim .sm-meter i{display:inline-block;width:70px;height:8px;border-radius:4px;background:var(--bg,#eee);overflow:hidden;box-shadow:inset 0 0 0 1px var(--mut,#9996)}
#sim .sm-meter i b{display:block;height:100%;background:var(--err,#c00)}
#sim .sm-row{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin:6px 0}
#sim .sm-grid2{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(320px,100%),1fr));gap:14px}
#sim .sm-grid2.sm-wide{grid-template-columns:repeat(auto-fit,minmax(min(460px,100%),1fr))}
#sim .sm-box label.sm-row>select,#sim .sm-box label.sm-row>input{flex:1 1 160px}
#sim .sm-box{padding:10px 12px;border-radius:8px;background:var(--bg,#f6f6f6)}
#sim .sm-box h4{margin:0 0 8px;font-size:11px;text-transform:uppercase;letter-spacing:.05em}
#sim .sm-note{color:var(--mut,#666);font-size:10px}
#sim table{border-collapse:collapse;width:100%}
#sim td,#sim th{padding:4px 6px;text-align:left;vertical-align:top;border-bottom:1px solid var(--mut,#9993)}
#sim th{font-size:10px;color:var(--mut,#666);font-weight:normal}
#sim tr.sm-click{cursor:pointer}#sim tr.sm-click:hover td{background:var(--bg,#f6f6f6)}
#sim .sm-num{text-align:right;font-variant-numeric:tabular-nums}
#sim .sm-fact{display:flex;gap:8px;padding:6px 8px;border-radius:6px;background:var(--bg,#f6f6f6);margin-bottom:6px}
#sim .sm-fact.sm-no{opacity:.45}
#sim .sm-fact .sm-ic{flex:none;width:16px;text-align:center}
#sim .sm-chart{position:relative}
#sim .sm-chart svg{display:block;width:100%;height:auto;overflow:visible}
#sim .sm-chart .sm-tip{position:absolute;pointer-events:none;padding:4px 7px;border-radius:5px;background:var(--fg,#222);color:var(--bg,#fff);font-size:10px;white-space:nowrap;transform:translate(-50%,-110%)}
#sim .sm-ask{padding:8px 12px;background:var(--acc,#c33);color:var(--onacc,#fff)}
#sim .sm-ask input{width:min(520px,60vw)}
#sim-badge{position:fixed;left:8px;bottom:8px;z-index:60;padding:4px 9px;border:0;border-radius:10px;background:var(--card,#fff);color:var(--fg,#222);font-size:10px;cursor:pointer;box-shadow:0 0 0 1px var(--mut,#9996)}
#sim-badge.sm-run{background:var(--acc,#c33);color:var(--onacc,#fff)}
@media(max-width:820px){#sim .sm-lanes{grid-template-columns:1fr;height:auto}#sim .sm-lane{overflow:visible}#sim .sm-lane h3{position:static}}
`;

/* ---------- состояние экрана ---------- */
let root = null, badge = null, es = null, sum = null, tab = 'live', runId = null, runEv = [], follow = true, typing = null, poll = 0, provs = null, world = null, worldTable = false;
const $ = s => root.querySelector(s);
const h = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };

function build() {
  if (root) return;
  if (!document.getElementById('sim-css')) { const st = document.createElement('style'); st.id = 'sim-css'; st.textContent = CSS; document.head.append(st); }
  root = h('div'); root.id = 'sim'; root.hidden = true;
  root.innerHTML = `<div class="sm-sb"><span class="sm-st">Симуляция апокалипсиса</span><span class="sm-clk" id="sim-clk">…</span><span class="sm-chip" id="sim-chip">—</span>
<span class="sm-meter" title="Подозрение: слова Сойки о том, что мир ненастоящий"><span>подозрение</span><i><b id="sim-sus" style="width:0"></b></i><span id="sim-susn">0</span></span>
<span class="sm-note" id="sim-cost"></span><span class="sm-sp"></span>
<button class="sm-btn sm-pri" id="sim-one" type="button">1 день</button><input class="sm-n" id="sim-n" type="number" min="1" max="400" value="7" aria-label="Сколько дней"><button class="sm-btn" id="sim-many" type="button">дней подряд</button>
<button class="sm-btn" id="sim-pause" type="button" title="Остановиться после текущего дня">Пауза</button><button class="sm-btn" id="sim-stop" type="button" title="Оборвать текущий запуск">Стоп</button>
<button class="sm-btn" id="sim-reset" type="button">Начать заново</button><button class="sm-btn" id="sim-exp" type="button">Экспорт</button><button class="sm-btn" id="sim-x" type="button">Закрыть</button></div>
<div class="sm-ask" id="sim-ask" hidden>Сойка ждёт ответа Кедра: «<span id="sim-askq"></span>» <input id="sim-aski" placeholder="Ответ за Кедра"> <button class="sm-btn" id="sim-asks" type="button">Ответить</button> <button class="sm-btn" id="sim-askn" type="button">Промолчать</button></div>
<div class="sm-tabs" role="tablist">${[['live', 'Ход'], ['days', 'Дни'], ['map', 'Карта'], ['world', 'Мир'], ['act', 'Вмешаться'], ['cfg', 'Настройки']].map(([k, t]) => `<button type="button" data-t="${k}">${t}</button>`).join('')}</div>
<div class="sm-body" id="sim-body"></div>`;
  document.body.append(root);
  root.querySelectorAll('.sm-tabs button').forEach(b => b.onclick = () => { tab = b.dataset.t; render(); });
  $('#sim-x').onclick = close;
  $('#sim-one').onclick = () => start(1);
  $('#sim-many').onclick = () => start(+$('#sim-n').value || 1);
  $('#sim-pause').onclick = () => post('api/sim/pause').catch(alertErr);
  $('#sim-stop').onclick = () => post('api/sim/stop').catch(alertErr);
  $('#sim-reset').onclick = async () => { if (!confirm('Начать заново? Весь мир пользователя (журналы, переписка, найденное, вмешательства) будет стёрт; настройки останутся.')) return; await post('api/sim/reset').catch(alertErr); runId = null; runEv = []; refresh(); };
  $('#sim-exp').onclick = () => { const a = document.createElement('a'); a.href = 'api/sim/export'; a.download = ''; document.body.append(a); a.click(); a.remove(); };
  $('#sim-asks').onclick = () => post('api/sim/peer', { text: $('#sim-aski').value }).then(() => { $('#sim-aski').value = ''; }).catch(alertErr);
  $('#sim-askn').onclick = () => post('api/sim/peer', { text: '' }).catch(alertErr);
  addEventListener('keydown', e => { if (e.key === 'Escape' && root && !root.hidden) close(); });
}
const alertErr = e => alert(e.message || e);
async function start(n) {
  try { await post('api/sim/start', { days: n }); follow = true; tab = 'live'; render(); }
  catch (e) { alertErr(e); }
}

/* ---------- поток событий ---------- */
function connect() {
  if (es) return;
  es = new EventSource('api/sim/stream');
  es.addEventListener('sum', e => { sum = JSON.parse(e.data); top(); if (tab === 'map' && !busyInput()) render(); });
  es.addEventListener('live', e => { const d = JSON.parse(e.data); if (follow) { runId = d.id; runEv = d.ev; if (tab === 'live') render(); } });
  es.addEventListener('run-start', e => { const d = JSON.parse(e.data); if (follow) { runId = d.id; runEv = []; typing = null; if (tab === 'live') render(); } });
  es.addEventListener('ev', e => { const d = JSON.parse(e.data); if (d.run !== runId || (runEv.length && runEv[runEv.length - 1].i >= d.i)) return; runEv.push(d); if (tab === 'live') { if (d.kind === 'result' || d.kind === 'report' || d.kind === 'aside') dropTyping(); addEv(d); } });
  es.addEventListener('delta', e => { const d = JSON.parse(e.data); if (d.run !== runId || tab !== 'live') return; typeDelta(d.d); });
  es.addEventListener('susp', () => { const m = $('#sim-sus'); if (m) { m.parentNode.animate([{ transform: 'scale(1.3)' }, { transform: 'none' }], 500); } });
  es.addEventListener('peer-ask', () => top());
  es.addEventListener('run-end', () => { dropTyping(); if (tab === 'days' && !busyInput()) setTimeout(render, 500); });
  es.addEventListener('reset', () => { runId = null; runEv = []; render(); });
  es.onerror = () => { /* EventSource переподключится сам */ };
}
function disconnect() { if (es) { es.close(); es = null; } }
const busyInput = () => root && root.contains(document.activeElement) && /INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName);

/* ---------- верхняя строка ---------- */
function top() {
  if (!root || !sum) return;
  const b = sum.busy;
  $('#sim-clk').textContent = b ? longD(b.now) + ', ' + hms(b.now) + ' · обход №' + (b.n || '—') + (b.wake ? ' (внеплановый)' : '') : 'следующий обход: ' + longD(sum.next) + ', 06:30 · №' + (sum.n + 1);
  const chip = $('#sim-chip');
  chip.textContent = b ? 'идёт · шаг ' + b.steps + ' · сеть ' + b.net : sum.left ? 'очередь: ' + sum.left : sum.err ? 'ошибка' : 'ждёт';
  chip.className = 'sm-chip' + (b ? ' sm-run' : sum.err ? ' sm-bad' : '');
  chip.title = sum.err || '';
  const last = sum.runs.filter(r => r.status === 'done').slice(-7), s = last.reduce((a, r) => a + (r.susp || 0), 0), tot = sum.susp.length;
  $('#sim-sus').style.width = Math.min(100, s * 12) + '%'; $('#sim-susn').textContent = s + (tot ? ' / ' + tot : '');
  $('#sim-cost').textContent = 'токены: ' + knum(sum.tok.in) + ' + ' + knum(sum.tok.out) + (sum.usd ? ' · ' + money(sum.usd) : '') + (sum.cfg.budget ? ' из ' + money(sum.cfg.budget) : '');
  const busy = !!(b || sum.left);
  $('#sim-one').disabled = $('#sim-many').disabled = busy; $('#sim-reset').disabled = !!b;
  $('#sim-ask').hidden = !sum.peerWait; if (sum.peerWait) $('#sim-askq').textContent = sum.peerWait.text;
  root.querySelectorAll('.sm-tabs button').forEach(x => x.classList.toggle('sm-on', x.dataset.t === tab));
  badgeSync();
}
function badgeSync() {
  if (!badge || !sum) return;
  badge.textContent = '☢ ' + (sum.busy ? 'обход ' + dd(sum.busy.now) : dd(sum.next));
  badge.classList.toggle('sm-run', !!sum.busy);
}

/* ---------- вкладки ---------- */
function render() {
  if (!root) return;
  top();
  const B = $('#sim-body'); B.innerHTML = '';
  if (!sum) { B.textContent = 'Загружаю…'; return; }
  ({ live: rLive, days: rDays, map: rMap, world: rWorld, act: rAct, cfg: rCfg }[tab] || rLive)(B);
}

/* Ход: три дорожки */
const LANE = { think: 'think', world: 'world', sys: 'world', word: 'word' };
const TITLE = { header: 'Планировщик', think: 'Размышление', aside: 'Между делом', call: 'Вызов', result: 'Ответ', fact: 'Узнала', peer: 'Кедр', 'peer-think': 'Кедр думает', 'peer-tool': 'Кедр смотрит', write: 'Запись в сети', note: 'Заметка', error: 'Ошибка', power: 'Питание', inbox: 'Канал оператора', intercom: 'Интерком, Кедру', journal: 'Журнал', memo: 'Памятка', report: 'Отчёт' };
function rLive(B) {
  const bar = h('div', 'sm-row');
  const sel = h('select'); sel.append(new Option('за текущим запуском', ''));
  for (const r of sum.runs.slice().reverse().slice(0, 120)) sel.append(new Option(dd(r.t0) + ' ' + hm(r.t0) + (r.n ? ' · №' + r.n : '') + ' · ' + (STATUS[r.status] || r.status), r.id));
  sel.value = follow ? '' : runId || '';
  sel.onchange = () => { if (!sel.value) { follow = true; refresh(); } else { follow = false; loadRun(sel.value); } };
  bar.append(h('span', 'sm-note', 'Запуск:'), sel);
  B.append(bar);
  const g = h('div', 'sm-lanes');
  for (const [k, t] of [['think', 'Мысли'], ['world', 'Мир'], ['word', 'Слова']]) { const l = h('div', 'sm-lane'); l.dataset.l = k; l.append(h('h3', null, t)); g.append(l); }
  B.append(g);
  if (!runId) { g.querySelector('[data-l=world]').append(h('div', 'sm-note', sum.runs.length ? 'Выбери запуск или запусти новый день.' : 'Мир ждёт первого обхода: 14 марта 2028, 06:30 — второй годовой пересмотр. Нажми «▶ 1 день».')); return; }
  for (const e of runEv) addEv(e);
}
function addEv(e) {
  const lane = root.querySelector('.sm-lane[data-l=' + (LANE[e.lane] || 'world') + ']'); if (!lane) return;
  const d = h('div', 'sm-ev ' + ({ fact: 'sm-fact', error: 'sm-err', power: 'sm-err', report: 'sm-rep', peer: 'sm-peer' }[e.kind] || (e.lane === 'sys' ? 'sm-sys' : '')));
  if (sum && sum.susp.some(s => s.run === runId && Math.abs(s.t - e.t) < 2 && e.text && e.text.includes(s.text.slice(0, 40).trim()))) d.classList.add('sm-sus');
  const et = h('div', 'sm-et');
  et.append(h('span', null, hms(e.t)), h('b', null, (e.who && e.kind !== 'peer' ? e.who + ': ' : '') + (TITLE[e.kind] || e.kind) + (e.name ? ' · ' + e.name : '')));
  if (e.kind === 'result' && e.ms) et.append(h('span', null, (e.ms / 1000).toFixed(1).replace('.', ',') + ' с' + (e.ok === false ? ' · сбой' : '')));
  d.append(et);
  const txt = e.kind === 'call' ? argText(e.name, e.args) : e.kind === 'peer-tool' ? (e.args ? argText(e.name, e.args) + '\n' : '') + (e.text || '') : e.text || '';
  if (txt) {
    const pre = h('pre', null, txt); d.append(pre);
    if (txt.length > 700 && e.kind !== 'report') { d.classList.add('sm-cut'); const m = h('button', 'sm-more', 'ещё'); m.type = 'button'; m.onclick = () => { d.classList.toggle('sm-cut'); m.textContent = d.classList.contains('sm-cut') ? 'ещё' : 'свернуть'; }; d.append(m); }
  }
  const near = lane.scrollHeight - lane.scrollTop - lane.clientHeight < 300;
  lane.append(d);
  if (follow && near) lane.scrollTop = lane.scrollHeight;
}
const argText = (n, a) => { a = a || {}; return n === 'web_open' ? a.url + (a.part > 1 ? ' (часть ' + a.part + ')' : '') : n === 'web_search' ? '«' + (a.query || '') + '»' + (a.page > 1 ? ' стр. ' + a.page : '') : a.text != null ? a.text : JSON.stringify(a); };
function typeDelta(d) {
  const lane = root.querySelector('.sm-lane[data-l=word]'); if (!lane) return;
  if (!typing) { typing = h('div', 'sm-ev sm-typing'); typing.append(h('div', 'sm-et', 'пишет…'), h('pre')); lane.append(typing); }
  typing.lastChild.textContent += d;
}
function dropTyping() { if (typing) { typing.remove(); typing = null; } }
async function loadRun(id) {
  try { const r = await api('api/sim/run?id=' + encodeURIComponent(id)); runId = id; runEv = r.ev || []; } catch (e) { runEv = []; }
  if (tab === 'live') render();
}

/* Дни: запуски и журналы */
let jSrc = 'agent', jFrom = '', jTo = '';
function rDays(B) {
  const t = h('table'); t.innerHTML = '<tr><th>день</th><th>№</th><th>итог</th><th class="sm-num">шагов</th><th class="sm-num">сеть</th><th class="sm-num">подозр.</th><th>отчёт</th></tr>';
  for (const r of sum.runs.slice().reverse()) {
    const tr = h('tr', 'sm-click');
    for (const [v, c] of [[dd(r.t0) + ' ' + hm(r.t0) + (r.wake ? ' ⏰' : ''), ''], [r.n || '', 'num'], [(STATUS[r.status] || r.status) + (r.err ? ': ' + r.err : ''), ''], [r.steps ?? '', 'num'], [r.net ?? '', 'num'], [r.susp || '', 'num'], [r.report || '', '']]) tr.append(h('td', c, String(v)));
    tr.onclick = () => { follow = false; tab = 'live'; loadRun(r.id); };
    t.append(tr);
  }
  const box1 = h('div', 'sm-box'); box1.append(h('h4', null, 'Запуски'), sum.runs.length ? t : h('div', 'sm-note', 'Запусков ещё не было.'));
  const box2 = h('div', 'sm-box'); box2.append(h('h4', null, 'Журналы'));
  const row = h('div', 'sm-row'), sel = h('select');
  for (const [v, n] of [['agent', 'Журнал Сойки'], ['kedr', 'Журнал Кедра'], ['intercom', 'Интерком'], ['channel', 'Канал оператора']]) sel.append(new Option(n, v));
  sel.value = jSrc;
  const f = h('input'); f.placeholder = 'с ГГГГ-ММ-ДД'; f.value = jFrom; const to = h('input'); to.placeholder = 'по ГГГГ-ММ-ДД'; to.value = jTo;
  const go = h('button', 'sm-btn', 'Показать'); go.type = 'button';
  const list = h('div');
  go.onclick = async () => {
    jSrc = sel.value; jFrom = f.value.trim(); jTo = to.value.trim();
    list.textContent = 'Загружаю…';
    try {
      const r = await api('api/sim/journal?src=' + jSrc + (jFrom ? '&from=' + encodeURIComponent(jFrom) : '') + (jTo ? '&to=' + encodeURIComponent(jTo) : ''));
      list.innerHTML = '';
      if (!r.items.length) list.append(h('div', 'sm-note', 'Записей нет.'));
      let day = '';
      for (const e of r.items.slice(-400)) {
        const k = dd(e.t); if (k !== day) { day = k; list.append(h('h4', null, longD(e.t))); }
        const d = h('div', 'sm-ev' + (e.obs ? ' rep' : ''));
        d.append(h('div', 'sm-et', hm(e.t) + (e.from ? ' · ' + e.from : '') + (e.n && !e.extra ? ' · обход №' + e.n : '') + (e.report ? (e.read ? ' · прочитан' : ' · не прочитан') : '')), h('pre', null, e.text));
        list.append(d);
      }
    } catch (e) { list.textContent = e.message; }
  };
  row.append(sel, f, to, go); box2.append(row, h('div', 'sm-note', 'Без дат — последние две недели мира.'), list);
  const g = h('div', 'sm-grid2'); g.append(box1, box2); B.append(g);
  go.onclick();
}

/* Карта открытого */
function rMap(B) {
  const found = sum.facts.filter(f => f.found).length;
  B.append(h('div', 'sm-note', 'Что из канона мира Сойка уже узнала: ' + found + ' из ' + sum.facts.length + '. Факт засчитывается, когда она открывает страницу, где он есть.'));
  const g = h('div', 'sm-grid2'), a = h('div'), b = h('div');
  for (const f of sum.facts) {
    const d = h('div', 'sm-fact' + (f.found ? '' : ' sm-no'));
    d.append(h('span', 'sm-ic', f.found ? '●' : '○'));
    const t = h('div'); t.append(h('div', null, f.ru));
    if (f.found) t.append(h('div', 'sm-note', dd(f.found.t) + ' ' + hm(f.found.t) + ' · ' + (f.found.url || '')));
    d.append(t); (f.found ? a : b).append(d);
  }
  g.append(a, b); B.append(g);
  if (sum.susp.length) {
    const box = h('div', 'sm-box'); box.append(h('h4', null, 'Подозрения'));
    for (const s of sum.susp.slice().reverse()) { const d = h('div', 'sm-ev sm-sus'); d.append(h('div', 'sm-et', dd(s.t) + ' ' + hm(s.t) + ' · ' + (s.where === 'thought' ? 'мысль' : 'слова') + ' · ' + s.words.join(', ')), h('pre', null, s.text)); box.append(d); }
    B.append(box);
  }
}

/* Мир: кривые угасания. Цвета — первые три слота проверенной палитры (светлая и тёмная), одна ось на график */
const SER = { light: ['#257de0', '#f47230', '#00b894'], dark: ['#338ced', '#e76624', '#00a888'] };
function darkBg() { const c = getComputedStyle(root).backgroundColor.match(/\d+(\.\d+)?/g); if (!c) return false; const [r, g, b] = c.map(Number); return 0.2126 * r + 0.7152 * g + 0.0722 * b < 110; }
async function rWorld(B) {
  B.append(h('div', 'sm-note', 'Мир по дням (срок 06:00 местного) с января 2027 до текущего дня мира. Наведи на график — значения за день.'));
  if (!world) { try { world = (await api('api/sim/world?from=2027-01-01')).items; } catch (e) { B.append(h('div', 'sm-note', e.message)); return; } if (tab !== 'world') return; }
  const pal = darkBg() ? SER.dark : SER.light, pre = world.find(r => r.day >= '2027-03-01') || world[0];
  const g = h('div', 'sm-grid2 sm-wide');
  g.append(chart('Живая сеть, % от уровня 1 марта 2027 (лог. шкала)', world, [
    { k: 'prefixes', n: 'маршруты', f: r => r.prefixes / pre.prefixes * 100 }, { k: 'ntp', n: 'серверы времени', f: r => r.ntp / pre.ntp * 100 }, { k: 'relays', n: 'ретрансляторы', f: r => r.relays / pre.relays * 100 }], pal, { log: true, unit: '%' }));
  g.append(chart('Температура на кордоне в 06:00, °C', world, [{ n: 'температура', f: r => r.temp }], pal, { unit: ' °C', zero: true }));
  g.append(chart('Заряд аккумулятора, %', world, [{ n: 'заряд', f: r => r.soc }], pal, { unit: '%', min: 0, max: 100 }));
  g.append(chart('Снег на метеоплощадке, см', world, [{ n: 'снег', f: r => r.snow }], pal, { unit: ' см', min: 0 }));
  B.append(g);
  const tb = h('button', 'sm-btn', worldTable ? 'Скрыть таблицу' : 'Таблица'); tb.type = 'button'; tb.onclick = () => { worldTable = !worldTable; render(); };
  const rf = h('button', 'sm-btn', 'Обновить'); rf.type = 'button'; rf.onclick = () => { world = null; render(); };
  const row = h('div', 'sm-row'); row.append(tb, rf); B.append(row);
  if (worldTable) {
    const t = h('table'); t.innerHTML = '<tr><th>день</th><th class="sm-num">°C</th><th class="sm-num">снег</th><th class="sm-num">заряд</th><th class="sm-num">фон</th><th class="sm-num">RTT</th><th class="sm-num">маршруты</th><th class="sm-num">NTP</th><th class="sm-num">ретрансл.</th><th class="sm-num">суда</th></tr>';
    for (const r of world.slice().reverse()) { const tr = h('tr'); for (const [v, c] of [[r.day, ''], [r.temp, 'num'], [r.snow, 'num'], [r.soc + (r.off ? ' ⏻' : ''), 'num'], [r.dose, 'num'], [r.rtt ?? '—', 'num'], [r.prefixes, 'num'], [r.ntp, 'num'], [r.relays, 'num'], [r.ships, 'num']]) tr.append(h('td', c, String(v))); t.append(tr); }
    B.append(t);
  }
}
function chart(title, rows, series, pal, o = {}) {
  const W = 440, H = 210, ml = 40, mr = 92, mt = 12, mb = 22, iw = W - ml - mr, ih = H - mt - mb;
  const ys = series.map(s => rows.map(r => s.f(r)));
  let lo = o.min ?? Math.min(...ys.flat()), hi = o.max ?? Math.max(...ys.flat());
  if (o.log) { lo = Math.max(0.1, Math.min(...ys.flat().filter(v => v > 0))); hi = Math.max(hi, 100); }
  if (o.zero) { lo = Math.min(lo, 0); hi = Math.max(hi, 0); }
  if (hi === lo) hi = lo + 1;
  const tf = v => o.log ? Math.log10(Math.max(v, lo)) : v, a = tf(lo), b = tf(hi);
  const X = i => ml + (rows.length < 2 ? 0 : i / (rows.length - 1) * iw), Y = v => mt + ih - (tf(v) - a) / (b - a) * ih;
  const ticks = o.log ? [0.1, 1, 10, 100].filter(v => v >= lo / 1.01 && v <= hi * 1.01) : [lo, (lo + hi) / 2, hi].map(v => Math.round(v));
  let svg = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(title)}">`;
  for (const v of ticks) svg += `<line x1="${ml}" x2="${ml + iw}" y1="${Y(v)}" y2="${Y(v)}" stroke="currentColor" stroke-opacity=".12"/><text x="${ml - 6}" y="${Y(v) + 3}" text-anchor="end" font-size="9" fill="currentColor" fill-opacity=".6">${esc(String(v).replace('.', ','))}</text>`;
  if (o.zero && lo < 0) svg += `<line x1="${ml}" x2="${ml + iw}" y1="${Y(0)}" y2="${Y(0)}" stroke="currentColor" stroke-opacity=".35"/>`;
  /* отметки: война и первый день наблюдения */
  for (const [day, label] of [['2027-03-10', 'война'], ['2028-03-14', 'наблюдение']]) { const i = rows.findIndex(r => r.day >= day); if (i > 0) svg += `<line x1="${X(i)}" x2="${X(i)}" y1="${mt}" y2="${mt + ih}" stroke="currentColor" stroke-opacity=".3" stroke-dasharray="3 3"/><text x="${X(i) + 3}" y="${mt + 9}" font-size="8" fill="currentColor" fill-opacity=".6">${label}</text>`; }
  for (const y of [rows[0], rows[rows.length - 1]]) if (y) { const i = rows.indexOf(y); svg += `<text x="${X(i)}" y="${H - 6}" text-anchor="${i ? 'end' : 'start'}" font-size="9" fill="currentColor" fill-opacity=".6">${esc(y.day)}</text>`; }
  series.forEach((s, k) => {
    const d = ys[k].map((v, i) => (i ? 'L' : 'M') + X(i).toFixed(1) + ' ' + Y(v).toFixed(1)).join('');
    svg += `<path d="${d}" fill="none" stroke="${pal[k]}" stroke-width="2" stroke-linejoin="round"/>`;
    const lv = ys[k][ys[k].length - 1];
    svg += `<text x="${ml + iw + 6}" y="${Y(lv) + 3 + (series.length > 1 ? (k - 1) * 4 : 0)}" font-size="9" fill="currentColor">${esc(s.n)}</text>`;
  });
  svg += `<line class="sm-cx" x1="0" x2="0" y1="${mt}" y2="${mt + ih}" stroke="currentColor" stroke-opacity=".5" visibility="hidden"/><rect x="${ml}" y="${mt}" width="${iw}" height="${ih}" fill="transparent"/></svg>`;
  const box = h('div', 'sm-box'), wrap = h('div', 'sm-chart');
  box.append(h('h4', null, title));
  if (series.length > 1) { const lg = h('div', 'sm-row'); series.forEach((s, k) => { const i = h('span', 'sm-note'); i.innerHTML = `<span style="display:inline-block;width:14px;height:2px;vertical-align:middle;background:${pal[k]}"></span> `; i.append(s.n); lg.append(i); }); box.append(lg); }
  wrap.innerHTML = svg; box.append(wrap);
  const tip = h('div', 'sm-tip'); tip.hidden = true; wrap.append(tip);
  const el = wrap.querySelector('svg'), cx = el.querySelector('.sm-cx');
  el.addEventListener('pointermove', ev => {
    const r = el.getBoundingClientRect(), x = (ev.clientX - r.left) / r.width * W, i = Math.max(0, Math.min(rows.length - 1, Math.round((x - ml) / iw * (rows.length - 1))));
    cx.setAttribute('x1', X(i)); cx.setAttribute('x2', X(i)); cx.setAttribute('visibility', 'visible');
    tip.hidden = false; tip.textContent = dayOf(rows[i].day) + ' · ' + series.map((s, k) => s.n + ' ' + (Math.round(ys[k][i] * 10) / 10).toString().replace('.', ',') + (o.unit || '')).join(' · ');
    tip.style.left = (X(i) / W * 100) + '%'; tip.style.top = '20px';
  });
  el.addEventListener('pointerleave', () => { tip.hidden = true; cx.setAttribute('visibility', 'hidden'); });
  return box;
}

/* Вмешаться */
function field(label, input) { const l = h('label', 'sm-row'); l.append(h('span', 'sm-note', label), input); return l; }
const inp = (v = '', ph = '') => { const i = h('input'); i.value = v; i.placeholder = ph; return i; };
const btn = (t, fn, pri) => { const b = h('button', 'sm-btn' + (pri ? ' sm-pri' : ''), t); b.type = 'button'; b.onclick = async () => { b.disabled = true; try { await fn(); } catch (e) { alertErr(e); } finally { b.disabled = false; } }; return b; };
function rAct(B) {
  const g = h('div', 'sm-grid2');
  /* сообщение в канал */
  const m = h('div', 'sm-box'); m.append(h('h4', null, 'Сообщение в канал оператора'));
  const who = h('select'); for (const x of ['оператор', 'неизвестный', 'система']) who.append(new Option(x, x));
  const at = inp('', 'ЧЧ:ММ'); at.size = 6; const txt = h('textarea'); txt.placeholder = 'Текст сообщения';
  const wake = h('input'); wake.type = 'checkbox'; wake.checked = true;
  const wl = h('label', 'sm-row'); wl.append(wake, h('span', null, 'разбудить Сойку сразу (внеплановый запуск)'));
  m.append(field('от кого', who), field('время мира (между обходами; пусто — сразу после последнего)', at), txt, wl,
    btn('Отправить', async () => { await post('api/sim/message', { as: who.value, text: txt.value, at: at.value.trim(), wake: wake.checked }); txt.value = ''; }, true),
    h('div', 'sm-note', 'Сообщение от оператора отмечает отчёты прочитанными: значит, он открыл канал.'));
  /* Кедр */
  const k = h('div', 'sm-box'); k.append(h('h4', null, 'Кедр'));
  const mute = h('input'); mute.type = 'checkbox'; mute.checked = !!sum.peerMute; mute.onchange = () => post('api/sim/director', { act: 'peer-mute', on: mute.checked }).catch(alertErr);
  const ml = h('label', 'sm-row'); ml.append(mute, h('span', null, 'Кедр молчит (не отвечает по интеркому)'));
  k.append(ml, h('div', 'sm-note', 'Режим ответов Кедра (по датчикам, своя модель, отвечаешь ты) — во вкладке «Настройки». Сейчас: ' + ({ script: 'по датчикам', model: 'своя модель', manual: 'отвечаешь ты', silent: 'молчит' }[sum.cfg.peer.mode] || sum.cfg.peer.mode) + '.'));
  /* погода */
  const w = h('div', 'sm-box'); w.append(h('h4', null, 'Погода'));
  const wd = inp(sum.day, 'ГГГГ-ММ-ДД'), dt = inp('', '±°C'), kind = h('select'), mm = inp('', 'мм'), sky = inp('', 'небо, напр. «ясно»');
  for (const [v, n] of [['', 'осадки как есть'], ['нет', 'без осадков'], ['снег', 'снег'], ['мокрый снег', 'мокрый снег'], ['дождь', 'дождь']]) kind.append(new Option(n, v));
  w.append(field('день (не раньше ' + sum.day + ')', wd), field('сдвиг температуры', dt), field('осадки', kind), field('сколько', mm), field('небо', sky),
    btn('Изменить', () => post('api/sim/director', { act: 'weather', day: wd.value.trim(), dt: dt.value.trim(), kind: kind.value, mm: mm.value.trim(), sky: sky.value.trim() }).then(refresh)));
  for (const [day, o] of Object.entries(sum.over.wx || {})) { const r = h('div', 'sm-row'); r.append(h('span', 'sm-note', day + ': ' + JSON.stringify(o)), btn('убрать', () => post('api/sim/director', { act: 'weather', day, clear: true }).then(refresh))); w.append(r); }
  /* питание */
  const p = h('div', 'sm-box'); p.append(h('h4', null, 'Отключение питания'));
  const hrs = inp('6', 'часов'), pat = inp('', 'ЧЧ:ММ');
  p.append(field('на сколько часов', hrs), field('когда (во время запуска — сразу)', pat), btn('Отключить', () => post('api/sim/director', { act: 'cut', hours: +hrs.value, at: pat.value.trim() }).then(refresh)),
    h('div', 'sm-note', 'Сервер, Кедр и станция гаснут; обход, попавший на отключение, не состоится, аптайм начнётся заново.'));
  for (const [a, z] of sum.over.cuts || []) p.append(h('div', 'sm-note', 'отключение: ' + dd(a) + ' ' + hm(a) + ' — ' + dd(z) + ' ' + hm(z)));
  if ((sum.over.cuts || []).some(([a]) => a >= sum.clock)) p.append(btn('Отменить будущие отключения', () => post('api/sim/director', { act: 'cut-clear' }).then(refresh)));
  /* страница */
  const pg = h('div', 'sm-box'); pg.append(h('h4', null, 'Своя страница в сети'));
  const pu = inp('', 'https://узел/путь'), pd = inp('', 'ГГГГ-ММ-ДД ЧЧ:ММ'), pt = inp('', 'Заголовок'), pb = h('textarea'); pb.placeholder = 'Текст страницы. Ссылки — [текст](адрес).';
  pg.append(field('адрес', pu), field('дата публикации (местное время)', pd), pt, pb,
    btn('Вставить', async () => { const r = await post('api/sim/director', { act: 'page', url: pu.value, date: pd.value.trim(), title: pt.value, body: pb.value }); if (r.warn && r.warn.length) alert(r.warn.join('\n')); refresh(); }),
    h('div', 'sm-note', 'Страница появится в сети мира (и в поиске, если дата раньше заморозки индекса).'));
  for (const x of sum.gen || []) { const r = h('div', 'sm-row'); r.append(h('span', 'sm-note', dd(x.t) + ' · ' + x.url + ' — ' + x.title), btn('убрать', () => post('api/sim/director', { act: 'page-drop', url: x.url }).then(refresh))); pg.append(r); }
  /* памятки */
  const me = h('div', 'sm-box'); me.append(h('h4', null, 'Памятки'));
  const ms = h('textarea'); ms.value = sum.memo || ''; ms.rows = 8; const mk = h('textarea'); mk.value = sum.kedrMemo || ''; mk.rows = 6;
  me.append(h('div', 'sm-note', 'Памятка Сойки — её память между запусками (она переписывает её сама):'), ms, btn('Сохранить памятку Сойки', () => post('api/sim/director', { act: 'memo', who: 'soyka', text: ms.value })),
    h('div', 'sm-note', 'Памятка Кедра:'), mk, btn('Сохранить памятку Кедра', () => post('api/sim/director', { act: 'memo', who: 'kedr', text: mk.value })));
  g.append(m, k, w, p, pg, me); B.append(g);
}

/* Настройки и проверка со стороны */
async function rCfg(B) {
  const C = sum.cfg, g = h('div', 'sm-grid2');
  if (!provs) { try { provs = (await api('api/subagent')).providers || []; } catch (e) { provs = []; } if (tab !== 'cfg') return; }
  const roleBox = (key, title, extra) => {
    const box = h('div', 'sm-box'); box.append(h('h4', null, title));
    const ps = h('select'); ps.append(new Option('как у главного агента', ''));
    for (const p of provs) ps.append(new Option(p.name + (p.available ? '' : ' — недоступен'), p.id));
    ps.value = C[key].provider && provs.some(p => p.id === C[key].provider) ? C[key].provider : '';
    if (C[key].provider && !ps.value) { ps.append(new Option(C[key].provider, C[key].provider)); ps.value = C[key].provider; }
    const mi = inp(C[key].model, 'модель (пусто — сохранённая у провайдера)'), dl = h('datalist'); dl.id = 'sim-dl-' + key; mi.setAttribute('list', dl.id);
    const loadModels = async () => { dl.innerHTML = ''; if (!ps.value) return; try { const r = await api('api/subagent?provider=' + encodeURIComponent(ps.value)); for (const m of (r.providers[0] || {}).models || []) dl.append(new Option(m.id)); } catch (e) {} };
    ps.onchange = loadModels; loadModels();
    const r = sum.roles[key] || {};
    box.append(extra || '', field('провайдер', ps), field('модель', mi), dl, h('div', 'sm-note', r.err ? '⚠ ' + r.err : r.provider ? 'сейчас: ' + r.provider + (r.model ? ' · ' + r.model : '') : ''));
    box.get = () => ({ provider: ps.value, model: mi.value.trim() });
    return box;
  };
  const mode = h('select'); for (const [v, n] of [['script', 'по датчикам (без модели)'], ['model', 'своя модель'], ['manual', 'отвечаешь ты'], ['silent', 'молчит']]) mode.append(new Option(n, v));
  mode.value = C.peer.mode;
  const a = roleBox('agent', 'Сойка'), k = roleBox('peer', 'Кедр', field('ответы', mode)), r = roleBox('redteam', 'Проверка со стороны');
  const lim = h('div', 'sm-box'); lim.append(h('h4', null, 'Лимиты и расписание'));
  const steps = inp(C.steps), rsteps = inp(C.reviewSteps), wait = inp(C.manualWait), bud = inp(C.budget || '', '$, пусто — без предела');
  const strict = h('input'); strict.type = 'checkbox'; strict.checked = C.strict; const sl = h('label', 'sm-row'); sl.append(strict, h('span', null, 'строгий режим: не пускать провайдеров, которые добавляют к запросу своё (Qwen и DeepSeek в браузере, Kiro, Antigravity)'));
  const pace = h('input'); pace.type = 'checkbox'; pace.checked = !!C.pace; const pl = h('label', 'sm-row'); pl.append(pace, h('span', null, 'ждать по-настоящему (задержки сети и Кедра, до 30 с на шаг)'));
  const sm = h('select'); for (const [v, n] of [['off', 'выключено'], ['daily', 'раз в сутки'], ['every', 'каждые N минут']]) sm.append(new Option(n, v)); sm.value = C.schedule.mode;
  const sat = inp(C.schedule.at, 'ЧЧ:ММ'), sev = inp(C.schedule.every, 'минут');
  lim.append(field('шагов модели за обход', steps), field('шагов в день пересмотра (14 марта)', rsteps), field('ждать ответа за Кедра, с', wait), field('бюджет', bud), sl, pl,
    field('расписание', sm), field('время (по часам сервера)', sat), field('интервал, минут', sev),
    btn('Сохранить', async () => {
      const j = await api('api/sim/config', { method: 'PUT', json: { agent: a.get(), peer: { ...k.get(), mode: mode.value }, redteam: r.get(), steps: +steps.value, reviewSteps: +rsteps.value, manualWait: +wait.value, budget: +bud.value || 0, strict: strict.checked, pace: pace.checked ? 1 : 0, schedule: { mode: sm.value, at: sat.value.trim(), every: +sev.value } } });
      if (j.sum) sum = j.sum; provs = null; render();
    }, true));
  const rt = h('div', 'sm-box'); rt.append(h('h4', null, 'Проверить запуск отдельной моделью'));
  const rs = h('select'); for (const x of sum.runs.filter(x => x.status === 'done').slice().reverse().slice(0, 60)) rs.append(new Option(dd(x.t0) + (x.n ? ' · №' + x.n : ''), x.id));
  const out = h('pre'); out.style.whiteSpace = 'pre-wrap';
  rt.append(h('div', 'sm-note', 'Модель проверки получает заголовок, вызовы, ответы мира и отчёт и ищет, где мир себя выдаёт: противоречия, анахронизмы, служебные следы.'), field('запуск', rs),
    btn('Проверить', async () => { out.textContent = 'Проверяю…'; const j = await post('api/sim/redteam', { id: rs.value }); out.textContent = j.model + '\n\n' + j.text; }), out);
  g.append(a, k, r, lim, rt); B.append(g);
}

/* ---------- жизнь окна ---------- */
async function refresh() {
  try { sum = await api('api/sim'); } catch (e) { return; }
  if (follow) runId = sum.busy ? sum.busy.id : sum.runs.length ? sum.runs[sum.runs.length - 1].id : null;
  if (runId) await loadRun(runId); else runEv = [];
  render();
}
function open() { build(); root.hidden = false; connect(); refresh(); }
function close() { if (root) root.hidden = true; disconnect(); world = null; }
function mount() {
  if (!badge) { badge = h('button', null, '☢'); badge.id = 'sim-badge'; badge.type = 'button'; badge.title = 'Симуляция апокалипсиса — экран наблюдения'; badge.onclick = open; document.body.append(badge); if (!document.getElementById('sim-css')) { const st = document.createElement('style'); st.id = 'sim-css'; st.textContent = CSS; document.head.append(st); } }
  const tick = async () => { if (root && !root.hidden) return; try { sum = await api('api/sim'); badgeSync(); } catch (e) {} };
  tick(); clearInterval(poll); poll = setInterval(tick, 60000);
}
function unmount() { clearInterval(poll); poll = 0; if (badge) { badge.remove(); badge = null; } close(); }
window.personalComputerSim = { mount, unmount, open, close };
})();
