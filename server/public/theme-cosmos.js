/* Personal Computer · тема «Космос» (пятая): «Современная» под мутным стеклом на фоне живого космоса,
   а вместо ноутбука — нейроядро: живая нейросеть прямо на стекле панели.
   Отдельный файл, как pet-modern.js (страница остаётся в лимите 700 КБ): подключается из index.html сразу после pet-modern.js,
   отдаёт сервер (STATIC в server/lib/server.js), офлайн-кэш его хранит. Стили темы — в theme-cosmos.css.
   Как устроено:
   • тема хранится как «Современная» плюс флаг: cfg.theme='modern', cfg.cosmos=true, на <html> — data-theme="modern" и data-cosmos.
     Поэтому всё, что умеет «Современная» (векторные значки, светлое/тёмное оформление, терминал, сводка), работает и тут,
     а theme-cosmos.css только перекрашивает её в стекло и космос;
   • флаг ставится ещё в <head> (до отрисовки), карточка «Космос» добавляется в Настройки → Внешний вид, когда страница собрана;
   • компьютер: window.PCModern подменяется переключателем — в «Космосе» кадр рисует нейроядро, иначе прежний ноутбук.
     Мозг общий: состояния, позу (прыжки, наклоны), уровень контекста по-прежнему считает скрипт компьютера в index.html.
   Само нейроядро (WebGL: сеть из 180 нейронов, импульсы, свечение, глаз; поведение и свои звуки) — в theme-cosmos-core.js,
   живое небо за стеклом — в theme-cosmos-sky.js. Оба этот файл подгружает, только когда тема включена; пока ядро грузится,
   в углу тлеет одна искра.
   Наружу: window.PCModern (тот же интерфейс) и window.PCCosmos (cur — текущее состояние, по нему живёт небо) */
(()=>{
'use strict';
const de=document.documentElement,DKQ=matchMedia('(prefers-color-scheme: dark)');
const isOn=()=>de.dataset.cosmos!==undefined&&de.dataset.theme==='modern';
const isDark=()=>{const s=de.dataset.scheme;return s==='dark'||s!=='light'&&DKQ.matches};
/* флаг темы — до отрисовки, чтобы не мелькнула «Современная» */
try{const c=JSON.parse(localStorage.getItem('llmlinux')||'{}');if(c&&c.cosmos&&c.theme==='modern')de.dataset.cosmos=''}catch(e){}

/* кадр — тот же, что у ноутбука: размер в панели не меняется */
const LAP=window.PCModern,BOX=LAP?LAP.box:[75,68,106,92];
let cur='idle';
const core=()=>window.PCCosmosCore;
/* пока ядро грузится — одна тихая искра в центре */
function spark(g){const c=g.canvas,W=c.width,H=c.height,r=Math.min(W,H)*.3,d=isDark();
 g.setTransform(1,0,0,1,0,0);g.clearRect(0,0,W,H);
 const gr=g.createRadialGradient(W/2,H/2,0,W/2,H/2,r);gr.addColorStop(0,d?'rgba(200,210,255,.9)':'rgba(70,60,200,.8)');
 gr.addColorStop(.25,d?'rgba(110,120,255,.35)':'rgba(110,90,230,.28)');gr.addColorStop(1,'rgba(110,120,255,0)');g.fillStyle=gr;g.fillRect(W/2-r,H/2-r,r*2,r*2)}
function draw(c,o){cur=o.cur;load();const k=core();if(k)return k.draw(c,o);try{spark(c)}catch(e){}}
/* экран загрузки и окно обновления: то же ядро, в размер их холста */
function mirror(g){const k=core();if(k)return k.mirror(g);
 try{const c=g.canvas,r=c.getBoundingClientRect(),d=window.devicePixelRatio||1,W=Math.round(r.width*d),H=Math.round(r.height*d);if(W>0&&H>0&&(c.width!==W||c.height!==H)){c.width=W;c.height=H}spark(g)}catch(e){}}
/* клавиатуры и наклейки нет — любое касание гладит */
const hit=()=>'pc';
const NET={box:BOX,draw,hit,mirror,get cur(){return cur},dbg:()=>core()?core().dbg():{cur,form:'loading'}};
window.PCCosmos=NET;
/* переключатель: в «Космосе» рисует нейроядро, иначе — ноутбук «Современной» (кадр у них один и тот же) */
if(LAP)window.PCModern={box:LAP.box,draw:(c,o)=>isOn()?draw(c,o):LAP.draw(c,o),hit:(x,y,d)=>isOn()?hit(x,y,d):LAP.hit(x,y,d),
 mirror:g=>isOn()?mirror(g):LAP.mirror(g),dbg:()=>isOn()?NET.dbg():LAP.dbg(),laptop:LAP,cosmos:NET};

/* ================= ВЫБОР ТЕМЫ (Настройки → Компьютер → Внешний вид) ================= */
const SAY=['Добро пожаловать в космос!','Звёзды светят только для нас~','Нейроны искрятся — красота!','Невесомость… и стекло!'];
/* цвет полоски браузера: у стеклянной панели он полупрозрачный — даём сплошной цвет космоса */
const bar=()=>{const m=document.querySelector('meta[name=theme-color]');if(m&&isOn())m.content=isDark()?'#080c1a':'#f1effc'};
/* живое небо (WebGL) — theme-cosmos-sky.js, нейроядро — theme-cosmos-core.js; грузим, только когда тема включена.
   Ядро не загрузилось (нет сети) — пробуем снова не чаще раза в 15 секунд */
const sky=()=>{try{if(!isOn()||window.PCCosmosSky||sky.on||!document.head)return;sky.on=1;
 const s=document.createElement('script');s.src='theme-cosmos-sky.js';s.async=true;document.head.append(s)}catch(e){}};
function load(){try{if(!isOn()||core()||load.on||!document.head||Date.now()<(load.t||0))return;load.on=1;
 const s=document.createElement('script');s.src='theme-cosmos-core.js';s.async=true;s.onerror=()=>{load.on=0;load.t=Date.now()+15000;s.remove()};document.head.append(s)}catch(e){}}
new MutationObserver(()=>setTimeout(()=>{bar();sky();load()},0)).observe(de,{attributes:true,attributeFilter:['data-theme','data-scheme','data-cosmos']});
DKQ.addEventListener?.('change',()=>setTimeout(bar,0));
function ui(){const tg=document.querySelector('.tg');setTimeout(bar,0);if(!tg||tg.querySelector('[data-t=cosmos]'))return;
 /* cfg, save, applyTheme — общие переменные скрипта настроек в index.html */
 if(typeof cfg!=='object'||typeof save!=='function'||typeof applyTheme!=='function')return;
 const b=document.createElement('button');b.type='button';b.setAttribute('role','radio');b.dataset.t='cosmos';b.innerHTML='<i></i>Космос';tg.append(b);
 const mark=()=>{const c=isOn();tg.querySelectorAll('button').forEach(x=>{const v=c?x===b:x.dataset.t===de.dataset.theme;x.classList.toggle('on',v);x.setAttribute('aria-checked',v)})};
 b.onclick=()=>{cfg.theme='modern';cfg.cosmos=true;save();de.dataset.cosmos='';applyTheme('modern');mark();
  if(window.petTheme)petTheme('modern');if(window.petAction)petAction(SAY[Math.random()*SAY.length|0])};
 tg.querySelectorAll('button').forEach(x=>{if(x===b)return;const f=x.onclick;x.onclick=e=>{delete cfg.cosmos;delete de.dataset.cosmos;if(f)f.call(x,e);mark()}});
 mark()}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',ui);else ui();
sky();load();
})();
