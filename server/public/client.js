/* ---------- Personal Computer · связь с сервером ----------
   index.html — оформление, компьютер в шапке, чат, проводник; здесь — всё, что говорит с сервером:
   • вход/регистрация (по приглашению);
   • агент работает на сервере в фоне: чат подписан на поток событий и после возвращения
     показывает и прогресс, и итог;
   • вкладка «Терминал» — настоящий терминал сервера (ttyd за авторизацией);
   • в настройках — вкладка «Сервер» (Telegram, прокси, приглашения, пароль, выход, обновления, доступ агента — root) и «Инструменты» (вкл/выкл, MCP, навыки).
   Используем функции основного скрипта (add, md, think, ask…), а не дублируем их. Работу агента (шаги, «думаю», итог)
   показывает компьютер в верхней панели — personalComputerRoom (index.html); в чате остаются только сообщения, файлы и ошибки. */
(() => {
const de = document.documentElement;
de.classList.add('srv');
/* экран загрузки (#boot в index.html): страница на месте — дальше шаги «сервер → вход → модель → чат → агент» двигаем отсюда */
const bt = (k, ...a) => { try { window.personalComputerBoot && personalComputerBoot[k](...a); } catch (e) {} };
bt('go', 'link');

/* ---------- стили серверного режима ---------- */
const css = document.createElement('style');
css.textContent = `
#tty{flex:1;min-height:0;width:100%;border:0;background:var(--tbg);display:block}
.more{align-self:center;display:flex;align-items:center;gap:8px;margin:0 4px;padding:9px 12px;background:var(--card);color:var(--fg);font:7px/1 var(--pf);box-shadow:var(--sh2)}
.more .pi{width:10px;height:6px;--ico:var(--i-up)}.more:hover,.more:focus-visible{color:var(--acc)}
.snote{align-self:center;max-width:92%;padding:6px 12px;color:var(--mut);background:var(--card);font:7px/1.6 var(--pf);box-shadow:var(--sh2);text-align:center}
.m.u .tgm{display:inline-block;margin-left:8px;padding:0 5px;background:var(--onacc);color:var(--acc);font:6px/12px var(--pf)}
#auth .sbody{padding:10px 20px 18px}
#auth .ws{margin:14px 4px 0;color:var(--mut);font-size:10px;line-height:1.7}
#auth .aerr{display:block;margin:14px 4px 0;color:var(--err);font-size:10px;line-height:1.6}#auth .aerr:empty{display:none}
#auth .wtitle{margin:14px 0 4px;text-align:center}
#auth .wfoot{justify-content:space-between}
#p-srv .acct{margin:12px 4px 0;font-size:11px;color:var(--fg);text-transform:none}
#p-srv .tgs{display:block;margin:12px 4px 0;font-size:10px;line-height:1.7;color:var(--fg);text-transform:none}
#p-srv .tgs a{color:var(--acc);word-break:break-all}
#p-srv .row2{display:flex;gap:14px;flex-wrap:wrap;margin-top:16px}
#p-srv .row2 .pbtn{flex:1 1 140px;width:auto}
#p-srv .pbtn.xgo{margin-top:16px}
#p-srv .note{display:block;margin-top:18px;font-size:9px;line-height:1.7;color:var(--mut);word-break:break-all}
[data-act=sretry] .pi{--ico:var(--i-restore)}
.snote .ea{justify-content:center;margin-top:10px}
/* заметка о сжатии контекста: что вошло в сводку — свёрнуто под ней */
.snote .cmpd{margin-top:8px;text-align:left}
.snote .cmpd summary{cursor:pointer;color:var(--acc);text-align:center;list-style:none}
.snote .cmpd summary::-webkit-details-marker{display:none}
.snote .cmpt{max-height:min(360px,50vh);overflow:auto;margin:8px 0 4px;padding:8px 10px;background:var(--bg);color:var(--fg);font:17px/1.25 var(--mono);white-space:pre-wrap;overflow-wrap:anywhere;box-shadow:var(--sh2)}
#queue{display:flex;flex-wrap:wrap;align-items:center;gap:10px 14px;padding:12px 16px 0;background:var(--card)}#queue[hidden]{display:none}
#queue .qh{flex:1 1 100%;display:flex;align-items:center;gap:12px;margin:0 4px;color:var(--mut);font:7px/1.6 var(--pf)}
#queue .qh span{flex:1;min-width:0}#queue .qh .pbtn{flex:none;margin:4px}#queue .qh .pbtn .pi{--ico:var(--i-enter)}
#queue .chip{border-left:4px dashed var(--acc)}#queue .chip .n{color:var(--fg)}
/* ---------- история чатов ---------- */
:root{--j-search:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 10 10' shape-rendering='crispEdges'%3E%3Cpath fill='%23000' fill-opacity='.4' d='M1 1h4v1H1zM1 2h4v1H1zM1 3h4v1H1zM1 4h4v1H1z'/%3E%3Cpath fill='%23000' d='M1 0h4v1H1zM0 1h1v1H0zM5 1h1v1H5zM0 2h1v1H0zM5 2h1v1H5zM0 3h1v1H0zM5 3h1v1H5zM0 4h1v1H0zM5 4h1v1H5zM1 5h4v1H1zM5 6h2v1H5zM6 7h2v1H6zM7 8h2v1H7zM8 9h2v1H8z'/%3E%3C/svg%3E")}
.chist{position:absolute;top:100%;right:8px;z-index:6;display:flex;flex-direction:column;width:min(460px,calc(100% - 16px));max-height:min(680px,calc(100vh - var(--hh,80px) - 96px));max-height:min(680px,calc(100dvh - var(--hh,80px) - 96px));margin-top:12px;background:var(--bg);color:var(--fg);box-shadow:var(--sh4),8px 8px 0 0 var(--dsh);animation:inUp .3s var(--ezb);outline:none}
.chist[hidden]{display:none}
.chist-top{flex:none;display:flex;flex-direction:column;gap:14px;padding:16px 16px 10px}
.chist .chist-new{width:auto;margin:4px;justify-content:flex-start;background:var(--acc);color:var(--onacc);animation:none}
.chist .chist-new:hover:not(:disabled){background:var(--acc);color:var(--onacc);filter:brightness(1.07)}
.chist .chist-new .pi{--ico:var(--j-plus);width:16px;height:16px}
.chist-new span{flex:1;text-align:left}
.chist-new kbd{font:6px/1 var(--pf);opacity:.75;text-transform:none;letter-spacing:0}
.chist-s{display:flex;align-items:center;gap:10px;margin:4px;padding:0 4px 0 12px;background:var(--card);box-shadow:var(--sh3),var(--sunk);transition:box-shadow .2s var(--ez);cursor:text}
.chist-s:focus-within{box-shadow:var(--sh4a),var(--sunk)}
.chist-s>.pi{--ico:var(--j-search);width:14px;height:14px;color:var(--mut)}
.chist-s input{flex:1;min-width:0;padding:12px 0;border:0;background:none;outline:none;font:8px/1.4 var(--pf);color:var(--fg);caret-color:var(--acc);-webkit-appearance:none;appearance:none}
.chist-s input::placeholder{color:var(--mut);opacity:1}
.chist-s input::-webkit-search-cancel-button{display:none}
.chist-x{flex:none;display:flex;padding:9px;color:var(--mut)}.chist-x[hidden]{display:none}.chist-x:hover{color:var(--acc)}
.chist-x .pi{--ico:var(--i-x);width:10px;height:10px}
.chist-l{flex:1 1 auto;min-height:90px;overflow-y:auto;overscroll-behavior:contain;padding:0 12px 12px;scrollbar-width:thin;scrollbar-color:var(--mut) transparent}
.chist-g{position:sticky;top:0;z-index:2;display:flex;align-items:center;gap:10px;margin:0 -12px;padding:12px 16px 8px;background:var(--bg);color:var(--mut);font:7px/1 var(--pf)}
.chist-g::after{content:"";flex:1;height:2px;background:repeating-linear-gradient(90deg,var(--mut) 0 4px,transparent 4px 8px);opacity:.5}
.crow{position:relative;display:flex;align-items:center;gap:12px;min-height:54px;margin:3px 4px;padding:8px 8px 8px 16px;cursor:pointer;outline:none;transition:background-color .15s,opacity .18s,transform .18s var(--ez)}
.crow::before{content:"";position:absolute;left:0;top:7px;bottom:7px;width:4px;background:transparent}
.crow:hover,.crow.sel{background:var(--card)}
.crow.sel{box-shadow:var(--sh2)}
.crow:focus-visible{box-shadow:var(--sh2a,var(--sh2)),0 0 0 4px color-mix(in srgb,var(--acc) 35%,transparent)}
.crow.on{background:var(--card)}.crow.on::before{background:var(--acc)}
.crow.on .crow-t{color:var(--acc)}
.crow.gone{opacity:0;transform:translateX(28px);pointer-events:none}
.crow-m{flex:1;min-width:0;display:flex;flex-direction:column;gap:7px}
.crow-t{display:block;font:8px/1.5 var(--pf);font-weight:400;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.crow-p{display:block;color:var(--mut);font:18px/1 var(--mono);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.crow-p:empty{display:none}
.crow mark{background:color-mix(in srgb,var(--acc) 35%,transparent);color:inherit;padding:0}
.crow-r{flex:none;display:flex;align-items:center;justify-content:flex-end;gap:6px;min-width:46px}
.crow time{color:var(--mut);font:7px/1 var(--pf);white-space:nowrap}
.crow.run time{color:var(--acc)}
.crow.run time::before{content:"";display:inline-block;width:6px;height:6px;margin:0 6px 1px 0;background:var(--acc);animation:hpb 1s steps(2) infinite}
@keyframes hpb{50%{opacity:0}}
.crow-a{display:none;gap:2px}
.crow-a button{display:flex;padding:8px;color:var(--mut)}
.crow-a button:hover,.crow-a button:focus-visible{color:var(--acc);background:var(--bg)}
.crow-a [data-ha=del]:hover,.crow-a [data-ha=del]:focus-visible{color:var(--err)}
.crow-a .pi{width:14px;height:14px}
.crow-a [data-ha=ren] .pi{--ico:var(--j-pencil)}.crow-a [data-ha=del] .pi{--ico:var(--j-trash)}
@media(hover:hover){.crow:hover .crow-a,.crow.sel .crow-a,.crow:focus-within .crow-a{display:flex}.crow:hover time,.crow.sel time,.crow:focus-within time{display:none}}
/* на телефоне наведения нет: время сверху, карандаш и корзина — под ним, всегда под пальцем */
@media(hover:none){.crow{padding-right:2px}.crow-r{flex-direction:column;align-items:flex-end;gap:2px}.crow-a{display:flex}.crow time{padding:4px 8px 0}.crow-a button{padding:9px}}
.crow.edit{cursor:default;background:var(--card);box-shadow:var(--sh2)}
.crow.edit .crow-r{display:none}
.crow-in{display:block;width:100%;margin:0;padding:7px 9px;border:0;background:var(--bg);box-shadow:var(--sh2),var(--sunk);outline:none;font:8px/1.5 var(--pf);color:var(--fg);caret-color:var(--acc)}
.chist-e{margin:30px 18px;color:var(--mut);font:7px/1.9 var(--pf);text-align:center}
.chist-f{flex:none;display:flex;justify-content:space-between;gap:12px;padding:10px 16px 11px;border-top:2px dashed color-mix(in srgb,var(--mut) 55%,transparent);color:var(--mut);font:6px/1.5 var(--pf)}
.chist-f span:empty,.chist-k[hidden]{display:none}
.chist-k{text-align:right}
@media(max-width:560px){.chist{right:6px;width:calc(100% - 12px)}.chist-new kbd,.chist-k{display:none}}
@media(hover:none){.chist-new kbd{display:none}}
/* агент работает в другом чате — плашка над полем ввода */
#busy{display:flex;flex-wrap:wrap;align-items:center;gap:8px 12px;padding:12px 16px 0;background:var(--card)}#busy[hidden]{display:none}
#busy .bi{--ico:var(--j-steps);width:14px;height:14px;color:var(--acc);animation:hpb 1.2s steps(2) infinite}
#busy .bt{flex:1 1 180px;min-width:0;margin:0 4px;color:var(--mut);font:7px/1.6 var(--pf)}
#busy .pbtn{flex:none;margin:4px}#busy .pbtn[hidden]{display:none}
#busy [data-b=go] .pi{--ico:var(--i-enter)}#busy [data-b=stop] .pi{--ico:var(--i-stop)}
#busy.nudge{animation:hpn .42s var(--ez)}#busy.nudge .bt{color:var(--fg)}
@keyframes hpn{20%,60%{transform:translateX(-6px)}40%,80%{transform:translateX(6px)}}
/* «Чат удалён · Вернуть» */
.snack{position:absolute;left:0;right:0;bottom:16px;z-index:4;width:max-content;max-width:calc(100% - 24px);margin:auto;display:flex;align-items:center;gap:10px;padding:4px 4px 4px 14px;background:var(--ink);color:var(--bg);font:7px/1.6 var(--pf);box-shadow:4px 4px 0 0 var(--dsh);animation:inUp .3s var(--ezb);transition:opacity .25s}
.snack[hidden]{display:none}.snack.out{opacity:0}
.snack>span{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.snack .pbtn{flex:none;width:auto;margin:4px;background:var(--acc);color:var(--onacc);box-shadow:none;animation:none}
.snack .pbtn .pi{--ico:var(--i-restore)}
/* переключение чата: старая переписка гаснет, пока не пришла новая */
#msgs{transition:opacity .18s var(--ez)}#msgs.sw{opacity:.3;transition:none}
/* ---------- DeepSeek: проверка «я не робот» ----------
   карточка в чате — окошко, как у ошибки, но цвета темы: это не поломка, а просьба сайта */
.m.e.ck .et{background:var(--acc);color:var(--onacc)}
.m.e.ck .ei{background:var(--acc);-webkit-mask-image:var(--j-shield);mask-image:var(--j-shield)}
.ck-s{display:block;margin-top:8px;color:var(--mut);font:7px/1.8 var(--pf)}.ck-s:empty{display:none}
.m.e.ck .ea{margin-top:12px}
.m.e.ck [data-act=webcheck]{background:var(--acc);color:var(--onacc)}
[data-act=webcheck] .pi{--ico:var(--j-shield)}
.m.e.ck[data-s=try] .ei{animation:blk .5s steps(1) infinite}
.m.e.ck:is([data-s=ok],[data-s=stop],[data-s=fail]) :is(.ck-s,.ea){display:none}
.m.e.ck[data-s=ok] .et{background:var(--ok);color:#fff}.m.e.ck[data-s=ok] .ei{background:var(--ok);-webkit-mask-image:var(--j-check);mask-image:var(--j-check)}
.m.e.ck:is([data-s=stop],[data-s=fail]) .et{background:var(--line);color:var(--mut)}.m.e.ck:is([data-s=stop],[data-s=fail]) .ei{background:var(--mut)}
/* окно проверки: живой экран страницы сайта в браузере на сервере */
dialog.dsw{width:min(1000px,calc(100% - 24px));max-width:none;height:min(900px,calc(100dvh - 24px));max-height:none;margin:auto}
.dsw-b{flex:1;min-height:0;display:flex;flex-direction:column;gap:12px;padding:14px 16px 16px;background:var(--bg)}
.dsw-st{flex:none;display:flex;align-items:center;gap:10px;margin:0 2px;color:var(--fg);font:8px/1.6 var(--pf)}
.dsw-st i{flex:none;width:8px;height:8px;background:var(--mut)}
.dsw-st[data-s=wait] i{background:var(--acc);animation:blk .5s steps(1) infinite}.dsw-st[data-s=live] i{background:var(--acc)}
.dsw-st[data-s=done] i{background:var(--ok)}.dsw-st[data-s=fail] i{background:var(--err)}
.dsw-st span{flex:1;min-width:0}
.dsw-scr{position:relative;flex:1;min-height:0;display:flex;align-items:center;justify-content:center;background:var(--tbg);box-shadow:var(--sh2);overflow:hidden;outline:none;touch-action:none;-webkit-user-select:none;user-select:none}
.dsw-scr[hidden]{display:none}
.dsw-scr img{display:block;max-width:100%;max-height:100%;-webkit-user-drag:none;cursor:default}
.dsw-scr img:not([src]){visibility:hidden}
.dsw-kb{position:absolute;left:8px;bottom:8px;width:2px;height:2px;padding:0;border:0;opacity:0;resize:none;pointer-events:none;font-size:16px}
.dsw-ph{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;pointer-events:none}
.dsw-ph[hidden]{display:none}
.dsw-ph i{width:28px;height:28px;background:var(--acc);-webkit-mask:var(--j-shield) center/contain no-repeat;mask:var(--j-shield) center/contain no-repeat;animation:blk 1s steps(1) infinite}
.dsw-done{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;background:color-mix(in srgb,var(--bg) 70%,transparent);animation:inP .3s var(--ez)}
.dsw-done[hidden]{display:none}
.dsw-done i{width:56px;height:56px;background:var(--ok) var(--j-chkw) center/28px 22px no-repeat;box-shadow:var(--sh4);animation:ipop .45s var(--ezb)}
.dsw-no{flex:1;min-height:0;overflow:auto;padding:4px 2px 2px;font:8px/1.8 var(--pf);color:var(--fg)}
.dsw-no[hidden]{display:none}
.dsw-no b{display:block;margin-bottom:10px;font:9px/1.5 var(--pf);font-weight:400}
.dsw-no p{margin:0 0 12px}.dsw-no .pbtn{width:auto;margin:6px 4px 4px}.dsw-no .pbtn .pi{--ico:var(--j-dl)}
.dsw-no .dsw-alt{margin-top:18px;padding-top:14px;border-top:2px dashed var(--line);color:var(--mut)}
#dsw .wfoot{gap:12px}#dsw .wfoot .lnk[hidden]{display:none}#dsw-ok{margin-left:auto}
#dsw-re{color:var(--mut)}@media(hover:hover){#dsw-re:hover{color:var(--acc)}}
/* браузера нет — окно по содержимому, без пустого экрана */
dialog.dsw.nob{width:min(640px,calc(100% - 24px));height:fit-content}.dsw.nob .dsw-st{display:none}.dsw.nob .dsw-no{flex:none}
/* телефон: окно с экраном сайта — во весь экран; окно-подсказка (нет браузера) — карточкой по центру, длинное прокручивается */
@media(max-width:559px){dialog.dsw:not(.nob){width:100%;height:100dvh;margin:0;border-width:0}.dsw-b{padding:10px 10px 12px}
  dialog.dsw.nob{width:calc(100% - 20px);max-height:calc(100dvh - 20px);margin:auto}.dsw.nob .dsw-b{min-height:0}.dsw.nob .dsw-no{flex:0 1 auto;min-height:0;overflow:auto;overscroll-behavior:contain}
  .dsw-no .hcmd{flex-wrap:wrap}.dsw-no .hcmd code{min-width:0;overflow-wrap:anywhere}}
/* картинка во весь размер (журнал, «Шаги») — окном поверх всего, без новой вкладки */
dialog.imv{width:min(1100px,calc(100% - 24px));max-width:none;max-height:calc(100dvh - 24px);margin:auto}
.imv-b{flex:1;min-height:0;display:flex;align-items:center;justify-content:center;padding:12px;background:var(--bg);overflow:auto}
.imv-b img{display:block;max-width:100%;max-height:calc(100dvh - 170px);object-fit:contain;image-rendering:auto}
#imv .wfoot{gap:12px}#imv-x2{margin-left:auto}#imv-dl{color:var(--mut);text-decoration:none}@media(hover:hover){#imv-dl:hover{color:var(--acc)}}
@media(max-width:559px){dialog.imv{width:100%;height:100dvh;max-height:none;margin:0;border-width:0}.imv-b{padding:6px}}
/* действие в карточке аккаунта и под входом: «Пройти проверку», «Войти в окне DeepSeek» */
.wa-do{display:flex;flex-wrap:wrap;gap:10px;margin:12px 0 0}.wa-do[hidden]{display:none}
.wa-do .pbtn{width:auto;margin:2px}.wa-do .pbtn .pi{--ico:var(--j-shield)}
/* субагент работает: строка в облачке компьютера — «эстафета» из двух пикселей (я → помощник), его модель и шаг.
   Только токены темы (--acc, --fg, --mut, --line, --ink, --bg, шрифт --pf); «Современная» — в theme-modern.css */
.bsa{display:flex;align-items:center;gap:7px;min-width:0;margin:9px 2px 2px;padding:4px 7px;background:var(--bg);color:var(--fg);font:6px/1.2 var(--pf);white-space:nowrap;box-shadow:0 -2px 0 0 var(--ink),0 2px 0 0 var(--ink),-2px 0 0 0 var(--ink),2px 0 0 0 var(--ink)}
.bsa[hidden]{display:none}
.bsi{flex:none;width:5px;height:5px;margin-right:7px;background:var(--acc);box-shadow:7px 0 0 var(--line);animation:bsa .8s steps(1) infinite}
.bsn{flex:none;color:var(--acc);text-transform:uppercase}
.bsm{flex:0 1 auto;min-width:0;overflow:hidden;text-overflow:ellipsis;font-weight:400;color:var(--fg)}
.bss{flex:none;margin-left:auto;color:var(--mut);font-variant-numeric:tabular-nums}.bss:empty{display:none}
@keyframes bsa{50%{background:var(--line);box-shadow:7px 0 0 var(--acc)}}
/* телефон: подпись «Субагент» уже на экране компьютера — место отдаём имени модели */
@media(max-width:719px){.bsa .bsn{display:none}}
/* облачко растёт вниз, за панель; только выше полуэкрана (подгоняет fitBubble ниже) лишние строки уезжают вверх, а если видно больше одной — верхняя
   тает (лесенкой, по-пиксельному); совсем тесно — на время реплики остаётся она. «Современная» — в theme-modern.css */
.bsx{display:block}.bmeta{display:contents}
.rbub .clip{overflow:hidden}
.rbub .clip.fade{-webkit-mask-image:linear-gradient(transparent 0 2px,rgba(0,0,0,.35) 2px 4px,rgba(0,0,0,.7) 4px 6px,#000 6px);mask-image:linear-gradient(transparent 0 2px,rgba(0,0,0,.35) 2px 4px,rgba(0,0,0,.7) 4px 6px,#000 6px)}
.rbub .bm.cut{display:none}.bm.cut+.bsub{margin-top:0;padding-top:0;border-top:0;color:var(--fg)}
/* настройки → Модель → «Субагенты»: состояние списка моделей — как у основной модели (#mh) */
.grp[data-i=sub]{--ico:var(--j-userplus)}
#sah{display:flex;align-items:baseline;gap:8px;margin:10px 2px 0;font-size:8px;line-height:1.7;color:var(--mut)}#sah:empty{display:none}
#sah::before{content:"";flex:none;width:8px;height:8px;background:var(--mut)}
#sah[data-s=ok]::before{background:var(--ok)}#sah[data-s=err]::before{background:var(--err)}#sah[data-s=wait]::before{background:var(--acc);animation:blk .5s steps(1) infinite}
#sah[data-s=err]{color:color-mix(in srgb,var(--err) 55%,var(--fg))}
/* окно выбора модели (Настройки → Модель: кнопка «Список» у поля и у субагента). Только токены темы; «Современная» — в theme-modern.css */
:root{--mp-find:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 9 9' shape-rendering='crispEdges'%3E%3Cpath fill='%23000' d='M2 0h3v1H2zM1 1h1v1H1zM5 1h1v1H5zM0 2h1v3H0zM6 2h1v3H6zM1 5h1v1H1zM5 5h1v1H5zM2 6h3v1H2zM6 6h1v1H6zM7 7h1v1H7zM8 8h1v1H8z'/%3E%3C/svg%3E");
--mp-list:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 9 7' shape-rendering='crispEdges'%3E%3Cpath fill='%23000' d='M0 0h2v1H0zM3 0h6v1H3zM0 3h2v1H0zM3 3h6v1H3zM0 6h2v1H0zM3 6h6v1H3z'/%3E%3C/svg%3E")}
.mpo{flex:none;display:flex;align-items:center;gap:8px;height:38px;margin:0 2px 0 0;padding:0 12px;background:var(--bg);color:var(--ink);font:7px/1 var(--pf);text-transform:none;box-shadow:var(--sh2),var(--bev2)}
.mpo .pi{width:14px;height:10px;--ico:var(--mp-list)}.mpo:active{transform:translateY(2px)}
@media(max-width:379px){.mpo{padding:0 10px}.mpo span{display:none}}
.mpb{display:block;width:calc(100% - 4px);margin:9px 2px 0;padding:8px 36px 7px 12px;background:var(--bg) var(--arr) no-repeat right 12px center/14px 8px;color:var(--fg);text-align:left;text-transform:none;box-shadow:var(--sh2),var(--sunk)}
.mpb:focus-visible{outline:none;box-shadow:var(--sh2a),var(--sunk),0 0 0 5px color-mix(in srgb,var(--acc) 20%,transparent)}
.mpb-n,.mpb-s{display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.mpb-n{font:20px/1.2 var(--vt)}.mpb-s{margin-top:2px;color:var(--mut);font:17px/1.1 var(--mono)}.mpb-s:empty{display:none}
dialog.mp{max-width:560px;height:min(680px,88dvh)}
.mp-top{flex:none;padding:12px 16px 14px;background:var(--card);border-bottom:4px solid var(--ink)}
.mp-ph{display:flex;align-items:center;justify-content:space-between;gap:12px;min-height:22px}
.mp-pv{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:var(--mut);font:8px/1.5 var(--pf)}
#mp-rf{flex:none;display:inline-flex;align-items:center;gap:7px}#mp-rf[hidden]{display:none}
#mp-rf .pi{width:10px;height:10px;--ico:var(--j-reset)}
.mp-q{display:flex;align-items:center;gap:10px;margin:10px 4px 0;padding:0 10px;background:var(--bg);box-shadow:var(--sh2),var(--sunk);transition:box-shadow .25s var(--ez)}
.mp-q:focus-within{box-shadow:var(--sh2a),var(--sunk),0 0 0 5px color-mix(in srgb,var(--acc) 20%,transparent)}
.mp-q>.pi{width:14px;height:14px;color:var(--mut);--ico:var(--mp-find)}
.mp-q input{flex:1;min-width:0;padding:11px 0 10px;border:0;outline:none;background:transparent;color:var(--fg);font:21px/1.1 var(--mono)}
#mp-qx{flex:none;width:24px;height:24px;display:flex;align-items:center;justify-content:center;color:var(--mut)}#mp-qx[hidden]{display:none}
#mp-qx .pi{width:10px;height:10px;--ico:var(--i-x)}
.mp-fl{display:flex;flex-wrap:wrap;gap:10px;margin:14px 4px 2px}.mp-fl[hidden]{display:none}
.mp-f{display:inline-flex;align-items:center;gap:7px;padding:8px 10px 7px;background:var(--bg);color:var(--mut);font:7px/1 var(--pf);text-transform:none;box-shadow:var(--sh2)}
.mp-f b{font-weight:400;opacity:.65}.mp-f[aria-pressed=true]{background:var(--acc);color:var(--onacc)}
.mp-l{flex:1 1 auto;min-height:0;position:relative;overflow-y:auto;overscroll-behavior:contain;background:var(--card);outline:none}
.mp-g{position:sticky;top:0;z-index:1;display:flex;align-items:center;justify-content:space-between;gap:10px;padding:8px 16px 7px;background:var(--bg);color:var(--mut);font:7px/1.3 var(--pf);border-bottom:2px solid var(--line)}
.mp-g span{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.mp-g b{flex:none;font-weight:400;color:var(--acc)}
.mp-o{position:relative;display:grid;grid-template-columns:minmax(0,1fr) 16px;gap:4px 10px;padding:10px 16px 10px 20px;cursor:pointer;border-bottom:2px dashed var(--line);scroll-margin-top:32px}
.mp-o.on{background:var(--bg)}.mp-o.on::before{content:"";position:absolute;left:0;top:0;bottom:0;width:6px;background:var(--acc)}
.mp-t{grid-column:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:var(--fg);font:21px/1.15 var(--vt)}
.mp-t.id{font:20px/1.15 var(--mono)}.mp-o.pin .mp-t{white-space:normal}
.mp-ck{grid-column:2;grid-row:1;align-self:center;width:16px;height:12px;visibility:hidden;background:var(--acc);-webkit-mask:var(--j-check) center/contain no-repeat;mask:var(--j-check) center/contain no-repeat}
.mp-o[aria-selected=true] .mp-ck{visibility:visible}.mp-o[aria-selected=true] .mp-t{color:var(--acc)}
.mp-s{grid-column:1/-1;display:flex;flex-wrap:wrap;align-items:center;gap:6px 8px;min-width:0}
.mp-i{min-width:0;max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:var(--mut);font:17px/1.1 var(--mono)}
.mp-b{flex:none;padding:4px 6px 3px;background:var(--bg);color:var(--mut);font:6px/1.2 var(--pf);box-shadow:0 0 0 2px var(--line)}
.mp-o.on .mp-b{background:var(--card)}
.mp-b.free{color:var(--ok);box-shadow:0 0 0 2px color-mix(in srgb,var(--ok) 45%,transparent)}
.mp-b.rec{color:var(--acc);box-shadow:0 0 0 2px color-mix(in srgb,var(--acc) 45%,transparent)}
.mp-b.warn{color:var(--err);box-shadow:0 0 0 2px color-mix(in srgb,var(--err) 45%,transparent)}
.mp-c .mp-t{color:var(--mut)}.mp-c.only .mp-t{color:var(--acc)}
.mp-l mark{background:color-mix(in srgb,var(--acc) 28%,transparent);color:inherit}
.mp-e,.mp-more{padding:22px 20px;color:var(--mut);font:8px/1.9 var(--pf);text-align:center}.mp-more{padding:12px 16px;font-size:7px}
.mp-ft{flex:none;display:flex;align-items:center;justify-content:space-between;gap:12px;padding:10px 16px calc(10px + env(safe-area-inset-bottom,0px));border-top:4px solid var(--ink);background:var(--card);color:var(--mut);font:7px/1.5 var(--pf)}
@media(hover:none){.mp-kb{display:none}}
.mp[data-busy] .mp-l{opacity:.5}.mp[data-busy] #mp-rf .pi{animation:mpsp .8s steps(8) infinite}
@keyframes mpsp{to{transform:rotate(360deg)}}
@media(hover:hover){.mp-o:hover:not(.on){background:var(--bg)}.mp-f:hover{color:var(--acc)}.mp-f[aria-pressed=true]:hover{color:var(--onacc)}.mpo:hover{color:var(--acc)}.mpb:hover{box-shadow:var(--sh2a),var(--sunk)}}
`;
document.head.append(css);

/* ---------- API ---------- */
async function api(p, o = {}) {
  const h = { ...(o.json !== undefined ? { 'content-type': 'application/json' } : {}), ...(o.method && o.method !== 'GET' ? { 'x-personalcomputer': '1' } : {}), ...o.headers };
  const r = await fetch(p, { method: o.method || 'GET', headers: h, body: o.json !== undefined ? JSON.stringify(o.json) : o.body, credentials: 'same-origin', cache: 'no-store' });
  let j = null; try { j = await r.json(); } catch (e) {}
  if (!r.ok) throw Object.assign(new Error((j && j.error) || 'HTTP ' + r.status), { status: r.status, j });
  return j;
}
const post = (p, json = {}) => api(p, { method: 'POST', json });

/* «Войти через Google»: chat.qwen.ai или chat.deepseek.com вернул нас сюда с токеном после # — забираем его из адреса сразу (в историю браузера он не попадёт) */
const H0 = location.hash;
const hashVal = k => { const m = new RegExp('[#&]' + k + '=([^&]*)').exec(H0); if (!m) return ''; try { return decodeURIComponent(m[1]); } catch (e) { return ''; } };
const qwHash = hashVal('qwen-token'), dsHash = hashVal('deepseek-token');
/* DeepSeek: вместе с токеном закладка приносит отпечаток устройства и User-Agent твоего браузера */
const dsDev = dsHash ? { device: hashVal('deepseek-device'), ua: hashVal('deepseek-ua') } : null;
if (qwHash || dsHash) try { history.replaceState(null, '', location.pathname + location.search); } catch (e) {}
let me = null, es = null, running = false, view = null, busyElse = null, srvSet = null, bubble = null, hideT = 0, connected = false, replaying = false, olderNow = false;
/* событие журнала → компьютер в шапке (при перерисовке истории — только в его журнал, без реакций; старую историю «Показать раньше» не трогаем) */
const room = (k, e) => { if (olderNow) return; try { window.personalComputerRoom && personalComputerRoom[k](e, replaying); } catch (x) { console.error(x); } };
const isImgN = n => /\.(png|jpe?g|gif|webp)$/i.test(n || '');
const READY = 'готово · сервер';

/* ---------- экран входа ---------- */
const auth = document.createElement('dialog');
auth.id = 'auth'; auth.className = 'win'; auth.setAttribute('aria-labelledby', 'auth-t');
auth.innerHTML = `<div class="wbar"><span></span><b id="auth-t">Вход</b><span></span></div>
<div class="stabs" role="tablist"><button role="tab" data-m="login" class="on">Вход</button><button role="tab" data-m="reg">Регистрация</button></div>
<div class="sbody"><div class="wtitle" aria-hidden="true">PERSONAL<br>COMPUTER</div><p class="ws" id="auth-w"></p>
<label class="f">Имя<input id="a-name" autocapitalize="off" autocomplete="username" spellcheck="false" maxlength="32"></label>
<label class="f">Пароль<input id="a-pw" type="password" autocomplete="current-password" maxlength="256"></label>
<label class="f" id="a-pw2f" hidden>Пароль ещё раз<input id="a-pw2" type="password" autocomplete="new-password" maxlength="256"></label>
<label class="f" id="a-invf" hidden>Код приглашения<input id="a-inv" autocapitalize="off" autocomplete="one-time-code" spellcheck="false" placeholder="xxxx-xxxx-xxxx" maxlength="40"></label>
<small class="aerr" id="a-err" role="alert"></small></div>
<div class="wfoot"><span></span><button class="p" id="a-go" type="button">Войти</button></div>`;
document.body.append(auth);
auth.addEventListener('cancel', e => e.preventDefault()); /* без входа дальше нельзя */
let mode = 'login', authInfo = {};
const inviteFromUrl = new URLSearchParams(location.search).get('invite') || '';
function authMode(m) {
  mode = m;
  auth.querySelectorAll('.stabs button').forEach(b => { const on = b.dataset.m === m; b.classList.toggle('on', on); b.setAttribute('aria-selected', on); });
  const reg = m === 'reg';
  $('#auth-t').textContent = reg ? 'Регистрация' : 'Вход';
  $('#a-go').textContent = reg ? 'Создать' : 'Войти';
  $('#a-pw2f').hidden = !reg; $('#a-invf').hidden = !reg || authInfo.invite === false;
  $('#a-pw').autocomplete = reg ? 'new-password' : 'current-password';
  $('#auth-w').textContent = reg
    ? (authInfo.setup ? 'Первый вход на этот сервер! Придумай имя и пароль — ты станешь администратором. Код приглашения напечатал установщик.' : 'Нужен код приглашения от администратора сервера.')
    : 'Personal Computer живёт на этом сервере и работает, даже когда браузер закрыт. Войди, чтобы продолжить.';
  $('#a-err').textContent = '';
}
auth.querySelectorAll('.stabs button').forEach(b => b.onclick = () => authMode(b.dataset.m));
async function doAuth() {
  const name = $('#a-name').value.trim(), password = $('#a-pw').value, err = $('#a-err');
  err.textContent = '';
  if (!name || !password) { err.textContent = 'Введи имя и пароль'; return; }
  if (mode === 'reg' && password !== $('#a-pw2').value) { err.textContent = 'Пароли не совпадают'; return; }
  $('#a-go').disabled = true;
  try {
    const r = mode === 'reg' ? await post('api/register', { name, password, invite: $('#a-inv').value.trim() }) : await post('api/login', { name, password });
    me = r.user; $('#a-pw').value = $('#a-pw2').value = '';
    if (inviteFromUrl) history.replaceState(null, '', location.pathname);
    auth.close(); started();
  } catch (e) { err.textContent = e.message; window.sfx && sfx('err'); }
  finally { $('#a-go').disabled = false; }
}
$('#a-go').onclick = doAuth;
auth.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.tagName === 'INPUT') { e.preventDefault(); doAuth(); } });
function showAuth(info) {
  bt('done', 'auth');
  authInfo = info || {};
  if (es) { es.close(); es = null; }
  if (inviteFromUrl) $('#a-inv').value = inviteFromUrl;
  authMode(authInfo.setup || inviteFromUrl ? 'reg' : 'login');
  setSt('нужен вход', 'on');
  window.petSet && petSet('wave', authInfo.setup ? 'Привет! Давай познакомимся~' : 'Кто там? Войди, пожалуйста ^_^', 4000);
  if (!auth.open) auth.showModal();
  setTimeout(() => (authInfo.setup || inviteFromUrl ? $('#a-name') : $('#a-name').value ? $('#a-pw') : $('#a-name')).focus(), 50);
}

/* ---------- отрисовка журнала ---------- */
let curT = null;
/* разделитель дня — по времени сообщения, а не по «сейчас» */
dayMark = function (box) {
  const d = curT ? new Date(curT) : new Date(), k = d.toDateString();
  /* последний разделитель помним: искать его по всей ленте на каждое сообщение — квадратично на длинной истории */
  let last = box._day;
  if (!last || last.parentNode !== box) { const all = box.querySelectorAll('.day'); last = all[all.length - 1]; }
  if (last && last.dataset.d === k) { box._day = last; return; }
  const dd = document.createElement('div'); dd.className = 'day'; dd.dataset.d = k; dd.innerHTML = '<span></span>';
  dd.firstChild.textContent = (k === new Date().toDateString() ? 'Сегодня, ' : '') + d.toLocaleDateString('ru-RU', { day: 'numeric', month: 'long' });
  box.append(dd); box._day = dd;
};
const HM = new Intl.DateTimeFormat('ru-RU', { hour: '2-digit', minute: '2-digit' });
const stamp = (el, e) => { const t = el && el.querySelector('.mh time'); if (t && e.t) t.textContent = HM.format(e.t); };
const btns = '<div class="mf"><button class="cp" data-k="a"><i class="pi"></i>копировать</button><button class="cp" data-k="s"><i class="pi"></i>вслух</button></div>';
function aText(el, text) { el._raw = text; el._b.innerHTML = md(text) + (text ? btns : ''); }

function fileCardS(e) {
  think(false); const box = $('#msgs'); dayMark(box);
  const url = 'api/files/' + e.fid, el = document.createElement('div'); el.className = 'fc';
  if (isImgN(e.name)) { const im = document.createElement('img'); im.src = url; im.alt = e.name; im.loading = 'lazy'; el.append(im); }
  const fr = document.createElement('div'), ic = document.createElement('i'), fi = document.createElement('div'), a = document.createElement('span'), s = document.createElement('small');
  fr.className = 'fr'; ic.className = 'pi'; fi.className = 'fci'; /* не .fi: это класс значков проводника */ a.className = 'fn'; a.textContent = e.name;
  s.textContent = sz(e.size) + (e.note ? ' · ' + String(e.note).slice(0, 120) : ''); fi.append(a, s); fr.append(ic, fi);
  const fb = document.createElement('div'), b = document.createElement('button'); fb.className = 'fb'; b.textContent = 'Скачать';
  b.onclick = () => { const l = document.createElement('a'); l.href = url + '?dl=1'; l.download = e.name; document.body.append(l); l.click(); l.remove(); };
  fb.append(b);
  if (navigator.canShare) {
    const c = document.createElement('button'); c.className = 's'; c.textContent = 'Поделиться';
    c.onclick = async () => { try { const bl = await (await fetch(url)).blob(), f = new File([bl], e.name, { type: bl.type }); if (navigator.canShare({ files: [f] })) await navigator.share({ files: [f] }); } catch (x) {} };
    fb.append(c);
  }
  el.append(fr, fb); box.append(el); pin();
  if (!replaying && !$('#v-chat').classList.contains('on')) { unread++; badge(); }
}
/* «Продолжить» под последней отметкой «Остановлено»: остановили, а сообщения, присланные во время работы, остались
   без ответа. Нужна, только пока после остановки ничего не случилось — следующая запись её убирает */
let cont = null;
/* токены коротко: 182 400 → «182k» */
const kTok = x => (x = Math.round(+x || 0)) >= 1000 ? Math.round(x / 1000) + 'k' : String(x);
function note(text, retry, cmp) {
  const box = $('#msgs'); box.querySelector('.empty')?.remove();
  const d = document.createElement('div'); d.className = 'snote'; d.textContent = text;
  /* сжатие контекста: что запомнила сводка вместо ранней части разговора */
  if (cmp && cmp.sum) {
    const det = document.createElement('details'), sm = document.createElement('summary'), b = document.createElement('div');
    det.className = 'cmpd'; sm.textContent = 'Что вошло в сводку'; b.className = 'cmpt'; b.textContent = cmp.sum;
    det.append(sm, b); d.append(det);
  }
  if (retry) { d.insertAdjacentHTML('beforeend', '<div class="ea"><button class="pbtn sm" data-act="sretry"><i class="pi"></i><span>Продолжить</span></button></div>'); cont = d.lastChild; }
  box.append(d); pin();
}
function errBox(e) {
  return esc(e.text || 'ошибка') + (e.detail ? '<small class="ed">' + esc(String(e.detail).slice(0, 220)) + '</small>' : '')
    + (e.retry ? '<div class="ea"><button class="pbtn sm" data-act="sretry"><i class="pi"></i><span>Повторить</span></button><button class="pbtn sm" data-act="set"><i class="pi"></i><span>Настройки</span></button></div>' : '');
}

function render(e) {
  curT = e.t;
  if (cont && e.kind !== 'note') { cont.remove(); cont = null; }
  switch (e.kind) {
    case 'user': {
      bubble = null;
      const d = add('u', esc(e.text || '') + (e.origin === 'tg' ? '<span class="tgm">TG</span>' : '') + (e.files || []).map(f => '<div class="uf">' + (f.fid && isImgN(f.name) ? '<img src="api/files/' + f.fid + '" alt="" loading="lazy">' : '') + '+ ' + esc(f.name) + ' <small>' + sz(f.size) + '</small></div>').join(''));
      stamp(d, e); room('user', e); if (!replaying) hist.sent();
      /* прежние ответы и развёрнутое сворачиваются, твоё длинное — тоже (на экране — плавно) */
      foldPrev(!replaying); foldUser(d, !replaying);
      /* сообщение из очереди ушло модели посреди задачи — она уже думает над ним */
      if (e.mid && running && !replaying) think(true);
      break;
    }
    case 'assistant': {
      const el = bubble || add('a', ''); bubble = null;
      aText(el, e.text || ''); stamp(el, e); foldKeep(el); pin(); room('answer', e);
      if (!replaying) { window.personalComputerSpeak && personalComputerSpeak(e.text); window.sfx && sfx('recv'); }
      break;
    }
    case 'tool': {
      room('tool', e);
      if (e.state !== 'run' && running && !replaying) think(true);
      break;
    }
    case 'file': fileCardS(e); room('file', e); break;
    case 'error': stamp(add('e', errBox(e)), e); room('error', e); break;
    /* сжатие контекста: компьютеру в шапке — коротко (подробности — в заметке в чате) */
    case 'note': note(e.text, e.retry, e.cmp); room('note', e.cmp ? { ...e, text: 'Сжала контекст: ' + kTok(e.cmp.before) + ' → ' + kTok(e.cmp.after) + ' токенов' } : e); break;
    case 'check': ckCard(e); break;
  }
  curT = null;
}

/* на время перерисовки истории — без звуков, счётчиков, озвучки и реакций компьютера. И без прокрутки вниз после каждого
   сообщения: она заставляет браузер заново раскладывать всю ленту. Вниз — один раз в конце (keep — оставить, где есть) */
function quietly(fn, keep) {
  replaying = true; window.personalComputerReplay = true; const sfxOn = cfg.sfx, u0 = unread, pin0 = pin; cfg.sfx = false; pin = () => {};
  /* и без анимации появления: перерисованное (.np) не «выпрыгивает» заново при каждом переподключении */
  const box = $('#msgs'); box.classList.add('rp');
  try { fn(); foldFlush(); } finally {
    box.querySelectorAll(':scope>:not(.empty)').forEach(n => n.classList.add('np')); box.classList.remove('rp');
    pin = pin0; replaying = false; unread = u0; badge(); if (!keep) pin(true);
    setTimeout(() => { cfg.sfx = sfxOn; window.personalComputerReplay = false; }, 0);
  }
}

/* ---------- длинная история: сначала только последние сообщения ----------
   Сотни ответов с таблицами и кодом рисуются секундами (на слабом телефоне — до четырёх). Поэтому при подключении
   рисуем последние HIST сообщений, а раньше — по кнопке «Показать раньше» или когда долистаешь до неё; позиция не прыгает */
const HIST = 100;
let older = [], seq0 = 0;
const isMsg = e => e.kind === 'user' || e.kind === 'assistant';
/* откуда рисовать: последние n сообщений (твоих и его), начиная с твоего — чтобы шаги инструментов не рвались */
function cutAt(log, n) {
  let k = log.length, c = 0;
  while (k > 0 && c < n) { k--; if (isMsg(log[k])) c++; }
  while (k > 0 && log[k].kind !== 'user') k--;
  return k;
}
const moreIO = 'IntersectionObserver' in window
  ? new IntersectionObserver(es => { if (!pinned && es.some(x => x.isIntersecting)) showOlder(); }, { root: $('#msgs'), rootMargin: '300px 0px 0px 0px' }) : null;
function moreUI() {
  const box = $('#msgs');
  let b = box.querySelector(':scope>.more');
  if (!older.length) { if (b) { moreIO && moreIO.unobserve(b); b.remove(); } return; }
  if (!b) { b = document.createElement('button'); b.type = 'button'; b.className = 'more'; b.onclick = showOlder; b.innerHTML = '<i class="pi"></i><span></span>'; }
  const n = older.filter(isMsg).length;
  b.lastChild.textContent = 'Показать раньше · ещё ' + (n ? plural(n, 'сообщение', 'сообщения', 'сообщений') : plural(older.length, 'запись', 'записи', 'записей'));
  box.prepend(b); moreIO && moreIO.observe(b);
}
/* дорисовать раньше: старые записи рисуем в конец ленты (метка start — чтобы разделитель дня считался заново)
   и переносим наверх. Показанные сообщения не трогаем — иначе их анимация появления проиграется снова */
function showOlder() {
  if (!older.length) return;
  const box = $('#msgs'), h0 = box.scrollHeight, t0 = box.scrollTop, cut = cutAt(older, HIST), part = older.slice(cut);
  older = older.slice(0, cut); seq0 = part[0].seq;
  const b = box.querySelector(':scope>.more'); if (b) { moreIO && moreIO.unobserve(b); b.remove(); }
  const head = box.firstElementChild, start = document.createElement('i'); box.append(start); box._day = start;
  const bubble0 = bubble, cont0 = cont; cont = null;
  olderNow = true;
  /* открытые сейчас — не трогаем; среди дорисованных старых открытым не остаётся ничего */
  const open0 = [...openF]; openF.clear();
  try { quietly(() => { bubble = null; for (const e of part) render(e); foldPrev(false); }, true); } finally { olderNow = false; open0.forEach(m => openF.add(m)); }
  if (cont) cont.remove(); /* старая отметка: после неё уже что-то было */
  bubble = bubble0; cont = cont0;
  const fresh = []; for (let n = start.nextSibling; n; n = n.nextSibling) fresh.push(n);
  start.remove(); box.prepend(...fresh); box._day = null;
  /* тот же день — второй разделитель на стыке не нужен */
  const days = fresh.filter(n => n.classList && n.classList.contains('day')), day = days[days.length - 1];
  if (day && head && head.classList.contains('day') && head.dataset.d === day.dataset.d) head.remove();
  moreUI();
  box.scrollTop = t0 + box.scrollHeight - h0;
}
function welcomeS(cleared) {
  const k = cfg.key, b = cfg.base;
  cfg.key = srvSet && srvSet.hasKey ? 'x' : ''; cfg.base = DEF.base;
  try { welcome(cleared); } finally { cfg.key = k; cfg.base = b; }
}
function onSnap(s) {
  if (s.user) me = s.user;
  seenBuild(s.build);
  /* какой чат на экране: просили другой, а его удалили — сервер прислал последний открытый */
  if (s.c) view = s.c;
  hist.shown(s);
  quietly(() => {
    const box = $('#msgs'); box.innerHTML = ''; bubble = null; cont = null; think(false); room('reset'); openF.clear(); fq.length = 0;
    const cut = cutAt(s.log, HIST);
    older = s.log.slice(0, cut); seq0 = cut < s.log.length ? s.log[cut].seq : 0;
    for (const e of s.log.slice(cut)) render(e);
    if (s.partial) { bubble = add('a', ''); aText(bubble, s.partial); }
    if (!s.log.length) welcomeS(s.seq > 0);
    moreUI();
  });
  setRun(s, true);
  try { window.personalComputerRoom && personalComputerRoom.snap({ ...s, running }); } catch (x) { console.error(x); }
  onQueue(s.queue);
  if (!connected) {
    connected = true; setSt(READY, 'on');
    const n = s.log.filter(e => e.kind === 'user' || e.kind === 'assistant').length;
    bt('ok', 'chat', n ? plural(n, 'сообщение', 'сообщения', 'сообщений') : 'пусто');
    bt('ok', 'agent', s.running ? 'работает' + (s.steps ? ' · шаг ' + s.steps : '') : 'свободен');
    bt('done');
  }
}
function onLog(e) {
  /* обновилась запись, которой нет на экране (она в непоказанной истории) — только запомнить */
  if (e.seq < seq0) { const o = older.find(x => x.seq === e.seq); if (o) Object.assign(o, e); return; }
  render(e);
}
function onDelta(d) {
  think(false);
  if (!bubble) { bubble = add('a', ''); bubble._raw = ''; }
  bubble._raw += d; bubble._b.innerHTML = md(bubble._raw); pin();
  try { window.personalComputerRoom && personalComputerRoom.delta(bubble._raw); } catch (x) {}
}
/* snap — состояние пришло с полной перерисовкой: компьютер в шапке обновит personalComputerRoom.snap, без реакций «началась задача» */
let waitCk = false;
function setRun(r, snap) {
  /* агент один: работает в этом чате — обычный ход работы; в другом — плашка над полем ввода */
  const was = running; running = !!r.running && (!r.rc || r.rc === view);
  busyElse = r.running && r.rc && r.rc !== view ? { c: r.rc, t: r.rt || 'Новый чат' } : null;
  busyUI(); hist.run(r);
  ctl = running ? { abort: stopNow } : null;
  sendUI(running);
  if (!snap) try { window.personalComputerRoom && personalComputerRoom.run({ ...r, running }); } catch (x) { console.error(x); }
  /* субагент: строка в облачке — только пока он работает в этой задаче (и после переподключения) */
  subBar(running && r.sub || null);
  /* ждёт проверку DeepSeek — не «думает», а ждёт тебя (карточка в чате) */
  const wait = running && r.wait === 'check';
  if (wait) { think(false); setSt('жду проверку «я не робот»', 'on'); } else if (waitCk && running) setSt(READY, 'on');
  waitCk = wait;
  if (running && !bubble && !wait) think(true);
  if (!running) { think(false); if (was) setSt(READY, 'on'); }
}

/* «Стоп»: кнопка откликается сразу, а сервер отвечает, когда задача уже остановлена, — итог виден,
   даже если поток событий отстал (телефон только что проснулся, плохая сеть) */
let stopping = false;
async function stopNow() {
  if (stopping) return;
  stopping = true;
  const b = $('#stop'); b.disabled = true; b.title = 'Останавливаю…';
  think(false); setSt('останавливаю…', 'on');
  try { const r = await post('api/chat/stop'); if (!r.running) { setRun(r); setSt(READY, 'on'); } }
  catch (e) { if (e.status === 401) check(); else { add('e', esc('Не получилось остановить: ' + e.message)); setSt(READY, 'on'); } }
  finally { stopping = false; b.disabled = false; b.title = 'Остановить (Esc)'; }
}

/* ---------- сообщения во время работы ----------
   Пока Personal Computer работает, написанное ждёт ближайшей паузы между шагами (после команды или ответа модели) — здесь, над полем
   ввода. Уйдёт модели — появится в переписке на своём месте. «Прочитать сейчас» бросает текущий шаг, «X» — отзывает
   сообщение: текст (и вложения, если отправляла эта вкладка) возвращаются в поле ввода */
const qbox = document.createElement('div');
qbox.id = 'queue'; qbox.hidden = true; qbox.setAttribute('aria-live', 'polite');
$('#chips').before(qbox);
const held = new Map(); /* id сообщения в очереди → вложения (File) */
function onQueue(q) {
  q = Array.isArray(q) ? q : [];
  try { window.personalComputerRoom && personalComputerRoom.queue(q); } catch (x) {}
  for (const id of [...held.keys()]) if (!q.some(x => x.id === id)) held.delete(id);
  qbox.hidden = !q.length; qbox.innerHTML = '';
  if (!q.length) return;
  const h = document.createElement('div'); h.className = 'qh';
  h.innerHTML = '<span></span><button class="pbtn sm" type="button" data-qnow title="Бросить текущий шаг и прочитать сразу"><i class="pi"></i><span>Прочитать сейчас</span></button>';
  h.firstChild.textContent = (q.length > 1 ? plural(q.length, 'сообщение', 'сообщения', 'сообщений') + ' · ' : '') + 'Personal Computer прочтёт после текущего шага';
  qbox.append(h);
  for (const x of q) {
    const d = document.createElement('span'), n = document.createElement('span'), b = document.createElement('button');
    const fl = (x.files || []).map(f => '+ ' + f.name).join(' ');
    d.className = 'chip'; n.className = 'n'; d.title = x.text || fl;
    n.textContent = [String(x.text || '').replace(/\s+/g, ' ').trim(), fl].filter(Boolean).join(' ');
    b.type = 'button'; b.textContent = 'X'; b.dataset.qx = x.id; b.setAttribute('aria-label', 'Отозвать сообщение'); b.title = 'Отозвать — вернуть в поле ввода';
    d.append(n, b); qbox.append(d);
  }
}
qbox.addEventListener('click', async e => {
  const now = e.target.closest('[data-qnow]');
  if (now) {
    now.disabled = true; now.lastChild.textContent = 'Читаю…';
    try { if (!(await post('api/chat/now')).ok) { now.disabled = false; now.lastChild.textContent = 'Прочитать сейчас'; } }
    catch (x) { if (x.status === 401) check(); else add('e', esc(x.message)); now.disabled = false; now.lastChild.textContent = 'Прочитать сейчас'; }
    return;
  }
  const b = e.target.closest('[data-qx]'); if (!b) return;
  const id = b.dataset.qx; b.disabled = true;
  try {
    const r = await post('api/chat/unqueue', { id }), i = $('#inp');
    if (r.text) { i.value = i.value.trim() ? r.text + '\n' + i.value : r.text; i.dispatchEvent(new Event('input')); }
    const fs = held.get(id); if (fs && fs.length) { staged.push(...fs); renderChips(); }
    i.focus();
  } catch (x) { if (x.status === 401) check(); else if (x.status !== 404) add('e', esc(x.message)); b.disabled = false; }
});

/* ---------- субагент: строка в облачке компьютера и его реплики ----------
   Сервер шлёт subagent: start → step… → end | error. Пока помощник работает, в облачке — его модель и шаг
   (цвета — токены темы, см. .bsa), на экране компьютера — программа «субагент»; закончил — строка сразу прячется,
   а компьютер коротко реагирует. Ошибка, а потом новый вызов (главный агент перезапустил помощника) — «пробую ещё раз» */
const SUB_PH = {
  sub: ['Позвал на помощь субагента {m}, ждём отчёт…', 'Зову подмогу: {m} уже бежит!', 'Поручил это субагенту {m} — жду отчёт~', 'Делегирую! {m}, выручай!'],
  again: ['Пробую ещё раз — теперь {m}', 'Новая попытка: зову {m}', 'Ещё заход! {m}, твой выход~'],
  end: ['Субагент вернулся с отчётом!', 'Отчёт от помощника получен!', 'Помощник справился — читаю отчёт~'],
  error: ['Субагент споткнулся… разбираюсь', 'Ой, у помощника ошибка — думаю, что дальше', 'Субагент не справился… попробую иначе'],
  timeout: ['Субагент не успел вовремя…', 'Помощник слишком долго — остановил его'],
  max_steps_exceeded: ['Субагенту не хватило шагов…', 'Помощник выдохся — смотрю, что успел'] };
const pickPh = a => a[Math.floor(Math.random() * a.length)];
const subName = m => { m = String(m || '').split('/').pop().replace(/:free$/i, ''); return m.length > 24 ? m.slice(0, 23) + '…' : m; };
const bsa = document.createElement('span');
bsa.className = 'bsa'; bsa.id = 'rbsa'; bsa.hidden = true;
bsa.innerHTML = '<i class="bsi" aria-hidden="true"></i><span class="bsn">Субагент</span><b class="bsm"></b><span class="bss"></span>';
$('#rbubf')?.before(bsa);
/* ход задачи и строка субагента — одним блоком: в «Современной» это колонка справа от текста облачка */
const bmeta = document.createElement('span');
bmeta.className = 'bmeta';
if (bsa.parentNode) { bsa.before(bmeta); bmeta.append(bsa, $('#rbubf')); }
/* облачко компьютера растёт вниз, за верхнюю панель, — реплика, шаг и время видны целиком. Оно поверх чата, но под вкладками
   «Терминал» и «Файлы», журналом и историей (слои — в index.html, у #petbar). Только если текст выше половины экрана,
   реплика ниже и основной текст сжимаются: лишнее плавно уезжает вверх, видна свежая, только что напечатанная часть; если
   и так тесно — на время реплики остаётся только она (она новее; кончится — основной текст вернётся). Текст в облачко
   пишет index.html, а мы подгоняем по изменениям — до отрисовки кадра */
(function fitBubble() {
  const bar = $('#petbar'), bub = $('#rbub'), bm = bub?.querySelector('.bm'), bs = $('#rbubs'), bsx = bs?.querySelector('.bsx'), meta = bub?.querySelector('.bmeta');
  if (!bar || !bm || !bs || !bsx || !meta) return;
  const still = matchMedia('(prefers-reduced-motion: reduce)');
  let sig = '';
  const fit = () => {
    if (bub.hidden) { sig = ''; return; }
    const s = [bm.textContent.length, bsx.textContent.length, bs.hidden, bub.className, bub.dataset.k, meta.textContent.length,
      [...meta.children].map(e => +e.hidden).join(''), bar.clientWidth, bar.clientHeight, innerHeight].join();
    if (s === sig) return; sig = s;
    const els = [bm, bsx], y0 = els.map(e => e.scrollTop), free = e => { e.style.maxHeight = ''; e.classList.remove('clip', 'fade'); };
    els.forEach(free); bm.classList.remove('cut');
    /* место — половина окна (но не меньше высоты панели без отступов облачка) */
    const room = Math.max(bar.clientHeight - 2 * (parseFloat(getComputedStyle(bub).top) || 0), innerHeight * 0.5), over = () => bub.offsetHeight > room + 0.5;
    /* по целым строкам, пока не влезет (или не останется одна) */
    const trim = e => {
      if (!over()) return;
      const lh = parseFloat(getComputedStyle(e).lineHeight) || 16, n = Math.max(1, Math.round(e.scrollHeight / lh));
      let k = n;
      while (k > 1 && over()) e.style.maxHeight = --k * lh + 'px';
      e.classList.toggle('clip', k < n); e.classList.toggle('fade', k < n && k > 1);
    };
    if (bs.hidden) trim(bm);
    else { trim(bsx); trim(bm); if (over()) { bm.classList.add('cut'); free(bsx); trim(bsx); } }
    /* прокрутка к свежему: с прежнего места — плавно (новая строка въезжает снизу) */
    els.forEach((e, i) => {
      if (!e.classList.contains('clip')) return;
      e.scrollTop = y0[i];
      const y = e.scrollHeight - e.clientHeight;
      if (Math.abs(e.scrollTop - y) > 1) e.scrollTo({ top: y, behavior: still.matches ? 'auto' : 'smooth' });
    });
  };
  new MutationObserver(fit).observe(bub, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ['hidden', 'class', 'data-r', 'data-k'] });
  new ResizeObserver(fit).observe(bar);
  addEventListener('resize', fit);
  document.fonts?.ready.then(() => { sig = ''; fit(); });
  fit();
})();
let subErrAt = 0;
const toRoom = d => { try { window.personalComputerRoom && personalComputerRoom.sub(d); } catch (x) { console.error(x); } };
/* s — { model, step, max, name, provider } или null; экран компьютера получает то же */
function subBar(s) {
  if (!s) { bsa.hidden = true; toRoom(null); return null; }
  const x = { m: subName(s.model), step: s.step || 0, max: s.max || 0 };
  bsa.hidden = false; bsa.children[2].textContent = x.m || '—'; bsa.children[3].textContent = x.max ? x.step + '/' + x.max : '';
  bsa.title = 'Субагент: ' + (s.name || s.provider || '') + ' · ' + (s.model || '');
  toRoom(x);
  return x;
}
function onSub(d) {
  if (d.phase === 'start' || d.phase === 'step') {
    /* агент работает в другом чате — компьютер этого чата не отвлекается (как и ход работы) */
    if (!running) return;
    const x = subBar(d);
    if (d.phase === 'start') { const again = subErrAt && Date.now() - subErrAt < 180e3; subErrAt = 0; toRoom({ ...x, phase: 'start', say: pickPh(again ? SUB_PH.again : SUB_PH.sub).replace('{m}', x.m || 'помощник') }); }
    return;
  }
  subBar(null);
  /* остановили («Стоп», «Прочитать сейчас») — без реплик: об этом скажет сама остановка */
  if (!running || d.type === 'cancelled' || d.status === 'cancelled') return;
  const ok = d.status === 'completed';
  if (!ok) subErrAt = Date.now();
  toRoom({ phase: ok ? 'end' : 'error', say: pickPh(SUB_PH[ok ? 'end' : d.status] || SUB_PH.error) });
}

/* ---------- поток событий ---------- */
/* окно «Сводка» открыто — пусть обновится (сама не чаще раза в 0,6 с); закрыто — ничего не делает */
function insightTouch() { try { window.personalComputerInsight && personalComputerInsight.touch(); } catch (x) {} }
function connect() {
  if (es || !me) return;
  es = new EventSource('api/stream' + (view ? '?c=' + view : ''));
  es.addEventListener('snap', e => onSnap(JSON.parse(e.data)));
  es.addEventListener('log', e => onLog(JSON.parse(e.data)));
  es.addEventListener('delta', e => onDelta(JSON.parse(e.data).d));
  es.addEventListener('run', e => setRun(JSON.parse(e.data)));
  /* контекст агента вырос за шаг — цвет экрана и жалобы компьютера */
  es.addEventListener('ctx', e => { try { const d = JSON.parse(e.data); window.personalComputerRoom && personalComputerRoom.ctx(d.ctx, d.cache || null); } catch (x) {} });
  es.addEventListener('queue', e => onQueue(JSON.parse(e.data).queue));
  /* субагент работает: компьютер зовёт помощника, в облачке — его модель и шаг (его кухня в чат не попадает) */
  es.addEventListener('subagent', e => onSub(JSON.parse(e.data)));
  /* всё, что меняет картину работы, — и окно «Сводка» (если открыто) обновится */
  ['snap', 'log', 'run', 'ctx', 'subagent'].forEach(k => es.addEventListener(k, insightTouch));
  es.addEventListener('chats', () => hist.changed());
  /* этот чат удалили (в другой вкладке или в Telegram) — переходим в новый */
  es.addEventListener('gone', () => hist.fresh(true));
  es.onopen = () => { if (connected) setSt(READY, 'on'); };
  es.onerror = async () => {
    if (!es) return;
    if (!connected) bt('wait', 'chat', 'stream', 3);
    /* во время обновления сервер перезапускается — это не ошибка */
    if (connected) { connected = false; if (uMode === 'run') setSt('обновляюсь…', 'on'); else setSt('нет связи с сервером', 'err'); }
    if (es.readyState === 2) { es.close(); es = null; await check(); if (me) setTimeout(connect, 3000); }
  };
}
/* вкладка в фоне — отключаемся: сервер поймёт, что ты «отошёл», и пришлёт итог в Telegram */
document.addEventListener('visibilitychange', () => {
  clearTimeout(hideT);
  if (document.hidden) hideT = setTimeout(() => { if (es) { es.close(); es = null; connected = false; } }, 20000);
  else if (me && !es) connect();
});

async function check() {
  try { const r = await api('api/me'); me = r.user; return true; }
  catch (e) { if (e.status === 401) { me = null; showAuth(e.j); } return false; }
}
async function started() {
  bt('go', 'set');
  try { srvSet = await api('api/settings'); mirror(); bt('ok', 'set', srvSet.hasKey ? srvSet.model : 'нужен ключ'); } catch (e) { bt('ok', 'set', 'не загрузились'); }
  /* приложение открывается в новом чате (пустой сервер отдаёт повторно); старые — в истории */
  if (!view) try { view = (await post('api/chats')).c; } catch (e) {}
  connect();
  initPane();
  updBoot(true);
  if (qwHash) qwCatch(qwHash);
  if (dsHash) dsCatch(dsHash);
}
/* токен пришёл из окна сайта, которое открыло само приложение («Войти через Google» → закладка или команда в консоли):
   сайт проверен по адресу отправителя, окно — наше, поэтому без лишнего вопроса. Пришёл иначе — спрашиваем */
addEventListener('message', e => {
  const d = e.data, P = { 'https://chat.qwen.ai': 'qwen-token', 'https://chat.deepseek.com': 'deepseek-token' };
  if (!d || typeof d !== 'object' || P[e.origin] !== d.pc || typeof d.t !== 'string' || d.t.length > 8192) return;
  try { e.source && e.source.postMessage({ pc: 'ok' }, e.origin); } catch (x) {}
  const mine = !!window.webWin && e.source === window.webWin;
  if (d.pc === 'qwen-token') qwCatch(d.t, mine);
  else dsCatch(d.t, mine, { device: typeof d.dev === 'string' ? d.dev : '', ua: typeof d.ua === 'string' ? d.ua : '' });
});
/* после входа: настройки открыты — обновить карточку; закрыты — открыть на вкладке «Модель» */
window.webLogged = async () => {
  $('#wa-gw') && ($('#wa-gw').hidden = true);
  if ($('#dlg').open) await loggedIn(); else { window.__keepForm = false; openSet('ai'); }
};
/* токен пришёл из chat.qwen.ai: подтверждение (ссылку с чужим токеном мог подсунуть кто угодно), сохранение, модель из списка */
async function qwCatch(t, mine) {
  if (!/^eyJ[\w-]+\.[\w-]+\.[\w-]*$/.test(t) && !/token=/.test(t)) return;
  if (!mine && !await ask('Qwen', 'Пришёл токен с chat.qwen.ai. Подключить этот аккаунт Qwen к Personal Computer? Подтверждай, только если сам только что нажал «Войти через Google».', null, 'Подключить')) return;
  try {
    const QB = 'https://chat.qwen.ai', was = isQw(srvSet && srvSet.base) ? srvSet.model : (provSaved[QB] && provSaved[QB].model) || '';
    const r = await post('api/models', { base: QB, key: t });
    srvSet = await api('api/settings', { method: 'PUT', json: { base: QB, key: t, model: r.models.includes(was) ? was : r.models[0] } }); mirror(); save();
    bt('ok', 'set', srvSet.model);
    await webLogged();
  } catch (e) { add('e', esc('Токен Qwen не подключился: ' + e.message)); }
}
/* то же для DeepSeek: токен с chat.deepseek.com (из localStorage.userToken) — подтверждение и сохранение; модель у сайта одна */
async function dsCatch(t, mine, dev = dsDev) {
  if (!/^[\w.+\/=:-]{16,4096}$/.test(t)) return;
  if (!mine && !await ask('DeepSeek', 'Пришёл токен с chat.deepseek.com. Подключить этот аккаунт DeepSeek к Personal Computer? Подтверждай, только если сам только что нажал «Войти через Google».', null, 'Подключить')) return;
  try {
    /* сначала «браузер» (отпечаток и User-Agent) — проверка токена пойдёт уже от его имени */
    if (dev && (dev.device || dev.ua)) await post('api/deepseek/device', dev).catch(() => {});
    const DB = 'https://chat.deepseek.com', r = await post('api/models', { base: DB, key: t });
    srvSet = await api('api/settings', { method: 'PUT', json: { base: DB, key: t, model: r.models[0] } }); mirror(); save();
    bt('ok', 'set', srvSet.model);
    await webLogged();
  } catch (e) { add('e', esc('Токен DeepSeek не подключился: ' + e.message)); }
}
function mirror() {
  if (!srvSet) return;
  Object.assign(cfg, { base: srvSet.base, model: srvSet.model, sys: srvSet.sys, vis: srvSet.vis, think: !!srvSet.think, effort: srvSet.effort || '', stepLimit: srvSet.stepLimit, maxSteps: srvSet.maxSteps, pause: !!srvSet.pause, pauseSec: srvSet.pauseSec || 0, key: '' });
  provSaved = Object.fromEntries((srvSet.provs || []).map(p => [p.base, p]));
  provOpts();
}

/* ---------- отправка ---------- */
/* во время работы сообщение не отклоняется: сервер ставит его в очередь, и Personal Computer прочтёт его между шагами */
window.srvSubmit = async () => {
  if (upBusy) return;
  const i = $('#inp'), t = i.value.trim(), fs = staged.slice();
  if (!t && !fs.length) return;
  if (busyElse) { busyNudge(); return; }
  const files = []; let parts = [];
  if (fs.length) {
    upBusy = true; $('#send').disabled = true;
    try {
      /* Qwen и DeepSeek получают файлы сами (сервер загружает их на сайт) — без копии для модели */
      if (!srvSet || (srvSet.vis !== false && !isQw(srvSet.base) && !isDs(srvSet.base))) parts = (await Promise.all(fs.map(toPart))).filter(Boolean);
      for (const [k, f] of fs.entries()) {
        setSt('загружаю файлы ' + (k + 1) + '/' + fs.length + '…', 'on');
        files.push(await api('api/upload?name=' + encodeURIComponent(f.name), { method: 'POST', body: f, headers: { 'content-type': 'application/octet-stream' } }));
      }
    } catch (e) { add('e', esc('Файлы не загружены: ' + e.message)); setSt(READY, 'on'); return; }
    finally { upBusy = false; $('#send').disabled = false; }
    setSt(READY, 'on');
    for (const f of fs) { const k = staged.indexOf(f); if (k >= 0) staged.splice(k, 1); }
    renderChips();
  }
  if (i.value.trim() === t) { i.value = ''; i.style.height = ''; }
  lastSent = t;
  try {
    const r = await post('api/chat', { text: t, files, parts, c: view });
    if (r && r.queued) { if (fs.length) held.set(r.queued, fs); window.sfx && sfx('send'); }
  } catch (e) {
    if (e.status === 401) return check();
    if (!i.value) { i.value = t; i.dispatchEvent(new Event('input')); }
    /* агент занят в другом чате (запустили с другого устройства) — подсказка над полем, текст остаётся */
    if (e.j && e.j.busy) { busyElse = busyElse || { c: null, t: '' }; busyNudge(e.message); return; }
    add('e', esc(e.message));
  }
};
/* «Повторить» после ошибки — на сервере (перехватываем раньше общего обработчика кнопок в чате) */
$('#msgs').addEventListener('click', e => {
  const b = e.target.closest('[data-act=sretry]'); if (!b) return;
  e.stopImmediatePropagation(); b.closest('.ea')?.remove();
  post('api/chat/retry', { c: view }).catch(x => { if (x.j && x.j.busy) busyNudge(x.message); else add('e', esc(x.message)); });
}, true);

/* ---------- настройки: модель хранится на сервере, ключ наружу не отдаётся ---------- */
let clearKey = false;
const openSet0 = openSet;
openSet = function (p) {
  clearKey = false;
  (async () => {
    try { srvSet = await api('api/settings'); mirror(); } catch (e) { if (e.status === 401) return check(); }
    openSet0(p || (srvSet && srvSet.hasKey ? 'me' : 'ai'));
    $('#c-key').value = '';
    refreshPane();
    saLoad();
    window.tidySet && tidySet();
  })();
};

/* ---------- субагенты (Настройки → Модель → «Субагенты») ----------
   Провайдер и модель субагента по умолчанию и его лимит шагов. Сохраняются сразу, без «Сохранить», и действуют со следующего
   вызова spawn_subagent. Провайдеры и модели — с сервера (api/subagent): ровно то, что видит агент в list_subagent_models */
const saG = document.createElement('div');
saG.className = 'grp'; saG.dataset.i = 'sub';
saG.innerHTML = `<h3 class="gh">Субагенты</h3>
<small class="qn">Субагенты — помощники, которым Personal Computer поручает отдельные части задачи. Здесь — их провайдер, модель и лимит шагов по умолчанию. Сохраняется сразу и действует со следующего вызова.</small>
<label class="f">Провайдер<select id="sa-prov"></select></label>
<div class="f"><span id="sa-ml">Модель</span><button class="mpb" id="sa-pick" type="button" aria-haspopup="dialog" aria-labelledby="sa-ml sa-pick"><span class="mpb-n"></span><span class="mpb-s"></span></button></div><select id="sa-model" hidden></select><small id="sah" role="status"></small>
<button class="wl" id="sa-ref" type="button">Обновить список</button>
<label class="f">Лимит шагов<input id="sa-steps" type="number" min="1" max="500" step="1" inputmode="numeric"></label>`;
$('#p-ai .grp[data-i=steps]').after(saG);
let saT = 0, saList = [];
const saH = (t, st) => { const h = $('#sah'); h.textContent = t || ''; if (st) h.dataset.s = st; else delete h.dataset.s; };
const saKeep = r => { if (srvSet && r) Object.assign(srvSet, { subProvider: r.subProvider || '', subModel: r.subModel || '', subMaxSteps: r.subMaxSteps }); };
async function saLoad() {
  let r;
  try { r = await api('api/subagent'); } catch (e) { if (e.status === 401) return check(); saH('Не загрузилось: ' + e.message, 'err'); return; }
  const S = srvSet || {}, sel = $('#sa-prov'), main = r.providers.find(p => p.main), cur = S.subProvider || '';
  sel.textContent = '';
  sel.add(new Option('Как у главного агента' + (main ? ' (' + main.name + ')' : ''), ''));
  /* не настроенного провайдера выбрать нельзя: без ключа субагент не запустится */
  for (const p of r.providers) { const o = new Option(p.name + (p.available ? ' ✓' : ' — не настроен'), p.base); o.disabled = !p.available && p.base !== cur; sel.add(o); }
  sel.value = cur;
  if (sel.value !== cur) { sel.add(new Option(cur, cur)); sel.value = cur; }
  $('#sa-steps').value = S.subMaxSteps || r.default_max_steps || 30;
  saModels();
}
/* модели выбранного провайдера («как у главного» — модели главного) */
async function saModels(refresh) {
  const S = srvSet || {}, base = $('#sa-prov').value, sel = $('#sa-model'), cur = S.subModel || '', t = ++saT;
  sel.textContent = ''; saList = [];
  sel.add(new Option(base ? 'По умолчанию у провайдера' : 'Как у главного агента' + (S.model ? ' (' + S.model + ')' : ''), ''));
  if (cur) sel.add(new Option(cur, cur));
  sel.value = cur; saSync();
  saH('Загружаю модели…', 'wait');
  let r;
  try { r = await api('api/subagent?provider=' + encodeURIComponent(base || S.base || '') + (refresh ? '&refresh=1' : '')); }
  catch (e) { if (t === saT) saH('Модели не загрузились: ' + e.message, 'err'); return; }
  if (t !== saT) return;
  const p = r.providers && r.providers[0];
  if (!p) { saH(r.error || 'Провайдер не найден', 'err'); return; }
  if (base && p.saved_model) sel.options[0].text = 'По умолчанию у провайдера (' + p.saved_model + ')';
  for (const m of p.models) if (m.id !== cur) sel.add(new Option(m.name && m.name !== m.id ? m.name + ' · ' + m.id : m.id, m.id));
  sel.value = cur; saList = p.models; saSync();
  if (!p.available) saH(p.name + ': ' + p.reason, 'err');
  else if (p.models_error) saH('Список моделей не пришёл: ' + p.models_error, 'err');
  else saH(plural(p.models_total || p.models.length, 'модель', 'модели', 'моделей') + ' · субагент возьмёт настройки со следующего вызова', 'ok');
}
async function saSave(body) {
  try { saKeep(await api('api/settings', { method: 'PUT', json: body })); saH('Сохранено · действует со следующего вызова субагента', 'ok'); return true; }
  catch (e) { if (e.status === 401) check(); else saH('Не сохранилось: ' + e.message, 'err'); return false; }
}
$('#sa-prov').onchange = async () => { if (await saSave({ subProvider: $('#sa-prov').value, subModel: '' })) saModels(); };
$('#sa-model').onchange = () => saSave({ subModel: $('#sa-model').value });
/* выбранная модель — на кнопке: имя и id (select спрятан, он хранит значение и ждёт списка) */
function saSync() {
  const sel = $('#sa-model'), b = $('#sa-pick'), v = sel.value, m = saList.find(x => x.id === v);
  b.querySelector('.mpb-n').textContent = v ? (m && m.name) || v : sel.options[0] ? sel.options[0].text : '';
  b.querySelector('.mpb-s').textContent = v && m && m.name && m.name !== v ? v : '';
}
$('#sa-pick').onclick = () => mpOpen({
  title: 'Модель субагента', sub: ($('#sa-prov').selectedOptions[0]?.text || '').replace(/ ✓$/, ''),
  items: () => {
    const sel = $('#sa-model'), cur = sel.value, d = sel.options[0], out = [{ id: '', name: d ? d.text : 'По умолчанию', pinned: true }];
    if (cur && !saList.some(m => m.id === cur)) out.push({ id: cur, name: cur });
    for (const m of saList) out.push(mpSubItem(m));
    return out;
  },
  value: () => $('#sa-model').value, refresh: () => saModels(true),
  empty: 'Моделей нет: провайдер не настроен или не прислал список. Нажми «Обновить».',
  onPick: id => { const sel = $('#sa-model'); if (![...sel.options].some(x => x.value === id)) sel.add(new Option(id, id)); sel.value = id; saSync(); sel.dispatchEvent(new Event('change')); }
});
$('#sa-ref').onclick = () => saModels(true);
$('#sa-steps').onchange = () => {
  const n = Math.round(+$('#sa-steps').value);
  if (!(n >= 1 && n <= 500)) { saH('Шагов у субагента — от 1 до 500', 'err'); return; }
  saSave({ subMaxSteps: n });
};
$('#c-reset').onclick = async () => {
  if (!await ask('Сброс', 'Вернуть настройки как было с завода? Ключи API всех сохранённых провайдеров тоже сотрутся. Применится после «Сохранить».', null, 'Сбросить')) return;
  fill(DEF); $('#c-sys').value = ''; $('#c-steps').value = srvSet?.maxStepsDef || DEF.maxSteps; $('#c-key').placeholder = 'sk-…'; $('#c-forget').hidden = true; clearKey = true;
};
/* забыть сохранённого провайдера: ключ и модель стираются на сервере сразу, без «Сохранить» */
$('#c-forget').onclick = async () => {
  const base = $('#c-base').value.trim().replace(/\/+$/, ''), sv = provSaved[base]; if (!sv) return;
  const name = prov.options[prov.selectedIndex]?.text.replace(/ ✓$/, '') || base;
  const act = base === String(srvSet?.base || '').replace(/\/+$/, '');
  if (!await ask('Провайдер', 'Забыть ' + name + '? Ключ API и модель для него сотрутся с сервера.' + (act ? ' Сейчас Personal Computer работает через него — без ключа модель отвечать не будет.' : ''), null, 'Забыть')) return;
  try {
    srvSet = await api('api/settings', { method: 'PUT', json: { forget: base } });
    provSaved = Object.fromEntries((srvSet.provs || []).map(p => [p.base, p])); provOpts();
    $('#c-key').value = ''; syncSet(); loadModels();
  } catch (e) { const h = $('#mh'); h.textContent = 'Не получилось: ' + e.message; h.dataset.s = 'err'; }
};
$('#c-save').onclick = async () => {
  const st = readSteps(); if (!st) return;
  cfg.tts = $('#c-tts').checked; cfg.sfx = $('#c-sfx').checked; cfg.room = $('#c-room').checked; cfg.vlang = $('#c-vlang').value;
  cfg.tte = $('#c-tte')?.value || cfg.tte; cfg.ttm = $('#c-ttm')?.value || cfg.ttm; cfg.ttv = $('#c-ttv')?.value || cfg.ttv; cfg.ttst = ($('#c-ttst')?.value ?? cfg.ttst ?? '').trim().slice(0, 300); cfg.ttsx = $('#c-ttsx') ? $('#c-ttsx').checked : cfg.ttsx; cfg.ttw = $('#c-ttw')?.value || cfg.ttw; window.ttsSaved && ttsSaved();
  cfg.stt = $('#c-stt').value; cfg.sttm = $('#c-sttm').value; cfg.slang = $('#c-slang').value; cfg.vocab = $('#c-vocab').value.trim().slice(0, 20000);
  try { window.personalComputerRoom && personalComputerRoom.sndUI(); } catch (x) {}
  if (!cfg.tts && window.personalComputerStop) personalComputerStop();
  const body = { base: $('#c-base').value.trim(), model: $('#c-model').value.trim(), sys: $('#c-sys').value.trim(), vis: $('#c-vis').checked, think: $('#c-think').checked, ...st };
  if (isCo(body.base) || ((isKr(body.base) || isAg(body.base) || isDa(body.base) || isNv(body.base) || isGm(body.base) || (window.isOc && isOc(body.base)) || (window.isTr && isTr(body.base))) && !$('#f-effort').hidden)) body.effort = $('#c-effort').value;
  const gm = window.gmBody && gmBody(body.base); if (gm) body.gm = gm;
  const gk = window.gmKeysBody && gmKeysBody(body.base); if (gk) body.gmKeys = gk;
  const k = $('#c-key').value.trim();
  if (k) body.key = k; else if (clearKey) body.clearKey = true;
  try {
    srvSet = await api('api/settings', { method: 'PUT', json: body }); mirror(); save();
    $('#dlg').close();
    const w = $('#msgs .empty'); if (w && !w.dataset.cleared) { w.remove(); welcomeS(); }
  } catch (e) { stab('ai'); const h = $('#mh'); window.grpShow && grpShow(h); h.textContent = 'Не сохранилось: ' + e.message; h.dataset.s = 'err'; }
};
/* Qwen и DeepSeek: умеет ли выбранная модель размышлять — переключатель следует за моделью (must — без размышления не работает) */
let qwInfo = {};
window.qwInfoOf = () => qwInfo[mi().value.trim()] || null;
function qwThink() {
  const m = qwInfoOf(), c = $('#c-think'), s = c.closest('label').querySelector('small');
  c.disabled = !!m && (m.must || !m.think);
  if (m && m.must) c.checked = true; else if (m && !m.think) c.checked = false;
  s.textContent = m && m.must ? 'Эта модель всегда сначала думает' : m && !m.think ? 'Эта модель отвечает сразу, без размышлений' : THINK_SUB;
  if (isKr($('#c-base').value)) { coEffort(); krHint(); }
  if (isAg($('#c-base').value)) { coEffort(); agHint(); }
}
mi().addEventListener('input', qwThink); mi().addEventListener('change', qwThink);
/* Coarena: уровни размышления выбранной модели (из /models сайта) — список под моделью следует за ней */
let coInfo = {};
window.coNames = { none: 'Без размышлений', minimal: 'Минимальный', low: 'Низкий', medium: 'Средний', high: 'Высокий', xhigh: 'Очень высокий', max: 'Максимальный' };
window.coInfoOf = () => coInfo[mi().value.trim()] || null;
/* Kiro: глубина — из умений выбранной модели, и только когда размышление включено */
const krNames = { minimal: 'Минимальная', low: 'Низкая', medium: 'Средняя', high: 'Высокая', xhigh: 'Очень высокая', max: 'Максимальная' };
window.coEffort = () => {
  /* Antigravity: глубина — из умений выбранной модели; переключателя нет — думают почти все модели, а у тех, где уровень
     записан в названии («High», «Low»), его выбирает сам Google */
  if (isAg($('#c-base').value)) {
    const sel = $('#c-effort'), m = qwInfoOf(), list = m && m.efforts ? m.efforts : [];
    sel.textContent = ''; for (const e of list) sel.add(new Option(krNames[e] || e, e));
    sel.value = list.includes(effortVal) ? effortVal : list.includes('medium') ? 'medium' : list.includes('high') ? 'high' : list[0] || '';
    $('#f-effort').hidden = !list.length;
    return;
  }
  if (isKr($('#c-base').value)) {
    const sel = $('#c-effort'), m = qwInfoOf(), list = m && m.efforts ? m.efforts : [], c = $('#c-think');
    sel.textContent = ''; for (const e of list) sel.add(new Option(krNames[e] || e, e));
    sel.value = list.includes(effortVal) ? effortVal : list.includes('medium') ? 'medium' : list[0] || '';
    $('#f-effort').hidden = !list.length || !c.checked || (!!m && m.must);
    return;
  }
  const sel = $('#c-effort'), m = coInfoOf(), list = m && m.efforts && m.efforts.length ? m.efforts : Object.keys(coNames);
  sel.textContent = ''; sel.add(new Option('Как решит модель', ''));
  for (const e of list) sel.add(new Option(coNames[e] || e, e));
  /* такого уровня у этой модели нет — «как решит модель» (выбор остаётся в памяти для других моделей) */
  sel.value = list.includes(effortVal) ? effortVal : '';
};
$('#c-effort').onchange = () => { effortVal = $('#c-effort').value; };
$('#c-think').addEventListener('change', () => { if (isKr($('#c-base').value)) coEffort(); });
mi().addEventListener('input', () => coEffort()); mi().addEventListener('change', () => coEffort());

/* ---------- карточка аккаунта Qwen / DeepSeek ----------
   s: none — не подключён, wait — проверяю, ok — подключён, bad — не подошло. Вместо полотна текста —
   статус одной строкой и короткая причина; полный текст ошибки — под «?» (waNote) */
const short = t => { t = String(t || '').trim(); const m = /^(.{12,140}?[.!?])(\s|$)/.exec(t); return m ? m[1] : t.length > 140 ? t.slice(0, 139) + '…' : t; };
function waState(st, o = {}) {
  const wa = $('#wa'), w = webOf($('#c-base').value);
  wa.dataset.s = st;
  $('#wa-s').textContent = { none: 'Не подключён', wait: 'Проверяю…', ok: o.fresh ? 'Токен подходит' : 'Подключён', bad: 'Не подключён' }[st];
  $('#wa-me').hidden = st !== 'ok';
  $('#wa-who').textContent = o.who || ''; $('#wa-sub').textContent = o.sub || '';
  const m = $('#wa-msg'); m.textContent = o.msg ? short(o.msg) : ''; m.hidden = !o.msg;
  waNote = o.msg ? String(o.msg).trim() : '';
  doBtn($('#wa-do'), o.act);
  /* подключён — способы входа прячутся (их показывает «Другой аккаунт») */
  if (st !== 'ok') wa.classList.remove('swap');
  if (w && st !== 'wait') { const tk = $('#wa-tok'); if (o.fresh || (st === 'bad' && $('#c-key').value.trim())) tk.open = true; }
}
/* вход по email и паролю (Qwen; DeepSeek — и по телефону): сервер сам получает токен и обновляет его до истечения */
const qst = (t, s) => { const h = $('#c-qst'); h.textContent = t; if (s) h.dataset.s = s; else delete h.dataset.s; if (!t) doBtn($('#c-qdo')); };
/* кнопка действия под сообщением: { label, fn } или ничего */
function doBtn(box, act) {
  box.textContent = ''; box.hidden = !act; if (!act) return;
  const b = document.createElement('button'); b.type = 'button'; b.className = 'pbtn sm';
  b.innerHTML = '<i class="pi"></i><span></span>'; b.lastChild.textContent = act.label; b.onclick = act.fn; box.append(b);
}
const loggedIn = async () => {
  $('#c-qpass').value = ''; $('#c-key').value = ''; $('#wa-pw').open = false;
  srvSet = await api('api/settings'); provSaved = Object.fromEntries((srvSet.provs || []).map(p => [p.base, p])); provOpts();
  qst('', ''); keyHint(); loadModels();
};
$('#c-qlogin').onclick = async () => {
  const w = webOf($('#c-base').value), ds = w === WEB.ds;
  const login = $('#c-qmail').value.trim(), password = $('#c-qpass').value;
  if (!login || !password) { qst(ds ? 'Впиши email (или телефон) и пароль от chat.deepseek.com' : 'Впиши email и пароль от chat.qwen.ai', 'err'); return; }
  const b = $('#c-qlogin'); b.disabled = true; qst(ds ? 'Вхожу в DeepSeek…' : 'Вхожу в Qwen…', 'wait');
  try {
    await post(ds ? 'api/deepseek/login' : 'api/qwen/login', ds ? { login, password } : { email: login, password });
    await loggedIn();
  } catch (e) {
    qst(short(e.message), 'err');
    const j = e.j || {};
    /* DeepSeek: проверка «я не робот» — пройти и войти снова; незнакомое устройство — войти один раз в окне сайта
       (логин и пароль сервер запомнил — сохранит их после входа), а без браузера на сервере — закладкой из своего браузера */
    if (j.captcha) doBtn($('#c-qdo'), { label: 'Пройти проверку', fn: () => openCheck('check', () => $('#c-qlogin').click(), ds ? 'deepseek' : 'qwen', j.url || '') });
    else if (ds && j.device && j.browser) doBtn($('#c-qdo'), { label: 'Войти в окне DeepSeek', fn: () => openCheck('login', () => loggedIn()) });
    else if (ds && j.device) qst('DeepSeek не узнал устройство. Один раз нажми «Войти через Google» с компьютера — закладка принесёт и отпечаток браузера, — а потом снова «Войти». Или поставь браузер на сервер: тогда вход откроется прямо здесь.', 'err');
  }
  finally { b.disabled = false; }
};
$('#c-qpass').onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); $('#c-qlogin').click(); } };
$('#c-qmail').onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); $('#c-qpass').focus(); } };
/* «Отключить»: токен (и вход по паролю у Qwen) стираются с сервера сразу, без «Сохранить» */
$('#wa-out').onclick = async () => {
  const base = $('#c-base').value.trim().replace(/\/+$/, ''), w = webOf(base); if (!w) return;
  const act = base === String(srvSet?.base || '').replace(/\/+$/, '');
  if (!await ask(w.name, 'Отключить аккаунт ' + w.name + '? ' + (w.zc ? 'Вход и API-ключ' : w.kiro || w.ag || w.oc ? 'Доступ и ключ его обновления' : 'Токен' + (w === WEB.ds ? ', логин, пароль и cookies сайта' : w.pw ? ', email и хеш пароля' : '')) + ' сотрутся с сервера.' + (act ? ' Сейчас Personal Computer работает через него — без аккаунта модель отвечать не будет.' : ''), null, 'Отключить')) return;
  try {
    srvSet = await api('api/settings', { method: 'PUT', json: { forget: base } });
    provSaved = Object.fromEntries((srvSet.provs || []).map(p => [p.base, p])); provOpts();
    $('#c-key').value = ''; syncSet(); loadModels();
  } catch (e) { waState('bad', { msg: 'Не получилось отключить: ' + e.message }); }
};
const qwDate = ms => ms - Date.now() < 864e5 ? new Date(ms).toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' }) : new Date(ms).toLocaleDateString('ru-RU', { day: 'numeric', month: 'long' });
loadModels = async function () {
  const base = $('#c-base').value.trim().replace(/\/+$/, ''), key = $('#c-key').value.trim(), h = $('#mh'), t = ++mt;
  if (!base) { h.textContent = ''; delete h.dataset.s; return; }
  h.textContent = 'Сервер проверяет связь с моделью…'; h.dataset.s = 'wait';
  /* Kiro: аккаунт и кредиты — в карточке, модели — с умениями и расходом кредитов */
  if (isKr(base)) {
    qwInfo = {}; waState('wait'); h.textContent = ''; delete h.dataset.s;
    try {
      const r = await post('api/models', { base }); if (t !== mt) return;
      mdl = r.models.slice(); qwInfo = Object.fromEntries((r.info || []).map(m => [m.id, m]));
      /* вошёл, но работает Personal Computer пока через другого провайдера — подсказываем, как переключиться */
      const act = isKr(srvSet && srvSet.base);
      waState('ok', { who: r.login || 'Аккаунт Kiro', sub: [r.how && r.how !== 'token' ? 'Вход через ' + r.way : 'Вход по токену', act ? 'доступ обновляется сам' : 'нажми «Сохранить», чтобы работать через Kiro', r.live ? '' : 'список моделей — основной (Kiro свой не прислал)'].filter(Boolean).join(' · ') });
      krCredits(r.credits);
      const cur = mi().value.trim(); if (mdl.length && (!cur || !mdl.includes(cur))) mi().value = r.def || mdl[0];
      provNew = false; qwThink();
      krResume(true);
    } catch (e) {
      if (t !== mt) return; mdl = []; krCredits(null);
      if (e.j && e.j.needKey) { waState('none'); krResume(false); return; }
      waState('bad', { msg: e.message });
      krResume(false);
    }
    return;
  }
  /* Antigravity: аккаунт, план и лимиты — в карточке, модели — с умениями и остатком лимита у каждой */
  if (isAg(base)) {
    qwInfo = {}; waState('wait'); h.textContent = ''; delete h.dataset.s;
    try {
      const r = await post('api/models', { base }); if (t !== mt) return;
      mdl = r.models.slice(); qwInfo = Object.fromEntries((r.info || []).map(m => [m.id, m]));
      const act = isAg(srvSet && srvSet.base);
      waState('ok', { who: r.login || 'Аккаунт Google', sub: [r.plan ? 'план ' + r.plan : '', r.how === 'token' ? 'вход по токену' : 'вход через Google', act ? 'доступ обновляется сам' : 'нажми «Сохранить», чтобы работать через Antigravity', r.live ? '' : 'список моделей — основной (Google свой не прислал)'].filter(Boolean).join(' · ') });
      agQuota(r.quota);
      const cur = mi().value.trim(); if (mdl.length && (!cur || !mdl.includes(cur))) mi().value = r.def || mdl[0];
      provNew = false; qwThink();
      agResume(true);
    } catch (e) {
      if (t !== mt) return; mdl = []; agQuota(null);
      if (e.j && e.j.needKey) { waState('none'); agResume(false); return; }
      /* Google просит подтвердить аккаунт — ссылка на проверку прямо из карточки */
      const v = e.j && e.j.verify;
      waState('bad', { msg: e.message, act: v ? { label: 'Подтвердить аккаунт', fn: () => window.open(v, '_blank', 'noopener') } : null });
      agResume(false);
    }
    return;
  }
  /* Qwen и DeepSeek: проверка аккаунта — в карточке; список моделей — у Qwen (у DeepSeek модель одна) */
  if (webOf(base)) {
    qwInfo = {}; waState('wait'); h.textContent = ''; delete h.dataset.s;
    const w = webOf(base), typed = !!key;
    try {
      const r = await post('api/models', { base, key }); if (t !== mt) return;
      mdl = r.models.slice(); qwInfo = Object.fromEntries((r.qwen || r.info || []).map(m => [m.id, m]));
      const left = r.exp ? r.exp - Date.now() : 0;
      if (w === WEB.qw && r.exp && left < 0 && !r.login) waState('bad', { msg: 'Токен Qwen истёк. Войди по email и паролю или через Google — и он больше не будет истекать сам.' });
      else waState('ok', { fresh: typed, who: r.login || 'Вход по токену',
        sub: typed ? 'Нажми «Сохранить», чтобы подключить' : w === WEB.ds ? (r.pw ? 'Вход по паролю · токен обновляется сам' : '') : r.login ? 'Токен обновляется сам' : r.exp ? 'Токен действует до ' + qwDate(r.exp) : '' });
      const cur = mi().value.trim(); if (mdl.length && (!cur || !mdl.includes(cur))) mi().value = mdl[0];
      provNew = false; qwThink();
    } catch (e) {
      if (t !== mt) return; mdl = [];
      if (e.j && e.j.needKey && !(provSaved[base] && provSaved[base].hasKey)) { waState('none'); return; }
      /* DeepSeek попросил проверку — пройти её прямо отсюда и проверить связь снова */
      waState('bad', { msg: e.message, act: e.j && e.j.captcha ? { label: 'Пройти проверку', fn: () => openCheck('check', () => loadModels(), w === WEB.qw ? 'qwen' : 'deepseek', e.j.url || '') } : null });
    }
    return;
  }
  /* Coarena: модели с уровнями размышления, ключ и остаток бесплатного лимита на сегодня */
  if (isCo(base)) {
    try {
      const r = await post('api/models', { base, key }); if (t !== mt) return;
      mdl = r.models.slice(); coInfo = Object.fromEntries((r.info || []).map(m => [m.id, m]));
      const L = r.limits, usd = x => '$' + (Math.round(x * 100) / 100);
      h.textContent = 'Моделей: ' + mdl.length + '. Выбери из списка — кнопка справа от поля' + (L ? '. Ключ подходит' + (L.usd != null && L.used != null ? ' · сегодня потрачено ' + usd(L.used) + ' из ' + usd(L.usd) : '') : '');
      if (r.needKey) { h.textContent += '. Вставь ключ coa_… с coarena.ai/account/api'; delete h.dataset.s; } else h.dataset.s = 'ok';
      const cur = mi().value.trim(); if (mdl.length && (!cur || !mdl.includes(cur))) mi().value = mdl.find(x => /sonnet/.test(x)) || mdl[0];
      provNew = false; coEffort();
    } catch (e) { if (t !== mt) return; mdl = []; h.dataset.s = 'err'; h.textContent = e.message; }
    return;
  }
  try {
    const { models: ids, free, needKey } = await post('api/models', { base, key }); if (t !== mt) return;
    const f = ids.filter(x => !/embed|whisper|tts|dall-e|moderation|image|audio|realtime|transcribe/i.test(x));
    mdl = [...new Set(f.length ? f : ids)].sort();
    h.textContent = (mdl.length ? 'Связь есть, моделей: ' + mdl.length + '. Выбери из списка — кнопка справа от поля' : 'Связь есть') + (free ? '. ' + freeNote(free) : ''); h.dataset.s = 'ok';
    /* /models у OpenRouter и Ollama Cloud отвечает и без ключа, а модель без него — нет */
    if (needKey) { h.textContent += '. Вставь API ключ — без него модель не ответит'; delete h.dataset.s; }
    const cur = mi().value.trim(); if (mdl.length && (!cur || (cur === DEF.model && !mdl.includes(cur)) || (provNew && !mdl.includes(cur)) || (free && !isFree(cur)))) mi().value = pickModel(mdl);
    if (mdl.length) provNew = false;
  } catch (e) {
    if (t !== mt) return; mdl = []; h.dataset.s = 'err';
    const u = e.j && e.j.upstream;
    if ((e.status === 401 || e.status === 403 || u === 401 || u === 403) && !key && !(provSaved[base] && provSaved[base].hasKey)) { h.textContent = 'Вставь API ключ — после этого загружу список моделей'; delete h.dataset.s; return; }
    h.textContent = e.status === 401 || e.status === 403 || u === 401 || u === 403 ? 'Ключ не подошёл. Проверь его' : e.message === 'format' ? 'Сервер ответил, но не списком моделей. Модель можно вписать вручную' : /^Это не ключ/.test(e.message) ? e.message : 'Список моделей недоступен (' + e.message + '). Впиши модель вручную';
  }
};

/* ---------- Kiro: вход окошком Kiro в своём браузере ----------
   Сервер получает у Kiro код и адрес страницы входа (вход «по коду устройства», как у Kiro CLI), а здесь эта страница
   открывается окошком в ТВОЁМ браузере: там ты уже вошёл в Google или GitHub, и Google не мешает входу. Ты подтверждаешь
   вход, сервер, опрашивая Kiro, сам забирает доступ, а экран следит за сервером и, когда готово, показывает аккаунт */
const kst = (t, s) => { const h = $('#c-kst'); h.textContent = t || ''; if (s) h.dataset.s = s; else delete h.dataset.s; };
let krT = 0, krGen = 0;
window.krReset = () => { clearTimeout(krT); krGen++; $('#wa-kw').hidden = true; kst(''); document.querySelectorAll('[data-kr]').forEach(b => { b.disabled = false; }); };
const KR_WAYS = { google: 'Google', github: 'GitHub', email: 'email', builder: 'AWS Builder ID' };
async function krStart(how) {
  krReset();
  const g = krGen, btns = document.querySelectorAll('[data-kr]');
  btns.forEach(b => { b.disabled = true; });
  /* окно — сразу, в обработчике нажатия (иначе браузер заблокирует его как всплывающее), адрес — когда сервер его получит.
     opener обнуляем: странице входа незачем доступ к приложению */
  let win = null;
  try { win = window.open('', 'kiro-login', 'popup,width=540,height=780'); if (win) { try { win.document.title = 'Вход в Kiro…'; win.document.body.style.cssText = 'font:16px system-ui;padding:24px;color:#555'; win.document.body.textContent = 'Открываю вход в Kiro…'; } catch (e) {} } } catch (e) { win = null; }
  kst(how === 'email' ? 'Открываю вход в Kiro по email…' : 'Открываю вход через ' + KR_WAYS[how] + '…', 'wait');
  let r;
  try { r = await post('api/kiro/login', { how }); }
  catch (e) { try { win && win.close(); } catch (x) {} if (g === krGen) { btns.forEach(b => { b.disabled = false; }); kst(e.message, 'err'); } return; }
  if (g !== krGen) { try { win && win.close(); } catch (x) {} return; }
  let opened = false;
  /* сначала адрес, потом отвязка: окно без opener браузер уже не даст перевести на другой сайт */
  try { if (win && !win.closed) { win.location.replace(r.url); opened = true; try { win.opener = null; } catch (x) {} } } catch (e) {}
  krShow(r, opened);
  krT = setTimeout(() => krPoll(g), 1500);
}
function krShow(r, opened) {
  $('#wa-kw').hidden = false; kst('');
  $('#wa-kt').textContent = (opened ? 'В окне ' : 'Открой окно входа и ') + (r.how === 'email' ? 'войди в Kiro по email (или зарегистрируйся) и подтверди вход' : r.how === 'builder' ? 'войди в AWS Builder ID и разреши доступ' : 'войди через ' + (KR_WAYS[r.how] || r.way) + ' и подтверди вход в Kiro') + ' — дальше я всё сделаю сам.';
  $('#wa-kc').textContent = r.code || '—';
  const a = $('#wa-kopen'); a.href = r.url; a.lastChild.textContent = opened ? 'Открыть окно снова' : 'Открыть окно входа';
}
async function krPoll(g) {
  if (g !== krGen) return;
  let r;
  try { r = await api('api/kiro/login'); } catch (e) { krT = setTimeout(() => krPoll(g), 3000); return; }
  if (g !== krGen) return;
  if (r.state === 'wait' || r.state === 'save') { krT = setTimeout(() => krPoll(g), r.state === 'save' ? 700 : 1500); return; }
  krReset();
  if (r.state === 'ok') { kst(r.msg || 'Kiro подключён.', 'ok'); window.sfx && sfx('recv'); await loggedIn(); kst(r.msg || 'Kiro подключён.', 'ok'); }
  else kst(r.msg || 'Вход не состоялся — нажми кнопку ещё раз.', 'err');
}
document.querySelectorAll('[data-kr]').forEach(b => { b.onclick = () => krStart(b.dataset.kr); });
$('#wa-kx').onclick = () => { krReset(); api('api/kiro/login', { method: 'DELETE' }).catch(() => {}); };
/* закрыли настройки — следить перестаём; сервер сам доведёт вход до конца, а карточка покажет его при следующем открытии */
$('#dlg').addEventListener('close', () => krReset());
/* открыли настройки, а вход ещё идёт (окно Kiro открыто) — снова показываем код и следим */
async function krResume(on) {
  const g = krGen;
  let r; try { r = await api('api/kiro/login'); } catch (e) { return; }
  if (g !== krGen || r.state !== 'wait' || !isKr($('#c-base').value)) return;
  if (on) { $('#wa').classList.add('swap'); $('#wa-swap').setAttribute('aria-expanded', 'true'); }
  document.querySelectorAll('[data-kr]').forEach(b => { b.disabled = true; });
  krShow(r, true); krT = setTimeout(() => krPoll(krGen), 1500);
}
/* «Токен вручную»: refreshToken или файл kiro-auth-token.json из Kiro IDE */
$('#c-kimp').onclick = async () => {
  const t = $('#c-kimpt').value.trim(), st = $('#c-kist'), b = $('#c-kimp');
  const say = (x, s) => { st.textContent = x; if (s) st.dataset.s = s; else delete st.dataset.s; };
  if (!t) { say('Вставь refreshToken или содержимое kiro-auth-token.json', 'err'); return; }
  b.disabled = true; say('Проверяю токен в Kiro…', 'wait');
  try { const r = await post('api/kiro/import', { text: t }); $('#c-kimpt').value = ''; $('#wa-tok').open = false; say(''); await loggedIn(); kst('Kiro подключён' + (r.login ? ': ' + r.login : '') + '.', 'ok'); }
  catch (e) { say(e.message, 'err'); }
  finally { b.disabled = false; }
};
/* кредиты месяца: сколько осталось, бонус новичка, когда обновятся */
const krNum = x => (Math.round(x * 100) / 100).toLocaleString('ru-RU');
const krDay = ms => new Date(ms).toLocaleDateString('ru-RU', { day: 'numeric', month: 'long' });
function krCredits(c) {
  const box = $('#wa-cr');
  if (!c || c.limit == null) { box.hidden = true; return; }
  const left = Math.max(0, c.limit - (c.used || 0)), tr = c.trial, tl = tr ? Math.max(0, tr.limit - tr.used) : 0, all = left + tl + Math.max(0, c.bonus || 0);
  box.hidden = false;
  $('#wa-crl').textContent = 'Кредиты' + (c.plan ? ' · ' + c.plan : '');
  $('#wa-crn').textContent = 'осталось ' + krNum(all) + (tr || c.bonus ? '' : ' из ' + krNum(c.limit));
  const cap = c.limit + (tr ? tr.limit : 0) + Math.max(0, c.bonus || 0);
  $('#wa-crb').style.width = (cap ? Math.round(all / cap * 100) : 0) + '%';
  if (all < Math.max(2, cap * 0.1)) box.dataset.low = '1'; else delete box.dataset.low;
  $('#wa-crs').textContent = ['в месяц: ' + krNum(left) + ' из ' + krNum(c.limit), tr ? 'бонус: ' + krNum(tl) + ' из ' + krNum(tr.limit) + (tr.until ? ' до ' + krDay(tr.until) : '') : '', c.bonus > 0 ? 'доп.: ' + krNum(c.bonus) : '', c.reset ? 'обновятся ' + krDay(c.reset) : ''].filter(Boolean).join(' · ');
}
/* модели Kiro: в списке — имя и расход кредитов, под полем — что выбрано */
const krRate = m => m.rate == null ? '' : m.rate === 0 ? 'бесплатно' : '×' + krNum(m.rate);
function krHint() {
  const m = qwInfoOf(), h = $('#mh');
  if (!isKr($('#c-base').value) || h.dataset.s === 'err') return;
  if (!m) { if (mdl.length && !/^Kiro не прислал/.test(h.textContent)) { h.textContent = 'Такой модели нет у твоего аккаунта Kiro — выбери из списка'; h.dataset.s = 'err'; } return; }
  h.textContent = [m.name, krRate(m) && (m.rate === 0 ? 'не тратит кредиты' : 'расход кредитов ' + krRate(m)), m.img ? 'видит картинки' : 'без картинок', m.ctx ? 'контекст ' + Math.round(m.ctx / 1000) + ' тыс. токенов' : ''].filter(Boolean).join(' · ');
  h.dataset.s = 'ok';
}
mi().addEventListener('input', () => { if (isKr($('#c-base').value)) { delete $('#mh').dataset.s; krHint(); } });

/* ---------- Antigravity: вход через Google в своём браузере ----------
   Сервер выдаёт адрес страницы Google (OAuth самого Antigravity), здесь она открывается окошком в ТВОЁМ браузере: там ты
   уже вошёл в Google — выбрать аккаунт и «Разрешить». Google отправляет окно на http://localhost:51121/oauth-callback?code=…
   (так зарегистрирован Antigravity): если Personal Computer открыт на этом же компьютере, сервер ловит адрес сам, иначе
   адрес вставляют сюда — кнопкой «Вставить» (читает буфер обмена), в поле или сам подхватится при возвращении во вкладку,
   если браузер уже разрешил читать буфер. Сервер меняет код на доступ, находит проект и показывает аккаунт */
/* разметка Antigravity — здесь, а не в index.html (страница и так большая): вход, «Токен вручную», лимиты в карточке */
$('#wa-kr').insertAdjacentHTML('afterend', `<div class="wa-kr" id="wa-ag" hidden>
  <div class="wa-g"><button class="pbtn gbtn" id="c-agin" type="button"><i class="gi" aria-hidden="true"></i><span>Войти через Google</span></button><button class="qm" type="button" data-help="agin" aria-label="Как это работает">?</button></div>
  <div class="wa-kw" id="wa-aw" role="status" hidden>
    <ol class="wa-gs"><li id="wa-a1"></li><li id="wa-a2"></li><li id="wa-a3"></li></ol>
    <label class="f ag-paste">Адрес страницы localhost<span class="fx"><input id="c-agurl" inputmode="url" autocapitalize="off" autocomplete="off" spellcheck="false" placeholder="http://localhost:51121/oauth-callback?…"><button class="pbtn sm" id="c-agpaste" type="button"><i class="pi"></i><span>Вставить</span></button></span></label>
    <div class="wa-ka"><a class="pbtn sm" id="wa-aopen" href="#" target="_blank" rel="noopener noreferrer"><i class="pi"></i><span>Открыть окно Google</span></a><button class="wl" id="wa-ax" type="button">Отмена</button></div>
  </div>
  <small class="wst" id="c-ast"></small>
</div>`);
$('#kr-imp').insertAdjacentHTML('afterend', `<div class="kr-imp" id="ag-imp" hidden><label class="f">refresh_token или файл входа<textarea id="c-aimpt" spellcheck="false" autocapitalize="off" autocomplete="off" placeholder='1//0g… или {"refresh_token": "1//0g…", …}'></textarea></label><button class="pbtn" id="c-aimp" type="button"><i class="pi"></i><span>Подключить</span></button><small class="wst" id="c-aist"></small></div>`);
$('#wa-cr').insertAdjacentHTML('beforebegin', '<div class="wa-cr wa-q" id="wa-q" hidden><div class="wa-crt"><span id="wa-ql">Лимиты моделей</span><b id="wa-qn"></b></div><div id="wa-qs"></div></div>');
/* показать вход Antigravity, когда выбран он (остальную карточку настраивает keyHint в index.html) */
const keyHint0 = keyHint;
keyHint = function () { keyHint0(); const ag = isAg($('#c-base').value); $('#wa-ag').hidden = !ag; $('#ag-imp').hidden = !ag; if (!ag) $('#wa-q').hidden = true; };
const ast = (t, s) => { const h = $('#c-ast'); h.textContent = t || ''; if (s) h.dataset.s = s; else delete h.dataset.s; };
let agT = 0, agGen = 0, agWin = null, agSent = '';
const isLoop = () => /^(localhost|127(\.\d{1,3}){3}|\[::1\])$/.test(location.hostname);
/* похоже на адрес со страницы localhost (или на сам код 4/0A…) */
const agLike = t => { t = String(t || '').trim(); return (/localhost|127\.0\.0\.1|oauth-callback/i.test(t) && /[?&#]code=/.test(t)) || /^4\/[\w.~-]{10,}$/.test(t); };
window.agReset = () => { clearTimeout(agT); agGen++; agSent = ''; $('#wa-aw').hidden = true; ast(''); $('#c-agin').disabled = false; $('#c-agurl').value = ''; };
async function agStart() {
  agReset();
  const g = agGen, b = $('#c-agin');
  b.disabled = true;
  /* окно — сразу, в обработчике нажатия (иначе браузер заблокирует его как всплывающее), адрес — когда сервер его выдаст */
  let win = null;
  try { win = window.open('', 'ag-login', 'popup,width=520,height=720'); if (win) { try { win.document.title = 'Вход в Google…'; win.document.body.style.cssText = 'font:16px system-ui;padding:24px;color:#555'; win.document.body.textContent = 'Открываю вход Google…'; } catch (e) {} } } catch (e) { win = null; }
  ast('Открываю вход Google…', 'wait');
  let r;
  try { r = await post('api/antigravity/login', {}); }
  catch (e) { try { win && win.close(); } catch (x) {} if (g === agGen) { b.disabled = false; ast(e.message, 'err'); } return; }
  if (g !== agGen) { try { win && win.close(); } catch (x) {} return; }
  let opened = false;
  /* сначала адрес, потом отвязка: окно без opener браузер уже не даст перевести на другой сайт */
  try { if (win && !win.closed) { win.location.replace(r.url); opened = true; try { win.opener = null; } catch (x) {} } } catch (e) {}
  agWin = opened ? win : null;
  agShow(r, opened);
  agT = setTimeout(() => agPoll(g), 1500);
}
function agShow(r, opened) {
  $('#wa-aw').hidden = false; ast('');
  $('#wa-a1').textContent = (opened ? 'В открывшемся окне' : 'Открой окно Google и в нём') + ' выбери аккаунт и нажми «Разрешить».';
  $('#wa-a2').textContent = 'Окно откроет страницу localhost — она не загрузится, так и должно быть. Скопируй её адрес из адресной строки.';
  $('#wa-a3').textContent = isLoop() ? 'Personal Computer открыт на этом компьютере — вход, скорее всего, завершится сам. Если нет — вставь адрес ниже.' : 'Нажми «Вставить» — дальше я всё сделаю сам.';
  const a = $('#wa-aopen'); a.href = r.url; a.lastChild.textContent = opened ? 'Открыть окно Google снова' : 'Открыть окно Google';
}
async function agPoll(g) {
  if (g !== agGen) return;
  let r;
  try { r = await api('api/antigravity/login'); } catch (e) { agT = setTimeout(() => agPoll(g), 3000); return; }
  if (g === agGen) agState(r, g);
}
function agState(r, g) {
  clearTimeout(agT);
  if (r.state === 'wait' || r.state === 'save') {
    /* код не подошёл (скопировали не целиком) — вход продолжается: можно вставить адрес ещё раз */
    if (r.state === 'save') ast('Подключаю аккаунт: доступ, проект и модели…', 'wait'); else if (r.msg) ast(r.msg, 'err');
    agT = setTimeout(() => agPoll(g), r.state === 'save' ? 700 : 1500);
    return;
  }
  agReset();
  if (r.state === 'ok') {
    try { if (agWin && !agWin.closed) agWin.close(); } catch (e) {}
    const msg = r.msg || 'Antigravity подключён.';
    ast(msg, 'ok'); window.sfx && sfx('recv');
    loggedIn().then(() => ast(msg, 'ok'));
  } else ast(r.msg || 'Вход не состоялся — нажми «Войти через Google» ещё раз.', 'err');
}
async function agSend(t) {
  t = String(t || '').trim();
  if (!t || t === agSent || $('#wa-aw').hidden) return;
  agSent = t;
  const g = agGen;
  ast('Проверяю вход…', 'wait');
  try { const r = await api('api/antigravity/login', { method: 'PUT', json: { text: t } }); if (g === agGen) agState(r, g); }
  catch (e) { if (g === agGen) { agSent = ''; ast(e.message, 'err'); } }
}
/* буфер обмена: по кнопке — всегда (браузер может спросить разрешение), при возвращении во вкладку — только если уже разрешено */
async function agClip(auto) {
  if ($('#wa-aw').hidden) return;
  const cb = navigator.clipboard;
  if (!cb || !cb.readText) { if (!auto) { $('#c-agurl').focus(); ast('Вставь адрес в поле: долгое нажатие → «Вставить» (или Ctrl+V).'); } return; }
  if (auto) { try { if ((await navigator.permissions.query({ name: 'clipboard-read' })).state !== 'granted') return; } catch (e) { return; } }
  let t = '';
  try { t = await cb.readText(); } catch (e) { if (!auto) { $('#c-agurl').focus(); ast('Браузер не дал прочитать буфер обмена — вставь адрес в поле сам.'); } return; }
  if (agLike(t)) { $('#c-agurl').value = t.trim(); agSend(t); }
  else if (!auto) { $('#c-agurl').focus(); ast('В буфере обмена нет адреса со страницы localhost — скопируй его в окне Google и нажми «Вставить» ещё раз.', 'err'); }
}
$('#c-agin').onclick = () => agStart();
$('#c-agpaste').onclick = e => { e.preventDefault(); agClip(false); };
$('#c-agurl').addEventListener('input', () => { const t = $('#c-agurl').value; if (agLike(t)) agSend(t); });
$('#c-agurl').onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); agSend($('#c-agurl').value); } };
window.addEventListener('focus', () => setTimeout(() => agClip(true), 200));
document.addEventListener('visibilitychange', () => { if (!document.hidden) setTimeout(() => agClip(true), 200); });
$('#wa-ax').onclick = () => { agReset(); api('api/antigravity/login', { method: 'DELETE' }).catch(() => {}); };
/* закрыли настройки — следить перестаём; сервер доведёт вход сам (если поймает адрес), а при следующем открытии вход продолжится */
$('#dlg').addEventListener('close', () => agReset());
/* открыли настройки, а вход ещё идёт — снова показываем шаги и следим */
async function agResume(on) {
  const g = agGen;
  let r; try { r = await api('api/antigravity/login'); } catch (e) { return; }
  if (g !== agGen || !(r.state === 'wait' || r.state === 'save') || !isAg($('#c-base').value)) return;
  if (on) { $('#wa').classList.add('swap'); $('#wa-swap').setAttribute('aria-expanded', 'true'); }
  $('#c-agin').disabled = true;
  agShow(r, true); agState(r, agGen);
}
/* «Токен вручную»: refresh_token или файл входа из другой программы (Antigravity CLI, opencode, CLIProxyAPI) */
$('#c-aimp').onclick = async () => {
  const t = $('#c-aimpt').value.trim(), st = $('#c-aist'), b = $('#c-aimp');
  const say = (x, s) => { st.textContent = x; if (s) st.dataset.s = s; else delete st.dataset.s; };
  if (!t) { say('Вставь refresh_token или содержимое файла входа', 'err'); return; }
  b.disabled = true; say('Проверяю ключ в Google…', 'wait');
  try { const r = await post('api/antigravity/import', { text: t }); $('#c-aimpt').value = ''; $('#wa-tok').open = false; say(''); await loggedIn(); ast('Antigravity подключён' + (r.login ? ': ' + r.login : '') + '.', 'ok'); }
  catch (e) { say(e.message, 'err'); }
  finally { b.disabled = false; }
};
/* лимиты: по группам моделей (Claude, Gemini Pro, Gemini Flash…) — сколько осталось и когда обновятся */
const agWhen = ms => { const d = ms - Date.now(); if (d <= 60e3) return 'вот-вот'; if (d < 3600e3) return 'через ' + Math.round(d / 60000) + ' мин'; if (d < 864e5) return 'в ' + new Date(ms).toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' }); return krDay(ms); };
function agQuota(list) {
  const box = $('#wa-q'), rows = $('#wa-qs');
  if (!list || !list.length) { box.hidden = true; return; }
  box.hidden = false; rows.textContent = '';
  $('#wa-ql').textContent = 'Лимиты моделей';
  $('#wa-qn').textContent = list.every(g => g.left >= 1) ? 'всё доступно' : '';
  for (const g of list) {
    const r = document.createElement('div'), pct = Math.round(g.left * 100);
    r.className = 'wa-qr'; if (g.left < 0.1) r.dataset.low = '1';
    r.innerHTML = '<div class="wa-crt"><span></span><b></b></div><i class="wa-bar" aria-hidden="true"><i></i></i><small></small>';
    r.querySelector('span').textContent = g.name;
    r.querySelector('b').textContent = g.left <= 0 ? 'исчерпан' : g.left >= 1 ? 'полный' : 'осталось ' + pct + '%';
    r.querySelector('.wa-bar i').style.width = pct + '%';
    r.querySelector('small').textContent = g.left < 1 && g.reset ? 'обновится ' + agWhen(g.reset) : '';
    rows.append(r);
  }
}
/* под полем модели: имя, остаток лимита, видит ли картинки, как думает, контекст */
function agHint() {
  const m = qwInfoOf(), h = $('#mh');
  if (!isAg($('#c-base').value) || h.dataset.s === 'err') return;
  if (!m) { if (mdl.length) { h.textContent = 'Такой модели нет у твоего аккаунта Antigravity — выбери из списка'; h.dataset.s = 'err'; } return; }
  const lim = m.q == null ? '' : m.q <= 0 ? 'лимит исчерпан' + (m.reset ? ', обновится ' + agWhen(m.reset) : '') : m.q >= 1 ? 'лимит полный' : 'осталось ' + Math.round(m.q * 100) + '% лимита' + (m.q < 1 && m.reset ? ', полный — ' + agWhen(m.reset) : '');
  const ctx = m.ctx ? 'контекст ' + (m.ctx >= 1e6 ? (Math.round(m.ctx / 1e5) / 10).toLocaleString('ru-RU') + ' млн' : Math.round(m.ctx / 1000) + ' тыс.') + ' токенов' : '';
  h.textContent = [m.name, lim, m.img ? 'видит картинки' : 'без картинок', m.efforts && m.efforts.length ? '' : m.think ? 'думает сама' : '', ctx].filter(Boolean).join(' · ');
  h.dataset.s = m.q === 0 ? 'err' : 'ok';
}
mi().addEventListener('input', () => { if (isAg($('#c-base').value)) { delete $('#mh').dataset.s; agHint(); } });
/* справка Antigravity под «?» (helpOf в index.html спрашивает её здесь — страница и так большая):
   вход через Google, адрес со страницы localhost, лимиты, токен вручную, глубина */
window.agHelp = function (k) {
  if(k==='wa')return{t:'Аккаунт Antigravity',h:(waNote?'<p class="hbad">'+esc(waNote)+'</p>':'')
    +'<p>Antigravity — среда разработки от Google со своим агентом. Каждому Google-аккаунту она даёт бесплатные лимиты на модели — Gemini, Claude и другие. У каждой модели свой лимит; израсходованный обновляется сам через несколько часов, а на планах Google AI Pro и Ultra лимиты больше.</p>'
    +'<p>Personal Computer говорит с Antigravity от имени твоего аккаунта тем же API, что и сам Antigravity, — прямо со своего сервера, без сторонних шлюзов. Инструменты (команды, файлы, MCP) модель вызывает по-настоящему, а не текстом.</p>'
    +'<p>Сколько лимита осталось — в карточке (по группам моделей) и в списке моделей: «80%» — осталось 80% лимита этой модели.</p>'
    +'<p class="hnote">Это неофициальный способ пользоваться Antigravity: Google вправе ограничить аккаунт, который работает не из самого Antigravity. Для важного аккаунта взвесь это заранее.</p>'};
  if(k==='agin')return{t:'Вход через Google',h:'<ol><li>Нажми «Войти через Google» — откроется окно Google в твоём браузере. Выбери аккаунт и нажми «Разрешить».</li><li>Google отправит окно на адрес <code>http://localhost:51121/…</code> — так устроен вход самого Antigravity. Страница не загрузится, так и должно быть: всё нужное уже в её адресе.</li><li>Скопируй этот адрес и нажми «Вставить» (или вставь его в поле). Дальше Personal Computer сам получит доступ, найдёт проект аккаунта и выберет модель.</li></ol>'
    +'<p>Пароль от Google вводится только на странице Google — Personal Computer его не видит. Сервер получает лишь доступ к Antigravity: он живёт час и обновляется сам, а ключ обновления хранится на твоём сервере зашифрованным.</p>'
    +'<p>Если Personal Computer открыт на этом же компьютере (или через SSH-туннель с <code>-L 51121:127.0.0.1:51121</code>), вставлять ничего не нужно: сервер сам поймает адрес, и вход завершится сам.</p>'
    +'<p class="hnote">С телефона окно откроется новой вкладкой: нажми «Разрешить», затем нажми на адресную строку, скопируй адрес, вернись сюда и нажми «Вставить».</p>'};
  if(k==='tok')return{t:'Токен вручную',h:'<p>Если Antigravity уже подключён в другой программе, можно перенести вход сюда: вставь refresh_token (начинается с <code>1//</code>) или файл входа целиком — Antigravity CLI, opencode (<code>~/.config/opencode/antigravity-accounts.json</code>), CLIProxyAPI (<code>antigravity-*.json</code>). Проект аккаунта Personal Computer возьмёт из файла или узнает у Google сам.</p><p>Подойдёт только ключ, выданный для Antigravity: ключи Gemini CLI и других приложений Google сюда не подходят.</p>'};
  if(k==='effort'){const m=window.qwInfoOf?qwInfoOf():null;
    return{t:'Глубина размышления',h:'<p>Модели Antigravity сначала думают, потом отвечают. Чем глубже, тем лучше решают сложное — и тем дольше отвечают и быстрее тратят лимит.</p>'
      +(m&&m.efforts&&m.efforts.length?'<p>У '+esc(m.name||m.id)+' глубина: '+m.efforts.map(e=>esc(({minimal:'минимальная',low:'низкая',medium:'средняя',high:'высокая',xhigh:'очень высокая',max:'максимальная'})[e]||e)).join(', ')+'.</p>':'')
      +'<p>У моделей, где уровень записан в названии (например, «High» или «Low»), глубину выбирает сам Google — выбери другую модель из списка.</p><p>В чате размышлений не видно — зажми компьютер, и откроется окно с размышлениями по шагам.</p>'}}
  return null};

/* ---------- Z Code (z.ai): вход окном Z.ai в своём браузере ----------
   Адрес провайдера и карточка аккаунта — здесь, а не в index.html: страница и так большая (webOf там спрашивает isZc). */
window.isZc = b => { try { return new URL(String(b || '').trim()).hostname === 'zcode.z.ai'; } catch (e) { return false; } };
WEB.zc = { k: 'zc', name: 'Z Code', site: 'z.ai', url: 'https://z.ai', pw: false, zc: true };
/*
   Сервер просит у zcode.z.ai адрес страницы входа (как Z Code CLI), здесь она открывается окошком в ТВОЁМ браузере:
   входишь как обычно (Google, GitHub, почта) и нажимаешь «Разрешить». Z.ai возвращает окно на сервер самого Z Code,
   а наш сервер сам спрашивает его «готово?» — вставлять ничего не нужно. Дальше сервер сам берёт API-ключ проекта и
   смотрит подписку GLM Coding Plan; здесь — только следим и показываем аккаунт, план и лимиты */
$('#wa-ag').insertAdjacentHTML('afterend', `<div class="wa-kr" id="wa-zc" hidden>
  <div class="wa-g"><button class="pbtn gbtn" data-zc="zai" type="button"><i class="pi" aria-hidden="true"></i><span>Войти через Z.ai</span></button><button class="qm" type="button" data-help="zcin" aria-label="Как это работает">?</button></div>
  <div class="wa-kb"><button class="pbtn gbtn" data-zc="bigmodel" type="button"><i class="pi" aria-hidden="true"></i><span>BigModel (Китай)</span></button></div>
  <div class="wa-kw" id="wa-zw" role="status" hidden>
    <ol class="wa-gs"><li id="wa-z1"></li><li id="wa-z2"></li></ol>
    <div class="wa-ka"><a class="pbtn sm" id="wa-zopen" href="#" target="_blank" rel="noopener noreferrer"><i class="pi"></i><span>Открыть окно входа</span></a><button class="wl" id="wa-zx" type="button">Отмена</button></div>
  </div>
  <small class="wst" id="c-zst"></small>
</div>`);
$('#ag-imp').insertAdjacentHTML('afterend', `<div class="kr-imp" id="zc-imp" hidden><label class="f">API-ключ z.ai или BigModel<textarea id="c-zimpt" spellcheck="false" autocapitalize="off" autocomplete="off" placeholder="0123456789abcdef0123456789abcdef.AbCdEfGhIjKlMnOp"></textarea></label><button class="pbtn" id="c-zimp" type="button"><i class="pi"></i><span>Подключить</span></button><small class="wst" id="c-zist"></small></div>`);
let zcP = false;
const keyHint1 = keyHint;
keyHint = function () {
  keyHint1(); const zc = isZc($('#c-base').value); $('#wa-zc').hidden = !zc; $('#zc-imp').hidden = !zc;
  if (zc !== zcP) { zcP = zc; zcReset(); }
};
const zst = (t, s) => { const h = $('#c-zst'); h.textContent = t || ''; if (s) h.dataset.s = s; else delete h.dataset.s; };
const ZC_SITE = { zai: 'Z.ai', bigmodel: 'BigModel' };
let zcT = 0, zcGen = 0;
window.zcReset = () => { clearTimeout(zcT); zcGen++; $('#wa-zw').hidden = true; zst(''); document.querySelectorAll('[data-zc]').forEach(b => { b.disabled = false; }); };
async function zcStart(site) {
  zcReset();
  const g = zcGen;
  document.querySelectorAll('[data-zc]').forEach(b => { b.disabled = true; });
  /* окно — сразу, в обработчике нажатия (иначе браузер заблокирует его как всплывающее), адрес — когда сервер его выдаст */
  let win = null;
  try { win = window.open('', 'zc-login', 'popup,width=520,height=760'); if (win) { try { win.document.title = 'Вход в ' + ZC_SITE[site] + '…'; win.document.body.style.cssText = 'font:16px system-ui;padding:24px;color:#555'; win.document.body.textContent = 'Открываю вход ' + ZC_SITE[site] + '…'; } catch (e) {} } } catch (e) { win = null; }
  zst('Открываю вход ' + ZC_SITE[site] + '…', 'wait');
  let r;
  try { r = await post('api/zcode/login', { site }); }
  catch (e) { try { win && win.close(); } catch (x) {} if (g === zcGen) { zcReset(); zst(e.message, 'err'); } return; }
  if (g !== zcGen) { try { win && win.close(); } catch (x) {} return; }
  let opened = false;
  /* сначала адрес, потом отвязка: окно без opener браузер уже не даст перевести на другой сайт */
  try { if (win && !win.closed) { win.location.replace(r.url); opened = true; try { win.opener = null; } catch (x) {} } } catch (e) {}
  zcShow(r, opened);
  zcT = setTimeout(() => zcPoll(g), 1500);
}
function zcShow(r, opened) {
  const n = ZC_SITE[r.site] || 'Z.ai';
  $('#wa-zw').hidden = false; zst('Жду, когда ' + n + ' пустит…', 'wait');
  $('#wa-z1').textContent = (opened ? 'В открывшемся окне' : 'Открой окно входа и в нём') + ' войди в ' + n + ' (Google, GitHub или почта) и нажми «Разрешить» (Authorize).';
  $('#wa-z2').textContent = 'Больше ничего не нужно: как только разрешишь, вход завершится сам, а окно можно закрыть.';
  const a = $('#wa-zopen'); a.href = r.url; a.lastChild.textContent = opened ? 'Открыть окно входа снова' : 'Открыть окно входа';
}
async function zcPoll(g) {
  if (g !== zcGen) return;
  let r;
  try { r = await api('api/zcode/login'); } catch (e) { zcT = setTimeout(() => zcPoll(g), 3000); return; }
  if (g !== zcGen) return;
  if (r.state === 'wait' || r.state === 'save') {
    if (r.state === 'save') zst('Подключаю аккаунт: ключ, подписка и модели…', 'wait');
    zcT = setTimeout(() => zcPoll(g), r.state === 'save' ? 700 : 1500);
    return;
  }
  zcReset();
  if (r.state === 'ok') {
    const msg = r.msg || 'Z Code подключён.';
    zst(msg, 'ok'); window.sfx && sfx('recv');
    loggedIn().then(() => zst(msg, 'ok'));
  } else zst(r.msg || 'Вход не состоялся — нажми «Войти через Z.ai» ещё раз.', 'err');
}
document.querySelectorAll('[data-zc]').forEach(b => { b.onclick = () => zcStart(b.dataset.zc); });
$('#wa-zx').onclick = () => { zcReset(); api('api/zcode/login', { method: 'DELETE' }).catch(() => {}); };
/* закрыли настройки — следить перестаём (сервер доведёт вход сам); открыли снова, а вход ещё идёт — показываем шаги */
$('#dlg').addEventListener('close', () => zcReset());
async function zcResume(on) {
  const g = zcGen;
  let r; try { r = await api('api/zcode/login'); } catch (e) { return; }
  if (g !== zcGen || !(r.state === 'wait' || r.state === 'save') || !isZc($('#c-base').value)) return;
  if (on) { $('#wa').classList.add('swap'); $('#wa-swap').setAttribute('aria-expanded', 'true'); }
  document.querySelectorAll('[data-zc]').forEach(b => { b.disabled = true; });
  zcShow(r, true); zcT = setTimeout(() => zcPoll(g), 300);
}
/* «Ключ вручную»: API-ключ z.ai или BigModel — сервер сам узнает, чей он и есть ли GLM Coding Plan */
$('#c-zimp').onclick = async () => {
  const t = $('#c-zimpt').value.trim(), st = $('#c-zist'), b = $('#c-zimp');
  const say = (x, s) => { st.textContent = x; if (s) st.dataset.s = s; else delete st.dataset.s; };
  if (!t) { say('Вставь API-ключ z.ai (z.ai → API Keys) или BigModel', 'err'); return; }
  b.disabled = true; say('Проверяю ключ…', 'wait');
  try { const r = await post('api/zcode/import', { text: t }); $('#c-zimpt').value = ''; $('#wa-tok').open = false; say(''); await loggedIn(); zst('Z Code подключён' + (r.plan ? ': ' + r.plan : ' (без Coding Plan)') + '.', 'ok'); }
  catch (e) { say(e.message, 'err'); }
  finally { b.disabled = false; }
};
/* проверка: аккаунт, план и лимиты Coding Plan — в карточке, модели GLM — с умениями */
const loadModels1 = loadModels;
loadModels = async function () {
  const base = $('#c-base').value.trim().replace(/\/+$/, ''), h = $('#mh');
  if (!isZc(base)) return loadModels1();
  const t = ++mt;
  qwInfo = {}; waState('wait'); h.textContent = ''; delete h.dataset.s;
  try {
    const r = await post('api/models', { base }); if (t !== mt) return;
    mdl = r.models.slice(); qwInfo = Object.fromEntries((r.info || []).map(m => [m.id, m]));
    const act = isZc(srvSet && srvSet.base), paas = r.api === 'paas';
    waState('ok', { who: r.login || 'Аккаунт ' + (ZC_SITE[r.site] || 'Z.ai'), sub: [paas ? 'без GLM Coding Plan — бесплатные Flash и по балансу' : r.plan ? r.plan + (r.team ? ' (команда)' : '') : '', ZC_SITE[r.site] || '', r.how === 'key' ? 'ключ вручную' : '', act ? '' : 'нажми «Сохранить», чтобы работать через Z Code'].filter(Boolean).join(' · '),
      msg: paas && r.why ? 'Подписки GLM Coding Plan нет: ' + r.why + '.' : '' });
    agQuota(r.quota);
    if (r.quota && r.quota.length) $('#wa-ql').textContent = 'Лимиты Coding Plan';
    const cur = mi().value.trim(); if (mdl.length && (!cur || !mdl.includes(cur))) mi().value = r.def || mdl[0];
    provNew = false; qwThink(); zcHint();
    zcResume(true);
  } catch (e) {
    if (t !== mt) return; mdl = []; agQuota(null);
    if (e.j && e.j.needKey) { waState('none'); zcResume(false); return; }
    waState('bad', { msg: e.message });
    zcResume(false);
  }
};
/* под полем модели: имя, картинки, размышление, контекст */
function zcHint() {
  const m = qwInfoOf(), h = $('#mh');
  if (!isZc($('#c-base').value) || h.dataset.s === 'err') return;
  if (!m) { if (mdl.length) { h.textContent = 'Такой модели нет у твоего плана Z Code — выбери из списка'; h.dataset.s = 'err'; } return; }
  const ctx = m.ctx ? 'контекст ' + (m.ctx >= 1e6 ? (Math.round(m.ctx / 1e5) / 10).toLocaleString('ru-RU') + ' млн' : Math.round(m.ctx / 1000) + ' тыс.') + ' токенов' : '';
  h.textContent = [m.name, m.free ? 'бесплатно' : '', m.img ? 'видит картинки' : 'без картинок', ctx].filter(Boolean).join(' · ');
  h.dataset.s = 'ok';
}
mi().addEventListener('input', () => { if (isZc($('#c-base').value)) { delete $('#mh').dataset.s; zcHint(); } });
/* справка Z Code под «?» */
window.zcHelp = function (k) {
  if(k==='wa')return{t:'Аккаунт Z Code',h:(waNote?'<p class="hbad">'+esc(waNote)+'</p>':'')
    +'<p>Z Code — среда разработки от Z.ai (создатели моделей GLM). С подпиской <b>GLM Coding Plan</b> модели GLM работают по лимитам подписки: окно 5 часов и неделя — сколько осталось, видно в карточке. Без подписки работают бесплатные модели Flash и платные — по балансу z.ai.</p>'
    +'<p>Personal Computer входит в твой аккаунт так же, как сам Z Code, — прямо со своего сервера, без сторонних шлюзов. Инструменты (команды, файлы, MCP) модель вызывает по-настоящему, а свои размышления GLM помнит между шагами.</p>'
    +'<p class="hnote">Это неофициальный способ пользоваться подпиской: Z.ai вправе ограничить аккаунт, который работает не из своих приложений. Для важного аккаунта взвесь это заранее.</p>'};
  if(k==='zcin')return{t:'Вход через Z.ai',h:'<ol><li>Нажми «Войти через Z.ai» (или «BigModel», если аккаунт на bigmodel.cn) — откроется окно входа в твоём браузере.</li><li>Войди как обычно — Google, GitHub или почта — и нажми «Разрешить» (Authorize).</li><li>Всё. Вставлять ничего не нужно: сервер сам узнаёт у Z Code, что ты разрешил, берёт API-ключ твоего проекта (тот же «zcode-api-key», что создаёт Z Code) и проверяет подписку.</li></ol>'
    +'<p>Пароль вводится только на странице Z.ai — Personal Computer его не видит. API-ключ не истекает; войти снова понадобится, только если удалишь его в кабинете z.ai.</p>'
    +'<p class="hnote">С телефона окно откроется новой вкладкой: войди, нажми «Разрешить» и вернись сюда — вход уже завершится сам.</p>'};
  if(k==='tok')return{t:'Ключ вручную',h:'<p>Есть API-ключ z.ai или BigModel (вида <code>длинный_id.секрет</code>)? Вставь его — Personal Computer сам поймёт, чей он, и есть ли на аккаунте GLM Coding Plan. Подойдёт и строка <code>ZAI_API_KEY=…</code> или файл настроек целиком.</p><p>Ключ берут на z.ai → API Keys (или bigmodel.cn → API 密钥).</p>'};
  return null};

/* ---------- OpenCode (opencode.ai): официальный API по API-ключу (сервер — opencode.js) ----------
   Обычный ключ sk-… из консоли opencode.ai — в поле ключа, как у DeepSeek API. Модели Zen (по балансу) и подписки Go
   (go/…) — с умениями и ценой, лимиты Go — под моделью. Бесплатных моделей Zen нет: по документации OpenCode они
   только для самого OpenCode. Здесь — только экран; запросы и размышления в истории — на сервере */
window.isOc = b => { try { return /^(www\.)?opencode\.ai$/.test(new URL(String(b || '').trim()).hostname); } catch (e) { return false; } };
let ocGo = null, ocQuota = [];
const ocOn = () => isOc($('#c-base').value);
const ocKeyHint0 = keyHint;
keyHint = function () {
  ocKeyHint0();
  /* у Z Code вместо токена — ключ */
  $('#wa-tok').querySelector('.ft').textContent = window.isZc && isZc($('#c-base').value) ? 'Ключ вручную' : 'Токен вручную';
  if (!ocOn()) return;
  $('#c-key').placeholder = provSaved[$('#c-base').value.trim().replace(/\/+$/, '')]?.hasKey ? 'сохранён на сервере · пусто = не менять' : 'sk-… (консоль opencode.ai → API Keys)';
  $('#f-think').hidden = false;
  coEffort();
};
/* глубина: из умений выбранной модели, когда размышление включено (или модель думает всегда) */
const ocEffort0 = window.coEffort;
window.coEffort = () => {
  if (!ocOn()) return ocEffort0();
  const sel = $('#c-effort'), m = qwInfoOf(), list = (m && m.efforts ? m.efforts : []).filter(e => e !== 'none');
  sel.textContent = ''; for (const e of list) sel.add(new Option(krNames[e] || e, e));
  sel.value = list.includes(effortVal) ? effortVal : list.includes('medium') ? 'medium' : list.includes('high') ? 'high' : list[0] || '';
  $('#f-effort').hidden = !list.length || (!$('#c-think').checked && !(m && m.must));
};
$('#c-think').addEventListener('change', () => { if (ocOn()) coEffort(); });
const ocThink0 = qwThink;
qwThink = function () { ocThink0(); if (ocOn()) { coEffort(); ocHint(); } };
/* сменили провайдера на OpenCode впервые — размышление включено */
prov.addEventListener('change', () => { if (isOc(provBase(prov.value)) && provNew) $('#c-think').checked = true; });
const ocLoadModels0 = loadModels;
loadModels = async function () {
  const base = $('#c-base').value.trim().replace(/\/+$/, ''), key = $('#c-key').value.trim(), h = $('#mh');
  if (!isOc(base)) return ocLoadModels0();
  const t = ++mt;
  qwInfo = {}; ocGo = null; ocQuota = [];
  h.textContent = 'Проверяю ключ OpenCode…'; h.dataset.s = 'wait';
  try {
    const r = await post('api/models', { base, key }); if (t !== mt) return;
    mdl = r.models.slice(); qwInfo = Object.fromEntries((r.info || []).map(m => [m.id, { ...m, by: m.go ? 'OpenCode Go' : 'OpenCode Zen' }]));
    ocGo = r.go; ocQuota = r.quota || [];
    const cur = mi().value.trim(); if (mdl.length && (!cur || !mdl.includes(cur))) mi().value = r.def || mdl[0];
    provNew = false; delete h.dataset.s; qwThink(); ocHint();
  } catch (e) {
    if (t !== mt) return; mdl = []; h.dataset.s = 'err';
    if (e.j && e.j.needKey) { h.textContent = 'Вставь API-ключ OpenCode (sk-…) из консоли opencode.ai — проверю его и покажу модели'; delete h.dataset.s; return; }
    h.textContent = e.message;
  }
};
/* под полем модели: имя, цена (или «подписка Go»), картинки и PDF, размышление, контекст, лимиты Go */
const ocUsd = x => '$' + (+x).toLocaleString('ru-RU', { maximumFractionDigits: 2 });
function ocHint() {
  const m = qwInfoOf(), h = $('#mh');
  if (!ocOn() || h.dataset.s === 'err' || h.dataset.s === 'wait' || !mdl.length) return;
  if (!m) { h.textContent = 'Такой модели нет в OpenCode' + (/^go\//.test(mi().value.trim()) ? ' (модели go/… — только с подпиской Go)' : '') + ' — выбери из списка'; h.dataset.s = 'err'; return; }
  const pr = m.go ? 'по подписке Go' : m.price && m.price.in != null ? ocUsd(m.price.in) + ' / ' + ocUsd(m.price.out) + ' за 1 млн токенов' : '';
  const ctx = m.ctx ? 'контекст ' + (m.ctx >= 1e6 ? (Math.round(m.ctx / 1e5) / 10).toLocaleString('ru-RU') + ' млн' : Math.round(m.ctx / 1000) + ' тыс.') + ' токенов' : '';
  const lim = m.go && ocQuota.length ? ocQuota.map(q => q.name + ': ' + (q.left <= 0 ? 'исчерпан' : 'осталось ' + Math.round(q.left * 100) + '%')).join(', ') : '';
  h.textContent = [m.name, pr, m.img ? (m.pdf ? 'видит картинки и PDF' : 'видит картинки') : 'без картинок', m.must ? 'думает всегда' : m.think ? '' : 'без размышлений', ctx, m.beta ? 'бета' : '', lim].filter(Boolean).join(' · ');
  h.dataset.s = ocQuota.some(q => q.left <= 0) && m.go ? 'err' : 'ok';
}
mi().addEventListener('input', () => { if (ocOn()) { if ($('#mh').dataset.s !== 'wait') delete $('#mh').dataset.s; ocHint(); } });
/* справка под «?» у OpenCode */
const ocHelpOf0 = helpOf;
helpOf = function (k) {
  if (!ocOn()) return ocHelpOf0(k);
  const m = qwInfoOf();
  if (k === 'think') return { t: 'Размышление', h: '<p>Модель сначала думает, потом отвечает: умнее, но дольше и дороже (или быстрее тратит лимит Go). Некоторые модели думают всегда — у них переключатель не выключается, остаётся только глубина.</p><p>Размышления по шагам — в окне по долгому нажатию на компьютер.</p>' };
  if (k === 'effort') { const l = m && m.efforts ? m.efforts.filter(e => e !== 'none') : [];
    return { t: 'Глубина размышления', h: '<p>Чем глубже модель думает, тем лучше решает сложное — и тем дольше отвечает и дороже обходится.</p>'
      + (l.length ? '<p>У ' + esc(m.name || m.id) + ' глубина: ' + l.map(e => esc((krNames[e] || e).toLowerCase())).join(', ') + '.</p>' : '')
      + '<p>Personal Computer передаёт глубину так, как понимает выбранная модель, а если модель её не приняла — повторяет без неё.</p>' }; }
  return ocHelpOf0(k);
};

/* ---------- TokenRouter (tokenrouter.com): шлюз к Claude, GPT, Gemini, DeepSeek, GLM, Kimi, Qwen… по одному API-ключу ----------
   Ключ sk-… из консоли tokenrouter.com → API Keys. Модели — из /v1/models по ключу (без ключа — открытый каталог цен),
   с ценой за 1 млн токенов, умениями и контекстом; под моделью — сколько ключ потратил и сколько на нём осталось.
   Здесь — только экран; формат запроса у каждой модели свой (Messages, Responses, Gemini, Chat) — его выбирает сервер (tokenrouter.js) */
window.isTr = b => { try { return /^(www\.|api\.)?tokenrouter\.com$/.test(new URL(String(b || '').trim()).hostname); } catch (e) { return false; } };
{ const e = Object.entries(PRESETS); e.splice(e.findIndex(x => x[0] === 'OpenCode') + 1, 0, ['TokenRouter', 'https://api.tokenrouter.com/v1']);
  for (const [k] of e) delete PRESETS[k]; for (const [k, v] of e) PRESETS[k] = v; provOpts(); }
let trUse = null, trLive = false;
const trOn = () => isTr($('#c-base').value);
const trKeyHint0 = keyHint;
keyHint = function () {
  trKeyHint0();
  if (!trOn()) return;
  $('#c-key').placeholder = provSaved[$('#c-base').value.trim().replace(/\/+$/, '')]?.hasKey ? 'сохранён на сервере · пусто = не менять' : 'sk-… (консоль tokenrouter.com → API Keys)';
  $('#f-think').hidden = false;
  coEffort();
};
/* глубина: из умений выбранной модели, когда размышление включено (или модель думает всегда) */
const trEffort0 = window.coEffort;
window.coEffort = () => {
  if (!trOn()) return trEffort0();
  const sel = $('#c-effort'), m = qwInfoOf(), list = (m && m.efforts ? m.efforts : []).filter(e => e !== 'none');
  sel.textContent = ''; for (const e of list) sel.add(new Option(krNames[e] || e, e));
  sel.value = list.includes(effortVal) ? effortVal : list.includes('medium') ? 'medium' : list.includes('high') ? 'high' : list[0] || '';
  $('#f-effort').hidden = !list.length || (!$('#c-think').checked && !(m && m.must));
};
$('#c-think').addEventListener('change', () => { if (trOn()) coEffort(); });
const trThink0 = qwThink;
qwThink = function () { trThink0(); if (trOn()) { coEffort(); trHint(); } };
/* сменили провайдера на TokenRouter впервые — размышление включено */
prov.addEventListener('change', () => { if (isTr(provBase(prov.value)) && provNew) $('#c-think').checked = true; });
const trLoadModels0 = loadModels;
loadModels = async function () {
  const base = $('#c-base').value.trim().replace(/\/+$/, ''), key = $('#c-key').value.trim(), h = $('#mh');
  if (!isTr(base)) return trLoadModels0();
  const t = ++mt;
  qwInfo = {}; trUse = null; trLive = false;
  h.textContent = key ? 'Проверяю ключ TokenRouter…' : 'Загружаю модели TokenRouter…'; h.dataset.s = 'wait';
  try {
    const r = await post('api/models', { base, key }); if (t !== mt) return;
    mdl = r.models.slice(); qwInfo = Object.fromEntries((r.info || []).map(m => [m.id, m]));
    trUse = r.usage || null; trLive = !!r.live;
    const cur = mi().value.trim(); if (mdl.length && (!cur || !mdl.includes(cur))) mi().value = r.def || mdl[0];
    provNew = false; delete h.dataset.s; qwThink(); trHint();
    if (r.needKey) { h.textContent = 'Вставь API-ключ TokenRouter (sk-…) из консоли tokenrouter.com → API Keys — проверю его и покажу модели, доступные ключу. ' + h.textContent; delete h.dataset.s; }
  } catch (e) {
    if (t !== mt) return; mdl = []; h.dataset.s = 'err';
    if (e.j && e.j.needKey) { h.textContent = 'Вставь API-ключ TokenRouter (sk-…) из консоли tokenrouter.com → API Keys'; delete h.dataset.s; return; }
    h.textContent = e.message;
  }
};
/* под полем модели: имя, цена за 1 млн токенов (кэш, или цена за запрос, или «бесплатно»), картинки и PDF, размышление, контекст, ключ */
const trUsd = x => '$' + (+x).toLocaleString('ru-RU', { maximumFractionDigits: x > 0 && x < 0.1 ? 4 : 2 });
function trHint() {
  const m = qwInfoOf(), h = $('#mh');
  if (!trOn() || h.dataset.s === 'err' || h.dataset.s === 'wait' || !mdl.length) return;
  if (!m) { h.textContent = 'Такой модели нет в TokenRouter' + (trLive ? ' (или она недоступна этому ключу)' : '') + ' — выбери из списка'; h.dataset.s = 'err'; return; }
  const p = m.price, pr = m.free ? 'бесплатно' : !p ? '' : p.req != null ? trUsd(p.req) + ' за запрос'
    : trUsd(p.in) + ' / ' + trUsd(p.out) + ' за 1 млн токенов' + (p.cache != null && p.cache < p.in ? ' (из кэша ' + trUsd(p.cache) + ')' : '') + (m.tiers ? ', на длинных запросах дороже' : '');
  const ctx = m.ctx ? 'контекст ' + (m.ctx >= 1e6 ? (Math.round(m.ctx / 1e5) / 10).toLocaleString('ru-RU') + ' млн' : Math.round(m.ctx / 1000) + ' тыс.') + ' токенов' : '';
  const u = trUse, key = !u ? '' : 'ключ: потрачено ' + trUsd(u.used) + (u.unlimited ? ', без лимита' : u.left != null ? ', осталось ' + trUsd(u.left) : '')
    + (u.exp && u.exp < Date.now() ? ' — срок ключа истёк' : '');
  h.textContent = [m.name, pr, m.img ? (m.pdf ? 'видит картинки и PDF' : 'видит картинки') : 'без картинок', m.must ? 'думает всегда' : m.think ? '' : 'без размышлений', ctx, key].filter(Boolean).join(' · ');
  h.dataset.s = u && ((!u.unlimited && u.left != null && u.left <= 0) || (u.exp && u.exp < Date.now())) ? 'err' : 'ok';
}
mi().addEventListener('input', () => { if (trOn()) { if ($('#mh').dataset.s !== 'wait') delete $('#mh').dataset.s; trHint(); } });
/* справка под «?» у TokenRouter */
const trHelpOf0 = helpOf;
helpOf = function (k) {
  if (!trOn()) return trHelpOf0(k);
  const m = qwInfoOf();
  if (k === 'think') return { t: 'Размышление', h: '<p>Модель сначала думает, потом отвечает: умнее, но дольше, а размышления оплачиваются как ответ. Некоторые модели (Gemini, GPT-5 Pro, Codex…) думают всегда — у них переключатель не выключается, остаётся только глубина; у других (GPT-4, Llama…) размышления нет.</p><p>Размышления Claude и Gemini Personal Computer возвращает модели между вызовами инструментов — так она не теряет нить. Размышления по шагам — в окне по долгому нажатию на компьютер.</p>' };
  if (k === 'effort') { const l = m && m.efforts ? m.efforts.filter(e => e !== 'none') : [];
    return { t: 'Глубина размышления', h: '<p>Чем глубже модель думает, тем лучше решает сложное — и тем дольше отвечает и дороже обходится.</p>'
      + (l.length ? '<p>У ' + esc(m.name || m.id) + ' глубина: ' + l.map(e => esc((krNames[e] || e).toLowerCase())).join(', ') + '.</p>' : '')
      + '<p>Personal Computer передаёт глубину в родном формате модели (Claude — Messages, GPT — Responses, Gemini — свой формат Google), а если модель её не приняла — повторяет без неё.</p>' }; }
  return trHelpOf0(k);
};

/* ---------- DeepSeek API (api.deepseek.com): официальный API по ключу ----------
   Обычный ключ sk-… с platform.deepseek.com, но со своими умениями: модели с контекстом до 1M и ценами (вне пика и в
   час пик), баланс счёта, размышление (включено по умолчанию у самого DeepSeek) и его уровень — у каждой модели свои.
   Здесь — только экран: что показать под ключом и моделью; запросы, повторы и размышления в истории — на сервере (dsapi.js) */
window.isDa = b => { try { return new URL(String(b || '').trim()).hostname === 'api.deepseek.com'; } catch (e) { return false; } };
let daInfo = {}, daBal = null, daPeak = false;
const daInfoOf = () => daInfo[mi().value.trim()] || null;
const daNames = { low: 'Низкий', high: 'Высокий', max: 'Максимальный' };
const keyHint2 = keyHint;
keyHint = function () {
  keyHint2();
  if (!isDa($('#c-base').value)) return;
  $('#c-key').placeholder = provSaved[$('#c-base').value.trim().replace(/\/+$/, '')]?.hasKey ? 'сохранён на сервере · пусто = не менять' : 'sk-… (platform.deepseek.com/api_keys)';
  $('#f-think').hidden = false; $('#f-think').querySelector('span').firstChild.nodeValue = 'Размышление';
  daEffort();
};
/* уровень размышления: только когда размышление включено; «по умолчанию» — уровень модели (у DeepSeek — высокий) */
function daEffort() {
  const sel = $('#c-effort'), m = daInfoOf(), list = m && m.efforts && m.efforts.length ? m.efforts : ['low', 'high', 'max'];
  sel.textContent = ''; sel.add(new Option('По умолчанию' + (m && m.def && daNames[m.def] ? ' (' + daNames[m.def].toLowerCase() + ')' : ''), ''));
  for (const e of list) sel.add(new Option(daNames[e] || e, e));
  sel.value = list.includes(effortVal) ? effortVal : '';
  $('#f-effort').hidden = !$('#c-think').checked;
  $('#f-effort').querySelector('.fl').firstChild.nodeValue = 'Уровень размышления';
}
const coEffort2 = window.coEffort;
window.coEffort = () => { if (isDa($('#c-base').value)) return daEffort(); return coEffort2(); };
$('#c-think').addEventListener('change', () => { if (isDa($('#c-base').value)) { daEffort(); daHint(); } });
/* сменили провайдера на DeepSeek API впервые — модель по умолчанию и размышление, как у самого DeepSeek */
prov.addEventListener('change', () => { const b = provBase(prov.value); if (isDa(b) && provNew) { mi().value = 'deepseek-flash'; $('#c-think').checked = true; daEffort(); } });
const money = (x, cur) => (cur === 'CNY' ? '¥' : cur === 'USD' ? '$' : '') + (Math.round(x * 100) / 100).toLocaleString('ru-RU', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + (cur === 'CNY' || cur === 'USD' ? '' : ' ' + cur);
const balText = b => {
  if (!b) return '';
  const l = b.list || [];
  if (!l.length || !l.some(x => x.total > 0)) return 'на счёте пусто — пополни на platform.deepseek.com/top_up';
  return 'баланс ' + l.filter(x => x.total > 0).map(x => money(x.total, x.cur) + (x.granted > 0 ? ' (из них подарено ' + money(x.granted, x.cur) + ')' : '')).join(' + ') + (b.ok ? '' : ' — DeepSeek пока не пускает к моделям');
};
const loadModels2 = loadModels;
loadModels = async function () {
  const base = $('#c-base').value.trim().replace(/\/+$/, ''), key = $('#c-key').value.trim(), h = $('#mh');
  if (!isDa(base)) return loadModels2();
  const t = ++mt;
  h.textContent = 'Проверяю ключ и баланс DeepSeek…'; h.dataset.s = 'wait';
  try {
    const r = await post('api/models', { base, key }); if (t !== mt) return;
    mdl = r.models.slice(); daInfo = Object.fromEntries((r.info || []).map(m => [m.id, m])); daBal = r.balance || null; daPeak = !!r.peak; qwInfo = {};
    const cur = mi().value.trim(); if (mdl.length && (!cur || (!mdl.includes(cur) && !/^deepseek-(chat|reasoner)$/.test(cur)))) mi().value = r.def || mdl[0];
    provNew = false; daEffort();
    if (r.needKey) { h.textContent = 'Вставь ключ DeepSeek API (sk-…) с platform.deepseek.com/api_keys — проверю его и покажу баланс'; delete h.dataset.s; return; }
    h.dataset.s = daBal && daBal.list && !daBal.list.some(x => x.total > 0) ? 'err' : 'ok';
    daHint(true);
  } catch (e) {
    if (t !== mt) return; mdl = []; daBal = null; h.dataset.s = 'err';
    const u = e.j && e.j.upstream;
    if ((e.status === 401 || u === 401) && !key && !(provSaved[base] && provSaved[base].hasKey)) { h.textContent = 'Вставь ключ DeepSeek API (sk-…) с platform.deepseek.com/api_keys'; delete h.dataset.s; return; }
    h.textContent = e.message;
  }
};
/* под полем модели: что умеет выбранная модель, сколько стоит сейчас и сколько денег на счёте */
const ctxText = n => !n ? '' : n >= 1e6 ? 'контекст ' + (Math.round(n / 1048576 * 10) / 10).toLocaleString('ru-RU') + ' млн' : 'контекст ' + Math.round(n / 1024) + 'K';
const usd = x => '$' + String(x).replace('.', ',');
function daHint(fresh) {
  const h = $('#mh'), m = daInfoOf();
  if (!isDa($('#c-base').value) || (h.dataset.s === 'err' && !fresh) || h.dataset.s === 'wait' || !mdl.length) return;
  const legacy = /^deepseek-(chat|reasoner)$/.test(mi().value.trim());
  if (!m && !legacy) { h.textContent = 'Такой модели нет у DeepSeek — выбери из списка'; h.dataset.s = 'err'; return; }
  const k = daPeak ? 2 : 1, p = m && m.price;
  const parts = legacy ? ['старое имя: DeepSeek ведёт его на deepseek-flash — лучше выбери модель из списка']
    : [m.name, m.img ? 'видит картинки и PDF' : 'только текст', ctxText(m.ctx),
      p ? (daPeak ? 'час пик' : 'вне пика') + ': ' + usd(+(p.miss * k).toFixed(3)) + ' вход, ' + usd(+(p.out * k).toFixed(3)) + ' ответ за 1M (из кэша — ' + usd(+(p.hit * k).toFixed(4)) + ')' : ''];
  const bal = balText(daBal);
  h.textContent = [...parts, bal].filter(Boolean).join(' · ');
  if (!(daBal && daBal.list && !daBal.list.some(x => x.total > 0))) h.dataset.s = 'ok';
}
mi().addEventListener('input', () => { if (isDa($('#c-base').value)) { if ($('#mh').dataset.s !== 'wait') delete $('#mh').dataset.s; daHint(); daEffort(); } });
mi().addEventListener('change', () => { if (isDa($('#c-base').value)) { daHint(); daEffort(); } });
/* справка под «?» у DeepSeek API */
const helpOf2 = helpOf;
helpOf = function (k) {
  if (!isDa($('#c-base').value)) return helpOf2(k);
  const m = daInfoOf();
  if (k === 'think') return { t: 'Размышление', h: '<p>Модель DeepSeek сначала думает, потом отвечает: сложные задачи решает заметно лучше, но отвечает дольше, а размышления оплачиваются как ответ. У самого DeepSeek размышление включено по умолчанию.</p>'
    + '<p>Размышления модели между вызовами инструментов Personal Computer возвращает ей сам — так требует DeepSeek, и так модель не теряет нить. Название чата придумывается без размышлений — дешевле.</p>'
    + '<p>В чате размышлений не видно — зажми компьютер, и откроется окно с размышлениями по шагам.</p>' };
  if (k === 'effort') return { t: 'Уровень размышления', h: '<p>Сколько модель думает перед ответом: «Низкий» — быстро и дёшево, «Высокий» — как у DeepSeek по умолчанию, «Максимальный» — для самых сложных задач (ответ может быть до 128K токенов).</p>'
    + (m && m.efforts ? '<p>У ' + esc(m.name || m.id) + ' уровни: ' + m.efforts.map(e => esc((daNames[e] || e).toLowerCase())).join(', ') + '.</p>' : '')
    + '<p>Если модель потратит весь ответ на размышления, Personal Computer сам повторит запрос без них.</p>' };
  if (k === 'vis') return { t: 'Показывать файлы модели', h: '<p>Картинки и PDF из твоих сообщений уходят прямо в модель — у DeepSeek их видит <b>deepseek-flash</b>. Модель только для текста (deepseek-v4-pro) их не получает: файлы лежат на сервере в inbox/, и Personal Computer откроет их своими инструментами.</p>' };
  return helpOf2(k);
};

/* ---------- NVIDIA Build: модели NVIDIA NIM по бесплатному ключу nvapi-… (сервер — nvidia.js) ---------- */
window.isNv = b => { try { return new URL(String(b || '').trim()).hostname === 'integrate.api.nvidia.com'; } catch (e) { return false; } };
/* пресет — отсюда, а не из index.html (страница на пределе размера): в списке сразу после «DeepSeek API» */
{ const e = Object.entries(PRESETS); e.splice(e.findIndex(x => x[0] === 'DeepSeek API') + 1, 0, ['NVIDIA Build', 'https://integrate.api.nvidia.com/v1']);
  for (const [k] of e) delete PRESETS[k]; for (const [k, v] of e) PRESETS[k] = v; provOpts(); }
let nvInfo = {}, nvKey = null;
const nvOn = () => isNv($('#c-base').value), nvInfoOf = () => nvInfo[mi().value.trim()] || null;
const keyHint3 = keyHint;
keyHint = function () {
  keyHint3(); if (!nvOn()) return;
  $('#c-key').placeholder = provSaved[$('#c-base').value.trim().replace(/\/+$/, '')]?.hasKey ? 'сохранён на сервере · пусто = не менять' : 'nvapi-… (build.nvidia.com → Get API Key)';
  nvEffort();
};
/* переключатель — если модель думает и это можно выключить; уровень — если у модели есть уровни */
function nvEffort() {
  const m = nvInfoOf(), sel = $('#c-effort'), must = !!m && m.must, list = m && m.efforts ? m.efforts : [];
  $('#f-think').hidden = !!m && (!m.think || must); $('#f-think').querySelector('span').firstChild.nodeValue = 'Размышление';
  sel.textContent = ''; sel.add(new Option('По умолчанию' + (m && coNames[m.def] ? ' (' + coNames[m.def].toLowerCase() + ')' : ''), ''));
  for (const e of list) sel.add(new Option(coNames[e] || e, e));
  sel.value = list.includes(effortVal) ? effortVal : '';
  $('#f-effort').hidden = !list.length || (!must && !$('#c-think').checked);
  $('#f-effort').querySelector('.fl').firstChild.nodeValue = 'Уровень размышления';
}
const coEffort3 = window.coEffort;
window.coEffort = () => nvOn() ? nvEffort() : coEffort3();
$('#c-think').addEventListener('change', () => { if (nvOn()) { nvEffort(); nvHint(); } });
prov.addEventListener('change', () => { if (isNv(provBase(prov.value)) && provNew) { mi().value = 'nvidia/nemotron-3.5-super-vl-120b-a12b'; $('#c-think').checked = true; nvEffort(); } });
const loadModels3 = loadModels;
loadModels = async function () {
  const base = $('#c-base').value.trim().replace(/\/+$/, ''), key = $('#c-key').value.trim(), h = $('#mh');
  if (!isNv(base)) return loadModels3();
  const t = ++mt;
  h.textContent = 'Загружаю модели NVIDIA…'; h.dataset.s = 'wait';
  try {
    const r = await post('api/models', { base, key }); if (t !== mt) return;
    mdl = r.models.slice(); nvInfo = Object.fromEntries((r.info || []).map(m => [m.id, m])); nvKey = r.key || null; qwInfo = {};
    const cur = mi().value.trim(); if (mdl.length && (!cur || (provNew && !mdl.includes(cur)) || cur === DEF.model)) mi().value = r.def || mdl[0];
    provNew = false; nvEffort();
    if (r.needKey) { h.textContent = 'Вставь ключ NVIDIA (nvapi-…): бесплатно на build.nvidia.com → «Get API Key». Моделей: ' + mdl.length; delete h.dataset.s; return; }
    h.dataset.s = 'ok'; nvHint(true);
  } catch (e) { if (t !== mt) return; h.dataset.s = 'err'; nvKey = null; h.textContent = e.message; }
};
/* под полем модели: что умеет модель и что с ключом */
const nvCtx = n => !n ? '' : n >= 1e6 ? (Math.round(n / 1048576 * 10) / 10).toLocaleString('ru-RU') + ' млн' : Math.round(n / 1024) + 'K';
function nvHint(fresh) {
  const h = $('#mh'), m = nvInfoOf();
  if (!nvOn() || (h.dataset.s === 'err' && !fresh) || h.dataset.s === 'wait' || !mdl.length) return;
  if (!m) { h.textContent = 'Такой модели нет в каталоге NVIDIA — выбери из списка (id с владельцем: nvidia/…)'; h.dataset.s = 'err'; return; }
  const k = nvKey ? (nvKey.credits === false ? 'у ключа кончились кредиты' : nvKey.limited ? 'ключ подошёл, но упёрся в лимит в минуту' : 'ключ подошёл') : '';
  h.textContent = [m.name, m.img ? 'видит картинки' : 'только текст', m.tools === false ? 'без инструментов — агенту не подойдёт' : '', m.ctx ? 'контекст ' + nvCtx(m.ctx) : '',
    !m.think ? 'не размышляет' : m.must ? 'думает всегда' : $('#c-think').checked ? 'размышляет' : 'без размышлений', k, 'бесплатно, до ~40 запросов в минуту'].filter(Boolean).join(' · ');
  h.dataset.s = m.tools === false || (nvKey && nvKey.credits === false) ? 'err' : 'ok';
}
const nvSync = () => { if (nvOn()) { nvHint(); nvEffort(); } };
mi().addEventListener('input', () => { if (nvOn() && $('#mh').dataset.s !== 'wait') delete $('#mh').dataset.s; nvSync(); });
mi().addEventListener('change', nvSync);
const helpOf3 = helpOf;
helpOf = function (k) {
  if (!nvOn()) return helpOf3(k);
  const m = nvInfoOf();
  if (k === 'think') return { t: 'Размышление', h: '<p>Модель сначала думает, потом отвечает: умнее, но дольше. У каждой модели NVIDIA размышление включается по-своему — Personal Computer передаёт его так, как понимает выбранная модель, а если она не приняла настройки — повторяет без них.</p><p>Некоторые модели (Step, GLM-5.3, Inkling, gpt-oss) думают всегда: у них только уровень. Размышления по шагам — в окне по долгому нажатию на компьютер.</p>' };
  if (k === 'effort') return { t: 'Уровень размышления', h: '<p>Сколько модель думает перед ответом: ниже — быстрее, выше — для сложных задач.' + (m && m.efforts && m.efforts.length ? ' У ' + esc(m.name) + ': ' + m.efforts.map(e => esc((coNames[e] || e).toLowerCase())).join(', ') + '.' : '') + '</p><p>Размышления съели весь ответ — Personal Computer повторит запрос без них.</p>' };
  if (k === 'vis') return { t: 'Показывать файлы модели', h: '<p>Картинки уходят прямо в модель, если она их видит (пометка «картинки»). PDF модели NVIDIA не принимают: файл лежит в inbox/, и Personal Computer прочтёт его сам.</p>' };
  return helpOf3(k);
};
/* ---------- Google (Gemini API): официальный API по ключу AIza… (сервер — gemini.js) ----------
   Под ключом и моделью — что умеет модель и сколько стоит, карточка лимитов (свой счёт сервера: Google остаток не сообщает),
   в группе «Google» — папки: инструменты Google, кэш и скорость, свои лимиты, дополнительно. Пояснения — только под «?» */
window.isGm = b => { try { return new URL(String(b || '').trim()).hostname === 'generativelanguage.googleapis.com'; } catch (e) { return false; } };
{ const e = Object.entries(PRESETS); e.splice(e.findIndex(x => x[0] === 'NVIDIA Build') + 1, 0, ['Google (Gemini API)', 'https://generativelanguage.googleapis.com/v1beta']);
  for (const [k] of e) delete PRESETS[k]; for (const [k, v] of e) PRESETS[k] = v; provOpts(); }
let gmInfo = {}, gmLim = [], gmTier = '', gmReset = 0, gmBase = null, gmO = {}, gmKeyOk = false;
const gmOn = () => isGm($('#c-base').value), gmInfoOf = () => gmInfo[mi().value.trim()] || null;
const gmNames = { minimal: 'Минимальная', low: 'Низкая', medium: 'Средняя', high: 'Высокая', xhigh: 'Очень высокая' };
const gmSw = (id, t, s, h) => `<label class="sw" data-help="${h}"><span>${t}<small id="${id}-s">${s}</small></span><button class="qm" type="button" data-help="${h}" aria-label="Подробнее">?</button><input type="checkbox" role="switch" id="${id}"></label>`;
const gmSel = (id, t, h, opts) => `<label class="f"><span class="fl">${t}<button class="qm" type="button" data-help="${h}" aria-label="Подробнее">?</button></span><select id="${id}">${opts.map(([v, n]) => `<option value="${v}">${n}</option>`).join('')}</select></label>`;
const gmFold = (k, t, body) => `<details class="fold" data-k="${k}"><summary><span class="ft">${t}</span><span class="fm" id="${k}-m"></span></summary><div class="fb">${body}</div></details>`;
$('#mh').insertAdjacentHTML('afterend', '<div class="wa-cr gm-q" id="gm-q" hidden><div class="wa-crt"><span id="gm-ql">Лимиты</span><b id="gm-qn"></b><button class="qm" type="button" data-help="gmlim" aria-label="Подробнее">?</button></div><div id="gm-qs"></div><small id="gm-qf"></small></div>');
$('.grp[data-i=abil]').insertAdjacentHTML('afterend', '<div class="grp" data-i="gm" id="gm-grp" hidden><h3 class="gh">Google</h3>'
  + gmFold('gmt', 'Инструменты Google', gmSw('gm-search', 'Поиск Google', 'Свежие данные из интернета', 'gs') + gmSw('gm-url', 'Чтение ссылок', 'Страницы по ссылкам', 'gu')
    + gmSw('gm-code', 'Запуск кода', 'Python у Google', 'gc') + gmSw('gm-maps', 'Google Карты', 'Места и маршруты', 'gmap'))
  + gmFold('gmc', 'Кэш и скорость', gmSel('gm-cache', 'Кэш', 'gcache', [['', 'Автоматический'], ['explicit', 'Гарантированный']])
    + gmSel('gm-tier', 'Скорость', 'gtier', [['', 'Обычная'], ['flex', 'Экономная (Flex)'], ['priority', 'Быстрая (Priority)']]))
  + gmFold('gml', 'Мои лимиты', '<p class="gm-lt"><span>Модель: <b id="gm-lmod"></b></span><button class="qm" type="button" data-help="glim" aria-label="Подробнее">?</button></p><div class="brow">'
    + [['rpm', 'Запросов в минуту'], ['tpm', 'Токенов в минуту'], ['rpd', 'Запросов в сутки']].map(([k, t]) => `<label class="f">${t}<input id="gm-${k}" type="number" min="1" max="1000000000" step="1" inputmode="numeric" placeholder="не задан"></label>`).join('') + '</div>')
  + gmFold('gmx', 'Дополнительно', gmSel('gm-media', 'Качество картинок', 'gmedia', [['', 'По умолчанию'], ['low', 'Низкое (дешевле)'], ['medium', 'Среднее'], ['high', 'Высокое']])
    + gmSw('gm-safe', 'Фильтры Google', 'Обрывают спорные ответы', 'gsafe'))
  + '</div>');
css.textContent += `
.gm-q{margin-top:14px}.gm-q .wa-crt .qm{margin-left:auto}.gm-q .wa-crt b{margin-left:auto}.gm-q .wa-crt b+.qm{margin-left:8px}
.gm-q .wa-qr small,#gm-qf{display:block;margin-top:5px;font:7px/1.6 var(--pf);color:var(--mut)}
.gm-q .wa-qr[data-low] b{color:var(--err)}#gm-qf.bad{color:var(--err)}
.grp[data-i=gm]{--ico:var(--j-globe)}
.gm-lt{display:flex;align-items:center;justify-content:space-between;gap:10px;margin:6px 0 0;font:7px/1.6 var(--pf);color:var(--mut)}.gm-lt b{font-weight:400;color:var(--fg)}
#gm-grp .sw small.gm-no{color:var(--err)}
`;
const gmNum = n => { n = +n || 0; return n >= 1e6 ? (Math.round(n / 1e5) / 10).toLocaleString('ru-RU') + ' млн' : n >= 1e4 ? Math.round(n / 1e3).toLocaleString('ru-RU') + ' тыс.' : Math.round(n).toLocaleString('ru-RU'); };
const gmAt = ms => new Date(ms).toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' });
const gmUsd = x => '$' + (x < 0.1 ? (+x).toFixed(3).replace(/0$/, '') : (+x).toFixed(2)).replace('.', ',');
const gmModel = () => mi().value.trim();
/* черновик настроек Google — из сохранённых у провайдера; сохраняется вместе с остальными (кнопка «Сохранить») */
function gmLoad(base) {
  gmBase = base; gmO = JSON.parse(JSON.stringify(provSaved[base]?.gm || {})); gmO.lim = gmO.lim || {};
  gmKl = (provSaved[base]?.keys || []).map(k => ({ id: k.id, tail: k.tail })); gmKDirty = false; window.gmKAll = null; gmKInfo = {};
  for (const k of ['search', 'url', 'code', 'maps']) $('#gm-' + k).checked = !!gmO[k];
  $('#gm-cache').value = gmO.cache || ''; $('#gm-tier').value = gmO.tier || ''; $('#gm-media').value = gmO.media || ''; $('#gm-safe').checked = gmO.safety !== 'off';
  gmSync();
}
window.gmBody = base => {
  if (!isGm(base) || gmBase !== nb(base)) return null;
  const o = {}; for (const k of ['search', 'url', 'code', 'maps']) if ($('#gm-' + k).checked) o[k] = true;
  if ($('#gm-cache').value) o.cache = $('#gm-cache').value; if ($('#gm-tier').value) o.tier = $('#gm-tier').value; if ($('#gm-media').value) o.media = $('#gm-media').value;
  if (!$('#gm-safe').checked) o.safety = 'off';
  const lim = {}; for (const [m, v] of Object.entries(gmO.lim || {})) if (v && Object.keys(v).length) lim[m] = v;
  if (Object.keys(lim).length) o.lim = lim;
  return o;
};
$('#dlg').addEventListener('close', () => { gmBase = null; });
const mkEl = (t, c, x) => { const e = document.createElement(t); if (c) e.className = c; if (x != null) e.textContent = x; return e; };
/* запасные ключи Google: «+» под полем ключа. Упёрся текущий ключ в лимит (или Google его не принял) — дальше работа идёт
   через следующий по кругу; сохранённые приходят с сервера только как id и последние 4 знака */
$('#f-key').insertAdjacentHTML('afterend', '<div class="gm-keys" id="gm-keys" hidden><div id="gm-kl"></div><div class="gm-ka"><button class="lnk gm-add" id="gm-kadd" type="button">+ Запасной ключ</button><button class="qm" type="button" data-help="gkeys" aria-label="Подробнее">?</button></div></div>');
css.textContent += `
.gm-keys{margin:10px 2px 0}.gm-keys[hidden]{display:none}
.gm-kr{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:4px 10px;align-items:center;margin:0 0 10px;padding:9px 10px;background:var(--card);box-shadow:var(--sh2)}
.gm-kr .gm-kn{font:7px/1.6 var(--pf);color:var(--fg);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.gm-kr .gm-kn code{margin-left:6px;color:var(--mut)}
.gm-kr small{grid-column:1/-1;font:7px/1.6 var(--pf);color:var(--mut)}.gm-kr small[data-s=ok]{color:var(--ok)}.gm-kr small[data-s=bad]{color:var(--err)}.gm-kr small[data-s=on]{color:var(--acc)}
.gm-kr input{width:100%;min-width:0;font:8px/1.4 var(--pf)}
.gm-kx{width:26px;height:26px;padding:0;color:var(--mut);font:12px/1 var(--pf);background:none}.gm-kx:hover,.gm-kx:focus-visible{color:var(--err)}
.gm-ka{display:flex;align-items:center;justify-content:space-between;gap:10px}
`;
let gmKl = [], gmKInfo = {}, gmKDirty = false;
const gmKeyLim = (inf, id) => inf && (inf.limits || []).find(x => x.id === id);
/* состояние ключа для выбранной модели: ['bad'|'wait'|'ok', текст] — как его видит сервер */
function gmKState(inf) {
  if (!inf) return ['', ''];
  if (inf.err) return ['bad', inf.err];
  const L = gmKeyLim(inf, gmModel()), now = Date.now();
  if (L && L.stop > now) return ['bad', 'лимит на сутки исчерпан — до ' + gmAt(L.stop)];
  if (L && L.cool > now) return ['wait', 'лимит в минуту — свободен в ' + gmAt(L.cool)];
  if (L && L.rpm && L.rpm.lim > 0 && L.rpm.used >= L.rpm.lim) return ['wait', 'лимит в минуту набран'];
  return ['ok', 'готов'];
}
/* какой ключ пойдёт следующим: первый готовый (основной — первым), как выбирает сервер */
function gmActive() {
  const all = window.gmKAll || [];
  if (all.length < 2) return all[0] || null;
  for (const r of [0, 1]) for (const k of all) { const s = gmKState(k)[0]; if (r ? s === 'wait' : s === 'ok') return k; }
  return all[0];
}
function gmKRender() {
  const box = $('#gm-kl'); box.textContent = '';
  const act = gmActive(), n = gmKl.length;
  gmKl.forEach((k, i) => {
    const r = mkEl('div', 'gm-kr'), x = mkEl('button', 'gm-kx', '×');
    x.type = 'button'; x.setAttribute('aria-label', 'Убрать запасной ключ');
    x.onclick = () => { gmKl.splice(i, 1); gmKDirty = true; gmKRender(); };
    if (k.neu) {
      const inp = mkEl('input'); inp.type = 'password'; inp.autocomplete = 'off'; inp.spellcheck = false; inp.placeholder = 'AIza… запасной ключ ' + (i + 1); inp.value = k.key || '';
      inp.oninput = () => { k.key = inp.value.trim(); k.st = null; gmKDirty = true; sm.textContent = ''; };
      inp.onchange = () => gmKCheck(k, sm);
      r.append(inp, x);
      k.inp = inp;
    } else {
      const nm = mkEl('span', 'gm-kn', 'Запасной ' + (i + 1)), c = mkEl('code', '', '…' + k.tail); nm.append(c); r.append(nm, x);
    }
    const sm = mkEl('small');
    const inf = k.neu ? k.st : gmKInfo[k.id], [s, t] = k.neu ? (k.st ? [k.st.ok ? 'ok' : 'bad', k.st.t] : ['', '']) : gmKState(inf);
    if (!k.neu && act && act.id === k.id && gmKInfo[(window.gmKAll || [])[0]?.id] && gmKState(window.gmKAll[0])[0] !== 'ok') { sm.textContent = 'работает сейчас — ' + t; sm.dataset.s = 'on'; }
    else { sm.textContent = t; if (s) sm.dataset.s = s === 'wait' ? '' : s; }
    if (sm.textContent) r.append(sm);
    box.append(r);
  });
  $('#gm-kadd').hidden = n >= 10;
}
/* новый ключ проверяем сразу (Google: models.list) — подошёл ли */
async function gmKCheck(k, sm) {
  const key = (k.key || '').trim(); if (!key) return;
  sm.textContent = 'проверяю…'; delete sm.dataset.s; if (!sm.parentNode) k.inp.parentNode.append(sm);
  try { const r = await post('api/models', { base: nb($('#c-base').value), key }); k.st = r.needKey ? { ok: false, t: 'это не ключ Google' } : { ok: true, t: 'подошёл — сохрани настройки' }; }
  catch (e) { k.st = { ok: false, t: e.message }; }
  sm.textContent = k.st.t; sm.dataset.s = k.st.ok ? 'ok' : 'bad';
}
$('#gm-kadd').onclick = () => { gmKl.push({ neu: true, key: '' }); gmKDirty = true; gmKRender(); const l = gmKl.at(-1); l.inp && l.inp.focus(); };
window.gmKeysBody = base => {
  if (!isGm(base) || gmBase !== nb(base) || !gmKDirty) return null;
  return gmKl.map(k => k.neu ? (k.key || '').trim() : k.id).filter(Boolean);
};
/* итог справа в заголовке папки и что умеет модель */
function gmSync() {
  if (!gmOn()) return;
  const m = gmInfoOf(), T = [['search', 'Поиск'], ['url', 'Ссылки'], ['code', 'Код'], ['maps', 'Карты']];
  for (const [k] of T) { const c = $('#gm-' + k), s = $('#gm-' + k + '-s'), no = !!m && m[k] === false;
    c.disabled = no; s.classList.toggle('gm-no', no); s.textContent = no ? 'Эта модель не умеет' : { search: 'Свежие данные из интернета', url: 'Страницы по ссылкам', code: 'Python у Google', maps: 'Места и маршруты' }[k]; }
  const on = T.filter(([k]) => $('#gm-' + k).checked && !$('#gm-' + k).disabled).map(x => x[1]);
  $('#gmt-m').textContent = on.length ? on.join(', ') : 'выключены';
  const ex = $('#gm-cache').querySelector('[value=explicit]'); ex.disabled = !!m && !m.x; if (ex.disabled && $('#gm-cache').value) $('#gm-cache').value = '';
  $('#gmc-m').textContent = ($('#gm-cache').value ? 'гарантированный' : 'авто') + ' · ' + { '': 'обычная', flex: 'экономная', priority: 'быстрая' }[$('#gm-tier').value];
  const id = gmModel(), L = gmO.lim[id] || {};
  $('#gm-lmod').textContent = m ? m.name : id || '—';
  for (const k of ['rpm', 'tpm', 'rpd']) { const i = $('#gm-' + k); if (document.activeElement !== i) i.value = L[k] || ''; }
  $('#gml-m').textContent = Object.keys(L).length ? [L.rpm && L.rpm + '/мин', L.rpd && L.rpd + '/сут'].filter(Boolean).join(' · ') || 'заданы' : 'не заданы';
  $('#gmx-m').textContent = [$('#gm-media').value ? 'картинки: ' + $('#gm-media').selectedOptions[0].text.replace(/ \(.*/, '').toLowerCase() : '', $('#gm-safe').checked ? '' : 'без фильтров'].filter(Boolean).join(' · ') || 'как у Google';
  gmCard(); if (typeof gmKRender === 'function' && gmBase) gmKRender();
}
for (const id of ['gm-search', 'gm-url', 'gm-code', 'gm-maps', 'gm-cache', 'gm-tier', 'gm-media', 'gm-safe']) $('#' + id).addEventListener('change', () => { gmSync(); gmHint(); });
for (const k of ['rpm', 'tpm', 'rpd']) $('#gm-' + k).addEventListener('input', () => {
  const id = gmModel(); if (!id) return;
  const L = gmO.lim[id] = gmO.lim[id] || {}, n = Math.round(+$('#gm-' + k).value);
  if (n >= 1 && n <= 1e9) L[k] = n; else delete L[k];
  if (!Object.keys(L).length) delete gmO.lim[id];
  gmSync();
});
const keyHint4 = keyHint;
keyHint = function () {
  keyHint4();
  const on = gmOn(), base = nb($('#c-base').value);
  $('#gm-grp').hidden = !on; $('#gm-keys').hidden = !on; if (!on) { $('#gm-q').hidden = true; return; }
  $('#c-key').placeholder = provSaved[base]?.hasKey ? 'сохранён на сервере · пусто = не менять' : 'AIza… (aistudio.google.com/apikey)';
  if (gmBase !== base) gmLoad(base);
  gmEffort();
};
/* размышление: у Gemini 3 и новее его не выключить — только уровень; у 2.5 — переключатель и уровень (бюджет) */
function gmEffort() {
  const m = gmInfoOf(), sel = $('#c-effort'), off = !!m && !!m.off, think = !m || m.think !== false;
  const list = !think ? [] : m && m.budget ? ['minimal', 'low', 'medium', 'high'] : m && m.lv && m.lv.length ? m.lv : ['low', 'medium', 'high'];
  $('#f-think').hidden = !off; $('#f-think').querySelector('span').firstChild.nodeValue = 'Размышление';
  sel.textContent = ''; sel.add(new Option('По умолчанию' + (m && gmNames[m.def] ? ' (' + gmNames[m.def].toLowerCase() + ')' : ''), ''));
  for (const e of list) sel.add(new Option(gmNames[e] || e, e));
  sel.value = list.includes(effortVal) ? effortVal : '';
  $('#f-effort').hidden = !list.length || (off && !$('#c-think').checked);
  $('#f-effort').querySelector('.fl').firstChild.nodeValue = 'Уровень размышления';
}
const coEffort4 = window.coEffort;
window.coEffort = () => gmOn() ? gmEffort() : coEffort4();
$('#c-think').addEventListener('change', () => { if (gmOn()) { gmEffort(); gmHint(); } });
prov.addEventListener('change', () => { if (isGm(provBase(prov.value)) && provNew) { mi().value = 'gemini-4-hydrogen'; $('#c-think').checked = true; gmEffort(); } });
const loadModels4 = loadModels;
loadModels = async function () {
  const base = nb($('#c-base').value), key = $('#c-key').value.trim(), h = $('#mh');
  if (!isGm(base)) return loadModels4();
  const t = ++mt;
  h.textContent = 'Проверяю ключ Google…'; h.dataset.s = 'wait';
  try {
    const r = await post('api/models', { base, key }); if (t !== mt) return;
    mdl = r.models.slice(); qwInfo = {};
    gmInfo = Object.fromEntries((r.info || []).map(m => [m.id, { ...m, by: m.gemma ? 'Gemma' : m.v ? 'Gemini ' + Math.floor(m.v) : '' }]));
    gmLim = r.limits || []; gmTier = r.tier || ''; gmReset = r.ptReset || 0; gmKeyOk = !r.needKey;
    if (!key) { window.gmKAll = r.keys || null; gmKInfo = Object.fromEntries((r.keys || []).map(k => [k.id, k])); }
    const cur = mi().value.trim(); if (mdl.length && (!cur || (provNew && !mdl.includes(cur)) || cur === DEF.model)) mi().value = r.def || mdl[0];
    provNew = false; gmEffort(); gmSync();
    if (r.needKey) { h.textContent = 'Вставь ключ Google (AIza…): бесплатно на aistudio.google.com/apikey'; delete h.dataset.s; return; }
    h.dataset.s = 'ok'; gmHint(true);
  } catch (e) {
    if (t !== mt) return; h.dataset.s = 'err'; gmKeyOk = false; gmCard();
    const u = e.j && e.j.upstream;
    if ((e.status === 401 || u === 401) && !key && !(provSaved[base] && provSaved[base].hasKey)) { h.textContent = 'Вставь ключ Google (AIza…) с aistudio.google.com/apikey'; delete h.dataset.s; return; }
    h.textContent = e.message;
  }
};
/* под полем модели: имя, бесплатна ли, что видит, контекст, цена за 1M токенов (со скидкой скорости) */
function gmHint(fresh) {
  const h = $('#mh'), m = gmInfoOf();
  if (!gmOn() || (h.dataset.s === 'err' && !fresh) || h.dataset.s === 'wait' || !mdl.length) return;
  if (!m) { h.textContent = 'Такой модели нет у твоего ключа Google — выбери из списка'; h.dataset.s = 'err'; return; }
  const k = { flex: 0.5, priority: 1.8 }[$('#gm-tier').value] || 1, p = m.price;
  h.textContent = [m.name, m.free === true ? 'есть бесплатно' : m.free === false ? 'только платно' : '', m.img ? (m.pdf ? 'видит картинки и PDF' : 'видит картинки') : 'только текст',
    m.ctx ? 'контекст ' + nvCtx(m.ctx) : '', p ? gmUsd(p.in * k) + ' вход, ' + gmUsd(p.out * k) + ' ответ за 1M (из кэша — ' + gmUsd(p.hit * k) + ')' : '', m.tools === false ? 'без инструментов — агенту не подойдёт' : '', m.old || ''].filter(Boolean).join(' · ');
  h.dataset.s = m.tools === false ? 'err' : 'ok';
}
/* карточка лимитов выбранной модели: в минуту (запросы, токены) и за сутки; полоса — сколько осталось */
function gmCard() {
  const box = $('#gm-q'), rows = $('#gm-qs'), id = gmModel(), m = gmInfoOf();
  if (!gmOn() || !gmKeyOk || !id) { box.hidden = true; return; }
  box.hidden = false; rows.textContent = '';
  /* несколько ключей — лимиты того, с которым пойдёт следующий шаг */
  const all = window.gmKAll || [], A = all.length > 1 ? gmActive() : null, ai = A ? all.indexOf(A) : 0;
  const L = (A ? A.limits || [] : gmLim).find(x => x.id === id) || { day: { used: 0, lim: null }, rpm: { used: 0, lim: null }, tpm: { used: 0, lim: null }, stop: 0 }, own = gmO.lim[id] || {};
  const lim = (x, k) => +own[k] > 0 ? +own[k] : x.lim;
  $('#gm-ql').textContent = 'Лимиты · ' + (m ? m.name : id) + (A ? ' · ' + (ai ? 'запасной ключ ' + ai : 'основной ключ') : '');
  const tier = { free: 'Free', paid: 'платный' }[L.tier || (A ? A.tier : gmTier)] || '';
  $('#gm-qn').textContent = tier;
  const row = (name, used, max, tail) => {
    const r = document.createElement('div'), left = max > 0 ? Math.max(0, 1 - used / max) : null;
    r.className = 'wa-qr'; if (left !== null && left < 0.1) r.dataset.low = '1';
    r.innerHTML = '<div class="wa-crt"><span></span><b></b></div>' + (max > 0 ? '<i class="wa-bar" aria-hidden="true"><i></i></i>' : '') + '<small></small>';
    r.querySelector('span').textContent = name;
    r.querySelector('b').textContent = max > 0 ? 'осталось ' + gmNum(Math.max(0, max - used)) + ' из ' + gmNum(max) : 'потрачено ' + gmNum(used);
    if (max > 0) r.querySelector('.wa-bar i').style.width = Math.round(left * 100) + '%';
    r.querySelector('small').textContent = tail || (max > 0 ? '' : 'потолок пока неизвестен');
    rows.append(r);
  };
  const now = Date.now(), rpm = lim(L.rpm, 'rpm'), rpd = lim(L.day, 'rpd');
  row('Запросы в минуту', L.rpm.used, rpm, rpm > 0 && L.rpm.used >= rpm && L.rpm.free > now ? 'освободится в ' + gmAt(L.rpm.free) : '');
  row('Токены в минуту', L.tpm.used, lim(L.tpm, 'tpm'));
  row('Запросы за сутки', L.day.used, rpd);
  const f = $('#gm-qf'), stop = L.stop > now;
  f.textContent = stop ? 'Google остановил запросы до ' + gmAt(L.stop) : gmReset ? 'Сутки сбросятся в ' + gmAt(gmReset) : '';
  f.classList.toggle('bad', stop);
}
const gmMod = () => { if (gmOn()) { gmEffort(); gmSync(); gmHint(); } };
mi().addEventListener('input', () => { if (gmOn() && $('#mh').dataset.s !== 'wait') delete $('#mh').dataset.s; gmMod(); });
mi().addEventListener('change', gmMod);
/* справка под «?» у Google */
const helpOf4 = helpOf;
helpOf = function (k) {
  if (!gmOn()) return helpOf4(k);
  const m = gmInfoOf(), nm = m ? esc(m.name) : 'этой модели';
  const H = {
    think: ['Размышление', '<p>Модель сначала думает, потом отвечает: умнее, но дольше, а размышления оплачиваются как ответ. Выключить его можно только у моделей Gemini 2.5 — Gemini 3 и новее думают всегда, у них есть только уровень.</p><p>Подписи размышлений Personal Computer возвращает Google сам — так модель не теряет нить между вызовами инструментов. Размышления по шагам — в окне по долгому нажатию на компьютер.</p>'],
    effort: ['Уровень размышления', '<p>Сколько модель думает перед ответом: ниже — быстрее и дешевле, выше — для сложных задач.' + (m && m.lv && m.lv.length ? ' У ' + nm + ': ' + m.lv.map(e => esc((gmNames[e] || e).toLowerCase())).join(', ') + '.' : '') + '</p><p>Совет: не меняй уровень посреди разговора без нужды — Google кэширует начало запроса только при тех же настройках, и смена уровня делает следующий запрос дороже.</p>'],
    vis: ['Показывать файлы модели', '<p>Картинки и PDF из твоих сообщений уходят прямо в модель — Gemini их видит. Качество картинок (и сколько токенов они занимают) — в «Google → Дополнительно».</p>'],
    gmlim: ['Лимиты Google', '<p>Google ограничивает каждую модель: запросы в минуту, токены в минуту и запросы в сутки. Лимиты — на весь проект Google (все его ключи), у бесплатного уровня они меньше.</p><p><b>Google не сообщает, сколько осталось</b>, поэтому Personal Computer считает сам — по своим запросам с этого ключа. Потолок он узнаёт из ответа Google, когда лимит кончается, или берёт из «Мои лимиты».</p><p>Сутки сбрасываются в полночь по тихоокеанскому времени. Точные лимиты твоего проекта — на aistudio.google.com/rate-limit.</p><p>То же самое — в окне по долгому нажатию на компьютер.</p>'],
    gs: ['Поиск Google', '<p>Модель сама ищет в Google, когда нужны свежие факты, и даёт ссылки на источники — они появятся под ответом.</p><p>Платно сверх бесплатного объёма: у Gemini 3 и новее 5 000 запросов в месяц бесплатно, дальше — $14 за 1 000.</p>'],
    gu: ['Чтение ссылок', '<p>Модель сама открывает страницы, PDF и картинки по ссылкам из разговора (до 20 ссылок за запрос) — без инструментов Personal Computer. Прочитанное считается как вход.</p>'],
    gc: ['Запуск кода', '<p>Модель пишет и запускает Python в песочнице Google: расчёты, таблицы, графики. Это отдельно от твоего компьютера — файлов на нём она так не видит. Код и результат — в журнале шагов.</p>'],
    gmap: ['Google Карты', '<p>Места, адреса, часы работы, отзывы и маршруты из Google Карт — с ссылками на них под ответом.</p>'],
    gcache: ['Кэш', '<p>Google берёт повторяющееся начало запроса из кэша — это в 10 раз дешевле (у Gemini 4 — в 20) и быстрее.</p><p><b>Автоматический</b> — Google сам решает, когда сработает кэш (бесплатно, но без гарантии). Personal Computer держит начало запроса неизменным, чтобы кэш срабатывал чаще.</p><p><b>Гарантированный</b> — Personal Computer сам кладёт разговор в кэш Google на 10 минут и продлевает его: скидка на каждом шаге, но хранение оплачивается по часам. Выгоден в длинных задачах. Gemini 4 так не умеет — у неё только автоматический.</p>'],
    gtier: ['Скорость', '<p><b>Обычная</b> — как у Google по умолчанию.</p><p><b>Экономная (Flex)</b> — вдвое дешевле, но ответ может идти дольше: Google обрабатывает запрос, когда есть свободные мощности.</p><p><b>Быстрая (Priority)</b> — в 1,8 раза дороже, зато без очереди.</p><p>Экономная и быстрая — только для платного уровня Google.</p>'],
    gkeys: ['Запасные ключи', '<p>Основной ключ упёрся в лимит (в минуту или на сутки) или Google его не принял — следующий шаг сам идёт через запасной, без ожидания, и дальше работа идёт на нём, пока и он не упрётся в лимит. Тогда — следующий ключ, после последнего снова первый (по кругу). О переходе — одна заметка в чате; закончился лимит у всех ключей — так и будет написано.</p><p><b>Важно:</b> лимиты Google — на весь проект, а не на ключ. Запасной ключ поможет, только если он создан в <b>другом проекте</b> Google (на aistudio.google.com/apikey → «Create API key» → новый проект, или другой аккаунт).</p><p>Ключ проверяется сразу, как вставишь. Под каждым ключом — что с ним сейчас: готов, ждёт минуту или исчерпал сутки. До 10 запасных ключей; на сервере они хранятся так же, как основной.</p>'],
    glim: ['Мои лимиты', '<p>Знаешь лимиты своего проекта (aistudio.google.com/rate-limit)? Впиши их для выбранной модели — Personal Computer покажет, сколько осталось, и сам подождёт, а не упрётся в лимит в минуту.</p><p>Пусто — лимиты узнаются из ответов Google.</p>'],
    gmedia: ['Качество картинок', '<p>Сколько токенов тратить на картинки и PDF. <b>Низкое</b> — дешевле и быстрее, хватает для скриншотов с крупным текстом. <b>Высокое</b> — мелкий текст и детали. По умолчанию — как решит Google.</p>'],
    gsafe: ['Фильтры Google', '<p>Google проверяет ответы и может оборвать их, если сочтёт спорными (медицина, оружие, грубость…). Выключи — и такие ответы будут доходить до конца.</p><p>Совсем запрещённое Google блокирует всегда — это не отключается.</p>'],
  }[k];
  return H ? { t: H[0], h: H[1] } : helpOf4(k);
};
/* ---------- Окно выбора модели ----------
   Вместо выпадающего списка под полем — окно: поиск, фильтры («бесплатные», «картинки», «размышляют»), группы по владельцу
   (meta/…, anthropic/…), у каждой модели — имя, id и пометки; клавиатура: ↑ ↓ Enter Esc. Одно окно на всё: поле «Модель» у
   провайдера и «Модель по умолчанию» у субагентов. О провайдерах оно ничего не знает — получает готовые строки
   {id, name, group, free, img, think, tools, ctx, …} и отдаёт выбранный id. Где разрешено (custom), можно взять и свой id,
   которого нет в списке: строка «Использовать …» */
const mpEl = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
const mpCtx = n => n >= 1e6 ? (Math.round(n / 1048576 * 10) / 10).toLocaleString('ru-RU') + ' млн' : Math.round(n / 1024) + 'K';
const mpRe = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const MP_MAX = 500, MP_FILTERS = [['free', 'Бесплатные'], ['img', 'Картинки'], ['think', 'Размышляют']];
const mpS = { d: null, o: null, items: [], q: '', flt: new Set(), rows: [], act: -1, busy: false };
/* пометки у модели: [вид, текст, подсказка] */
function mpBadges(it) {
  const b = [];
  if (it.free) b.push(['free', 'бесплатно']);
  if (it.rec) b.push(['rec', 'рекомендуем']);
  if (it.img) b.push(['img', 'картинки', 'Видит картинки']);
  if (it.think) b.push(['think', 'размышляет', 'Сначала думает, потом отвечает']);
  if (it.tools === false) b.push(['warn', 'без инструментов', 'Не умеет вызывать инструменты — агенту не подойдёт']);
  if (it.rate > 0) b.push(['rate', '×' + (+it.rate).toLocaleString('ru-RU'), 'Расход кредитов']);
  if (it.q != null) b.push(it.q <= 0 ? ['warn', 'лимит исчерпан'] : ['rate', Math.round(it.q * 100) + '% лимита', 'Остаток лимита']);
  if (it.ctx) b.push(['ctx', mpCtx(it.ctx), 'Контекст: ' + it.ctx.toLocaleString('ru-RU') + ' токенов']);
  if (it.main) b.push(['rate', 'у главного агента']);
  return b;
}
/* модели поля «Модель» — из ответа сервера: у Kiro, Antigravity, Z Code, Qwen, DeepSeek API, NVIDIA и Coarena есть умения, у остальных — одни id */
function mpMainItems() {
  const b = $('#c-base').value, info = isGm(b) ? gmInfo : isNv(b) ? nvInfo : isDa(b) ? daInfo : isCo(b) ? coInfo : webOf(b) || isOc(b) || isTr(b) ? qwInfo : {};
  return mdl.map(id => {
    const m = info[id] || {}, k = id.indexOf('/');
    return { id, name: m.name || id, group: m.by || (k > 0 ? id.slice(0, k) : ''), free: m.free === true || m.rate === 0 || isFree(id), img: !!(m.img || m.vision),
      think: !!(m.think || m.must), tools: m.tools, ctx: +m.ctx || 0, rate: m.rate, q: m.q, rec: !!m.rec };
  });
}
/* модели субагента — как их видит агент (api/subagent): теги reasoning, vision, free, recommended, main-agent, limit-exhausted */
function mpSubItem(m) {
  const t = m.tags || [], k = m.id.indexOf('/');
  return { id: m.id, name: m.name || m.id, group: k > 0 ? m.id.slice(0, k) : '', free: t.includes('free'), img: t.includes('vision'), think: t.includes('reasoning'),
    tools: m.tool_calling === false ? false : undefined, ctx: +m.context || 0, rec: t.includes('recommended'), main: t.includes('main-agent'), q: t.includes('limit-exhausted') ? 0 : undefined };
}
const mpPrep = l => { for (const it of l) it.hay = (it.name + ' ' + it.id + ' ' + (it.group || '')).toLowerCase(); return l; };
/* поиск: точное совпадение, потом «начинается с», потом «содержит»; при равенстве — порядок списка */
const mpRank = (it, q) => { const id = it.id.toLowerCase(), nm = it.name.toLowerCase(); return id === q || nm === q ? 0 : id.startsWith(q) || nm.startsWith(q) || id.split('/').pop().startsWith(q) ? 1 : 2; };
/* группы по владельцу — только когда они есть у большинства и их хотя бы две; без них (Kiro, OpenAI) — один список */
function mpGroups(l) {
  const named = l.filter(it => it.group);
  if (l.length < 8 || new Set(named.map(it => it.group)).size < 2 || named.length < l.length / 2) return null;
  const m = new Map(), rest = [];
  for (const it of l) { if (!it.group) { rest.push(it); continue; } if (!m.has(it.group)) m.set(it.group, []); m.get(it.group).push(it); }
  return [...m, ...(rest.length ? [['другие', rest]] : [])];
}
function mpHl(box, text, toks) {
  if (!toks.length) { box.textContent = text; return; }
  text.split(new RegExp('(' + toks.map(mpRe).join('|') + ')', 'gi')).forEach((s, i) => { if (s) box.append(i % 2 ? mpEl('mark', null, s) : document.createTextNode(s)); });
}
/* в группе владелец уже в заголовке — у «openai/gpt-4o» показываем «gpt-4o» (полный id — в подсказке) */
function mpRow(it, i, cur, toks, short) {
  const r = mpEl('div', 'mp-o' + (it.pinned ? ' pin' : '')); r.id = 'mp-o' + i; r.dataset.i = i; r.dataset.id = it.id; r.setAttribute('role', 'option');
  r.setAttribute('aria-selected', it.id === cur ? 'true' : 'false');
  const t = mpEl('div', 'mp-t' + (it.name === it.id ? ' id' : '')), cut = short && it.name === it.id && it.group && it.id.startsWith(it.group + '/') ? it.group.length + 1 : 0;
  mpHl(t, it.name.slice(cut), toks); t.title = it.id || it.name;
  const s = mpEl('div', 'mp-s');
  if (it.id && it.name !== it.id) { const x = mpEl('span', 'mp-i'); mpHl(x, it.id, toks); s.append(x); }
  for (const [k, txt, tip] of mpBadges(it)) { const bd = mpEl('span', 'mp-b ' + k, txt); if (tip) bd.title = tip; s.append(bd); }
  r.append(t, mpEl('i', 'mp-ck'));
  if (s.hasChildNodes()) r.append(s);
  return r;
}
function mpAct(i, scroll = true) {
  const rows = mpS.rows, q = $('#mp-q');
  if (rows[mpS.act]) rows[mpS.act].classList.remove('on');
  mpS.act = rows.length ? Math.max(0, Math.min(rows.length - 1, i)) : -1;
  const r = rows[mpS.act];
  if (r) { r.classList.add('on'); q.setAttribute('aria-activedescendant', r.id); if (scroll) r.scrollIntoView({ block: 'nearest' }); } else q.removeAttribute('aria-activedescendant');
}
function mpChips() {
  const box = $('#mp-fl'), all = mpS.items; box.textContent = '';
  for (const [k, label] of MP_FILTERS) {
    const n = all.filter(it => it[k]).length;
    if (!n || n === all.length) { mpS.flt.delete(k); continue; }
    const b = mpEl('button', 'mp-f'); b.type = 'button'; b.dataset.k = k; b.setAttribute('aria-pressed', mpS.flt.has(k));
    b.append(label, mpEl('b', null, String(n))); box.append(b);
  }
  box.hidden = !box.children.length;
}
function mpRender(first) {
  const o = mpS.o, list = $('#mp-l'), cur = o.value(), q = mpS.q.trim(), toks = q.toLowerCase().split(/\s+/).filter(Boolean), all = mpS.items;
  let v = all.filter(it => (it.pinned && !toks.length || [...mpS.flt].every(k => it[k])) && toks.every(t => it.hay.includes(t)));
  if (toks.length) { const ql = toks.join(' '); v = v.map((it, n) => [mpRank(it, ql), n, it]).sort((a, b) => a[0] - b[0] || a[1] - b[1]).map(x => x[2]); }
  const cut = v.length > MP_MAX, shown = cut ? v.slice(0, MP_MAX) : v, frag = document.createDocumentFragment(), rows = [];
  const pin = toks.length ? [] : shown.filter(it => it.pinned), rest = toks.length ? shown : shown.filter(it => !it.pinned), gs = toks.length ? null : mpGroups(rest);
  const put = it => { const r = mpRow(it, rows.length, cur, toks, !!gs); rows.push(r); frag.append(r); };
  pin.forEach(put);
  if (gs) for (const [g, l] of gs) { const h = mpEl('div', 'mp-g'); h.setAttribute('role', 'presentation'); h.append(mpEl('span', null, g), mpEl('b', null, String(l.length))); frag.append(h); l.forEach(put); }
  else rest.forEach(put);
  if (cut) frag.append(mpEl('div', 'mp-more', 'Показаны первые ' + MP_MAX + ' из ' + v.length + ' — уточни поиск'));
  if (!v.length) frag.append(mpEl('div', 'mp-e', all.length ? 'Ничего не найдено' + (mpS.flt.size ? ' — сними фильтры' : '') : o.empty || 'Список пуст'));
  /* своё имя: то, что набрано, но такой модели в списке нет */
  if (o.custom && q && !all.some(it => it.id === q)) {
    const r = mpEl('div', 'mp-o mp-c' + (v.length ? '' : ' only')); r.id = 'mp-o' + rows.length; r.dataset.i = rows.length; r.dataset.id = q; r.setAttribute('role', 'option'); r.setAttribute('aria-selected', 'false');
    const s = mpEl('div', 'mp-s'); s.append(mpEl('span', 'mp-i', 'своё имя модели — подставлю как есть'));
    r.append(mpEl('div', 'mp-t', 'Использовать «' + q + '»'), mpEl('i', 'mp-ck'), s); rows.push(r); frag.append(r);
  }
  list.textContent = ''; list.append(frag); mpS.rows = rows; mpS.act = -1;
  const n = all.length; $('#mp-n').textContent = !n ? '' : v.length === n ? plural(n, 'модель', 'модели', 'моделей') : 'Найдено ' + v.length + ' из ' + n;
  /* при открытии — к выбранной модели, по середине окна; при поиске — первый результат наверху */
  const sel = first ? rows.findIndex(r => r.getAttribute('aria-selected') === 'true') : -1;
  mpAct(sel >= 0 ? sel : 0, false);
  list.scrollTop = sel >= 0 ? Math.max(0, rows[sel].offsetTop - (list.clientHeight - rows[sel].offsetHeight) / 2) : 0;
}
function mpPick(r) { if (!r) return; const id = r.dataset.id, o = mpS.o; mpS.d.close(); o.onPick(id); }
function mpBuild() {
  if (mpS.d) return mpS.d;
  const d = document.createElement('dialog'); d.id = 'mp'; d.className = 'win mp'; d.setAttribute('aria-labelledby', 'mp-t');
  d.innerHTML = `<div class="wbar"><button class="wx" id="mp-x" type="button" aria-label="Закрыть"><i class="pi"></i></button><b id="mp-t">Выбор модели</b><span></span></div>
<div class="mp-top">
  <div class="mp-ph"><span class="mp-pv" id="mp-pv"></span><button class="wl" id="mp-rf" type="button"><i class="pi"></i><span>Обновить список</span></button></div>
  <label class="mp-q"><i class="pi" aria-hidden="true"></i><input id="mp-q" type="text" role="combobox" aria-expanded="true" aria-controls="mp-l" aria-autocomplete="list" aria-label="Найти модель" placeholder="Найти модель…" autocomplete="off" autocapitalize="off" spellcheck="false" enterkeyhint="done"><button id="mp-qx" type="button" aria-label="Очистить поиск" hidden><i class="pi"></i></button></label>
  <div class="mp-fl" id="mp-fl" role="group" aria-label="Фильтры" hidden></div>
</div>
<div class="mp-l" id="mp-l" role="listbox" aria-label="Модели" tabindex="-1"></div>
<div class="mp-ft"><span id="mp-n" role="status"></span><span class="mp-kb" aria-hidden="true">↑↓ — выбрать · Enter — готово · Esc — закрыть</span></div>`;
  document.body.append(d); mpS.d = d;
  const q = $('#mp-q'), list = $('#mp-l');
  const find = v => { mpS.q = v; $('#mp-qx').hidden = !v; mpRender(); };
  q.addEventListener('input', () => find(q.value));
  $('#mp-qx').onclick = () => { q.value = ''; find(''); q.focus(); };
  $('#mp-x').onclick = () => d.close();
  d.addEventListener('click', e => { if (e.target === d) d.close(); });
  d.addEventListener('close', () => { mpS.o = null; mpS.rows = []; });
  $('#mp-fl').addEventListener('click', e => {
    const b = e.target.closest('.mp-f'); if (!b) return;
    const k = b.dataset.k, on = !mpS.flt.has(k); on ? mpS.flt.add(k) : mpS.flt.delete(k);
    b.setAttribute('aria-pressed', on); mpRender();
  });
  list.addEventListener('click', e => mpPick(e.target.closest('.mp-o')));
  list.addEventListener('pointermove', e => { const r = e.target.closest('.mp-o'); if (r && +r.dataset.i !== mpS.act) mpAct(+r.dataset.i, false); });
  $('#mp-rf').onclick = async () => {
    const o = mpS.o; if (mpS.busy || !o || !o.refresh) return;
    mpS.busy = true; d.dataset.busy = '1';
    try { await o.refresh(); } catch (e) { /* ошибку покажет само поле (#mh / #sah) */ }
    mpS.busy = false; delete d.dataset.busy;
    if (d.open && mpS.o === o) { mpS.items = mpPrep(o.items()); mpChips(); mpRender(); }
  };
  d.addEventListener('keydown', e => {
    const k = e.key, step = k === 'ArrowDown' ? 1 : k === 'ArrowUp' ? -1 : k === 'PageDown' ? 8 : k === 'PageUp' ? -8 : 0;
    if (step) { e.preventDefault(); mpAct(mpS.act + step); }
    else if (k === 'Enter' && e.target === q) { e.preventDefault(); mpPick(mpS.rows[mpS.act]); }
    else if (k === 'Escape' && mpS.q) { e.preventDefault(); q.value = ''; find(''); }
  });
  return d;
}
function mpOpen(o) {
  const d = mpBuild();
  if (d.open) return;
  mpS.o = o; mpS.q = ''; mpS.flt.clear(); mpS.busy = false; delete d.dataset.busy;
  mpS.items = mpPrep(o.items());
  $('#mp-t').textContent = o.title || 'Выбор модели'; $('#mp-pv').textContent = o.sub || '';
  $('#mp-rf').hidden = !o.refresh; $('#mp-q').value = ''; $('#mp-qx').hidden = true;
  d.showModal();
  mpChips(); mpRender(true);
  /* мышь и клавиатура — сразу в поиск; на телефоне поиск не открываем: клавиатура закрыла бы половину списка */
  (matchMedia('(hover:hover) and (pointer:fine)').matches ? $('#mp-q') : $('#mp-l')).focus({ preventScroll: true });
}
/* поле «Модель»: кнопка «Список» и стрелка вниз в поле — открыть окно; имя по-прежнему можно вписать руками */
$('#c-mpick').onclick = () => mpOpen({
  title: 'Модель', sub: (prov.options[prov.selectedIndex]?.text || '').replace(/ ✓$/, ''), custom: true,
  items: mpMainItems, value: () => mi().value.trim(), refresh: () => loadModels(),
  empty: 'Список моделей не пришёл. Проверь адрес и ключ — или впиши имя модели в поиск и нажми Enter.',
  onPick: id => { mi().value = id; for (const t of ['input', 'change']) mi().dispatchEvent(new Event(t, { bubbles: true })); }
});
mi().addEventListener('keydown', e => { if (e.key === 'ArrowDown' && !e.altKey && !e.ctrlKey && !e.metaKey) { e.preventDefault(); $('#c-mpick').click(); } });

/* ---------- картинка во весь размер ----------
   Миниатюры шагов view_image (журнал в шапке, окно «Шаги») — ссылки на api/files/<id>. В новой вкладке картинка не
   открылась бы: вход — cookie SameSite=Strict, а из установленного приложения браузер считает такой переход чужим и
   cookie не шлёт («нужен вход»). Поэтому обычное нажатие открывает её здесь, окном поверх всего; Ctrl/⌘/Shift — как ссылка */
const imv = document.createElement('dialog');
imv.id = 'imv'; imv.className = 'win imv'; imv.setAttribute('aria-labelledby', 'imv-t');
imv.innerHTML = `<div class="wbar"><button class="wx" id="imv-x" type="button" aria-label="Закрыть"><i class="pi"></i></button><b id="imv-t">Картинка</b><span></span></div>
<div class="imv-b"><img id="imv-img" alt=""></div>
<div class="wfoot"><a class="lnk" id="imv-dl" download>Скачать</a><button class="p" id="imv-x2" type="button">Закрыть</button></div>`;
document.body.append(imv);
$('#imv-x').onclick = $('#imv-x2').onclick = () => imv.close();
imv.addEventListener('click', e => { if (e.target === imv || e.target.classList.contains('imv-b')) imv.close(); });
imv.addEventListener('close', () => $('#imv-img').removeAttribute('src'));
window.viewImage = (url, alt) => {
  const im = $('#imv-img'), t = String(alt || '').replace(/^Картинка\s*/, '') || 'Картинка';
  im.src = url; im.alt = alt || 'Картинка'; $('#imv-t').textContent = t;
  $('#imv-dl').href = url + (url.includes('?') ? '&' : '?') + 'dl=1';
  if (!imv.open) imv.showModal();
};
document.addEventListener('click', e => {
  const a = e.target.closest?.('a.jimg, a.ins-img');
  if (!a || e.button || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
  e.preventDefault();
  viewImage(a.getAttribute('href'), a.querySelector('img')?.alt);
});

/* ---------- окно проверки DeepSeek ----------
   Сайт попросил подтвердить, что ты не робот, или не узнал устройство при входе по паролю. Сервер открывает
   chat.deepseek.com в браузере на себе (тот же адрес и cookies, что у запросов модели), а здесь — живой экран этой
   страницы: нажатия, прокрутка и ввод уходят туда. Проверку проходишь ты сам; как только сайт пустил (или вход
   прошёл), окно закрывается само, а ждущая задача продолжается. Браузера на сервере нет — объясняем, как поставить */
const dsw = document.createElement('dialog');
dsw.id = 'dsw'; dsw.className = 'win dsw'; dsw.setAttribute('aria-labelledby', 'dsw-t');
dsw.innerHTML = `<div class="wbar"><button class="wx" id="dsw-x" type="button" aria-label="Закрыть"><i class="pi"></i></button><b id="dsw-t">Проверка DeepSeek</b><span></span></div>
<div class="dsw-b">
  <p class="dsw-st" id="dsw-st" data-s="wait"><i></i><span>Открываю сайт…</span></p>
  <div class="dsw-scr" id="dsw-scr" tabindex="-1"><img id="dsw-img" alt="Страница chat.deepseek.com" draggable="false"><textarea class="dsw-kb" id="dsw-kb" aria-label="Ввод на странице" autocapitalize="off" autocomplete="off" autocorrect="off" spellcheck="false" enterkeyhint="go"></textarea><div class="dsw-ph" id="dsw-ph"><i></i></div><div class="dsw-done" id="dsw-done" hidden><i></i></div></div>
  <div class="dsw-no" id="dsw-no" hidden></div>
</div>
<div class="wfoot"><button class="lnk" id="dsw-re" type="button">Обновить страницу</button><button class="p" id="dsw-ok" type="button">Закрыть</button></div>`;
document.body.append(dsw);
const D = { why: 'check', es: null, w: 0, h: 0, done: null, state: '', rz: 0 };
const dswSt = (t, s) => { const p = $('#dsw-st'); p.dataset.s = s || 'live'; p.lastChild.textContent = t; };
/* размер экрана окна → размер страницы в браузере: без масштабирования, чтобы было чётко */
/* размер — по раскладке (clientWidth), а не по getBoundingClientRect: окно в этот момент ещё «въезжает» с уменьшением */
const scrSize = () => { const e = $('#dsw-scr'); return { w: Math.max(320, e.clientWidth), h: Math.max(400, e.clientHeight) }; };
/* окно поменяло размер (повернули телефон, перенеслась строка статуса) — страница подстраивается, чтобы не было полей */
const fitScr = () => { clearTimeout(D.rz); D.rz = setTimeout(() => { if (!dsw.open || D.state !== 'live') return; const z = scrSize(); if (Math.abs(z.w - D.w) > 2 || Math.abs(z.h - D.h) > 2) post('api/check', { act: 'size', ...z }).catch(() => {}); }, 300); };
/* why: 'check' — проверка; 'login' — вход на сайте. onDone — что сделать, когда получилось */
/* prov — сайт ('deepseek' | 'qwen'), url — страница проверки, если сайт её назвал (слайдер Qwen) */
const PROVN = { deepseek: 'DeepSeek', qwen: 'Qwen' };
window.openCheck = async function (why = 'check', onDone, prov = 'deepseek', url = '') {
  D.why = why; D.done = onDone || null; D.state = ''; D.prov = PROVN[prov] ? prov : 'deepseek'; D.url = url || '';
  $('#dsw-t').textContent = (why === 'login' ? 'Вход в ' : 'Проверка ') + PROVN[D.prov];
  $('#dsw-img').removeAttribute('src'); $('#dsw-ph').hidden = false; $('#dsw-done').hidden = true;
  $('#dsw-scr').hidden = false; $('#dsw-no').hidden = true; $('#dsw-re').hidden = false; $('#dsw-ok').textContent = 'Закрыть'; dsw.classList.remove('nob');
  dswSt(why === 'login' ? 'Открываю страницу входа…' : 'Открываю сайт…', 'wait');
  if (!dsw.open) dsw.showModal();
  await new Promise(r => requestAnimationFrame(r));
  try { await post('api/check', { act: 'open', why, prov: D.prov, url: D.url, ...scrSize() }); }
  catch (e) {
    if (e.j && e.j.nobrowser) return noBrowser();
    dswSt('Не открылось: ' + e.message, 'fail'); $('#dsw-ph').hidden = true; return;
  }
  dswListen();
};
function dswListen() {
  D.es?.close();
  const es = D.es = new EventSource('api/check');
  es.addEventListener('frame', e => {
    const f = JSON.parse(e.data); D.w = f.w; D.h = f.h;
    $('#dsw-img').src = 'data:image/jpeg;base64,' + f.data; $('#dsw-ph').hidden = true;
  });
  es.addEventListener('state', e => {
    const s = JSON.parse(e.data); D.state = s.state;
    if (s.state === 'live') { dswSt(s.msg || 'Пройди проверку на странице — дальше всё сделаю сам.', 'live'); fitScr(); }
    else if (s.state === 'done') {
      dswSt(s.msg || 'Готово.', 'done'); $('#dsw-done').hidden = false; $('#dsw-re').hidden = true;
      es.close(); window.sfx && sfx('recv');
      const cb = D.done; D.done = null;
      setTimeout(() => { if (dsw.open && D.state === 'done') dsw.close(); cb && cb(s); }, 1300);
    } else if (s.state === 'fail' || s.state === 'closed' || s.state === 'none') {
      es.close();
      if (dsw.open && D.state !== 'done') { dswSt(s.msg || 'Окно на сервере закрылось.', 'fail'); $('#dsw-ok').textContent = 'Открыть снова'; }
    }
  });
  es.onerror = () => { if (es.readyState === 2 && dsw.open && D.state === 'live') { dswSt('Связь с сервером прервалась — открой окно снова.', 'fail'); $('#dsw-ok').textContent = 'Открыть снова'; } };
}
/* браузера нет: поставить отсюда (администратор, у агента полный доступ) или командой на сервере. А пока — подождать */
async function noBrowser() {
  $('#dsw-scr').hidden = true; $('#dsw-re').hidden = true; dsw.classList.add('nob');
  const box = $('#dsw-no'); box.hidden = false;
  dswSt('Окну проверки нужен браузер на сервере', 'fail');
  let b = {}; try { b = await api('api/browser'); } catch (e) {}
  const can = b.admin && b.root, cmd = 'sudo personalcomputer browser';
  box.innerHTML = '<b>Поставь на сервер браузер — и проверка будет открываться прямо здесь</b>'
    + '<p>Проверку «я не робот» проходят в настоящем браузере. Personal Computer откроет сайт в Chromium на сервере и покажет его экран в этом окне. Браузер займёт около 300 МБ и запускается только на время проверки.</p>'
    + (can ? '<button class="pbtn" id="dsw-inst" type="button"><i class="pi"></i><span>Поставить браузер</span></button><small class="wst" id="dsw-ist"></small>'
      : '<p>Поставить его ' + (b.admin ? 'можно' : 'может администратор сервера') + ' одной командой на сервере (по SSH):</p>' + (typeof cmdBox === 'function' ? cmdBox(cmd) : '<code>' + esc(cmd) + '</code>')
        + (b.admin ? '<p class="hnote">Или включи агенту полный доступ (настройки → Сервер → «Доступ агента») — тогда браузер поставится кнопкой отсюда.</p>' : ''))
    + '<p class="dsw-alt">А пока не страшно: задача ждёт, и я сам пробую снова через 5, 15 и 30 минут — защита сайта часто отпускает сама. Если проверка появляется постоянно, включи прокси с «домашним» адресом: настройки → Сервер → «Прокси».</p>';
  if (b.job && b.job.state === 'run') instWatch();
  const ib = $('#dsw-inst'); if (ib) ib.onclick = async () => { ib.disabled = true; try { await post('api/browser'); instWatch(); } catch (e) { ib.disabled = false; const t = $('#dsw-ist'); t.textContent = e.message; t.dataset.s = 'err'; } };
}
function instWatch() {
  const t = $('#dsw-ist'), ib = $('#dsw-inst'); if (ib) ib.disabled = true;
  if (t) { t.textContent = 'Ставлю браузер… обычно это пара минут'; t.dataset.s = 'wait'; }
  const tick = async () => {
    if (!dsw.open) return;
    let b = {}; try { b = await api('api/browser'); } catch (e) { return setTimeout(tick, 3000); }
    const j = b.job || {};
    if (j.state === 'run') return setTimeout(tick, 2500);
    if (j.state === 'ok' && b.ok) { if (t) { t.textContent = 'Браузер на месте — открываю проверку'; t.dataset.s = 'ok'; } setTimeout(() => openCheck(D.why, D.done, D.prov, D.url), 900); return; }
    if (t) { t.textContent = 'Не поставился: ' + (String(j.log || '').trim().split('\n').pop() || 'ошибка') + '. Попробуй командой на сервере: sudo personalcomputer browser'; t.dataset.s = 'err'; }
    if (ib) ib.disabled = false;
  };
  setTimeout(tick, 2000);
}
const dswClose = () => { D.es?.close(); if (D.state !== 'done' && D.state !== 'none') post('api/check', { act: 'close' }).catch(() => {}); D.state = ''; };
dsw.addEventListener('close', dswClose);
$('#dsw-x').onclick = () => dsw.close();
$('#dsw-ok').onclick = () => { if ($('#dsw-ok').textContent === 'Открыть снова') openCheck(D.why, D.done, D.prov, D.url); else dsw.close(); };
$('#dsw-re').onclick = () => post('api/check', { act: 'reload' }).catch(() => {});
/* размер окна поменялся — страница подстраивается */
addEventListener('resize', fitScr);
/* ---------- ввод: экран → координаты страницы ---------- */
const dsIn = ev => { if (D.state === 'live') post('api/check', { act: 'input', ev }).catch(() => {}); };
const ptAt = e => { const r = $('#dsw-img').getBoundingClientRect(); if (!r.width || !D.w) return null; return { x: Math.round((e.clientX - r.left) * D.w / r.width), y: Math.round((e.clientY - r.top) * D.h / r.height) }; };
{
  const img = $('#dsw-img'), kb = $('#dsw-kb');
  let down = null, mt = 0;
  img.addEventListener('pointerdown', e => {
    const p = ptAt(e); if (!p) return;
    e.preventDefault(); img.setPointerCapture(e.pointerId);
    down = { ...p, x0: e.clientX, y0: e.clientY, touch: e.pointerType !== 'mouse', mode: '', ly: e.clientY };
    if (!down.touch) dsIn({ type: 'down', ...p });
  });
  img.addEventListener('pointermove', e => {
    if (!down) return;
    const p = ptAt(e); if (!p) return;
    if (down.touch && !down.mode && Math.hypot(e.clientX - down.x0, e.clientY - down.y0) > 10) {
      /* палец пошёл вбок — тянем (слайдер «я не робот»), вверх-вниз — прокручиваем страницу */
      down.mode = Math.abs(e.clientX - down.x0) >= Math.abs(e.clientY - down.y0) ? 'drag' : 'scroll';
      if (down.mode === 'drag') dsIn({ type: 'down', x: down.x, y: down.y });
    }
    if (down.touch && down.mode === 'scroll') {
      if (Date.now() - mt > 50) { const dy = (down.ly - e.clientY) * D.h / img.getBoundingClientRect().height; down.ly = e.clientY; mt = Date.now(); dsIn({ type: 'wheel', x: down.x, y: down.y, dx: 0, dy: Math.round(dy) }); }
      return;
    }
    if (down.touch && !down.mode) return;
    if (Date.now() - mt > 33) { mt = Date.now(); dsIn({ type: 'move', ...p }); }
  });
  const up = e => {
    if (!down) return;
    const p = ptAt(e) || down, d = down; down = null;
    if (d.touch && !d.mode) dsIn({ type: 'click', ...p });
    else if (!d.touch || d.mode === 'drag') dsIn({ type: 'up', ...p });
    /* после нажатия — ввод с клавиатуры идёт на страницу (на телефоне — откроется клавиатура) */
    kb.focus({ preventScroll: true });
  };
  img.addEventListener('pointerup', up); img.addEventListener('pointercancel', up);
  img.addEventListener('wheel', e => { e.preventDefault(); const p = ptAt(e); if (!p || Date.now() - mt < 40) return; mt = Date.now(); dsIn({ type: 'wheel', ...p, dx: Math.round(e.deltaX), dy: Math.round(e.deltaY) }); }, { passive: false });
  img.addEventListener('contextmenu', e => e.preventDefault());
  const KEYS = new Set(['Enter', 'Backspace', 'Tab', 'Escape', 'Delete', 'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'End']);
  kb.addEventListener('keydown', e => { if (KEYS.has(e.key) && !e.isComposing) { e.preventDefault(); if (e.key === 'Escape') return; dsIn({ type: 'key', key: e.key, shift: e.shiftKey }); } });
  kb.addEventListener('beforeinput', e => {
    if (e.isComposing) return;
    if (e.inputType === 'deleteContentBackward') { e.preventDefault(); dsIn({ type: 'key', key: 'Backspace' }); }
    else if (e.inputType === 'insertLineBreak' || e.inputType === 'insertParagraph') { e.preventDefault(); dsIn({ type: 'key', key: 'Enter' }); }
  });
  /* обычный ввод и вставка: что попало в поле — на страницу, поле снова пустое. Набор с подсказками (IME, телефон) —
     целиком в конце (compositionend) */
  kb.addEventListener('input', e => { if (e.isComposing || !kb.value) return; dsIn({ type: 'text', text: kb.value }); kb.value = ''; });
  kb.addEventListener('compositionend', e => { if (e.data) dsIn({ type: 'text', text: e.data }); kb.value = ''; });
}
/* кнопка «Пройти проверку» в карточке в чате */
$('#msgs').addEventListener('click', e => { const b = e.target.closest('[data-act=webcheck]'); if (b) { e.stopPropagation(); openCheck('check', null, b.dataset.prov, b.dataset.url || ''); } }, true);

/* ---------- карточка проверки в чате ----------
   wait — ждёт тебя (и сама попробует снова в at), try — пробую снова, ok — пустили, stop/fail — больше не ждёт */
const ckEls = new Map();
const hhmmOf = t => new Date(t).toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' });
function ckCard(e) {
  let d = ckEls.get(e.seq);
  if (!d || !d.isConnected) {
    d = add('e', '<span class="ck-t"></span><small class="ck-s"></small><div class="ea"><button class="pbtn sm" data-act="webcheck" type="button"><i class="pi"></i><span>Пройти проверку</span></button></div>');
    d.classList.add('ck'); d.setAttribute('role', 'status');
    stamp(d, e); ckEls.set(e.seq, d);
  }
  d.dataset.s = e.state || 'wait';
  const n = PROVN[e.prov] || 'DeepSeek', b = d.querySelector('[data-act=webcheck]');
  b.dataset.prov = PROVN[e.prov] ? e.prov : 'deepseek'; b.dataset.url = e.url || '';
  d.querySelector('.et').textContent = { ok: 'Проверка пройдена', stop: 'Проверка', fail: 'Проверка', try: 'Пробую снова…' }[e.state] || 'Нужна проверка';
  d.querySelector('.ck-t').textContent = e.state === 'ok' ? n + ' снова пускает — продолжаю.' : e.state === 'stop' ? n + ' просил проверку — задача остановлена.' : e.state === 'fail' ? n + ' так и не пустил без проверки — задача остановлена. Нажми «Повторить», когда будешь рядом.' : n + ' просит подтвердить, что ты не робот.';
  d.querySelector('.ck-s').textContent = e.state === 'try' ? 'Пробую отправить запрос ещё раз.' : e.at ? 'Пройди проверку — и я сразу продолжу. Или подожди: сам попробую снова в ' + hhmmOf(e.at) + '.' : '';
}

/* ---------- папки в настройках ----------
   Вкладки «Сервер» и «Инструменты» разложены по темам в сворачиваемые папки: при открытии видны только заголовки
   с коротким итогом справа («2 из 3 · ≈400 ток.»), подробности — внутри. Какие папки открыты, помним до перезагрузки. */
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
const opened = {};
function fold(key, title, meta, bad) {
  const d = el('details', 'fold'), sm = el('summary'), b = el('div', 'fb');
  d.dataset.k = key; d.open = !!opened[key];
  sm.append(el('span', 'ft', title));
  if (meta) sm.append(el('span', 'fm' + (bad ? ' bad' : ''), meta));
  d.append(sm, b); d.body = b;
  d.addEventListener('toggle', () => { opened[key] = d.open; });
  return d;
}
const foldMeta = (d, text, bad) => { let m = d.querySelector(':scope>summary>.fm'); if (!m) { m = el('span', 'fm'); d.firstChild.append(m); } m.textContent = text; m.classList.toggle('bad', !!bad); };
/* оформление папок и вкладок окна — в index.html (слой v10: значок по data-k, итог справа, стрелка) */

/* ---------- вкладка «Сервер»: Аккаунт и Telegram ---------- */
const lxTab = $('#t-lx'), lxPane = $('#p-lx');
const pane = document.createElement('div'); pane.id = 'p-srv';
const fAcct = fold('acct', 'Аккаунт'), fTg = fold('tg', 'Telegram');
fAcct.body.innerHTML = `<div class="acct" id="s-acct">…</div>
<div class="row2"><button class="pbtn" type="button" id="s-pw"><span>Сменить пароль</span></button><button class="pbtn" type="button" id="s-inv" hidden><span>Пригласить</span></button></div>
<div class="row2"><button class="pbtn" type="button" id="s-out"><span>Выйти</span></button><button class="pbtn" type="button" id="s-outall"><span>Выйти везде</span></button></div>
<small class="note" id="s-note"></small>`;
fTg.body.innerHTML = `<span class="tgs" id="s-tg">…</span>
<label class="f" id="s-tokf">Токен бота<input id="s-tok" type="password" autocomplete="off" spellcheck="false" placeholder="123456789:AA…"></label>
<div class="row2" id="s-tgb"></div>
<small class="note" id="s-tgn"></small>
<div class="f" id="s-ntf" hidden>Уведомления<div class="seg" id="s-nt" role="radiogroup"><button type="button" data-v="away">Когда меня нет</button><button type="button" data-v="always">Всегда</button><button type="button" data-v="off">Никогда</button></div></div>`;
pane.append(fAcct, fTg);
lxPane.append(pane);
const tgBtn = (txt, fn) => { const b = document.createElement('button'); b.className = 'pbtn'; b.type = 'button'; b.innerHTML = '<span></span>'; b.firstChild.textContent = txt; b.onclick = fn; return b; };
async function refreshPane() {
  simSync();
  try {
    const [a, t] = await Promise.all([api('api/account'), api('api/telegram')]);
    api('api/update').then(updState).catch(() => {});
    api('api/access').then(i => { accState(i); if (accBusy(i)) accTick(); }).catch(() => {});
    pxLoad();
    akLoad();
    $('#s-acct').textContent = a.user.name + (a.user.admin ? ' · администратор' : '');
    foldMeta(fAcct, a.user.name + (a.user.admin ? ' · админ' : ''));
    $('#s-inv').hidden = !a.user.admin;
    $('#s-note').textContent = 'Открытых сессий (входов): ' + a.sessions + '. «Выйти везде» закрывает все, кроме новой.\nРабочая папка на сервере: ' + a.work + (a.users ? '\nПользователей: ' + a.users.length : '') + '\nPersonal Computer продолжает работать на сервере и после выхода.';
    const s = $('#s-tg'), bb = $('#s-tgb'); bb.innerHTML = '';
    $('#s-tokf').hidden = t.connected; $('#s-ntf').hidden = !t.connected;
    foldMeta(fTg, !t.connected ? 'не подключён' : t.error ? 'ошибка' : '@' + t.bot + (t.linked ? '' : ' · не привязан'), t.connected && !!t.error);
    if (!t.connected) {
      s.textContent = 'Не подключён';
      $('#s-tgn').textContent = 'Telegram — управление Personal Computer и уведомления в телефоне.\nКак подключить: в Telegram открой @BotFather, отправь /newbot, придумай имя — он пришлёт токен. Вставь его в поле «Токен бота» и нажми «Подключить».\nИли просто попроси в чате: «подключи Telegram».';
      bb.append(tgBtn('Подключить', async () => {
        try { await post('api/telegram', { token: $('#s-tok').value.trim() }); $('#s-tok').value = ''; refreshPane(); }
        catch (e) { s.textContent = 'Не получилось: ' + e.message; }
      }));
    } else {
      s.innerHTML = '';
      $('#s-tgn').textContent = 'Бот принимает задачи и присылает ответы. «Уведомления» — когда писать в Telegram о готовых задачах: только когда ты не в браузере, всегда или никогда.\n«Привязать заново» — новая ссылка, если бот должен слушаться другой аккаунт Telegram.';
      const line = document.createElement('span');
      line.textContent = 'Бот @' + t.bot + (t.linked ? ' · привязан к @' + t.tgUser : ' · ещё не привязан') + (t.error ? ' · ' + t.error : '');
      s.append(line);
      if (!t.linked && t.link) { s.append(document.createElement('br'), 'Открой и нажми «Старт»: '); const l = document.createElement('a'); l.href = t.link; l.target = '_blank'; l.rel = 'noopener'; l.textContent = t.link; s.append(l); }
      bb.append(tgBtn(t.linked ? 'Привязать заново' : 'Новая ссылка', async () => { await post('api/telegram/link'); refreshPane(); }));
      bb.append(tgBtn('Отключить', async () => {
        if (!await ask('Telegram', 'Отключить бота от Personal Computer? Управление и уведомления перестанут работать.', null, 'Отключить')) return;
        await api('api/telegram', { method: 'DELETE' }); refreshPane();
      }));
      document.querySelectorAll('#s-nt button').forEach(b => { const on = b.dataset.v === t.notify; b.classList.toggle('on', on); b.setAttribute('aria-checked', on); });
    }
  } catch (e) { if (e.status === 401) check(); }
}
document.querySelectorAll('#s-nt button').forEach(b => b.onclick = async () => { await post('api/telegram/notify', { mode: b.dataset.v }).catch(() => {}); refreshPane(); });
function initPane() { refreshPane(); }
lxTab.addEventListener('click', refreshPane);
const pwAsk = async (title, text) => { const i = $('#ask-i'); i.type = 'password'; try { return await ask(title, text, '', 'Дальше'); } finally { i.type = 'text'; } };
$('#s-pw').onclick = async () => {
  const old = await pwAsk('Пароль', 'Текущий пароль'); if (old == null) return;
  const nw = await pwAsk('Пароль', 'Новый пароль (минимум 8 символов). Все остальные сессии завершатся.'); if (nw == null) return;
  try { await post('api/password', { old, password: nw }); await ask('Пароль', 'Пароль изменён ^_^', null, 'OK'); }
  catch (e) { await ask('Пароль', 'Не получилось: ' + e.message, null, 'OK'); }
};
$('#s-inv').onclick = async () => {
  try {
    const r = await post('api/invite');
    const v = await ask('Приглашение', 'Одноразовая ссылка для регистрации (7 дней). Помни: у каждого пользователя Personal Computer есть доступ к терминалу сервера — приглашай только тех, кому доверяешь.', r.url, 'Скопировать');
    if (v != null) navigator.clipboard?.writeText(r.url).catch(() => {});
  } catch (e) { await ask('Приглашение', e.message, null, 'OK'); }
};
const logout = async all => {
  if (!await ask('Выход', all ? 'Выйти на всех устройствах? Personal Computer продолжит работать на сервере.' : 'Выйти? Personal Computer продолжит работать на сервере.', null, 'Выйти')) return;
  await post('api/logout' + (all ? '?all=1' : '')).catch(() => {});
  $('#dlg').close(); me = null; if (es) { es.close(); es = null; } connected = false;
  $('#msgs').innerHTML = ''; check();
};
$('#s-out').onclick = () => logout(false);
$('#s-outall').onclick = () => logout(true);

/* ---------- «Симуляция апокалипсиса» (server/lib/sim/) ----------
   Здесь — только переключатель (settings.json → sim) и кнопка экрана наблюдения. Сам экран — srv/sim.js: страница скачивает
   его, только когда режим включён */
const fSim = fold('sim', 'Симуляция апокалипсиса');
fSim.body.innerHTML = `<label class="sw"><span>Симуляция апокалипсиса<small>Отдельный мир 2028 года: ИИ «Сойка» каждое утро делает обход после ядерной войны, рядом — второй ИИ «Кедр». Своя модель, свои инструменты, свой экран наблюдения; с обычными чатами не пересекается</small></span><input type="checkbox" role="switch" id="s-sim"></label>
<div class="row2"><button class="pbtn" type="button" id="s-simgo" hidden><span>Открыть экран наблюдения</span></button></div>`;
pane.append(fSim);
let simLoad = null;
const simScript = () => simLoad || (simLoad = new Promise((ok, no) => {
  const s = document.createElement('script'); s.src = 'srv/sim.js'; s.onload = ok;
  s.onerror = () => { simLoad = null; s.remove(); no(new Error('не загрузился srv/sim.js')); };
  document.head.append(s);
}));
function simSync() {
  const on = !!(srvSet && srvSet.sim);
  $('#s-sim').checked = on; $('#s-simgo').hidden = !on; foldMeta(fSim, on ? 'включена' : 'выключена');
  if (on) simScript().then(() => window.personalComputerSim && personalComputerSim.mount()).catch(() => {});
  else if (window.personalComputerSim) personalComputerSim.unmount();
}
$('#s-sim').onchange = async e => {
  const want = e.target.checked;
  try { srvSet = await api('api/settings', { method: 'PUT', json: { sim: want } }); mirror(); } catch (x) { e.target.checked = !want; }
  simSync();
};
$('#s-simgo').onclick = () => simScript().then(() => { $('#dlg').close(); personalComputerSim.open(); }).catch(() => {});

/* ---------- обновления ----------
   Сервер сам смотрит на GitHub, что нового. Если вышла новая версия, администратору при входе
   показывается окошко с Personal Computer: что изменилось и «Позже» / «Обновить». Обновляет root-служба на сервере
   (server/bin/personalcomputer-update): окошко показывает её шаги, переживает перезапуск сервера и перезагружает страницу.
   Остальные открытые страницы перезагружаются сами, когда видят новую сборку (build в snap). */
css.textContent += `
#upd{max-width:460px}
#upd .ubody{flex:1;min-height:0;overflow-y:auto;overscroll-behavior:contain;padding:18px 20px 20px;font-size:9px;line-height:1.8}
#upd .uhead{display:flex;align-items:center;gap:18px}
#upd canvas{flex:none;width:106px;height:106px;image-rendering:pixelated}
#upd .usay{flex:1;min-width:0;position:relative;margin:4px;padding:10px 12px;background:var(--bg);font-size:10px;line-height:1.7;box-shadow:var(--sh4)}
#upd .usay::before{content:"";position:absolute;left:-8px;top:14px;width:8px;height:8px;background:var(--bg);box-shadow:-4px 0 var(--ink),0 -4px var(--ink),0 4px var(--ink)}
#upd .uver{margin-top:16px;color:var(--mut);font-size:8px;white-space:pre-line}
#upd .uhd{margin-top:14px;color:var(--acc);font-size:8px;text-transform:uppercase}
#upd .uch,#upd .ust{margin:8px 0 0;padding:0;list-style:none}
#upd .uch li,#upd .ust li{position:relative;padding:3px 0 3px 18px;font-size:8px;line-height:1.7;overflow-wrap:anywhere}
#upd .uch li::before{content:"+";position:absolute;left:2px;color:var(--acc)}
#upd .uch li.umore{color:var(--mut)}#upd .uch li.umore::before{content:""}
#upd .ust li{color:var(--mut)}
#upd .ust li::before{position:absolute;left:2px}
#upd .ust li.ok::before{content:"✓";color:var(--ok)}
#upd .ust li.run{color:var(--fg)}#upd .ust li.run::before{content:">";color:var(--acc);animation:blk .6s steps(1) infinite}
#upd .ust li.warn::before{content:"!"}#upd .ust li.past::before{content:"·"}
#upd .ust li.err{color:var(--err)}#upd .ust li.err::before{content:"x";color:var(--err)}
#upd .ubar{height:14px;margin:20px 4px 8px;background:var(--bg);box-shadow:var(--sh4)}
#upd .ubar i{display:block;height:100%;width:0;background:repeating-linear-gradient(90deg,var(--acc) 0 8px,transparent 8px 12px);transition:width .5s steps(10)}
#upd .uerr{display:block;margin-top:14px;color:var(--err);font-size:8px;line-height:1.7;overflow-wrap:anywhere}
#upd .note{margin-top:16px}
#upd .wfoot .p{margin-left:auto}
#upd [hidden],#p-srv [hidden]{display:none!important}
#set{position:relative}
#set.upd::after,#t-lx.upd::after{content:"";position:absolute;top:-6px;right:-6px;width:8px;height:8px;background:var(--acc);box-shadow:0 0 0 2px var(--card);animation:blk 1.2s steps(1) infinite}
#dlg .fold>summary .fm.new{color:var(--acc)}
`;
const upd = document.createElement('dialog');
upd.id = 'upd'; upd.className = 'win ask'; upd.setAttribute('aria-labelledby', 'upd-h');
upd.innerHTML = `<div class="wbar"><span></span><b id="upd-h">Обновление</b><span></span></div>
<div class="ubody"><div class="uhead"><canvas aria-hidden="true"></canvas><p class="usay" id="upd-say" role="status" aria-live="polite"></p></div><div id="upd-m"></div></div>
<div class="wfoot"><button class="lnk" id="upd-no" type="button">Позже</button><button class="p" id="upd-ok" type="button">Обновить</button></div>`;
document.body.append(upd);
/* в окошке — сам Personal Computer из верхней панели (там же меняем ему настроение; при обновлении экран показывает «ОБНОВЛЕНИЕ %») */
const upc = upd.querySelector('canvas'); upc.width = 106; upc.height = 106;
let upT = 0;
function upDraw(t) {
  if (!upd.open) return;
  requestAnimationFrame(upDraw);
  if (t - upT < 33) return; upT = t;
  try { window.personalComputerRoom && personalComputerRoom.mirror(upc.getContext('2d'), upc.width, upc.height); } catch (e) {}
}

const UPH = {
  offer: ['Ура! Вышло обновление!', 'Ура, есть обновление! Обновимся?', 'Смотри, я научился новому! Обновим?', 'Свеженькая версия приехала!'],
  unknown: ['Не знаю, какая у меня версия… Обновимся до свежей?'],
  fresh: ['У меня самая свежая версия!', 'Обновлений нет — я и так новенький ^_^'],
  done: ['Готово! Я обновился ^_^', 'Ура! Я теперь новенький!', 'Обновился! Сейчас перезагружусь~'],
  fail: ['Ой… обновиться не получилось', 'Хнык… обновление не вышло'],
};
const upick = a => a[Math.random() * a.length | 0];
const plural = (n, a, b, c) => { const m = n % 10, h = n % 100; return n + ' ' + (m === 1 && h !== 11 ? a : m >= 2 && m <= 4 && (h < 12 || h > 14) ? b : c); };
const dday = s => { const d = s ? new Date(s) : null; return d && !isNaN(d) ? d.toLocaleDateString('ru-RU', { day: 'numeric', month: 'long' }) : ''; };
const ago = t => { const m = Math.round((Date.now() - t) / 60000); return m < 1 ? 'только что' : m < 60 ? m + ' мин назад' : m < 1440 ? Math.round(m / 60) + ' ч назад' : dday(t); };
const ver = (c, d) => (c && c.commit ? c.commit : 'неизвестно') + ((d || c && c.date) ? ' от ' + dday(d || c.date) : '');
/* доля готовности — по шагам установщика (он печатает их по порядку) */
const UPCT = [[/что нового/, 4], [/Устанавливаю Personal Computer/, 8], [/системные пакеты/, 12], [/Пакеты на месте/, 26], [/Node\.js/, 38], [/ttyd/, 46], [/Xray/, 49], [/Caddy/, 52],
  [/код Personal Computer/, 58], [/^Код:/, 68], [/Запускаю службы/, 76], [/Сервер Personal Computer работает/, 88], [/сертификат/, 92], [/HTTPS/, 96]];
const pct = steps => steps.reduce((p, s) => Math.max(p, ...UPCT.filter(([re]) => re.test(s.t)).map(x => x[1])), 3);
/* «Позже» — не напоминать об этой версии сутки */
const LATER = 'personalcomputer-upd-later';
const snoozed = c => { try { const v = JSON.parse(localStorage.getItem(LATER) || 'null'); return !!v && v.c === c && Date.now() < v.t; } catch (e) { return false; } };
const snooze = c => { try { localStorage.setItem(LATER, JSON.stringify({ c, t: Date.now() + 864e5 })); } catch (e) {} };

let updI = null, uMode = '', uSince = 0, uPoll = 0, uLastOk = 0, uLast = null, uOdd = 0, updAt = 0, build0 = null, reloadT = 0;
const uSay = (t, mood, ms) => { $('#upd-say').textContent = t; window.petSet && petSet(mood, t, ms || 0); };
function uBtns(no, ok) {
  const n = $('#upd-no'), o = $('#upd-ok');
  n.hidden = !no; o.hidden = !ok;
  if (no) { n.textContent = no[0]; n.onclick = no[1]; }
  if (ok) { o.textContent = ok[0]; o.onclick = ok[1]; o.disabled = !ok[1]; }
}
const unote = (m, t) => m.append(el('small', 'note', t));

/* предложение обновиться: что стоит, что нового */
function uOffer(i) {
  uMode = 'offer';
  const m = $('#upd-m'), ch = i.changes || [];
  m.innerHTML = '';
  m.append(el('p', 'uver', 'Сейчас: ' + ver(i.current, i.current && (i.current.date || i.current.installed)) + (i.latest && i.available !== false ? '\nНовая: ' + ver(i.latest) : '')));
  if (ch.length) {
    m.append(el('p', 'uhd', 'Что нового'));
    const ul = el('ul', 'uch');
    for (const c of ch.slice(0, 8)) ul.append(el('li', null, c.title));
    if (ch.length > 8 || i.more) ul.append(el('li', 'umore', i.more ? 'и ещё много всего…' : 'и ещё ' + plural(ch.length - 8, 'изменение', 'изменения', 'изменений')));
    m.append(ul);
  }
  const can = i.admin && i.ready && i.available !== false;
  if (!i.admin) unote(m, 'Обновить Personal Computer может администратор сервера.');
  else if (!i.ready) unote(m, 'Чтобы обновлять прямо отсюда, один раз выполни на сервере «sudo personalcomputer update» — эта команда поставит службу обновления. Дальше хватит кнопки.');
  else if (can) unote(m, 'Сервер перезапустится примерно на минуту. Переписка, настройки и файлы сохранятся' + (i.busy ? ', а начатые задачи продолжатся сами.' : '.'));
  uSay(i.available === false ? upick(UPH.fresh) : i.available ? upick(UPH.offer) : upick(UPH.unknown), i.available === false ? 'happy' : 'wow', 2500);
  uBtns([can ? 'Позже' : 'Закрыть', () => { if (can && i.latest) snooze(i.latest.commit); upd.close(); }], can ? ['Обновить', uGo] : null);
}
async function uGo() {
  $('#upd-ok').disabled = true;
  try { const i = await post('api/update'); updState(i); uSince = i.status.since || i.status.started || 0; uOdd = 0; uRun(i.status); uTick(); }
  catch (e) { uFail({ error: e.message, steps: [] }); }
}
/* ход обновления; down — сервер не отвечает (перезапускается) */
function uRun(st, down) {
  uMode = 'run'; uLast = st;
  const m = $('#upd-m');
  if (!m.querySelector('.ust')) m.innerHTML = '<div class="ubar"><i></i></div><ul class="ust"></ul>';
  const steps = st.steps || [], last = steps.filter(s => s.k === 'run' || s.k === 'ok').at(-1);
  const up = st.state === 'queued' ? 3 : pct(steps);
  m.querySelector('.ubar i').style.width = up + '%';
  try { window.personalComputerRoom && personalComputerRoom.update(up); } catch (x) {} /* экран компьютера в шапке: «ОБНОВЛЕНИЕ n%» */
  const ul = m.querySelector('.ust'); ul.innerHTML = '';
  /* «🐾 делаю…» мигает, только пока это последний шаг; пройденные — точкой */
  steps.slice(-6).forEach((s, k, a) => ul.append(el('li', s.k === 'run' && (k < a.length - 1 || st.state !== 'running') ? 'past' : s.k, s.t)));
  m.querySelector('.note')?.remove();
  const stuck = st.state === 'queued' && Date.now() - st.since > 60e3;
  if (stuck) unote(m, 'Служба обновления на сервере пока не отвечает. Проверь её: «systemctl status personalcomputer-update.path» (на Alpine — «rc-service personalcomputer-updater status»). Обновить можно и командой «sudo personalcomputer update».');
  uSay(down ? 'Сервер перезапускается… сейчас вернусь!' : st.state === 'queued' ? 'Передаю просьбу серверу…' : last ? last.t : 'Обновляюсь…', 'work');
  uBtns(stuck ? ['Отменить', async () => { try { updState(await api('api/update', { method: 'DELETE' })); clearTimeout(uPoll); uMode = ''; upd.close(); } catch (e) {} }] : ['Скрыть', () => upd.close()], ['Обновляю…', null]);
}
function uTick() {
  clearTimeout(uPoll);
  uPoll = setTimeout(async () => {
    let i = null;
    try { i = await api('api/update'); uLastOk = Date.now(); }
    catch (e) { if (e.status === 401) { uMode = ''; upd.close(); return check(); } }
    if (!i) {
      if (Date.now() - uLastOk > 10 * 60e3) return uFail({ error: 'Сервер не отвечает уже 10 минут. Загляни на сервер: «personalcomputer status» и «personalcomputer logs».', steps: uLast ? uLast.steps : [] });
      if (uMode === 'run' && upd.open) uRun(uLast || { state: 'running', steps: [] }, true);
      return uTick();
    }
    updState(i);
    const st = i.status, ours = st.started && st.started + 2000 >= uSince;
    if (st.state === 'done' && ours) return uDone(st);
    if (st.state === 'failed' && ours) return uFail(st);
    /* ни нашего запроса, ни нашего обновления: дадим службе 15 секунд — вдруг она как раз забирает запрос */
    if (st.state === 'idle' || !ours && st.state !== 'queued') {
      if (!uOdd) uOdd = Date.now();
      else if (Date.now() - uOdd > 15e3) return uFail({ error: 'Запрос на обновление пропал — попробуй ещё раз.', steps: [] });
      return uTick();
    }
    uOdd = 0;
    if (upd.open) uRun(st);
    uTick();
  }, 1500);
}
function uDone(st) {
  uMode = 'done';
  /* страница уже с новой версией (перезагрузилась, пока сервер доделывал) — перезагружать незачем */
  const fresh = !!(build0 && st.to && build0 === st.to);
  if (!upd.open) { if (!fresh) reloadSoon(); return; }
  uRun(st); uMode = 'done';
  $('#upd-m .ubar i').style.width = '100%';
  uSay(fresh ? UPH.done[0] : upick(UPH.done), 'love', 3000);
  if (fresh) { uBtns(null, ['Отлично', () => upd.close()]); uMode = ''; return; }
  uBtns(null, ['Перезагрузить', () => location.reload()]);
  setTimeout(() => location.reload(), 2500);
}
function uFail(st) {
  uMode = 'fail'; clearTimeout(uPoll);
  if (!upd.open) { upd.showModal(); requestAnimationFrame(upDraw); }
  const m = $('#upd-m'); m.innerHTML = '';
  m.append(el('small', 'uerr', st.error || 'Обновление не удалось'));
  if (st.steps && st.steps.length) { const ul = el('ul', 'ust'); for (const s of st.steps.slice(-6)) ul.append(el('li', s.k === 'run' ? 'past' : s.k, s.t)); m.append(ul); }
  unote(m, 'Повторять не страшно: установщик сохраняет данные и настройки, а Personal Computer работает дальше.');
  uSay(upick(UPH.fail), 'sad', 6000);
  uBtns(['Закрыть', () => upd.close()], updI && updI.admin && updI.ready ? ['Повторить', uGo] : null);
}
function updOpen(i) {
  const st = i.status;
  if (!upd.open) { upd.showModal(); requestAnimationFrame(upDraw); }
  if (i.admin && (st.state === 'running' || st.state === 'queued')) { if (uMode !== 'run') { uSince = st.since || st.started || 0; uOdd = 0; } uRun(st); uTick(); }
  else uOffer(i);
}
upd.addEventListener('close', () => { if (uMode !== 'run' && window.petSet) petSet('idle'); });

/* сервер обновился, пока страница была открыта: перезагружаемся, как только это никому не помешает */
function reloadSoon() {
  if (reloadT) return;
  window.petSet && petSet('wow', 'Я обновился! Сейчас перезагружусь~', 3000);
  const go = () => { if (!$('#inp').value.trim() && !document.querySelector('dialog[open]')) location.reload(); else reloadT = setTimeout(go, 3000); };
  reloadT = setTimeout(go, 2000);
}
function seenBuild(b) {
  if (!b) return;
  if (build0 && b !== build0 && uMode !== 'run' && uMode !== 'done') reloadSoon();
  build0 = build0 || b;
}

/* настройки → Сервер → «Обновления» */
const fUpd = fold('upd', 'Обновления');
fUpd.body.innerHTML = `<span class="tgs" id="s-upd">…</span>
<div class="row2"><button class="pbtn" type="button" id="s-updc"><span>Проверить</span></button><button class="pbtn" type="button" id="s-updgo" hidden><span>Обновить</span></button></div>
<small class="note" id="s-updn"></small>`;
pane.append(fUpd);
function updState(i) {
  if (!i || !i.status) return;
  updI = i;
  const st = i.status, on = !!(i.admin && i.available);
  $('#set').classList.toggle('upd', on); lxTab.classList.toggle('upd', on);
  const busy = st.state === 'running' || st.state === 'queued';
  const lines = [i.known ? 'Версия ' + ver(i.current, i.current.date || i.current.installed) : 'Версия неизвестна'];
  if (busy) lines.push('Идёт обновление…');
  else if (i.available) lines.push('Есть новая: ' + ver(i.latest));
  else if (i.available === false) lines.push('Последняя версия ✓');
  if (i.error) lines.push('Не проверить: ' + i.error);
  $('#s-upd').textContent = lines.join('\n'); $('#s-upd').style.whiteSpace = 'pre-line';
  $('#s-updgo').hidden = !(i.admin && i.ready && (busy || i.available || (i.available === null && i.latest)));
  $('#s-updgo span').textContent = busy ? 'Показать ход' : 'Обновить';
  $('#s-updn').textContent = [
    !i.known ? 'Personal Computer установлен без сведений о сборке — после первого обновления версия будет видна.' : '',
    i.available && i.changes.length ? 'В новой версии ' + plural(i.changes.length, 'изменение', 'изменения', 'изменений') + (i.more ? ' и больше' : '') + ' — список откроется по кнопке «Обновить».' : '',
    i.checked ? 'Проверено ' + ago(i.checked) + '.' : i.known && !i.error ? 'Ещё не проверял.' : '',
    !i.admin ? 'Обновляет администратор сервера.' : !i.ready ? 'Чтобы обновлять из браузера, один раз выполни на сервере «sudo personalcomputer update» — она поставит службу обновления.' : 'Personal Computer сам проверяет GitHub раз в 6 часов и предложит обновиться. Откуда берётся код: ' + (i.repo || '?') + (i.ref && i.ref !== 'HEAD' ? ' (ветка ' + i.ref + ')' : '') + '.',
  ].filter(Boolean).join('\n');
  foldMeta(fUpd, busy ? 'обновляется…' : i.available ? 'есть новая' : i.available === false ? 'последняя' : i.error ? 'не проверить' : i.current && i.current.commit || '', !busy && !i.available && !!i.error);
  fUpd.querySelector(':scope>summary>.fm').classList.toggle('new', !!(busy || i.available));
}
$('#s-updc').onclick = async () => {
  const b = $('#s-updc'); b.disabled = true; $('#s-upd').textContent = 'Смотрю на GitHub…';
  try {
    const i = await post('api/update/check'); updAt = Date.now(); updState(i);
    if (i.admin && (i.available || i.status.state === 'running' || i.status.state === 'queued')) updOpen(i);
    else if (i.available === false && window.petSet) petSet('happy', upick(UPH.fresh), 3000);
  } catch (e) { $('#s-upd').textContent = 'Не получилось: ' + e.message; }
  finally { b.disabled = false; }
};
$('#s-updgo').onclick = () => updI && updOpen(updI);

/* ---------- настройки → Сервер → «Доступ агента» ----------
   Обычный пользователь personalcomputer-agent или полный root (sudo без пароля). Переключает root-служба personalcomputer-access:
   сервер кладёт запрос, служба правит sudoers и изоляцию, перезапускает исполнитель и терминал.
   Включить — только администратор и только с паролем; выключить — одной кнопкой. */
const fAcc = fold('acc', 'Доступ агента');
fAcc.body.innerHTML = `<span class="tgs" id="s-acc">…</span>
<div class="row2"><button class="pbtn" type="button" id="s-accgo" hidden><span></span></button><button class="pbtn" type="button" id="s-acccn" hidden><span>Отменить</span></button></div>
<small class="note" id="s-accn"></small>`;
pane.append(fAcc);
css.textContent += `#p-srv #s-acc{white-space:pre-line}#p-srv #s-acc b{color:var(--acc);font-weight:normal}#p-srv #s-acc .bad{color:var(--err)}
#dlg .fold>summary .fm.root{color:var(--acc)}`;
let accI = null, accPoll = 0, accWait = 0;
const accBusy = i => !!i && (i.status.state === 'queued' || i.status.state === 'running');
/* ask с переносами строк (в тексте предупреждения — абзацы) */
const askML = async (title, text, val, ok) => { const t = $('#ask-t'); t.style.whiteSpace = 'pre-line'; try { return await ask(title, text, val, ok); } finally { t.style.whiteSpace = ''; } };
function accState(i) {
  if (!i || !i.status) return;
  accI = i;
  const st = i.status, busy = accBusy(i), box = $('#s-acc');
  box.innerHTML = '';
  const line = (t, cls) => { if (box.childNodes.length) box.append('\n'); box.append(cls ? el('span', cls, t) : t); };
  if (busy) line(st.want === 'on' ? 'Даю агенту root… Исполнитель команд и терминал перезапускаются.' : st.want === 'off' ? 'Забираю root… Исполнитель команд и терминал перезапускаются.' : 'Переключаю доступ…');
  else if (i.root) {
    box.append(el('b', null, 'Полный доступ: root'));
    if (i.mode === 'off') line('sudo настроен на сервере вручную');
  } else {
    line('Обычный пользователь');
    if (i.mode === 'on') line('Root включён, но sudo у агента сейчас не работает. Включи ещё раз или выполни на сервере: sudo personalcomputer root on', 'bad');
  }
  if (!busy && st.state === 'failed') line('Не получилось: ' + (st.error || 'ошибка'), 'bad');
  if (!busy && st.note) line('! ' + st.note);
  const can = i.admin && i.ready;
  const b = $('#s-accgo');
  b.hidden = !can || busy; b.firstChild.textContent = i.root ? 'Забрать root' : 'Дать полный root';
  $('#s-acccn').hidden = !(i.admin && st.state === 'queued' && Date.now() - st.since > 30e3);
  $('#s-accn').textContent = !i.admin ? 'Доступ агента меняет администратор сервера.'
    : !i.ready ? 'Переключатель заработает после «sudo personalcomputer update» на сервере. Сразу — командой там же: sudo personalcomputer root ' + (i.root ? 'off' : 'on') + '.'
    : st.state === 'queued' && Date.now() - st.since > 30e3 ? 'Служба на сервере пока не взяла запрос. Проверь её: «systemctl status personalcomputer-access.path» (на Alpine — «rc-service personalcomputer-updater status») или переключи командой: sudo personalcomputer root ' + (st.want || 'on') + '.'
    : i.root ? 'Root — sudo без пароля: агент ставит пакеты, настраивает службы, правит /etc.' + (i.mode === 'off' ? ' Права дал не Personal Computer: sudo для ' + i.user + ' настроен на сервере вручную.' : '') + '\nВ терминале: sudo -i — root-оболочка.\nЗабрать root можно в любой момент; то, что агент уже поменял в системе, останется как есть.'
    : 'Сейчас агент — обычный пользователь ' + i.user + ': без root, только свои папки и то, что разрешено всем.\nПолный доступ — как у администратора сервера: sudo без пароля, системные пакеты, службы, файлы в /etc. Включается с паролем от Personal Computer.';
  foldMeta(fAcc, busy ? 'переключается…' : i.root ? 'root' : 'без root', !busy && st.state === 'failed');
  fAcc.querySelector(':scope>summary>.fm').classList.toggle('root', !busy && !!i.root);
}
/* ждём, пока служба переключит доступ (исполнитель в это время перезапускается — сервер может пару секунд не знать, есть ли root) */
function accTick() {
  clearTimeout(accPoll);
  accPoll = setTimeout(async () => {
    let i = null;
    try { i = await api('api/access'); } catch (e) { if (e.status === 401) return check(); }
    if (i) {
      const was = accI && accI.root;
      accState(i);
      if (accBusy(i)) return accTick();
      if (i.status.state === 'failed') { window.petSet && petSet('sad', 'Не вышло переключить доступ…', 4000); return; }
      /* сразу после перезапуска исполнитель мог ещё не ответить — переспросим пару раз */
      if (accWait && i.root !== (accWait > 0) && Date.now() - Math.abs(accWait) < 20e3) return accTick();
      if (accWait) window.petSet && petSet(i.root ? 'love' : 'happy', i.root ? 'Теперь у меня root! Буду бережным ^_^' : 'Root отдал — я снова обычный пользователь', 3500);
      accWait = 0;
      if (was !== i.root) refreshPane();
      return;
    }
    accTick();
  }, 1500);
}
async function accSet(on) {
  const b = $('#s-accgo');
  if (on) {
    const n = accI ? accI.users : 1;
    const ok = await askML('Полный доступ', 'Агент получит root на этом сервере: sudo без пароля, системные пакеты и службы, любые файлы.'
      + '\n\nЧем это опасно:'
      + '\n· root получат все пользователи Personal Computer' + (n > 1 ? ' (их ' + n + ')' : '') + ' — агент и терминал у всех общие;'
      + '\n· инструкция, спрятанная на сайте или в файле, который прочтёт агент, сможет управлять всем сервером;'
      + '\n· агенту станут доступны ключи API и пароли Personal Computer.'
      + '\n\nИсполнитель команд и терминал перезапустятся' + (accI && accI.busy ? ': идущие команды оборвутся, агент продолжит сам.' : '.'), null, 'Дальше');
    if (!ok) return;
    const pw = await pwAsk('Полный доступ', 'Подтверди паролем от Personal Computer');
    if (pw == null) return;
    b.disabled = true;
    try { accState(await post('api/access', { root: true, password: pw })); accWait = Date.now(); accTick(); }
    catch (e) { await ask('Полный доступ', 'Не получилось: ' + e.message, null, 'OK'); }
    finally { b.disabled = false; }
  } else {
    if (!await askML('Забрать root', 'Агент снова станет обычным пользователем ' + (accI ? accI.user : 'personalcomputer-agent') + '.\n\nИсполнитель команд и терминал перезапустятся. То, что агент уже поменял в системе с root, останется как есть.', null, 'Забрать')) return;
    b.disabled = true;
    try { accState(await post('api/access', { root: false })); accWait = -Date.now(); accTick(); }
    catch (e) { await ask('Забрать root', 'Не получилось: ' + e.message, null, 'OK'); }
    finally { b.disabled = false; }
  }
}
$('#s-accgo').onclick = () => accI && accSet(!accI.root);
$('#s-acccn').onclick = async () => { try { accState(await api('api/access', { method: 'DELETE' })); accWait = 0; clearTimeout(accPoll); } catch (e) { $('#s-accn').textContent = e.message; } };

/* ---------- настройки → Сервер → «Прокси» ----------
   Ключ vless/vmess/trojan/ss/hysteria2, socks5/http или ссылка на подписку. Через прокси идёт то, что сервер отправляет
   в интернет: модель, поиск и MCP, Telegram, команды агента и терминал, проверка обновлений (что именно — выбирается ниже).
   Ключи хранятся на сервере и сюда не возвращаются: видно только имя, протокол и адрес. Менять может администратор. */
const fPx = fold('px', 'Прокси');
fTg.after(fPx);
css.textContent += `
#p-srv #s-px{white-space:pre-line}#p-srv #s-px b{color:var(--acc);font-weight:normal}#p-srv #s-px .bad{color:var(--err)}
#p-srv .pxl{display:flex;flex-direction:column;gap:8px;margin:16px 2px 0}
#p-srv .pxg{display:flex;flex-wrap:wrap;align-items:center;gap:6px 10px;margin:10px 2px 0;color:var(--mut);font:7px/1.7 var(--pf)}
#p-srv .pxg b{color:var(--fg);font-weight:normal}#p-srv .pxg .bad{color:var(--err)}#p-srv .pxg .pbtn{margin:2px}
#p-srv .pxr{position:relative;display:flex;align-items:center;gap:12px;width:100%;margin:0;padding:10px 6px 10px 12px;background:var(--bg);color:var(--fg);text-align:left;box-shadow:var(--sh2);cursor:pointer;transition:background-color .15s}
#p-srv .pxr::before{content:"";flex:none;width:10px;height:10px;background:var(--bg);box-shadow:var(--sh2)}
#p-srv .pxr[aria-checked=true]::before{background:var(--acc)}
#p-srv .pxr[aria-checked=true] .pxn{color:var(--acc)}
#p-srv .pxr[aria-disabled=true]{cursor:default}
@media(hover:hover){#p-srv .pxr:not([aria-disabled=true]):hover{background:color-mix(in srgb,var(--acc) 7%,var(--bg))}}
#p-srv .pxr:focus-visible{outline:none;box-shadow:var(--sh2),0 0 0 4px color-mix(in srgb,var(--acc) 35%,transparent)}
#p-srv .pxm{flex:1;min-width:0;display:flex;flex-direction:column;gap:6px}
#p-srv .pxn{font:8px/1.5 var(--pf);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
#p-srv .pxd{font:7px/1.6 var(--pf);color:var(--mut);overflow-wrap:anywhere}
#p-srv .pxd.ok{color:var(--ok)}#p-srv .pxd.bad{color:var(--err)}
#p-srv .pxx{flex:none;display:flex;padding:9px;color:var(--mut)}#p-srv .pxx:hover,#p-srv .pxx:focus-visible{color:var(--err)}
#p-srv .pxx .pi{--ico:var(--j-trash);width:14px;height:14px}
#p-srv .pxe{margin:14px 2px 0;color:var(--mut);font:7px/1.7 var(--pf)}
#p-srv .xmsg{display:block;margin:12px 4px 0;font-size:9px;line-height:1.7;color:var(--err);white-space:pre-line;overflow-wrap:anywhere}#p-srv .xmsg:empty{display:none}#p-srv .xmsg[data-s=ok]{color:var(--ok)}#p-srv .xmsg[data-s=wait]{color:var(--mut)}
#dlg .fold[data-k=px]>summary::before{content:"";flex:none;width:20px;height:20px;background:var(--acc);-webkit-mask:var(--j-globe) center/contain no-repeat;mask:var(--j-globe) center/contain no-repeat}
#dlg .fold>summary .fm.pxon{color:var(--acc)}
`;
const PX_USE = [
  ['model', 'Модель', 'Запросы к API модели'],
  ['mcp', 'Поиск и MCP-серверы', 'Поиск в интернете, внешние инструменты, установка навыков по ссылке'],
  ['tg', 'Telegram', 'Бот: команды и уведомления'],
  ['agent', 'Команды агента и терминал', 'HTTP_PROXY и HTTPS_PROXY для curl, pip, npm, git… В терминале — в новых окнах'],
  ['upd', 'Проверка обновлений', 'Запросы к GitHub'],
];
let pxI = null, pxMsgT = ['', ''], pxDraft = '';
const fmtB = n => n >= 2 ** 40 ? (n / 2 ** 40).toFixed(1) + ' ТБ' : n >= 2 ** 30 ? (n / 2 ** 30).toFixed(1) + ' ГБ' : Math.round(n / 2 ** 20) + ' МБ';
const pxRes = t => !t ? '' : t.ok ? '✓ выход ' + (t.loc ? t.loc + ' · ' : '') + t.ip + ' · ' + t.ms + ' мс' : '✗ ' + t.err;
function pxSay(t, s) { pxMsgT = [t || '', s || '']; const m = $('#s-pxm'); if (!m) return; m.textContent = pxMsgT[0]; if (pxMsgT[1]) m.dataset.s = pxMsgT[1]; else delete m.dataset.s; }
/* итог проверки — по-человечески: куда выходим, чем это отличается от сервера, отвечает ли модель */
function pxTold(r) {
  if (!r.ok) return 'Не работает: ' + r.err;
  const a = ['Работает: выход ' + (r.loc ? r.loc + ' · ' : '') + r.ip + ' · ' + r.ms + ' мс'];
  if (r.direct) a.push(r.direct.ip === r.ip ? 'Осторожно: адрес тот же, что у сервера без прокси (' + r.direct.ip + ')' : 'Без прокси сервер выходит как ' + (r.direct.loc ? r.direct.loc + ' · ' : '') + r.direct.ip);
  const m = r.model;
  if (m) a.push(m.err ? 'Модель (' + m.host + ') через прокси не отвечает: ' + m.err
    : m.region ? 'Модель (' + m.host + ') не работает в стране выхода — выбери сервер в другой стране'
    : m.status === 401 || m.status === 403 ? 'Модель (' + m.host + ') отвечает, но не принимает ключ API (HTTP ' + m.status + ') — проверь его на вкладке «Модель»'
    : 'Модель (' + m.host + ') отвечает: HTTP ' + m.status + ' · ' + m.ms + ' мс');
  return a.join('\n');
}
function pxSw(title, sub, on, fn) {
  const l = el('label', 'sw'), s = el('span', null, title), i = el('input');
  if (sub) s.append(el('small', null, sub));
  i.type = 'checkbox'; i.setAttribute('role', 'switch'); i.checked = on;
  i.onchange = async () => { i.disabled = true; try { await fn(i.checked); } catch (e) { i.checked = !i.checked; pxSay(e.message); } finally { i.disabled = false; } };
  l.append(s, i); return l;
}
const pxBtn = (txt, fn, cls = 'pbtn') => { const b = el('button', cls); b.type = 'button'; b.append(el('span', null, txt)); b.onclick = async () => { b.disabled = true; try { await fn(b); } catch (e) { pxSay(e.message); } finally { b.disabled = false; } }; return b; };

async function pxLoad() { try { pxRender(await api('api/proxy')); } catch (e) { if (e.status === 401) check(); } }
async function pxPut(body, quiet) {
  const i = await api('api/proxy', { method: 'PUT', json: body });
  pxRender(i);
  /* включили или сменили сервер — сразу видно, куда теперь выходим */
  if (!quiet && i.on && (body.on || body.active)) await pxRun();
  return i;
}
async function pxRun(id) {
  pxSay('Проверяю: подключаюсь через прокси и узнаю адрес выхода…', 'wait');
  try {
    const r = await post('api/proxy/test', id ? { id } : {});
    pxRender(r.state); pxSay(pxTold(r.result), r.result.ok && !(r.result.model && (r.result.model.err || r.result.model.region)) ? 'ok' : '');
    if (window.petSet) petSet(r.result.ok ? 'happy' : 'sad', r.result.ok ? 'Прокси работает' + (r.result.loc ? ': выхожу из ' + r.result.loc : '') + ' ^_^' : 'Прокси не отвечает…', 3000);
  } catch (e) { pxSay(e.message); }
}

function pxRender(i) {
  if (!i || !i.status) return;
  pxI = i;
  const b = fPx.body, draft = $('#s-pxk') ? $('#s-pxk').value : pxDraft, by = $('#s-pxby') ? $('#s-pxby').value : null;
  const st = i.status, act = i.servers.find(s => s.id === i.active) || null, adm = i.admin, y = $('#dlg .sbody').scrollTop;
  b.innerHTML = '';
  /* что сейчас */
  const box = el('span', 'tgs'); box.id = 's-px';
  const line = (t, cls) => { if (box.childNodes.length) box.append('\n'); box.append(cls ? el('span', cls, t) : t); };
  const why = ['Прокси — чтобы сервер выходил в интернет через другой адрес или страну: модель, поиск, Telegram, команды агента.'];
  if (!i.on) { line(i.servers.length ? 'Выключен' + (act ? ' · выбран «' + act.name + '»' : '') : 'Не настроен'); why.push(i.servers.length ? 'Сейчас сервер ходит в интернет напрямую.' : 'Как включить: вставь ключ vless://, vmess://, trojan://, ss://, hysteria2://, socks5:// или ссылку на подписку, нажми «Добавить» и включи «Через прокси».'); }
  else if (st.state === 'starting') line('Запускаю прокси…');
  else if (st.state === 'ok' && act) { box.append('Работает: '); box.append(el('b', null, '«' + act.name + '»')); if (st.mode === 'direct') why.push('«' + act.name + '» работает без Xray, напрямую из сервера.'); if (act.test) line(pxRes(act.test), act.test.ok ? null : 'bad'); }
  else { line('Не работает: ' + (st.err || 'ошибка'), 'bad'); why.push('Пока прокси не заработает, запросы через него не уходят никуда — в том числе напрямую. Выбери другой сервер или выключи прокси.'); }
  if (!i.core) { line('Нет ядра Xray', 'bad'); why.push('Ядра Xray на сервере нет: без него работают только socks5:// и http://. Обнови Personal Computer — установщик поставит Xray.'); }
  b.append(box);
  if (adm) b.append(pxSw('Через прокси', 'Запросы сервера идут через выбранный ниже сервер. Что именно — в «Что идёт через прокси».', i.on, v => pxPut({ on: v })));
  /* серверы: свои, потом по подпискам */
  if (i.servers.length) {
    const lst = el('div', 'pxl'); lst.setAttribute('role', 'radiogroup'); lst.setAttribute('aria-label', 'Серверы прокси');
    const row = s => {
      const r = el('div', 'pxr'), m = el('span', 'pxm');
      r.setAttribute('role', 'radio'); r.setAttribute('aria-checked', String(s.id === i.active)); r.tabIndex = s.id === i.active || !act ? 0 : -1;
      if (!adm) r.setAttribute('aria-disabled', 'true');
      m.append(el('span', 'pxn', s.name), el('span', 'pxd', s.desc + ' · ' + (s.host.includes(':') ? '[' + s.host + ']' : s.host) + ':' + s.port + (s.pinned ? ' · сертификат закреплён' : '') + (s.xray && !i.core ? ' · нужен Xray' : '')));
      if (s.test) m.append(el('span', 'pxd ' + (s.test.ok ? 'ok' : 'bad'), pxRes(s.test)));
      r.append(m);
      const pick = async () => { if (!adm || s.id === i.active) return; pxSay('Переключаю на «' + s.name + '»…', 'wait'); try { await pxPut({ active: s.id }); if (!pxI.on) pxSay('Выбран «' + s.name + '». Включи прокси, когда будешь готов.', 'ok'); } catch (e) { pxSay(e.message); } };
      r.onclick = e => { if (!e.target.closest('.pxx')) pick(); };
      r.onkeydown = e => {
        if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); pick(); return; }
        const d = e.key === 'ArrowDown' || e.key === 'ArrowRight' ? 1 : e.key === 'ArrowUp' || e.key === 'ArrowLeft' ? -1 : 0; if (!d) return;
        e.preventDefault(); const all = [...lst.querySelectorAll('.pxr')], n = all[(all.indexOf(r) + d + all.length) % all.length]; n.focus();
      };
      if (adm && !s.sub) {
        const x = el('button', 'pxx'); x.type = 'button'; x.title = 'Удалить «' + s.name + '»'; x.setAttribute('aria-label', x.title); x.append(el('i', 'pi'));
        x.onclick = async () => {
          if (!await ask('Прокси', 'Удалить «' + s.name + '»?' + (s.id === i.active && i.on ? ' Сейчас сервер работает через него — прокси переключится на следующий из списка или выключится.' : ''), null, 'Удалить')) return;
          try { pxRender((await api('api/proxy/servers/' + s.id, { method: 'DELETE' })).state); pxSay(''); } catch (e) { pxSay(e.message); }
        };
        r.append(x);
      }
      return r;
    };
    for (const s of i.servers.filter(s => !s.sub)) lst.append(row(s));
    for (const sb of i.subs) {
      const g = el('div', 'pxg'), inf = sb.info || {};
      g.append(el('b', null, 'Подписка «' + sb.name + '»'), (sb.n || 0) + ' · обновлена ' + (sb.t ? ago(sb.t) : '—'));
      if (inf.total) g.append(' · трафик ' + fmtB(inf.used || 0) + ' из ' + fmtB(inf.total));
      if (inf.expire) g.append(' · до ' + dday(inf.expire * 1000));
      if (sb.err) g.append(el('span', 'bad', ' · ' + sb.err));
      if (adm) {
        g.append(pxBtn('Обновить', async () => { pxSay('Обновляю подписку…', 'wait'); const r = await post('api/proxy/subs/' + sb.id); pxRender(r.state); pxSay('Подписка обновлена: серверов ' + r.n + (r.errors && r.errors.length ? '. Не подошли: ' + r.errors.slice(0, 3).join('; ') : ''), 'ok'); }, 'pbtn sm'));
        g.append(pxBtn('Удалить', async () => { if (!await ask('Прокси', 'Удалить подписку «' + sb.name + '» вместе с её серверами?', null, 'Удалить')) return; pxRender((await api('api/proxy/subs/' + sb.id, { method: 'DELETE' })).state); pxSay(''); }, 'pbtn sm'));
      }
      lst.append(g);
      for (const s of i.servers.filter(s => s.sub === sb.id)) lst.append(row(s));
    }
    b.append(lst);
  }
  if (adm) {
    const f = el('label', 'f', 'Добавить сервер'), t = el('textarea');
    t.id = 's-pxk'; t.rows = 3; t.spellcheck = false; t.autocomplete = 'off'; t.setAttribute('autocapitalize', 'off'); t.value = draft;
    t.placeholder = 'vless://…  vmess://…  trojan://…  ss://…  hysteria2://…  socks5://…  или https://… (подписка)';
    t.oninput = () => { pxDraft = t.value; };
    f.append(t); b.append(f, el('small', 'hint', 'Ключ одного сервера (vless://, vmess://, trojan://, ss://, hysteria2://, socks5://, http://) или ссылка на подписку https://… — тогда добавятся все её серверы. Можно несколько ключей, по одному в строке.'));
    const rw = el('div', 'row2');
    rw.append(pxBtn('Добавить', async () => {
      const v = t.value.trim(); if (!v) { pxSay('Вставь ключ или ссылку на подписку'); t.focus(); return; }
      pxSay(/^https?:\/\/\S+\/\S/.test(v) ? 'Скачиваю подписку…' : 'Проверяю ключ…', 'wait');
      const r = await post('api/proxy/add', { text: v });
      t.value = pxDraft = '';
      pxRender(r.state);
      const sel = r.state.servers.find(s => s.id === r.state.active);
      pxSay((r.sub ? 'Подписка добавлена: серверов ' + r.added : r.added ? 'Добавлено: ' + plural(r.added, 'сервер', 'сервера', 'серверов') : 'Такой ключ уже есть') + (sel && r.ids.includes(sel.id) ? ' · выбран «' + sel.name + '»' : '') + '.'
        + (r.errors.length ? '\nНе подошли: ' + r.errors.slice(0, 3).join('; ') + (r.errors.length > 3 ? ' и ещё ' + (r.errors.length - 3) : '') : '')
        + (r.selErr ? '\nНе переключил: ' + r.selErr : '')
        + (!r.state.on && !r.selErr ? '\nВключи «Через прокси», когда будешь готов.' : ''), r.selErr ? '' : 'ok');
      if (r.state.on && sel && r.ids.includes(sel.id) && !r.selErr) await pxRun();
    }));
    const tb = pxBtn('Проверить', () => pxRun()); tb.hidden = !act; rw.append(tb);
    b.append(rw);
  }
  const msg = el('small', 'xmsg'); msg.id = 's-pxm'; msg.setAttribute('role', 'status'); b.append(msg); pxSay(...pxMsgT);
  if (adm) {
    const U = fold('px:use', 'Что идёт через прокси', PX_USE.filter(([k]) => i.use[k]).length + ' из ' + PX_USE.length);
    for (const [k, title, sub] of PX_USE) U.body.append(pxSw(title, sub, !!i.use[k], v => pxPut({ use: { [k]: v } }, true)));
    const bf = el('label', 'f', 'Без прокси'), bt = el('textarea');
    bt.id = 's-pxby'; bt.rows = 2; bt.spellcheck = false; bt.setAttribute('autocapitalize', 'off'); bt.value = by ?? i.bypass; bt.placeholder = 'example.com, *.corp.lan, 203.0.113.0/24';
    bf.append(bt); U.body.append(bf, el('small', 'hint', 'Домены и адреса, которые всегда идут напрямую: через запятую или с новой строки. Локальные адреса — localhost, 127.x, 10.x, 172.16–31.x, 192.168.x, *.local и имена без точки (свой Ollama, LM Studio) — идут напрямую и без этого списка.'));
    U.body.append(pxBtn('Сохранить исключения', async () => { await pxPut({ bypass: bt.value }, true); pxSay('Исключения сохранены', 'ok'); }, 'pbtn xgo'));
    b.append(U);
  }
  why.push(adm ? 'Ключи и подписки хранятся на сервере и в браузер не возвращаются. Подписки обновляются сами раз в 12 часов.' : 'Прокси настраивает администратор сервера.');
  b.append(el('small', 'note', why.join('\n')));
  foldMeta(fPx, !i.on ? 'выкл.' : st.state === 'starting' ? 'запуск…' : st.state === 'ok' ? ((act && act.test && act.test.ok && act.test.loc ? act.test.loc + ' · ' : '') + (act ? act.desc.split(' · ')[0] : '')) : st.state === 'nocore' ? 'нет Xray' : 'не работает', i.on && st.state !== 'ok' && st.state !== 'starting');
  fPx.querySelector(':scope>summary>.fm').classList.toggle('pxon', i.on && st.state === 'ok');
  $('#dlg .sbody').scrollTop = y;
  /* запускается — заглянем ещё раз */
  if (i.on && st.state === 'starting') setTimeout(() => { if ($('#dlg').open) pxLoad(); }, 1500);
}

/* ---------- настройки → Сервер → «API для других проектов» ----------
   OpenAI-совместимый адрес /v1 и ключи sk-pc-…: любая программа, которая умеет OpenAI API (SDK openai, LangChain,
   Open WebUI, Cursor, n8n…), получает все провайдеры пользователя. Модель — «провайдер/модель» (список — GET /v1/models).
   Ключ показывается один раз, при создании; на сервере хранится только его хеш */
const fApi = fold('api', 'API для программ');
fTg.after(fApi);
css.textContent += `
#dlg .fold[data-k=api]>summary::before{content:"";flex:none;width:20px;height:20px;background:var(--acc);-webkit-mask:var(--j-key) center/contain no-repeat;mask:var(--j-key) center/contain no-repeat}
#p-srv .akm{font:12px/1.5 ui-monospace,Menlo,Consolas,"Courier New",monospace;letter-spacing:0;text-transform:none;overflow-wrap:anywhere;user-select:all}
#p-srv .ake{display:flex;align-items:center;gap:10px;margin:14px 2px 0;padding:10px 12px;background:var(--bg);box-shadow:var(--sh2)}
#p-srv .ake .akm{flex:1;min-width:0;color:var(--acc)}
#p-srv .ake .pbtn{flex:none;margin:0}
#p-srv .aknew{margin:16px 2px 0;padding:12px;background:color-mix(in srgb,var(--ok) 9%,var(--bg));box-shadow:var(--sh2)}
#p-srv .aknew b{display:block;font:8px/1.7 var(--pf);color:var(--ok);font-weight:normal}
#p-srv .aknew .ake{margin:10px 0 0}
#p-srv .akd{display:block;margin:10px 2px 0;font:7px/1.8 var(--pf);color:var(--mut);overflow-wrap:anywhere}
#p-srv .akd.bad{color:var(--err)}#p-srv .akd.ok{color:var(--ok)}
#p-srv .akp{display:flex;flex-wrap:wrap;gap:6px;margin-top:8px;text-transform:none}
#p-srv .akp label{display:flex;align-items:center;gap:6px;padding:6px 8px;background:var(--bg);box-shadow:var(--sh2);font:7px/1.4 var(--pf);color:var(--fg);cursor:pointer}
#p-srv .akp label.off{color:var(--mut)}
#p-srv .akp input{margin:0}
#p-srv .akc{position:relative;margin:10px 0 0}
#p-srv .akc pre{margin:0;padding:10px 12px;background:var(--tbg);color:var(--tfg);font:11px/1.55 ui-monospace,Menlo,Consolas,"Courier New",monospace;white-space:pre-wrap;overflow-wrap:anywhere;text-shadow:none}
#p-srv .akh{display:flex;align-items:flex-end;justify-content:space-between;gap:10px;margin-bottom:6px}#p-srv .akh .akd{margin:0}#p-srv .akh .pbtn{flex:none;margin:0}
#p-srv .akr{display:flex;flex-direction:column;gap:4px;margin-top:10px}
#p-srv .akr span{font:7px/1.6 var(--pf);color:var(--mut);overflow-wrap:anywhere}#p-srv .akr span.bad{color:var(--err)}
#p-srv .akml{display:flex;flex-direction:column;gap:2px;margin-top:8px;max-height:320px;overflow-y:auto}
#p-srv .akml button{display:block;width:100%;padding:6px 8px;text-align:left;background:none;color:var(--fg);cursor:copy}
#p-srv .akml button:hover,#p-srv .akml button:focus-visible{background:color-mix(in srgb,var(--acc) 9%,var(--bg))}
#p-srv .akml small{display:block;margin-top:2px;font:7px/1.5 var(--pf);color:var(--mut)}
#p-srv .akml b{display:block;margin:10px 0 2px;font:8px/1.6 var(--pf);color:var(--acc);font-weight:normal}
`;
let akI = null, akNew = null, akModels = null, akMsgT = ['', ''];
const akSay = (t, s) => { akMsgT = [t || '', s || '']; const m = $('#s-akm'); if (!m) return; m.textContent = akMsgT[0]; if (akMsgT[1]) m.dataset.s = akMsgT[1]; else delete m.dataset.s; };
const akCopy = async (text, what) => {
  try { await navigator.clipboard.writeText(text); akSay((what || 'Скопировано') + ' ✓', 'ok'); }
  catch (e) { akSay('Не скопировалось — выдели и скопируй вручную'); }
};
const akBtn = (txt, fn, cls = 'pbtn sm') => { const b = el('button', cls); b.type = 'button'; b.append(el('span', null, txt)); b.onclick = async () => { b.disabled = true; try { await fn(b); } catch (e) { akSay(e.message); } finally { b.disabled = false; } }; return b; };
const akEp = () => (akI && akI.endpoint) || location.origin + '/v1';
const akNum = n => n >= 1e6 ? (n / 1e6).toFixed(1) + ' млн' : n >= 1e4 ? Math.round(n / 1e3) + ' тыс.' : String(n);
const akDefModel = k => (k && k.model) || (akI && akI.main.model ? akI.main.provider + '/' + akI.main.model : 'provider/model');
/* примеры: curl, Python, JavaScript — с адресом, ключом и моделью */
function akSnippets(key, model) {
  const ep = akEp(), K = key || 'sk-pc-…';
  return [
    ['curl', `curl ${ep}/chat/completions \\\n  -H "Authorization: Bearer ${K}" \\\n  -H "Content-Type: application/json" \\\n  -d '{"model": "${model}", "messages": [{"role": "user", "content": "Привет!"}]}'`],
    ['Python (pip install openai)', `from openai import OpenAI\n\nclient = OpenAI(base_url="${ep}", api_key="${K}")\nr = client.chat.completions.create(\n    model="${model}",\n    messages=[{"role": "user", "content": "Привет!"}],\n)\nprint(r.choices[0].message.content)`],
    ['JavaScript (npm i openai)', `import OpenAI from "openai";\n\nconst client = new OpenAI({ baseURL: "${ep}", apiKey: "${K}" });\nconst r = await client.chat.completions.create({\n  model: "${model}",\n  messages: [{ role: "user", content: "Привет!" }],\n});\nconsole.log(r.choices[0].message.content);`],
    ['Переменные окружения (большинство программ)', `OPENAI_BASE_URL=${ep}\nOPENAI_API_KEY=${K}`],
  ];
}
function akCode(title, text) {
  const w = el('div', 'akc'), h = el('div', 'akh'), pre = el('pre');
  pre.textContent = text;
  h.append(el('span', 'akd', title), akBtn('Копировать', () => akCopy(text, title.split(' (')[0] + ' — скопировано')));
  w.append(h, pre);
  return w;
}
/* выбор провайдеров: ничего не отмечено — можно все */
function akProvs(sel) {
  const box = el('div', 'akp'), set = new Set(sel || []);
  for (const p of akI.providers) {
    if (!p.available && !set.has(p.id)) continue;
    const l = el('label', p.available ? null : 'off'), c = el('input');
    c.type = 'checkbox'; c.value = p.id; c.checked = set.has(p.id);
    l.title = p.available ? p.id : p.id + ' — не настроен';
    l.append(c, p.name); box.append(l);
  }
  if (!box.childNodes.length) box.append(el('span', 'akd', 'Нет настроенных провайдеров — настрой их на вкладке «Модель».'));
  box.value = () => [...box.querySelectorAll('input:checked')].map(c => c.value);
  return box;
}
/* модель по умолчанию: поле с подсказками из списка моделей */
function akModelInput(v) {
  const i = inp('как у агента: ' + akDefModel(null)); i.value = v || ''; i.setAttribute('list', 'ak-models');
  return i;
}
function akDatalist() {
  let d = $('#ak-models');
  if (!d) { d = el('datalist'); d.id = 'ak-models'; document.body.append(d); }
  d.innerHTML = '';
  for (const x of akModels || []) { const o = el('option'); o.value = x.id; o.label = x.provider + ' · ' + x.name; d.append(o); }
}
async function akLoadModels(refresh) {
  akModels = (await api('api/keys/models' + (refresh ? '?refresh=1' : ''))).data;
  akDatalist();
  return akModels;
}
function akSw(title, sub, on, fn) {
  const l = el('label', 'sw'), s = el('span', null, title), i = el('input');
  if (sub) s.append(el('small', null, sub));
  i.type = 'checkbox'; i.setAttribute('role', 'switch'); i.checked = on;
  i.onchange = async () => { i.disabled = true; try { await fn(i.checked); } catch (e) { i.checked = !i.checked; akSay(e.message); } finally { i.disabled = false; } };
  l.append(s, i); return l;
}
const akField = (label, input) => { const l = el('label', 'f', label); l.append(input); return l; };
const akHint = t => el('small', 'hint', t);

async function akLoad() { try { akRender(await api('api/keys')); } catch (e) { if (e.status === 401) check(); } }
function akRender(i) {
  if (!i || !i.keys) return;
  akI = i;
  const b = fApi.body, y = $('#dlg .sbody').scrollTop;
  b.innerHTML = '';
  b.append(el('small', 'note', 'Свой OpenAI-совместимый адрес: любая программа, которая умеет OpenAI API (SDK openai, LangChain, Open WebUI, Cursor, n8n…), получает через него все твои провайдеры.\nМодель указывается как «провайдер/модель» — например ' + akDefModel(null) + '.\nКак начать: «Новый ключ» → «Создать ключ», скопируй ключ и адрес в свою программу.'));
  if (!i.enabled) b.append(el('span', 'akd bad', 'API выключен на сервере (PERSONALCOMPUTER_API=0 в /etc/personalcomputer/personalcomputer.env) — ключи создаются, но запросы не принимаются.'));
  const ep = el('div', 'ake'), epv = el('span', 'akm', akEp());
  ep.append(epv, akBtn('Копировать', () => akCopy(akEp(), 'Адрес скопирован')));
  b.append(el('span', 'akd', 'Адрес API'), ep);

  /* только что созданный ключ: виден, пока не скрыли или не ушли со страницы */
  if (akNew) {
    const n = el('div', 'aknew');
    n.append(el('b', null, 'Ключ «' + akNew.name + '» создан. Скопируй его сейчас — потом он не будет виден.'));
    const kv = el('div', 'ake'); kv.append(el('span', 'akm', akNew.key), akBtn('Копировать', () => akCopy(akNew.key, 'Ключ скопирован')));
    n.append(kv);
    const ex = fold('api:new-ex', 'Примеры с этим ключом');
    for (const [t, s] of akSnippets(akNew.key, akNew.model)) ex.body.append(akCode(t, s));
    n.append(ex, akBtn('Скрыть ключ', () => { akNew = null; akRender(akI); }, 'pbtn sm'));
    b.append(n);
  }

  /* ключи */
  for (const k of i.keys) {
    const bad = k.off || k.expired;
    const F = fold('api:' + k.id, k.name, (k.off ? 'выкл. · ' : k.expired ? 'истёк · ' : '') + (k.stats.req ? plural(k.stats.req, 'запрос', 'запроса', 'запросов') : 'не использовался'), bad);
    F.body.append(el('span', 'akd', k.hint + ' · создан ' + dday(k.created) + (k.last ? ' · последний запрос ' + ago(k.last) : '') + (k.exp ? ' · ' + (k.expired ? 'истёк ' : 'действует до ') + dday(k.exp) : ' · бессрочный')));
    if (k.stats.req) F.body.append(el('span', 'akd', 'Запросов ' + k.stats.req + (k.stats.err ? ' (ошибок ' + k.stats.err + ')' : '') + ' · токенов ≈' + akNum(k.stats.in) + ' на входе, ≈' + akNum(k.stats.out) + ' на выходе'));
    F.body.append(akSw('Ключ включён', 'Выключенный ключ не принимается, но его можно включить обратно.', !k.off, async v => { akRender((await api('api/keys/' + k.id, { method: 'PATCH', json: { off: !v } }))); akSay(v ? 'Ключ «' + k.name + '» включён' : 'Ключ «' + k.name + '» выключен', 'ok'); }));
    const nm = inp('название'); nm.value = k.name;
    const md = akModelInput(k.model);
    const pv = akProvs(k.providers);
    const rpm = inp('0 — без лимита'); rpm.type = 'number'; rpm.min = '0'; rpm.value = k.rpm || '';
    F.body.append(akField('Название', nm), akField('Модель по умолчанию', md), akHint('Берётся, когда программа пишет model: «default» или не указывает модель.'), akField('Провайдеры', pv), akHint('Ничего не отмечено — ключу доступны все провайдеры.'), akField('Запросов в минуту', rpm));
    const row = el('div', 'row2');
    row.append(akBtn('Сохранить', async () => {
      akRender(await api('api/keys/' + k.id, { method: 'PATCH', json: { name: nm.value, model: md.value, providers: pv.value(), rpm: +rpm.value || 0 } }));
      akSay('Ключ «' + nm.value.trim() + '» сохранён', 'ok');
    }, 'pbtn'));
    row.append(akBtn('Удалить', async () => {
      if (!await ask('API', 'Удалить ключ «' + k.name + '»? Программы, которые им пользуются, сразу перестанут работать. Это не отменить.', null, 'Удалить')) return;
      akRender(await api('api/keys/' + k.id, { method: 'DELETE' })); akSay('Ключ «' + k.name + '» удалён', 'ok');
    }, 'pbtn'));
    F.body.append(row);
    if (k.recent.length) {
      const R = fold('api:' + k.id + ':log', 'Последние запросы', String(k.recent.length)), lst = el('div', 'akr');
      for (const x of k.recent) lst.append(el('span', x.status >= 400 ? 'bad' : null, hhmmOf(x.t) + ' · ' + (x.p || '') + (x.model ? ' · ' + x.model : '') + ' · ' + x.status + ' · ' + (x.ms >= 1000 ? (x.ms / 1000).toFixed(1) + ' с' : x.ms + ' мс') + (x.in || x.out ? ' · ' + x.in + '→' + x.out + ' ток.' : '') + (x.stream ? ' · поток' : '') + (x.err ? ' · ' + x.err : '')));
      R.body.append(lst);
      R.body.append(akBtn('Сбросить статистику', async () => { akRender(await api('api/keys/' + k.id, { method: 'PATCH', json: { resetStats: true } })); }, 'pbtn sm'));
      F.body.append(R);
    }
    const ex = fold('api:' + k.id + ':ex', 'Примеры');
    for (const [t, s] of akSnippets('', akDefModel(k))) ex.body.append(akCode(t, s));
    ex.body.append(el('small', 'note', 'Вместо sk-pc-… подставь свой ключ: он показывался один раз, при создании.'));
    F.body.append(ex);
    b.append(F);
  }

  /* новый ключ */
  if (i.keys.length < i.max) {
    const N = fold('api+', 'Новый ключ'), nm = inp('например: мой бот'), md = akModelInput(''), pv = akProvs([]);
    const rpm = inp('0 — без лимита'); rpm.type = 'number'; rpm.min = '0';
    const days = inp('0 — бессрочно'); days.type = 'number'; days.min = '0';
    N.body.append(akField('Название', nm), akField('Модель по умолчанию', md), akHint('Необязательно. Берётся, когда программа пишет model: «default» или не указывает модель.'), akField('Провайдеры', pv), akHint('Ничего не отмечено — ключу доступны все провайдеры.'), akField('Запросов в минуту', rpm), akField('Срок, дней', days));
    N.body.append(akBtn('Создать ключ', async () => {
      const r = await post('api/keys', { name: nm.value, model: md.value, providers: pv.value(), rpm: +rpm.value || 0, days: +days.value || 0 });
      akNew = { key: r.key, name: r.row.name, model: akDefModel(r.row) };
      opened['api+'] = false; opened['api:new-ex'] = true;
      akRender(r); akSay('');
    }, 'pbtn xgo'));
    b.append(N);
  }

  /* модели: подгружаем, когда папку открыли; нажатие — скопировать id */
  const MF = fold('api:models', 'Доступные модели', akModels ? String(akModels.length) : '');
  const ml = el('div', 'akml');
  const fill = list => {
    ml.innerHTML = '';
    if (!list.length) { ml.append(el('span', 'akd', 'Моделей нет — настрой провайдеров на вкладке «Модель».')); return; }
    let prov = '';
    for (const x of list) {
      if (x.provider !== prov) { prov = x.provider; ml.append(el('b', null, prov)); }
      const bt = el('button'); bt.type = 'button';
      const sub = [x.name !== x.id.split('/').slice(1).join('/') ? x.name : '', x.context_length ? Math.round(x.context_length / 1000) + 'K контекст' : '', ...(x.tags || []).filter(t => t !== 'main-agent')].filter(Boolean).join(' · ');
      bt.append(el('span', 'akm', x.id)); if (sub) bt.append(el('small', null, sub));
      bt.onclick = () => akCopy(x.id, x.id + ' скопировано');
      ml.append(bt);
    }
  };
  const load = async refresh => { ml.innerHTML = ''; ml.append(el('span', 'akd', 'Спрашиваю провайдеров…')); try { const l = await akLoadModels(refresh); fill(l); foldMeta(MF, String(l.length)); } catch (e) { ml.innerHTML = ''; ml.append(el('span', 'akd bad', 'Не загрузилось: ' + e.message)); } };
  if (akModels) fill(akModels);
  MF.addEventListener('toggle', () => { if (MF.open && !akModels) load(false); });
  if (MF.open && !akModels) load(false);
  MF.body.append(ml, akBtn('Обновить список', () => load(true), 'pbtn sm'), el('small', 'note', 'Нажми на модель — её id скопируется. Суффикс «:thinking» включает размышления; reasoning_effort в запросе — тоже.'));
  b.append(MF);

  const msg = el('small', 'xmsg'); msg.id = 's-akm'; msg.setAttribute('role', 'status'); b.append(msg); akSay(...akMsgT);
  b.append(el('small', 'note', 'Ключ хранится на сервере только в виде хеша — потерянный ключ не восстановить, создай новый. Через ключ работают твои провайдеры, их ключи и входы наружу не уходят. Есть /v1/models, /v1/chat/completions (поток, инструменты, картинки), /v1/completions и /v1/embeddings.'));
  const on = i.keys.filter(k => !k.off && !k.expired).length;
  foldMeta(fApi, !i.keys.length ? 'нет ключей' : on === i.keys.length ? plural(on, 'ключ', 'ключа', 'ключей') : on + ' из ' + i.keys.length + ' вкл.');
  /* подсказки моделей для полей — заранее, без ожидания */
  if (!akModels) akLoadModels(false).then(() => { if (akModels) foldMeta(MF, String(akModels.length)); }).catch(() => {});
  $('#dlg .sbody').scrollTop = y;
}
fApi.addEventListener('toggle', () => { if (fApi.open) akLoad(); });

/* при входе и при возвращении на вкладку (если давно не смотрели): есть новая версия — предлагаем */
async function updBoot(auto) {
  let i; try { i = await api('api/update'); } catch (e) { return; }
  updAt = Date.now(); updState(i);
  if (!i.admin || upd.open) return;
  const st = i.status;
  if (st.state === 'running' || st.state === 'queued') return updOpen(i);
  if (auto && i.available && i.latest && !snoozed(i.latest.commit)) setTimeout(() => { if (!document.querySelector('dialog[open]')) updOpen(i); }, 2000);
}
document.addEventListener('visibilitychange', () => { if (!document.hidden && me && Date.now() - updAt > 3 * 3600e3) updBoot(true); });

/* ---------- вкладка «Инструменты»: Встроенные · MCP-серверы · Навыки ----------
   Всё применяется сразу. Выключенное не попадает в запросы к модели — рядом виден примерный «вес» в токенах.
   Встроенные инструменты переключает только пользователь: у агента для этого нет инструмента. */
const tlTab = document.createElement('button');
Object.assign(tlTab, { id: 't-tl', textContent: 'Инструменты' }); tlTab.type = 'button';
tlTab.setAttribute('role', 'tab'); tlTab.dataset.p = 'tl'; tlTab.setAttribute('aria-controls', 'p-tl');
lxTab.after(tlTab); stabs.push(tlTab);
tlTab.onclick = () => { stab('tl'); loadTools(); };
tlTab.onkeydown = e => { const d = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0; if (!d) return; e.preventDefault(); const n = stabs[(stabs.indexOf(tlTab) + d + stabs.length) % stabs.length]; n.click(); n.focus(); };
const tl = document.createElement('section');
tl.className = 'spane'; tl.id = 'p-tl'; tl.hidden = true; tl.setAttribute('role', 'tabpanel'); tl.setAttribute('aria-labelledby', 't-tl');
$('#dlg .sbody').append(tl);
css.textContent += `
#p-tl .xtop{display:flex;align-items:center;justify-content:space-between;gap:10px;margin:14px 2px 0;font-size:8px;line-height:1.7;color:var(--mut)}
#p-tl .xmsg{display:block;margin-top:10px;font-size:9px;line-height:1.7;color:var(--err);word-break:break-word}#p-tl .xmsg:empty{display:none}#p-tl .xmsg[data-s=ok]{color:var(--ok)}
#p-tl .xs{display:block;margin-top:10px;font-size:9px;line-height:1.6;color:var(--mut);word-break:break-word}#p-tl .xs.bad{color:var(--err)}
#p-tl .xb{display:flex;flex-wrap:wrap;gap:6px;margin-top:14px}
#p-tl .pbtn.xgo{margin-top:16px}
#p-tl .lnk{margin-top:12px}
`;
const TL_NAMES = { run_command: 'Команды на сервере', send_file: 'Отправка файлов',
  telegram_connect: 'Подключение бота', telegram_status: 'Состояние бота', telegram_send: 'Сообщения в Telegram', telegram_notify_mode: 'Режим уведомлений', telegram_disconnect: 'Отключение бота',
  mcp_manage: 'Подключать MCP-серверы', skills_manage: 'Ставить и создавать навыки',
  spawn_subagent: 'Вызывать субагентов', list_subagent_models: 'Смотреть модели для субагентов' };
const tok = n => '≈' + n + ' ток.';
const sum = (a, f) => a.reduce((x, y) => x + f(y), 0);
function swRow(title, sub, on, fn) {
  const l = el('label', 'sw'), s = el('span', null, title), i = el('input');
  if (sub) s.append(el('small', null, sub));
  i.type = 'checkbox'; i.setAttribute('role', 'switch'); i.checked = on;
  i.onchange = async () => { i.disabled = true; try { await fn(i.checked); } catch (e) { i.checked = !i.checked; tlMsg(e.message); } finally { i.disabled = false; } };
  l.append(s, i); return l;
}
const sbtn = (txt, fn) => { const b = el('button', 'pbtn sm'); b.type = 'button'; b.append(el('span', null, txt)); b.onclick = async () => { b.disabled = true; try { await fn(); } catch (e) { tlMsg(e.message); } finally { b.disabled = false; } }; return b; };
const gobtn = txt => { const b = el('button', 'pbtn xgo'); b.type = 'button'; b.append(el('span', null, txt)); return b; };
const field = (label, input) => { const l = el('label', 'f', label); l.append(input); return l; };
const inp = (ph, area) => { const i = el(area ? 'textarea' : 'input'); i.placeholder = ph || ''; i.spellcheck = false; i.setAttribute('autocapitalize', 'off'); i.autocomplete = 'off'; if (area) i.rows = 3; return i; };
/* сообщение — вверху вкладки и, если передано, прямо под кнопкой формы (иначе его не видно, когда форма внизу) */
function tlMsg(t, ok, near) { for (const m of [$('#x-msg'), near]) { if (!m) continue; m.textContent = t || ''; if (ok) m.dataset.s = 'ok'; else delete m.dataset.s; } }
const fmsg = () => { const m = el('small', 'xmsg'); m.setAttribute('role', 'status'); return m; };
const setTools = m => api('api/tools', { method: 'PUT', json: { tools: m } }).then(loadTools);

async function loadTools() {
  let c;
  try { c = await api('api/tools'); } catch (e) { if (e.status === 401) return check(); tl.textContent = 'Не загрузилось: ' + e.message; return; }
  const keep = $('#x-msg') ? [$('#x-msg').textContent, $('#x-msg').dataset.s] : ['', ''], y = $('#dlg .sbody').scrollTop;
  tl.innerHTML = '';
  const bOn = c.builtin.filter(t => t.on), live = c.mcp.filter(s => s.on && !s.lazy);
  const weight = sum(bOn, t => t.size) + sum(live, s => sum(s.tools.filter(t => t.on), t => t.size));
  const top = el('div', 'xtop');
  top.append(el('span', null, 'Вес в запросе: ' + tok(weight)));
  if (window.qmFor) top.append(qmFor('Инструменты', 'Инструменты — то, чем Personal Computer работает: команды на сервере, файлы, Telegram, субагенты, MCP-серверы и навыки.\nМодель видит только включённое. Описания включённых инструментов уходят в каждый запрос: сейчас это ' + tok(weight) + ' Выключи лишнее — запросы станут короче и дешевле.\nВсё применяется сразу, без «Сохранить».'));
  tl.append(top);
  const msg = el('small', 'xmsg'); msg.id = 'x-msg'; msg.setAttribute('role', 'status'); msg.textContent = keep[0]; if (keep[1]) msg.dataset.s = keep[1]; tl.append(msg);

  /* встроенные — по группам; внутри группы с несколькими инструментами есть общий переключатель */
  const B = fold('b', 'Встроенные', bOn.length + ' из ' + c.builtin.length + ' · ' + tok(sum(bOn, t => t.size)));
  B.body.append(el('small', 'xs', 'Включает и выключает их только пользователь — Personal Computer этого не может.'));
  const groups = {};
  for (const t of c.builtin) (groups[t.group] ||= []).push(t);
  for (const [g, ts] of Object.entries(groups)) {
    const on = ts.filter(t => t.on), G = fold('b:' + g, g, on.length + '/' + ts.length + ' · ' + tok(sum(on, t => t.size)));
    if (ts.length > 1) G.body.append(swRow('Все', null, on.length === ts.length, v => setTools(Object.fromEntries(ts.map(t => [t.name, v])))));
    for (const t of ts) G.body.append(swRow(TL_NAMES[t.name] || t.name, 'Имя для модели: ' + t.name + '\nОписание занимает ' + tok(t.size) + ' в каждом запросе, пока инструмент включён.', t.on, v => setTools({ [t.name]: v })));
    B.body.append(G);
  }
  tl.append(B);

  /* MCP-серверы: каждый — своя папка */
  const mOn = c.mcp.filter(s => s.on);
  const mBad = c.mcp.some(s => s.on && s.err);
  const M = fold('m', 'MCP-серверы', c.mcp.length ? mOn.length + ' из ' + c.mcp.length + ' вкл.' + (mBad ? ' · ошибка' : '') : 'нет', mBad);
  if (!c.mcp.length) M.body.append(el('small', 'xs', 'Внешние инструменты. Подключи ниже или попроси в чате: «подключи MCP-сервер …».'));
  /* предустановленный сервер удалили или поменяли ему адрес — его можно вернуть как было */
  for (const p of c.presets || []) {
    const b = el('div', 'xb');
    b.append(sbtn('Вернуть: ' + p.title, async () => { const r = await post('api/mcp-restore', { name: p.name }); opened['m:' + p.name] = true; tlMsg(r.err ? p.title + ': вернул, но не подключился: ' + r.err : p.title + ': вернул исходные настройки', !r.err); loadTools(); }));
    M.body.append(b);
  }
  for (const s of c.mcp) {
    const on = s.tools.filter(t => t.on);
    const S = fold('m:' + s.name, s.name, !s.on ? 'выкл.' : s.err ? 'ошибка' : (s.lazy ? 'по запросу' : 'всегда') + (s.known ? ' · ' + on.length + '/' + s.tools.length : ''), s.on && !!s.err);
    if (s.preset) S.body.append(el('small', 'xs', 'Предустановлен в Personal Computer. Его можно выключить или удалить, как любой другой.'));
    S.body.append(el('small', 'xs', (s.server && s.server !== s.name ? s.server + ' · ' : '') + (s.type === 'http' ? s.url : s.command) + (s.headers.length ? ' · заголовки: ' + s.headers.join(', ') : '') + (s.env.length ? ' · env: ' + s.env.join(', ') : '')));
    if (s.desc) S.body.append(el('small', 'xs', s.desc));
    if (s.err) S.body.append(el('small', 'xs bad', 'Ошибка: ' + s.err));
    S.body.append(swRow('Включён', null, s.on, v => post('api/mcp/' + s.name, { on: v }).then(loadTools)));
    S.body.append(swRow('По запросу', 'Инструменты сервера не занимают место в каждом запросе: Personal Computer подключает их, только когда они понадобятся в работе.', s.lazy, v => post('api/mcp/' + s.name, { lazy: v }).then(loadTools)));
    if (s.tools.length) {
      const T = fold('mt:' + s.name, 'Инструменты', on.length + '/' + s.tools.length + ' · ' + tok(sum(on, t => t.size)));
      if (s.tools.length > 1) T.body.append(swRow('Все', null, on.length === s.tools.length, v => post('api/mcp/' + s.name, { tools: Object.fromEntries(s.tools.map(t => [t.name, v])) }).then(loadTools)));
      for (const t of s.tools) T.body.append(swRow(t.name, (t.desc ? t.desc + '\n' : '') + 'Описание занимает ' + tok(t.size) + ' в каждом запросе, пока инструмент включён.', t.on, v => post('api/mcp/' + s.name, { tools: { [t.name]: v } }).then(loadTools)));
      S.body.append(T);
    }
    const b = el('div', 'xb');
    b.append(sbtn('Обновить', async () => { const r = await post('api/mcp/' + s.name, { refresh: true }); tlMsg(r.err ? s.name + ': ' + r.err : s.name + ': подключён', !r.err); loadTools(); }));
    b.append(sbtn('Удалить', async () => { if (!await ask('MCP', 'Удалить сервер «' + s.name + '»?' + (s.preset ? ' Сам он не вернётся: подключить снова можно здесь же, по адресу ' + s.url : ''), null, 'Удалить')) return; await api('api/mcp/' + s.name, { method: 'DELETE' }); loadTools(); }));
    S.body.append(b); M.body.append(S);
  }
  {
    const A = fold('m+', 'Подключить сервер'), n = inp('например: github'), u = inp('https://…/mcp  или  npx -y @modelcontextprotocol/server-memory'),
      k = inp('Authorization: Bearer …   (для команды — КЛЮЧ=значение)', true), ds = inp('для чего он, коротко'), go = gobtn('Подключить');
    A.body.append(field('Имя', n), field('Адрес или команда', u), el('small', 'hint', 'Адрес https://… — для сервера в интернете. Команда (например npx -y …) — для сервера, который запустится прямо на твоём сервере.'), field('Ключи доступа', k), el('small', 'hint', 'По одному в строке. Для адреса — заголовки (Authorization: Bearer …), для команды — переменные окружения (КЛЮЧ=значение).'), field('Описание', ds));
    go.onclick = async () => {
      const v = u.value.trim(), http = /^https?:\/\//i.test(v), body = { name: n.value.trim(), description: ds.value.trim(), [http ? 'url' : 'command']: v };
      if (k.value.trim()) body[http ? 'headers' : 'env'] = k.value;
      go.disabled = true; tlMsg('Подключаю…', true, fm);
      try { const r = await post('api/mcp', body); tlMsg(r.err ? 'Сохранён, но не подключился: ' + r.err : 'Сервер «' + r.name + '» подключён', !r.err); opened['m+'] = false; opened['m:' + r.name] = true; await loadTools(); }
      catch (e) { tlMsg(e.message, false, fm); } finally { go.disabled = false; }
    };
    const fm = fmsg();
    A.body.append(go, fm, el('small', 'xs', 'MCP-сервер добавляет Personal Computer новые инструменты: GitHub, базы данных, поиск и другие.\nЛокальные серверы запускаются на сервере от имени агента (как его команды). Ключи хранятся на сервере и в браузер не возвращаются.\nМожно и просто попросить в чате: «подключи MCP-сервер …».'));
    M.body.append(A);
  }
  tl.append(M);

  /* навыки: каждый — своя папка; ниже — установка по ссылке и создание */
  const kOn = c.skills.filter(k => k.on);
  const K = fold('k', 'Навыки', c.skills.length ? kOn.length + ' из ' + c.skills.length + ' вкл.' : 'нет');
  K.body.append(el('small', 'xs', 'Навык — инструкция SKILL.md для определённых задач. Personal Computer помнит только имена включённых и читает навык целиком, когда он нужен.'));
  for (const k of c.skills) {
    const S = fold('k:' + k.name, k.name, k.on ? 'вкл.' : 'выкл.');
    if (k.title) S.body.append(el('small', 'xs', k.title));
    S.body.append(el('small', 'xs', k.desc || 'без описания'));
    S.body.append(swRow('Включён', null, k.on, v => post('api/skills/' + k.name, { on: v }).then(loadTools)));
    const b = el('div', 'xb');
    b.append(sbtn('Изменить', async () => { const r = await api('api/skills/' + encodeURIComponent(k.name)); skillForm(k.name, r.raw); }));
    b.append(sbtn('Удалить', async () => { if (!await ask('Навык', 'Удалить навык «' + k.name + '» вместе с его папкой?', null, 'Удалить')) return; await api('api/skills/' + encodeURIComponent(k.name), { method: 'DELETE' }); loadTools(); }));
    S.body.append(b); K.body.append(S);
  }
  {
    const U = fold('k+url', 'Установить по ссылке'), u = inp('https://github.com/anthropics/skills/tree/main/skills/pdf'), n = inp('необязательно'), go = gobtn('Установить');
    U.body.append(field('Ссылка', u), el('small', 'hint', 'Папка или репозиторий на GitHub, или прямая ссылка на SKILL.md.'), field('Имя навыка', n), el('small', 'hint', 'Нужно, только если в репозитории несколько навыков.'));
    go.onclick = async () => {
      if (!u.value.trim()) { tlMsg('Вставь ссылку на навык', false, fm); u.focus(); return; }
      go.disabled = true; tlMsg('Скачиваю…', true, fm);
      try { const r = await post('api/skill-install', { url: u.value.trim(), name: n.value.trim() }); tlMsg('Установлено: ' + r.names.join(', '), true); opened['k+url'] = false; for (const x of r.names) opened['k:' + x] = true; await loadTools(); }
      catch (e) { tlMsg(e.message, false, fm); } finally { go.disabled = false; }
    };
    const fm = fmsg();
    U.body.append(go, fm); K.body.append(U);
  }
  const N = fold('k+new', 'Создать навык'); N.id = 'x-skf'; K.body.append(N); skillForm(null, null, N);
  tl.append(K);
  $('#dlg .sbody').scrollTop = y;
}
/* форма навыка: новый — имя, описание, инструкция; правка — весь SKILL.md целиком */
function skillForm(name, raw, d = $('#x-skf')) {
  if (!d) return;
  d.querySelector(':scope>summary>.ft').textContent = name ? 'Навык «' + name + '» · правка' : 'Создать навык';
  d.body.innerHTML = '';
  const n = inp('например: weekly-report'), ds = inp('когда применять: «Отчёт за неделю по шаблону компании»'), body = inp(raw != null ? '' : 'Что и как делать, по шагам. Markdown.', true), go = gobtn('Сохранить навык');
  body.rows = raw != null ? 14 : 6;
  if (name) { n.value = name; n.readOnly = true; }
  if (raw != null) body.value = raw;
  d.body.append(field('Имя', n));
  if (raw == null) d.body.append(field('Когда применять', ds));
  d.body.append(field(raw != null ? 'SKILL.md' : 'Инструкция', body));
  const fm = fmsg();
  go.onclick = async () => {
    const miss = !n.value.trim() ? [n, 'Нужно имя навыка (например: weekly-report)']
      : raw == null && !ds.value.trim() ? [ds, 'Нужно описание: когда применять навык']
      : !body.value.trim() ? [body, raw != null ? 'SKILL.md пустой' : 'Нужен текст инструкции'] : null;
    if (miss) { tlMsg(miss[1], false, fm); miss[0].focus(); return; }
    go.disabled = true; tlMsg('Сохраняю…', true, fm);
    try {
      const r = await post('api/skills', raw != null ? { name: n.value.trim(), raw: body.value } : { name: n.value.trim(), description: ds.value.trim(), instructions: body.value, create: true });
      tlMsg('Навык «' + r.name + '» сохранён', true); opened['k+new'] = false; opened['k:' + r.name] = true; await loadTools();
      $('#p-tl [data-k="k:' + r.name + '"]')?.scrollIntoView({ block: 'start', behavior: 'smooth' });
    } catch (e) { tlMsg(e.message, false, fm); } finally { go.disabled = false; }
  };
  d.body.append(go, fm);
  if (name) {
    const c = el('button', 'lnk'); c.type = 'button'; c.textContent = 'Отмена'; c.onclick = () => { skillForm(null, null, d); d.open = false; };
    d.body.append(c);
    d.open = true; d.parentElement.closest('details').open = true;
    d.scrollIntoView({ block: 'start', behavior: 'smooth' });
  }
}

/* ---------- настройки по полочкам ----------
   Группы вкладок «Компьютер» и «Модель» сворачиваются, как папки «Сервера»: виден заголовок, короткий итог справа и «?».
   Пояснения не стоят текстом в окне: подписи под переключателями, подсказки (.hint), заметки (.note, .xs, .qn) спрятаны,
   их текст открывает «?» — у поля, к которому подсказка относится (если она стоит сразу под полем), иначе у заголовка
   группы или папки. Ошибки (.bad, data-s=err) остаются на виду. Проход повторяется после каждой перестройки окна
   (client.js перерисовывает папки), поэтому новые строки раскладываются так же. */
css.textContent += `
.grp[data-i=tts]{--ico:var(--j-chat)}.grp[data-i=stt]{--ico:var(--j-mic)}
#dlg .grp>.gh{cursor:pointer;-webkit-user-select:none;user-select:none;transition:background-color .2s}
#dlg .gh>.ght{flex:0 1 auto;min-width:0;overflow-wrap:anywhere}
#dlg .gh>.ghm{flex:1;min-width:0;margin-left:auto;text-align:right;color:var(--mut);font:7px/1.5 var(--pf);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
#dlg .gh>.qm{margin:-4px 0}
#dlg .grp>.gh::after{content:"";flex:none;width:14px;height:10px;background:var(--mut);-webkit-mask:var(--j-chev) center/contain no-repeat;mask:var(--j-chev) center/contain no-repeat;transform:rotate(180deg);transition:transform .35s var(--ezb)}
#dlg .grp.shut>.gh::after{transform:none}
#dlg .grp.shut{padding-bottom:0}
#dlg .grp.shut>.gh{border-bottom-color:transparent}
#dlg .grp.shut>:not(.gh){display:none!important}
#dlg .grp:not(.shut)>.gh~*{animation:inP .35s var(--ez)}
@media(hover:hover){#dlg .grp>.gh:hover{background:color-mix(in srgb,var(--acc) 7%,transparent)}#dlg .grp>.gh:hover::after{background:var(--acc)}}
#dlg .grp>.gh:focus-visible{outline:none;box-shadow:inset 0 0 0 3px color-mix(in srgb,var(--acc) 40%,transparent)}
#dlg .fold>summary:has(>.qa)>.ft{flex:0 1 auto}
#dlg .fold>summary:has(>.qa)>.fm{margin-left:auto}
#dlg .fold>summary:has(>.qa):not(:has(>.fm))::after{margin-left:auto}
#dlg .fold>summary>.qa{margin:-4px 0}
#dlg .f>.fl{display:flex;align-items:center;gap:8px;min-height:20px}
#dlg .f>.fl>.qa{width:20px;height:20px;margin:-2px 0}
#dlg .qa[hidden],#dlg .qh{display:none!important}
#dlg .sw>span>small:not(.gm-no):not(.bad){display:none}
`;
{const D=$('#dlg'),NOTE='.hint,small.note,small.xs:not(.bad),small.pxe,small.qn',OPEN=new Set(['conn']);
const paras=t=>String(t).split(/\n+/).map(x=>x.trim()).filter(Boolean).map(x=>'<p>'+esc(x)+'</p>').join('');
const lead=e=>{for(const n of e.childNodes){const t=n.nodeType===3?n.nodeValue:n.nodeType===1&&!n.matches('.qm,small,input,select,textarea,button')?n.textContent:'';if(t&&t.trim())return t.trim()}return''};
const qmMake=(kind,help)=>{const q=document.createElement('button');q.type='button';q.className='qm qa';q.dataset.help='@';q.setAttribute('aria-label','Подробнее');q.textContent='?';q._kind=kind;q._help=help;return q};
/* «?» для любого места (client.js: итог вкладки «Инструменты») */
window.qmFor=(t,text)=>qmMake('fixed',()=>({t:typeof t==='function'?t():t,h:paras(typeof text==='function'?text():text)}));
/* группа: заголовок — кнопка, свёрнута по умолчанию (кроме «Подключения»), открытость помним до перезагрузки */
function grpSet(g,on){g.classList.toggle('shut',!on);const h=g.querySelector(':scope>.gh');if(h)h.setAttribute('aria-expanded',on);if(g.dataset.i)on?OPEN.add(g.dataset.i):OPEN.delete(g.dataset.i)}
window.grpShow=e=>{const g=e&&e.closest&&e.closest('.grp.shut');if(g)grpSet(g,true)};
function grpInit(g){const h=g.querySelector(':scope>.gh');if(!h||h._t)return;h._t=1;
  const t=document.createElement('span');t.className='ght';while(h.firstChild)t.append(h.firstChild);
  const m=document.createElement('small');m.className='ghm';h.append(t,m);
  h.setAttribute('role','button');h.tabIndex=0;
  h.onclick=()=>grpSet(g,g.classList.contains('shut'));
  h.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();h.click()}};
  grpSet(g,OPEN.has(g.dataset.i))}
/* «?» у поля: текст подписи оборачивается в span.fl, знак — рядом с ним */
function fieldQ(f){let l=f.querySelector(':scope>.fl');
  if(!l){const n=f.firstChild;if(!n)return null;if(n.nodeType===3){l=document.createElement('span');l.className='fl';f.insertBefore(l,n);l.append(n)}else l=n}
  let q=l.querySelector(':scope>.qa');if(!q){q=qmMake('n');q._t=()=>lead(l);l.append(q)}return q}
function headQ(c){const h=c.matches('.grp')?c.querySelector(':scope>.gh'):c.querySelector(':scope>summary');if(!h)return null;
  let q=h.querySelector(':scope>.qa');if(q)return q;
  const t=h.querySelector(':scope>.ght,:scope>.ft');q=qmMake('n');q._t=()=>(t||h).textContent.trim();
  t?t.after(q):h.append(q);return q}
function tidy(){
  D.querySelectorAll('.grp').forEach(grpInit);
  /* подпись под переключателем → «?» в строке */
  D.querySelectorAll('label.sw').forEach(l=>{const s=l.querySelector(':scope>span>small');if(!s||l.querySelector(':scope>.qm'))return;
    const q=qmMake('sw',()=>({t:lead(l.firstElementChild),h:paras(s.textContent)}));q._src=s;l.insertBefore(q,l.querySelector(':scope>input'))});
  /* подсказки и заметки → «?» у поля над ними или у заголовка */
  const at=new Map();
  D.querySelectorAll(NOTE).forEach(n=>{if(n.closest('.hpop'))return;
    let p=n.previousElementSibling;while(p&&p.classList.contains('qh'))p=p.previousElementSibling;
    const c=n.parentElement.closest('.grp,details.fold');
    const q=p&&p.matches('.f')?fieldQ(p):c?headQ(c):null;
    n.classList.toggle('qh',!!q);if(!q)return;
    at.has(q)?at.get(q).push(n):at.set(q,[n])});
  D.querySelectorAll('.qa').forEach(q=>{
    if(q._kind==='sw'){q.hidden=!q._src.isConnected||!q._src.textContent.trim();return}
    if(q._kind!=='n')return;
    const ns=at.get(q)||[];q._ns=ns;
    q._help=()=>({t:q._t(),h:q._ns.filter(n=>!n.hidden&&n.textContent.trim()).map(n=>paras(n.textContent)).join('')});
    q.hidden=!ns.some(n=>!n.hidden&&n.textContent.trim())});
  grpMeta()}
/* итог справа в заголовке группы — как у папок «Сервера» */
const optT=id=>{const s=$(id);return s&&s.selectedOptions[0]?s.selectedOptions[0].textContent.trim():''};
const swN=g=>{const a=[...g.querySelectorAll('.sw input')].filter(i=>!i.closest('[hidden]'));return a.length?a.filter(i=>i.checked).length+' из '+a.length:''};
const META={
  look:()=>{const b=D.querySelector('.tg button.on');return b?b.textContent.trim():''},
  voice:()=>$('#c-sfx').checked||$('#c-room').checked?'вкл. · '+$('#c-vol').value+'%':'выкл.',
  tts:()=>!$('#c-tts').checked?'выкл.':$('#c-tte')&&$('#c-tte').value!=='browser'?'Gemini Live · '+$('#c-ttv').value:optT('#c-vlang'),
  stt:()=>optT('#c-stt'),
  conn:()=>optT('#c-prov'),
  abil:swN,gm:swN,
  steps:()=>($('#c-lim').checked?'до '+($('#c-steps').value||'?'):'без лимита')+($('#c-pause').checked?' · пауза '+($('#c-psec').value||'?')+' с':''),
  sub:()=>{const n=D.querySelector('#sa-pick .mpb-n'),t=n?n.textContent.trim():'';return /^Как у главного/i.test(t)?'как у агента':t}};
function grpMeta(){D.querySelectorAll('.grp').forEach(g=>{const m=g.querySelector(':scope>.gh>.ghm'),f=META[g.dataset.i];if(!m)return;let t='';try{t=f?f(g):''}catch(e){}if(m.textContent!==t)m.textContent=t})}
let R=0;const later=()=>{if(!R)R=requestAnimationFrame(()=>{R=0;tidy()})};
new MutationObserver(later).observe(D,{childList:true,subtree:true,characterData:true});
['input','change','click'].forEach(n=>D.addEventListener(n,later));
window.tidySet=later;
tidy()}

/* ---------- терминал: ttyd за авторизацией ----------
   ttyd рисует xterm.js в iframe с того же адреса, поэтому оформляем его как ЭЛТ-экран:
   шрифт VT323, свечение люминофора, отступы, палитра из текущей темы (и меняется вместе с ней). */
let tty = null;
function ttyFrame() {
  if (tty) return tty;
  tty = document.createElement('iframe');
  tty.id = 'tty'; tty.title = 'Терминал сервера'; tty.setAttribute('allow', 'clipboard-read; clipboard-write');
  /* до оформления не показываем (иначе мелькнёт серый xterm); после подключения ttyd присылает свои
     настройки — оформление повторяем, чтобы оно точно осталось за нами */
  tty.style.visibility = 'hidden';
  tty.addEventListener('load', () => {
    ttyLook(); setTimeout(ttyLook, 1000); setTimeout(ttyLook, 3000);
    setTimeout(() => { tty.style.visibility = ''; }, 2500); /* xterm так и не появился (например, «Терминал не запущен») */
  });
  tty.src = 'term/';
  $('#scr').insertBefore(tty, $('#tstat'));
  return tty;
}
const xterm = () => { try { return tty && tty.contentWindow && tty.contentWindow.term; } catch (e) { return null; } };
const fit = () => { const t = xterm(); try { t && t.fit && t.fit(); } catch (e) {} };

/* цвета: #rrggbb → смесь. Палитра ANSI монохромная, как у старого ЭЛТ-экрана:
   все цвета — люминофор темы; «чёрный» — фон, «ярко-чёрный» — приглушённый люминофор (подсказки, строка tmux) */
/* понимает и rgb()/rgba() (стеклянные темы задают фон с прозрачностью): берёт цвет, прозрачность отбрасывает */
const hex = c => { c = String(c || '').trim(); const m = /^rgba?\(\s*(\d+)[\s,]+(\d+)[\s,]+(\d+)/i.exec(c); if (m) return [+m[1], +m[2], +m[3]].map(v => Math.min(255, v));
  c = c.replace('#', ''); if (c.length === 3) c = c.replace(/./g, '$&$&'); const n = parseInt(c, 16); return /^[0-9a-f]{6}$/i.test(c) ? [n >> 16, n >> 8 & 255, n & 255] : null; };
const mix = (a, b, k) => { const x = hex(a), y = hex(b); if (!x || !y) return a || b; return '#' + x.map((v, i) => Math.round(v + (y[i] - v) * k).toString(16).padStart(2, '0')).join(''); };
/* современная тема — обычный тёмный терминал: настоящие цвета ANSI, без свечения */
const modern = () => de.dataset.theme === 'modern';
const ANSI = { black: '#3a3a40', red: '#ff6b6b', green: '#5fd38d', yellow: '#f2c55c', blue: '#6aa6ff', magenta: '#c792ea', cyan: '#5ccfe6', white: '#d9d9de',
  brightBlack: '#6e6e76', brightRed: '#ff8787', brightGreen: '#7ee2a3', brightYellow: '#ffd77a', brightBlue: '#8cbcff', brightMagenta: '#d7a8f5', brightCyan: '#80dcef', brightWhite: '#ffffff' };
function ttyTheme() {
  const cs = getComputedStyle(de), v = n => cs.getPropertyValue(n).trim();
  const bg = v('--tbg') || '#1b1230', fg = v('--tfg') || '#7dffb0';
  /* стеклянная тема («Космос», --tview: transparent): xterm прозрачный — стекло под ним рисует страница; цвет фона тот же,
     только без заливки (по нему xterm смешивает выделение), под курсором — сплошной цвет фона */
  const rgb = hex(bg), view = v('--tview') === 'transparent' && rgb ? `rgba(${rgb.join(',')},0)` : bg, solid = rgb ? mix(bg, bg, 0) : bg;
  if (modern()) return { ...ANSI, background: view, foreground: fg, cursor: fg, cursorAccent: solid, selectionBackground: mix(bg, fg, .25), selectionForeground: fg };
  const th = { background: bg, foreground: fg, cursor: fg, cursorAccent: bg, selectionBackground: mix(bg, fg, .3), selectionForeground: fg, black: bg, brightBlack: mix(bg, fg, .55) };
  for (const c of ['red', 'green', 'yellow', 'blue', 'magenta', 'cyan', 'white']) th[c] = th['bright' + c[0].toUpperCase() + c.slice(1)] = fg;
  return th;
}
/* шрифты страницы (VT323 и запасной Handjet встроены в index.html) — копируем их @font-face в iframe */
const fontCss = () => {
  let out = '';
  for (const sh of document.styleSheets) {
    let rules; try { rules = sh.cssRules; } catch (e) { continue; }
    for (const r of rules) if (r.type === CSSRule.FONT_FACE_RULE && /VT323|Handjet/.test(r.style.getPropertyValue('font-family'))) out += r.cssText + '\n';
  }
  return out;
};
let lookT = 0;
function ttyLook() {
  clearTimeout(lookT);
  let d; try { d = tty.contentDocument; } catch (e) { return; }
  const t = xterm();
  if (!d || !t || !t.options) { if (tty) lookT = setTimeout(ttyLook, 150); return; } /* xterm ещё не создан */
  let st = d.getElementById('personalcomputer-look');
  if (!st) {
    st = d.createElement('style'); st.id = 'personalcomputer-look';
    st.textContent = fontCss() + `
html,body{background:transparent!important}
#terminal-container{background:transparent!important}
#terminal-container .terminal{padding:18px 22px!important;height:100%!important;box-sizing:border-box}
.xterm-rows{text-shadow:0 0 6px var(--glow)}
.xterm-rows .xterm-cursor{box-shadow:0 0 8px var(--glow)}
.xterm-viewport{scrollbar-width:none}.xterm-viewport::-webkit-scrollbar{display:none}`;
    d.head.append(st);
  }
  const th = ttyTheme();
  tty.style.visibility = '';
  /* схема цветов окна ttyd — как у страницы: иначе браузер кладёт под окно сплошную подложку, и прозрачный терминал не просвечивает */
  try { d.documentElement.style.colorScheme = getComputedStyle(tty).colorScheme || ''; } catch (e) {}
  const md = modern();
  d.documentElement.style.setProperty('--glow', md ? 'transparent' : th.foreground + '8c');
  const mono = getComputedStyle(de).getPropertyValue('--mono').trim() || 'VT323, monospace';
  Object.assign(t.options, md
    ? { theme: th, fontFamily: mono, fontSize: tfsNow(), lineHeight: 1.3, cursorBlink: true, cursorStyle: 'bar', fontWeight: 'normal', fontWeightBold: 'bold' }
    : { theme: th, fontFamily: mono, fontSize: tfsNow(), lineHeight: 1.1, cursorBlink: true, cursorStyle: 'block', fontWeight: 'normal', fontWeightBold: 'normal' });
  /* метрики шрифта меряются при смене fontFamily — дождёмся загрузки VT323, потом подгоним размер */
  (d.fonts && d.fonts.load && !md ? d.fonts.load(`${tfsNow()}px VT323`).catch(() => {}) : Promise.resolve()).then(() => {
    t.options.fontFamily = mono + ', monospace'; t.options.fontFamily = mono; fit();
  });
}
new MutationObserver(() => tty && ttyLook()).observe(de, { attributes: true, attributeFilter: ['data-theme', 'data-scheme', 'data-cosmos'] });
matchMedia('(prefers-color-scheme: dark)').addEventListener?.('change', () => tty && ttyLook());

function tx(s) {
  const t = xterm(); if (!t) return false;
  try {
    if (typeof t.input === 'function') t.input(s, true);
    else if (t._core && t._core.coreService) t._core.coreService.triggerDataEvent(s, true);
    else t.paste(s);
    t.focus && t.focus(); return true;
  } catch (e) { return false; }
}
document.querySelector('nav [data-v=term]').addEventListener('click', () => { ttyFrame(); setTimeout(() => { fit(); const t = xterm(); t && t.focus && t.focus(); }, 80); });
/* проводник: «Открыть в терминале» — перейти в папку (терминал мог ещё не загрузиться — ждём xterm) */
window.personalComputerTermCd = dir => {
  navTo('term'); ttyFrame();
  const cmd = "cd '" + String(dir).replace(/'/g, "'\\''") + "'\r";
  let n = 0;
  const tryIt = () => { if (tx(cmd)) return; if (++n < 40) setTimeout(tryIt, 250); };
  setTimeout(tryIt, 120);
};
document.querySelectorAll('.keys button[data-k]').forEach(b => b.onclick = () => { tx(keyStr(b.dataset.k)); window.sfx && sfx('key'); });
$('#tcls').onclick = () => { tx('\x0c'); window.sfx && sfx('key'); };
/* размер шрифта терминала: у пиксельного VT323 и у обычного моноширинного шрифта (современная тема) — свой */
function tfsKey() { return modern() ? 'tfsM' : 'tfs'; }
function tfsNow() { return cfg[tfsKey()] || (modern() ? 14 : 18); }
const tfs = d => { const k = tfsKey(), lo = modern() ? 10 : 12; cfg[k] = Math.min(30, Math.max(lo, tfsNow() + d)); save(); const t = xterm(); if (t && t.options) { t.options.fontSize = cfg[k]; fit(); } };
$('#tfm').onclick = () => tfs(-2); $('#tfp').onclick = () => tfs(2);
$('#tin').placeholder = 'команда и Enter (или печатай прямо в терминале)';
$('#tsend').onclick = () => { const i = $('#tin'); if (tx(i.value + '\r')) i.value = ''; window.sfx && sfx('key'); };
$('#tin').onkeydown = e => {
  const i = e.target;
  if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); if (tx(i.value + '\r')) i.value = ''; }
  else if (!i.value && (e.key === 'ArrowUp' || e.key === 'ArrowDown')) { e.preventDefault(); tx(e.key === 'ArrowUp' ? '\x1b[A' : '\x1b[B'); }
  else if (e.ctrlKey && !e.altKey && !e.metaKey && /^[cdlz]$/i.test(e.key) && i.selectionStart === i.selectionEnd) { e.preventDefault(); tx(String.fromCharCode(e.key.toLowerCase().charCodeAt(0) - 96)); }
};

/* ---------- история чатов ----------
   Кнопка с часами в шапке → окно со списком: новые сверху (по последнему сообщению), по дням, с поиском по названиям
   и тексту. Название сначала — начало первого сообщения, после второго ответа его придумывает модель (карандаш — своё).
   Удаление без вопросов, зато с «Вернуть». Клавиатура: Ctrl+K — история, Ctrl+Shift+O — новый чат, в списке ↑↓ Enter Del F2.
   Агент один: пока он работает в одном чате, другие можно читать, а писать — когда он закончит (плашка над полем ввода) */
const busy = document.createElement('div');
busy.id = 'busy'; busy.hidden = true; busy.setAttribute('role', 'status');
busy.innerHTML = '<i class="pi bi"></i><span class="bt"></span><button class="pbtn sm" type="button" data-b="go"><i class="pi"></i><span>Перейти</span></button><button class="pbtn sm" type="button" data-b="stop"><i class="pi"></i><span>Стоп</span></button>';
$('#chips').before(busy);
function busyUI() {
  busy.hidden = !busyElse;
  if (!busyElse) return;
  busy.querySelector('.bt').textContent = busyElse.t ? 'Работаю в чате «' + busyElse.t + '». Сюда напишешь, когда закончу.' : 'Работаю в другом чате. Сюда напишешь, когда закончу.';
  busy.querySelector('[data-b=go]').hidden = !busyElse.c;
}
/* попытались написать, пока агент занят в другом чате: плашка вздрагивает, текст остаётся в поле */
function busyNudge(msg) {
  if (msg && !busyElse?.t) { const m = /«(.+)»/.exec(msg); if (m) busyElse = { c: busyElse?.c || null, t: m[1] }; }
  busyUI(); busy.classList.remove('nudge'); void busy.offsetWidth; busy.classList.add('nudge');
  window.sfx && sfx('err');
}
busy.addEventListener('click', e => {
  const b = e.target.closest('[data-b]'); if (!b) return;
  if (b.dataset.b === 'go' && busyElse?.c) hist.open(busyElse.c);
  if (b.dataset.b === 'stop') post('api/chat/stop').catch(x => add('e', esc(x.message)));
});

const hist = (() => {
  const btn = $('#hist'), P = el('div', 'chist'), drafts = new Map();
  P.id = 'hpan'; P.hidden = true; P.setAttribute('role', 'dialog'); P.setAttribute('aria-label', 'История чатов');
  P.innerHTML = `<div class="wbar"><button class="wx" type="button" aria-label="Закрыть историю"><i class="pi"></i></button><b>ИСТОРИЯ</b><span></span></div>
<div class="chist-top"><button class="pbtn chist-new" type="button"><i class="pi"></i><span>Новый чат</span><kbd>Ctrl+Shift+O</kbd></button>
<label class="chist-s"><i class="pi"></i><input type="search" placeholder="поиск по чатам" autocomplete="off" spellcheck="false" enterkeyhint="go" aria-label="Поиск по названиям и сообщениям" aria-controls="chist-l"><button type="button" class="chist-x" aria-label="Очистить поиск" hidden><i class="pi"></i></button></label></div>
<div class="chist-l" id="chist-l" role="listbox" aria-label="Чаты"></div>
<div class="chist-f"><span class="chist-n"></span><span class="chist-k">↑↓ выбрать · Enter открыть · F2 имя · Del удалить</span></div>`;
  $('#petbar').append(P);
  const L = P.querySelector('.chist-l'), qi = P.querySelector('input'), qx = P.querySelector('.chist-x');
  let open = false, items = [], loaded = false, q = '', sel = -1, runR = null, t0 = 0, editing = null, moreT = 0, title = '', empty = true;
  const fine = matchMedia('(hover:hover) and (pointer:fine)');

  /* ---- даты: группы «Сегодня / Вчера / Последние 7 дней / … / Сентябрь», справа — время, день недели или число ---- */
  const day = t => { const d = new Date(t); d.setHours(0, 0, 0, 0); return d.getTime(); };
  const ago = t => Math.round((day(Date.now()) - day(t)) / 864e5);
  const cap = s => s.charAt(0).toUpperCase() + s.slice(1);
  function group(t) {
    const n = ago(t), d = new Date(t);
    if (n <= 0) return 'Сегодня';
    if (n === 1) return 'Вчера';
    if (n < 7) return 'Последние 7 дней';
    if (n < 30) return 'Последние 30 дней';
    return cap(d.toLocaleDateString('ru-RU', { month: 'long' })) + (d.getFullYear() !== new Date().getFullYear() ? ' ' + d.getFullYear() : '');
  }
  function when(t) {
    const n = ago(t), d = new Date(t);
    if (n <= 1) return HM.format(d);
    if (n < 7) return d.toLocaleDateString('ru-RU', { weekday: 'short' });
    if (d.getFullYear() !== new Date().getFullYear()) return d.toLocaleDateString('ru-RU', { day: '2-digit', month: '2-digit', year: '2-digit' });
    return d.toLocaleDateString('ru-RU', { day: 'numeric', month: 'short' }).replace('.', '');
  }
  const full = t => new Date(t).toLocaleString('ru-RU', { day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' });
  /* найденное в тексте — подсветкой */
  function marked(box, text, needle) {
    const lo = text.toLowerCase(), n = needle.toLowerCase();
    let i = 0, k;
    while (n && (k = lo.indexOf(n, i)) >= 0) {
      box.append(text.slice(i, k));
      const m = document.createElement('mark'); m.textContent = text.slice(k, k + n.length); box.append(m);
      i = k + n.length;
    }
    box.append(text.slice(i));
  }

  /* ---- список ---- */
  const rows = () => [...L.querySelectorAll('.crow')];
  async function load() {
    const t = ++t0;
    try {
      const r = await api('api/chats' + (q ? '?q=' + encodeURIComponent(q) : ''));
      if (t !== t0) return;
      items = r.list; loaded = true; runR = r;
      if (!editing) draw();
    } catch (e) {
      if (t !== t0) return;
      if (e.status === 401) { check(); return; }
      L.textContent = ''; L.append(el('p', 'chist-e', 'Список не загрузился: ' + e.message));
    }
  }
  function draw() {
    const keep = rows()[sel]?.dataset.id;
    L.textContent = '';
    if (!loaded) { L.append(el('p', 'chist-e', 'Загружаю…')); return foot(); }
    if (!items.length) L.append(el('p', 'chist-e', q ? 'Ничего не нашёл по «' + q + '»' : 'Здесь будут твои разговоры. Напиши что-нибудь — и чат появится в списке.'));
    let g = null;
    for (const m of items) {
      const gg = q ? 'Найдено' : group(m.last);
      if (gg !== g) { g = gg; const h = el('div', 'chist-g'); h.append(el('span', '', g)); h.setAttribute('role', 'presentation'); L.append(h); }
      const run = !!(runR && runR.running && runR.rc === m.id), on = m.id === view;
      const r = el('div', 'crow' + (on ? ' on' : '') + (run ? ' run' : ''));
      r.dataset.id = m.id; r.id = 'crow-' + m.id; r.tabIndex = -1; r.setAttribute('role', 'option'); r.setAttribute('aria-selected', on);
      r.innerHTML = '<span class="crow-m"><b class="crow-t"></b><span class="crow-p"></span></span><span class="crow-r"><time></time><span class="crow-a"><button type="button" data-ha="ren" title="Переименовать (F2)" aria-label="Переименовать"><i class="pi"></i></button><button type="button" data-ha="del" title="Удалить (Del)" aria-label="Удалить"><i class="pi"></i></button></span></span>';
      const tt = r.querySelector('.crow-t'), pv = r.querySelector('.crow-p'), tm = r.querySelector('time');
      if (q) marked(tt, m.title, q); else tt.textContent = m.title;
      tt.title = m.title;
      if (!m.named) tt.classList.add('draft');
      if (m.hit) marked(pv, m.hit, q); else pv.textContent = m.prev || '';
      tm.dateTime = new Date(m.last).toISOString(); tm.title = full(m.last);
      tm.textContent = run ? 'работаю' : when(m.last);
      r.setAttribute('aria-label', m.title + (run ? ', Personal Computer работает здесь' : '') + (on ? ', открыт сейчас' : '') + ', ' + full(m.last));
      L.append(r);
    }
    const rs = rows();
    sel = keep ? rs.findIndex(x => x.dataset.id === keep) : -1;
    hl(false);
    foot();
  }
  function foot() {
    const n = P.querySelector('.chist-n');
    n.textContent = !loaded ? '' : q ? 'найдено: ' + items.length : items.length ? plural(items.length, 'чат', 'чата', 'чатов') : '';
    P.querySelector('.chist-new').classList.toggle('here', empty);
  }
  /* выбранная строка: подсветка и прокрутка; фокус — если управляют с клавиатуры */
  function hl(focus) {
    const rs = rows();
    rs.forEach((x, k) => x.classList.toggle('sel', k === sel));
    const r = rs[sel];
    if (r) { r.scrollIntoView({ block: 'nearest' }); if (focus) r.focus({ preventScroll: true }); }
    qi.setAttribute('aria-activedescendant', r ? r.id : '');
  }
  function move(d) {
    const rs = rows(); if (!rs.length) return;
    sel = sel < 0 ? (d > 0 ? 0 : rs.length - 1) : Math.max(0, Math.min(rs.length - 1, sel + d));
    hl(true);
  }

  /* ---- открыть, закрыть ---- */
  function show(on) {
    if (on === open) return;
    open = on; P.hidden = !on; btn.setAttribute('aria-expanded', on);
    if (on) {
      if ($('#jrn').getAttribute('aria-expanded') === 'true') $('#jclose').click();
      if (!$('#v-chat').classList.contains('on')) navTo('chat');
      sel = -1; draw(); load();
      /* на телефоне клавиатуру сами не открываем — список виден целиком */
      setTimeout(() => (fine.matches ? qi : P).focus({ preventScroll: true }), 30);
      window.sfx && sfx('key');
    } else if (editing) editing(false);
  }
  P.tabIndex = -1;
  btn.onclick = () => show(!open);
  P.querySelector('.wx').onclick = () => { show(false); btn.focus(); };
  document.addEventListener('pointerdown', e => { if (open && !P.contains(e.target) && !btn.contains(e.target) && !e.target.closest('#ask')) show(false); }, true);

  /* переключиться на чат: текст в поле ввода у каждого чата свой (черновик) */
  function go(id, stay) {
    if (!id) return;
    if (!stay) show(false);
    if (id === view) return;
    const i = $('#inp');
    drafts.set(view, i.value);
    view = id;
    i.value = drafts.get(id) || ''; drafts.delete(id); i.dispatchEvent(new Event('input'));
    if (es) { es.close(); es = null; }
    $('#msgs').classList.add('sw');
    connect();
    if (fine.matches && !stay) i.focus();
  }
  /* новый чат; уже в пустом — просто к полю ввода. stay — окно истории не закрывать (удалили открытый чат) */
  async function fresh(silent, stay) {
    if (!stay) show(false);
    if (!$('#v-chat').classList.contains('on')) navTo('chat');
    if (empty && !silent) { $('#inp').focus(); return; }
    try { go((await post('api/chats')).c, stay); }
    catch (e) { if (e.status === 401) check(); else add('e', esc('Новый чат не создался: ' + e.message)); }
    if (fine.matches && !stay) $('#inp').focus();
  }
  P.querySelector('.chist-new').onclick = () => fresh();

  /* ---- удалить (с «Вернуть»), переименовать ---- */
  const snack = el('div', 'snack'); snack.hidden = true; snack.setAttribute('role', 'status');
  $('#v-chat .mw').append(snack);
  let snT = 0;
  const unsnack = () => { clearTimeout(snT); snack.classList.add('out'); setTimeout(() => { snack.hidden = true; snack.classList.remove('out'); }, 250); };
  async function del(id) {
    const m = items.find(x => x.id === id); if (!m) return;
    const run = runR && runR.running && runR.rc === id;
    if (run && !await ask('Удалить чат', 'Personal Computer сейчас работает в этом чате. Остановить задачу и удалить чат?', null, 'Удалить')) return;
    const rs = rows(), k = rs.findIndex(x => x.dataset.id === id), r = rs[k];
    r && r.classList.add('gone');
    try { await api('api/chats/' + id, { method: 'DELETE' }); }
    catch (e) { r && r.classList.remove('gone'); if (e.status === 401) check(); else add('e', esc('Не удалился: ' + e.message)); return; }
    window.sfx && sfx('key');
    const was = id === view;
    items = items.filter(x => x.id !== id);
    sel = Math.min(k, items.length - 1);
    setTimeout(() => { if (!editing) { draw(); if (open && sel >= 0) hl(true); else if (open) qi.focus(); } }, 180);
    if (was) fresh(true, open);
    snack.innerHTML = '<span></span><button class="pbtn sm" type="button"><i class="pi"></i><span>Вернуть</span></button>';
    snack.firstChild.textContent = 'Чат «' + m.title + '» удалён';
    snack.hidden = false; clearTimeout(snT); snT = setTimeout(unsnack, 8000);
    snack.querySelector('button').onclick = async () => {
      unsnack();
      try { await post('api/chats/' + id + '/restore'); if (was) go(id, open); if (open) load(); }
      catch (e) { add('e', esc('Не получилось вернуть: ' + e.message)); }
    };
  }
  function rename(r) {
    if (editing) editing(false);
    const id = r.dataset.id, m = items.find(x => x.id === id), t = r.querySelector('.crow-t'); if (!m || !t) return;
    const inp = document.createElement('input');
    inp.className = 'crow-in'; inp.value = m.title; inp.maxLength = 80; inp.setAttribute('aria-label', 'Название чата'); inp.spellcheck = false;
    t.replaceWith(inp); r.classList.add('edit'); inp.focus(); inp.select();
    let done = false;
    editing = async ok => {
      if (done) return; done = true; editing = null;
      const v = inp.value.replace(/\s+/g, ' ').trim();
      r.classList.remove('edit');
      if (ok && v && v !== m.title) {
        Object.assign(m, { title: v, named: true });
        api('api/chats/' + id, { method: 'PATCH', json: { title: v } }).catch(e => { add('e', esc('Не переименовался: ' + e.message)); load(); });
        if (id === view) title = v;
      }
      draw();
      if (open) { sel = rows().findIndex(x => x.dataset.id === id); hl(true); }
    };
    inp.addEventListener('keydown', e => { e.stopPropagation(); if (e.key === 'Enter') { e.preventDefault(); editing && editing(true); } else if (e.key === 'Escape') { e.preventDefault(); editing && editing(false); } });
    inp.addEventListener('blur', () => editing && editing(true));
    inp.addEventListener('click', e => e.stopPropagation());
  }

  L.addEventListener('click', e => {
    const r = e.target.closest('.crow'); if (!r || r.classList.contains('edit')) return;
    const a = e.target.closest('[data-ha]');
    if (a) { e.stopPropagation(); if (a.dataset.ha === 'del') del(r.dataset.id); else rename(r); return; }
    go(r.dataset.id);
  });
  /* двойной клик по названию — переименовать */
  L.addEventListener('dblclick', e => { const r = e.target.closest('.crow'); if (r && e.target.closest('.crow-t')) { e.preventDefault(); rename(r); } });

  /* ---- поиск ---- */
  let qT = 0;
  qi.addEventListener('input', () => {
    qx.hidden = !qi.value;
    clearTimeout(qT);
    qT = setTimeout(() => { const v = qi.value.replace(/\s+/g, ' ').trim(); if (v === q) return; q = v; sel = -1; load(); }, 160);
  });
  qx.onclick = () => { qi.value = ''; qi.dispatchEvent(new Event('input')); qi.focus(); };

  /* ---- клавиатура ---- */
  P.addEventListener('keydown', e => {
    if (e.target.classList.contains('crow-in')) return;
    const inQ = e.target === qi, rs = rows(), r = rs[sel];
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); move(e.key === 'ArrowDown' ? 1 : -1); return; }
    if (e.key === 'Enter' && !e.isComposing) {
      if (r) { e.preventDefault(); go(r.dataset.id); }
      else if (inQ && rs.length) { e.preventDefault(); go(rs[0].dataset.id); }
      return;
    }
    if (inQ) return;
    if ((e.key === 'Delete' || (e.key === 'Backspace' && e.metaKey)) && r) { e.preventDefault(); del(r.dataset.id); return; }
    if (e.key === 'F2' && r) { e.preventDefault(); rename(r); return; }
    if (e.key === 'Home' || e.key === 'End') { e.preventDefault(); sel = e.key === 'Home' ? 0 : rs.length - 1; hl(true); return; }
    /* начали печатать в списке — это поиск */
    if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) { qi.focus(); }
  });
  /* Esc: сначала закрывает историю (а не останавливает задачу) */
  addEventListener('keydown', e => {
    if (e.key !== 'Escape' || !open || document.activeElement?.classList.contains('crow-in') || $('#ask').open) return;
    e.preventDefault(); e.stopImmediatePropagation();
    if (document.activeElement === qi && qi.value) { qi.value = ''; qi.dispatchEvent(new Event('input')); return; }
    show(false); btn.focus();
  }, true);
  /* Ctrl/⌘+K — история, Ctrl/⌘+Shift+O — новый чат (по коду клавиши: работает и в русской раскладке) */
  addEventListener('keydown', e => {
    if (!(e.ctrlKey || e.metaKey) || e.altKey || !me || $('#dlg').open || $('#ask').open || auth.open) return;
    if (e.code === 'KeyK' && !e.shiftKey) { e.preventDefault(); if (!open) show(true); else qi.focus(); }
    else if (e.code === 'KeyO' && e.shiftKey) { e.preventDefault(); fresh(); }
  });
  if (!fine.matches) P.querySelector('.chist-k').hidden = true;

  /* ---- события с сервера ---- */
  let chT = 0;
  return {
    open: go, fresh,
    /* на экране новый чат: подсветка в списке, название — в подсказке кнопки */
    shown(s) {
      title = s.title || ''; empty = !s.log.some(e => e.kind === 'user');
      btn.title = 'История чатов (Ctrl+K)' + (title ? ' · сейчас: «' + title + '»' : '');
      setTimeout(() => $('#msgs').classList.remove('sw'), 0);
      if (open) draw();
    },
    run(r) { runR = { ...(runR || {}), ...r }; if (open && !editing) draw(); },
    /* список поменялся (новое сообщение, название от модели, удаление в другой вкладке) */
    changed() {
      if (!open) return;
      clearTimeout(chT); chT = setTimeout(load, 150);
    },
    sent() { empty = false; foot(); },
  };
})();

/* ---------- старт ----------
   Сервер не ответил (перезапускается, обновляется, пропала сеть) — не висим на «подключаюсь…», а пробуем снова;
   экран загрузки показывает почему и сколько до следующей попытки */
let helloT = 0, tries = 0;
async function hello() {
  clearTimeout(helloT); helloT = 0;
  bt('go', 'link', tries ? 'попытка ' + (tries + 1) : undefined);
  const t0 = performance.now(), ms = () => Math.round(performance.now() - t0) + ' мс';
  try { me = (await api('api/me')).user; }
  catch (e) {
    if (e.status === 401) { me = null; bt('ok', 'link', 'пинг ' + ms()); showAuth(e.j); return; }
    const k = navigator.onLine === false ? 'offline' : !e.status ? 'down' : e.status >= 502 && e.status <= 504 ? 'restart' : 'http';
    const s = [1, 2, 3, 5, 5, 8, 10][Math.min(tries++, 6)];
    bt('wait', 'link', k, s, k === 'http' ? 'HTTP ' + e.status : '');
    setSt(k === 'offline' ? 'нет интернета' : 'сервер не отвечает', 'err');
    helloT = setTimeout(hello, s * 1000);
    return;
  }
  bt('ok', 'link', 'пинг ' + ms());
  bt('ok', 'auth', me.name);
  setSt('подключаюсь к серверу…', 'on');
  started();
}
addEventListener('online', () => { if (helloT) hello(); });
if (window.personalComputerBoot) personalComputerBoot.onRetry = () => { if (helloT) hello(); else if (me && !connected) { if (es) { es.close(); es = null; } connect(); } };
setSt('подключаюсь к серверу…', 'on');
hello();

/* ---------- сводка: долгое нажатие на компьютер ----------
   В чате только разговор, а как идёт работа, видно по облачку. Кому интересно больше, зажимает компьютер в шапке: открывается
   окно «Сводка» (server/public/insight.js) — заполненность контекстного окна и из чего оно состоит, токены, шаги и инструменты,
   размышления модели. Показывает тот чат, что открыт сейчас; пока окно открыто, события ниже (touch) его обновляют */
function openInsight() { const w = window.personalComputerInsight; if (w) w.open({ c: view || '' }); }
/* зажал ~0,6 с, не сдвигая палец — окно; обычное касание (погладить, клавиатура) не трогаем, а «клик» после зажатия глушим */
function longPress(el) {
  if (!el) return;
  let tm = 0, at = null, fired = false;
  const stop = () => { clearTimeout(tm); tm = 0; };
  el.addEventListener('pointerdown', e => { if (e.button > 0) return; fired = false; at = [e.clientX, e.clientY]; stop(); tm = setTimeout(() => { tm = 0; fired = true; navigator.vibrate && navigator.vibrate(15); openInsight(); }, 600); });
  el.addEventListener('pointermove', e => { if (tm && at && Math.hypot(e.clientX - at[0], e.clientY - at[1]) > 10) stop(); });
  ['pointerup', 'pointercancel', 'pointerleave'].forEach(k => el.addEventListener(k, stop));
  el.addEventListener('click', e => { if (fired) { fired = false; e.stopImmediatePropagation(); e.preventDefault(); } }, true);
  el.addEventListener('contextmenu', e => e.preventDefault());
  /* с клавиатуры: Enter или пробел на компьютере (он в порядке Tab) */
  el.addEventListener('keydown', e => { if ((e.key === 'Enter' || e.key === ' ') && !e.repeat && !e.ctrlKey && !e.metaKey && !e.altKey) { e.preventDefault(); openInsight(); } });
}
longPress(document.getElementById('room-cv'));
})();
