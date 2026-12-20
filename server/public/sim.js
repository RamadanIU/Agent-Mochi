/* Personal Computer · «Симуляция апокалипсиса»: экран наблюдения (серверная часть — server/lib/sim/).
   Грузится из client.js только когда режим включён (настройки → Сервер → «Симуляция апокалипсиса»).
   Окно — родное окно приложения (dialog.win). Два уровня, как в мессенджере:
   • Симуляции — список: у каждой своё имя, свой мир и своя модель; видно, какая идёт, какая на паузе, какая с ошибкой.
     «Новая симуляция» — имя, модель Сойки, как отвечает Кедр. У карточки «⋯»: открыть, переименовать, начать заново, удалить.
   • Симуляция — чат: дни один за другим, в каждом — мысли Сойки, её вызовы (с ответом мира под ними), разговор с Кедром,
     отчёт оператору. Внизу ленты — что она делает прямо сейчас («думает · 12 с», «открывает страницу»). Сверху — состояние
     и одна кнопка: «Пуск» (дни идут сами, пока не нажмёшь «Пауза»), «Пауза» (доживёт день и встанет). Снизу — сообщение
     Сойке от оператора (если она спит — проснётся). «⋯» — дни, журналы, что узнала, графики мира, вмешательство,
     настройки, скачать журнал, переименовать, начать заново, удалить. «←» — назад к списку.
   Оформление — только переменные темы приложения (пиксельные темы, «Современная», «Космос»; светлые и тёмные), значки —
   маски --j-* / --i-* / --m-* приложения. Всё, что пришло с сервера, вставляется только как текст (textContent).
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
const WDL = ['Воскресенье', 'Понедельник', 'Вторник', 'Среда', 'Четверг', 'Пятница', 'Суббота'];
const L = t => new Date(+t + TZ), p2 = n => String(n).padStart(2, '0');
const hm = t => { const d = L(t); return p2(d.getUTCHours()) + ':' + p2(d.getUTCMinutes()); };
const dd = t => { const d = L(t); return p2(d.getUTCDate()) + '.' + p2(d.getUTCMonth() + 1) + '.' + d.getUTCFullYear(); };
const longD = t => { const d = L(t); return WD[d.getUTCDay()] + ', ' + d.getUTCDate() + ' ' + MON[d.getUTCMonth()] + ' ' + d.getUTCFullYear(); };
const shortD = t => { const d = L(t); return d.getUTCDate() + ' ' + MON[d.getUTCMonth()]; };
const fullD = t => { const d = L(t); return WDL[d.getUTCDay()] + ', ' + d.getUTCDate() + ' ' + MON[d.getUTCMonth()] + ' ' + d.getUTCFullYear(); };
const dayOf = s => { const [y, m, d] = String(s).split('-').map(Number); return d + ' ' + MON[m - 1] + ' ' + y; };
const monOf = s => { const [y, m] = String(s).split('-').map(Number); return MON_S[m - 1] + ' ' + y; };
const NF = new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 1 });
const num = n => NF.format(+n || 0).replace(/\u00a0|\u202f/g, ' ');
const kb = s => { const n = String(s || '').length; return n < 1024 ? n + ' Б' : (n / 1024).toFixed(1).replace('.', ',') + ' КБ'; };
const sec = ms => (ms / 1000).toFixed(1).replace('.', ',') + ' с';
const plural = (n, a, b, c) => { const m = n % 100, k = n % 10; return n + ' ' + (m > 10 && m < 20 ? c : k === 1 ? a : k > 1 && k < 5 ? b : c); };
const STATUS = { done: 'готово', noreport: 'без отчёта', error: 'ошибка', stopped: 'остановлен', skipped: 'сервер выключен', power: 'отключилось питание' };
const ST_TONE = { done: 'ok', error: 'bad', power: 'bad' };
const END = { done: 'Обход окончен', noreport: 'Обход окончен без отчёта', stopped: 'Остановлено', power: 'Оборвался: отключилось питание', error: 'Оборвался из-за ошибки' };

/* ---------- значки, которых у приложения нет (у «Современной» — его векторные) ---------- */
const px = (w, hh, d) => `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 ${w} ${hh}' shape-rendering='crispEdges'%3E%3Cpath fill='%23000' d='${d}'/%3E%3C/svg%3E")`;
const IC = {
  play: px(7, 8, 'M1 0h2v1H1zM1 1h3v1H1zM1 2h4v1H1zM1 3h5v2H1zM1 5h4v1H1zM1 6h3v1H1zM1 7h2v1H1z'),
  pause: px(8, 8, 'M1 0h2v8H1zM5 0h2v8H5z'),
  more: px(10, 10, 'M0 4h2v2H0zM4 4h2v2H4zM8 4h2v2H8z'),
  chart: px(10, 10, 'M0 9h10v1H0zM1 5h2v4H1zM4 2h2v7H4zM7 6h2v3H7z'),
  back: px(9, 9, 'M4 0h2v1H4zM3 1h2v1H3zM2 2h2v1H2zM1 3h2v1H1zM0 4h9v1H0zM1 5h2v1H1zM2 6h2v1H2zM3 7h2v1H3zM4 8h2v1H4z'),
};

/* ---------- оформление ---------- */
const CSS = `
#sim{--n-lbl:7px/1.6 var(--pf);--n-h:8px/1.5 var(--pf);--n-txt:19px/1.2 var(--mono);--n-sm:17px/1.15 var(--mono);--n-big:34px/.95 var(--mono);--n-code:17px/1.12 var(--mono);--n-ax:15px var(--mono);--n-up:uppercase;--n-ls:.04em;--r:0px;--r2:0px;
  --sm-play:${IC.play};--sm-pause:${IC.pause};--sm-more:${IC.more};--sm-chart:${IC.chart};--sm-back:${IC.back}}
:root[data-theme=modern] #sim{--n-lbl:500 12px/1.35 var(--sans);--n-h:600 14px/1.3 var(--sans);--n-txt:400 14px/1.45 var(--sans);--n-sm:400 12.5px/1.4 var(--sans);--n-big:600 28px/1.05 var(--sans);--n-code:400 12px/1.45 var(--mono);--n-ax:11px var(--sans);--n-up:none;--n-ls:0;--r:14px;--r2:10px;
  --sm-play:var(--m-play);--sm-pause:var(--m-pause);--sm-more:var(--m-more);--sm-chart:var(--m-activity);--sm-back:var(--m-arrl)}
#sim.sm-win{position:fixed;inset:0;width:100%;max-width:none;height:100%;height:100dvh;max-height:none;margin:0;padding:0;border:0;border-radius:0;box-shadow:none;background:var(--bg);color:var(--fg)}
@media(min-width:900px){
  #sim.sm-win{width:min(1100px,calc(100% - 48px));height:min(900px,calc(100dvh - 48px));margin:auto;border:4px solid var(--ink);box-shadow:8px 8px 0 var(--ink)}
  :root[data-theme=modern] #sim.sm-win{border:0;border-radius:18px;box-shadow:0 0 0 1px var(--bd),var(--sh-l)}
}
#sim [hidden]{display:none!important}
/* сегменты (.seg) и кнопки полосы окна (.wx) — родные элементы приложения: сброс их не трогает, иначе они теряют свой фон */
#sim button:where(:not(.seg>button,.wx)){font:inherit;color:inherit;background:none;border:0;cursor:pointer;-webkit-tap-highlight-color:transparent}
#sim button:disabled{opacity:.45;cursor:default}
#sim :focus-visible{outline:2px solid var(--hi,var(--acc));outline-offset:2px}
#sim .sm-i{display:inline-block;flex:none;width:16px;height:16px;background:currentColor;-webkit-mask:var(--ico) center/contain no-repeat;mask:var(--ico) center/contain no-repeat}

/* полоса окна: «закрыть» в списке, «назад» внутри симуляции; заголовок; «ещё». У кнопок — касание 44 px */
#sim .wbar{padding-top:calc(11px + env(safe-area-inset-top,0px))}
#sim .wbar b{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;max-width:100%}
#sim .wbar .wx{position:relative}
#sim .wbar .wx::after{content:"";position:absolute;inset:-12px}
#sim .sm-bk .pi{width:12px;height:12px;--ico:var(--sm-back)}
#sim .sm-mb .pi{width:12px;height:12px;--ico:var(--sm-more)}
#sim .sm-bk:hover,#sim .sm-mb:hover{background:var(--card);color:var(--acc)}
#sim .sm-bk:hover .pi,#sim .sm-mb:hover .pi{transform:none}
#sim .sm-mb[aria-expanded=true]{background:var(--acc);color:var(--onacc)}
:root[data-theme=modern] #sim .wbar{padding-top:calc(10px + env(safe-area-inset-top,0px))}
:root[data-theme=modern] #sim .sm-bk{order:-1;margin-left:-10px}
:root[data-theme=modern] #sim .sm-mb{order:1}
:root[data-theme=modern] #sim .sm-bk .pi,:root[data-theme=modern] #sim .sm-mb .pi{width:18px;height:18px}
:root[data-theme=modern] #sim .sm-bk:hover,:root[data-theme=modern] #sim .sm-mb:hover,:root[data-theme=modern] #sim .sm-mb[aria-expanded=true]{background:var(--s2);color:var(--fg)}
@media(min-width:900px){#sim .wbar{padding-top:11px}:root[data-theme=modern] #sim .wbar{padding-top:10px}}

/* состояние симуляции и главная кнопка: Пуск / Пауза */
#sim .sm-now{flex:none;display:flex;align-items:center;gap:12px;padding:10px 14px 11px;background:var(--card);border-bottom:4px solid var(--line)}
#sim .sm-dot{flex:none;width:10px;height:10px;background:var(--mut);box-shadow:0 0 0 2px var(--ink)}
#sim .sm-now>.sm-dot{align-self:flex-start;margin-top:4px}
#sim .sm-dot[data-s=play],#sim .sm-dot[data-s=run]{background:var(--ok);animation:smb 1.1s steps(1) infinite}
#sim .sm-dot[data-s=pausing],#sim .sm-dot[data-s=wait]{background:var(--acc);animation:smb 1.1s steps(1) infinite}
#sim .sm-dot[data-s=err]{background:var(--err)}
@keyframes smb{50%{opacity:.25}}
#sim .sm-nt{flex:1;min-width:0}
#sim .sm-nt>*{display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-weight:400}
#sim .sm-nt>span{color:var(--mut);font:var(--n-lbl);text-transform:var(--n-up);letter-spacing:var(--n-ls)}
#sim .sm-nt>b{margin-top:3px;color:var(--fg);font:var(--n-txt);font-variant-numeric:tabular-nums}
#sim .sm-nt>b.sm-bad{color:var(--err);white-space:normal;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical}
#sim .sm-nt>small{color:var(--mut);font:var(--n-sm)}
:root[data-theme=modern] #sim .sm-now{padding:12px 16px;border-bottom:1px solid var(--bd)}
:root[data-theme=modern] #sim .sm-dot{width:8px;height:8px;border-radius:50%;box-shadow:none}
:root[data-theme=modern] #sim .sm-now>.sm-dot{margin-top:5px}
:root[data-theme=modern] #sim .sm-dot[data-s=play],:root[data-theme=modern] #sim .sm-dot[data-s=run]{box-shadow:0 0 0 3px color-mix(in srgb,var(--ok) 25%,transparent)}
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

/* тело */
#sim .sm-body{flex:1 1 auto;min-height:0;overflow-y:auto;overscroll-behavior:contain;padding:14px 12px 28px;background:var(--bg);font:var(--n-txt)}
#sim .sm-body:focus-visible{outline:none}
@media(min-width:720px){#sim .sm-body{padding:18px 20px 32px}}
@media(pointer:fine){
  #sim .sm-body::-webkit-scrollbar{width:14px}
  #sim .sm-body::-webkit-scrollbar-track{background:var(--bg)}
  #sim .sm-body::-webkit-scrollbar-thumb{background:var(--card);border:2px solid var(--ink);box-shadow:inset 0 0 0 2px var(--card),inset 0 0 0 4px var(--line)}
}
#sim .sm-wrap{max-width:780px;margin:0 auto}
#sim .sm-h{margin:22px 2px 10px;color:var(--mut);font:var(--n-lbl);text-transform:var(--n-up);letter-spacing:var(--n-ls)}
#sim .sm-h:first-child{margin-top:0}
#sim .sm-card{margin:0 0 14px;padding:13px 14px 14px;background:var(--card);box-shadow:var(--sh2);border-radius:var(--r);min-width:0}
#sim .sm-ct{display:flex;align-items:baseline;justify-content:space-between;gap:10px;margin:0 0 10px;color:var(--mut);font:var(--n-lbl);text-transform:var(--n-up);letter-spacing:var(--n-ls)}
#sim .sm-note{margin:8px 0 0;color:var(--mut);font:var(--n-sm);overflow-wrap:anywhere}
#sim .sm-note.sm-bad{color:var(--err)}
#sim .sm-grid{display:grid;grid-template-columns:minmax(0,1fr);gap:0 18px;align-items:start}
#sim .sm-grid>section+section{margin-top:26px}
@media(min-width:1000px){#sim .sm-grid.sm-2{grid-template-columns:minmax(0,1fr) minmax(0,1fr)}#sim .sm-grid>section+section{margin-top:0}}
:root[data-theme=modern] #sim .sm-card{box-shadow:0 0 0 1px var(--bd)}
:root[data-theme=modern] #sim .sm-ct{font-weight:600;color:var(--fg)}

/* список симуляций */
#sim .sm-new{display:flex;width:100%;margin:0 0 16px}
#sim .sm-simc{display:flex;align-items:stretch;margin:0 0 12px;background:var(--card);box-shadow:var(--sh2);border-radius:var(--r);min-width:0}
#sim .sm-simc>.sm-open{flex:1;min-width:0;display:block;padding:13px 4px 14px 14px;text-align:left;color:var(--fg)}
#sim .sm-simc>.sm-kb{flex:none;width:52px;display:flex;align-items:flex-start;justify-content:center;padding-top:14px;color:var(--mut)}
#sim .sm-simc>.sm-kb .sm-i{width:14px;height:14px}
#sim .sm-sn{display:flex;align-items:center;gap:10px;min-width:0}
#sim .sm-sn b{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font:var(--n-h);font-weight:400;text-transform:var(--n-up)}
#sim .sm-ss{margin-top:8px;color:var(--fg);font:var(--n-sm)}
#sim .sm-sm{margin-top:3px;color:var(--mut);font:var(--n-sm);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
#sim .sm-sm.sm-bad{color:var(--err);white-space:normal}
#sim .sm-sr{margin-top:10px;padding-top:9px;border-top:2px dashed var(--line);font:var(--n-sm);color:var(--fg)}
#sim .sm-sr>small{display:block;margin-bottom:4px;color:var(--mut);font:var(--n-lbl);text-transform:var(--n-up);letter-spacing:var(--n-ls)}
#sim .sm-sr>span{display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;white-space:pre-line}
@media(hover:hover){#sim .sm-simc>.sm-open:hover b{color:var(--acc)}#sim .sm-simc>.sm-kb:hover{color:var(--acc)}}
:root[data-theme=modern] #sim .sm-simc{box-shadow:0 0 0 1px var(--bd)}
:root[data-theme=modern] #sim .sm-sn b{font-weight:600}
:root[data-theme=modern] #sim .sm-sr{border-top:1px solid var(--bd)}
@media(hover:hover){:root[data-theme=modern] #sim .sm-simc>.sm-open:hover b{color:var(--fg)}:root[data-theme=modern] #sim .sm-simc:hover{box-shadow:0 0 0 1px var(--bd2,var(--bd)),var(--sh-s)}}

/* пустой экран */
#sim .sm-empty{max-width:560px;margin:4vh auto 0;padding:26px 20px 24px;background:var(--card);box-shadow:var(--sh4),8px 8px 0 0 var(--dsh);border-radius:var(--r);text-align:center}
#sim .sm-empty h2{margin:0 0 14px;color:var(--acc);font:10px/1.6 var(--pf);font-weight:400;text-transform:uppercase}
#sim .sm-empty p{margin:10px 0 0;color:var(--mut);font:var(--n-txt)}
#sim .sm-empty p b{color:var(--fg);font-weight:400}
#sim .sm-empty .sm-row{justify-content:center;margin-top:20px}
#sim .sm-empty .sm-row>*{flex:0 1 auto}
:root[data-theme=modern] #sim .sm-empty{box-shadow:0 0 0 1px var(--bd)}
:root[data-theme=modern] #sim .sm-empty h2{color:var(--fg);font:600 17px/1.3 var(--sans);text-transform:none}
:root[data-theme=modern] #sim .sm-empty p b{font-weight:600}

/* чат симуляции */
#sim .sm-chat{max-width:780px;margin:0 auto;display:flex;flex-direction:column;gap:10px}
#sim .sm-rs,#sim .sm-talk{display:flex;flex-direction:column;gap:10px;min-width:0}
#sim .sm-day{align-self:center;max-width:100%;margin:14px 0 2px;padding:7px 14px 6px;background:var(--card);box-shadow:var(--sh2);border-radius:var(--r2);text-align:center;color:var(--fg);font:var(--n-lbl);text-transform:var(--n-up);letter-spacing:var(--n-ls)}
#sim .sm-day small{display:block;margin-top:3px;color:var(--mut);font:var(--n-sm);text-transform:none;letter-spacing:0}
#sim .sm-chat>.sm-rs:first-child>.sm-day{margin-top:0}
#sim .sm-msg{align-self:flex-start;max-width:min(640px,92%);padding:9px 12px 10px;background:var(--card);box-shadow:var(--sh2);border-radius:var(--r2);overflow-wrap:anywhere;min-width:0}
#sim .sm-who{display:flex;align-items:center;gap:8px;min-height:18px;margin:0 0 5px;color:var(--mut);font:var(--n-lbl);text-transform:var(--n-up);letter-spacing:var(--n-ls)}
#sim .sm-who time{margin-left:auto;padding-left:10px;font:var(--n-sm);text-transform:none;letter-spacing:0;font-variant-numeric:tabular-nums}
#sim .sm-tx{font:var(--n-txt);color:inherit;white-space:pre-wrap}
#sim .sm-msg.sm-th{background:transparent;box-shadow:inset 0 0 0 2px var(--line)}
#sim .sm-msg.sm-th .sm-tx{color:color-mix(in srgb,var(--fg) 78%,var(--mut))}
#sim .sm-msg.sm-me{align-self:flex-end;background:var(--acc);color:var(--onacc)}
#sim .sm-msg.sm-me .sm-who{color:inherit;opacity:.85}
#sim .sm-msg.sm-kd{box-shadow:var(--sh2),inset 4px 0 0 var(--ok)}
#sim .sm-msg.sm-rep{align-self:stretch;max-width:none;box-shadow:var(--sh2),inset 4px 0 0 var(--acc)}
#sim .sm-msg.sm-rep .sm-who{color:var(--acc)}
#sim .sm-msg.sm-sy{align-self:center;background:transparent;box-shadow:inset 0 0 0 2px var(--line)}
#sim .sm-tool{align-self:stretch;padding:9px 12px 10px;background:var(--card);box-shadow:var(--sh2);border-radius:var(--r2);min-width:0}
#sim .sm-tl{display:flex;align-items:center;gap:8px;min-width:0;color:var(--fg);font:var(--n-lbl);text-transform:var(--n-up);letter-spacing:var(--n-ls)}
#sim .sm-tl>.sm-i{width:14px;height:14px;color:var(--acc)}
#sim .sm-tl>b{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-weight:400}
#sim .sm-tl>em{flex:none;margin-left:auto;padding-left:10px;color:var(--mut);font:var(--n-sm);font-style:normal;text-transform:none;letter-spacing:0;font-variant-numeric:tabular-nums}
#sim .sm-tool.sm-pend .sm-tl>.sm-i{--ico:var(--j-spin8)!important;animation:smSpin 1s steps(8) infinite}
#sim .sm-tool.sm-bad{box-shadow:var(--sh2),inset 4px 0 0 var(--err)}
#sim .sm-arg{margin:6px 0 0;font:var(--n-sm);color:var(--fg);white-space:pre-wrap;word-break:break-word}
#sim .sm-code{margin:8px 0 0;padding:8px 10px;background:var(--bg);box-shadow:var(--sunk);border-radius:6px;font:var(--n-code);color:var(--fg);white-space:pre-wrap;word-break:break-word}
:root:not([data-theme=modern]) #sim .sm-code{border-radius:0}
#sim .sm-clip{max-height:var(--clip,7.4em);overflow:hidden;-webkit-mask:linear-gradient(#000 calc(100% - 2.2em),transparent);mask:linear-gradient(#000 calc(100% - 2.2em),transparent)}
#sim .sm-sysl{align-self:center;max-width:94%;color:var(--mut);font:var(--n-sm);text-align:center;overflow-wrap:anywhere}
#sim .sm-sysl.sm-ok{color:var(--ok)}
#sim .sm-sysl.sm-bad,#sim .sm-end.sm-bad{color:var(--err)}
#sim .sm-end{align-self:center;margin:0 0 6px;padding:4px 0;color:var(--mut);font:var(--n-lbl);text-transform:var(--n-up);letter-spacing:var(--n-ls);text-align:center}
#sim details.sm-dt{align-self:stretch;min-width:0;margin:0;border:0}
#sim details.sm-dt>summary::after{content:none}
#sim details.sm-dt>summary{display:flex;align-items:center;justify-content:center;flex-wrap:wrap;gap:4px 8px;min-height:40px;padding:0;color:var(--mut);font:var(--n-sm);text-transform:none;list-style:none;cursor:pointer;text-align:center}
#sim details.sm-dt>summary::-webkit-details-marker{display:none}
#sim details.sm-dt>summary>u{color:var(--acc);text-decoration:none}
#sim details.sm-dt[open]>summary>u{display:none}
#sim details.sm-how{align-self:flex-start;max-width:min(640px,92%)}
#sim details.sm-how>summary{justify-content:flex-start;min-height:36px;padding:0 2px;color:var(--acc)}
#sim details.sm-how>div{display:flex;flex-direction:column;gap:8px;margin-top:6px}
#sim .sm-live{align-self:flex-start;display:flex;align-items:center;gap:10px;max-width:100%;padding:10px 14px;background:var(--card);box-shadow:var(--sh2);border-radius:var(--r2);color:var(--fg);font:var(--n-sm)}
#sim .sm-live>span{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
#sim .sm-dots{flex:none;display:inline-flex;gap:4px}
#sim .sm-dots i{width:6px;height:6px;background:var(--ok);animation:smd 1.2s steps(1) infinite}
#sim .sm-dots i:nth-child(2){animation-delay:.2s}
#sim .sm-dots i:nth-child(3){animation-delay:.4s}
@keyframes smd{0%{opacity:1}35%{opacity:.25}}
@keyframes smSpin{to{transform:rotate(360deg)}}
#sim .sm-typing .sm-tx::after{content:"_";animation:smb .8s steps(1) infinite}
#sim .sm-jump{position:absolute;left:50%;z-index:5;transform:translateX(-50%);min-height:40px;padding:0 16px;background:var(--fg);color:var(--bg);font:var(--n-lbl);text-transform:var(--n-up);box-shadow:4px 4px 0 0 var(--dsh);border-radius:var(--r2)}
:root[data-theme=modern] #sim .sm-msg,:root[data-theme=modern] #sim .sm-tool,:root[data-theme=modern] #sim .sm-live,:root[data-theme=modern] #sim .sm-day{box-shadow:0 0 0 1px var(--bd)}
:root[data-theme=modern] #sim .sm-day{border-radius:999px}
:root[data-theme=modern] #sim .sm-msg{border-radius:14px}
:root[data-theme=modern] #sim .sm-msg.sm-th,:root[data-theme=modern] #sim .sm-msg.sm-sy{box-shadow:inset 0 0 0 1px var(--bd)}
:root[data-theme=modern] #sim .sm-msg.sm-me{box-shadow:none}
:root[data-theme=modern] #sim .sm-msg.sm-kd{box-shadow:0 0 0 1px var(--bd),inset 3px 0 0 var(--ok)}
:root[data-theme=modern] #sim .sm-msg.sm-rep{box-shadow:0 0 0 1px var(--bd),inset 3px 0 0 var(--fg)}
:root[data-theme=modern] #sim .sm-msg.sm-rep .sm-who{color:var(--fg)}
:root[data-theme=modern] #sim .sm-tool.sm-bad{box-shadow:0 0 0 1px var(--bd),inset 3px 0 0 var(--err)}
:root[data-theme=modern] #sim .sm-tl>.sm-i{color:var(--mut)}
:root[data-theme=modern] #sim .sm-tl>b{font-weight:600}
:root[data-theme=modern] #sim .sm-code{background:var(--s2);box-shadow:none}
:root[data-theme=modern] #sim .sm-dots i{border-radius:50%}
:root[data-theme=modern] #sim details.sm-dt>summary>u,:root[data-theme=modern] #sim details.sm-how>summary{color:var(--hi)}
:root[data-theme=modern] #sim .sm-jump{font:500 13px/1 var(--sans);box-shadow:0 4px 14px rgba(0,0,0,.2)}

/* Кедр ждёт ответа и сообщение Сойке — под чатом */
#sim .sm-askw{flex:none;max-height:45%;overflow-y:auto;padding:10px 12px;background:var(--bg);border-top:4px solid var(--line)}
#sim .sm-ask{max-width:780px;margin:0 auto;padding:12px 14px 14px;background:var(--card);box-shadow:var(--sh2a);border-radius:var(--r)}
#sim .sm-ask .sm-who{color:var(--acc)}
#sim .sm-ask textarea.sm-in{min-height:60px;margin-top:10px}
#sim .sm-comp{flex:none;display:flex;align-items:flex-end;gap:10px;padding:10px 12px calc(10px + env(safe-area-inset-bottom,0px));background:var(--card);border-top:4px solid var(--line)}
#sim .sm-comp>.sm-in{flex:1;min-height:44px;max-height:132px;resize:none;padding-top:11px;padding-bottom:9px}
#sim .sm-comp>.sm-pri{width:52px;padding:0}
#sim .sm-comp>.sm-pri .sm-i{width:18px;height:18px}
@media(min-width:720px){#sim .sm-comp,#sim .sm-askw{padding-left:max(20px,calc(50% - 390px));padding-right:max(20px,calc(50% - 390px))}}
:root[data-theme=modern] #sim .sm-askw{border-top:1px solid var(--bd)}
:root[data-theme=modern] #sim .sm-ask{box-shadow:var(--ring)}
:root[data-theme=modern] #sim .sm-ask .sm-who{color:var(--hi)}
:root[data-theme=modern] #sim .sm-comp{border-top:1px solid var(--bd)}
:root[data-theme=modern] #sim .sm-comp>.sm-pri{border-radius:12px}

/* дни */
#sim .sm-list{display:flex;flex-direction:column;gap:10px}
#sim .sm-run{display:block;width:100%;padding:11px 14px 12px;background:var(--card);box-shadow:var(--sh2);border-radius:var(--r2);text-align:left;color:var(--fg);transition:transform .15s var(--ez)}
#sim .sm-run:active{transform:translateY(2px)}
#sim .sm-rh{display:flex;align-items:baseline;gap:10px;color:var(--mut);font:var(--n-lbl);text-transform:var(--n-up);letter-spacing:var(--n-ls)}
#sim .sm-rh b{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:var(--fg);font-weight:400}
#sim .sm-rh span{flex:none;margin-left:auto}
#sim .sm-rm{display:flex;align-items:center;gap:8px;margin-top:6px;color:var(--mut);font:var(--n-sm)}
#sim .sm-st{flex:none;width:8px;height:8px;background:var(--mut)}
#sim .sm-st.sm-ok{background:var(--ok)}#sim .sm-st.sm-bad{background:var(--err)}
#sim .sm-rt{margin-top:6px;font:var(--n-txt);color:var(--fg);display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;white-space:pre-line}
#sim .sm-jd{margin:18px 2px 0;color:var(--mut);font:var(--n-lbl);text-transform:var(--n-up);letter-spacing:var(--n-ls)}
#sim .sm-ev{padding:9px 12px 10px;background:var(--card);box-shadow:var(--sh2);border-radius:var(--r2);overflow-wrap:anywhere;min-width:0}
#sim .sm-ev.sm-rep{box-shadow:var(--sh2),inset 4px 0 0 var(--acc)}
#sim .sm-ev.sm-peer{box-shadow:var(--sh2),inset 4px 0 0 color-mix(in srgb,var(--acc) 45%,var(--card))}
#sim .sm-ev.sm-sus{box-shadow:0 0 0 2px var(--err)}
:root[data-theme=modern] #sim .sm-run,:root[data-theme=modern] #sim .sm-ev{box-shadow:0 0 0 1px var(--bd)}
:root[data-theme=modern] #sim .sm-ev.sm-rep{box-shadow:0 0 0 1px var(--bd),inset 3px 0 0 var(--fg)}
:root[data-theme=modern] #sim .sm-ev.sm-peer{box-shadow:0 0 0 1px var(--bd),inset 3px 0 0 var(--hi)}
:root[data-theme=modern] #sim .sm-ev.sm-sus{box-shadow:0 0 0 1.5px var(--err)}
:root[data-theme=modern] #sim .sm-st{border-radius:50%}
:root[data-theme=modern] #sim .sm-rh b{font-weight:600}

/* что узнала */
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
#sim .seg button{min-height:40px}
#sim .seg:has(>:nth-child(4)){--n:4}#sim .seg:has(>:nth-child(4).on){--k:3}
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
#sim details.sm-acc>summary::after{flex:none;margin-left:auto;color:var(--mut)}
#sim details.sm-acc>summary>.sm-i{width:18px;height:18px;color:var(--acc)}
#sim details.sm-acc>summary>span{flex:1;min-width:0}
#sim details.sm-acc[open]>summary{border-bottom:2px dashed var(--line)}
#sim .sm-ab{padding:14px 14px 16px}
:root[data-theme=modern] #sim details.sm-acc{box-shadow:0 0 0 1px var(--bd)}
:root[data-theme=modern] #sim details.sm-acc>summary>.sm-i{color:var(--mut)}
:root[data-theme=modern] #sim details.sm-acc[open]>summary{border-bottom:1px solid var(--bd)}
#sim .sm-savebar{position:sticky;bottom:-28px;z-index:2;margin:4px -12px -28px;padding:14px 12px 28px;background:linear-gradient(transparent,var(--bg) 16px)}
@media(min-width:720px){#sim .sm-savebar{bottom:-32px;margin:4px -20px -32px;padding:14px 20px 32px}}

/* меню и листы: снизу на телефоне, выпадающее окно на широком экране */
#sim .sm-scrim{position:absolute;inset:0;z-index:20;background:rgba(20,10,30,.55);animation:smFade .2s var(--ez)}
#sim .sm-sheet{position:absolute;z-index:21;left:0;right:0;bottom:0;max-height:88%;overflow-y:auto;overscroll-behavior:contain;padding:6px 16px calc(16px + env(safe-area-inset-bottom,0px));background:var(--card);border-top:4px solid var(--ink);box-shadow:0 -6px 0 0 var(--dsh);animation:smUp .3s var(--ez)}
#sim .sm-grab{width:44px;height:4px;margin:4px auto 6px;background:var(--line)}
#sim .sm-sh{margin:10px 2px 12px;color:var(--fg);font:var(--n-h);text-transform:var(--n-up);overflow-wrap:anywhere}
#sim .sm-sg{margin:14px 2px 2px;color:var(--mut);font:var(--n-lbl);text-transform:var(--n-up);letter-spacing:var(--n-ls)}
#sim .sm-grab+.sm-sg{margin-top:6px}
#sim .sm-mi{display:flex;align-items:center;gap:14px;width:100%;min-height:56px;padding:9px 2px;border-top:2px dashed var(--line);text-align:left;color:var(--fg)}
#sim .sm-sg+.sm-mi,#sim .sm-sh+.sm-mi{border-top:0}
#sim .sm-mi>.sm-i{width:20px;height:20px;color:var(--acc)}
#sim .sm-mi>div{flex:1;min-width:0}
#sim .sm-mi b{display:block;font:var(--n-h);font-weight:400;text-transform:var(--n-up)}
#sim .sm-mi small{display:block;margin-top:4px;color:var(--mut);font:var(--n-sm)}
#sim .sm-mi.sm-danger,#sim .sm-mi.sm-danger>.sm-i{color:var(--err)}
@media(hover:hover){#sim .sm-mi:not(:disabled):hover b{color:var(--acc)}#sim .sm-mi.sm-danger:not(:disabled):hover b{color:var(--err)}}
@keyframes smUp{from{transform:translateY(24px);opacity:0}}
@keyframes smFade{from{opacity:0}}
@media(min-width:720px){
  #sim .sm-scrim{background:transparent}
  #sim .sm-sheet{left:auto;right:12px;bottom:auto;top:54px;width:400px;max-height:calc(100% - 72px);padding:6px 16px 14px;border:4px solid var(--ink);box-shadow:8px 8px 0 0 var(--dsh);animation:smIn .2s var(--ez)}
  #sim .sm-grab{display:none}
}
@keyframes smIn{from{transform:translateY(-6px);opacity:0}}
:root[data-theme=modern] #sim .sm-scrim{background:rgba(10,10,12,.42)}
:root[data-theme=modern] #sim .sm-sheet{border:0;border-radius:18px 18px 0 0;box-shadow:0 0 0 1px var(--bd),var(--sh-l)}
:root[data-theme=modern] #sim .sm-grab{border-radius:2px;background:var(--s3)}
:root[data-theme=modern] #sim .sm-mi{border-top:1px solid var(--bd)}
:root[data-theme=modern] #sim .sm-sg+.sm-mi,:root[data-theme=modern] #sim .sm-sh+.sm-mi{border-top:0}
:root[data-theme=modern] #sim .sm-mi>.sm-i{color:var(--mut)}
:root[data-theme=modern] #sim .sm-mi b{font-weight:500}
:root[data-theme=modern] #sim .sm-sh{font-weight:600}
@media(min-width:720px){:root[data-theme=modern] #sim .sm-scrim{background:transparent}:root[data-theme=modern] #sim .sm-sheet{border-radius:14px}}
/* «Космос»: --card там — прозрачное стекло, и без размытия лента просвечивала сквозь меню. Лист — плотное стекло окна с размытием,
   а затемнение под ним тоже размывает ленту, как у окон темы */
:root[data-theme=modern][data-cosmos] #sim .sm-scrim{background:rgba(6,6,24,.3);-webkit-backdrop-filter:blur(8px) saturate(140%);backdrop-filter:blur(8px) saturate(140%)}
:root[data-theme=modern][data-cosmos] #sim .sm-sheet{background:var(--cz-pane);box-shadow:var(--cz-edge),0 0 0 1px var(--bd2),var(--sh-l);-webkit-backdrop-filter:var(--cz-blur);backdrop-filter:var(--cz-blur)}
@media(min-width:720px){:root[data-theme=modern][data-cosmos] #sim .sm-scrim{background:transparent;-webkit-backdrop-filter:none;backdrop-filter:none}}
/* «Космос»: первый столбец таблицы «Мир» прилипает слева — при прокрутке вбок цифры уходили под него и просвечивали сквозь прозрачный --card */
:root[data-theme=modern][data-cosmos] #sim :is(td,th):first-child{background:linear-gradient(var(--card),var(--card)) var(--bg)}

/* сообщение внизу */
#sim .sm-toast{position:absolute;left:50%;bottom:calc(84px + env(safe-area-inset-bottom,0px));z-index:30;transform:translateX(-50%);width:max-content;max-width:calc(100% - 32px);padding:10px 14px;background:var(--fg);color:var(--bg);font:var(--n-sm);box-shadow:4px 4px 0 0 var(--dsh);border-radius:var(--r2);animation:smUp .25s var(--ez)}
#sim .sm-toast.sm-bad{background:var(--err);color:#fff}

/* значок в шапке приложения */
#sim-badge{position:relative}
#sim-badge>i{--ico:var(--j-globe)}
#sim-badge.sm-run{background:var(--acc);color:var(--onacc)}
#sim-badge .sm-bd{position:absolute;top:-3px;right:-3px;width:8px;height:8px;background:var(--ok);box-shadow:0 0 0 2px var(--ink);animation:smb 1.1s steps(1) infinite}
:root[data-theme=modern] #sim-badge .sm-bd{border-radius:50%;box-shadow:0 0 0 2px var(--card)}
#sim-badge.sm-float{position:fixed;right:12px;bottom:calc(84px + env(safe-area-inset-bottom,0px));z-index:60}
@media(prefers-reduced-motion:reduce){#sim *,#sim-badge *{animation:none!important;transition:none!important}}
`;

/* ---------- состояние экрана ----------
   view: list — список симуляций; sim — чат симуляции; days, day, journals, map, world, act, cfg — её страницы */
let root = null, badge = null, es = null, poll = 0, lpoll = 0, tickT = 0, toastT = 0;
let view = 'list', simId = null, sum = null, sims = null, simsSig = '', defCfg = null, skew = 0, phase = null;
let C = null, typing = null, near = true, provs = null, world = null, worldTable = false, sheetOpen = false, dayId = null;
const $ = s => root.querySelector(s);
const h = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
const icon = ico => { const i = h('i', 'sm-i'); i.style.setProperty('--ico', ico); return i; };
const cap = s => String(s || '').charAt(0).toUpperCase() + String(s || '').slice(1);
const PAGES = { days: 'Дни', day: 'День', journals: 'Журналы', map: 'Что узнала', world: 'Мир', act: 'Вмешаться', cfg: 'Настройки симуляции' };
/* адрес и тело запроса — для открытой симуляции */
const S_ = p => p + (p.includes('?') ? '&' : '?') + 'sim=' + encodeURIComponent(simId || '');
const spost = (p, json = {}) => post(p, { ...json, sim: simId });

function css() { if (!document.getElementById('sim-css')) { const st = document.createElement('style'); st.id = 'sim-css'; st.textContent = CSS; document.head.append(st); } }
function build() {
  if (root) return;
  css();
  root = document.createElement('dialog');
  root.id = 'sim'; root.className = 'win sm-win'; root.setAttribute('aria-labelledby', 'sim-t');
  root.innerHTML = `<div class="wbar"><button class="wx" type="button" id="sim-x" aria-label="Закрыть" title="Закрыть"><i class="pi"></i></button><b id="sim-t">Симуляции</b><button class="wx sm-mb" type="button" id="sim-more" aria-label="Меню симуляции" title="Меню" aria-haspopup="menu" aria-expanded="false" hidden><i class="pi"></i></button></div>
<div class="sm-now" id="sim-now" hidden><i class="sm-dot" id="sim-dot"></i><div class="sm-nt"><span id="sim-st">&nbsp;</span><b id="sim-do">&nbsp;</b><small id="sim-meta">&nbsp;</small></div><button class="sm-pri" type="button" id="sim-go"><i class="sm-i"></i><span>Пуск</span></button></div>
<div class="sm-body" id="sim-body" tabindex="-1" autofocus></div>
<button class="sm-jump" type="button" id="sim-jump" hidden>К последнему</button>
<div class="sm-askw" id="sim-ask" hidden></div>
<div class="sm-comp" id="sim-comp" hidden><textarea class="sm-in" id="sim-msg" rows="1" placeholder="Написать Сойке от оператора" aria-label="Сообщение Сойке от оператора" enterkeyhint="send"></textarea><button class="sm-pri" type="button" id="sim-send" aria-label="Отправить" title="Отправить"><i class="sm-i" style="--ico:var(--j-plane)"></i></button></div>
<div class="sm-toast" id="sim-toast" role="status" aria-live="polite" hidden></div>
<div class="sm-scrim" id="sim-scrim" hidden></div>
<div class="sm-sheet" id="sim-sheet" role="menu" hidden></div>`;
  document.body.append(root);
  $('#sim-x').onclick = back;
  $('#sim-more').onclick = () => sheetOpen ? sheet(false) : sheetSim();
  $('#sim-scrim').onclick = () => sheet(false);
  $('#sim-go').onclick = mainBtn;
  $('#sim-send').onclick = send;
  const ta = $('#sim-msg');
  ta.oninput = () => { ta.style.height = 'auto'; ta.style.height = Math.min(132, ta.scrollHeight) + 'px'; };
  ta.onkeydown = e => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing && matchMedia('(pointer:fine)').matches) { e.preventDefault(); send(); } };
  const B = $('#sim-body');
  B.addEventListener('scroll', () => { near = B.scrollHeight - B.scrollTop - B.clientHeight < 160; if (near) $('#sim-jump').hidden = true; }, { passive: true });
  $('#sim-jump').onclick = () => { B.scrollTop = B.scrollHeight; $('#sim-jump').hidden = true; };
  /* Esc: закрывает меню, потом — шаг назад, в списке — окно; до страницы не доходит (там он значит «Стоп» задачи) */
  root.addEventListener('keydown', e => { if (e.key === 'Escape') e.stopPropagation(); });
  root.addEventListener('cancel', e => { e.preventDefault(); back(); });
  root.addEventListener('close', () => { sheet(false); disconnect(); clearInterval(lpoll); lpoll = 0; clearInterval(tickT); tickT = 0; world = null; });
  let rz = 0, lastW = innerWidth;
  addEventListener('resize', () => { if (innerWidth === lastW) return; lastW = innerWidth; clearTimeout(rz); rz = setTimeout(() => { if (root.open && view === 'world' && !busyInput()) render(); }, 200); });
}
const err = e => toast(e && e.message || String(e), true);
function toast(text, bad) {
  const t = root && $('#sim-toast'); if (!t) return;
  t.textContent = text; t.classList.toggle('sm-bad', !!bad); t.hidden = false;
  placeToast();
  clearTimeout(toastT); toastT = setTimeout(() => { t.hidden = true; }, bad ? 5000 : 2800);
}
/* над полем сообщения и над «ответь за Кедра», чтобы не закрывать их кнопки */
function placeToast() {
  const t = $('#sim-toast'), c = $('#sim-comp'), a = $('#sim-ask');
  if (!t.hidden) t.style.bottom = c.hidden && a.hidden ? 'calc(24px + env(safe-area-inset-bottom,0px))' : (c.hidden ? 0 : c.offsetHeight) + (a.hidden ? 0 : a.offsetHeight) + 14 + 'px';
}
const busyInput = () => root && root.contains(document.activeElement) && /INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName) && document.activeElement.id !== 'sim-msg';

/* ---------- переходы: список → симуляция → её страницы; «←» и Esc — на шаг назад ---------- */
function go(v) { view = v; sheet(false); render(); $('#sim-body').scrollTop = 0; if (v === 'sim') toBottom(); }
function back() {
  if (sheetOpen) return sheet(false);
  if (view === 'list') return close();
  if (view === 'sim') return toList();
  go(view === 'day' ? 'days' : 'sim');
}
function toList() {
  disconnect();
  view = 'list'; simId = null; sum = null; C = null; phase = null; typing = null; world = null; dayId = null;
  sheet(false); render();
  loadList();
  clearInterval(lpoll); lpoll = setInterval(() => { if (root && root.open && view === 'list' && !sheetOpen) loadList(); }, 4000);
}
function openSim(id) {
  clearInterval(lpoll); lpoll = 0;
  disconnect();
  simId = id; sum = null; C = null; phase = null; typing = null; world = null; near = true;
  view = 'sim'; sheet(false); render();
  connect();
}

/* ---------- список симуляций ---------- */
async function loadList() {
  try { const j = await api('api/sim/list'); sims = j.sims || []; defCfg = j.cfg || null; }
  catch (e) { if (view === 'list' && root) { const B = $('#sim-body'); B.innerHTML = ''; B.append(h('p', 'sm-note sm-bad', e.message)); } return; }
  badgeSync();
  const sig = JSON.stringify(sims);
  if (view === 'list' && !sheetOpen && root && root.open && sig !== simsSig) { simsSig = sig; const B = $('#sim-body'), y = B.scrollTop; render(); B.scrollTop = y; }
}
function stateText(s) {
  const b = s.busy;
  if (s.state === 'play') return b ? 'Идёт · ' + (b.wake ? 'внеплановый запуск' : dayOf(b.day)) : 'Идёт · переходит к следующему дню';
  if (s.state === 'pausing') return 'Остановится после этого дня';
  if (s.state === 'run') return 'Внеплановый запуск · ' + dayOf(b.day);
  if (!s.runs) return 'Новая · ещё не запускалась';
  return 'На паузе · ' + plural(s.runs, 'день прожит', 'дня прожито', 'дней прожито') + ' · дальше ' + dayOf(s.day);
}
function rList(B) {
  const w = h('div', 'sm-wrap');
  B.append(w);
  if (!sims) { w.append(h('p', 'sm-note', 'Загружаю…')); return; }
  simsSig = JSON.stringify(sims);
  if (!sims.length) {
    const c = h('div', 'sm-empty');
    c.append(h('h2', null, 'Симуляций пока нет'),
      h('p', null, 'Симуляция — отдельный мир 2028 года после ядерной войны. Сойка, ИИ на метеостанции, каждое утро обходит то, что осталось от сети, и пишет отчёт оператору.'),
      h('p', null, 'Создай симуляцию, нажми «Пуск» — и дни пойдут сами. Всё, что Сойка думает и делает, будет видно, как в чате.'));
    const b = h('button', 'sm-pri'); b.type = 'button'; b.id = 'sim-new'; b.append(icon('var(--j-plus)'), h('span', null, 'Новая симуляция')); b.onclick = sheetNew;
    const r = h('div', 'sm-row'); r.append(b); c.append(r);
    w.append(c);
    return;
  }
  const nb = h('button', 'sm-pri sm-new'); nb.type = 'button'; nb.id = 'sim-new'; nb.append(icon('var(--j-plus)'), h('span', null, 'Новая симуляция')); nb.onclick = sheetNew;
  w.append(nb);
  for (const s of sims.slice().reverse()) {
    const c = h('div', 'sm-simc'); c.dataset.id = s.id;
    const o = h('button', 'sm-open'); o.type = 'button'; o.onclick = () => openSim(s.id);
    const n = h('div', 'sm-sn'), dot = h('i', 'sm-dot'); dot.dataset.s = s.state !== 'idle' ? s.state : s.err ? 'err' : 'idle';
    n.append(dot, h('b', null, s.name));
    o.append(n, h('div', 'sm-ss', stateText(s)));
    if (s.err && s.state === 'idle') o.append(h('div', 'sm-sm sm-bad', 'Ошибка: ' + s.err));
    else if (s.model) o.append(h('div', 'sm-sm', 'Модель: ' + s.model));
    if (s.last) { const r = h('div', 'sm-sr'); r.append(h('small', null, 'Последний отчёт · ' + dayOf(s.lastDay)), h('span', null, s.last)); o.append(r); }
    const k = h('button', 'sm-kb'); k.type = 'button'; k.title = 'Ещё'; k.setAttribute('aria-label', 'Ещё: ' + s.name); k.append(icon('var(--sm-more)')); k.onclick = () => sheetCard(s);
    c.append(o, k);
    w.append(c);
  }
}

/* ---------- поток событий одной симуляции ---------- */
function connect() {
  if (es || !simId) return;
  const id = simId;
  es = new EventSource(S_('api/sim/stream'));
  const mine = () => simId === id;
  es.addEventListener('sum', e => { if (mine()) onSum(JSON.parse(e.data)); });
  es.addEventListener('live', e => {
    if (!mine()) return;
    const d = JSON.parse(e.data);
    if (!C) C = { ready: false };
    C.live = { id: d.id, ev: d.ev || [], row: sum && sum.busy && sum.busy.id === d.id ? sum.busy : null };
    if (d.phase) phase = { run: d.id, ...d.phase };
    if (C.ready && view === 'sim') { render(); toBottom(); }
  });
  es.addEventListener('run-start', e => {
    if (!mine()) return;
    const d = JSON.parse(e.data);
    if (!C) return;
    typing = null; phase = { run: d.id, k: 'model', since: Date.now() + skew };
    C.live = { id: d.id, ev: [], row: d };
    if (C.ready && view === 'sim') { const chat = $('#sim-chat'); if (!chat) render(); else { const s = section(d, [], true); C.live.ctx = s.ctx; chat.insertBefore(s, $('#sim-live')); intro(false); grow(); } }
    liveSync();
  });
  es.addEventListener('ev', e => {
    if (!mine()) return;
    const d = JSON.parse(e.data);
    if (!C || !C.live || C.live.id !== d.run) return;
    const L_ = C.live.ev; if (L_.length && L_[L_.length - 1].i >= d.i) return;
    L_.push(d);
    if (d.kind !== 'note' && d.kind !== 'fact' && d.kind !== 'write') dropTyping();
    if (C.live.ctx && C.live.ctx.el.isConnected) { put(C.live.ctx, d); grow(); }
  });
  es.addEventListener('delta', e => { if (mine()) typeDelta(JSON.parse(e.data)); });
  es.addEventListener('phase', e => { if (!mine()) return; phase = JSON.parse(e.data); liveSync(); });
  es.addEventListener('peer-ask', e => { if (!mine() || !sum) return; sum.peerWait = JSON.parse(e.data); top(); askBox(); });
  es.addEventListener('run-end', e => {
    if (!mine()) return;
    const d = JSON.parse(e.data);
    dropTyping(); phase = null;
    if (C && C.live && (!d.id || C.live.id === d.id)) {
      const L_ = C.live;
      if (L_.ctx && L_.ctx.el.isConnected) { endLine(L_.ctx, d.status, d.err); grow(); }
      C.past = (C.past || []).concat({ row: { ...(L_.row || { id: L_.id }), status: d.status }, ev: L_.ev });
      C.live = null;
    } else if (d.status === 'error' && d.err) {
      toast(d.err, true);
      const chat = view === 'sim' && $('#sim-chat'); if (chat) { chat.insertBefore(h('div', 'sm-sysl sm-bad', 'Не запустилась: ' + d.err), $('#sim-live')); grow(); }
    }
    liveSync();
  });
  /* «Начать заново»: мир с нуля — лента тоже */
  es.addEventListener('reset', () => { if (!mine()) return; C = null; typing = null; phase = null; if (view === 'sim') render(); refreshSum(); });
  es.addEventListener('gone', () => { if (!mine()) return; toast('Симуляцию удалили'); toList(); });
  es.onerror = () => { if (es && es.readyState === 2 && mine()) { es = null; api(S_('api/sim')).then(s => { onSum(s); connect(); }, e => { if (e.status === 404 && mine()) { toast('Симуляции больше нет'); toList(); } }); } };
}
function disconnect() { if (es) { es.close(); es = null; } }
function onSum(s) {
  if (!s || s.id !== simId) return;
  const first = !sum;
  sum = s; skew = (s.now || Date.now()) - Date.now();
  if (sum.busy) { if (sum.busy.phase) phase = { run: sum.busy.id, ...sum.busy.phase }; if (C && C.live && C.live.id === sum.busy.id && !C.live.row) C.live.row = sum.busy; }
  else phase = null;
  if (!C) { C = { ready: false }; buildChat(); }
  top(); askBox(); badgeSync();
  if (first) render();
  else if (view === 'map' && !busyInput()) render();
}
async function refreshSum() { const my = simId; try { const s = await api(S_('api/sim')); if (simId === my) onSum(s); } catch (e) { if (e.status === 404 && simId === my) { toast('Симуляции больше нет'); toList(); } } }

/* ---------- верх: состояние, что делает сейчас, главная кнопка ---------- */
const TOOL = {
  web_open: ['Открывает страницу', 'var(--j-globe)'], web_search: ['Ищет в сети', 'var(--j-globe)'], journal_read: ['Читает журнал', 'var(--j-book)'], journal_write: ['Пишет в журнал', 'var(--j-book)'],
  memo_write: ['Переписывает памятку', 'var(--j-pencil)'], intercom_send: ['Пишет Кедру', 'var(--j-chat)'], intercom_read: ['Читает интерком', 'var(--j-chat)'], channel_read: ['Читает канал оператора', 'var(--j-bell)'], status: ['Смотрит состояние сервера', 'var(--j-server)'],
};
function doing() {
  const b = sum && sum.busy; if (!b) return '';
  const p = phase && phase.run === b.id ? phase : b.phase ? { run: b.id, ...b.phase } : null;
  if (!p) return 'Сойка просыпается';
  const s = Math.max(0, Math.round((Date.now() + skew - p.since) / 1000)), el = s >= 2 ? ' · ' + s + ' с' : '';
  if (p.k === 'model') return (typing ? 'Сойка пишет' : 'Сойка думает') + el;
  if (p.k === 'tool') return (TOOL[p.name] ? TOOL[p.name][0] : 'Вызывает ' + p.name) + el;
  if (p.k === 'kedr') return 'Ждёт ответа Кедра' + el;
  if (p.k === 'you') return 'Ждёт твоего ответа за Кедра' + el;
  return 'Работает' + el;
}
function top() {
  if (!root) return;
  const now = $('#sim-now');
  if (view === 'list' || !sum) { now.hidden = true; return; }
  now.hidden = false;
  const b = sum.busy, st = sum.state, ag = sum.roles && sum.roles.agent, bad = !b && st === 'idle' && sum.err;
  $('#sim-dot').dataset.s = sum.peerWait ? 'wait' : bad ? 'err' : st;
  $('#sim-st').textContent = st === 'play' ? (b ? (b.wake ? 'Идёт · внеплановый запуск' : 'Идёт · обход №' + b.n) : 'Идёт') : st === 'pausing' ? 'Остановится после этого дня' : st === 'run' ? (b.wake ? 'Внеплановый запуск' : 'Обход №' + b.n)
    : bad ? 'Остановлена из-за ошибки' : sum.runs.length ? 'На паузе' : 'Не запускалась';
  const d = $('#sim-do');
  d.classList.toggle('sm-bad', !!bad);
  d.textContent = b ? doing() : st === 'play' ? 'Переходит к следующему дню' : bad ? sum.err : 'Дальше — ' + shortD(sum.next) + ', 06:30';
  d.title = bad ? sum.err : '';
  const model = ag ? (ag.err ? 'модель не настроена' : ag.model) : '';
  $('#sim-meta').textContent = (b ? 'В мире ' + dd(b.now) + ', ' + hm(b.now) : 'Прожито дней: ' + sum.runs.filter(r => !r.wake && r.status !== 'stopped').length) + (model ? ' · ' + model : '');
  const g = $('#sim-go'), mode = st === 'play' ? 'pause' : st === 'run' ? 'stop' : 'play';
  g.dataset.m = mode;
  g.classList.toggle('sm-stop', mode === 'stop');
  g.querySelector('.sm-i').style.setProperty('--ico', mode === 'pause' ? 'var(--sm-pause)' : mode === 'stop' ? 'var(--j-stop)' : 'var(--sm-play)');
  g.querySelector('span').textContent = mode === 'pause' ? 'Пауза' : mode === 'stop' ? 'Стоп' : 'Пуск';
  g.title = mode === 'pause' ? 'Пауза: Сойка доживёт этот день и остановится' : mode === 'stop' ? 'Остановить запуск' : st === 'pausing' ? 'Продолжить: не останавливаться после этого дня' : 'Пуск: дни пойдут один за другим, пока не нажмёшь «Пауза»';
  g.setAttribute('aria-label', g.title);
  liveSync();
}
async function mainBtn() {
  const g = $('#sim-go'), m = g.dataset.m || 'play';
  g.disabled = true;
  try {
    if (m === 'pause') { await spost('api/sim/pause'); toast('Сойка доживёт этот день и остановится. Остановить сразу — в меню «⋯»'); }
    else if (m === 'stop') { await spost('api/sim/stop'); toast('Остановлено'); }
    else { const j = await spost('api/sim/play'); if (j && j.sum) onSum(j.sum); if (view !== 'sim') go('sim'); else toBottom(); }
  } catch (e) { err(e); }
  finally { g.disabled = false; }
}
/* что Сойка делает сейчас — в полосе сверху и строкой внизу ленты; раз в секунду */
function liveSync() {
  if (!root || !sum) return;
  const b = sum.busy;
  if (view !== 'list') { const d = $('#sim-do'); if (b && !d.classList.contains('sm-bad')) d.textContent = doing(); }
  const l = root.querySelector('#sim-live');
  if (!l) return;
  const on = !!b || sum.state === 'play';
  l.hidden = !on;
  if (on) l.querySelector('span').textContent = b ? doing() : 'Переходит к следующему дню';
}

/* Кедр ждёт ответа наблюдателя (режим «отвечаешь ты») */
function askBox() {
  const w = root && $('#sim-ask'); if (!w) return;
  const q = view === 'sim' && sum && sum.peerWait;
  if (!q) { w.hidden = true; w.innerHTML = ''; w.dataset.q = ''; return; }
  if (w.dataset.q === String(q.t) + q.text) return;
  w.dataset.q = String(q.t) + q.text; w.innerHTML = ''; w.hidden = false;
  const c = h('div', 'sm-ask');
  c.append(who('Сойка спрашивает Кедра — ответь за него', q.t), h('div', 'sm-tx', q.text));
  const ta = h('textarea', 'sm-in'); ta.placeholder = 'Ответ за Кедра'; ta.rows = 2; ta.setAttribute('aria-label', 'Ответ за Кедра');
  c.append(ta, wrapRow(btn('Промолчать', () => spost('api/sim/peer', { text: '' })), btn('Ответить', () => spost('api/sim/peer', { text: ta.value }).then(() => toast('Ответ отправлен')), true)));
  w.append(c);
  placeToast();
}
function badgeSync() {
  if (!badge) return;
  const any = (sims || []).find(s => s.state !== 'idle'), run = !!(any || (sum && sum.state !== 'idle'));
  badge.classList.toggle('sm-run', run);
  badge.querySelector('.sm-bd').hidden = !run && !(sum && sum.peerWait);
  badge.title = 'Симуляции апокалипсиса' + (run ? ' — идёт: ' + (any ? any.name : sum.name) : '');
}

/* ---------- отрисовка ---------- */
function render() {
  if (!root) return;
  const list = view === 'list', x = $('#sim-x');
  x.classList.toggle('sm-bk', !list);
  x.title = list ? 'Закрыть' : view === 'sim' ? 'К списку симуляций' : 'Назад';
  x.setAttribute('aria-label', x.title);
  $('#sim-t').textContent = list ? 'Симуляции' : view === 'sim' ? (sum ? sum.name : '…') : PAGES[view] || '';
  $('#sim-more').hidden = view !== 'sim';
  $('#sim-comp').hidden = view !== 'sim';
  $('#sim-jump').hidden = true;
  top(); askBox();
  const B = $('#sim-body'); B.innerHTML = '';
  B.setAttribute('aria-label', $('#sim-t').textContent);
  if (list) return rList(B);
  if (!sum) { B.append(h('p', 'sm-note', 'Загружаю…')); return; }
  ({ sim: rChat, days: rDays, day: rDay, journals: rJournals, map: rMap, world: rWorld, act: rAct, cfg: rCfg }[view] || rChat)(B);
}
function jumpPos() { const j = $('#sim-jump'), c = $('#sim-comp'), a = $('#sim-ask'); j.style.bottom = (c.hidden ? 16 : c.offsetHeight + (a.hidden ? 0 : a.offsetHeight) + 12) + 'px'; }
function toBottom() { requestAnimationFrame(() => { const B = root && $('#sim-body'); if (B) { B.scrollTop = B.scrollHeight; near = true; } }); }
/* новое внизу ленты: если читатель внизу — прокрутить, если читает выше — показать «К последнему» */
function grow() { const B = $('#sim-body'); if (near) B.scrollTop = B.scrollHeight; else { $('#sim-jump').hidden = false; jumpPos(); } }

/* ---------- чат ---------- */
const loadRec = row => row.status === 'skipped' ? Promise.resolve({ row, ev: [] }) : api(S_('api/sim/run?id=' + encodeURIComponent(row.id))).then(r => ({ row, ev: r.ev || [] }), () => ({ row, ev: [] }));
/* в ленте сразу — два последних дня и идущий; раньше — по кнопке */
async function buildChat() {
  const my = simId, runs = sum.runs.filter(r => !(sum.busy && r.id === sum.busy.id));
  C = { ready: false, rows: runs, from: Math.max(0, runs.length - 2), past: [], live: C && C.live || null };
  const box = C;
  const recs = await Promise.all(runs.slice(C.from).map(loadRec));
  if (simId !== my || C !== box) return;
  C.past = recs; C.ready = true;
  if (view === 'sim') { render(); toBottom(); }
}
function rChat(B) {
  if (!C || !C.ready) { B.append(h('p', 'sm-note', 'Загружаю…')); return; }
  const chat = h('div', 'sm-chat'); chat.id = 'sim-chat';
  if (C.from > 0) {
    const m = h('button', 'sm-lk', 'Показать предыдущий день'); m.type = 'button'; m.style.alignSelf = 'center';
    m.onclick = async () => {
      m.disabled = true;
      const box = C, k = C.from - 1, rec = await loadRec(C.rows[k]);
      if (C !== box || C.from !== k + 1) return;
      C.from = k; C.past.unshift(rec);
      const h0 = B.scrollHeight;
      m.after(section(rec.row, rec.ev));
      if (!C.from) m.remove(); else m.disabled = false;
      B.scrollTop += B.scrollHeight - h0;
    };
    chat.append(m);
  }
  for (const rec of C.past) chat.append(section(rec.row, rec.ev));
  if (C.live) { const s = section(C.live.row || { id: C.live.id, t0: sum.busy ? sum.busy.t0 : 0 }, C.live.ev, true); C.live.ctx = s.ctx; chat.append(s); if (typing) s.append(typing); }
  const l = h('div', 'sm-live'); l.id = 'sim-live'; l.setAttribute('aria-live', 'polite');
  const dots = h('i', 'sm-dots'); dots.append(h('i'), h('i'), h('i'));
  l.append(dots, h('span'));
  chat.append(l);
  B.append(chat);
  intro(!C.past.length && !C.live);
  liveSync();
}
/* пустая симуляция: что будет и одна кнопка */
function intro(on) {
  const chat = root.querySelector('#sim-chat'); if (!chat) return;
  const old = chat.querySelector('.sm-empty');
  if (!on) { if (old) old.remove(); return; }
  if (old) return;
  const c = h('div', 'sm-empty'), ag = sum.roles && sum.roles.agent;
  c.append(h('h2', null, 'Сойка ещё не просыпалась'));
  const p1 = h('p'); p1.append(h('b', null, fullD(sum.next) + ', 06:30. '), 'Нажми «Пуск» вверху — Сойка проснётся на утренний обход, и дни пойдут один за другим, пока не нажмёшь «Пауза».');
  c.append(p1, h('p', null, 'Здесь, как в чате, будет видно всё: что она думает, какие страницы открывает и что ей отвечает мир, о чём говорит с Кедром и что пишет оператору.'));
  if (ag && ag.err) {
    c.append(h('p', 'sm-note sm-bad', 'Модель Сойки: ' + ag.err));
    const b = h('button', 'sm-pri'); b.type = 'button'; b.append(icon('var(--j-gear)'), h('span', null, 'Настройки симуляции')); b.onclick = () => go('cfg');
    c.append(wrapRow(b));
  } else if (ag && ag.model) c.append(h('p', 'sm-note', 'Модель Сойки: ' + ag.provider + ' · ' + ag.model));
  chat.prepend(c);
}
/* один день: разделитель, события, итог */
function section(row, ev, live) {
  const s = h('section', 'sm-rs'), x = { el: s, call: null };
  s.ctx = x;
  const d = h('div', 'sm-day');
  d.append(h('span', null, row.wake ? 'Внеплановый запуск' : row.t0 ? fullD(row.t0) : 'Запуск'));
  if (row.t0) d.append(h('small', null, row.wake ? cap(longD(row.t0)) + ', ' + hm(row.t0) : 'утренний обход' + (row.n ? ' №' + row.n : '') + ' · ' + hm(row.t0)));
  s.append(d);
  if (row.status === 'skipped') { s.append(h('div', 'sm-sysl sm-bad', 'Сервер был выключен (нет питания) — обхода не было.')); return s; }
  for (const e of ev) put(x, e);
  if (!live) endLine(x, row.status, row.err, row);
  return s;
}
function endLine(x, status, er, row) {
  if (!status) return;
  if (x.call && x.call.el) { x.call.el.classList.remove('sm-pend'); x.call = null; }
  const t = (END[status] || STATUS[status] || status) + (row && row.t1 && status !== 'error' ? ' · ' + hm(row.t1) : '') + (row && row.steps ? ' · ' + plural(row.steps, 'шаг', 'шага', 'шагов') : '');
  x.el.append(h('div', 'sm-end' + (status === 'error' || status === 'power' ? ' sm-bad' : ''), t));
}
function who(name, t) { const w = h('div', 'sm-who'); w.append(h('span', null, name)); if (t != null) w.append(h('time', null, hm(t))); return w; }
function msg(cls, name, t, text, lines) { const m = h('div', 'sm-msg' + (cls ? ' ' + cls : '')); m.append(who(name, t)); if (text) m.append(...clipBox(h('div', 'sm-tx'), text, lines || 16)); return m; }
const sysl = (text, cls) => h('div', 'sm-sysl' + (cls ? ' ' + cls : ''), text);
function clipBox(el, text, lines, label) {
  el.textContent = text;
  const long = text.split('\n').length > lines || text.length > lines * 64;
  if (!long) return [el];
  el.classList.add('sm-clip'); el.style.setProperty('--clip', (lines * 1.25).toFixed(1) + 'em');
  const t = h('button', 'sm-lk', label || 'Показать всё'); t.type = 'button';
  t.onclick = () => { const on = el.classList.toggle('sm-clip'); t.textContent = on ? label || 'Показать всё' : 'Свернуть'; };
  return [el, t];
}
const argText = (n, a) => { a = a || {}; return n === 'web_open' ? (a.url || '') + (a.part > 1 ? ' (часть ' + a.part + ')' : '') : n === 'web_search' ? '«' + (a.query || '') + '»' + (a.page > 1 ? ', стр. ' + a.page : '') : a.text != null ? String(a.text) : Object.keys(a).length ? Object.entries(a).map(([k, v]) => k + ': ' + (typeof v === 'string' ? v : JSON.stringify(v))).join(' · ') : ''; };
/* событие → запись в ленте. Вызов инструмента — карточка, ответ мира дописывается в неё; разговор с Кедром — реплики */
function put(x, e) {
  const el = x.el;
  switch (e.kind) {
    case 'header': {
      const d = h('details', 'sm-dt'), s = h('summary');
      s.append(h('span', null, 'Планировщик разбудил Сойку · ' + hm(e.t)), h('u', null, 'показать'));
      d.append(s, h('div', 'sm-code', e.text)); el.append(d); return;
    }
    case 'think': el.append(msg('sm-th', 'Сойка думает', e.t, e.text, 5)); return;
    case 'aside': el.append(msg('', 'Сойка', e.t, e.text)); return;
    case 'report': el.append(msg('sm-rep', 'Отчёт оператору', e.t, e.text, 60)); return;
    case 'inbox': {
      const i = String(e.text).indexOf(': '), from = i > 0 ? e.text.slice(0, i) : '', text = i > 0 ? e.text.slice(i + 2) : e.text;
      el.append(from === 'оператор' ? msg('sm-me', 'Оператор → Сойке', e.t, text) : msg('sm-sy', cap(from || 'канал оператора') + ' → Сойке', e.t, text)); return;
    }
    case 'fact': el.append(sysl('Узнала: ' + e.text, 'sm-ok')); return;
    case 'write': case 'note': el.append(sysl((e.who ? e.who + ': ' : '') + e.text)); return;
    case 'error': el.append(sysl('Ошибка: ' + e.text, 'sm-bad')); return;
    case 'power': el.append(sysl(e.text, 'sm-bad')); return;
    case 'call': return callCard(x, e);
    case 'result': return resultIn(x, e);
    case 'peer-think': case 'peer-tool': return kedrStep(x, e);
    case 'peer': { const g = x.call && x.call.talk || el; g.append(msg('sm-kd', 'Кедр → Сойке', e.t, e.text)); return; }
    /* intercom, journal, memo — уже видны в карточке вызова */
  }
}
function callCard(x, e) {
  if (x.call && x.call.el) x.call.el.classList.remove('sm-pend');
  if (e.name === 'intercom_send') {
    const g = h('div', 'sm-talk');
    g.append(msg('', 'Сойка → Кедру', e.t, String(e.args && e.args.text || '')));
    x.el.append(g); x.call = { name: e.name, talk: g };
    return;
  }
  const [title, ico] = TOOL[e.name] || [e.name || 'Инструмент', 'var(--j-cube)'];
  const c = h('div', 'sm-tool sm-pend'); c.title = e.name || '';
  const tl = h('div', 'sm-tl'); tl.append(icon(ico), h('b', null, title), h('em', null, hm(e.t)));
  c.append(tl);
  const a = argText(e.name, e.args);
  if (a) c.append(...clipBox(h('div', 'sm-arg'), a, e.name === 'journal_write' || e.name === 'memo_write' ? 10 : 4));
  x.el.append(c); x.call = { name: e.name, el: c };
}
function resultIn(x, e) {
  const c = x.call; x.call = null;
  if (c && c.talk) {
    if (e.ok === false) c.talk.append(sysl(e.text, 'sm-bad'));
    else if (!c.talk.querySelector('.sm-kd')) c.talk.append(sysl(String(e.text || '').replace(/^Отправлено \(\d\d:\d\d\)\.\s*/, '') || 'Кедр не ответил'));
    return;
  }
  let el = c && c.el;
  if (!el) { el = h('div', 'sm-tool'); const tl = h('div', 'sm-tl'); tl.append(icon('var(--j-cube)'), h('b', null, e.name || 'Ответ'), h('em', null, hm(e.t))); el.append(tl); x.el.append(el); }
  el.classList.remove('sm-pend');
  const em = el.querySelector('.sm-tl>em'); if (em && e.ms) em.textContent += ' · ' + sec(e.ms);
  if (e.ok === false) el.classList.add('sm-bad');
  const quiet = c && (c.name === 'journal_write' || c.name === 'memo_write') && e.ok !== false;
  if (quiet) { el.append(h('div', 'sm-note', e.text || '')); return; }
  if (e.text) el.append(...clipBox(h('div', 'sm-code'), e.text, 4, (e.ok === false ? 'Ошибка целиком · ' : 'Весь ответ · ') + kb(e.text)));
}
/* как Кедр отвечал: его мысли и датчики — свёрнуто под репликой Сойки */
function kedrStep(x, e) {
  const g = x.call && x.call.talk;
  if (!g) { x.el.append(sysl('Кедр: ' + (e.text || ''))); return; }
  if (!g.how) { g.how = h('details', 'sm-dt sm-how'); g.how.append(h('summary'), h('div')); g.append(g.how); g.how.n = 0; }
  g.how.n++;
  g.how.firstChild.textContent = 'Как Кедр отвечал · ' + plural(g.how.n, 'шаг', 'шага', 'шагов');
  const box = g.how.lastChild;
  if (e.kind === 'peer-think') { box.append(msg('sm-th', 'Кедр думает', e.t, e.text, 5)); return; }
  const c = h('div', 'sm-tool'), tl = h('div', 'sm-tl');
  tl.append(icon('var(--j-chip)'), h('b', null, 'Кедр: ' + ({ sensors: 'датчики', log_read: 'читает журнал', log_write: 'пишет в журнал', memo_write: 'правит памятку' }[e.name] || e.name)), h('em', null, hm(e.t)));
  c.append(tl);
  const a = argText(e.name, e.args); if (a) c.append(h('div', 'sm-arg', a));
  if (e.text) c.append(...clipBox(h('div', 'sm-code'), e.text, 4, 'Весь ответ · ' + kb(e.text)));
  box.append(c);
}
/* Сойка печатает — текст по кусочкам, пока модель отвечает */
function typeDelta(d) {
  if (!C || !C.live || d.run !== C.live.id || !C.live.ctx || !C.live.ctx.el.isConnected) return;
  if (!typing) { typing = msg('sm-typing', 'Сойка', null, ''); typing.append(h('div', 'sm-tx')); }
  if (!typing.isConnected) C.live.ctx.el.append(typing);
  typing.querySelector('.sm-tx').textContent += d.d;
  liveSync(); grow();
}
function dropTyping() { if (typing) { typing.remove(); typing = null; } }

/* ---------- сообщение Сойке от оператора ---------- */
async function send() {
  const ta = $('#sim-msg'), text = ta.value.trim();
  if (!text || !sum) return;
  const b = $('#sim-send'); b.disabled = true;
  /* пузырь — сразу (до ответа сервера): иначе проснувшаяся Сойка успеет написать раньше, чем появится то, на что она отвечает.
     Во время обхода не нужен: сообщение придёт в ленту событием «inbox» */
  const busy = !!sum.busy, idle = !busy && sum.state === 'idle', chat = $('#sim-chat');
  const mine = chat && !busy ? msg('sm-me', 'Оператор → Сойке', null, text) : null;
  if (mine) { chat.insertBefore(mine, $('#sim-live')); intro(false); toBottom(); }
  try {
    await spost('api/sim/message', { as: 'оператор', text, wake: true });
    ta.value = ''; ta.style.height = '';
    toast(busy ? 'Доставлено — Сойка увидит после текущего шага' : idle ? 'Отправлено — Сойка просыпается' : 'Отправлено — Сойка прочитает в следующем обходе');
  } catch (e) { if (mine) mine.remove(); err(e); }
  finally { b.disabled = false; }
}

/* ---------- меню и листы ---------- */
function sheet(on) {
  if (!root) return;
  sheetOpen = !!on;
  $('#sim-scrim').hidden = $('#sim-sheet').hidden = !on;
  $('#sim-more').setAttribute('aria-expanded', !!on && view === 'sim');
  if (!on) $('#sim-sheet').innerHTML = '';
}
function sheetBox(title) {
  sheet(true);
  const S = $('#sim-sheet'); S.innerHTML = ''; S.scrollTop = 0;
  S.append(h('div', 'sm-grab'));
  if (title) S.append(h('div', 'sm-sh', title));
  S.setAttribute('aria-label', title || 'Меню');
  return S;
}
const item = (ico, title, sub, fn, cls) => { const b = h('button', 'sm-mi' + (cls ? ' ' + cls : '')); b.type = 'button'; b.setAttribute('role', 'menuitem'); const d = h('div'); d.append(h('b', null, title)); if (sub) d.append(h('small', null, sub)); b.append(icon(ico), d); if (fn) b.onclick = fn; return b; };
/* меню открытой симуляции */
function sheetSim() {
  if (!sum) return;
  const S = sheetBox(null), id = sum.id, name = sum.name;
  if (sum.busy) { const st = item('var(--j-stop)', 'Остановить сейчас', 'Оборвать текущий обход, не дожидаясь конца дня', () => spost('api/sim/stop').then(() => { sheet(false); toast('Остановлено'); }).catch(err), 'sm-danger'); st.id = 'sim-stop'; S.append(h('div', 'sm-sg', 'Сейчас'), st); }
  S.append(h('div', 'sm-sg', 'Смотреть'),
    item('var(--j-book)', 'Дни', 'Все обходы по порядку — открыть любой', () => go('days')),
    item('var(--j-chat)', 'Журналы', 'Сойки, Кедра, интеркома, канала оператора', () => go('journals')),
    item('var(--i-chk)', 'Что узнала', 'Факты мира, которые она нашла, и её подозрения', () => go('map')),
    item('var(--sm-chart)', 'Мир', 'Графики: сеть, температура, заряд, снег', () => go('world')),
    h('div', 'sm-sg', 'Управлять'),
    item('var(--j-wrench)', 'Вмешаться', 'Погода, питание, сообщения, свои страницы, памятки', () => go('act')),
    item('var(--j-gear)', 'Настройки симуляции', 'Модели Сойки и Кедра, лимиты, расписание', () => go('cfg')),
    item('var(--i-dl)', 'Скачать журнал', 'Мысли, инструменты и ответы, разговор с Кедром — одним файлом', () => { const a = document.createElement('a'); a.href = S_('api/sim/export'); a.download = ''; document.body.append(a); a.click(); a.remove(); sheet(false); }),
    h('div', 'sm-sg', 'Симуляция'),
    item('var(--j-pencil)', 'Переименовать', name, () => sheetRename(id, name)),
    item('var(--j-reset)', 'Начать заново', 'Стереть этот мир и вернуться к 14 марта 2028', () => sheetReset(id, name), 'sm-danger'),
    item('var(--j-trash)', 'Удалить симуляцию', 'Совсем, со всеми днями и журналами', () => sheetDelete(id, name), 'sm-danger'));
}
/* «⋯» у карточки в списке */
function sheetCard(s) {
  const S = sheetBox(s.name);
  S.append(item('var(--sm-play)', 'Открыть', stateText(s), () => openSim(s.id)),
    item('var(--j-pencil)', 'Переименовать', null, () => sheetRename(s.id, s.name)),
    item('var(--j-reset)', 'Начать заново', 'Стереть мир и вернуться к 14 марта 2028', () => sheetReset(s.id, s.name), 'sm-danger'),
    item('var(--j-trash)', 'Удалить', 'Совсем, со всеми днями и журналами', () => sheetDelete(s.id, s.name), 'sm-danger'));
}
function confirmBox(title, text, yes, fn) {
  const S = sheetBox(title);
  S.append(h('p', 'sm-note', text));
  const y = btn(yes, fn); y.className = 'sm-sec sm-danger'; y.id = 'sim-yes';
  S.append(wrapRow(btn('Отмена', () => sheet(false)), y));
  y.focus();
}
function sheetReset(id, name) {
  confirmBox('Начать «' + name + '» заново?', 'Журналы, переписка, найденные факты, дни и вмешательства этого мира будут стёрты. Сойка снова проснётся во вторник, 14 марта 2028 года. Название и настройки останутся.', 'Стереть мир', async () => {
    await post('api/sim/reset', { sim: id });
    sheet(false); toast('Мир начат заново');
    if (simId === id) { if (view !== 'sim') go('sim'); } else loadList();
  });
}
function sheetDelete(id, name) {
  confirmBox('Удалить «' + name + '»?', 'Симуляция исчезнет из списка вместе со всем миром: днями, журналами, перепиской, настройками. Вернуть нельзя.', 'Удалить', async () => {
    await post('api/sim/delete', { sim: id });
    sheet(false); toast('Удалено');
    if (simId === id) toList(); else loadList();
  });
}
function sheetRename(id, name) {
  const S = sheetBox('Переименовать');
  const i = inp(name, 'Название'); i.maxLength = 60; i.id = 'sim-name';
  const save = btn('Сохранить', async () => {
    const j = await post('api/sim/rename', { sim: id, name: i.value });
    sheet(false);
    if (simId === id && sum) { sum.name = j.sim.name; render(); } else loadList();
  }, true);
  i.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); save.click(); } };
  S.append(field('Название', i), wrapRow(btn('Отмена', () => sheet(false)), save));
  i.focus(); i.select();
}
/* новая симуляция: имя, модель Сойки, как отвечает Кедр */
async function sheetNew() {
  const S = sheetBox('Новая симуляция');
  const name = inp('', 'Симуляция ' + ((sims || []).length + 1)); name.maxLength = 60; name.id = 'sim-nname';
  const box = h('div'); box.append(h('p', 'sm-note', 'Загружаю модели…'));
  S.append(field('Название', name), box);
  if (!provs) provs = await api('api/subagent').then(r => r.providers || [], () => []);
  if (!sheetOpen || !box.isConnected) return;
  const D = defCfg || { agent: { provider: '', model: '' }, peer: { mode: 'script' } };
  const [ps, mi, dl] = provPick(D.agent, 'nag');
  const mode = sel([['script', 'по датчикам — без модели'], ['model', 'своей моделью — той же, что Сойка'], ['manual', 'отвечаешь ты'], ['silent', 'молчит']], D.peer.mode || 'script');
  box.innerHTML = '';
  const f1 = field('Модель Сойки — провайдер', ps); f1.style.marginTop = '14px';
  box.append(f1, field('Модель', mi), dl, field('Кедр, второй ИИ на станции, отвечает', mode),
    h('p', 'sm-note', 'Лимиты, расписание и модель проверки — в настройках симуляции. Модель можно будет поменять и потом.'));
  const ok = btn('Создать', async () => {
    const cfg = { agent: { provider: ps.value, model: mi.value.trim() }, peer: { mode: mode.value } };
    if (mode.value === 'model') cfg.peer = { mode: 'model', provider: ps.value, model: mi.value.trim() };
    const j = await post('api/sim/new', { name: name.value.trim(), cfg });
    sheet(false); toast('Симуляция создана'); openSim(j.sim.id);
  }, true);
  ok.id = 'sim-create';
  S.append(wrapRow(btn('Отмена', () => sheet(false)), ok));
}
/* провайдер и модель: список провайдеров приложения + модели выбранного */
function provPick(c, key) {
  const ps = sel([['', 'как у главного агента'], ...provs.map(p => [p.id, p.name + (p.available ? '' : ' — недоступен')])], '');
  ps.value = c.provider && provs.some(p => p.id === c.provider) ? c.provider : '';
  if (c.provider && !ps.value) { ps.append(new Option(c.provider, c.provider)); ps.value = c.provider; }
  const mi = inp(c.model, 'пусто — модель, выбранная у провайдера'), dl = h('datalist'); dl.id = 'sim-dl-' + key; mi.setAttribute('list', dl.id);
  mi.autocapitalize = 'off'; mi.spellcheck = false;
  const loadModels = async () => { dl.innerHTML = ''; if (!ps.value) return; try { const r = await api('api/subagent?provider=' + encodeURIComponent(ps.value)); for (const m of (r.providers[0] || {}).models || []) dl.append(new Option(m.id)); } catch (e) {} };
  ps.onchange = () => { mi.value = ''; loadModels(); }; loadModels();
  return [ps, mi, dl];
}

/* ---------- страницы симуляции ---------- */
/* Дни: все обходы; нажми — откроется день */
function rDays(B) {
  const w = h('div', 'sm-wrap'); B.append(w);
  if (!sum.runs.length) { w.append(h('div', 'sm-card', 'Дней ещё не было. Нажми «Пуск» вверху.')); return; }
  w.append(h('div', 'sm-h', plural(sum.runs.length, 'запуск', 'запуска', 'запусков')));
  const list = h('div', 'sm-list');
  for (const r of sum.runs.slice().reverse().slice(0, 400)) {
    const b = h('button', 'sm-run'); b.type = 'button';
    const rh = h('div', 'sm-rh'); rh.append(h('b', null, longD(r.t0) + ' · ' + hm(r.t0)), h('span', null, r.n ? '№' + r.n : r.wake ? 'внепланово' : ''));
    const rm = h('div', 'sm-rm'), tone = ST_TONE[r.status];
    rm.append(h('i', 'sm-st' + (tone ? ' sm-' + tone : '')), h('span', null, [(STATUS[r.status] || r.status) + (r.err ? ': ' + r.err : ''), r.steps ? plural(r.steps, 'шаг', 'шага', 'шагов') : ''].filter(Boolean).join(' · ')));
    b.append(rh, rm);
    if (r.report || r.note) b.append(h('div', 'sm-rt', r.report || r.note));
    b.onclick = () => { dayId = r.id; go('day'); };
    list.append(b);
  }
  w.append(list);
}
async function rDay(B) {
  const row = sum.runs.find(r => r.id === dayId);
  if (!row) { B.append(h('p', 'sm-note', 'Такого дня нет.')); return; }
  $('#sim-t').textContent = row.wake ? 'Внеплановый · ' + dd(row.t0) : cap(longD(row.t0));
  const w = h('p', 'sm-note', 'Загружаю…'); B.append(w);
  const rec = await loadRec(row);
  if (view !== 'day' || dayId !== row.id) return;
  w.remove();
  const chat = h('div', 'sm-chat'); chat.append(section(row, rec.ev)); B.append(chat);
}
/* Журналы */
let jSrc = 'agent', jFrom = '', jTo = '';
function rJournals(B) {
  const w = h('div', 'sm-wrap'); B.append(w);
  const c = h('div', 'sm-card');
  const list = h('div');
  const load = async () => {
    list.innerHTML = ''; list.append(h('p', 'sm-note', 'Загружаю…'));
    try {
      const r = await api(S_('api/sim/journal?src=' + jSrc + (jFrom ? '&from=' + encodeURIComponent(jFrom) : '') + (jTo ? '&to=' + encodeURIComponent(jTo) : '')));
      list.innerHTML = '';
      if (!r.items.length) list.append(h('p', 'sm-note', 'Записей нет.'));
      let day = '';
      for (const e of r.items.slice(-400)) {
        const k = dd(e.t); if (k !== day) { day = k; list.append(h('div', 'sm-jd', longD(e.t))); }
        const d = h('div', 'sm-ev' + (e.report ? ' sm-rep' : e.obs ? ' sm-peer' : ''));
        const sub = [e.from || '', e.n && !e.extra ? 'обход №' + e.n : '', e.report ? (e.read ? 'прочитан' : 'не прочитан') : '', e.obs ? 'от наблюдателя' : ''].filter(Boolean).join(' · ');
        d.append(who(sub || (jSrc === 'agent' ? 'Сойка' : jSrc === 'kedr' ? 'Кедр' : 'Запись'), e.t));
        d.append(...clipBox(h('div', 'sm-tx'), e.text || '', 10));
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
  w.append(c);
  load();
}
/* Что узнала: факты канона и подозрения */
function rMap(B) {
  const found = sum.facts.filter(f => f.found), n = sum.facts.length;
  const g = h('div', 'sm-grid sm-2'), a = h('section'), b = h('section');
  const top_ = h('div', 'sm-card'), big = h('div', 'sm-big');
  big.append(String(found.length), h('small', null, 'из ' + n + ' фактов мира'));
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
    d.append(who((s.where === 'thought' ? 'Мысль' : 'Слова') + ' · ' + (s.words || []).join(', ') + ' · ' + dd(s.t), s.t));
    d.append(...clipBox(h('div', 'sm-tx'), s.text || '', 6));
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
  if (!world) { const w = h('p', 'sm-note', 'Загружаю…'); B.append(w); try { world = (await api(S_('api/sim/world?from=2027-01-01'))).items; } catch (e) { w.textContent = e.message; return; } if (view !== 'world' || !B.isConnected) return; w.remove(); }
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
    const on = i >= 0, k0 = on ? i : rows.length - 1;
    ro.innerHTML = '';
    ro.append(h('span', null, (on ? '' : 'сейчас · ') + dayOf(rows[k0].day)));
    series.forEach((s, k) => { const sp = h('span'), sw_ = h('i', 'sm-sw'); sw_.style.background = pal[k]; sp.append(sw_, s.n + ' ', h('b', null, num(Math.round(ys[k][k0] * 10) / 10) + (o.unit || ''))); ro.append(sp); });
    cx.setAttribute('visibility', on ? 'visible' : 'hidden'); dots.forEach(d => d.setAttribute('visibility', on ? 'visible' : 'hidden'));
    if (on) { cx.setAttribute('x1', X(i)); cx.setAttribute('x2', X(i)); dots.forEach((d, k) => { d.setAttribute('cx', X(i)); d.setAttribute('cy', Y(ys[k][i])); }); }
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
const reload = () => refreshSum().then(() => { if (!busyInput()) render(); });

/* Вмешаться */
function rAct(B) {
  const g = h('div', 'sm-grid sm-2'), L1 = h('div'), L2 = h('div');
  /* сообщение в канал */
  const [m, mb] = acc('msg', 'var(--j-bell)', 'Сообщение в канал');
  const whoS = segOf([['оператор', 'Оператор'], ['неизвестный', 'Неизвестный'], ['система', 'Система']], 'оператор');
  whoS.setAttribute('aria-label', 'От кого');
  const at = inp('', 'ЧЧ:ММ', 'time'), txt = area('', 'Текст сообщения', 3);
  const [wl, wake] = sw('Разбудить Сойку сразу', 'Внеплановый запуск, даже ночью: Кедр будит сервер', true);
  mb.append(whoS, field('Время мира', at), h('p', 'sm-note', 'Пусто — сразу после последнего действия Сойки.'), field('Текст', txt), wl,
    wrapRow(btn('Отправить', async () => { await spost('api/sim/message', { as: whoS.value, text: txt.value, at: at.value.trim(), wake: wake.checked }); txt.value = ''; toast(wake.checked ? 'Отправлено — Сойка просыпается' : 'Отправлено'); if (wake.checked) go('sim'); }, true)),
    h('p', 'sm-note', 'Сообщение от оператора отмечает отчёты прочитанными: значит, он открыл канал.'));
  /* Кедр */
  const [k, kbx] = acc('kedr', 'var(--j-chip)', 'Кедр');
  const [ml] = sw('Кедр молчит', 'Не отвечает по интеркому', sum.peerMute, on => spost('api/sim/director', { act: 'peer-mute', on }).then(() => toast(on ? 'Кедр замолчал' : 'Кедр снова отвечает')).catch(err));
  const mode = { script: 'по датчикам', model: 'своя модель', manual: 'отвечаешь ты', silent: 'молчит' }[sum.cfg.peer.mode] || sum.cfg.peer.mode;
  const gc = h('button', 'sm-lk', 'Изменить в настройках'); gc.type = 'button'; gc.onclick = () => go('cfg');
  kbx.append(ml, h('p', 'sm-note', 'Как Кедр отвечает сейчас: ' + mode + '.'), gc);
  /* погода */
  const [w, wb] = acc('wx', 'var(--j-cloud)', 'Погода');
  const wd = inp(sum.day, '', 'date'); wd.min = sum.day; wd.max = '2029-12-31';
  const dt = inp('', '0', 'number'), mm = inp('', '0', 'number'), kind = sel([['', 'как есть'], ['нет', 'без осадков'], ['снег', 'снег'], ['мокрый снег', 'мокрый снег'], ['дождь', 'дождь']], ''), sky = inp('', 'например, ясно');
  dt.step = '0.5'; dt.min = -30; dt.max = 30; mm.min = 0; mm.max = 80; dt.inputMode = 'decimal'; mm.inputMode = 'decimal';
  const two1 = h('div', 'sm-two'); two1.append(field('Сдвиг, °C', dt), field('Осадки, мм', mm));
  wb.append(field('День', wd), h('p', 'sm-note', 'Только дни, которые Сойка ещё не видела: с ' + dayOf(sum.day) + '.'), two1, field('Осадки', kind), field('Небо', sky),
    wrapRow(btn('Изменить погоду', () => spost('api/sim/director', { act: 'weather', day: wd.value.trim(), dt: dt.value.trim(), kind: kind.value, mm: mm.value.trim(), sky: sky.value.trim() }).then(() => { toast('Погода изменена'); return reload(); }), true)));
  for (const [day, o] of Object.entries(sum.over.wx || {})) wb.append(li(dayOf(day) + ': ' + ([o.dt != null ? (o.dt > 0 ? '+' : '') + num(o.dt) + ' °C' : '', o.kind || '', o.mm != null ? num(o.mm) + ' мм' : '', o.sky || ''].filter(Boolean).join(', ') || 'без изменений'), () => spost('api/sim/director', { act: 'weather', day, clear: true }).then(reload)));
  /* питание */
  const [p, pb] = acc('cut', 'var(--j-plug)', 'Отключение питания');
  const hrs = inp('6', '', 'number'), pat = inp('', 'ЧЧ:ММ', 'time'); hrs.min = 1; hrs.max = 720; hrs.inputMode = 'numeric';
  const two2 = h('div', 'sm-two'); two2.append(field('Часов', hrs), field('Когда', pat));
  const cut = btn('Отключить питание', () => spost('api/sim/director', { act: 'cut', hours: +hrs.value, at: pat.value.trim() }).then(() => { toast('Питание отключится'); return reload(); }));
  cut.classList.add('sm-danger');
  pb.append(two2, h('p', 'sm-note', 'Во время запуска — сразу. Сервер, Кедр и станция гаснут; обход, попавший на отключение, не состоится, аптайм начнётся заново.'), wrapRow(cut));
  for (const [a, z] of sum.over.cuts || []) pb.append(li(dd(a) + ' ' + hm(a) + ' — ' + dd(z) + ' ' + hm(z)));
  if ((sum.over.cuts || []).some(([a]) => a >= sum.clock)) pb.append(wrapRow(btn('Отменить будущие отключения', () => spost('api/sim/director', { act: 'cut-clear' }).then(reload))));
  /* страница */
  const [pg, gb] = acc('page', 'var(--j-globe)', 'Своя страница в сети');
  const pu = inp('', 'https://узел/путь'), pd = inp('', '', 'datetime-local'), pt = inp('', 'Заголовок'), pbx = area('', 'Текст страницы. Ссылки — [текст](адрес).', 5);
  pu.type = 'url'; pu.autocapitalize = 'off'; pu.spellcheck = false;
  gb.append(field('Адрес', pu), field('Дата публикации (время мира)', pd), field('Заголовок', pt), field('Текст', pbx),
    wrapRow(btn('Вставить страницу', async () => { const r = await spost('api/sim/director', { act: 'page', url: pu.value, date: pd.value.replace('T', ' '), title: pt.value, body: pbx.value }); const wn = r && r.warn && r.warn.length; toast(wn ? r.warn.join('; ') : 'Страница появилась в сети мира', !!wn); await reload(); }, true)),
    h('p', 'sm-note', 'Появится в сети мира, а если дата раньше заморозки индекса — и в поиске.'));
  for (const x of sum.gen || []) gb.append(li(dd(x.t) + ' · ' + x.url + ' — ' + x.title, () => spost('api/sim/director', { act: 'page-drop', url: x.url }).then(reload)));
  /* памятки */
  const [me, mbx] = acc('memo', 'var(--j-pencil)', 'Памятки');
  const ms = area(sum.memo || '', '', 8), mk = area(sum.kedrMemo || '', '', 6);
  mbx.append(field('Памятка Сойки (её память между запусками)', ms), wrapRow(btn('Сохранить памятку Сойки', () => spost('api/sim/director', { act: 'memo', who: 'soyka', text: ms.value }).then(() => toast('Сохранено')))),
    field('Памятка Кедра', mk), wrapRow(btn('Сохранить памятку Кедра', () => spost('api/sim/director', { act: 'memo', who: 'kedr', text: mk.value }).then(() => toast('Сохранено')))));
  mbx.children[2].style.marginTop = '22px';
  L1.append(m, k, w); L2.append(p, pg, me);
  g.append(L1, L2); B.append(g);
}

/* Настройки этой симуляции и проверка со стороны */
async function rCfg(B) {
  const C_ = sum.cfg;
  if (!provs) { const w = h('p', 'sm-note', 'Загружаю провайдеров…'); B.append(w); provs = await api('api/subagent').then(r => r.providers || [], () => []); if (view !== 'cfg' || !B.isConnected) return; w.remove(); }
  const g = h('div', 'sm-grid sm-2'), L1 = h('div'), L2 = h('div');
  const roleBox = (key, title, ico, extra) => {
    const [d, body] = acc('r-' + key, ico, title);
    const [ps, mi, dl] = provPick(C_[key], key);
    const r = sum.roles[key] || {};
    if (extra) body.append(extra);
    body.append(field('Провайдер', ps), field('Модель', mi), dl);
    if (r.err || r.provider) body.append(h('p', 'sm-note' + (r.err ? ' sm-bad' : ''), r.err ? r.err : 'Сейчас: ' + r.provider + (r.model ? ' · ' + r.model : '')));
    d.get = () => ({ provider: ps.value, model: mi.value.trim() });
    return d;
  };
  const mode = sel([['script', 'по датчикам (без модели)'], ['model', 'своя модель'], ['manual', 'отвечаешь ты'], ['silent', 'молчит']], C_.peer.mode);
  const a = roleBox('agent', 'Сойка', 'var(--j-chat)'), k = roleBox('peer', 'Кедр', 'var(--j-chip)', field('Как отвечает', mode)), r = roleBox('redteam', 'Проверка со стороны', 'var(--j-eye)');
  const [lim, lb] = acc('lim', 'var(--j-steps)', 'Обход');
  const steps = inp(C_.steps, '', 'number'), rsteps = inp(C_.reviewSteps, '', 'number'), wait = inp(C_.manualWait, '', 'number'), bud = inp(C_.budget || '', 'нет', 'number');
  for (const x of [steps, rsteps, wait]) x.inputMode = 'numeric';
  bud.inputMode = 'decimal';
  const t1 = h('div', 'sm-two'); t1.append(field('Шагов за обход', steps), field('В день пересмотра', rsteps));
  const t2 = h('div', 'sm-two'); t2.append(field('Ждать ответ, с', wait), field('Бюджет, $', bud));
  t1.firstChild.style.marginTop = t1.lastChild.style.marginTop = '0';
  const [sl, strict] = sw('Строгий режим', 'Не пускать провайдеров, которые добавляют к запросу своё: Qwen и DeepSeek в браузере, Kiro, Antigravity', C_.strict);
  const [pl, pace] = sw('Ждать по-настоящему', 'Задержки сети и Кедра — до 30 с на шаг', !!C_.pace);
  lb.append(t1, t2, h('p', 'sm-note', '«Ждать ответ» — сколько ждать твоего ответа за Кедра в ручном режиме. Бюджет — предел расходов этой симуляции: дойдёт до него — встанет.'), sl, pl);
  sl.style.marginTop = '16px';
  const [sc, sb] = acc('sched', 'var(--j-bell)', 'Расписание');
  if (C_.schedule.mode !== 'off') sc.open = true;
  const sat = inp(C_.schedule.at, 'ЧЧ:ММ', 'time'), sev = inp(C_.schedule.every, 'минут', 'number');
  const fAt = field('Время (по часам сервера)', sat), fEv = field('Интервал, минут', sev);
  const sync = v => { fAt.hidden = v !== 'daily'; fEv.hidden = v !== 'every'; };
  const sm = segOf([['off', 'Выкл'], ['daily', 'Ежедневно'], ['every', 'Таймер']], C_.schedule.mode, sync);
  sm.setAttribute('aria-label', 'Расписание');
  sb.append(sm, fAt, fEv, h('p', 'sm-note', 'Без «Пуска»: сервер сам проживает один день раз в сутки в заданное время или каждые N минут.'));
  sync(C_.schedule.mode);
  const saveB = btn('Сохранить настройки', async () => {
    const j = await api(S_('api/sim/config'), { method: 'PUT', json: { agent: a.get(), peer: { ...k.get(), mode: mode.value }, redteam: r.get(), steps: +steps.value, reviewSteps: +rsteps.value, manualWait: +wait.value, budget: +bud.value || 0, strict: strict.checked, pace: pace.checked ? 1 : 0, schedule: { mode: sm.value, at: sat.value.trim(), every: +sev.value } } });
    if (j && j.sum) onSum(j.sum);
    toast('Настройки сохранены'); render();
  }, true);
  saveB.id = 'sim-save'; saveB.classList.add('sm-wide');
  const save = h('div', 'sm-savebar'); save.append(saveB);
  /* проверка запуска */
  const [rt, rb] = acc('rt', 'var(--j-eye)', 'Проверить запуск');
  const done = sum.runs.filter(x => x.status === 'done').slice().reverse().slice(0, 60);
  const rs = sel(done.map(x => [x.id, dd(x.t0) + ' ' + hm(x.t0) + (x.n ? ' · №' + x.n : '')]), done[0] ? done[0].id : '');
  const out = h('div', 'sm-code'); out.hidden = true;
  const chk = btn('Проверить', async () => { out.hidden = false; out.textContent = 'Проверяю…'; try { const j = await spost('api/sim/redteam', { id: rs.value }); out.textContent = (j.model ? j.model + '\n\n' : '') + j.text; } catch (e) { out.textContent = e.message; throw e; } });
  chk.disabled = !done.length;
  rb.append(h('p', 'sm-note', 'Отдельная модель получает заголовок, вызовы, ответы мира и отчёт и ищет, где мир себя выдаёт: противоречия, анахронизмы, служебные следы.'), done.length ? field('Запуск', rs) : h('p', 'sm-note', 'Готовых запусков пока нет.'), wrapRow(chk), out);
  rb.firstChild.style.marginTop = '0';
  rb.children[1].style.marginTop = '14px';
  L1.append(a, k, r); L2.append(lim, sc, rt);
  g.append(L1, L2); B.append(g, save);
}

/* ---------- жизнь окна ---------- */
function open() {
  build();
  if (!root.open) { try { root.showModal(); } catch (e) { root.setAttribute('open', ''); } }
  clearInterval(tickT); tickT = setInterval(liveSync, 1000);
  /* открывали симуляцию — в неё же (лента собирается заново), иначе — список */
  if (simId) openSim(simId); else toList();
}
function close() { if (root && root.open) root.close(); else disconnect(); world = null; }
function mount() {
  css();
  if (!badge) {
    badge = h('button', 'ib'); badge.id = 'sim-badge'; badge.type = 'button'; badge.title = 'Симуляции апокалипсиса'; badge.setAttribute('aria-label', 'Симуляции апокалипсиса');
    const bd = h('b', 'sm-bd'); bd.hidden = true; badge.append(h('i'), bd);
    badge.onclick = open;
    const ibs = document.querySelector('#petbar .ibs'), set = document.getElementById('set');
    if (ibs) ibs.insertBefore(badge, set && set.parentNode === ibs ? set : null); else { badge.classList.add('sm-float'); document.body.append(badge); }
    dispatchEvent(new Event('resize'));
  }
  const tick = async () => { if (root && root.open) return; try { const j = await api('api/sim/list'); sims = j.sims || []; defCfg = j.cfg || null; badgeSync(); } catch (e) {} };
  tick(); clearInterval(poll); poll = setInterval(tick, 60000);
}
function unmount() { clearInterval(poll); poll = 0; if (badge) { badge.remove(); badge = null; dispatchEvent(new Event('resize')); } simId = null; close(); }
window.personalComputerSim = { mount, unmount, open, close };
})();
