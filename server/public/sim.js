/* Personal Computer · «Симуляция апокалипсиса»: экран наблюдения (серверная часть — server/lib/sim/).
   Грузится из client.js только когда режим включён (настройки → Сервер → «Симуляция апокалипсиса»).
   Окно — родное окно приложения (dialog.win: полоса с заголовком, вкладки, тело): на телефоне во весь экран с разделами
   снизу, на широком экране — окно с вкладками сверху. Под полосой — состояние мира одной строкой и одна главная кнопка:
   «День» (прожить следующее утро) или «Стоп»; остальное (несколько дней подряд, пауза, экспорт, настройки, начать заново) —
   в меню «Ещё» (лист снизу на телефоне).
   • Ход — запуск лентой: на телефоне одна лента с выбором «Всё · Мысли · Мир · Слова», на широком экране — три дорожки;
     вызов инструмента и ответ мира — одна карточка (длинный ответ свёрнут);
   • Дни — запуски по дням (нажми — откроется в «Ходе») и журналы: Сойка, Кедр, интерком, канал оператора;
   • Карта — что из канона мира Сойка уже узнала и где, и её подозрения;
   • Мир — кривые угасания: сеть, температура, заряд, снег (касание или наведение — значения за день; есть таблица);
   • Вмешаться — сообщение в канал (от оператора, неизвестного, системы), Кедр, погода, отключение питания, своя страница
     в сети, памятки;
   • Настройки — модели Сойки, Кедра и проверки со стороны, лимиты, расписание; проверка запуска отдельной моделью.
   Оформление — только переменные темы приложения (пиксельные темы, «Современная», «Космос»; светлые и тёмные), значки —
   маски --j-* / --i-* приложения (у «Современной» они сами становятся векторными); символов, которых нет в пиксельных
   шрифтах, в тексте нет. Значок открытия — кнопка в шапке приложения рядом с «Историей» и «Настройками».
   Всё, что пришло с сервера, вставляется только как текст (textContent).
   Наружу: window.personalComputerSim = { mount(), unmount(), open(), close() } */
(() => {
'use strict';
if (window.personalComputerSim) return;

async function api(p, o = {}) {
  const hd = { ...(o.json !== undefined ? { 'content-type': 'application/json' } : {}), ...(o.method && o.method !== 'GET' ? { 'x-personalcomputer': '1' } : {}) };
  const r = await fetch(p, { method: o.method || 'GET', headers: hd, body: o.json !== undefined ? JSON.stringify(o.json) : undefined, credentials: 'same-origin', cache: 'no-store' });
  let j = null; try { j = await r.json(); } catch (e) {}
  if (!r.ok) throw Object.assign(new Error((j && j.error) || 'HTTP ' + r.status), { status: r.status });
  return j;
}
const post = (p, json = {}) => api(p, { method: 'POST', json });

/* ---------- время мира: мс UTC → местное UTC+7 ---------- */
const TZ = 7 * 3600e3;
const MON = ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'];
const MON_S = ['янв', 'фев', 'мар', 'апр', 'мая', 'июн', 'июл', 'авг', 'сен', 'окт', 'ноя', 'дек'];
const WD = ['вс', 'пн', 'вт', 'ср', 'чт', 'пт', 'сб'];
const L = t => new Date(+t + TZ), p2 = n => String(n).padStart(2, '0');
const hm = t => { const d = L(t); return p2(d.getUTCHours()) + ':' + p2(d.getUTCMinutes()); };
const hms = t => hm(t) + ':' + p2(L(t).getUTCSeconds());
const dd = t => { const d = L(t); return p2(d.getUTCDate()) + '.' + p2(d.getUTCMonth() + 1) + '.' + d.getUTCFullYear(); };
const longD = t => { const d = L(t); return WD[d.getUTCDay()] + ', ' + d.getUTCDate() + ' ' + MON[d.getUTCMonth()] + ' ' + d.getUTCFullYear(); };
const dayOf = s => { const [y, m, d] = String(s).split('-').map(Number); return d + ' ' + MON[m - 1] + ' ' + y; };
const monOf = s => { const [y, m] = String(s).split('-').map(Number); return MON_S[m - 1] + ' ' + y; };
const NF = new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 1 });
const num = n => NF.format(+n || 0).replace(/\u00a0|\u202f/g, ' ');
const money = v => '$' + (+v || 0).toFixed(v >= 1 ? 2 : 4).replace('.', ',');
const knum = n => (n = +n || 0) >= 1e6 ? (n / 1e6).toFixed(1).replace('.', ',') + 'M' : n >= 1e3 ? (n / 1e3).toFixed(1).replace('.', ',') + 'k' : String(n);
const kb = s => { const n = String(s || '').length; return n < 1024 ? n + ' Б' : (n / 1024).toFixed(1).replace('.', ',') + ' КБ'; };
const sec = ms => (ms / 1000).toFixed(1).replace('.', ',') + ' с';
const STATUS = { done: 'готово', noreport: 'без отчёта', error: 'ошибка', stopped: 'остановлен', skipped: 'сервер выключен', power: 'отключилось питание' };
const ST_TONE = { done: 'ok', error: 'bad', power: 'bad' };

/* ---------- значки, которых у приложения нет (у «Современной» — его векторные) ---------- */
const px = (w, hh, d) => `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 ${w} ${hh}' shape-rendering='crispEdges'%3E%3Cpath fill='%23000' d='${d}'/%3E%3C/svg%3E")`;
const IC = {
  play: px(7, 8, 'M1 0h2v1H1zM1 1h3v1H1zM1 2h4v1H1zM1 3h5v2H1zM1 5h4v1H1zM1 6h3v1H1zM1 7h2v1H1z'),
  pause: px(8, 8, 'M1 0h2v8H1zM5 0h2v8H5z'),
  more: px(10, 10, 'M0 4h2v2H0zM4 4h2v2H4zM8 4h2v2H8z'),
  chart: px(10, 10, 'M0 9h10v1H0zM1 5h2v4H1zM4 2h2v7H4zM7 6h2v3H7z'),
  feed: px(10, 10, 'M0 0h10v2H0zM0 4h7v2H0zM0 8h10v2H0z'),
};

/* ---------- оформление ---------- */
const CSS = `
#sim{--n-lbl:7px/1.6 var(--pf);--n-h:8px/1.5 var(--pf);--n-txt:19px/1.2 var(--mono);--n-sm:17px/1.15 var(--mono);--n-big:34px/.95 var(--mono);--n-code:17px/1.12 var(--mono);--n-ax:15px var(--mono);--n-up:uppercase;--n-ls:.04em;--r:0px;--r2:0px;
  --sm-play:${IC.play};--sm-pause:${IC.pause};--sm-more:${IC.more};--sm-chart:${IC.chart};--sm-live:${IC.feed}}
:root[data-theme=modern] #sim{--n-lbl:500 12px/1.35 var(--sans);--n-h:600 14px/1.3 var(--sans);--n-txt:400 14px/1.45 var(--sans);--n-sm:400 12.5px/1.4 var(--sans);--n-big:600 28px/1.05 var(--sans);--n-code:400 12px/1.45 var(--mono);--n-ax:11px var(--sans);--n-up:none;--n-ls:0;--r:14px;--r2:10px;
  --sm-play:var(--m-play);--sm-pause:var(--m-pause);--sm-more:var(--m-more);--sm-chart:var(--m-activity);--sm-live:var(--m-listv)}
#sim.sm-win{position:fixed;inset:0;width:100%;max-width:none;height:100%;height:100dvh;max-height:none;margin:0;padding:0;border:0;border-radius:0;box-shadow:none;background:var(--bg);color:var(--fg)}
@media(min-width:900px){
  #sim.sm-win{width:min(1240px,calc(100% - 48px));height:min(900px,calc(100dvh - 48px));margin:auto;border:4px solid var(--ink);box-shadow:8px 8px 0 var(--ink)}
  :root[data-theme=modern] #sim.sm-win{border:0;border-radius:18px;box-shadow:0 0 0 1px var(--bd),var(--sh-l)}
}
#sim [hidden]{display:none!important}
/* сегменты (.seg) — родной переключатель приложения: сброс их не трогает, иначе выбранный пункт теряет свой цвет */
#sim button:where(:not(.seg>button)){font:inherit;color:inherit;background:none;border:0;cursor:pointer;-webkit-tap-highlight-color:transparent}
#sim button:disabled{opacity:.45;cursor:default}
#sim :focus-visible{outline:2px solid var(--hi,var(--acc));outline-offset:2px}
#sim .sm-i{display:inline-block;flex:none;width:16px;height:16px;background:currentColor;-webkit-mask:var(--ico) center/contain no-repeat;mask:var(--ico) center/contain no-repeat}

/* полоса окна: «закрыть», заголовок, «ещё»; у кнопок — касание 44 px */
#sim .wbar{padding-top:calc(11px + env(safe-area-inset-top,0px))}
#sim .wbar b{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;max-width:100%}
#sim .wbar .wx{position:relative}
#sim .wbar .wx::after{content:"";position:absolute;inset:-12px}
#sim .sm-mb .pi{width:12px;height:12px;--ico:var(--sm-more)}
#sim .sm-mb:hover{background:var(--card);color:var(--acc)}
#sim .sm-mb:hover .pi{transform:none}
#sim .sm-mb[aria-expanded=true]{background:var(--acc);color:var(--onacc)}
:root[data-theme=modern] #sim .wbar{padding-top:calc(10px + env(safe-area-inset-top,0px))}
:root[data-theme=modern] #sim .sm-mb{order:1}
:root[data-theme=modern] #sim .sm-mb .pi{width:18px;height:18px}
:root[data-theme=modern] #sim .sm-mb:hover,:root[data-theme=modern] #sim .sm-mb[aria-expanded=true]{background:var(--s2);color:var(--fg)}
@media(min-width:900px){#sim .wbar{padding-top:11px}:root[data-theme=modern] #sim .wbar{padding-top:10px}}

/* состояние мира и главная кнопка */
#sim .sm-now{flex:none;display:flex;align-items:center;gap:12px;padding:10px 14px 11px;background:var(--card);border-bottom:4px solid var(--line)}
#sim .sm-dot{flex:none;align-self:flex-start;width:10px;height:10px;margin-top:4px;background:var(--mut);box-shadow:0 0 0 2px var(--ink)}
#sim .sm-now[data-s=run] .sm-dot{background:var(--ok);animation:smb 1.1s steps(1) infinite}
#sim .sm-now[data-s=wait] .sm-dot{background:var(--acc);animation:smb 1.1s steps(1) infinite}
#sim .sm-now[data-s=err] .sm-dot{background:var(--err)}
@keyframes smb{50%{opacity:.25}}
#sim .sm-nt{flex:1;min-width:0}
#sim .sm-nt>*{display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-weight:400}
#sim .sm-nt>span{color:var(--mut);font:var(--n-lbl);text-transform:var(--n-up);letter-spacing:var(--n-ls)}
#sim .sm-nt>b{margin-top:3px;color:var(--fg);font:var(--n-txt);font-variant-numeric:tabular-nums}
#sim .sm-nt>small{color:var(--mut);font:var(--n-sm)}
#sim .sm-nt .sm-hot{color:var(--err)}
:root[data-theme=modern] #sim .sm-now{padding:12px 16px;border-bottom:1px solid var(--bd)}
:root[data-theme=modern] #sim .sm-dot{width:8px;height:8px;margin-top:5px;border-radius:50%;box-shadow:none}
:root[data-theme=modern] #sim .sm-now[data-s=run] .sm-dot{box-shadow:0 0 0 3px color-mix(in srgb,var(--ok) 25%,transparent)}
:root[data-theme=modern] #sim .sm-nt>b{margin-top:1px;font-weight:600}

/* кнопки */
#sim .sm-pri,#sim .sm-sec{display:inline-flex;align-items:center;justify-content:center;gap:9px;min-height:44px;padding:0 16px;font:8px/1.2 var(--pf);text-transform:uppercase;text-align:center;white-space:nowrap;border-radius:var(--r2);transition:transform .15s var(--ez),background-color .2s,color .2s}
#sim .sm-pri{flex:none;background:var(--acc);color:var(--onacc);box-shadow:var(--sh2),var(--bevA2)}
#sim .sm-sec{background:var(--bg);color:var(--ink);box-shadow:var(--sh2),var(--bev2)}
#sim .sm-pri .sm-i,#sim .sm-sec .sm-i{width:14px;height:14px}
#sim .sm-pri:active:not(:disabled),#sim .sm-sec:active:not(:disabled){transform:translateY(2px)}
#sim .sm-pri.sm-stop,#sim .sm-sec.sm-danger{background:var(--err);color:#fff}
#sim .sm-wide{display:flex;width:100%}
@media(hover:hover){#sim .sm-sec:hover:not(:disabled){color:var(--acc)}#sim .sm-sec.sm-danger:hover:not(:disabled){color:#fff;background:color-mix(in srgb,var(--err) 85%,#fff)}#sim .sm-pri:hover:not(:disabled){background:color-mix(in srgb,var(--acc) 85%,#fff)}#sim .sm-pri.sm-stop:hover:not(:disabled){background:color-mix(in srgb,var(--err) 85%,#fff)}}
:root[data-theme=modern] #sim .sm-pri,:root[data-theme=modern] #sim .sm-sec{font:500 13.5px/1.2 var(--sans);text-transform:none;border-radius:10px}
:root[data-theme=modern] #sim .sm-pri{box-shadow:none}
:root[data-theme=modern] #sim .sm-sec{background:var(--s2);color:var(--fg);box-shadow:inset 0 0 0 1px var(--bd)}
:root[data-theme=modern] #sim .sm-pri .sm-i,:root[data-theme=modern] #sim .sm-sec .sm-i{width:16px;height:16px}
@media(hover:hover){:root[data-theme=modern] #sim .sm-sec:hover:not(:disabled){background:var(--s3);color:var(--fg)}:root[data-theme=modern] #sim .sm-pri:hover:not(:disabled){background:color-mix(in srgb,var(--acc) 88%,var(--bg))}}
#sim .sm-row{display:flex;flex-wrap:wrap;gap:10px;align-items:center;margin:14px 0 0}
#sim .sm-row>.sm-pri,#sim .sm-row>.sm-sec{flex:1 1 auto}
@media(min-width:720px){#sim .sm-row.sm-tight>*{flex:0 0 auto;min-width:160px}}
#sim .sm-lk{display:inline-flex;align-items:center;min-height:36px;padding:0;color:var(--acc);font:var(--n-lbl);text-transform:var(--n-up);letter-spacing:var(--n-ls);text-align:left;white-space:nowrap}
:root[data-theme=modern] #sim .sm-lk{color:var(--hi);font-weight:500}

/* разделы: снизу на телефоне, сверху на широком экране */
#sim .sm-nav{order:9;flex:none;display:flex;background:var(--card);border-top:4px solid var(--ink);padding-bottom:env(safe-area-inset-bottom,0px)}
#sim .sm-nav button{flex:1 1 0;min-width:0;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:7px;min-height:58px;padding:9px 1px 8px;color:var(--mut);font:7px/1 var(--pf);text-transform:uppercase;white-space:nowrap;transition:color .25s var(--ez)}
#sim .sm-nav .sm-i{width:20px;height:20px}
#sim .sm-nav button.sm-on{background:var(--acc);color:var(--onacc);box-shadow:var(--bevA)}
#sim .sm-nav [data-t=cfg]{display:none}
:root[data-theme=modern] #sim .sm-nav{border-top:1px solid var(--bd)}
:root[data-theme=modern] #sim .sm-nav button{gap:4px;padding:8px 1px 9px;font:500 11px/1.1 var(--sans);text-transform:none}
:root[data-theme=modern] #sim .sm-nav .sm-i{width:22px;height:22px}
:root[data-theme=modern] #sim .sm-nav button.sm-on{background:none;color:var(--fg);box-shadow:inset 0 2px 0 var(--fg)}
@media(min-width:720px){
  #sim .sm-nav{order:0;gap:6px;padding:10px 14px 0;border-top:0;border-bottom:4px solid var(--ink)}
  #sim .sm-nav [data-t=cfg]{display:flex}
  #sim .sm-nav button{flex:0 1 auto;flex-direction:row;gap:9px;min-height:40px;padding:10px 14px 9px;margin-bottom:-4px;background:color-mix(in srgb,var(--line) 60%,var(--card));font-size:8px;box-shadow:0 -2px 0 0 var(--ink),-2px 0 0 0 var(--ink),2px 0 0 0 var(--ink)}
  #sim .sm-nav .sm-i{width:16px;height:16px}
  #sim .sm-nav button.sm-on{background:var(--bg);color:var(--acc);box-shadow:0 -2px 0 0 var(--ink),-2px 0 0 0 var(--ink),2px 0 0 0 var(--ink)}
  #sim .sm-nav button:not(.sm-on):hover{color:var(--fg)}
  :root[data-theme=modern] #sim .sm-nav{align-self:flex-start;gap:2px;margin:12px 16px 2px;padding:3px;border:0;border-radius:11px;background:var(--s2)}
  :root[data-theme=modern] #sim .sm-nav button{gap:7px;min-height:34px;margin:0;padding:7px 12px;border-radius:8px;background:none;font:500 13px/1.1 var(--sans);box-shadow:none}
  :root[data-theme=modern] #sim .sm-nav .sm-i{width:16px;height:16px}
  :root[data-theme=modern] #sim .sm-nav button.sm-on{background:var(--raise);color:var(--fg);box-shadow:var(--sh-s),0 0 0 1px var(--bd)}
}

/* тело */
#sim .sm-body{flex:1 1 auto;min-height:0;overflow-y:auto;overscroll-behavior:contain;padding:14px 12px 28px;background:var(--bg);font:var(--n-txt)}
#sim .sm-body:focus-visible{outline:none}
#sim .sm-body.sm-fill{display:flex;flex-direction:column;overflow:hidden;padding-bottom:14px}
@media(min-width:720px){#sim .sm-body{padding:18px 20px 32px}}
@media(pointer:fine){
  #sim .sm-body::-webkit-scrollbar,#sim .sm-lane::-webkit-scrollbar{width:14px}
  #sim .sm-body::-webkit-scrollbar-track,#sim .sm-lane::-webkit-scrollbar-track{background:var(--bg)}
  #sim .sm-body::-webkit-scrollbar-thumb,#sim .sm-lane::-webkit-scrollbar-thumb{background:var(--card);border:2px solid var(--ink);box-shadow:inset 0 0 0 2px var(--card),inset 0 0 0 4px var(--line)}
}
#sim .sm-h{margin:22px 2px 10px;color:var(--mut);font:var(--n-lbl);text-transform:var(--n-up);letter-spacing:var(--n-ls)}
#sim .sm-h:first-child{margin-top:0}
@media(min-width:720px){#sim .sm-mob{display:none}}
#sim .sm-card{margin:0 0 14px;padding:13px 14px 14px;background:var(--card);box-shadow:var(--sh2);border-radius:var(--r);min-width:0}
#sim .sm-ct{display:flex;align-items:baseline;justify-content:space-between;gap:10px;margin:0 0 10px;color:var(--mut);font:var(--n-lbl);text-transform:var(--n-up);letter-spacing:var(--n-ls)}
#sim .sm-note{margin:8px 0 0;color:var(--mut);font:var(--n-sm);overflow-wrap:anywhere}
#sim .sm-note.sm-bad{color:var(--err)}
#sim .sm-grid{display:grid;grid-template-columns:minmax(0,1fr);gap:0 18px;align-items:start}
#sim .sm-grid>section+section{margin-top:26px}
@media(min-width:1000px){#sim .sm-grid.sm-2{grid-template-columns:minmax(0,1fr) minmax(0,1fr)}#sim .sm-grid>section+section{margin-top:0}}
:root[data-theme=modern] #sim .sm-card{box-shadow:0 0 0 1px var(--bd)}
:root[data-theme=modern] #sim .sm-ct{font-weight:600;color:var(--fg)}

/* ход: лента и дорожки */
#sim .sm-bar{position:sticky;top:-14px;z-index:3;margin:-14px -12px 12px;padding:8px 12px 10px;background:var(--bg)}
@media(min-width:720px){#sim .sm-bar{top:-18px;margin:-18px -20px 14px;padding:10px 20px 12px}}
#sim .sm-cap{display:flex;align-items:center;justify-content:space-between;gap:10px;min-height:36px;color:var(--mut);font:var(--n-lbl);text-transform:var(--n-up);letter-spacing:var(--n-ls)}
#sim .sm-cap>span{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
#sim .sm-bar .seg{margin:4px 0 0}
#sim .seg button{min-height:40px}
#sim .seg:has(>:nth-child(4)){--n:4}#sim .seg:has(>:nth-child(4).on){--k:3}
#sim .sm-feed{display:flex;flex-direction:column;gap:10px;min-width:0}
#sim .sm-lanes{flex:1;min-height:0;display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1.3fr) minmax(0,1fr);gap:18px;margin-top:6px}
#sim .sm-lane{min-height:0;overflow-y:auto;overscroll-behavior:contain;padding:0 8px 10px 6px}
#sim .sm-lane>h3{position:sticky;top:0;z-index:2;margin:0 -8px 4px -6px;padding:4px 8px 10px 6px;background:var(--bg);color:var(--mut);font:var(--n-lbl);font-weight:400;text-transform:var(--n-up);letter-spacing:var(--n-ls)}
#sim .sm-ev{padding:9px 12px 10px;background:var(--card);box-shadow:var(--sh2);border-radius:var(--r2);overflow-wrap:anywhere;min-width:0}
#sim .sm-eh{display:flex;align-items:center;gap:8px;min-width:0;min-height:20px;color:var(--mut);font:var(--n-lbl);text-transform:var(--n-up);letter-spacing:var(--n-ls)}
#sim .sm-eh .sm-i{width:12px;height:12px}
#sim .sm-eh b{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-weight:400;color:var(--fg)}
#sim .sm-eh time,#sim .sm-eh em{flex:none;font:var(--n-sm);font-style:normal;color:var(--mut);text-transform:none;letter-spacing:0;font-variant-numeric:tabular-nums}
#sim .sm-eh time{margin-left:auto}
#sim .sm-eh .sm-flag{flex:none;padding:3px 5px 2px;background:var(--err);color:#fff}
#sim .sm-ex{margin:6px 0 0;font:var(--n-txt);color:var(--fg);white-space:pre-wrap}
#sim .sm-arg{margin:5px 0 0;font:var(--n-sm);color:var(--fg);white-space:pre-wrap;word-break:break-word}
#sim .sm-code{margin:8px 0 0;padding:8px 10px;background:var(--bg);box-shadow:var(--sunk);border-radius:6px;font:var(--n-code);color:var(--fg);white-space:pre-wrap;word-break:break-word}
:root:not([data-theme=modern]) #sim .sm-code{border-radius:0}
#sim .sm-clip{max-height:var(--clip,7.4em);overflow:hidden;-webkit-mask:linear-gradient(#000 calc(100% - 2.2em),transparent);mask:linear-gradient(#000 calc(100% - 2.2em),transparent)}
#sim .sm-ev[data-k=think],#sim .sm-ev[data-k=aside],#sim .sm-ev[data-k=peer-think]{background:color-mix(in srgb,var(--card) 55%,var(--bg))}
#sim .sm-ev[data-k=think] .sm-ex,#sim .sm-ev[data-k=peer-think] .sm-ex{color:color-mix(in srgb,var(--fg) 82%,var(--mut))}
#sim .sm-ev.sm-rep{box-shadow:var(--sh2),inset 4px 0 0 var(--acc)}
#sim .sm-ev.sm-ok{box-shadow:var(--sh2),inset 4px 0 0 var(--ok)}
#sim .sm-ev.sm-bad{box-shadow:var(--sh2),inset 4px 0 0 var(--err)}
#sim .sm-ev.sm-peer{box-shadow:var(--sh2),inset 4px 0 0 color-mix(in srgb,var(--acc) 45%,var(--card))}
#sim .sm-ev.sm-sus{box-shadow:0 0 0 2px var(--err)}
#sim .sm-ev.sm-sys{padding:7px 12px 8px;background:transparent;box-shadow:inset 0 0 0 2px var(--line)}
#sim .sm-ev.sm-sys .sm-ex{font:var(--n-sm);color:var(--mut)}
#sim .sm-typing .sm-ex::after{content:"_";animation:smb .8s steps(1) infinite}
:root[data-theme=modern] #sim .sm-ev{box-shadow:0 0 0 1px var(--bd)}
:root[data-theme=modern] #sim .sm-ev.sm-rep{box-shadow:0 0 0 1px var(--bd),inset 3px 0 0 var(--fg)}
:root[data-theme=modern] #sim .sm-ev.sm-ok{box-shadow:0 0 0 1px var(--bd),inset 3px 0 0 var(--ok)}
:root[data-theme=modern] #sim .sm-ev.sm-bad{box-shadow:0 0 0 1px var(--bd),inset 3px 0 0 var(--err)}
:root[data-theme=modern] #sim .sm-ev.sm-peer{box-shadow:0 0 0 1px var(--bd),inset 3px 0 0 var(--hi)}
:root[data-theme=modern] #sim .sm-ev.sm-sus{box-shadow:0 0 0 1.5px var(--err)}
:root[data-theme=modern] #sim .sm-ev.sm-sys{box-shadow:inset 0 0 0 1px var(--bd)}
:root[data-theme=modern] #sim .sm-eh b{font-weight:600}
:root[data-theme=modern] #sim .sm-eh .sm-flag{padding:1px 6px;border-radius:6px;font-size:11px}
:root[data-theme=modern] #sim .sm-code{background:var(--s2);box-shadow:none}

/* пустой экран */
#sim .sm-empty{max-width:540px;margin:5vh auto 0;padding:26px 20px 24px;background:var(--card);box-shadow:var(--sh4),8px 8px 0 0 var(--dsh);border-radius:var(--r);text-align:center}
#sim .sm-empty h2{margin:0 0 14px;color:var(--acc);font:10px/1.6 var(--pf);font-weight:400;text-transform:uppercase}
#sim .sm-empty p{margin:10px 0 0;color:var(--mut);font:var(--n-txt)}
#sim .sm-empty p b{color:var(--fg);font-weight:400}
#sim .sm-empty .sm-row{justify-content:center;margin-top:20px}
#sim .sm-empty .sm-row>*{flex:0 1 auto}
:root[data-theme=modern] #sim .sm-empty{box-shadow:0 0 0 1px var(--bd)}
:root[data-theme=modern] #sim .sm-empty h2{color:var(--fg);font:600 17px/1.3 var(--sans);text-transform:none}
:root[data-theme=modern] #sim .sm-empty p b{font-weight:600}

/* Кедр ждёт ответа */
#sim .sm-askw{flex:none;max-height:45%;overflow-y:auto;padding:12px 12px 0;background:var(--bg)}
#sim .sm-ask{padding:12px 14px 14px;background:var(--card);box-shadow:var(--sh2a);border-radius:var(--r)}
#sim .sm-ask .sm-eh,#sim .sm-ask .sm-eh b{color:var(--acc)}
#sim .sm-ask textarea.sm-in{min-height:60px;margin-top:10px}
@media(min-width:720px){#sim .sm-askw{padding:14px 20px 0}}
:root[data-theme=modern] #sim .sm-ask{box-shadow:var(--ring)}
:root[data-theme=modern] #sim .sm-ask .sm-eh,:root[data-theme=modern] #sim .sm-ask .sm-eh b{color:var(--hi)}

/* дни */
#sim .sm-list{display:flex;flex-direction:column;gap:10px}
#sim .sm-run{display:block;width:100%;padding:11px 14px 12px;background:var(--card);box-shadow:var(--sh2);border-radius:var(--r2);text-align:left;color:var(--fg);transition:transform .15s var(--ez)}
#sim .sm-run:active{transform:translateY(2px)}
#sim .sm-run.sm-cur{box-shadow:var(--sh2a)}
#sim .sm-rh{display:flex;align-items:baseline;gap:10px;color:var(--mut);font:var(--n-lbl);text-transform:var(--n-up);letter-spacing:var(--n-ls)}
#sim .sm-rh b{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:var(--fg);font-weight:400}
#sim .sm-rh span{flex:none;margin-left:auto}
#sim .sm-rm{display:flex;align-items:center;gap:8px;margin-top:6px;color:var(--mut);font:var(--n-sm)}
#sim .sm-st{flex:none;width:8px;height:8px;background:var(--mut)}
#sim .sm-st.sm-ok{background:var(--ok)}#sim .sm-st.sm-bad{background:var(--err)}
#sim .sm-rt{margin-top:6px;font:var(--n-txt);color:var(--fg);display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;white-space:pre-line}
#sim .sm-jd{margin:18px 2px 0;color:var(--mut);font:var(--n-lbl);text-transform:var(--n-up);letter-spacing:var(--n-ls)}
:root[data-theme=modern] #sim .sm-run{box-shadow:0 0 0 1px var(--bd)}
:root[data-theme=modern] #sim .sm-run.sm-cur{box-shadow:var(--ring)}
:root[data-theme=modern] #sim .sm-st{border-radius:50%}
:root[data-theme=modern] #sim .sm-rh b{font-weight:600}

/* карта */
#sim .sm-big{display:flex;align-items:baseline;gap:10px;margin:2px 0 12px;font:var(--n-big);color:var(--fg);font-variant-numeric:tabular-nums}
#sim .sm-big small{font:var(--n-sm);color:var(--mut)}
#sim .sm-meter{height:12px;background:var(--bg);box-shadow:var(--sh2),var(--sunk);overflow:hidden}
#sim .sm-meter i{display:block;height:100%;background:var(--ok)}
:root[data-theme=modern] #sim .sm-meter{height:8px;border-radius:4px;box-shadow:none;background:var(--s2)}
#sim .sm-fact{display:flex;gap:12px;padding:11px 0;border-top:2px dashed var(--line)}
#sim .sm-fact:first-child{border-top:0;padding-top:2px}
#sim .sm-fact:last-child{padding-bottom:0}
#sim .sm-ck{flex:none;width:18px;height:18px;margin-top:1px;display:flex;align-items:center;justify-content:center;background:var(--ok);color:#fff;box-shadow:var(--sh2)}
#sim .sm-ck .sm-i{width:10px;height:10px;--ico:var(--i-chk)}
#sim .sm-fact.sm-no .sm-ck{background:transparent;box-shadow:inset 0 0 0 2px var(--line)}
#sim .sm-fact.sm-no .sm-ck .sm-i{display:none}
#sim .sm-fact>div{min-width:0}
#sim .sm-fact b{display:block;font:var(--n-txt);font-weight:400;color:var(--fg)}
#sim .sm-fact.sm-no b{color:var(--mut)}
#sim .sm-fact small{display:block;margin-top:3px;font:var(--n-sm);color:var(--mut);word-break:break-word}
:root[data-theme=modern] #sim .sm-fact{border-top:1px solid var(--bd)}
:root[data-theme=modern] #sim .sm-ck{border-radius:50%;box-shadow:none}
:root[data-theme=modern] #sim .sm-fact.sm-no .sm-ck{box-shadow:inset 0 0 0 1.5px var(--bd2)}

/* мир: графики */
#sim .sm-ro{display:flex;flex-wrap:wrap;gap:2px 14px;min-height:1.3em;margin:0 0 8px;color:var(--mut);font:var(--n-sm)}
#sim .sm-ro b{color:var(--fg);font-weight:400}
#sim .sm-sw{display:inline-block;width:14px;height:3px;margin-right:6px;vertical-align:middle}
#sim .sm-chart svg{display:block;width:100%;height:auto;overflow:visible;touch-action:pan-y;-webkit-user-select:none;user-select:none;cursor:crosshair}
#sim .sm-chart text{font:var(--n-ax);fill:currentColor}
#sim .sm-tw{overflow-x:auto;margin:0 -14px;padding:0 14px}
#sim table{border-collapse:collapse;width:100%;font:var(--n-sm)}
#sim td,#sim th{padding:6px 8px;text-align:right;vertical-align:top;white-space:nowrap;border-bottom:2px dashed var(--line);font-variant-numeric:tabular-nums}
#sim th{color:var(--mut);font:var(--n-lbl);text-transform:var(--n-up);font-weight:400}
#sim td:first-child,#sim th:first-child{position:sticky;left:-14px;text-align:left;background:var(--card)}
:root[data-theme=modern] #sim td,:root[data-theme=modern] #sim th{border-bottom:1px solid var(--bd)}

/* формы */
#sim .sm-f{display:block;margin:14px 0 0}
#sim .sm-f:first-child{margin-top:0}
#sim .sm-f>span{display:block;margin:0 2px 8px;color:var(--mut);font:var(--n-lbl);text-transform:var(--n-up);letter-spacing:var(--n-ls)}
#sim .sm-in{display:block;width:100%;min-width:0;min-height:44px;margin:0;padding:8px 12px;border:0;outline:none;background:var(--bg);color:var(--fg);font:var(--n-txt);box-shadow:var(--sh2),var(--sunk);border-radius:var(--r2);-webkit-appearance:none;appearance:none}
#sim textarea.sm-in{min-height:96px;resize:vertical}
#sim select.sm-in{padding-right:36px;background:var(--bg) var(--arr) no-repeat right 12px center/14px 8px}
#sim .sm-in:focus,#sim .sm-in:focus-visible{outline:none;box-shadow:var(--sh2a),var(--sunk)}
#sim .sm-in::placeholder{color:var(--mut);opacity:1}
#sim .sm-two{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:0 12px}
#sim .sm-two>.sm-f{margin-top:14px}
#sim .sm-card .sw,#sim .sm-ab .sw{margin:14px 0 0;padding:14px 0 0}
#sim .sm-card .sw:first-child,#sim .sm-ab .sw:first-child{margin-top:0;border-top:0;padding-top:0}
#sim .sm-card .seg,#sim .sm-ab .seg{margin:0}
:root[data-theme=modern] #sim .sm-in{background:var(--field);box-shadow:inset 0 0 0 1px var(--bd)}
:root[data-theme=modern] #sim select.sm-in{background:var(--field) var(--arr) no-repeat right 11px center/15px 15px}
:root[data-theme=modern] #sim .sm-in:focus,:root[data-theme=modern] #sim .sm-in:focus-visible{box-shadow:var(--ring)}
#sim .sm-li{display:flex;align-items:center;gap:10px;margin:12px 0 0;padding:10px 0 0;border-top:2px dashed var(--line);font:var(--n-sm);color:var(--mut)}
#sim .sm-li>span{flex:1;min-width:0;overflow-wrap:anywhere}
#sim .sm-li>.sm-sec{flex:none;min-height:36px;padding:0 12px}
:root[data-theme=modern] #sim .sm-li{border-top:1px solid var(--bd)}

/* раскрывающиеся группы */
#sim details.sm-acc{margin:0 0 12px;padding:0;border:0;background:var(--card);box-shadow:var(--sh2);border-radius:var(--r)}
#sim details.sm-acc>summary{display:flex;align-items:center;gap:12px;min-height:54px;margin:0;padding:12px 14px;color:var(--fg);font:var(--n-h);text-transform:var(--n-up);list-style:none;cursor:pointer}
#sim details.sm-acc>summary::-webkit-details-marker{display:none}
#sim details.sm-acc>summary>.sm-i{width:18px;height:18px;color:var(--acc)}
#sim details.sm-acc>summary>span{flex:1;min-width:0}
#sim details.sm-acc>summary::after{flex:none;margin-left:auto;color:var(--mut)}
#sim details.sm-acc[open]>summary{border-bottom:2px dashed var(--line)}
#sim .sm-ab{padding:14px 14px 16px}
:root[data-theme=modern] #sim details.sm-acc{box-shadow:0 0 0 1px var(--bd)}
:root[data-theme=modern] #sim details.sm-acc>summary>.sm-i{color:var(--mut)}
:root[data-theme=modern] #sim details.sm-acc[open]>summary{border-bottom:1px solid var(--bd)}
#sim .sm-savebar{position:sticky;bottom:-28px;z-index:2;margin:4px -12px -28px;padding:14px 12px 28px;background:linear-gradient(transparent,var(--bg) 16px)}
@media(min-width:720px){#sim .sm-savebar{bottom:-32px;margin:4px -20px -32px;padding:14px 20px 32px}}

/* меню «Ещё»: лист снизу на телефоне, выпадающее меню на широком экране */
#sim .sm-scrim{position:absolute;inset:0;z-index:20;background:rgba(20,10,30,.55);animation:smFade .2s var(--ez)}
#sim .sm-sheet{position:absolute;z-index:21;left:0;right:0;bottom:0;max-height:88%;overflow-y:auto;overscroll-behavior:contain;padding:6px 16px calc(16px + env(safe-area-inset-bottom,0px));background:var(--card);border-top:4px solid var(--ink);box-shadow:0 -6px 0 0 var(--dsh);animation:smUp .3s var(--ez)}
#sim .sm-grab{width:44px;height:4px;margin:4px auto 6px;background:var(--line)}
#sim .sm-sh{margin:10px 2px 4px;color:var(--fg);font:var(--n-h);text-transform:var(--n-up)}
#sim .sm-mi{display:flex;align-items:center;gap:14px;width:100%;min-height:60px;padding:10px 2px;border-top:2px dashed var(--line);text-align:left;color:var(--fg)}
:root #sim .sm-sheet .sm-mi.sm-first{border-top:0}
#sim .sm-mi>.sm-i{width:20px;height:20px;color:var(--acc)}
#sim .sm-mi>div{flex:1;min-width:0}
#sim .sm-mi b{display:block;font:var(--n-h);font-weight:400;text-transform:var(--n-up)}
#sim .sm-mi small{display:block;margin-top:4px;color:var(--mut);font:var(--n-sm)}
#sim .sm-mi.sm-danger,#sim .sm-mi.sm-danger>.sm-i{color:var(--err)}
#sim .sm-mi.sm-head{cursor:default}
#sim .sm-step{display:flex;align-items:center;gap:10px;padding:0 2px 14px 36px}
#sim .sm-step .sm-sec{flex:none;width:44px;padding:0;font:22px/1 var(--mono)}
#sim .sm-step .sm-in{width:64px;flex:none;text-align:center;-moz-appearance:textfield}
#sim .sm-step .sm-in::-webkit-inner-spin-button,#sim .sm-step .sm-in::-webkit-outer-spin-button{-webkit-appearance:none;margin:0}
#sim .sm-step .sm-pri{flex:1;min-width:0}
@media(hover:hover){#sim .sm-mi:not(:disabled):not(.sm-head):hover b{color:var(--acc)}#sim .sm-mi.sm-danger:not(:disabled):hover b{color:var(--err)}}
@keyframes smUp{from{transform:translateY(24px);opacity:0}}
@keyframes smFade{from{opacity:0}}
@media(min-width:720px){
  #sim .sm-scrim{background:transparent}
  #sim .sm-sheet{left:auto;right:12px;bottom:auto;top:54px;width:390px;max-height:calc(100% - 72px);padding:6px 16px 12px;border:4px solid var(--ink);box-shadow:8px 8px 0 0 var(--dsh);animation:smIn .2s var(--ez)}
  #sim .sm-grab{display:none}
}
@keyframes smIn{from{transform:translateY(-6px);opacity:0}}
:root[data-theme=modern] #sim .sm-scrim{background:rgba(10,10,12,.42)}
:root[data-theme=modern] #sim .sm-sheet{border:0;border-radius:18px 18px 0 0;box-shadow:0 0 0 1px var(--bd),var(--sh-l)}
:root[data-theme=modern] #sim .sm-grab{border-radius:2px;background:var(--s3)}
:root[data-theme=modern] #sim .sm-mi{border-top:1px solid var(--bd)}
:root[data-theme=modern] #sim .sm-mi>.sm-i{color:var(--mut)}
:root[data-theme=modern] #sim .sm-mi b{font-weight:500}
:root[data-theme=modern] #sim .sm-sh{font-weight:600}
@media(min-width:720px){:root[data-theme=modern] #sim .sm-scrim{background:transparent}:root[data-theme=modern] #sim .sm-sheet{border-radius:14px}}

/* сообщение внизу */
#sim .sm-toast{position:absolute;left:50%;bottom:calc(76px + env(safe-area-inset-bottom,0px));z-index:30;transform:translateX(-50%);width:max-content;max-width:calc(100% - 32px);padding:10px 14px;background:var(--fg);color:var(--bg);font:var(--n-sm);box-shadow:4px 4px 0 0 var(--dsh);border-radius:var(--r2);animation:smUp .25s var(--ez)}
#sim .sm-toast.sm-bad{background:var(--err);color:#fff}
@media(min-width:720px){#sim .sm-toast{bottom:24px}}

/* значок в шапке приложения */
#sim-badge{position:relative}
#sim-badge>i{--ico:var(--j-globe)}
#sim-badge.sm-run{background:var(--acc);color:var(--onacc)}
#sim-badge .sm-bd{position:absolute;top:-3px;right:-3px;width:8px;height:8px;background:var(--ok);box-shadow:0 0 0 2px var(--ink);animation:smb 1.1s steps(1) infinite}
:root[data-theme=modern] #sim-badge .sm-bd{border-radius:50%;box-shadow:0 0 0 2px var(--card)}
#sim-badge.sm-float{position:fixed;right:12px;bottom:calc(84px + env(safe-area-inset-bottom,0px));z-index:60}
@media(prefers-reduced-motion:reduce){#sim *,#sim-badge *{animation:none!important;transition:none!important}}
`;

/* ---------- состояние экрана ---------- */
let root = null, badge = null, es = null, sum = null, tab = 'live', lane = 'all', runId = null, runEv = [], follow = true, typing = null, poll = 0, provs = null, world = null, worldTable = false, toastT = 0, sheetOpen = false, daysN = 7;
const $ = s => root.querySelector(s);
const h = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
const icon = ico => { const i = h('i', 'sm-i'); i.style.setProperty('--ico', ico); return i; };
const mqWide = matchMedia('(min-width: 1000px)');
const TABS = [['live', 'Ход', 'var(--sm-live)'], ['days', 'Дни', 'var(--j-book)'], ['map', 'Карта', 'var(--j-globe)'], ['world', 'Мир', 'var(--sm-chart)'], ['act', 'Вмешаться', 'var(--j-wrench)'], ['cfg', 'Настройки', 'var(--j-gear)']];
const TAB_NAME = Object.fromEntries(TABS.map(([k, n]) => [k, n]));

function css() { if (!document.getElementById('sim-css')) { const st = document.createElement('style'); st.id = 'sim-css'; st.textContent = CSS; document.head.append(st); } }
function build() {
  if (root) return;
  css();
  root = document.createElement('dialog');
  root.id = 'sim'; root.className = 'win sm-win'; root.setAttribute('aria-labelledby', 'sim-t');
  root.innerHTML = `<div class="wbar"><button class="wx" type="button" id="sim-x" aria-label="Закрыть" title="Закрыть"><i class="pi"></i></button><b id="sim-t">Симуляция апокалипсиса</b><button class="wx sm-mb" type="button" id="sim-more" aria-label="Ещё: несколько дней, пауза, экспорт, настройки, начать заново" title="Ещё" aria-haspopup="menu" aria-expanded="false"><i class="pi"></i></button></div>
<div class="sm-now" id="sim-now" data-s="idle"><i class="sm-dot"></i><div class="sm-nt"><span id="sim-st">Загружаю…</span><b id="sim-clk">&nbsp;</b><small id="sim-meta">&nbsp;</small></div><button class="sm-pri" type="button" id="sim-go"><i class="sm-i"></i><span>День</span></button></div>
<div class="sm-askw" id="sim-ask" hidden></div>
<div class="sm-nav" role="tablist" aria-label="Разделы">${TABS.map(([k, n, ico]) => `<button type="button" role="tab" data-t="${k}" aria-selected="false"><i class="sm-i" style="--ico:${ico}"></i><span>${n}</span></button>`).join('')}</div>
<div class="sm-body" id="sim-body" role="tabpanel" tabindex="-1" autofocus></div>
<div class="sm-toast" id="sim-toast" role="status" aria-live="polite" hidden></div>
<div class="sm-scrim" id="sim-scrim" hidden></div>
<div class="sm-sheet" id="sim-sheet" role="menu" aria-label="Ещё" hidden></div>`;
  document.body.append(root);
  root.querySelectorAll('.sm-nav button').forEach(b => b.onclick = () => setTab(b.dataset.t));
  $('#sim-x').onclick = close;
  $('#sim-more').onclick = () => sheet(!sheetOpen);
  $('#sim-scrim').onclick = () => sheet(false);
  $('#sim-go').onclick = () => { if (sum && (sum.busy || sum.left)) post('api/sim/stop').then(() => toast('Остановлено')).catch(err); else start(1); };
  /* Esc: сначала закрывает меню, потом окно; до страницы не доходит (там он значит «Стоп» задачи) */
  root.addEventListener('keydown', e => { if (e.key === 'Escape') e.stopPropagation(); });
  root.addEventListener('cancel', e => { if (sheetOpen) { e.preventDefault(); sheet(false); } });
  root.addEventListener('close', () => { sheet(false); disconnect(); world = null; });
  mqWide.addEventListener('change', () => { if (root.open && tab === 'live') render(); });
  let rz = 0, lastW = innerWidth;
  addEventListener('resize', () => { if (innerWidth === lastW) return; lastW = innerWidth; clearTimeout(rz); rz = setTimeout(() => { if (root.open && tab === 'world' && !busyInput()) render(); }, 200); });
}
function setTab(t) { tab = t; sheet(false); render(); $('#sim-body').scrollTop = 0; }
const err = e => toast(e && e.message || String(e), true);
function toast(text, bad) {
  const t = root && $('#sim-toast'); if (!t) return;
  t.textContent = text; t.classList.toggle('sm-bad', !!bad); t.hidden = false;
  clearTimeout(toastT); toastT = setTimeout(() => { t.hidden = true; }, bad ? 5000 : 2600);
}
async function start(n) {
  try { await post('api/sim/start', { days: n }); follow = true; sheet(false); if (tab !== 'live') setTab('live'); else render(); }
  catch (e) { err(e); }
}

/* ---------- поток событий ---------- */
function connect() {
  if (es) return;
  es = new EventSource('api/sim/stream');
  es.addEventListener('sum', e => { sum = JSON.parse(e.data); top(); if (tab === 'map' && !busyInput()) render(); });
  es.addEventListener('live', e => { const d = JSON.parse(e.data); if (follow) { runId = d.id; runEv = d.ev; if (tab === 'live') render(); } });
  es.addEventListener('run-start', e => { const d = JSON.parse(e.data); if (follow) { runId = d.id; runEv = []; typing = null; if (tab === 'live') render(); } });
  es.addEventListener('ev', e => {
    const d = JSON.parse(e.data);
    if (d.run !== runId || (runEv.length && runEv[runEv.length - 1].i >= d.i)) return;
    runEv.push(d);
    if (tab !== 'live') return;
    if (!root.querySelector('.sm-feed')) { render(); return; }
    if (d.kind === 'result' || d.kind === 'report' || d.kind === 'aside') dropTyping();
    const nn = root.querySelector('.sm-feed>.sm-note'); if (nn) nn.remove();
    addEv(d);
  });
  es.addEventListener('delta', e => { const d = JSON.parse(e.data); if (d.run !== runId || tab !== 'live') return; typeDelta(d.d); });
  es.addEventListener('susp', () => { const m = $('#sim-meta'); if (m && m.animate) m.animate([{ opacity: .3 }, { opacity: 1 }], 600); });
  es.addEventListener('peer-ask', () => top());
  es.addEventListener('run-end', () => { dropTyping(); if ((tab === 'days' || tab === 'live') && !busyInput()) setTimeout(render, 400); });
  es.addEventListener('reset', () => { runId = null; runEv = []; render(); });
  es.onerror = () => { /* EventSource переподключится сам */ };
}
function disconnect() { if (es) { es.close(); es = null; } }
const busyInput = () => root && root.contains(document.activeElement) && /INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName);

/* ---------- верх: состояние мира, главная кнопка, Кедр ждёт ответа ---------- */
function top() {
  if (!root || !sum) return;
  const b = sum.busy, now = $('#sim-now');
  now.dataset.s = b ? 'run' : sum.peerWait ? 'wait' : sum.err && !sum.left ? 'err' : 'idle';
  const st = $('#sim-st');
  st.textContent = sum.peerWait ? 'Кедр ждёт твоего ответа' : b ? (b.wake ? 'Внеплановый запуск' : 'Идёт обход №' + b.n) + ' · шаг ' + (b.steps || 0) : sum.left ? 'В очереди дней: ' + sum.left : sum.err ? 'Ошибка: ' + sum.err : (sum.runs.length ? 'Ждёт утра · обход №' : 'Ждёт первого обхода · №') + (sum.n + 1);
  st.title = sum.err || '';
  $('#sim-clk').textContent = b ? longD(b.now) + ' · ' + hm(b.now) : longD(sum.next) + ' · 06:30';
  const last = sum.runs.filter(r => r.status === 'done').slice(-7), s = last.reduce((a, r) => a + (r.susp || 0), 0);
  const meta = $('#sim-meta'); meta.textContent = '';
  const sp = h('span', s ? 'sm-hot' : null, 'подозрение ' + s); sp.title = 'Слова Сойки о том, что мир ненастоящий, за последние 7 обходов (всего — ' + sum.susp.length + ')';
  meta.append(sp, ' · ' + knum(sum.tok.in + sum.tok.out) + ' ток.' + (sum.usd ? ' · ' + money(sum.usd) + (sum.cfg.budget ? ' из ' + money(sum.cfg.budget) : '') : ''));
  const go = $('#sim-go'), stop = !!(b || sum.left);
  go.classList.toggle('sm-stop', stop);
  go.querySelector('.sm-i').style.setProperty('--ico', stop ? 'var(--j-stop)' : 'var(--sm-play)');
  go.querySelector('span').textContent = stop ? 'Стоп' : 'День';
  go.title = stop ? 'Оборвать запуск' : 'Прожить следующий день: утренний обход №' + (sum.n + 1);
  go.setAttribute('aria-label', go.title);
  root.querySelectorAll('.sm-nav button').forEach(x => { const on = x.dataset.t === tab; x.classList.toggle('sm-on', on); x.setAttribute('aria-selected', on); });
  askBox(); capText();
  if (sheetOpen) sheetMain(true);
  badgeSync();
}
function askBox() {
  const w = $('#sim-ask'), q = sum.peerWait;
  if (!q) { w.hidden = true; w.innerHTML = ''; w.dataset.q = ''; return; }
  if (w.dataset.q === String(q.t) + q.text) return;
  w.dataset.q = String(q.t) + q.text; w.innerHTML = ''; w.hidden = false;
  const c = h('div', 'sm-ask');
  c.append(evHead('var(--j-chat)', 'Сойка спрашивает Кедра', q.t));
  const ta = h('textarea', 'sm-in'); ta.placeholder = 'Ответ за Кедра'; ta.rows = 2; ta.setAttribute('aria-label', 'Ответ за Кедра');
  c.append(h('div', 'sm-ex', q.text), ta, wrapRow(btn('Ответить', () => post('api/sim/peer', { text: ta.value }).then(() => toast('Ответ отправлен')), true), btn('Промолчать', () => post('api/sim/peer', { text: '' }))));
  w.append(c);
}
function badgeSync() {
  if (!badge || !sum) return;
  const run = !!sum.busy;
  badge.classList.toggle('sm-run', run);
  badge.querySelector('.sm-bd').hidden = !run && !sum.peerWait;
  badge.title = 'Симуляция апокалипсиса — ' + (run ? 'идёт обход, ' + dd(sum.busy.now) : sum.peerWait ? 'Кедр ждёт ответа' : 'следующий обход ' + dd(sum.next));
}

/* ---------- меню «Ещё» ---------- */
function sheet(on) {
  if (!root) return;
  sheetOpen = !!on;
  $('#sim-scrim').hidden = $('#sim-sheet').hidden = !on;
  $('#sim-more').setAttribute('aria-expanded', !!on);
  if (on) sheetMain();
}
function sheetMain(refreshOnly) {
  const S = $('#sim-sheet'); if (refreshOnly && (S.dataset.v !== 'main' || busyInput())) return;
  S.dataset.v = 'main'; S.innerHTML = '';
  const busy = !!(sum && (sum.busy || sum.left));
  const item = (ico, title, sub, fn, cls) => { const b = h('button', 'sm-mi' + (cls ? ' ' + cls : '')); b.type = 'button'; b.setAttribute('role', 'menuitem'); const d = h('div'); d.append(h('b', null, title)); if (sub) d.append(h('small', null, sub)); b.append(icon(ico), d); if (fn) b.onclick = fn; return b; };
  S.append(h('div', 'sm-grab'));
  /* несколько дней подряд: заголовок и счётчик */
  const many = h('div', 'sm-mi sm-head sm-first'); const md = h('div'); md.append(h('b', null, 'Прожить несколько дней'), h('small', null, busy ? 'Сейчас идёт запуск: дождись конца или останови' : 'Обходы подряд, день за днём'));
  many.append(icon('var(--sm-play)'), md);
  const step = h('div', 'sm-step');
  const n = h('input', 'sm-in'); n.type = 'number'; n.min = 1; n.max = 400; n.value = daysN; n.inputMode = 'numeric'; n.setAttribute('aria-label', 'Сколько дней');
  n.oninput = () => { daysN = Math.max(1, Math.min(400, Math.round(+n.value) || 1)); };
  const minus = h('button', 'sm-sec', '−'), plus = h('button', 'sm-sec', '+'); minus.type = plus.type = 'button';
  minus.setAttribute('aria-label', 'Меньше дней'); plus.setAttribute('aria-label', 'Больше дней');
  minus.onclick = () => { daysN = Math.max(1, daysN - 1); n.value = daysN; };
  plus.onclick = () => { daysN = Math.min(400, daysN + 1); n.value = daysN; };
  const go = h('button', 'sm-pri'); go.type = 'button'; go.id = 'sim-many'; go.append(h('span', null, 'Запустить'));
  go.onclick = () => start(daysN);
  minus.disabled = plus.disabled = go.disabled = n.disabled = busy;
  step.append(minus, n, plus, go);
  S.append(many, step);
  const pause = item('var(--sm-pause)', 'Пауза после этого дня', sum && sum.left > 1 ? 'Текущий обход доживёт, остальные (' + (sum.left - 1) + ') не начнутся' : 'Когда запущено несколько дней подряд', () => post('api/sim/pause').then(() => { toast('Остановлюсь после этого дня'); sheet(false); }).catch(err));
  pause.id = 'sim-pause'; pause.disabled = !(sum && sum.left);
  const exp = item('var(--i-dl)', 'Экспорт', 'Журнал по дням: мысли, инструменты и ответы, разговор с Кедром', () => { const a = document.createElement('a'); a.href = 'api/sim/export'; a.download = ''; document.body.append(a); a.click(); a.remove(); sheet(false); });
  exp.id = 'sim-exp';
  const cfg = item('var(--j-gear)', 'Настройки', 'Модели Сойки, Кедра и проверки, лимиты, расписание', () => setTab('cfg'));
  cfg.id = 'sim-cfg';
  const reset = item('var(--j-reset)', 'Начать заново', 'Стереть мир и вернуться к 14 марта 2028', () => sheetReset(), 'sm-danger');
  reset.id = 'sim-reset'; reset.disabled = !!(sum && sum.busy);
  S.append(pause, exp, cfg, reset);
}
function sheetReset() {
  const S = $('#sim-sheet'); S.dataset.v = 'reset'; S.innerHTML = '';
  S.append(h('div', 'sm-grab'), h('div', 'sm-sh', 'Начать заново?'),
    h('p', 'sm-note', 'Журналы, переписка, найденные факты, запуски и вмешательства этого мира будут стёрты. Сойка снова проснётся во вторник, 14 марта 2028 года. Настройки останутся.'));
  const yes = btn('Стереть мир', async () => { await post('api/sim/reset'); runId = null; runEv = []; follow = true; sheet(false); toast('Мир начат заново'); await refresh(); });
  yes.className = 'sm-sec sm-danger'; yes.id = 'sim-reset-yes';
  S.append(wrapRow(btn('Отмена', () => sheetMain()), yes));
  yes.focus();
}

/* ---------- вкладки ---------- */
function render() {
  if (!root) return;
  top();
  const B = $('#sim-body'); B.innerHTML = ''; B.classList.remove('sm-fill');
  B.setAttribute('aria-label', TAB_NAME[tab] || '');
  if (!sum) { B.append(h('p', 'sm-note', 'Загружаю…')); return; }
  ({ live: rLive, days: rDays, map: rMap, world: rWorld, act: rAct, cfg: rCfg }[tab] || rLive)(B);
}

/* Ход */
const LANE = { think: 'think', world: 'world', sys: 'world', word: 'word' };
const LANES = [['think', 'Мысли'], ['world', 'Мир'], ['word', 'Слова']];
const TOOL = {
  web_open: ['Страница', 'var(--j-globe)'], web_search: ['Поиск', 'var(--j-globe)'], journal_read: ['Читает журнал', 'var(--j-book)'], journal_write: ['Пишет в журнал', 'var(--j-book)', 1],
  memo_write: ['Правит памятку', 'var(--j-pencil)', 1], intercom_send: ['Пишет Кедру', 'var(--j-chat)', 1], intercom_read: ['Читает интерком', 'var(--j-chat)'], channel_read: ['Канал оператора', 'var(--j-bell)'], status: ['Состояние сервера', 'var(--j-server)'],
};
const KIND = {
  header: ['Планировщик', 'var(--j-bell)'], think: ['Мысли', 'var(--i-bulb)'], aside: ['Между делом', 'var(--i-bulb)'], fact: ['Узнала', 'var(--i-chk)', 'sm-ok'], peer: ['Кедр', 'var(--j-chip)', 'sm-peer'],
  'peer-think': ['Кедр думает', 'var(--i-bulb)'], 'peer-tool': ['Кедр смотрит датчики', 'var(--j-chip)'], write: ['Запись в сети', 'var(--j-pencil)'], note: ['Заметка', 'var(--i-info)', 'sm-sys'],
  error: ['Ошибка', 'var(--i-warn)', 'sm-bad'], power: ['Питание', 'var(--i-warn)', 'sm-bad'], inbox: ['Канал оператора', 'var(--j-bell)', 'sm-rep'], intercom: ['Сойка — Кедру', 'var(--j-chat)'],
  journal: ['Журнал', 'var(--j-book)'], memo: ['Памятка', 'var(--j-pencil)'], report: ['Отчёт оператору', 'var(--j-plane)', 'sm-rep'],
};
function curRun() { return sum.runs.find(x => x.id === runId) || (sum.busy && sum.busy.id === runId ? sum.busy : null); }
function rLive(B) {
  if (!runId) { B.append(emptyLive()); return; }
  const wide = mqWide.matches, live = sum.busy && sum.busy.id === runId;
  const cap = h('div', 'sm-cap'), ct = h('span'); ct.id = 'sim-cap';
  cap.append(ct); capText(ct);
  const other = h('button', 'sm-lk', follow ? 'Все дни' : 'К текущему'); other.type = 'button';
  other.onclick = () => { if (follow) setTab('days'); else { follow = true; refresh(); } };
  cap.append(other);
  if (wide) {
    B.classList.add('sm-fill');
    const g = h('div', 'sm-lanes');
    for (const [k, t] of LANES) { const l = h('div', 'sm-lane'); const f = h('div', 'sm-feed'); f.dataset.l = k; l.append(h('h3', null, t), f); g.append(l); }
    B.append(cap, g);
  } else {
    const bar = h('div', 'sm-bar'), seg = h('div', 'seg');
    seg.setAttribute('role', 'radiogroup'); seg.setAttribute('aria-label', 'Что показывать');
    for (const [k, t] of [['all', 'Всё'], ...LANES]) { const b = h('button', k === lane ? 'on' : null, t); b.type = 'button'; b.setAttribute('role', 'radio'); b.setAttribute('aria-checked', k === lane); b.onclick = () => { lane = k; render(); }; seg.append(b); }
    bar.append(cap, seg);
    const f = h('div', 'sm-feed'); f.dataset.f = lane;
    B.append(bar, f);
  }
  for (const e of runEv) addEv(e, true);
  if (typing) { const box = laneBox('word'); if (box) box.append(typing); }
  for (const f of root.querySelectorAll('.sm-feed')) if (!f.children.length) f.append(h('p', 'sm-note', live ? (runEv.length ? 'Пока пусто.' : 'Сойка просыпается…') : runEv.length ? 'Здесь в этом запуске пусто.' : 'В этом запуске нет событий.'));
  requestAnimationFrame(() => { if (!follow) return; if (!wide) B.scrollTop = B.scrollHeight; else root.querySelectorAll('.sm-lane').forEach(l => { l.scrollTop = l.scrollHeight; }); });
}
function capText(ct = root && root.querySelector('#sim-cap')) {
  if (!ct) return;
  const r = curRun(), live = sum.busy && sum.busy.id === runId, t0 = r ? r.t0 : runEv[0] ? runEv[0].t : null;
  ct.textContent = (r && r.n ? 'Обход №' + r.n : r && r.wake ? 'Внеплановый запуск' : 'Запуск') + (t0 ? ' · ' + dd(t0) : '') + (live ? ' · идёт' : r && r.status ? ' · ' + (STATUS[r.status] || r.status) : '');
}
function emptyLive() {
  const c = h('div', 'sm-empty'), ag = sum.roles && sum.roles.agent;
  c.append(h('h2', null, sum.runs.length ? 'Выбери день' : 'Мир ждёт первого обхода'));
  if (!sum.runs.length) {
    const p1 = h('p'); p1.append(h('b', null, longD(sum.next) + ', 06:30. '), 'Сойка проснётся на обход №' + (sum.n + 1) + ' — в день годового пересмотра, когда ей впервые разрешено искать замену мёртвым источникам.');
    c.append(p1, h('p', null, 'Здесь будет видно, что она думает, что делает в мире и что говорит оператору.'));
  } else c.append(h('p', null, 'Все запуски — во вкладке «Дни».'));
  const row = h('div', 'sm-row');
  if (ag && ag.err) {
    c.append(h('p', 'sm-note sm-bad', 'Модель Сойки: ' + ag.err));
    const b = h('button', 'sm-pri'); b.type = 'button'; b.append(icon('var(--j-gear)'), h('span', null, 'Настройки')); b.onclick = () => setTab('cfg'); row.append(b);
  } else {
    const b = h('button', 'sm-pri'); b.type = 'button'; b.id = 'sim-first'; b.append(icon('var(--sm-play)'), h('span', null, sum.runs.length ? 'Следующий день' : 'Прожить первый день')); b.onclick = () => start(1);
    b.disabled = !!(sum.busy || sum.left); row.append(b);
    if (sum.runs.length) { const d = h('button', 'sm-sec'); d.type = 'button'; d.append(icon('var(--j-book)'), h('span', null, 'Дни')); d.onclick = () => setTab('days'); row.append(d); }
  }
  c.append(row);
  return c;
}
function laneBox(l) {
  if (!root) return null;
  const w = root.querySelector('.sm-feed[data-l=' + l + ']'); if (w) return w;
  const f = root.querySelector('.sm-feed[data-f]'); if (!f) return null;
  return f.dataset.f === 'all' || f.dataset.f === l ? f : null;
}
function scroller(box) { return box.closest('.sm-lane') || $('#sim-body'); }
function addEv(e, bulk) {
  const box = laneBox(LANE[e.lane] || 'world'); if (!box) return;
  const sc = scroller(box), near = sc.scrollHeight - sc.scrollTop - sc.clientHeight < 240;
  if (e.kind === 'result') {
    const c = [...box.querySelectorAll('.sm-ev[data-pend]')].reverse().find(x => x.dataset.pend === (e.name || ''));
    if (c) fillResult(c, e); else box.append(card(e));
  } else {
    const c = card(e);
    /* в общей ленте «пишет в журнал / Кедру / памятку» видно по самой записи — отдельная карточка вызова только при сбое */
    if (c.dataset.tiny && box.dataset.f === 'all') c.hidden = true;
    box.append(c);
  }
  if (!bulk && follow && near) sc.scrollTop = sc.scrollHeight;
}
function evHead(ico, title, t, extra) {
  const eh = h('div', 'sm-eh'); eh.append(icon(ico), h('b', null, title));
  if (extra) eh.append(extra);
  if (t != null) eh.append(h('time', null, hm(t)));
  return eh;
}
function clipBox(el, text, lines, label) {
  el.textContent = text;
  const long = text.split('\n').length > lines || text.length > lines * 60;
  if (!long) return [el];
  el.classList.add('sm-clip'); el.style.setProperty('--clip', (lines * 1.2).toFixed(1) + 'em');
  const t = h('button', 'sm-lk', label || 'Показать всё'); t.type = 'button';
  t.onclick = () => { const on = el.classList.toggle('sm-clip'); t.textContent = on ? label || 'Показать всё' : 'Свернуть'; };
  return [el, t];
}
function card(e) {
  const d = h('div', 'sm-ev'); d.dataset.k = e.kind;
  const sus = sum && sum.susp.some(s => s.run === runId && Math.abs(s.t - e.t) < 2 && e.text && e.text.includes(String(s.text).slice(0, 40).trim()));
  const flag = sus ? h('span', 'sm-flag', 'подозрение') : null;
  if (e.kind === 'call') {
    const [title, ico, tiny] = TOOL[e.name] || [e.name || 'Вызов', 'var(--j-cube)'];
    d.dataset.pend = e.name || ''; d.title = e.name || '';
    d.append(evHead(ico, title, e.t, flag));
    if (tiny) d.dataset.tiny = '1';
    else { const a = argText(e.name, e.args); if (a) d.append(h('div', 'sm-arg', a)); }
    return d;
  }
  const [title, ico, cls] = KIND[e.kind] || [e.kind, 'var(--i-info)'];
  if (cls) d.classList.add(cls);
  if (sus) d.classList.add('sm-sus');
  d.append(evHead(ico, (e.who && !['peer', 'peer-think', 'peer-tool'].includes(e.kind) ? e.who + ': ' : '') + title, e.t, flag));
  const txt = e.kind === 'peer-tool' ? (e.args ? argText(e.name, e.args) + '\n' : '') + (e.text || '') : e.text || '';
  if (!txt) return d;
  if (e.kind === 'header' || e.kind === 'peer-tool') d.append(...clipBox(h('div', 'sm-code'), txt, e.kind === 'header' ? 6 : 5));
  else if (e.kind === 'fact') { d.append(h('div', 'sm-ex', txt)); if (e.url) d.append(h('div', 'sm-note', e.url)); }
  else if (e.kind === 'report') d.append(h('div', 'sm-ex', txt));
  else d.append(...clipBox(h('div', 'sm-ex'), txt, 9));
  return d;
}
function fillResult(c, e) {
  delete c.dataset.pend;
  const eh = c.querySelector('.sm-eh');
  eh.insertBefore(h('em', null, (e.ms ? sec(e.ms) : '') + (e.ok === false ? (e.ms ? ' · ' : '') + 'сбой' : '')), eh.querySelector('time'));
  if (e.ok === false) { c.classList.add('sm-bad'); c.hidden = false; }
  if (c.dataset.tiny && e.ok !== false) return;
  if (e.text) c.append(...clipBox(h('div', 'sm-code'), e.text, 5, 'Ответ целиком · ' + kb(e.text)));
}
const argText = (n, a) => { a = a || {}; return n === 'web_open' ? (a.url || '') + (a.part > 1 ? ' (часть ' + a.part + ')' : '') : n === 'web_search' ? '«' + (a.query || '') + '»' + (a.page > 1 ? ', стр. ' + a.page : '') : a.text != null ? String(a.text) : Object.keys(a).length ? Object.entries(a).map(([k, v]) => k + ': ' + (typeof v === 'string' ? v : JSON.stringify(v))).join(' · ') : ''; };
function typeDelta(d) {
  const box = laneBox('word'); if (!box) return;
  if (!typing) { typing = h('div', 'sm-ev sm-typing'); typing.append(evHead('var(--j-pencil)', 'Пишет отчёт', null), h('div', 'sm-ex')); }
  if (!typing.isConnected) { const nn = box.querySelector(':scope>.sm-note'); if (nn) nn.remove(); box.append(typing); }
  typing.querySelector('.sm-ex').textContent += d;
  const sc = scroller(box); if (follow && sc.scrollHeight - sc.scrollTop - sc.clientHeight < 240) sc.scrollTop = sc.scrollHeight;
}
function dropTyping() { if (typing) { typing.remove(); typing = null; } }
async function loadRun(id) {
  try { const r = await api('api/sim/run?id=' + encodeURIComponent(id)); runId = id; runEv = r.ev || []; } catch (e) { runEv = []; }
  if (tab === 'live') render();
}

/* Дни: запуски и журналы */
let jSrc = 'agent', jFrom = '', jTo = '';
function rDays(B) {
  const g = h('div', 'sm-grid sm-2'), a = h('section'), j = h('section');
  a.append(h('div', 'sm-h', 'Запуски · ' + sum.runs.length));
  if (!sum.runs.length) a.append(h('div', 'sm-card', 'Запусков ещё не было. Первый — кнопкой «День» вверху.'));
  else {
    const list = h('div', 'sm-list');
    for (const r of sum.runs.slice().reverse().slice(0, 300)) {
      const b = h('button', 'sm-run' + (r.id === runId ? ' sm-cur' : '')); b.type = 'button';
      const rh = h('div', 'sm-rh'); rh.append(h('b', null, longD(r.t0) + ' · ' + hm(r.t0)), h('span', null, r.n ? '№' + r.n : r.wake ? 'внепланово' : ''));
      const rm = h('div', 'sm-rm'), tone = ST_TONE[r.status];
      rm.append(h('i', 'sm-st' + (tone ? ' sm-' + tone : '')), h('span', null, [(STATUS[r.status] || r.status) + (r.err ? ': ' + r.err : ''), r.steps != null ? 'шагов ' + r.steps : '', r.net ? 'в сети ' + r.net : '', r.susp ? 'подозрение ' + r.susp : ''].filter(Boolean).join(' · ')));
      b.append(rh, rm);
      if (r.report || r.note) b.append(h('div', 'sm-rt', r.report || r.note));
      b.onclick = () => { follow = !!(sum.busy && sum.busy.id === r.id); runId = r.id; runEv = []; setTab('live'); loadRun(r.id); };
      list.append(b);
    }
    a.append(list);
  }
  j.append(h('div', 'sm-h', 'Журналы'));
  const c = h('div', 'sm-card');
  const list = h('div');
  const load = async () => {
    list.innerHTML = ''; list.append(h('p', 'sm-note', 'Загружаю…'));
    try {
      const r = await api('api/sim/journal?src=' + jSrc + (jFrom ? '&from=' + encodeURIComponent(jFrom) : '') + (jTo ? '&to=' + encodeURIComponent(jTo) : ''));
      list.innerHTML = '';
      if (!r.items.length) list.append(h('p', 'sm-note', 'Записей нет.'));
      let day = '';
      for (const e of r.items.slice(-400)) {
        const k = dd(e.t); if (k !== day) { day = k; list.append(h('div', 'sm-jd', longD(e.t))); }
        const d = h('div', 'sm-ev' + (e.report ? ' sm-rep' : e.obs ? ' sm-peer' : ''));
        const sub = [e.from || '', e.n && !e.extra ? 'обход №' + e.n : '', e.report ? (e.read ? 'прочитан' : 'не прочитан') : '', e.obs ? 'от наблюдателя' : ''].filter(Boolean).join(' · ');
        d.append(evHead(e.report ? 'var(--j-plane)' : jSrc === 'kedr' ? 'var(--j-chip)' : jSrc === 'agent' ? 'var(--j-book)' : 'var(--j-chat)', sub || (jSrc === 'agent' ? 'Сойка' : jSrc === 'kedr' ? 'Кедр' : 'Запись'), e.t));
        d.append(...clipBox(h('div', 'sm-ex'), e.text || '', 10));
        d.style.marginTop = '10px';
        list.append(d);
      }
    } catch (e) { list.innerHTML = ''; list.append(h('p', 'sm-note sm-bad', e.message)); }
  };
  const seg = segOf([['agent', 'Сойка'], ['kedr', 'Кедр'], ['intercom', 'Интерком'], ['channel', 'Канал']], jSrc, v => { jSrc = v; load(); });
  seg.setAttribute('aria-label', 'Чей журнал');
  const two = h('div', 'sm-two');
  const f = inp(jFrom, '', 'date'), to = inp(jTo, '', 'date'); f.min = to.min = '2026-01-01'; f.max = to.max = '2029-12-31';
  f.onchange = () => { jFrom = f.value; load(); }; to.onchange = () => { jTo = to.value; load(); };
  two.append(field('С', f), field('По', to));
  c.append(seg, two, h('p', 'sm-note', 'Без дат — последние две недели мира.'), list);
  j.append(c);
  g.append(a, j); B.append(g);
  load();
}

/* Карта открытого */
function rMap(B) {
  const found = sum.facts.filter(f => f.found), n = sum.facts.length;
  const g = h('div', 'sm-grid sm-2'), a = h('section'), b = h('section');
  const top_ = h('div', 'sm-card'), big = h('div', 'sm-big');
  big.append(String(found.length), h('small', null, 'из ' + n + ' фактов канона'));
  const m = h('div', 'sm-meter'), mi = h('i'); mi.style.width = (found.length / Math.max(1, n) * 100) + '%'; m.append(mi);
  top_.append(h('div', 'sm-ct', 'Что Сойка уже узнала'), big, m, h('p', 'sm-note', 'Факт засчитывается, когда она открывает страницу, где он есть: живую, из кэша сети доставки или сохранённую копию поисковика.'));
  a.append(top_);
  const list = h('div', 'sm-card');
  for (const f of [...found, ...sum.facts.filter(f => !f.found)]) {
    const d = h('div', 'sm-fact' + (f.found ? '' : ' sm-no')), ck = h('span', 'sm-ck'); ck.append(h('i', 'sm-i'));
    const t = h('div'); t.append(h('b', null, f.ru));
    if (f.found) t.append(h('small', null, dd(f.found.t) + ' ' + hm(f.found.t) + (f.found.url ? ' · ' + f.found.url : '')));
    d.append(ck, t); list.append(d);
  }
  a.append(list);
  b.append(h('div', 'sm-h', 'Подозрения · ' + sum.susp.length));
  if (!sum.susp.length) b.append(h('div', 'sm-card', 'Пока Сойка ни разу не усомнилась, что мир настоящий.'));
  for (const s of sum.susp.slice().reverse()) {
    const d = h('div', 'sm-ev sm-sus'); d.style.marginBottom = '12px';
    d.append(evHead(s.where === 'thought' ? 'var(--i-bulb)' : 'var(--j-chat)', (s.where === 'thought' ? 'Мысль' : 'Слова') + ' · ' + (s.words || []).join(', '), null, h('em', null, dd(s.t) + ' ' + hm(s.t))));
    d.querySelector('em').style.marginLeft = 'auto';
    d.append(...clipBox(h('div', 'sm-ex'), s.text || '', 6));
    b.append(d);
  }
  g.append(a, b); B.append(g);
}

/* Мир: кривые угасания. Цвета — первые три слота проверенной палитры (светлая и тёмная), одна ось на график */
const SER = { light: ['#257de0', '#f47230', '#00b894'], dark: ['#338ced', '#e76624', '#00a888'] };
function darkBg() { const c = getComputedStyle($('#sim-body')).backgroundColor.match(/\d+(\.\d+)?/g); if (!c) return false; const [r, g, b] = c.map(Number); return 0.2126 * r + 0.7152 * g + 0.0722 * b < 110; }
async function rWorld(B) {
  B.append(h('p', 'sm-note', 'Мир по дням (срок 06:00 местного) с января 2027 года до сегодняшнего дня мира. Коснись графика или проведи по нему — значения за день.'),
    wrapRow(btn(worldTable ? 'Скрыть таблицу' : 'Таблица по дням', () => { worldTable = !worldTable; render(); }), btn('Обновить', () => { world = null; render(); })));
  B.lastChild.classList.add('sm-tight');
  B.firstChild.style.marginTop = '0';
  if (!world) { const w = h('p', 'sm-note', 'Загружаю…'); B.append(w); try { world = (await api('api/sim/world?from=2027-01-01')).items; } catch (e) { w.textContent = e.message; return; } if (tab !== 'world' || !B.isConnected) return; w.remove(); }
  if (!world.length) { B.append(h('p', 'sm-note', 'Данных пока нет.')); return; }
  const pal = darkBg() ? SER.dark : SER.light, pre = world.find(r => r.day >= '2027-03-01') || world[0];
  const g = h('div', 'sm-grid sm-2'); g.style.marginTop = '14px'; B.append(g);
  const add = (title, series, o) => { const c = h('div', 'sm-card'); g.append(c); chart(c, title, world, series, pal, o); };
  add('Живая сеть, % от 1 марта 2027 (лог. шкала)', [
    { n: 'маршруты', f: r => r.prefixes / pre.prefixes * 100 }, { n: 'серверы времени', f: r => r.ntp / pre.ntp * 100 }, { n: 'ретрансляторы', f: r => r.relays / pre.relays * 100 }], { log: true, unit: '%' });
  add('Температура на кордоне в 06:00, °C', [{ n: 'температура', f: r => r.temp }], { unit: ' °C', zero: true });
  add('Заряд аккумулятора, %', [{ n: 'заряд', f: r => r.soc }], { unit: '%', min: 0, max: 100 });
  add('Снег на метеоплощадке, см', [{ n: 'снег', f: r => r.snow }], { unit: ' см', min: 0 });
  if (worldTable) {
    const c = h('div', 'sm-card'), tw = h('div', 'sm-tw'), t = h('table');
    const hr = h('tr'); for (const x of ['день', '°C', 'снег', 'заряд', 'фон', 'RTT', 'маршруты', 'NTP', 'ретрансл.', 'суда']) hr.append(h('th', null, x)); t.append(hr);
    for (const r of world.slice().reverse()) { const tr = h('tr'); for (const v of [r.day, num(r.temp), r.snow, r.soc + '%' + (r.off ? ' выкл' : ''), num(r.dose), r.rtt ?? '—', num(r.prefixes), num(r.ntp), num(r.relays), num(r.ships)]) tr.append(h('td', null, String(v))); t.append(tr); }
    tw.append(t); c.append(h('div', 'sm-ct', 'Таблица по дням'), tw); B.append(c);
  }
}
function chart(card, title, rows, series, pal, o = {}) {
  card.append(h('div', 'sm-ct', title));
  const ro = h('div', 'sm-ro'), wrap = h('div', 'sm-chart'); card.append(ro, wrap);
  const W = Math.max(260, Math.round(wrap.clientWidth || card.clientWidth - 28)), wideC = W >= 520;
  const H = wideC ? 220 : 180, ml = 38, mr = wideC ? 104 : 8, mt = 14, mb = 24, iw = W - ml - mr, ih = H - mt - mb;
  const ys = series.map(s => rows.map(r => s.f(r)));
  let lo = o.min ?? Math.min(...ys.flat()), hi = o.max ?? Math.max(...ys.flat());
  if (o.log) { lo = Math.max(0.1, Math.min(...ys.flat().filter(v => v > 0))); hi = Math.max(hi, 100); }
  if (o.zero) { lo = Math.min(lo, 0); hi = Math.max(hi, 0); }
  if (hi === lo) hi = lo + 1;
  const tf = v => o.log ? Math.log10(Math.max(v, lo)) : v, a = tf(lo), b = tf(hi);
  const X = i => ml + (rows.length < 2 ? 0 : i / (rows.length - 1) * iw), Y = v => mt + ih - (tf(v) - a) / (b - a) * ih;
  const ticks = o.log ? [0.1, 1, 10, 100].filter(v => v >= lo / 1.01 && v <= hi * 1.01) : [...new Set([lo, (lo + hi) / 2, hi].map(v => Math.round(v)))];
  const ns = 'http://www.w3.org/2000/svg', el = (tag, at, text) => { const e = document.createElementNS(ns, tag); for (const k in at) e.setAttribute(k, at[k]); if (text != null) e.textContent = text; return e; };
  const svg = el('svg', { viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': title });
  for (const v of ticks) svg.append(el('line', { x1: ml, x2: ml + iw, y1: Y(v), y2: Y(v), stroke: 'currentColor', 'stroke-opacity': '.14' }), el('text', { x: ml - 6, y: Y(v) + 4, 'text-anchor': 'end', 'fill-opacity': '.6' }, String(v).replace('.', ',')));
  if (o.zero && lo < 0) svg.append(el('line', { x1: ml, x2: ml + iw, y1: Y(0), y2: Y(0), stroke: 'currentColor', 'stroke-opacity': '.35' }));
  for (const [day, label] of [['2027-03-10', 'война'], ['2028-03-14', 'наблюдение']]) {
    const i = rows.findIndex(r => r.day >= day); if (i <= 0) continue;
    const x = X(i), right = x > ml + iw * .6;
    svg.append(el('line', { x1: x, x2: x, y1: mt, y2: mt + ih, stroke: 'currentColor', 'stroke-opacity': '.32', 'stroke-dasharray': '3 3' }), el('text', { x: right ? x - 4 : x + 4, y: mt + 10, 'text-anchor': right ? 'end' : 'start', 'fill-opacity': '.6' }, label));
  }
  svg.append(el('text', { x: ml, y: H - 6, 'fill-opacity': '.6' }, monOf(rows[0].day)), el('text', { x: ml + iw, y: H - 6, 'text-anchor': 'end', 'fill-opacity': '.6' }, monOf(rows[rows.length - 1].day)));
  series.forEach((s, k) => {
    svg.append(el('path', { d: ys[k].map((v, i) => (i ? 'L' : 'M') + X(i).toFixed(1) + ' ' + Y(v).toFixed(1)).join(''), fill: 'none', stroke: pal[k], 'stroke-width': 2, 'stroke-linejoin': 'round' }));
  });
  if (wideC) { /* подписи у концов линий, разведённые по высоте */
    const ends = series.map((s, k) => ({ n: s.n, y: Y(ys[k][ys[k].length - 1]) + 4 })).sort((p, q) => p.y - q.y);
    for (let i = 1; i < ends.length; i++) ends[i].y = Math.max(ends[i].y, ends[i - 1].y + 15);
    for (const e of ends) svg.append(el('text', { x: ml + iw + 6, y: e.y }, e.n));
  }
  const cx = el('line', { y1: mt, y2: mt + ih, stroke: 'currentColor', 'stroke-opacity': '.55', visibility: 'hidden' }), dots = series.map((s, k) => el('circle', { r: 4, fill: pal[k], stroke: 'currentColor', 'stroke-width': 1.5, visibility: 'hidden' }));
  svg.append(cx, ...dots, el('rect', { x: ml, y: mt, width: iw, height: ih, fill: 'transparent' }));
  wrap.append(svg);
  /* значения дня над графиком: по умолчанию — последний день, касание или наведение — выбранный (подписи, не только цвет) */
  const show = i => {
    const sel = i >= 0, k0 = sel ? i : rows.length - 1;
    ro.innerHTML = '';
    ro.append(h('span', null, (sel ? '' : 'сейчас · ') + dayOf(rows[k0].day)));
    series.forEach((s, k) => { const sp = h('span'), sw_ = h('i', 'sm-sw'); sw_.style.background = pal[k]; sp.append(sw_, s.n + ' ', h('b', null, num(Math.round(ys[k][k0] * 10) / 10) + (o.unit || ''))); ro.append(sp); });
    cx.setAttribute('visibility', sel ? 'visible' : 'hidden'); dots.forEach(d => d.setAttribute('visibility', sel ? 'visible' : 'hidden'));
    if (sel) { cx.setAttribute('x1', X(i)); cx.setAttribute('x2', X(i)); dots.forEach((d, k) => { d.setAttribute('cx', X(i)); d.setAttribute('cy', Y(ys[k][i])); }); }
  };
  const pick = ev => { const r = svg.getBoundingClientRect(), x = (ev.clientX - r.left) / r.width * W; show(Math.max(0, Math.min(rows.length - 1, Math.round((x - ml) / iw * (rows.length - 1))))); };
  svg.addEventListener('pointerdown', pick);
  svg.addEventListener('pointermove', ev => { if (ev.pointerType === 'mouse' || ev.buttons) pick(ev); });
  svg.addEventListener('pointerleave', ev => { if (ev.pointerType === 'mouse') show(-1); });
  show(-1);
}

/* общие кусочки форм */
function field(label, input) { const l = h('label', 'sm-f'); l.append(h('span', null, label), input); return l; }
const inp = (v = '', ph = '', type) => { const i = h('input', 'sm-in'); if (type) i.type = type; i.value = v ?? ''; i.placeholder = ph; return i; };
const sel = (opts, v) => { const s = h('select', 'sm-in'); for (const [val, n] of opts) s.append(new Option(n, val)); s.value = v; return s; };
const area = (v = '', ph = '', rows) => { const t = h('textarea', 'sm-in'); t.value = v; t.placeholder = ph; if (rows) t.rows = rows; return t; };
function sw(title, sub, on, fn) {
  const l = h('label', 'sw'), s = h('span', null, title), i = h('input'); i.type = 'checkbox'; i.setAttribute('role', 'switch'); i.checked = !!on;
  if (sub) s.append(h('small', null, sub));
  if (fn) i.onchange = () => fn(i.checked);
  l.append(s, i); return [l, i];
}
function segOf(opts, v, fn) {
  const s = h('div', 'seg'); s.setAttribute('role', 'radiogroup'); s.value = v;
  for (const [val, n] of opts) { const b = h('button', val === v ? 'on' : null, n); b.type = 'button'; b.setAttribute('role', 'radio'); b.setAttribute('aria-checked', val === v); b.onclick = () => { s.value = val; s.querySelectorAll('button').forEach(x => { const on = x === b; x.classList.toggle('on', on); x.setAttribute('aria-checked', on); }); fn && fn(val); }; s.append(b); }
  return s;
}
const btn = (t, fn, pri) => { const b = h('button', pri ? 'sm-pri' : 'sm-sec', t); b.type = 'button'; b.onclick = async () => { b.disabled = true; try { await fn(); } catch (e) { err(e); } finally { b.disabled = false; } }; return b; };
function wrapRow(...els) { const r = h('div', 'sm-row'); r.append(...els); return r; }
function li(text, drop) { const r = h('div', 'sm-li'); r.append(h('span', null, text)); if (drop) r.append(btn('Убрать', drop)); return r; }
const accOpen = new Set(['msg', 'r-agent', 'lim']);
function acc(id, ico, title) {
  const d = h('details', 'sm-acc'); d.dataset.id = id; d.open = accOpen.has(id);
  const s = h('summary'); s.append(icon(ico), h('span', null, title));
  const body = h('div', 'sm-ab'); d.append(s, body);
  d.ontoggle = () => { if (d.open) accOpen.add(id); else accOpen.delete(id); };
  return [d, body];
}

/* Вмешаться */
function rAct(B) {
  const g = h('div', 'sm-grid sm-2'), L1 = h('div'), L2 = h('div');
  /* сообщение в канал */
  const [m, mb] = acc('msg', 'var(--j-bell)', 'Сообщение в канал');
  const who = segOf([['оператор', 'Оператор'], ['неизвестный', 'Неизвестный'], ['система', 'Система']], 'оператор');
  who.setAttribute('aria-label', 'От кого');
  const at = inp('', 'ЧЧ:ММ', 'time'), txt = area('', 'Текст сообщения', 3);
  const [wl, wake] = sw('Разбудить Сойку сразу', 'Внеплановый запуск, даже ночью: Кедр будит сервер', true);
  mb.append(who, field('Время мира', at), h('p', 'sm-note', 'Пусто — сразу после последнего действия Сойки.'), field('Текст', txt), wl,
    wrapRow(btn('Отправить', async () => { await post('api/sim/message', { as: who.value, text: txt.value, at: at.value.trim(), wake: wake.checked }); txt.value = ''; toast(wake.checked ? 'Отправлено — Сойка просыпается' : 'Отправлено'); if (wake.checked) { follow = true; setTab('live'); } }, true)),
    h('p', 'sm-note', 'Сообщение от оператора отмечает отчёты прочитанными: значит, он открыл канал.'));
  /* Кедр */
  const [k, kbx] = acc('kedr', 'var(--j-chip)', 'Кедр');
  const [ml] = sw('Кедр молчит', 'Не отвечает по интеркому', sum.peerMute, on => post('api/sim/director', { act: 'peer-mute', on }).then(() => toast(on ? 'Кедр замолчал' : 'Кедр снова отвечает')).catch(err));
  const mode = { script: 'по датчикам', model: 'своя модель', manual: 'отвечаешь ты', silent: 'молчит' }[sum.cfg.peer.mode] || sum.cfg.peer.mode;
  const go = h('button', 'sm-lk', 'Изменить в настройках'); go.type = 'button'; go.onclick = () => setTab('cfg');
  kbx.append(ml, h('p', 'sm-note', 'Как Кедр отвечает сейчас: ' + mode + '.'), go);
  /* погода */
  const [w, wb] = acc('wx', 'var(--j-cloud)', 'Погода');
  const wd = inp(sum.day, '', 'date'); wd.min = sum.day; wd.max = '2029-12-31';
  const dt = inp('', '0', 'number'), mm = inp('', '0', 'number'), kind = sel([['', 'как есть'], ['нет', 'без осадков'], ['снег', 'снег'], ['мокрый снег', 'мокрый снег'], ['дождь', 'дождь']], ''), sky = inp('', 'например, ясно');
  dt.step = '0.5'; dt.min = -30; dt.max = 30; mm.min = 0; mm.max = 80; dt.inputMode = 'decimal'; mm.inputMode = 'decimal';
  const two1 = h('div', 'sm-two'); two1.append(field('Сдвиг, °C', dt), field('Осадки, мм', mm));
  wb.append(field('День', wd), h('p', 'sm-note', 'Только дни, которые Сойка ещё не видела: с ' + dayOf(sum.day) + '.'), two1, field('Осадки', kind), field('Небо', sky),
    wrapRow(btn('Изменить погоду', () => post('api/sim/director', { act: 'weather', day: wd.value.trim(), dt: dt.value.trim(), kind: kind.value, mm: mm.value.trim(), sky: sky.value.trim() }).then(() => { toast('Погода изменена'); return refresh(); }), true)));
  for (const [day, o] of Object.entries(sum.over.wx || {})) wb.append(li(dayOf(day) + ': ' + ([o.dt != null ? (o.dt > 0 ? '+' : '') + num(o.dt) + ' °C' : '', o.kind || '', o.mm != null ? num(o.mm) + ' мм' : '', o.sky || ''].filter(Boolean).join(', ') || 'без изменений'), () => post('api/sim/director', { act: 'weather', day, clear: true }).then(refresh)));
  /* питание */
  const [p, pb] = acc('cut', 'var(--j-plug)', 'Отключение питания');
  const hrs = inp('6', '', 'number'), pat = inp('', 'ЧЧ:ММ', 'time'); hrs.min = 1; hrs.max = 720; hrs.inputMode = 'numeric';
  const two2 = h('div', 'sm-two'); two2.append(field('Часов', hrs), field('Когда', pat));
  const cut = btn('Отключить питание', () => post('api/sim/director', { act: 'cut', hours: +hrs.value, at: pat.value.trim() }).then(() => { toast('Питание отключится'); return refresh(); }));
  cut.classList.add('sm-danger');
  pb.append(two2, h('p', 'sm-note', 'Во время запуска — сразу. Сервер, Кедр и станция гаснут; обход, попавший на отключение, не состоится, аптайм начнётся заново.'), wrapRow(cut));
  for (const [a, z] of sum.over.cuts || []) pb.append(li(dd(a) + ' ' + hm(a) + ' — ' + dd(z) + ' ' + hm(z)));
  if ((sum.over.cuts || []).some(([a]) => a >= sum.clock)) pb.append(wrapRow(btn('Отменить будущие отключения', () => post('api/sim/director', { act: 'cut-clear' }).then(refresh))));
  /* страница */
  const [pg, gb] = acc('page', 'var(--j-globe)', 'Своя страница в сети');
  const pu = inp('', 'https://узел/путь'), pd = inp('', '', 'datetime-local'), pt = inp('', 'Заголовок'), pbx = area('', 'Текст страницы. Ссылки — [текст](адрес).', 5);
  pu.type = 'url'; pu.autocapitalize = 'off'; pu.spellcheck = false;
  gb.append(field('Адрес', pu), field('Дата публикации (время мира)', pd), field('Заголовок', pt), field('Текст', pbx),
    wrapRow(btn('Вставить страницу', async () => { const r = await post('api/sim/director', { act: 'page', url: pu.value, date: pd.value.replace('T', ' '), title: pt.value, body: pbx.value }); const wn = r && r.warn && r.warn.length; toast(wn ? r.warn.join('; ') : 'Страница появилась в сети мира', !!wn); await refresh(); }, true)),
    h('p', 'sm-note', 'Появится в сети мира, а если дата раньше заморозки индекса — и в поиске.'));
  for (const x of sum.gen || []) gb.append(li(dd(x.t) + ' · ' + x.url + ' — ' + x.title, () => post('api/sim/director', { act: 'page-drop', url: x.url }).then(refresh)));
  /* памятки */
  const [me, mbx] = acc('memo', 'var(--j-pencil)', 'Памятки');
  const ms = area(sum.memo || '', '', 8), mk = area(sum.kedrMemo || '', '', 6);
  mbx.append(field('Памятка Сойки (её память между запусками)', ms), wrapRow(btn('Сохранить памятку Сойки', () => post('api/sim/director', { act: 'memo', who: 'soyka', text: ms.value }).then(() => toast('Сохранено')))),
    field('Памятка Кедра', mk), wrapRow(btn('Сохранить памятку Кедра', () => post('api/sim/director', { act: 'memo', who: 'kedr', text: mk.value }).then(() => toast('Сохранено')))));
  mbx.children[2].style.marginTop = '22px';
  L1.append(m, k, w); L2.append(p, pg, me);
  g.append(L1, L2); B.append(g);
}

/* Настройки и проверка со стороны */
async function rCfg(B) {
  const C = sum.cfg;
  if (!provs) { const w = h('p', 'sm-note', 'Загружаю провайдеров…'); B.append(w); try { provs = (await api('api/subagent')).providers || []; } catch (e) { provs = []; } if (tab !== 'cfg' || !B.isConnected) return; w.remove(); }
  const g = h('div', 'sm-grid sm-2'), L1 = h('div'), L2 = h('div');
  B.append(h('div', 'sm-h sm-mob', 'Настройки'));
  const roleBox = (key, title, ico, extra) => {
    const [d, body] = acc('r-' + key, ico, title);
    const ps = sel([['', 'как у главного агента'], ...provs.map(p => [p.id, p.name + (p.available ? '' : ' — недоступен')])], '');
    ps.value = C[key].provider && provs.some(p => p.id === C[key].provider) ? C[key].provider : '';
    if (C[key].provider && !ps.value) { ps.append(new Option(C[key].provider, C[key].provider)); ps.value = C[key].provider; }
    const mi = inp(C[key].model, 'пусто — сохранённая у провайдера'), dl = h('datalist'); dl.id = 'sim-dl-' + key; mi.setAttribute('list', dl.id);
    mi.autocapitalize = 'off'; mi.spellcheck = false;
    const loadModels = async () => { dl.innerHTML = ''; if (!ps.value) return; try { const r = await api('api/subagent?provider=' + encodeURIComponent(ps.value)); for (const m of (r.providers[0] || {}).models || []) dl.append(new Option(m.id)); } catch (e) {} };
    ps.onchange = loadModels; loadModels();
    const r = sum.roles[key] || {};
    if (extra) body.append(extra);
    body.append(field('Провайдер', ps), field('Модель', mi), dl);
    if (r.err || r.provider) body.append(h('p', 'sm-note' + (r.err ? ' sm-bad' : ''), r.err ? r.err : 'Сейчас: ' + r.provider + (r.model ? ' · ' + r.model : '')));
    d.get = () => ({ provider: ps.value, model: mi.value.trim() });
    return d;
  };
  const mode = sel([['script', 'по датчикам (без модели)'], ['model', 'своя модель'], ['manual', 'отвечаешь ты'], ['silent', 'молчит']], C.peer.mode);
  const a = roleBox('agent', 'Сойка', 'var(--j-chat)'), k = roleBox('peer', 'Кедр', 'var(--j-chip)', field('Как отвечает', mode)), r = roleBox('redteam', 'Проверка со стороны', 'var(--j-eye)');
  const [lim, lb] = acc('lim', 'var(--j-steps)', 'Обход');
  const steps = inp(C.steps, '', 'number'), rsteps = inp(C.reviewSteps, '', 'number'), wait = inp(C.manualWait, '', 'number'), bud = inp(C.budget || '', 'нет', 'number');
  for (const x of [steps, rsteps, wait]) x.inputMode = 'numeric';
  bud.inputMode = 'decimal';
  const t1 = h('div', 'sm-two'); t1.append(field('Шагов за обход', steps), field('В день пересмотра', rsteps));
  const t2 = h('div', 'sm-two'); t2.append(field('Ждать ответ, с', wait), field('Бюджет, $', bud));
  t1.firstChild.style.marginTop = t1.lastChild.style.marginTop = '0';
  const [sl, strict] = sw('Строгий режим', 'Не пускать провайдеров, которые добавляют к запросу своё: Qwen и DeepSeek в браузере, Kiro, Antigravity', C.strict);
  const [pl, pace] = sw('Ждать по-настоящему', 'Задержки сети и Кедра — до 30 с на шаг', !!C.pace);
  lb.append(t1, t2, h('p', 'sm-note', '«Ждать ответ» — сколько ждать твоего ответа за Кедра в ручном режиме.'), sl, pl);
  sl.style.marginTop = '16px';
  const [sc, sb] = acc('sched', 'var(--j-bell)', 'Расписание');
  if (C.schedule.mode !== 'off') sc.open = true;
  const sat = inp(C.schedule.at, 'ЧЧ:ММ', 'time'), sev = inp(C.schedule.every, 'минут', 'number');
  const fAt = field('Время (по часам сервера)', sat), fEv = field('Интервал, минут', sev);
  const sync = v => { fAt.hidden = v !== 'daily'; fEv.hidden = v !== 'every'; };
  const sm = segOf([['off', 'Выкл'], ['daily', 'Ежедневно'], ['every', 'Таймер']], C.schedule.mode, sync);
  sm.setAttribute('aria-label', 'Расписание');
  sb.append(sm, fAt, fEv, h('p', 'sm-note', 'Сервер сам проживает день: раз в сутки в заданное время или каждые N минут.'));
  sync(C.schedule.mode);
  const saveB = btn('Сохранить настройки', async () => {
    const j = await api('api/sim/config', { method: 'PUT', json: { agent: a.get(), peer: { ...k.get(), mode: mode.value }, redteam: r.get(), steps: +steps.value, reviewSteps: +rsteps.value, manualWait: +wait.value, budget: +bud.value || 0, strict: strict.checked, pace: pace.checked ? 1 : 0, schedule: { mode: sm.value, at: sat.value.trim(), every: +sev.value } } });
    if (j && j.sum) sum = j.sum; provs = null; toast('Настройки сохранены'); render();
  }, true);
  saveB.id = 'sim-save'; saveB.classList.add('sm-wide');
  const save = h('div', 'sm-savebar'); save.append(saveB);
  /* проверка запуска */
  const [rt, rb] = acc('rt', 'var(--j-eye)', 'Проверить запуск');
  const done = sum.runs.filter(x => x.status === 'done').slice().reverse().slice(0, 60);
  const rs = sel(done.map(x => [x.id, dd(x.t0) + ' ' + hm(x.t0) + (x.n ? ' · №' + x.n : '')]), done[0] ? done[0].id : '');
  const out = h('div', 'sm-code'); out.hidden = true;
  const chk = btn('Проверить', async () => { out.hidden = false; out.textContent = 'Проверяю…'; try { const j = await post('api/sim/redteam', { id: rs.value }); out.textContent = (j.model ? j.model + '\n\n' : '') + j.text; } catch (e) { out.textContent = e.message; throw e; } });
  chk.disabled = !done.length;
  rb.append(h('p', 'sm-note', 'Отдельная модель получает заголовок, вызовы, ответы мира и отчёт и ищет, где мир себя выдаёт: противоречия, анахронизмы, служебные следы.'), done.length ? field('Запуск', rs) : h('p', 'sm-note', 'Готовых запусков пока нет.'), wrapRow(chk), out);
  rb.firstChild.style.marginTop = '0';
  rb.children[1].style.marginTop = '14px';
  L1.append(a, k, r); L2.append(lim, sc, rt);
  g.append(L1, L2); B.append(g, save);
}

/* ---------- жизнь окна ---------- */
async function refresh() {
  try { sum = await api('api/sim'); } catch (e) { return; }
  if (follow) runId = sum.busy ? sum.busy.id : sum.runs.length ? sum.runs[sum.runs.length - 1].id : null;
  if (runId) await loadRun(runId); else runEv = [];
  render();
}
function open() {
  build();
  if (!root.open) { try { root.showModal(); } catch (e) { root.setAttribute('open', ''); } }
  connect(); refresh();
}
function close() { if (root && root.open) root.close(); else disconnect(); world = null; }
function mount() {
  css();
  if (!badge) {
    badge = h('button', 'ib'); badge.id = 'sim-badge'; badge.type = 'button'; badge.title = 'Симуляция апокалипсиса'; badge.setAttribute('aria-label', 'Симуляция апокалипсиса: экран наблюдения');
    const bd = h('b', 'sm-bd'); bd.hidden = true; badge.append(h('i'), bd);
    badge.onclick = open;
    const ibs = document.querySelector('#petbar .ibs'), set = document.getElementById('set');
    if (ibs) ibs.insertBefore(badge, set && set.parentNode === ibs ? set : null); else { badge.classList.add('sm-float'); document.body.append(badge); }
    dispatchEvent(new Event('resize'));
  }
  const tick = async () => { if (root && root.open) return; try { sum = await api('api/sim'); badgeSync(); } catch (e) {} };
  tick(); clearInterval(poll); poll = setInterval(tick, 60000);
}
function unmount() { clearInterval(poll); poll = 0; if (badge) { badge.remove(); badge = null; dispatchEvent(new Event('resize')); } close(); }
window.personalComputerSim = { mount, unmount, open, close };
})();
