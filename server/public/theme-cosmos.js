/* Personal Computer · тема «Космос» (пятая): «Современная» под мутным стеклом на фоне живого космоса,
   а вместо ноутбука — светящаяся нейросеть.
   Отдельный файл, как pet-modern.js (страница остаётся в лимите 700 КБ): подключается из index.html сразу после pet-modern.js,
   отдаёт сервер (STATIC в server/lib/server.js), офлайн-кэш его хранит. Стили темы — в theme-cosmos.css.
   Как устроено:
   • тема хранится как «Современная» плюс флаг: cfg.theme='modern', cfg.cosmos=true, на <html> — data-theme="modern" и data-cosmos.
     Поэтому всё, что умеет «Современная» (векторные значки, светлое/тёмное оформление, терминал, сводка), работает и тут,
     а theme-cosmos.css только перекрашивает её в стекло и космос;
   • флаг ставится ещё в <head> (до отрисовки), карточка «Космос» добавляется в Настройки → Внешний вид, когда страница собрана;
   • компьютер: window.PCModern подменяется переключателем — в «Космосе» кадр рисует нейросеть (ниже), иначе прежний ноутбук.
     Мозг общий: состояния, частицы, позу (прыжки, наклоны) по-прежнему считает скрипт компьютера в index.html.
   Нейросеть: узлы на пружинах собираются в фигуру под каждое состояние (сфера-мозг, слои сети, спираль ДНК, сердце, кольцо,
   галочка, крест, галактика, поток, эквалайзер…), связи — между близкими узлами, по ним бегут импульсы и зажигают узлы;
   цвета переливаются, в центре дышит ядро (его цвет, как раньше экран, показывает заполненность контекста).
   При «Уменьшить движение» в системе всё замирает. Живое небо за стеклом — theme-cosmos-sky.js (WebGL), этот файл подгружает его, когда тема включена.
   Наружу: window.PCModern (тот же интерфейс) и window.PCCosmos (cur — текущее состояние, по нему живёт небо) */
(()=>{
'use strict';
const de=document.documentElement,RM=matchMedia('(prefers-reduced-motion: reduce)'),DKQ=matchMedia('(prefers-color-scheme: dark)');
const isOn=()=>de.dataset.cosmos!==undefined&&de.dataset.theme==='modern';
const isDark=()=>{const s=de.dataset.scheme;return s==='dark'||s!=='light'&&DKQ.matches};
/* флаг темы — до отрисовки, чтобы не мелькнула «Современная» */
try{const c=JSON.parse(localStorage.getItem('llmlinux')||'{}');if(c&&c.cosmos&&c.theme==='modern')de.dataset.cosmos=''}catch(e){}

const clamp=(v,a,b)=>v<a?a:v>b?b:v,lerp=(a,b,k)=>a+(b-a)*k,fract=x=>x-Math.floor(x);
const hash=n=>fract(Math.sin(n*127.1+311.7)*43758.5453);
const TAU=Math.PI*2,RAD=Math.PI/180;
const SANS='-apple-system,BlinkMacSystemFont,"SF Pro Text","Segoe UI Variable Text","Segoe UI",Roboto,"Helvetica Neue",Arial,sans-serif';

/* ================= ГЕОМЕТРИЯ =================
   Сцена — в тех же единицах, что у компьютера (стоит в CX, DESK), кадр — тот же, что у ноутбука, поэтому размер в панели
   не меняется. Нейросеть — шар радиусом R вокруг (CX, CY); фигуры задаются в единичных координатах (y — вниз) */
const CX=128,DESK=156,BOX=[CX-53,68,106,92],CY=DESK-42,R=31;
const N=26;
/* равномерная сфера (спираль Фибоначчи) — «мозг» в покое */
const SPH=Array.from({length:N},(_,i)=>{const y=1-2*(i+.5)/N,r=Math.sqrt(1-y*y),a=i*2.39996;return[Math.cos(a)*r,y,Math.sin(a)*r]});
/* слои сети: 4-6-6-6-4 узла, чуть изогнуты в глубину */
const LAYERS=[4,6,6,6,4],LAY=[],LCOL=[];
LAYERS.forEach((n,c)=>{for(let j=0;j<n;j++){const x=(c-2)*.5,y=(j-(n-1)/2)*.36;LAY.push([x,y,-.28*x*x+.18*Math.sin(j*1.7+c)]);LCOL.push(c)}});
/* сердце — по контуру, в два слоя глубины */
const HEART=(()=>{const pts=[];for(let k=0;k<=96;k++){const s=k/96*TAU;pts.push([Math.pow(Math.sin(s),3)*16/16.5,-(13*Math.cos(s)-5*Math.cos(2*s)-2*Math.cos(3*s)-Math.cos(4*s))/15-.08])}
 return along(pts,N,0).map((p,i)=>[p[0],p[1],.14*Math.sin(i/N*TAU*2)])})();
/* ломаная по точкам, равномерно (галочка, крест) */
function along(pts,n,off){const seg=[];let L=0;for(let k=1;k<pts.length;k++){const d=Math.hypot(pts[k][0]-pts[k-1][0],pts[k][1]-pts[k-1][1]);seg.push(d);L+=d}
 return Array.from({length:n},(_,i)=>{let s=(i+.5)/n*L,k=0;while(k<seg.length-1&&s>seg[k]){s-=seg[k];k++}const q=clamp(s/seg[k],0,1),a=pts[k],b=pts[k+1];return[lerp(a[0],b[0],q),lerp(a[1],b[1],q),off]})}
const CHECK=[...along([[-.85,.02],[-.3,.58],[.88,-.62]],13,.17),...along([[-.85,.02],[-.3,.58],[.88,-.62]],13,-.17)];
const CROSS=[...along([[-.75,-.75],[.75,.75]],13,0),...along([[.75,-.75],[-.75,.75]],13,0)];
/* связи, которые есть у фигуры всегда, кроме «близких»: перекладины спирали */
const RUNG=i=>i^1;

/* фигуры: (i, t, a) → [x, y, z, видимость]; t — время фигуры, a — сила (рот, когда говорит) */
const FORM={
 sphere:(i,t)=>{const p=SPH[i],k=1+.045*Math.sin(t*1.3+p[1]*2);return[p[0]*k,p[1]*k,p[2]*k,1]},
 burst:(i,t)=>{const p=SPH[i],k=1.16+.1*Math.sin(t*7+i);return[p[0]*k,p[1]*k-.06*Math.abs(Math.sin(t*6)),p[2]*k,1]},
 ripple:(i,t,a)=>{const p=SPH[i],k=1+(.08+.22*a)*Math.sin(p[1]*4-t*7);return[p[0]*k,p[1]*k,p[2]*k,1]},
 cluster:(i,t)=>{const p=SPH[i],k=.5+.05*Math.sin(t*.9);return[p[0]*k,p[1]*k+.25,p[2]*k,1]},
 drop:(i,t)=>{const p=SPH[i],sag=p[1]>0?p[1]*.35:0;return[p[0]*(.9-sag*.4),p[1]*.85+.18+sag+.03*Math.sin(t*1.1+i),p[2]*.9,1]},
 scatter:(i,t)=>{const p=SPH[i],k=1.25+.18*Math.sin(t*1.7+i*1.3);return[p[0]*k+.08*Math.sin(t*2.3+i),p[1]*k+.08*Math.cos(t*1.9+i*2),p[2]*k,1]},
 layers:(i,t)=>{const p=LAY[i];return[p[0],p[1]+.035*Math.sin(t*2+i),p[2],1]},
 heart:(i,t)=>{const p=HEART[i],b=Math.pow(Math.max(0,Math.sin(t*5.2)),6)*.09+1;return[p[0]*b,p[1]*b,p[2],1]},
 ring:(i)=>{const a=i/N*TAU,r=i%2?.8:1;return[Math.cos(a)*r,Math.sin(a)*r,i%2?.14:-.14,1]},
 helix:(i,t)=>{const k=i>>1,u=k/(N/2-1),a=u*TAU*1.6+(i&1)*Math.PI;return[Math.cos(a)*.52,-1.05+u*2.1,Math.sin(a)*.52,1]},
 check:i=>[CHECK[i][0],CHECK[i][1],CHECK[i][2],1],
 cross:(i,t)=>{const p=CROSS[i],j=Math.sin(t*31+i*7)>.82?.12:0;return[p[0]+j,p[1],p[2]+(i%2?.1:-.1),1]},
 galaxy:(i)=>{const u=(i+.5)/N,r=.18+u*.95,a=u*7.2+(i&1)*Math.PI;return[Math.cos(a)*r,(hash(i)-.5)*.12,Math.sin(a)*r,1]},
 /* поток (загрузка/отдача): узлы едут по трём дорожкам, у краёв гаснут; d — направление (1 вниз, −1 вверх) */
 down:(i,t)=>stream(i,t,1),up:(i,t)=>stream(i,t,-1),
 /* эквалайзер: столбики, верх и низ каждого */
 wave:(i,t,a)=>{const c=i>>1,x=(c-6)*.165,h=.12+.75*Math.abs(Math.sin(t*(2.2+c*.37)+c*1.9))*(.55+.45*a);return[x,(i&1?h:-h)*.95,.1*Math.sin(c),1]},
 grid:(i,t)=>{if(i>=24)return[0,0,0,0];const c=i%6,r=(i/6|0);return[(c-2.5)*.38,(r-1.5)*.42,.05*Math.sin(t*1.4+c),1]}};
function stream(i,t,d){const lane=i%3,s=fract(hash(i)+t*.42*(1+lane*.15)),y=(d>0?s:1-s)*2.3-1.15;return[(lane-1)*.42+.06*Math.sin(t*2+i),y,(hash(i+9)-.5)*.2,Math.sin(s*Math.PI)]}

/* ================= НАСТРОЕНИЯ: фигура и характер под каждое состояние =================
   f — фигура, h — оттенок, hs — разброс оттенков (≥300 — радуга), hv — скорость перелива (°/с), sp — вращение (рад/с),
   wob — покачивание вместо вращения, pi — наклон, pr — импульсов в секунду, ch — вероятность, что импульс побежит дальше,
   dir — куда бегут импульсы (x — вперёд по слоям, up/down, out — от ядра), jit — дрожь, dim — яркость, core — ядро, fx — эффект */
const BASE={f:'sphere',h:262,hs:150,hv:22,sp:.35,wob:0,pi:.32,pr:1.6,ch:.35,dir:null,jit:0,dim:1,core:1,fx:null,th:.95,a:0};
const MOOD={
 idle:{},
 happy:{f:'burst',hs:360,hv:70,sp:1.2,pr:6,ch:.55,fx:'sparks'},
 hello:{f:'ripple',h:300,hs:200,sp:.9,pr:4,dir:'out',fx:'ripples'},
 listening:{f:'ring',h:172,hs:50,sp:.25,wob:0,pi:.15,pr:3,dir:'out',fx:'ripples',th:.45,core:1.15},
 talking:{f:'ripple',h:282,hs:110,sp:.55,pr:5,dir:'out',a:1},
 answer:{f:'ripple',h:270,hs:140,hv:40,sp:.6,pr:6,dir:'out',a:.6},
 waiting:{h:225,hs:70,sp:.2,pr:.4,fx:'beat'},
 laugh:{f:'burst',hs:360,hv:120,sp:1.6,pr:7,ch:.6,jit:.03,fx:'sparks'},
 wink:{h:305,hs:90,sp:.8,pr:3,fx:'sweep'},
 love:{f:'heart',h:336,hs:28,sp:0,wob:.55,pi:.1,pr:4,ch:.7,th:.5,core:.7,fx:'hearts'},
 thinking:{f:'layers',h:236,hs:80,sp:0,wob:.4,pi:.1,pr:6,ch:.85,dir:'x',th:.75,core:.55},
 planning:{f:'layers',h:205,hs:70,sp:0,wob:.4,pi:.1,pr:5,ch:.85,dir:'x',th:.75,core:.55},
 processing:{f:'layers',h:252,hs:90,sp:0,wob:.35,pi:.1,pr:8,ch:.9,dir:'x',th:.75,core:.55},
 analyzing:{f:'layers',h:192,hs:60,sp:0,wob:.35,pi:.1,pr:7,ch:.9,dir:'x',th:.75,core:.55,fx:'scan'},
 calculating:{f:'layers',h:46,hs:34,sp:0,wob:.35,pi:.1,pr:8,ch:.9,dir:'x',th:.75,core:.55},
 delegating:{f:'layers',h:276,hs:70,sp:0,wob:.5,pi:.1,pr:6,ch:.7,dir:'x',th:.75,core:.55,fx:'ripples'},
 translating:{f:'layers',h:180,hs:200,hv:60,sp:0,wob:.4,pi:.1,pr:6,ch:.85,dir:'x',th:.75,core:.55},
 memory:{f:'galaxy',h:292,hs:80,sp:.55,pi:1.05,pr:3,ch:.5,th:.55},
 shell:{f:'helix',h:150,hs:40,sp:1.2,pi:.12,pr:4,ch:.7,dir:'up',th:.62,core:.4},
 terminal:{f:'helix',h:140,hs:30,sp:1,pi:.12,pr:3,ch:.7,dir:'up',th:.62,core:.4},
 coding:{f:'helix',h:172,hs:70,sp:1.4,pi:.12,pr:6,ch:.8,dir:'up',th:.62,core:.4},
 building:{f:'helix',h:36,hs:40,sp:1.3,pi:.12,pr:6,ch:.8,dir:'up',th:.62,core:.4},
 testing:{f:'helix',h:166,hs:30,sp:1,pi:.12,pr:4,ch:.7,dir:'up',th:.62,core:.4,fx:'scan'},
 debugging:{f:'helix',h:40,hs:26,sp:.7,pi:.12,pr:4,ch:.6,th:.62,core:.4,jit:.025,fx:'scan'},
 writing:{f:'wave',h:300,hs:70,sp:0,wob:.3,pi:.15,pr:4,ch:.7,dir:'x',th:.4,core:.35,a:.3},
 drawing:{f:'galaxy',hs:360,hv:110,sp:.9,pi:1,pr:5,ch:.6,th:.55},
 searching:{f:'galaxy',h:200,hs:60,sp:1.3,pi:1.05,pr:3,ch:.4,th:.55,fx:'radar'},
 browsing:{f:'galaxy',h:188,hs:90,sp:.9,pi:.95,pr:4,ch:.5,th:.55},
 reading:{f:'grid',h:205,hs:50,sp:0,wob:.25,pi:.45,pr:2,ch:.4,th:.5,core:.35,fx:'scan'},
 calendar:{f:'grid',h:200,hs:60,sp:0,wob:.25,pi:.45,pr:2,ch:.4,th:.5,core:.35},
 downloading:{f:'down',h:205,hs:40,sp:0,wob:.3,pi:.1,pr:5,ch:.8,dir:'down',th:.62,core:.5},
 uploading:{f:'up',h:286,hs:50,sp:0,wob:.3,pi:.1,pr:5,ch:.8,dir:'up',th:.62,core:.5},
 sending:{f:'up',h:318,hs:50,sp:0,wob:.3,pi:.1,pr:5,ch:.8,dir:'up',th:.62,core:.5},
 music:{f:'wave',hs:360,hv:90,sp:0,wob:.3,pi:.15,pr:5,ch:.6,th:.4,core:.4,a:1},
 success:{f:'check',h:142,hs:44,sp:0,wob:.35,pi:.1,pr:6,ch:.8,th:.38,core:.6,fx:'burst'},
 error:{f:'cross',h:356,hs:16,hv:0,sp:0,wob:.2,pi:.1,pr:5,ch:.5,th:.38,core:.6,jit:.05,fx:'glitch'},
 stopped:{f:'cluster',h:222,hs:40,sp:.12,pr:.5,dim:.65,th:.44},
 confused:{f:'scatter',h:280,hs:140,sp:-.4,wob:0,pr:3,ch:.3,th:1},
 surprised:{f:'burst',h:192,hs:130,sp:.6,pr:6,dir:'out',fx:'ripples'},
 sad:{f:'drop',h:215,hs:26,hv:8,sp:.12,pr:.8,ch:.2,dim:.75,dir:'down'},
 angry:{h:4,hs:16,hv:0,sp:2.4,pr:8,ch:.7,jit:.04,fx:'glitch'},
 scared:{f:'cluster',h:258,hs:40,sp:.3,pr:2,jit:.05,dim:.85,th:.44},
 dance:{f:'ripple',hs:360,hv:140,sp:2,pr:7,ch:.6,a:.8,fx:'sparks'},
 coffee:{h:28,hs:30,sp:.3,pr:1.5},
 overheat:{f:'scatter',h:16,hs:34,hv:0,sp:.5,pr:6,dir:'up',jit:.03,th:1},
 sleeping:{f:'cluster',h:244,hs:36,hv:6,sp:.07,pr:.25,ch:.2,dim:.4,th:.44,core:.6},
 cool:{h:196,hs:70,sp:.6,pr:2.5},
 reboot:{f:'ring',h:212,hs:60,sp:0,pi:.15,pr:2,th:.45,fx:'loader'},
 update:{f:'ring',h:198,hs:90,sp:0,pi:.15,pr:3,th:.45,fx:'loader'},
 bsod:{f:'grid',h:222,hs:6,hv:0,sp:0,pi:.3,pr:1,th:.5,core:.3,dim:.9},
 screensaver:{f:'galaxy',hs:360,hv:30,sp:.25,pi:1.1,pr:1.5,dim:.7,th:.55},
 game:{f:'burst',hs:360,hv:80,sp:1,pr:5},
 pong:{f:'burst',hs:360,hv:80,sp:1,pr:5},
 poke:{f:'burst',h:320,hs:160,sp:1.6,pr:6,dir:'out',fx:'ripples'},
 matrix:{f:'down',h:128,hs:12,hv:0,sp:0,wob:.3,pi:.1,pr:6,ch:.8,dir:'down',th:.62,core:.3},
 demo:{f:'galaxy',hs:360,hv:90,sp:1.2,pi:1,pr:6,th:.55,fx:'sparks'},
 credits:{f:'galaxy',hs:360,hv:40,sp:.5,pi:1,pr:3,th:.55},
 rmrf:{f:'scatter',h:2,hs:20,sp:.2,pr:5,dir:'down',jit:.06,fx:'glitch',th:1},
 sudo:{h:46,hs:30,sp:.8,pr:4,fx:'sweep'},
 cheat:{f:'burst',hs:360,hv:160,sp:2,pr:8,fx:'sparks'},
 party:{f:'burst',hs:360,hv:200,sp:2.2,pr:9,ch:.6,fx:'sparks'}};
const mood=c=>Object.assign({},BASE,MOOD[c]||{});

/* ================= СОСТОЯНИЕ ================= */
const nodes=Array.from({length:N},(_,i)=>({p:SPH[i].slice(),v:[0,0,0],a:1,fl:0,sz:.75+.55*hash(i+3),ph:hash(i+17)*TAU,sx:0,sy:0,ds:1,dz:0,on:1}));
const ST={T:0,cur:'',m:mood('idle'),t0:0,yaw:0,pitch:.32,H:262,HS:150,dim:1,core:1,th:.95,amp:0,
 pose:{bx:0,by:0,rot:0,sx:1,sy:1},pulses:[],waves:[],acc:0,last:null,cost:0,mirK:0,mirT:-9,fxT:0};
let K=1,DARK=true;

/* оттенок узла: переливается со временем; у радуги — по кругу */
function hueOf(i,x){const hs=ST.HS,t=ST.T;
 if(hs>=300)return ST.H+360*fract(i/N+t*ST.m.hv/360);
 return ST.H+hs*.5*Math.sin(i*2.39996+t*ST.m.hv*RAD+x*1.2)}
const col=(h,l,a)=>'hsla('+(((h%360)+360)%360).toFixed(0)+','+(DARK?100:88)+'%,'+l+'%,'+a.toFixed(3)+')';

/* светящиеся «искры» узлов — рисуются один раз на оттенок и тему, дальше — drawImage */
const GLOW=new Map();
function glow(h){const q=(Math.round((((h%360)+360)%360)/6)*6)%360,k=(DARK?'d':'l')+q;let c=GLOW.get(k);if(c)return c;
 c=document.createElement('canvas');c.width=c.height=64;const g=c.getContext('2d'),gr=g.createRadialGradient(32,32,0,32,32,32);
 if(DARK){gr.addColorStop(0,'hsla('+q+',100%,96%,1)');gr.addColorStop(.16,'hsla('+q+',100%,74%,.9)');gr.addColorStop(.42,'hsla('+q+',100%,62%,.3)');gr.addColorStop(1,'hsla('+q+',100%,58%,0)')}
 else{gr.addColorStop(0,'hsla('+q+',95%,66%,1)');gr.addColorStop(.18,'hsla('+q+',92%,54%,.82)');gr.addColorStop(.45,'hsla('+q+',90%,58%,.2)');gr.addColorStop(1,'hsla('+q+',90%,60%,0)')}
 g.fillStyle=gr;g.fillRect(0,0,64,64);GLOW.set(k,c);return c}
const sprite=(c,h,x,y,s,a)=>{if(a<=.003||s<=0)return;c.globalAlpha=Math.min(1,a);c.drawImage(glow(h),x-s,y-s,s*2,s*2)};

/* ================= ОБНОВЛЕНИЕ ================= */
function setMood(cur){const m=mood(cur);
 if(ST.cur&&ST.cur!==cur&&!RM.matches){ST.waves.push({t:0,h:m.h,big:1});for(const n of nodes){const k=.9+hash(n.ph)*1.2;n.v[0]+=n.p[0]*k;n.v[1]+=n.p[1]*k;n.v[2]+=n.p[2]*k}}
 ST.cur=cur;ST.m=m;ST.t0=ST.T}

/* соседи (по близости в пространстве) — заново каждый кадр: связи сами перестраиваются, когда меняется фигура */
let EDGES=[];const ADJ=Array.from({length:N},()=>[]);
function links(){EDGES=[];ADJ.forEach(a=>a.length=0);const th=ST.th,f=ST.m.f;
 for(let i=0;i<N;i++){const a=nodes[i];if(a.a<.05)continue;for(let j=i+1;j<N;j++){const b=nodes[j];if(b.a<.05)continue;
  if(f==='layers'&&LCOL[i]===LCOL[j])continue;
  let d=Math.hypot(a.p[0]-b.p[0],a.p[1]-b.p[1],a.p[2]-b.p[2]),w=1-d/th;
  if(f==='helix'&&RUNG(i)===j)w=Math.max(w,.55);
  if(w<=0)continue;EDGES.push([i,j,w]);ADJ[i].push(j);ADJ[j].push(i)}}}

/* импульс: бежит по связи, зажигает узел и с вероятностью ch бежит дальше — по направлению настроения */
function nextFrom(i,from){const m=ST.m,adj=ADJ[i].filter(j=>j!==from);if(!adj.length)return-1;
 if(m.dir){const p=nodes[i].p,sc=j=>{const q=nodes[j].p;switch(m.dir){case'x':return q[0]-p[0];case'up':return p[1]-q[1];case'down':return q[1]-p[1];
  default:return Math.hypot(q[0],q[1],q[2])-Math.hypot(p[0],p[1],p[2])}};
  const fw=adj.filter(j=>sc(j)>.02);if(fw.length)return fw[Math.random()*fw.length|0];if(m.dir==='x'||m.dir==='down'||m.dir==='up')return-1}
 return adj[Math.random()*adj.length|0]}
function spawn(i){const m=ST.m;if(i<0){if(m.dir==='x'){const s=nodes.map((n,k)=>k).filter(k=>LCOL[k]===0||m.f!=='layers'&&nodes[k].p[0]<-.4);i=s.length?s[Math.random()*s.length|0]:0}
 else if(m.dir==='up'){const s=nodes.map((n,k)=>k).filter(k=>nodes[k].p[1]>.3);i=s.length?s[Math.random()*s.length|0]:0}
 else if(m.dir==='down'){const s=nodes.map((n,k)=>k).filter(k=>nodes[k].p[1]<-.3);i=s.length?s[Math.random()*s.length|0]:0}
 else i=Math.random()*N|0}
 const j=nextFrom(i,-1);if(j<0||ST.pulses.length>40)return;ST.pulses.push({a:i,b:j,t:0,d:.28+Math.random()*.22})}

function update(o){const dt=clamp(o.dt||.04,0,.2),rm=RM.matches;ST.T=o.T||0;
 if(o.cur!==ST.cur)setMood(o.cur);
 const m=ST.m,t=ST.T-ST.t0,ft=rm?0:ST.T;
 /* плавная смена цвета, разброса, яркости, порога связей */
 const kk=Math.min(1,dt*(rm?60:3.2));let dh=((m.h-ST.H+540)%360)-180;ST.H+=dh*kk;ST.HS=lerp(ST.HS,m.hs,kk);ST.dim=lerp(ST.dim,m.dim,kk);ST.core=lerp(ST.core,m.core,kk);ST.th=lerp(ST.th,m.th,kk);
 const mo=o.d&&o.d.face&&typeof o.d.face.mo==='number'?o.d.face.mo:0;ST.amp=lerp(ST.amp,m.a*(o.cur==='talking'?mo:.6+.4*Math.sin(ST.T*3)),Math.min(1,dt*12));
 /* поворот: вращение или покачивание; наклон — к нужному */
 if(!rm){if(m.wob){const target=Math.sin(ST.T*.9)*m.wob;ST.yaw+=(((target-ST.yaw+Math.PI)%TAU+TAU)%TAU-Math.PI)*Math.min(1,dt*2.5)}else ST.yaw+=m.sp*dt}
 else if(m.wob)ST.yaw=0;
 ST.pitch=lerp(ST.pitch,m.pi,Math.min(1,dt*(rm?60:3)));
 /* узлы — на пружинах к своей точке фигуры */
 const F=FORM[m.f]||FORM.sphere,steps=Math.ceil(dt/.016);
 for(let i=0;i<N;i++){const n=nodes[i],q=F(i,ft,ST.amp);let tx=q[0],ty=q[1],tz=q[2];
  if(m.jit&&!rm){tx+=(Math.random()-.5)*m.jit*2;ty+=(Math.random()-.5)*m.jit*2}
  n.a=lerp(n.a,q[3],Math.min(1,dt*6));
  if(rm||Math.hypot(tx-n.p[0],ty-n.p[1],tz-n.p[2])>1.3&&(m.f==='down'||m.f==='up')){n.p=[tx,ty,tz];n.v=[0,0,0];if(m.f==='down'||m.f==='up')n.a=0;continue}
  for(let s=0;s<steps;s++){const h=dt/steps;for(let k=0;k<3;k++){const tg=k===0?tx:k===1?ty:tz,acc=95*(tg-n.p[k])-11*n.v[k];n.v[k]+=acc*h;n.p[k]+=n.v[k]*h}}
  n.fl=Math.max(0,n.fl-dt*2.4)}
 links();
 /* импульсы */
 if(!rm){ST.acc+=m.pr*dt;while(ST.acc>=1){ST.acc-=1;spawn(-1)}
  for(let k=ST.pulses.length-1;k>=0;k--){const p=ST.pulses[k];p.t+=dt/p.d;if(p.t>=1){nodes[p.b].fl=1;ST.pulses.splice(k,1);if(Math.random()<m.ch){const j=nextFrom(p.b,p.a);if(j>=0)ST.pulses.push({a:p.b,b:j,t:0,d:.25+Math.random()*.2})}}}
 }else ST.pulses.length=0;
 /* эффекты */
 for(let k=ST.waves.length-1;k>=0;k--){ST.waves[k].t+=dt/(ST.waves[k].big?.8:1.4);if(ST.waves[k].t>=1)ST.waves.splice(k,1)}
 if(!rm){const fxp={ripples:.7,burst:.45,beat:1.1,hearts:.9}[m.fx];if(fxp&&ST.T-ST.fxT>fxp){ST.fxT=ST.T;ST.waves.push({t:0,h:m.h});
  if(m.fx==='beat'||m.fx==='burst')for(let i=0;i<N;i++)if(Math.random()<.35)nodes[i].fl=Math.max(nodes[i].fl,.8)}}
 /* поза из основного скрипта (прыжки, наклоны, сжатие) — сглаженно */
 const d=o.d||{},pz=ST.pose,pk=Math.min(1,dt*16);pz.bx=lerp(pz.bx,d.bx||0,pk);pz.by=lerp(pz.by,d.by||0,pk);pz.rot=lerp(pz.rot,d.rot||0,pk);pz.sx=lerp(pz.sx,d.sx||1,pk);pz.sy=lerp(pz.sy,d.sy||1,pk);
 void t}

/* ================= КАРТИНКА ================= */
function project(){const cy=Math.cos(ST.yaw),sy=Math.sin(ST.yaw),cp=Math.cos(ST.pitch),sp=Math.sin(ST.pitch),glitch=ST.m.fx==='glitch'&&!RM.matches&&Math.sin(ST.T*23)>.55;
 for(let i=0;i<N;i++){const n=nodes[i],[x,y,z]=n.p,x1=x*cy-z*sy,z1=x*sy+z*cy,y1=y*cp-z1*sp,z2=y*sp+z1*cp,ds=1/(1-z2*.22);
  n.sx=x1*R*ds+(glitch&&Math.abs(y1-Math.sin(ST.T*9)*.6)<.22?(hash(i+Math.floor(ST.T*14))-.5)*9:0);n.sy=y1*R*ds;n.ds=ds;n.dz=z2}}

function render(c,o){const m=ST.m,pz=ST.pose,P=o.power??1,dim=ST.dim*clamp(P,.25,1);
 const sm=RM.matches?0:o.shake||0,shx=sm*(Math.sin(ST.T*91)+Math.sin(ST.T*57))*.5,shy=sm*(Math.sin(ST.T*77)+Math.sin(ST.T*43))*.5;
 project();
 c.save();c.translate(CX+pz.bx+shx,CY+pz.by+shy);c.rotate(pz.rot);c.scale(pz.sx,pz.sy);
 const comp=DARK?'lighter':'source-over';
 /* мягкий ореол за сетью — цветом настроения */
 const coreH=coreHue(o),gr=c.createRadialGradient(0,0,0,0,0,R*1.35);gr.addColorStop(0,col(coreH,DARK?55:70,(DARK?.22:.2)*dim*ST.core));gr.addColorStop(1,col(coreH,60,0));
 c.globalCompositeOperation='source-over';c.fillStyle=gr;c.beginPath();c.arc(0,0,R*1.35,0,TAU);c.fill();
 /* волны от ядра (смена состояния, звук, сердцебиение, успех) */
 for(const w of ST.waves){const r=R*(.15+w.t*(w.big?1.35:1.1)),a=(1-w.t)*(w.big?.55:.4)*dim;c.strokeStyle=col(w.h,DARK?72:50,a);c.lineWidth=(w.big?1.1:.7)*(1-w.t*.5);c.beginPath();c.arc(0,0,r,0,TAU);c.stroke()}
 c.globalCompositeOperation=comp;
 /* связи */
 c.lineCap='round';
 for(const[i,j,w]of EDGES){const a=nodes[i],b=nodes[j],al=Math.pow(w,.7)*Math.min(a.a,b.a)*(.45+.35*((a.dz+b.dz)/2+1)/2)*dim*(1+.8*Math.max(a.fl,b.fl));
  if(al<.01)continue;c.strokeStyle=col(hueOf(i,a.p[0]),DARK?68:46,Math.min(1,al*(DARK?.8:.75)));c.lineWidth=(.45+.25*w)*(a.ds+b.ds)/2;c.beginPath();c.moveTo(a.sx,a.sy);c.lineTo(b.sx,b.sy);c.stroke()}
 /* лучи от ядра к ближним узлам */
 if(ST.core>.05){const cr=.85;for(let i=0;i<N;i++){const n=nodes[i],d=Math.hypot(n.p[0],n.p[1],n.p[2]);if(d>cr||n.a<.1)continue;const al=(1-d/cr)*.35*ST.core*dim*n.a;c.strokeStyle=col(coreH,DARK?70:48,al);c.lineWidth=.4;c.beginPath();c.moveTo(0,0);c.lineTo(n.sx,n.sy);c.stroke()}}
 /* эффекты поверх сети */
 fx(c,m,dim);
 /* импульсы — яркие капли с хвостиком */
 for(const p of ST.pulses){const a=nodes[p.a],b=nodes[p.b],k=p.t,x=lerp(a.sx,b.sx,k),y=lerp(a.sy,b.sy,k),h=hueOf(p.b,b.p[0])+20,tx=lerp(a.sx,b.sx,Math.max(0,k-.3)),ty=lerp(a.sy,b.sy,Math.max(0,k-.3));
  c.strokeStyle=col(h,DARK?80:50,.55*dim);c.lineWidth=.9;c.beginPath();c.moveTo(tx,ty);c.lineTo(x,y);c.stroke();sprite(c,h,x,y,3.6,.95*dim)}
 /* узлы — от дальних к ближним */
 const ord=nodes.map((n,i)=>i).sort((i,j)=>nodes[i].dz-nodes[j].dz);
 for(const i of ord){const n=nodes[i];if(n.a<.02)continue;let a=(.5+.5*(n.dz+1)/2)*dim*n.a;
  if(m.fx==='loader'){const ang=Math.atan2(n.p[1],n.p[0]),hd=((ang-ST.T*5)%TAU+TAU)%TAU;a*=.25+.75*Math.pow(1-hd/TAU,2)}
  const h=hueOf(i,n.p[0]),s=n.sz*n.ds*(1+n.fl*.9),tw=RM.matches?1:.85+.15*Math.sin(ST.T*3+n.ph);
  sprite(c,h,n.sx,n.sy,(DARK?6.2:5.2)*s*tw,a*(DARK?.9:.75));
  c.globalAlpha=1;c.fillStyle=DARK?col(h,92,Math.min(1,a*1.1)):col(h,40,Math.min(1,a));c.beginPath();c.arc(n.sx,n.sy,.95*s,0,TAU);c.fill()}
 /* ядро — дышит; когда говорит — в такт голосу */
 if(ST.core>.05){const br=RM.matches?1:1+.12*Math.sin(ST.T*2.2)+.5*ST.amp*(m.f==='ripple'?1:0)+(m.fx==='beat'?.5*Math.pow(Math.max(0,Math.cos((ST.T-ST.fxT)*6)),8):0);
  sprite(c,coreH,0,0,11*br*ST.core,.9*dim);sprite(c,coreH+30,0,0,5*br*ST.core,dim);c.globalAlpha=1;c.fillStyle=DARK?'rgba(255,255,255,'+(.85*dim).toFixed(3)+')':col(coreH,35,.9*dim);c.beginPath();c.arc(0,0,1.5*br*ST.core,0,TAU);c.fill()}
 c.globalCompositeOperation='source-over';c.globalAlpha=1;c.restore();
 const d=o.d||{};if(d.thought!==undefined)thought(c,d.thought,pz,coreH,dim);if(d.rainCloud)cloud(c,pz);
 (o.PS||[]).forEach(p=>particle(c,p,o));c.globalAlpha=1}

/* цвет ядра: обычно — цвет настроения; если экран показывает заполненность контекста (жёлтый, красный…) — её цвет */
function coreHue(o){const th=o.TH,W=o.THEMES&&o.THEMES.white;if(th&&W&&th!==W&&th[3]){const h=hexHue(th[3]);if(h!==null)return h}return ST.H+(ST.HS>=300?ST.T*ST.m.hv:0)}
const HH=new Map();
function hexHue(hx){if(HH.has(hx))return HH.get(hx);const n=parseInt(String(hx).replace('#',''),16);if(isNaN(n))return null;const r=(n>>16&255)/255,g=(n>>8&255)/255,b=(n&255)/255,mx=Math.max(r,g,b),mn=Math.min(r,g,b),d=mx-mn;
 let h=null;if(d>.05){h=mx===r?((g-b)/d)%6:mx===g?(b-r)/d+2:(r-g)/d+4;h*=60}if(HH.size>50)HH.clear();HH.set(hx,h);return h}

function fx(c,m,dim){if(RM.matches)return;
 if(m.fx==='scan'){const y=Math.sin(ST.T*1.8)*R*.95;const g=c.createLinearGradient(-R,0,R,0);g.addColorStop(0,col(ST.H,60,0));g.addColorStop(.5,col(ST.H+30,DARK?80:45,.55*dim));g.addColorStop(1,col(ST.H,60,0));
  c.strokeStyle=g;c.lineWidth=.8;c.beginPath();c.moveTo(-R*1.1,y);c.lineTo(R*1.1,y);c.stroke();for(const n of nodes)if(Math.abs(n.sy-y)<3)n.fl=Math.max(n.fl,.7)}
 else if(m.fx==='radar'){const a=ST.T*2.4;c.save();c.scale(1,Math.max(.25,Math.cos(ST.pitch)));for(let k=0;k<8;k++){c.strokeStyle=col(ST.H,DARK?75:45,.32*(1-k/8)*dim);c.lineWidth=.8;c.beginPath();c.moveTo(0,0);c.lineTo(Math.cos(a-k*.07)*R*1.15,Math.sin(a-k*.07)*R*1.15);c.stroke()}c.restore();
  for(const n of nodes){const na=Math.atan2(n.p[2],n.p[0])+ST.yaw;if(Math.abs(((na+a+Math.PI)%TAU+TAU)%TAU-Math.PI)<.2)n.fl=1}}
 else if(m.fx==='sweep'){const x=((ST.T*.9)%2-1)*R*1.6;for(const n of nodes)if(Math.abs(n.sx-x)<2.5)n.fl=Math.max(n.fl,.8)}
 else if(m.fx==='sparks'||m.fx==='hearts'){for(let k=0;k<6;k++){const a=ST.T*.8+k*TAU/6,r=R*(1.12+.08*Math.sin(ST.T*3+k));sprite(c,m.fx==='hearts'?ST.H+(k%3-1)*14:ST.H+k*60,Math.cos(a)*r,Math.sin(a)*r*.8,2.2+1.2*Math.sin(ST.T*5+k),.7*dim)}}}

function thought(c,t,pz,h,dim){const s=clamp(t/.4,0,1);if(s<=0)return;const b=RM.matches?0:Math.sin(ST.T*2)*.8;c.save();c.globalCompositeOperation=DARK?'lighter':'source-over';
 [[CX+pz.bx-36,CY+pz.by-30+b,1.4*s],[CX+pz.bx-43,CY+pz.by-37-b,2.4*s]].forEach(([x,y,r])=>sprite(c,h+40,x,y,r*3.2,.9*dim));c.restore()}
function cloud(c,pz){const x=CX+pz.bx+2,y=CY+pz.by-40+(RM.matches?0:Math.sin(ST.T*1.5));c.fillStyle=DARK?'rgba(150,160,200,.55)':'rgba(110,118,150,.55)';c.beginPath();
 [[-6,1,4],[0,-1.5,5.2],[6,1,4],[-2.5,3,3.6],[3,3,3.6]].forEach(([a,b,r])=>{c.moveTo(x+a+r,y+b);c.arc(x+a,y+b,r,0,TAU)});c.fill()}

/* частицы основного скрипта (сердечки, звёздочки, «z», ноты, конфетти…) — светящимися значками */
const INK=()=>DARK?'#efeaff':'#2a2150';
function txt(c,s,x,y,sz,color){c.font='700 '+sz+'px '+SANS;c.textAlign='center';c.textBaseline='middle';c.fillStyle=color;c.fillText(s,x,y)}
function particle(c,p,o){const k=p.max?p.life/p.max:1;c.globalAlpha=Math.min(1,k*2.5);
 switch(p.type){
 case'heart':txt(c,'♥',p.x+2.5,p.y+2.5,7,'#ff5c9a');break;
 case'star':case'spark':case'rocket':{const s=Math.sin((1-k)*Math.PI);c.save();c.globalCompositeOperation=DARK?'lighter':'source-over';sprite(c,p.type==='star'?48:200,p.x,p.y,2.5+s*3,Math.min(1,k*2.5));c.restore();break}
 case'q':txt(c,'?',p.x+2,p.y+3,8.5,INK());break;
 case'bang':txt(c,'!',p.x+2,p.y+4-(1-k)*6,12,'#ffb13d');break;
 case'word':c.font='750 5.4px '+SANS;c.textAlign='left';c.textBaseline='middle';c.fillStyle=INK();c.fillText(p.w,p.x,p.y+2);break;
 case'glyph':txt(c,p.ch,p.x,p.y,5.2,col(ST.H,DARK?80:40,1));break;
 case'ring':c.strokeStyle=INK();c.lineWidth=.7;c.beginPath();c.arc(CX+R+8,p.y,3+(1-k)*9,-.8,.8);c.stroke();break;
 case'smoke':c.globalAlpha=k*.5;c.fillStyle=DARK?'#8a86a8':'#9a96b4';c.beginPath();c.arc(p.x,p.y,1.2+(1-k)*5.5,0,TAU);c.fill();break;
 case'steam':c.globalAlpha=k*.5;c.strokeStyle='#cfd2e8';c.lineWidth=.8;c.beginPath();c.moveTo(p.x,p.y+2);c.quadraticCurveTo(p.x+2,p.y,p.x+1,p.y-2);c.stroke();break;
 case'confetti':c.save();c.translate(p.x,p.y);c.rotate(o.T*5+(p.seed||0)*10);c.fillStyle=p.col||'#fff';c.fillRect(-1.3,-.7,2.6,1.4);c.restore();break;
 case'note':txt(c,'♪',p.x+2,p.y+2.5,7,p.col||INK());break;
 case'drop':txt(c,'●',p.x+1.5,p.y+2,3,'#7cc8ff');break;
 case'rain':c.strokeStyle='rgba(140,180,255,.8)';c.lineWidth=.5;c.beginPath();c.moveTo(p.x,p.y);c.lineTo(p.x-.3,p.y+2.2);c.stroke();break;
 case'z':txt(c,'z',p.x+1.5,p.y+2,p.small?4.5:5.5+(1-k)*4,'#9aa8ff');break;
 case'plane':c.save();c.translate(p.x,p.y);c.rotate(Math.atan2(p.vy||0,p.vx||1)*.6);c.beginPath();c.moveTo(-3.5,-2.2);c.lineTo(4,0);c.lineTo(-3.5,2.2);c.lineTo(-1.8,0);c.closePath();c.fillStyle='#fff';c.fill();c.restore();break;
 default:c.fillStyle=INK();c.beginPath();c.arc(p.x,p.y,.8,0,TAU);c.fill()}
 c.globalAlpha=1}

/* ================= НАРУЖУ ================= */
function draw(ctx,o){const t0=performance.now();try{DARK=isDark();update(o);ST.last=o;const cv=ctx.canvas;K=cv.width/BOX[2];
 ctx.setTransform(1,0,0,1,0,0);ctx.clearRect(0,0,cv.width,cv.height);ctx.setTransform(K,0,0,K,-BOX[0]*K,-BOX[1]*K);ctx.imageSmoothingEnabled=true;render(ctx,o);ctx.setTransform(1,0,0,1,0,0)}
 catch(e){if(!draw.err){draw.err=1;console.error('Personal Computer (тема «Космос»):',e)}}ST.cost=ST.cost*.9+(performance.now()-t0)*.1}
/* экран загрузки и окно обновления: та же нейросеть, в размер их холста */
function mirror(g2){const o=ST.last;if(!o)return;const c=g2.canvas,r=c.getBoundingClientRect(),dpr=window.devicePixelRatio||1,W=Math.round(r.width*dpr),H=Math.round(r.height*dpr);
 if(W>0&&H>0&&(c.width!==W||c.height!==H)){c.width=W;c.height=H}
 const k=Math.min(c.width/BOX[2],c.height/BOX[3]);ST.mirK=k;ST.mirT=ST.T;g2.setTransform(1,0,0,1,0,0);g2.clearRect(0,0,c.width,c.height);
 try{g2.setTransform(k,0,0,k,(c.width-BOX[2]*k)/2-BOX[0]*k,c.height-BOX[3]*k-BOX[1]*k);g2.imageSmoothingEnabled=true;render(g2,o);g2.setTransform(1,0,0,1,0,0)}catch(e){}}
/* клавиатуры и наклейки нет — любое касание гладит */
const hit=()=>'pc';
const NET={box:BOX,draw,hit,mirror,get cur(){return ST.cur},dbg:()=>({cur:ST.cur,form:ST.m.f,edges:EDGES.length,pulses:ST.pulses.length,cost:Math.round(ST.cost*100)/100})};
window.PCCosmos=NET;
/* переключатель: в «Космосе» рисует нейросеть, иначе — ноутбук «Современной» (кадр у них один и тот же) */
const LAP=window.PCModern;
if(LAP)window.PCModern={box:LAP.box,draw:(c,o)=>isOn()?draw(c,o):LAP.draw(c,o),hit:(x,y,d)=>isOn()?hit(x,y,d):LAP.hit(x,y,d),
 mirror:g=>isOn()?mirror(g):LAP.mirror(g),dbg:()=>isOn()?NET.dbg():LAP.dbg(),laptop:LAP,cosmos:NET};

/* ================= ВЫБОР ТЕМЫ (Настройки → Компьютер → Внешний вид) ================= */
const SAY=['Добро пожаловать в космос!','Звёзды светят только для нас~','Нейроны искрятся — красота!','Невесомость… и стекло!'];
/* цвет полоски браузера: у стеклянной панели он полупрозрачный — даём сплошной цвет космоса */
const bar=()=>{const m=document.querySelector('meta[name=theme-color]');if(m&&isOn())m.content=isDark()?'#080c1a':'#f1effc'};
/* живое небо (WebGL) — отдельным файлом theme-cosmos-sky.js; грузим, только когда тема включена */
const sky=()=>{try{if(!isOn()||window.PCCosmosSky||sky.on||!document.head)return;sky.on=1;
 const s=document.createElement('script');s.src='theme-cosmos-sky.js';s.async=true;document.head.append(s)}catch(e){}};
new MutationObserver(()=>setTimeout(()=>{bar();sky()},0)).observe(de,{attributes:true,attributeFilter:['data-theme','data-scheme','data-cosmos']});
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
sky();
})();
