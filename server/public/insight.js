/* Personal Computer · окно «Сводка»: открывается долгим нажатием на компьютер в шапке.
   Раньше там были только размышления модели. Теперь — всё, что нужно знать о ходе работы, четырьмя вкладками:
   • Обзор — насколько заполнено контекстное окно и из чего оно состоит, сколько потрачено токенов, какие инструменты звали;
   • Шаги — задачи → шаги модели → вызовы инструментов, у каждого шага токены и время;
   • Контекст — состав окна подробно, самые тяжёлые записи разговора, рост окна по шагам, размер окна модели (его можно задать);
   • Мысли — размышления модели по шагам.
   Данные — одним ответом GET api/chat/insight (мысли отдельно: GET api/chat/thoughts, только когда открыта их вкладка).
   Пока окно открыто, оно живёт: client.js зовёт touch() на каждое событие (запись журнала, шаг модели, смена состояния).
   Стили пиксельных тем — здесь, на переменных темы (--ink, --card, --acc, --p1…--p6); «Современной» — в theme-modern.css (.ins …).
   Всё, что пришло с сервера (подписи инструментов, команды, мысли), вставляется только через esc().
   Наружу: window.personalComputerInsight = { open({ c }), close(), touch(), isOpen() } */
(() => {
'use strict';
if (window.personalComputerInsight) return;

/* ---------- формат ---------- */
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const NF = new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 0 });
const num = n => NF.format(Math.round(+n || 0));
const dec = (n, d = 1) => n.toFixed(d).replace('.', ',').replace(/,0+$/, '');
/* компактно: 847 · 3,1k · 38,4k · 247,6k · 1,2M */
const kf = n => {
  n = Math.max(0, +n || 0);
  if (n < 1000) return String(Math.round(n));
  const k = Math.round(n / 100) / 10;
  return k < 1000 ? dec(k, 1) + 'k' : dec(n / 1e6, 1) + 'M';
};
const pc = (a, b) => { if (!b) return '0%'; const p = a / b * 100; return (p > 0 && p < 1 ? '<1' : p < 10 ? dec(p, 1) : Math.round(p)) + '%'; };
const dur = ms => {
  ms = Math.max(0, +ms || 0);
  if (ms < 1000) return (ms < 100 ? '<0,1' : dec(ms / 1000, 1)) + ' с';
  if (ms < 10000) return dec(ms / 1000, 1) + ' с';
  const s = Math.round(ms / 1000);
  if (s < 60) return s + ' с';
  const m = Math.floor(s / 60), r = s % 60;
  if (m < 60) return m + ' мин' + (r ? ' ' + r + ' с' : '');
  return Math.floor(m / 60) + ' ч' + (m % 60 ? ' ' + (m % 60) + ' мин' : '');
};
const HMS = new Intl.DateTimeFormat('ru-RU', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
const HM = new Intl.DateTimeFormat('ru-RU', { hour: '2-digit', minute: '2-digit' });
const DM = new Intl.DateTimeFormat('ru-RU', { day: 'numeric', month: 'short' });
const hms = t => t ? HMS.format(t) : '';
const when = t => { if (!t) return ''; const d = new Date(t); return d.toDateString() === new Date().toDateString() ? HM.format(d) : DM.format(d).replace('.', '') + ', ' + HM.format(d); };
const plural = (n, a, b, c) => { const m = Math.abs(n) % 100, k = m % 10; return m > 10 && m < 20 ? c : k > 1 && k < 5 ? b : k === 1 ? a : c; };
const cnt = (n, a, b, c) => num(n) + ' ' + plural(n, a, b, c);

/* из чего состоит окно: название и пояснение; k — всегда из этого списка (класс k-… берёт цвет) */
const KIND = {
  fix: ['Подсказка и инструменты', 'Постоянная часть каждого запроса. Чат начат до учёта, поэтому по частям не разложена'],
  sys: ['Системная подсказка', 'Инструкции агента, правила и память'],
  tool: ['Инструменты', 'Описания встроенных инструментов: модель получает их в каждом запросе'],
  mcp: ['MCP-серверы', 'Инструменты и подсказки подключённых MCP-серверов'],
  skill: ['Навыки', 'Список навыков и инструмент для их загрузки'],
  sum: ['Сводка', 'Пересказ ранней части разговора: заменил старые сообщения, когда контекст сжимался'],
  user: ['Твои сообщения', 'Всё, что ты написал, и вложения'],
  ai: ['Ответы модели', 'Её тексты, вызовы инструментов и размышления'],
  res: ['Результаты инструментов', 'Вывод команд, содержимое файлов и страниц'],
  pend: ['Ждёт отправки', 'Новое после её последнего ответа: попадёт в следующий запрос'],
  free: ['Свободно', 'Место, которое ещё осталось в окне модели'],
};
const ck = k => KIND[k] ? k : 'fix';
/* «примерно»: значок системным шрифтом (в пиксельных «~» похожа на букву N) */
const AP = '<i class="ap" title="оценка по размеру текста">≈</i>';
const kn = k => KIND[ck(k)][0];
const SRC = { user: 'задано тобой', api: 'по данным провайдера' };
const TABS = [['ov', 'Обзор'], ['steps', 'Шаги'], ['ctx', 'Контекст'], ['th', 'Мысли']];
const EV = { err: 'ошибка', note: 'заметка', file: 'файл', msg: 'сообщение' };

/* ---------- стили (пиксельные темы; современная — в theme-modern.css) ---------- */
const CSS = `
dialog.ins{max-width:600px;height:min(780px,88dvh)}
.ins{--n-lbl:7px/1.6 var(--pf);--n-big:36px/.9 var(--mono);--n-mid:28px/.95 var(--mono);--n-num:19px/1.1 var(--mono);--n-txt:19px/1.2 var(--mono);--n-sm:17px/1.15 var(--mono);--n-up:uppercase;--n-ls:.04em;
  --c-sys:var(--p5);--c-fix:var(--p5);--c-tool:var(--p3);--c-mcp:color-mix(in srgb,var(--p3) 62%,var(--card));--c-skill:color-mix(in srgb,var(--p3) 34%,var(--card));
  --c-user:var(--p1);--c-ai:var(--p2);--c-res:var(--p4);--c-pend:var(--p6);--c-sum:color-mix(in srgb,var(--p1) 50%,var(--p2));
  --k-ok:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 8 8' shape-rendering='crispEdges'%3E%3Cpath fill='%23000' d='M0 3h2v2H0zM1 4h2v2H1zM2 5h2v2H2zM3 4h2v2H3zM4 3h2v2H4zM5 2h2v2H5zM6 1h2v2H6z'/%3E%3C/svg%3E");
  --k-bad:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 7 7' shape-rendering='crispEdges'%3E%3Cpath fill='%23000' d='M0 0h2v2H0zM5 0h2v2H5zM1 1h2v2H1zM4 1h2v2H4zM2 2h3v3H2zM1 4h2v2H1zM4 4h2v2H4zM0 5h2v2H0zM5 5h2v2H5z'/%3E%3C/svg%3E");
  --k-cv:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 5 8' shape-rendering='crispEdges'%3E%3Cpath fill='%23000' d='M0 0h1v8H0zM1 1h1v6H1zM2 2h1v4H2zM3 3h1v2H3z'/%3E%3C/svg%3E")}
:root[data-theme=lamp] .ins{--c-tool:var(--p6)}
.ins .wfoot{justify-content:space-between}
.ins-b{padding:16px 16px 28px;background:var(--bg);scroll-padding:12px}
.ins-b:focus-visible{outline:none}
.ins-b>:last-child{margin-bottom:0}
@media(pointer:fine){
  .ins-b::-webkit-scrollbar{width:16px}
  .ins-b::-webkit-scrollbar-track{background:var(--bg) repeating-conic-gradient(var(--line) 0 25%,transparent 0 50%) 0 0/4px 4px;box-shadow:inset 2px 0 0 var(--ink)}
  .ins-b::-webkit-scrollbar-thumb{background:var(--card);border:2px solid var(--ink);box-shadow:inset 0 0 0 2px var(--card),inset 0 0 0 4px var(--line)}
  .ins-b::-webkit-scrollbar-thumb:hover{box-shadow:inset 0 0 0 2px var(--card),inset 0 0 0 4px var(--acc)}
}

/* что делает агент сейчас */
.ins-now{flex:none;display:flex;align-items:center;gap:12px;padding:11px 16px 10px;background:var(--card);border-bottom:4px solid var(--line)}
.ins-dot{flex:none;width:12px;height:12px;background:var(--mut);box-shadow:0 0 0 2px var(--ink)}
.ins-now[data-s=run] .ins-dot{background:var(--ok);animation:insb 1.1s steps(1) infinite}
.ins-now[data-s=wait] .ins-dot{background:var(--p4);animation:insb 1.1s steps(1) infinite}
.ins-now[data-s=else] .ins-dot{background:var(--p4)}
@keyframes insb{50%{opacity:.25}}
.ins-nt{flex:1;min-width:0}
.ins-nt b,.ins-nt small{display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-weight:400}
.ins-nt b{font:var(--n-txt);color:var(--fg)}
.ins-nt small,.ins-nm small{font:var(--n-sm);color:var(--mut)}
.ins-nm{flex:none;max-width:44%;text-align:right}
.ins-nm b,.ins-nm small{display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-weight:400}
.ins-nm b{font:var(--n-txt);color:var(--acc)}

/* вкладки: поровну, без счётчиков на узких экранах */
.ins .stabs{gap:10px;padding:12px 14px 0}
.ins .stabs button{flex:1 1 0;min-width:0;padding:11px 2px 10px;text-align:center;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.ins .stabs button.on{padding-bottom:14px}
.ins .stabs button:focus-visible{outline:none;box-shadow:0 -4px 0 0 var(--acc),-4px 0 0 0 var(--acc),4px 0 0 0 var(--acc)}
.ins-n{margin-left:6px;font-style:normal;opacity:.7}
.ins-n[hidden]{display:none}
@media(max-width:439px){.ins-n{display:none}}

/* карточки */
.ins-c{margin:0 0 18px;padding:14px;background:var(--card);box-shadow:var(--sh2)}
.ins-h{display:flex;align-items:baseline;justify-content:space-between;gap:10px;margin:0 0 12px;color:var(--mut);font:var(--n-lbl);text-transform:var(--n-up);letter-spacing:var(--n-ls)}
.ins-h em{font:var(--n-sm);font-style:normal;text-transform:none;letter-spacing:0;text-align:right}
.ins-p{margin:0;font:var(--n-txt);color:var(--fg);overflow-wrap:anywhere}
.ins-fn{margin:12px 0 0;font:var(--n-sm);color:var(--mut);overflow-wrap:anywhere}
.ins-fn:first-child{margin-top:0}
.ins-nd{margin:4px 0;padding:6px 0;font:var(--n-txt);color:var(--mut);text-align:center;overflow-wrap:anywhere}
.ins-nd b{display:block;margin-bottom:6px;font:var(--n-lbl);font-weight:400;color:var(--fg);text-transform:var(--n-up);letter-spacing:var(--n-ls)}
.ins-lk{display:inline;padding:0;color:var(--acc);font:inherit;text-decoration:underline 2px;text-underline-offset:3px}

/* заполненность окна */
.ins-gt{display:flex;align-items:baseline;flex-wrap:wrap;gap:6px 12px;margin:0 0 14px}
.ins-big{font:var(--n-big);font-weight:400;color:var(--fg);font-variant-numeric:tabular-nums}
.ins-of{font:var(--n-txt);color:var(--mut)}
.ins-pct{margin-left:auto;padding:5px 7px 4px;background:var(--ok);color:#1b1230;font:7px/1 var(--pf)}
.ins-pct[data-lv=warn]{background:var(--p4)}
.ins-pct[data-lv=bad]{background:var(--err)}
.ins-bar{display:flex;height:26px;overflow:hidden;background:var(--card);box-shadow:var(--sh2)}
.ins-bar>i{flex:0 0 0;min-width:3px;border-right:2px solid var(--ink)}
.ins-bar>i:last-child{border-right:0}
.k-sys{background:var(--c-sys)}.k-fix{background:var(--c-fix)}.k-tool{background:var(--c-tool)}.k-mcp{background:var(--c-mcp)}.k-skill{background:var(--c-skill)}
.k-user{background:var(--c-user)}.k-ai{background:var(--c-ai)}.k-res{background:var(--c-res)}
.k-sum{background:radial-gradient(color-mix(in srgb,var(--ink) 45%,transparent) 1px,transparent 1.6px) 0 0/4px 4px,var(--c-sum)}
.k-pend{background:repeating-linear-gradient(45deg,var(--c-pend) 0 3px,color-mix(in srgb,var(--c-pend) 38%,var(--card)) 3px 6px)}
.k-free{background:repeating-linear-gradient(135deg,transparent 0 3px,color-mix(in srgb,var(--mut) 40%,transparent) 3px 4px)}
.ap{font:700 .78em/1 system-ui,-apple-system,'Segoe UI',sans-serif;font-style:normal;opacity:.7;margin-right:2px;vertical-align:.12em}
.ins-sw{display:inline-block;flex:none;width:10px;height:10px;margin:2px;box-shadow:0 0 0 2px var(--ink)}
.ins-lg{display:grid;grid-template-columns:minmax(0,1fr);gap:9px;margin:16px 0 0;padding:0;list-style:none}
.ins-lg li{display:flex;align-items:center;gap:9px;min-width:0}
.ins-lg .ln{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font:var(--n-txt);color:var(--fg)}
.ins-lg .lv{flex:none;font:var(--n-num);color:var(--fg);font-variant-numeric:tabular-nums}
.ins-lg .lp{flex:none;min-width:3.4em;text-align:right;font:var(--n-sm);color:var(--mut);font-variant-numeric:tabular-nums}

/* плитки */
.ins-tiles{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:14px;margin:0 0 18px}
.ins-tile{min-width:0;padding:11px 10px 10px;background:var(--card);box-shadow:var(--sh2)}
.ins-tile span{display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:var(--mut);font:var(--n-lbl);text-transform:var(--n-up);letter-spacing:var(--n-ls)}
.ins-tile b{display:block;margin:9px 0 6px;font:var(--n-mid);font-weight:400;color:var(--fg);font-variant-numeric:tabular-nums}
.ins-tile small{display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font:var(--n-sm);color:var(--mut)}
.ins-tile.bad small{color:var(--err)}

/* список «название — значение» */
.ins-dl{margin:0}
.ins-dl>div{display:flex;align-items:baseline;gap:12px;padding:8px 0;border-top:2px dashed var(--line)}
.ins-dl>div:first-child{padding-top:0;border-top:0}
.ins-dl dt{flex:1;min-width:0;font:var(--n-txt);color:var(--fg);overflow-wrap:anywhere}
.ins-dl dd{flex:none;margin:0;font:var(--n-num);color:var(--fg);text-align:right;font-variant-numeric:tabular-nums}
.ins-dl .sub dt{padding-left:16px;color:var(--mut)}
.ins-dl .sub dd{color:var(--mut)}
.ins-dl dd small{margin-left:8px;font:var(--n-sm);color:var(--mut)}

/* инструменты (итог) */
.ins-tr{display:grid;gap:14px;margin:0;padding:0;list-style:none}
.ins-tr li{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:5px 12px;align-items:baseline}
.ins-tr .nm{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font:var(--n-txt);color:var(--fg)}
.ins-tr .nm small{margin-left:8px;font:var(--n-sm);color:var(--mut)}
.ins-tr .vl{font:var(--n-sm);color:var(--mut);text-align:right;white-space:nowrap}
.ins-tr .vl b{font-weight:400;color:var(--err)}
.ins-mb{grid-column:1/-1;height:6px;background:var(--line)}
.ins-mb i{display:block;height:100%;min-width:2px;background:var(--c-res)}
/* лимиты модели: полоса — сколько уже потрачено (зелёная → жёлтая → красная) */
.ins-tr .vl b[data-lv=ok]{color:var(--fg)}.ins-tr .vl b[data-lv=warn]{color:var(--p4)}
.ins-q i{background:var(--ok)}.ins-q[data-lv=warn] i{background:var(--p4)}.ins-q[data-lv=bad] i{background:var(--err)}
.ins-more{display:block;margin:14px 0 0;padding:6px 0 2px;color:var(--mut);font:var(--n-lbl);text-transform:var(--n-up);letter-spacing:var(--n-ls)}

/* контекст: состав, тяжёлые записи, рост */
.ins-cp{display:grid;margin:0;padding:0;list-style:none}
.ins-cp li{display:grid;grid-template-columns:auto minmax(0,1fr) auto;gap:2px 11px;align-items:start;padding:10px 0;border-top:2px dashed var(--line)}
.ins-cp li:first-child{padding-top:2px;border-top:0}
.ins-cp .ins-sw{margin-top:5px}
.ins-cp b{display:block;font:var(--n-txt);font-weight:400;color:var(--fg)}
.ins-cp small{display:block;margin-top:2px;font:var(--n-sm);color:var(--mut)}
.ins-cp .vv{text-align:right;font:var(--n-num);color:var(--fg);font-variant-numeric:tabular-nums}
.ins-cp .vv small{margin:2px 0 0}
.ins-top{display:grid;gap:12px;margin:0;padding:0;list-style:none}
.ins-top li{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:5px 12px;align-items:baseline}
.ins-top .tx{display:flex;align-items:center;gap:8px;min-width:0;font:var(--n-txt);color:var(--fg)}
.ins-top .tx span{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.ins-top .vl{font:var(--n-num);color:var(--fg);font-variant-numeric:tabular-nums}
.ins-top .ins-mb{height:5px}
.ins-ch{display:flex;align-items:flex-end;gap:2px;height:96px;padding:0;background:repeating-linear-gradient(0deg,transparent 0 23px,var(--line) 23px 25px)}
.ins-ch button{flex:1 1 0;min-width:2px;max-width:14px;min-height:3px;background:var(--acc)}
.ins-ch button.hot{background:var(--err)}
.ins-ch button:last-child{background:var(--ok)}
.ins-ch button:focus-visible{outline:2px solid var(--ink);outline-offset:1px}
@media(hover:hover){.ins-ch button:hover{background:var(--p4)}}
.ins-cx{display:flex;justify-content:space-between;gap:12px;margin:8px 0 0;font:var(--n-sm);color:var(--mut)}
.ins-wf{display:flex;gap:12px;margin:12px 0 0}
.ins-wf input{flex:1;min-width:0;padding:9px 10px 8px;background:var(--bg);border:0;outline:none;color:var(--fg);font:21px/1.1 var(--mono);box-shadow:var(--sh2),var(--sunk)}
.ins-wf input:focus{box-shadow:var(--sh2a),var(--sunk)}
.ins-bt{flex:none;padding:10px 12px 9px;background:var(--acc);color:var(--onacc);font:7px/1 var(--pf);text-transform:var(--n-up);box-shadow:var(--sh2)}
/* второстепенная кнопка; не .gh — так называется заголовок группы в настройках (отступы, рамка, значок) */
.ins-bt.ins-gh{background:var(--bg);color:var(--fg)}
.ins-wm{margin:10px 0 0;font:var(--n-sm);color:var(--mut)}.ins-wm:empty{display:none}
.ins-wm[data-s=err]{color:var(--err)}.ins-wm[data-s=ok]{color:var(--ok)}
/* сжатие контекста: настройки */
.ins-cf{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px;margin:14px 0 0;padding:14px 0 0;border-top:2px dashed var(--line)}
.ins-cf label{display:grid;gap:6px;min-width:0;font:var(--n-sm);color:var(--mut)}
.ins-cf input:not([type=checkbox]){min-width:0;padding:9px 10px 8px;background:var(--bg);border:0;outline:none;color:var(--fg);font:21px/1.1 var(--mono);box-shadow:var(--sh2),var(--sunk)}
.ins-cf input:not([type=checkbox]):focus{box-shadow:var(--sh2a),var(--sunk)}
.ins-cf .ins-ck{grid-column:1/-1;display:flex;align-items:center;gap:10px;font:var(--n-txt);color:var(--fg);cursor:pointer}
.ins-ck input{flex:none;width:18px;height:18px;margin:0;accent-color:var(--acc)}
.ins-cf .ins-bt{grid-column:1/-1;justify-self:start}
.ins-bt[disabled]{opacity:.6;cursor:default}

/* шаги: задачи */
.ins-tk{margin:0 0 16px;background:var(--card);box-shadow:var(--sh2)}
.ins-th{display:grid;grid-template-columns:10px minmax(0,1fr);gap:3px 11px;align-items:start;width:100%;padding:12px 12px 11px;text-align:left;color:var(--fg)}
.ins-th:focus-visible{outline:none;box-shadow:inset 0 0 0 3px var(--acc)}
.ins-cv{width:8px;height:10px;margin-top:4px;background:var(--mut);-webkit-mask:var(--k-cv) center/contain no-repeat;mask:var(--k-cv) center/contain no-repeat;transition:transform .2s var(--ez)}
.ins-th[aria-expanded=true] .ins-cv{transform:rotate(90deg);background:var(--acc)}
.ins-th .hd{display:flex;flex-wrap:wrap;align-items:center;gap:4px 10px;color:var(--mut);font:var(--n-lbl);text-transform:var(--n-up);letter-spacing:var(--n-ls)}
.ins-th .hd i{font-style:normal;padding:3px 5px 2px;background:var(--ok);color:#1b1230;letter-spacing:0}
.ins-th .tt{grid-column:2;display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:2;overflow:hidden;font:var(--n-txt);color:var(--fg);overflow-wrap:anywhere}
.ins-th .tt.ph{color:var(--mut)}
.ins-th .st{grid-column:2;font:var(--n-sm);color:var(--mut)}
.ins-th .st b{font-weight:400;color:var(--err)}
.ins-sl{margin:0;padding:4px 14px 14px 22px;list-style:none}
.ins-s{position:relative;margin:0;padding:0 0 14px 16px;border-left:2px solid var(--line)}
.ins-s:last-child{padding-bottom:0;border-left-color:transparent}
.ins-s::before{content:"";position:absolute;left:-6px;top:3px;width:10px;height:10px;background:var(--card);box-shadow:0 0 0 2px var(--ink)}
.ins-s.fin::before{background:var(--ok)}
.ins-s.now::before{background:var(--p4);animation:insb 1.1s steps(1) infinite}
.ins-sh{display:flex;flex-wrap:wrap;align-items:baseline;gap:2px 10px;font:var(--n-sm);color:var(--mut)}
.ins-sh b{font:var(--n-num);font-weight:400;color:var(--fg)}
.ins-sh .tg{padding:2px 5px 1px;background:var(--line);color:var(--fg);font:var(--n-sm)}
.ins-sh .tg.w{background:var(--p4);color:#1b1230}
.ins-say{margin:5px 0 0;font:var(--n-txt);color:var(--fg);overflow-wrap:anywhere;display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:3;overflow:hidden}
.ins-say.all{display:block}
.ins-tl{margin:7px 0 0;padding:0;list-style:none}
.ins-tl>li{margin:0 0 3px}
.ins-tb{display:grid;grid-template-columns:12px minmax(0,1fr);gap:1px 10px;align-items:start;width:100%;padding:4px 6px 4px 0;text-align:left;color:var(--fg)}
button.ins-tb:focus-visible{outline:2px solid var(--acc);outline-offset:1px}
@media(hover:hover){button.ins-tb:hover{background:var(--bg)}}
.ins-mk{grid-row:1/3;width:10px;height:10px;margin-top:5px;background:var(--mut);-webkit-mask:var(--k-ok) center/contain no-repeat;mask:var(--k-ok) center/contain no-repeat}
li[data-s=ok] .ins-mk{background:var(--ok)}
li[data-s=bad] .ins-mk{background:var(--err);-webkit-mask-image:var(--k-bad);mask-image:var(--k-bad)}
li[data-s=run] .ins-mk{-webkit-mask:none;mask:none;background:var(--p4);animation:insb 1.1s steps(1) infinite}
.ins-tn{min-width:0;display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:2;overflow:hidden;overflow-wrap:anywhere;font:var(--n-txt)}
li[data-s=bad] .ins-tn{color:var(--err)}
.ins-tm{grid-column:2;min-width:0;font:var(--n-sm);color:var(--mut);font-variant-numeric:tabular-nums;overflow-wrap:anywhere}
.ins-tdt{margin:3px 0 8px 21px}
.ins-img{display:block;width:max-content;max-width:calc(100% - 22px);margin:4px 0 8px 22px;line-height:0;background:var(--bg);box-shadow:var(--sh2)}
.ins-img img{display:block;height:140px;max-width:100%;object-fit:contain}
.ins-img:focus-visible{outline:2px solid var(--acc);outline-offset:2px}
.ins-pre{margin:0 0 6px;padding:7px 9px 6px;max-height:190px;overflow:auto;background:var(--bg);color:var(--fg);font:var(--n-sm);white-space:pre-wrap;overflow-wrap:anywhere;box-shadow:var(--sh2)}
.ins-pre.er{color:var(--err)}
.ins-tdt p{margin:0 0 4px;font:var(--n-sm);color:var(--mut);overflow-wrap:anywhere}
.ins-ts{display:flex;flex-wrap:wrap;gap:3px 12px;margin:7px 0 0;font:var(--n-sm);color:var(--mut)}
.ins-ts span{white-space:nowrap;font-variant-numeric:tabular-nums}
.ins-ts i{font-style:normal;opacity:.75;margin-right:4px}
.ins-ts b{font-weight:400;color:var(--fg)}
.ins-th2{display:flex;align-items:center;gap:8px;width:100%;margin:8px 0 0;padding:6px 8px 5px;text-align:left;background:var(--bg);color:var(--mut);font:var(--n-sm);box-shadow:var(--sh2)}
.ins-th2 i{flex:none;font-style:normal;color:var(--acc)}
.ins-th2 span{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.ins-th2::after{content:"";flex:none;width:6px;height:9px;background:var(--acc);-webkit-mask:var(--k-cv) center/contain no-repeat;mask:var(--k-cv) center/contain no-repeat}
@media(hover:hover){.ins-th2:hover{color:var(--fg)}}
.ins-ev{margin:0;padding:0 14px 14px 22px;list-style:none}
.ins-ev li{display:grid;grid-template-columns:auto minmax(0,1fr) auto;gap:8px;align-items:baseline;padding:5px 0;border-top:2px dashed var(--line);font:var(--n-sm);color:var(--mut)}
.ins-ev li i{font-style:normal;text-transform:var(--n-up);font:var(--n-lbl);letter-spacing:var(--n-ls)}
.ins-ev li span{overflow-wrap:anywhere;color:var(--fg)}
.ins-ev li[data-k=err] i,.ins-ev li[data-k=err] span{color:var(--err)}
.ins-hit{animation:inhit 1.8s var(--ez)}
@keyframes inhit{0%,40%{background:color-mix(in srgb,var(--acc) 30%,transparent)}}

/* мысли */
.ins-ti{margin:0 0 16px;padding:12px 14px 13px;background:var(--card);box-shadow:var(--sh2)}
.ins-ti .hd{display:flex;align-items:baseline;justify-content:space-between;gap:10px;margin:0 0 9px;color:var(--mut);font:var(--n-lbl);text-transform:var(--n-up);letter-spacing:var(--n-ls)}
.ins-ti .hd em{font:var(--n-sm);font-style:normal;text-transform:none;letter-spacing:0}
.ins-tt{margin:0;font:var(--n-txt);color:var(--fg);white-space:pre-wrap;overflow-wrap:anywhere}
.ins-tt.cl{display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:6;overflow:hidden}
.ins-ti .nx{margin:9px 0 0;font:var(--n-sm);color:var(--mut);overflow-wrap:anywhere}
.ins-ti .ac{display:flex;gap:18px;margin:10px 0 0}
.ins-ti .ac button{padding:2px 0;color:var(--acc);font:var(--n-lbl);text-transform:var(--n-up);letter-spacing:var(--n-ls)}
.ins-sum{margin:0 0 12px;font:var(--n-sm);color:var(--mut)}

/* низ окна */
.ins-up{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font:var(--n-sm);color:var(--mut)}
.ins-up[data-s=err]{color:var(--err)}
.ins-fa{display:flex;align-items:center;gap:14px;flex:none}
.ins .wfoot .lnk{color:var(--mut)}
@media(max-width:439px){.ins .wfoot{gap:10px;padding-left:14px;padding-right:14px}.ins-fa{gap:6px}}
.ins[data-busy] #ins-rf{opacity:.5}
@media(prefers-reduced-motion:reduce){.ins-dot,.ins-mk,.ins-s.now::before{animation:none!important}.ins-hit{animation:none}}
`;

/* ---------- состояние ---------- */
const st = {
  c: '', tab: 'ov', data: null, raw: '', skew: 0, at: 0, err: '',
  th: null, thRaw: '', thErr: '',
  tog: new Map(),            /* раскрыто/свёрнуто: ключ → true/false (то, чего нет, берёт значение по умолчанию) */
  busy: false, again: false, timer: 0, tick: 0, msg: ['', ''],
  cmsg: ['', ''], cbusy: false, /* сжатие контекста: строка состояния и «идёт запрос» */
};
let dlg = null, body = null, now = null, tabs = null, upd = null;
const clock = () => Date.now() - st.skew;
const isOn = (k, def) => st.tog.has(k) ? st.tog.get(k) : def;

/* ---------- сборка окна ---------- */
function build() {
  if (dlg) return;
  const s = document.createElement('style'); s.textContent = CSS; document.head.append(s);
  dlg = document.createElement('dialog');
  dlg.className = 'win ins'; dlg.setAttribute('aria-labelledby', 'ins-t');
  dlg.innerHTML = `<div class="wbar"><button class="wx" type="button" id="ins-x" aria-label="Закрыть"><i class="pi"></i></button><b id="ins-t">Сводка</b><span></span></div>
<div class="ins-now" id="ins-now" data-s="idle"></div>
<div class="stabs" role="tablist" aria-label="Разделы сводки">${TABS.map(([k, n]) => `<button type="button" role="tab" id="ins-tab-${k}" data-tab="${k}" aria-controls="ins-b" aria-selected="false" tabindex="-1">${n}<i class="ins-n" hidden></i></button>`).join('')}</div>
<div class="sbody ins-b" id="ins-b" role="tabpanel" tabindex="0" aria-live="off"></div>
<div class="wfoot"><span class="ins-up" id="ins-up"></span><span class="ins-fa"><button class="lnk" type="button" id="ins-rf">Обновить</button><button class="p" type="button" id="ins-ok">Закрыть</button></span></div>`;
  document.body.append(dlg);
  body = dlg.querySelector('#ins-b'); now = dlg.querySelector('#ins-now'); tabs = dlg.querySelector('.stabs'); upd = dlg.querySelector('#ins-up');
  dlg.querySelector('#ins-x').onclick = dlg.querySelector('#ins-ok').onclick = close;
  dlg.querySelector('#ins-rf').onclick = () => { load(); if (st.tab === 'th') loadTh(); };
  /* фон закрывает окно, только если и нажали, и отпустили на нём (выделение текста с выходом за край окно не закрывает) */
  let down = null;
  dlg.addEventListener('pointerdown', e => { down = e.target; });
  dlg.addEventListener('click', e => { if (e.target === dlg && down === dlg) close(); });
  /* Esc закрывает окно; страница при этом не должна остановить задачу (её Esc — «Стоп») */
  dlg.addEventListener('keydown', e => { if (e.key === 'Escape') e.stopPropagation(); });
  dlg.addEventListener('close', () => { clearTimeout(st.timer); st.timer = 0; clearInterval(st.tick); st.tick = 0; });
  tabs.addEventListener('keydown', e => {
    const i = TABS.findIndex(x => x[0] === st.tab), n = TABS.length;
    const j = e.key === 'ArrowRight' ? (i + 1) % n : e.key === 'ArrowLeft' ? (i + n - 1) % n : e.key === 'Home' ? 0 : e.key === 'End' ? n - 1 : -1;
    if (j < 0) return;
    e.preventDefault(); setTab(TABS[j][0]); dlg.querySelector('#ins-tab-' + TABS[j][0]).focus();
  });
  dlg.addEventListener('click', e => {
    const t = e.target.closest('[data-tab],[data-k],[data-go],[data-act]');
    if (!t || !dlg.contains(t)) return;
    if (t.dataset.tab) setTab(t.dataset.tab);
    else if (t.dataset.k) { const k = t.dataset.k; st.tog.set(k, !isOn(k, t.getAttribute('aria-expanded') === 'true')); render(); }
    else if (t.dataset.go) { const [tab, n] = t.dataset.go.split(':'); go(tab, +n || 0); }
    else if (t.dataset.act === 'win0') setWin(0);
    else if (t.dataset.act === 'cmpnow') cmpNow();
    else if (t.dataset.act === 'winf') go('ctx', 0, '#ins-win');
  });
  dlg.addEventListener('submit', e => {
    e.preventDefault();
    if (e.target.dataset.act === 'cmp') return setCmp(e.target);
    if (e.target.dataset.act !== 'win') return;
    const n = parseSize(e.target.elements.n.value);
    if (!n) { st.msg = ['err', 'Введи число токенов: 128000, 128k или 1M']; return render(); }
    setWin(n);
  });
}

/* «128000», «128 000», «128k», «128к», «1,5M» → число */
function parseSize(v) {
  const m = /^\s*(\d+(?:[.,]\d+)?)\s*([kкmм]?)\s*$/i.exec(String(v).replace(/ |\s(?=\d{3}\b)/g, ''));
  if (!m) return 0;
  const k = /[kк]/i.test(m[2]) ? 1e3 : /[mм]/i.test(m[2]) ? 1e6 : 1;
  return Math.round(parseFloat(m[1].replace(',', '.')) * k);
}

/* ---------- данные ---------- */
const qs = () => st.c ? '?c=' + encodeURIComponent(st.c) : '';
async function load() {
  if (st.busy) { st.again = true; return; }
  st.busy = true; dlg.dataset.busy = '1';
  try {
    const r = await fetch('api/chat/insight' + qs(), { credentials: 'same-origin', cache: 'no-store' });
    const raw = await r.text();
    if (!r.ok) { let m = ''; try { m = JSON.parse(raw).error; } catch (x) {} throw new Error(m || 'HTTP ' + r.status); }
    st.err = ''; st.at = Date.now();
    /* время ответа в каждом новом ответе другое — при сравнении его не считаем */
    const key = raw.replace(/"now":\d+,?/, '');
    if (key !== st.raw) { st.raw = key; st.data = JSON.parse(raw); st.skew = Date.now() - (st.data.now || Date.now()); render(); }
    else foot();
  } catch (e) { st.err = e.message || 'не загрузилось'; if (!st.data) render(); else foot(); }
  finally { st.busy = false; delete dlg.dataset.busy; if (st.again) { st.again = false; touch(); } }
}
async function loadTh() {
  try {
    const r = await fetch('api/chat/thoughts' + qs(), { credentials: 'same-origin', cache: 'no-store' });
    const raw = await r.text();
    if (!r.ok) throw new Error('HTTP ' + r.status);
    st.thErr = '';
    if (raw !== st.thRaw) { st.thRaw = raw; st.th = (JSON.parse(raw).list || []); if (st.tab === 'th') render(); }
  } catch (e) { st.thErr = e.message || 'не загрузилось'; if (st.tab === 'th') render(); }
}
async function setWin(n) {
  st.msg = ['', 'Сохраняю…']; render();
  try {
    const r = await fetch('api/chat/window', { method: 'POST', credentials: 'same-origin', headers: { 'content-type': 'application/json', 'x-personalcomputer': '1' }, body: JSON.stringify({ n }) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j.error || 'HTTP ' + r.status);
    st.msg = ['ok', n ? 'Окно модели — ' + num(n) + ' токенов' : 'Размер окна снова берётся у провайдера'];
  } catch (e) { st.msg = ['err', e.message]; }
  st.raw = ''; await load(); render();
}

/* сжатие контекста сейчас: свободен — ждём итог (до 20 с, дальше он придёт событиями), работает — сожмёт перед следующим шагом */
async function cmpNow() {
  if (st.cbusy) return;
  st.cbusy = true; st.cmsg = ['', 'Сжимаю… Модель пересказывает раннюю часть разговора — это может занять минуту']; render();
  try {
    const r = await fetch('api/chat/compact', { method: 'POST', credentials: 'same-origin', headers: { 'content-type': 'application/json', 'x-personalcomputer': '1' }, body: JSON.stringify(st.c ? { c: st.c } : {}) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j.error || 'HTTP ' + r.status);
    st.cmsg = j.done ? ['ok', 'Готово: было ≈' + kf(j.before) + ', стало ≈' + kf(j.after) + ' токенов']
      : j.nothing ? ['', 'Сжимать нечего: разговор и так короткий']
      : j.queued ? ['ok', 'Personal Computer сейчас работает — сожмёт перед следующим шагом']
      : j.busy ? ['', 'Уже сжимает']
      : j.stopped ? ['', 'Сжатие остановлено']
      : j.pending ? ['', 'Сжимает… Итог появится в чате'] : ['', ''];
  } catch (e) { st.cmsg = ['err', e.message || 'не вышло']; }
  st.cbusy = false; st.raw = ''; await load(); render();
}
/* настройки сжатия: сжимать само, порог (% окна), потолок (токенов, 0 — без потолка) */
async function setCmp(f) {
  const at = Math.round(+String(f.elements.at.value).trim().replace(',', '.').replace('%', ''));
  const cr = String(f.elements.cap.value).trim(), cap = /^0*$/.test(cr) ? 0 : parseSize(cr);
  if (!(at >= 50 && at <= 95)) { st.cmsg = ['err', 'Порог — от 50 до 95% окна модели']; return render(); }
  if (cr && !/^0*$/.test(cr) && !cap) { st.cmsg = ['err', 'Потолок — число токенов: 200000, 200k или 0 (без потолка)']; return render(); }
  st.cmsg = ['', 'Сохраняю…']; render();
  try {
    const r = await fetch('api/settings', { method: 'PUT', credentials: 'same-origin', headers: { 'content-type': 'application/json', 'x-personalcomputer': '1' }, body: JSON.stringify({ cmp: { auto: f.elements.auto.checked, at, cap } }) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j.error || 'HTTP ' + r.status);
    st.cmsg = ['ok', 'Сохранено'];
  } catch (e) { st.cmsg = ['err', e.message || 'не сохранилось']; }
  st.raw = ''; await load(); render();
}

/* ---------- сборка страниц ---------- */
const bar = (items, cls = '') => `<div class="ins-bar ${cls}" aria-hidden="true">${items.filter(x => x.n > 0).map(x => `<i class="k-${ck(x.k)}" style="flex-grow:${+x.n || 0}" title="${esc(kn(x.k))}: ${num(x.n)}"></i>`).join('')}</div>`;
const lv = p => p < .6 ? 'ok' : p < .85 ? 'warn' : 'bad';

/* строка «что делает агент» над вкладками */
function nowHTML(d) {
  const r = d.run, m = d.model, a = r && r.act || {};
  let s = 'idle', b, sm, pr = '';
  if (r) {
    s = a.ph === 'wait' ? 'wait' : 'run';
    const t = `<time data-since="${+a.since || 0}">${dur(clock() - (a.since || clock()))}</time>`;
    b = a.ph === 'wait' ? `Ждёт проверку «я не робот» · ${t}` : a.ph === 'cmp' ? `Сжимает контекст · ${t}` : a.ph === 'tool' ? `Выполняет · ${t}` : `Модель работает · ${t}`;
    sm = [a.ph === 'tool' && a.label, r.sub && ('помощник: ' + (r.sub.model || '') + (r.sub.max ? ' · шаг ' + r.sub.step + '/' + r.sub.max : ''))].filter(Boolean).join(' · ') || d.title;
    pr = d.lim && d.lim.steps ? 'шагов ' + (d.lim.done || 0) + ' из ' + d.lim.steps : r.steps ? 'шагов: ' + r.steps : '';
  } else if (d.busy) { s = 'else'; b = 'Работает в другом чате'; sm = d.busy.t; }
  else { b = 'Свободен'; sm = d.title || 'Новый чат'; }
  return { s, html: `<i class="ins-dot"></i><div class="ins-nt"><b>${b}</b><small>${esc(sm || ' ')}</small></div>`
    + `<div class="ins-nm"><b title="${esc(m.id)}">${esc(m.id || 'модель не выбрана')}</b><small>${esc(pr || [m.prov, m.think ? 'думает' + (m.effort ? ': ' + m.effort : '') : ''].filter(Boolean).join(' · '))}</small></div>` };
}

/* заполненность окна: число, полоса из частей и подпись к каждой */
function gaugeHTML(d) {
  const c = d.ctx, W = d.win.n, total = c.total, over = W && total > W, q = c.exact ? '' : AP;
  const items = d.parts.map(p => ({ k: ck(p.k), n: p.n }));
  if (W && !over) items.push({ k: 'free', n: W - total });
  const p = W ? total / W : 0, whole = W || total;
  const label = `Контекстное окно: занято ${num(total)}${W ? ' из ' + num(W) : ''} токенов. ` + items.map(x => kn(x.k) + ' ' + num(x.n)).join(', ');
  const head = `<header class="ins-h"><span>Контекстное окно</span><em title="${c.exact ? 'Итог — по данным провайдера, доли внутри — оценка по размеру текста' : c.known ? 'Провайдер не прислал число токенов — всё оценено по размеру текста' : 'Чат начат до учёта токенов — числа приблизительные'}">${c.exact ? 'данные провайдера' : 'оценка'}</em></header>`;
  if (!total) return `<section class="ins-c">${head}<div class="ins-nd"><b>Пока пусто</b>В окне ещё ничего нет. Напиши Personal Computer — и здесь появится, из чего оно состоит.</div></section>`;
  return `<section class="ins-c" role="group" aria-label="${esc(label)}">${head}
<div class="ins-gt"><b class="ins-big" title="${num(total)} токенов">${q}${kf(total)}</b>${W ? `<span class="ins-of">из ${kf(W)} токенов</span><span class="ins-pct" data-lv="${lv(p)}">${pc(total, W)}</span>`
    : `<span class="ins-of">токенов в окне</span>`}</div>
${bar(items)}
<ul class="ins-lg">${items.map(x => `<li><i class="ins-sw k-${x.k}"></i><span class="ln">${esc(kn(x.k))}</span><span class="lv">${q && x.k !== 'free' ? q : ''}${kf(x.n)}</span><span class="lp">${pc(x.n, whole)}</span></li>`).join('')}</ul>
${W ? '' : `<p class="ins-fn">Размер окна модели неизвестен — доли считаны от занятого. <button class="ins-lk" type="button" data-act="winf">Задать размер окна</button>, чтобы видеть, сколько осталось.</p>`}
${over ? `<p class="ins-fn">Занято больше, чем окно, которое указано для этой модели (${num(W)}). Проверь размер окна во вкладке «Контекст».</p>` : ''}</section>`;
}

function tilesHTML(d) {
  const T = d.tot, tools = d.by.reduce((a, x) => a + x.n, 0), bad = d.by.reduce((a, x) => a + x.bad, 0), q = T && T.est ? AP : '';
  const t = (l, v, s, cls = '', tip = '') => `<div class="ins-tile ${cls}"${tip ? ` title="${esc(tip)}"` : ''}><span>${l}</span><b>${v}</b><small>${s}</small></div>`;
  return `<div class="ins-tiles">`
    + t('Токенов', T ? q + kf(T.in + T.out) : '—', T ? `вход ${kf(T.in)} · выход ${kf(T.out)}` : 'учёт — с этого обновления', '', 'Вход суммируется по всем запросам: каждый шаг заново отправляет модели весь разговор')
    + t('Шагов', T ? num(T.calls) : '—', T ? 'в модели ' + dur(T.ms) : '&nbsp;', '', 'Шаг — один вызов модели')
    + t('Инструментов', num(tools), bad ? cnt(bad, 'сбой', 'сбоя', 'сбоев') : tools ? 'без сбоев' : 'не звали', bad ? 'bad' : '')
    + t('Из кэша', T && T.cin ? pc(T.hit, T.cin) : '—', T && T.cin ? kf(T.hit) + ' токенов' : 'провайдер не сообщает', '', 'Доля входа, которую провайдер взял из кэша (дешевле и быстрее)')
    + `</div>`;
}

function tokensHTML(d) {
  const T = d.tot;
  if (!T) return `<section class="ins-c"><header class="ins-h"><span>Токены</span></header><p class="ins-nd">Учёт токенов ведётся с этого обновления. Он начнётся с первого же вопроса к модели.</p></section>`;
  const q = T.est ? AP : '', S = T.sub;
  const row = (n, v, cls = '', extra = '') => `<div class="${cls}"><dt>${n}</dt><dd>${v}${extra}</dd></div>`;
  return `<section class="ins-c"><header class="ins-h"><span>Токены</span><em>${cnt(T.calls, 'запрос', 'запроса', 'запросов')} к модели</em></header>
<dl class="ins-dl">
${row('Вход — прочитано моделью', q + num(T.in))}
${T.cin ? row('из них взято из кэша', num(T.hit), 'sub', `<small>${pc(T.hit, T.cin)}</small>`) : ''}
${row('Выход — написано моделью', q + num(T.out))}
${T.rs ? row('из них размышления', (T.est ? AP : '') + num(T.rs), 'sub') : ''}
${row('В среднем на шаг', 'вх ' + kf(T.calls ? T.in / T.calls : 0) + ' · вых ' + kf(T.calls ? T.out / T.calls : 0))}
${T.usd != null ? row('Стоимость', usdf(T.usd), '', T.saved > 0 ? `<small>кэш сберёг ${usdf(T.saved)}</small>` : '') : ''}
${S ? row('Помощники (субагенты)', kf(S.in + S.out), '', `<small>${cnt(S.calls, 'вызов', 'вызова', 'вызовов')}</small>`) : ''}
${T.cmp ? row('Сжатие контекста (сводки)', kf(T.cmp.in + T.cmp.out), '', `<small>${cnt(T.cmp.calls, 'запрос', 'запроса', 'запросов')}</small>`) : ''}
</dl>
<p class="ins-fn">Вход считается по всем запросам: каждый шаг заново отправляет модели весь разговор, поэтому он намного больше, чем занято в окне.${T.est ? ` Точные числа не пришли у ${cnt(T.est, 'шага', 'шагов', 'шагов')} из ${num(T.calls)} — они оценены по размеру текста (≈).` : ''}</p></section>`;
}

function toolsHTML(d, all) {
  const by = d.by;
  if (!by.length) return `<section class="ins-c"><header class="ins-h"><span>Инструменты</span></header><p class="ins-nd">Инструменты в этом чате ещё не вызывались.</p></section>`;
  const max = Math.max(1, ...by.map(x => x.tok)), shown = all ? by : by.slice(0, 6);
  const total = by.reduce((a, x) => a + x.n, 0);
  return `<section class="ins-c"><header class="ins-h"><span>Инструменты</span><em>${cnt(total, 'вызов', 'вызова', 'вызовов')}</em></header>
<ul class="ins-tr">${shown.map(x => `<li><span class="nm" title="${esc(x.name)}">${esc(x.name)}<small>×${num(x.n)}</small></span>
<span class="vl">${x.bad ? `<b>${cnt(x.bad, 'сбой', 'сбоя', 'сбоев')}</b> · ` : ''}${dur(x.ms)}${x.tok ? ' · ' + kf(x.tok) + ' ток.' : ''}</span>
${x.tok ? `<div class="ins-mb" title="Сколько токенов заняли результаты"><i style="width:${Math.max(2, Math.round(x.tok / max * 100))}%"></i></div>` : ''}</li>`).join('')}</ul>
${by.length > shown.length ? `<button class="ins-more" type="button" data-k="allT" aria-expanded="false">Ещё ${by.length - shown.length}…</button>` : ''}
<p class="ins-fn">В конце строки — сколько токенов окна заняли результаты инструмента.</p></section>`;
}

/* деньги: $0,0042 · $0,13 · $12,40 */
const usdf = x => { x = Math.max(0, +x || 0); return '$' + (x === 0 ? '0' : x < 0.01 ? x.toFixed(4) : x < 1 ? x.toFixed(3) : x.toFixed(2)).replace('.', ','); };
/* лимиты модели: Google — свой счёт против потолков (Google остаток не сообщает), Antigravity — доля, что осталась */
function quotaHTML(d) {
  const Q = d.quota;
  if (!Q) return '';
  const row = (name, used, lim, fmt, tail) => {
    const p = lim > 0 ? Math.min(1, used / lim) : 0, lvl = lim > 0 ? lv(p) : 'ok';
    return `<li><span class="nm">${esc(name)}</span><span class="vl">${lim > 0 ? `<b data-lv="${lvl}">${fmt(used)}</b> из ${fmt(lim)}` : fmt(used) + ' · потолок неизвестен'}${tail ? ' · ' + esc(tail) : ''}</span>`
      + (lim > 0 ? `<div class="ins-mb ins-q" data-lv="${lvl}"><i style="width:${Math.max(used ? 2 : 0, Math.round(p * 100))}%"></i></div>` : '') + '</li>';
  };
  if (Q.kind === 'frac') {
    const left = Math.round(Math.max(0, Math.min(1, +Q.left || 0)) * 100);
    return `<section class="ins-c"><header class="ins-h"><span>Лимит модели</span><em>${esc(Q.model)}</em></header>
<ul class="ins-tr"><li><span class="nm">Осталось</span><span class="vl"><b data-lv="${left < 10 ? 'bad' : left < 40 ? 'warn' : 'ok'}">${left}%</b>${Q.reset && left < 100 ? ' · полный в ' + esc(when(Q.reset)) : ''}</span>
<div class="ins-mb ins-q"><i style="width:${left}%"></i></div></li></ul></section>`;
  }
  if (Q.kind === 'tr') {
    const P = Q.price, has = Q.used != null, left = Q.unlimited ? null : Q.left, gone = Q.exp && Q.exp < Date.now();
    const lvl = left == null ? 'ok' : left <= 0 ? 'bad' : left < 1 ? 'warn' : 'ok';
    const pr = !P ? '' : P.req != null ? `Цена: ${usdf(P.req)} за запрос.` : `Цена: ${usdf(P.in)} вход, ${usdf(P.out)} ответ${P.cache != null ? ', ' + usdf(P.cache) + ' из кэша' : ''} за 1M токенов${Q.tiers ? ' (на длинных запросах дороже)' : ''}.`;
    return `<section class="ins-c"><header class="ins-h"><span>Ключ TokenRouter</span><em>${esc(Q.model || '')}</em></header>
${has ? `<ul class="ins-tr"><li><span class="nm">Потрачено ключом</span><span class="vl"><b>${usdf(Q.used)}</b></span></li>
<li><span class="nm">Осталось на ключе</span><span class="vl">${Q.unlimited ? 'без лимита (тратится баланс аккаунта)' : `<b data-lv="${lvl}">${usdf(left)}</b>`}${gone ? ' · <b data-lv="bad">срок ключа истёк</b>' : Q.exp ? ' · действует до ' + esc(new Date(Q.exp).toLocaleDateString('ru-RU')) : ''}</span></li></ul>` : ''}
<p class="ins-fn">${has ? 'По данным TokenRouter, обновляется после шагов (не чаще раза в минуту). Баланс аккаунта — в консоли tokenrouter.com. ' : ''}${pr}</p></section>`;
  }
  const n = x => num(x), k = x => kf(x), now = clock();
  const freeIn = Q.rpm && Q.rpm.free > now ? 'освободится через ' + dur(Q.rpm.free - now) : '';
  const stop = Q.stop > now ? `<p class="ins-fn"><b>Google остановил запросы</b> до ${esc(when(Q.stop))} — лимит исчерпан.</p>` : '';
  const tier = { free: 'Free', t1: 'Tier 1', t2: 'Tier 2', t3: 'Tier 3', paid: 'платный' }[Q.tier] || '';
  const speed = { flex: 'экономная скорость', priority: 'быстрая скорость' }[Q.speed] || '';
  return `<section class="ins-c"><header class="ins-h"><span>Лимиты Google</span><em>${esc([Q.model, Q.keys ? (Q.keyNo ? 'запасной ключ ' + Q.keyNo : 'основной ключ') : '', tier, speed].filter(Boolean).join(' · '))}</em></header>${stop}
<ul class="ins-tr">
${row('Запросы в минуту', Q.rpm.used, Q.rpm.lim, n, Q.rpm.lim > 0 && Q.rpm.used >= Q.rpm.lim ? freeIn : '')}
${row('Токены в минуту', Q.tpm.used, Q.tpm.lim, k)}
${row('Запросы за сутки', Q.day.used, Q.day.lim, n, Q.day.lim > 0 ? 'осталось ' + n(Math.max(0, Q.day.lim - Q.day.used)) : '')}
</ul>
<p class="ins-fn">Google не сообщает, сколько осталось, — считает Personal Computer по своим запросам с этого ключа. Потолки — ${Q.day.src === 'user' || Q.rpm.src === 'user' ? 'из настроек' : 'из ответов Google, когда лимит кончался,'} (точные — на aistudio.google.com/rate-limit). Сутки сбрасываются в полночь по тихоокеанскому времени — в ${esc(when(Q.day.reset))}.${Q.price ? ` Цена: ${usdf(Q.price.in)} вход, ${usdf(Q.price.out)} ответ, ${usdf(Q.price.hit)} из кэша за 1M токенов.` : ''}</p></section>`;
}

function ovHTML(d) {
  /* совсем пустой чат (именно такой открывается после запуска) — одна спокойная карточка вместо рядов прочерков */
  if (!d.ctx.total && !d.tot && !d.by.length && !d.tasks.length) {
    return `<section class="ins-c"><div class="ins-nd"><b>Пока пусто</b>В этом чате ещё ничего не было. Напиши Personal Computer — и здесь появится, сколько токенов потрачено и насколько заполнено окно.</div>
<p class="ins-fn">Шаги — задачи и вызовы инструментов по порядку. Контекст — из чего состоит окно. Мысли — ход рассуждений модели.</p></section>`;
  }
  return gaugeHTML(d) + tilesHTML(d) + quotaHTML(d) + tokensHTML(d) + toolsHTML(d, isOn('allT', false));
}

/* сжатие контекста: когда и как сжимается разговор, последнее сжатие, «Сжать сейчас», настройки */
const HOW = { A: 'убраны старые результаты инструментов', B: 'ранняя часть пересказана', D: 'ранняя часть убрана без пересказа — модель не ответила', C: 'сокращены огромные сообщения' };
const capIn = n => !n ? '0' : n % 1e6 === 0 ? n / 1e6 + 'M' : n % 1000 === 0 ? n / 1000 + 'k' : String(n);
function cmpHTML(d) {
  const C = d.cmp;
  if (!C) return '';
  const [ms, mt] = st.cmsg, L = C.last, now = !!(d.run && d.run.act && d.run.act.ph === 'cmp') || st.cbusy;
  const what = C.web ? 'Qwen и DeepSeek хранят разговор у себя на сайте, поэтому заранее он не сжимается. «Сжать сейчас» перескажет раннюю часть — дальше разговор пойдёт в новом чате на сайте, начиная со сводки.'
      + (C.auto ? ' Если сайт откажется принять слишком длинный разговор, Personal Computer сожмёт его сам.' : '')
    : C.auto ? `Когда запрос к модели дорастает до ${kf(C.T)} токенов (${C.cap && C.T === C.cap ? 'потолок из настроек ниже' : C.at + '% окна'}${C.known ? '' : '; окно модели неизвестно — считаю ' + kf(C.W)}), Personal Computer сжимает разговор сам: убирает старые результаты инструментов, а если этого мало — пересказывает раннюю часть. Свежие сообщения остаются дословно.`
    : 'Выключено: модель получает только последние 40–60 твоих сообщений с ответами на них, более ранние отрезаются. Если модель откажется принять разговор, придётся начать новый чат. «Сжать сейчас» работает и так.';
  const how = L ? [...String(L.how || '')].map(k => HOW[k]).filter(Boolean).join(', ') : '';
  return `<section class="ins-c" id="ins-cmp"><header class="ins-h"><span>Сжатие контекста</span><em>${C.web ? 'по кнопке' : C.auto ? 'с ' + kf(C.T) + ' токенов' : 'выключено'}</em></header>
<p class="ins-p">${esc(what)}</p>
${L ? `<p class="ins-fn">Последнее сжатие — ${esc(when(L.t))}${L.n > 1 ? ' (всего ' + num(L.n) + ')' : ''}: ${AP}${kf(L.before)} → ${AP}${kf(L.after)} токенов${how ? ' · ' + esc(how) : ''}${L.err ? ' (' + esc(L.err) + ')' : ''}.</p>` : ''}
<div class="ins-wf"><button class="ins-bt" type="button" data-act="cmpnow"${now ? ' disabled' : ''}>${now ? 'Сжимаю…' : 'Сжать сейчас'}</button></div>
<p class="ins-wm" role="status"${ms ? ` data-s="${ms}"` : ''}>${esc(mt || '')}</p>
<form class="ins-cf" data-act="cmp" autocomplete="off">
<label class="ins-ck"><input type="checkbox" name="auto"${C.auto ? ' checked' : ''}>${C.web ? 'Сжимать само, если сайт не примет разговор' : 'Сжимать само'}</label>
<label>Порог, % окна<input name="at" inputmode="numeric" value="${+C.at || 80}" aria-label="Порог сжатия, процентов окна модели"></label>
<label>Потолок, токенов<input name="cap" inputmode="text" spellcheck="false" value="${esc(capIn(C.cap))}" aria-label="Потолок контекста в токенах, 0 — без потолка"></label>
<button class="ins-bt ins-gh" type="submit">Сохранить</button></form>
<p class="ins-fn">Убранное не теряется: оно в архиве чата${C.arc ? '' : ' (пока пуст)'}, и агент сам находит там нужное инструментом search_history. Потолок держит шаги недорогими: каждый шаг заново отправляет модели весь разговор.${C.kx ? ' Оценка размера поправлена по данным провайдера (×' + dec(C.kx, 2) + ').' : ''}</p></section>`;
}

/* вкладка «Контекст» */
function ctxHTML(d) {
  const c = d.ctx, W = d.win.n, total = c.total, whole = W || total, q = c.exact ? '' : AP;
  const parts = d.parts.map(p => ({ k: ck(p.k), n: p.n }));
  if (W && W > total) parts.push({ k: 'free', n: W - total });
  const list = total ? `<section class="ins-c"><header class="ins-h"><span>Состав окна</span><em>${W ? pc(total, W) + ' занято' : 'доли от занятого'}</em></header>
${bar(parts)}
<ul class="ins-cp" style="margin-top:14px">${parts.map(x => `<li><i class="ins-sw k-${x.k}"></i><div><b>${esc(KIND[x.k][0])}</b><small>${esc(KIND[x.k][1])}</small></div><span class="vv">${x.k === 'free' ? '' : q}${num(x.n)}<small>${pc(x.n, whole)}</small></span></li>`).join('')}</ul>
<p class="ins-fn">${c.exact ? 'Итог — число токенов из последнего ответа провайдера; доли внутри оценены по размеру текста и подогнаны под итог.'
      : c.known ? 'Итог оценён по размеру текста: провайдер не прислал число токенов (или оно не сошлось с историей чата).'
      : 'Чат начат до учёта токенов: итог взят из последнего запроса к модели, доли внутри оценены по размеру текста, а подсказка с инструментами показаны одной строкой.'}</p></section>`
    : `<section class="ins-c"><header class="ins-h"><span>Состав окна</span></header><p class="ins-nd">В окне ещё ничего нет.</p></section>`;
  /* самые тяжёлые записи разговора */
  const top = d.top && d.top.length ? (() => {
    const max = Math.max(1, ...d.top.map(x => x.n));
    return `<section class="ins-c"><header class="ins-h"><span>Что занимает больше всего</span><em>${d.top.length} из разговора</em></header>
<ol class="ins-top">${d.top.map(x => `<li><span class="tx"><i class="ins-sw k-${ck(x.k)}"></i><span title="${esc(x.label)}">${esc(x.label)}</span></span><b class="vl">${q}${kf(x.n)}</b><div class="ins-mb"><i style="width:${Math.max(2, Math.round(x.n / max * 100))}%;background:var(--c-${ck(x.k)})"></i></div></li>`).join('')}</ol>
<p class="ins-fn">Записи от 150 токенов: вывод команд, прочитанные файлы, длинные ответы. Если окно забито, начни новый чат или проси читать файлы частями.</p></section>`;
  })() : '';
  /* рост окна по шагам */
  const cv = (d.curve || []).filter(x => x.ctx > 0);
  let ch = '';
  if (cv.length >= 2) {
    const mx = Math.max(...cv.map(x => x.ctx)), scale = W && mx >= W * .3 ? W : mx * 1.1;
    let hot = -1, hj = 0;
    cv.forEach((x, i) => { const j = i ? x.ctx - cv[i - 1].ctx : 0; if (j > hj) { hj = j; hot = i; } });
    if (hj < Math.max(500, mx * .08)) hot = -1;
    ch = `<section class="ins-c"><header class="ins-h"><span>Рост окна по шагам</span><em>${W && scale === W ? 'до ' + kf(W) : 'до ' + kf(scale)}</em></header>
<div class="ins-ch" role="group" aria-label="Занятое окно по шагам">${cv.map((x, i) => `<button type="button" data-go="steps:${+x.n || 0}" class="${i === hot ? 'hot' : ''}" style="height:${Math.max(2, Math.min(100, x.ctx / scale * 100)).toFixed(1)}%" title="Шаг ${x.n}: ${num(x.ctx)} токенов" aria-label="Шаг ${x.n}: ${num(x.ctx)} токенов"></button>`).join('')}</div>
<div class="ins-cx"><span>шаг ${cv[0].n}</span><span>шаг ${cv[cv.length - 1].n}</span></div>
<p class="ins-fn">${hot > 0 ? `Больше всего окно выросло на шаге ${cv[hot].n} (+${kf(hj)}). ` : ''}Нажми на столбец — откроется этот шаг.</p></section>`;
  }
  /* размер окна модели */
  const [ms, mt] = st.msg;
  const win = `<section class="ins-c" id="ins-win"><header class="ins-h"><span>Окно модели</span><em>${W ? esc(SRC[d.win.src] || '') : 'неизвестно'}</em></header>
<p class="ins-p">${W ? `<b style="font-weight:400">${num(W)}</b> токенов` : 'Размер окна этой модели провайдер не сообщил.'}</p>
<form class="ins-wf" data-act="win" autocomplete="off"><input name="n" inputmode="text" spellcheck="false" placeholder="например 128k или 1M" aria-label="Размер окна модели, токенов"><button class="ins-bt" type="submit">Задать</button>${d.win.src === 'user' ? '<button class="ins-bt ins-gh" type="button" data-act="win0">Сбросить</button>' : ''}</form>
<p class="ins-wm" role="status"${ms ? ` data-s="${ms}"` : ''}>${esc(mt || '')}</p>
<p class="ins-fn">Нужно, если провайдер не называет размер окна: тогда видно, сколько места осталось. Значение запоминается для этой модели.</p></section>`;
  return list + cmpHTML(d) + top + ch + win;
}

/* ---------- вкладка «Шаги» ---------- */
function toolRow(t) {
  const det = !!(t.hint || t.tail || t.code != null || t.sub), key = 'x' + (+t.seq || 0), on = det && isOn(key, false);
  const ms = t.state === 'run' ? `<time data-since="${+t.t || 0}">${dur(clock() - t.t)}</time>` : dur((t.u || t.t) - t.t);
  const lab = t.label && t.label !== t.name;
  const inner = `<i class="ins-mk"></i><span class="ins-tn">${esc(lab ? t.label : t.name)}</span><span class="ins-tm">${[lab ? esc(t.name) : '', ms, t.tok ? kf(t.tok) + ' ток.' : ''].filter(Boolean).join(' · ')}</span>`;
  const sub = t.sub ? `<p>помощник: ${esc([t.sub.model, t.sub.provider].filter(Boolean).join(' · '))}${t.sub.status ? ' · ' + esc(t.sub.status) : ''}${t.sub.steps ? ' · шагов ' + num(t.sub.steps) : ''}</p>` : '';
  const dt = on ? `<div class="ins-tdt">${t.hint ? `<pre class="ins-pre">${esc(t.hint)}</pre>` : ''}${t.code != null ? `<p>код выхода: ${esc(t.code)}</p>` : ''}${t.tail ? `<pre class="ins-pre er">${esc(t.tail)}</pre>` : ''}${sub}${t.tok ? `<p>результат занял в окне ~${num(t.tok)} токенов</p>` : ''}</div>` : '';
  /* view_image: сама картинка, которую посмотрела модель (нажатие — во весь размер) */
  const img = /^[0-9a-f]{24}$/.test(t.fid || '') ? `<a class="ins-img" href="api/files/${t.fid}" target="_blank" rel="noopener" title="Открыть во весь размер"><img src="api/files/${t.fid}" alt="${esc('Картинка ' + String(t.hint || '').split('/').pop())}" loading="lazy" decoding="async"></a>` : '';
  return `<li data-s="${esc(t.state)}">${det ? `<button class="ins-tb" type="button" data-k="${key}" aria-expanded="${on}">${inner}</button>` : `<div class="ins-tb">${inner}</div>`}${img}${dt}</li>`;
}
function stepRow(s, t) {
  if (s.legacy) return `<li class="ins-s"><div class="ins-sh"><b>Раньше</b><span>до учёта шагов: токенов нет</span></div><ul class="ins-tl">${s.tools.map(toolRow).join('')}</ul></li>`;
  const q = s.x < 2 ? AP : '', answer = !s.tc && !!s.say, cut = s.fin === 'length' ? 'ответ обрезан по длине' : s.fin === 'content_filter' ? 'остановил фильтр провайдера' : '';
  const say = s.say ? `<p class="ins-say">${esc(s.say)}</p>` : '';
  const stat = `<div class="ins-ts"><span><i>вход</i><b>${q}${num(s.in)}</b></span>${s.hit ? `<span><i>кэш</i><b>${num(s.hit)}</b></span>` : ''}<span><i>выход</i><b>${q}${num(s.out)}</b></span>${s.rs ? `<span><i>мысли</i><b>${s.re ? AP : ''}${num(s.rs)}</b></span>` : ''}<span><i>окно</i><b>${kf(s.ctx)}</b></span><span title="Сколько модель отвечала на этом шаге"><i>ответ</i><b>${dur(s.ms)}</b></span></div>`;
  const th = s.th ? `<button class="ins-th2" type="button" data-go="th:${+s.n || 0}"><i>мысли</i><span>${esc(s.th.snip)}</span></button>` : '';
  return `<li class="ins-s${answer ? ' fin' : ''}" data-step="${+s.n || 0}"><div class="ins-sh"><b>Шаг ${s.n}</b><span>${hms(s.t)}</span>${answer ? '<span class="tg">ответ</span>' : ''}${cut ? `<span class="tg w">${cut}</span>` : ''}</div>${say}${s.tools.length ? `<ul class="ins-tl">${s.tools.map(toolRow).join('')}</ul>` : ''}${th}${stat}</li>`;
}
function taskRow(t, i, lastT, act) {
  const key = 't' + (+t.seq || 0), on = isOn(key, lastT), ph = !t.text;
  const nn = t.cut ? 'Раньше' : 'Задача ' + (i + 1);
  const bits = [t.n ? cnt(t.n, 'шаг', 'шага', 'шагов') : '', t.tools ? cnt(t.tools, 'вызов', 'вызова', 'вызовов') : '', t.bad ? `<b>${cnt(t.bad, 'сбой', 'сбоя', 'сбоев')}</b>` : '', t.n ? `вх ${kf(t.in)} · вых ${kf(t.out)}` : ''].filter(Boolean);
  const ev = t.ev && t.ev.length ? (() => {
    const key2 = 'e' + (+t.seq || 0), all = isOn(key2, false), list = all ? t.ev : t.ev.slice(0, 3);
    return `<ul class="ins-ev">${list.map(e => `<li data-k="${esc(e.k)}"><i>${EV[e.k] || esc(e.k)}</i><span>${esc(e.text)}</span><time>${hms(e.t)}</time></li>`).join('')}${t.ev.length > 3 ? `<li><button class="ins-lk" type="button" data-k="${key2}" aria-expanded="${all}">${all ? 'Свернуть' : 'Ещё ' + (t.ev.length - 3)}</button></li>` : ''}</ul>`;
  })() : '';
  const pend = t.run && act && act.ph === 'model' ? `<li class="ins-s now"><div class="ins-sh"><b>Модель работает</b><time data-since="${+act.since || 0}">${dur(clock() - act.since)}</time></div></li>` : '';
  const steps = on && (t.steps.length || pend) ? `<ol class="ins-sl">${t.steps.map(s => stepRow(s, t)).join('')}${pend}</ol>` : '';
  return `<section class="ins-tk" data-task="${+t.seq || 0}"><button class="ins-th" type="button" data-k="${key}" aria-expanded="${on}"><i class="ins-cv"></i>
<span class="hd"><span>${nn}${t.t ? ' · ' + when(t.t) : ''}${t.ms ? ' · ' + (t.run ? `<time data-since="${+t.t || 0}">${dur(clock() - t.t)}</time>` : dur(t.ms)) : ''}</span>${t.run ? '<i>идёт</i>' : ''}</span>
<span class="tt${ph ? ' ph' : ''}">${ph ? (t.cut ? 'В журнале осталась только часть этих шагов' : 'Без текста (вложения)') : esc(t.text)}</span>
<span class="st">${bits.join(' · ') || 'модель ещё не отвечала'}</span></button>${steps}${on ? ev : ''}</section>`;
}
function stepsHTML(d) {
  if (!d.tasks.length) return `<section class="ins-c"><div class="ins-nd"><b>Шагов ещё не было</b>Когда Personal Computer начнёт задачу, здесь появятся её шаги: что он решил, какие инструменты вызвал и сколько это стоило в токенах.</div></section>`;
  const real = d.tasks.filter(t => !t.cut), idx = new Map(real.map((t, i) => [t, i])), steps = d.tasks.reduce((a, t) => a + t.n, 0), tools = d.tasks.reduce((a, t) => a + t.tools, 0);
  const last = d.tasks.at(-1), act = d.run && d.run.act;
  /* новые задачи — сверху */
  return `<p class="ins-sum">${[cnt(real.length, 'задача', 'задачи', 'задач'), steps ? cnt(steps, 'шаг', 'шага', 'шагов') : '', `${cnt(tools, 'вызов', 'вызова', 'вызовов')} инструментов`].filter(Boolean).join(' · ')}</p>`
    + [...d.tasks].reverse().map(t => taskRow(t, idx.get(t) ?? -1, t === last, act)).join('');
}

/* ---------- вкладка «Мысли» ---------- */
function thHTML(d) {
  if (st.th === null) return `<section class="ins-c"><p class="ins-nd">${st.thErr ? 'Не загрузилось: ' + esc(st.thErr) : 'Загружаю…'}</p></section>`;
  const L = st.th;
  if (!L.length) return `<section class="ins-c"><div class="ins-nd"><b>Мыслей нет</b>${d.model.think ? 'Размышления у этой модели включены, но она их ещё не присылала — или провайдер их не показывает.' : 'У этой модели размышления выключены (Настройки → Компьютер). Если включить — мысли будут появляться здесь.'}</div></section>`;
  const tot = d.tot && d.tot.rs ? `, ${d.tot.est ? AP : ''}${kf(d.tot.rs)} токенов` : '';
  const re = new Map(d.tasks.flatMap(t => t.steps).map(s => [s.n, !!s.re]));
  return `<p class="ins-sum">${cnt(L.length, 'запись', 'записи', 'записей')} о ходе мыслей${tot}. Новые — сверху.</p>`
    + [...L].reverse().map((x, j) => {
      const i = L.length - 1 - j, key = 'h' + i, long = x.text.length > 360 || (x.text.match(/\n/g) || []).length > 5, on = !long || isOn(key, false);
      const step = x.n ? `<button class="ins-lk" type="button" data-go="steps:${+x.n || 0}">к шагу ${+x.n || 0}</button>` : '';
      return `<article class="ins-ti" data-th="${+x.n || ''}" id="ins-h${i}"><div class="hd"><span>${x.n ? 'Шаг ' + x.n : 'Запись ' + (i + 1)} · ${hms(x.t)}</span><em>${x.tok ? (re.get(x.n) ? AP : '') + num(x.tok) + ' ток.' : num(x.text.length) + ' симв.'}</em></div>
<p class="ins-tt${on ? '' : ' cl'}">${esc(on ? x.text : x.text.slice(0, 900))}</p>
${x.tools && x.tools.length ? `<p class="nx">Дальше: ${esc(x.tools.join(' · '))}</p>` : ''}
${long || step ? `<div class="ac">${long ? `<button type="button" data-k="${key}" aria-expanded="${on}">${on ? 'Свернуть' : 'Показать полностью'}</button>` : ''}${step}</div>` : ''}</article>`;
    }).join('');
}

/* ---------- отрисовка ---------- */
function foot() {
  upd.dataset.s = st.err ? 'err' : '';
  upd.textContent = st.err ? 'не обновилось: ' + st.err : st.at ? 'обновлено ' + hms(st.at) : '';
}
function chrome() {
  const d = st.data;
  tabs.querySelectorAll('[data-tab]').forEach(b => {
    const on = b.dataset.tab === st.tab;
    b.classList.toggle('on', on); b.setAttribute('aria-selected', on); b.tabIndex = on ? 0 : -1;
  });
  body.setAttribute('aria-labelledby', 'ins-tab-' + st.tab);
  if (!d) return;
  const n = { steps: d.tot ? d.tot.calls : d.tasks.reduce((a, t) => a + t.n, 0), th: d.thN };
  for (const k in n) { const i = dlg.querySelector(`#ins-tab-${k} .ins-n`); i.textContent = n[k] ? kf(n[k]) : ''; i.hidden = !n[k]; }
  const x = nowHTML(d); now.dataset.s = x.s; now.innerHTML = x.html;
}
function render() {
  if (!dlg) return;
  chrome(); foot();
  const d = st.data;
  if (!d) {
    body.innerHTML = st.err ? `<section class="ins-c"><div class="ins-nd"><b>Не загрузилось</b>${esc(st.err)}<br><button class="ins-lk" type="button" id="ins-again">Повторить</button></div></section>` : `<section class="ins-c"><p class="ins-nd">Загружаю…</p></section>`;
    const b = body.querySelector('#ins-again'); if (b) b.onclick = () => load();
    return;
  }
  /* перерисовка не должна сбивать прокрутку и фокус (окно обновляется само, пока смотришь) */
  const top = body.scrollTop, a = document.activeElement, fk = a && body.contains(a) && a.dataset ? (a.dataset.k || a.dataset.go || '') : '';
  const typed = a && a.name === 'n' && body.contains(a) ? [a.value, a.selectionStart] : null;
  body.innerHTML = ({ ov: ovHTML, steps: stepsHTML, ctx: ctxHTML, th: thHTML })[st.tab](d);
  body.scrollTop = top;
  if (typed) { const i = body.querySelector('input[name=n]'); if (i) { i.value = typed[0]; i.focus({ preventScroll: true }); try { i.setSelectionRange(typed[1], typed[1]); } catch (x) {} } }
  else if (fk) { const e = body.querySelector(`[data-k="${CSS.escape(fk)}"],[data-go="${CSS.escape(fk)}"]`); if (e) e.focus({ preventScroll: true }); }
}
function setTab(t) {
  if (!TABS.some(x => x[0] === t)) return;
  st.tab = t; render();
  body.scrollTop = 0;
  if (t === 'th') loadTh();
}
/* перейти к шагу/мысли: открыть нужную вкладку и задачу, прокрутить и подсветить */
async function go(tab, n, sel) {
  if (!st.data) return;
  if (tab === 'steps' && n) {
    const t = st.data.tasks.find(x => x.steps.some(s => s.n === n));
    if (t) st.tog.set('t' + t.seq, true);
  }
  st.tab = tab; render();
  if (tab === 'th') { if (st.th === null) await loadTh(); else loadTh(); }
  const e = body.querySelector(sel || (tab === 'steps' ? `[data-step="${n}"]` : `[data-th="${n}"]`));
  if (!e) { body.scrollTop = 0; return; }
  e.scrollIntoView({ block: 'center', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  e.classList.remove('ins-hit'); void e.offsetWidth; e.classList.add('ins-hit');
  if (sel) e.querySelector('input')?.focus({ preventScroll: true });
}
/* секундомеры «идёт 12 с» тикают сами, без запросов */
function tick() {
  if (!dlg || !dlg.open) return;
  for (const t of dlg.querySelectorAll('time[data-since]')) { const s = +t.dataset.since; if (s) t.textContent = dur(clock() - s); }
}

/* ---------- наружу ---------- */
function open(o = {}) {
  build();
  const c = o.c || '';
  if (c !== st.c || !st.data) { st.data = null; st.raw = ''; st.th = null; st.thRaw = ''; st.tog.clear(); st.msg = ['', '']; st.err = ''; }
  st.c = c;
  if (!dlg.open) dlg.showModal();
  render();
  load();
  if (st.tab === 'th') loadTh();
  clearInterval(st.tick); st.tick = setInterval(tick, 1000);
  /* открыли — фокус на вкладку, а не на «Закрыть»: клавиатурой сразу листаются разделы */
  const t = dlg.querySelector('#ins-tab-' + st.tab); if (t) t.focus({ preventScroll: true });
}
function close() { if (dlg && dlg.open) dlg.close(); }
/* что-то изменилось на сервере: окно обновится не чаще раза в 0,6 с */
function touch() {
  if (!dlg || !dlg.open || st.timer) return;
  st.timer = setTimeout(() => { st.timer = 0; if (!dlg.open) return; load(); if (st.tab === 'th') loadTh(); }, 600);
}
window.personalComputerInsight = { open, close, touch, isOpen: () => !!dlg && dlg.open };
})();
