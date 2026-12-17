/* Personal Computer · тема «Космос»: нейроядро — живая нейросеть в углу верхней панели (вместо ноутбука).
   Подгружает theme-cosmos.js, только когда тема включена (index.html не растёт), отдаёт сервер (STATIC в server/lib/server.js),
   офлайн-кэш его хранит.
   Как устроено:
   • 180 нейронов на пружинах собираются в фигуру режима: облако, сфера, мозг, слои, ёж, осколки, глобус, кристалл, спираль,
     спираль ДНК, модули, рой. По связям бегут импульсы и зажигают нейроны, в центре дышит ядро, в угрозе оно открывает глаз;
   • рисует видеокарта (WebGL): светящиеся линии и точки, ядро, свечение (bloom), тон-маппинг, глитч. Фон прозрачный: сеть висит
     прямо на стекле панели, без рамки и круга, свечение мягко гаснет к краям холста. В светлом оформлении свет становится
     «чернилами» (насыщенный цвет на светлом стекле). Без WebGL (или пока он потерян) тот же мозг рисуется в 2D;
   • состояния компьютера (их ~60, считает index.html) сводятся к режимам ядра (MAP), а поверх — поведение:
     взгляд за курсором и за кареткой, когда пишешь; пока пишешь — слушает (импульсы бегут от поля ввода внутрь);
     пока записываешь голос — слушает по-настоящему (столбики — живой спектр микрофона); пока говорит — пульсирует голосом;
     иногда, когда к нему подводят курсор, ядро открывает спокойный глаз и смотрит на тебя; полный контекст — сбоит и тускнеет;
   • звуки — свои (window.PCSoundSkin): в «Космосе» каждый звук приложения заменяется звуком нейросети (колокола FM,
     суб-удары, шумовые свипы, «брам», тихий гул ядра в работе), а сами события ещё и будят сеть (касание, ответ, ошибка, шаг).
   Брать громкость, «Звуки компьютера», приглушение на время озвучки — из общего звукового движка index.html (sfx.use).
   «Уменьшить движение» в системе — без глитча, тряски и вспышек, вращение медленнее.
   Наружу: window.PCCosmosCore {draw, mirror, dbg, set} и window.PCSoundSkin(имя звука) → [категория, интервал, звук] | null */
(()=>{
'use strict';
if(window.PCCosmosCore)return;
const de=document.documentElement,RM=matchMedia('(prefers-reduced-motion: reduce)'),DKQ=matchMedia('(prefers-color-scheme: dark)');
const isOn=()=>de.dataset.cosmos!==undefined&&de.dataset.theme==='modern';
const isDark=()=>{const s=de.dataset.scheme;return s==='dark'||s!=='light'&&DKQ.matches};
const N=180,TAU=Math.PI*2,MAXS=220,EF=.86;
const rnd=(a=1,b)=>b===undefined?Math.random()*a:a+Math.random()*(b-a);
const clamp=(v,a,b)=>v<a?a:v>b?b:v;
const hex=h=>[1,3,5].map(i=>parseInt(h.slice(i,i+2),16)/255);
const range=(from,n)=>Array.from({length:n},(_,i)=>from+i);
const pick=a=>a[Math.random()*a.length|0];
const now=()=>performance.now();
const byId=id=>document.getElementById?document.getElementById(id):null;

/* ================= РЕЖИМЫ =================
   shape — фигура; colors — палитра; bg — цвет дымки; flow — куда бегут импульсы (random, inward — к ядру, outward — от ядра,
   forward — по слоям, backward — назад по спирали, attack — к шипам); rate — импульсов в секунду; speed, branch — скорость и
   ветвление; spin, pitch, sway/yaw — вращение, наклон, покачивание; core — ядро; breathe — дыхание; zoom; glitch; danger — глаз
   угрозы; eye — спокойный глаз; dim — яркость; sag — «поникла»; rainbow — перелив; beat — сердцебиение; wave — волна синхронизации */
const MODES={
 idle:    {shape:'cloud',  colors:['#3d6bff','#22d3ee','#8b5cf6'],bg:'#0a1446',flow:'random',rate:6,speed:.5,branch:.45,spin:.08,pitch:.2,core:.9,breathe:.065},
 listen:  {shape:'sphere', colors:['#00f0ff','#00ffa8','#3b82f6'],bg:'#043a48',flow:'inward',rate:24,speed:.95,branch:.7,spin:.13,pitch:.25,core:1,breathe:.04},
 speak:   {shape:'sphere', colors:['#8b5cff','#22d3ee','#ff4fd8'],bg:'#1a1050',flow:'outward',rate:16,speed:1.1,branch:.65,spin:.1,pitch:.25,core:1.1,breathe:.03},
 think:   {shape:'brain',  colors:['#a52bff','#ff2bd6','#3f7bff'],bg:'#2a0a52',flow:'random',rate:22,speed:1.15,branch:.7,spin:.22,pitch:.1,core:.45,breathe:.022},
 wait:    {shape:'cloud',  colors:['#4f6bff','#8b5cf6','#22d3ee'],bg:'#0c1240',flow:'random',rate:3.5,speed:.45,branch:.4,spin:.05,pitch:.2,core:.85,breathe:.05},
 answer:  {shape:'lattice',colors:['#ffb020','#ff2d7a','#a45cff'],bg:'#36101c',flow:'forward',rate:17,speed:1.3,branch:.86,spin:0,sway:.27,yaw:.22,pitch:.1,core:0,breathe:.008},
 error:   {shape:'shatter',colors:['#ff8a00','#ffd000','#ff2e2e'],bg:'#3a1d00',flow:'random',rate:18,speed:1,branch:.55,spin:.11,pitch:.2,core:.6,breathe:.02,glitch:1},
 danger:  {shape:'urchin', colors:['#ff0a2a','#ff5a00','#ff1f55'],bg:'#4a0008',flow:'attack',rate:60,speed:2.3,branch:.7,spin:.3,pitch:.12,core:1.55,breathe:.035,danger:1},
 search:  {shape:'globe',  colors:['#00ffa3','#00d4ff','#b6ff00'],bg:'#023a2a',flow:'random',rate:9,speed:1.2,branch:.55,spin:.16,pitch:.5,core:.85,breathe:.02},
 analyze: {shape:'cube',   colors:['#2f9bff','#22e3ee','#8b7cff'],bg:'#0a2a52',flow:'random',rate:6,speed:1.3,branch:.55,spin:0,sway:.55,yaw:.6,pitch:.4,core:0,breathe:.006,zoom:.84},
 memory:  {shape:'spiral', colors:['#ff3fb4','#8f6bff','#2fd9f5'],bg:'#300a4a',flow:'inward',rate:13,speed:.9,branch:.9,spin:.3,pitch:.82,core:.85,breathe:.02},
 learn:   {shape:'helix',  colors:['#8dff12','#ffc60a','#00e5a8'],bg:'#1c3806',flow:'backward',rate:15,speed:1,branch:.9,spin:.55,pitch:.14,core:0,breathe:.014},
 tools:   {shape:'hubs',   colors:['#14c4ff','#ff8a14','#52f55a'],bg:'#062746',flow:'random',rate:18,speed:1.4,branch:.75,spin:.17,pitch:.5,core:.65,breathe:.008},
 swarm:   {shape:'swarm',  colors:['#4cc9f0','#f72585','#ffd166','#80ff72','#b388ff'],bg:'#141860',flow:'random',rate:30,speed:1.1,branch:.75,spin:.2,pitch:.46,core:.6,breathe:.02},
 send:    {shape:'spiral', colors:['#c77dff','#4cc9f0','#f72585'],bg:'#22104a',flow:'outward',rate:15,speed:1.2,branch:.8,spin:-.35,pitch:.8,core:.9,breathe:.02},
 success: {shape:'sphere', colors:['#2bff88','#a6ff4d','#22d3ee'],bg:'#063a22',flow:'outward',rate:14,speed:1,branch:.7,spin:.18,pitch:.25,core:1.05,breathe:.03,wave:1},
 sleep:   {shape:'cloud',  colors:['#3a4cff','#6a5cff','#1fb6d6'],bg:'#060a2a',flow:'random',rate:1.2,speed:.3,branch:.3,spin:.025,pitch:.25,core:.55,breathe:.11,zoom:.8,dim:.5},
 sad:     {shape:'cloud',  colors:['#3a6dff','#5a7bd6','#2a9bd6'],bg:'#081a3a',flow:'random',rate:2.5,speed:.4,branch:.35,spin:.03,pitch:.3,core:.5,breathe:.03,sag:1,dim:.8},
 halt:    {shape:'sphere', colors:['#6b7a99','#8fa3c7','#4a5a80'],bg:'#0a0e1a',flow:'random',rate:.8,speed:.35,branch:.2,spin:.015,pitch:.25,core:.35,breathe:.01,dim:.7},
 doubt:   {shape:'shatter',colors:['#b06bff','#ff5ad1','#6b8bff'],bg:'#250a40',flow:'random',rate:12,speed:.8,branch:.5,spin:-.12,pitch:.2,core:.55,breathe:.02,glitch:.35},
 show:    {shape:'spiral', colors:['#ff2bd6','#ffd166','#22d3ee'],bg:'#2a0a52',flow:'outward',rate:28,speed:1.5,branch:.75,spin:.8,pitch:.7,core:1,breathe:.04,rainbow:1},
 dream:   {shape:'globe',  colors:['#8b5cf6','#22d3ee','#ff5ad1'],bg:'#120a3a',flow:'random',rate:4,speed:.5,branch:.5,spin:.06,pitch:.55,core:.7,breathe:.05,rainbow:.25,dim:.8},
 bond:    {shape:'cloud',  colors:['#ff3fa4','#ff7ad8','#b388ff'],bg:'#3a0a2a',flow:'inward',rate:12,speed:.9,branch:.7,spin:.1,pitch:.2,core:1.1,breathe:.04,beat:.85},
 vision:  {shape:'globe',  colors:['#22d3ee','#7c5cff','#00ffa3'],bg:'#06264a',flow:'inward',rate:10,speed:.9,branch:.6,spin:.08,pitch:.35,core:1.3,breathe:.02,eye:1},
 crash:   {shape:'shatter',colors:['#2a6bff','#9ad0ff','#1f3dff'],bg:'#020a3a',flow:'random',rate:8,speed:.7,branch:.4,spin:.04,pitch:.2,core:.3,breathe:.01,glitch:1.6},
 overload:{shape:'urchin', colors:['#ff7a00','#ffd000','#ff2e2e'],bg:'#3a1400',flow:'attack',rate:40,speed:1.9,branch:.6,spin:.5,pitch:.15,core:1.2,breathe:.05,glitch:.5},
 boot:    {shape:'sphere', colors:['#22d3ee','#7c5cff','#3d6bff'],bg:'#06143a',flow:'outward',rate:4,speed:1,branch:.6,spin:.4,pitch:.25,core:1,breathe:.02},
};
/* состояния компьютера → режим ядра (чего нет — покой); «poke» оставляет режим, какой был */
const MAP={idle:'idle',coffee:'idle',cool:'idle',hello:'idle',happy:'idle',wink:'idle',laugh:'idle',surprised:'idle',
 listening:'listen',talking:'speak',music:'speak',waiting:'wait',thinking:'think',answer42:'think',
 planning:'analyze',calendar:'analyze',reading:'analyze',analyzing:'analyze',calculating:'analyze',testing:'analyze',
 answer:'answer',translating:'answer',matrix:'answer',shell:'tools',terminal:'tools',browsing:'tools',processing:'tools',
 searching:'search',debugging:'doubt',confused:'doubt',coding:'learn',writing:'learn',building:'learn',update:'learn',
 memory:'memory',downloading:'memory',uploading:'send',sending:'send',delegating:'swarm',drawing:'vision',sudo:'vision',
 success:'success',error:'error',bsod:'crash',rmrf:'danger',angry:'danger',scared:'danger',overheat:'overload',stopped:'halt',
 sad:'sad',sleeping:'sleep',screensaver:'dream',credits:'dream',love:'bond',dance:'show',party:'show',demo:'show',cheat:'show',
 game:'show',pong:'show',reboot:'boot'};
/* в инструментах — какой модуль работает: КОД, ВЕБ, ФАЙЛЫ, ДАННЫЕ, API, ЧАТ */
const HUB={shell:0,terminal:0,browsing:1,processing:4};
/* спокойные режимы: пока пишешь или говоришь в микрофон — ядро слушает; в них же оно иногда «смотрит» глазом */
const CALM={idle:1,wait:1,sleep:1,dream:1,sad:1,halt:1,bond:1};
const GLC={idle:1,wait:1,listen:1,speak:1,bond:1,dream:1,success:1,vision:1,sad:1};
const URG={danger:1,error:1,crash:1,overload:1};
/* гул ядра по режимам (0 — тишина) */
const HUM={idle:0,listen:.2,speak:.1,think:.5,wait:.12,answer:.3,error:.4,danger:1,search:.42,analyze:.36,memory:.4,learn:.32,tools:.34,
 swarm:.44,send:.3,success:.22,sleep:.05,sad:.14,halt:0,doubt:.3,show:.26,dream:.2,bond:.18,vision:.34,crash:.5,overload:.75,boot:.2};

/* ================= ФИГУРЫ (из примера: фиксированное зерно — форма одна и та же) ================= */
let seed=1;
const sr=()=>{seed=(seed+0x6D2B79F5)|0;let t=Math.imul(seed^(seed>>>15),1|seed);t=(t+Math.imul(t^(t>>>7),61|t))^t;return((t^(t>>>14))>>>0)/4294967296};
const sj=a=>(sr()-.5)*2*a;
const fib=(i,n,r)=>{const y=1-2*(i+.5)/n,q=Math.sqrt(1-y*y),th=i*2.399963;return[Math.cos(th)*q*r,y*r,Math.sin(th)*q*r]};
const dist=(p,a,b)=>Math.hypot(p[a][0]-p[b][0],p[a][1]-p[b][1],p[a][2]-p[b][2]);
function linker(p){
 const seen=new Set(),edges=[];
 const add=(a,b)=>{if(a===b||b===undefined)return;const k=a<b?a*1000+b:b*1000+a;if(!seen.has(k)){seen.add(k);edges.push([a,b])}};
 const near=(i,pool,k)=>pool.filter(j=>j!==i).sort((a,b)=>dist(p,i,a)-dist(p,i,b)).slice(0,k);
 const knn=(pool,k)=>pool.forEach(i=>near(i,pool,k).forEach(j=>add(i,j)));
 const random=(count,maxD)=>{let n=0,tries=0;while(n<count&&tries++<4000){const a=sr()*N|0,b=sr()*N|0;if(a!==b&&dist(p,a,b)<maxD){add(a,b);n++}}};
 return{edges,add,near,knn,random}}
function shell(nOut,rOut,rIn){
 const p=range(0,N).map(i=>i<nOut?fib(i,nOut,rOut):fib(i-nOut,N-nOut,rIn)),L=linker(p);
 L.knn(range(0,nOut),4);L.knn(range(nOut,N-nOut),3);
 for(let i=nOut;i<N;i++)L.near(i,range(0,nOut),1).forEach(j=>L.add(i,j));
 return{p,L,curve:.09}}
const BUILD={
 cloud(){const p=[];
  while(p.length<N){let best,bd=-1;
   for(let t=0;t<10;t++){const c=fib(sr()*997|0,997,Math.cbrt(sr())*1.14);let d=9;for(const q of p)d=Math.min(d,Math.hypot(q[0]-c[0],q[1]-c[1],q[2]-c[2]));if(d>bd){bd=d;best=c}}
   p.push(best)}
  const L=linker(p);L.knn(range(0,N),3);L.random(26,.85);return{p,L,curve:.18}},
 sphere:()=>shell(142,1.05,.5),
 globe:()=>shell(134,.9,.44),
 brain(){const p=[];
  for(let i=0;i<150;i++){const h=i%2?1:-1,x0=((i>>1)+.5)/75,q=Math.sqrt(1-x0*x0),th=(i>>1)*2.399963+(h>0?1.1:0);
   let y0=Math.cos(th)*q;const z0=Math.sin(th)*q,fold=1+.11*Math.sin(9*y0+4*z0)*Math.sin(8*z0-5*x0);
   if(y0<-.25)y0=-.25+(y0+.25)*.42;
   p.push([h*(.09+x0*.7*fold),y0*.8*fold+.15,z0*1.14*fold])}
  for(let i=0;i<22;i++){const c=fib(i,22,1);p.push([c[0]*.46,c[1]*.2-.42,c[2]*.28+.68])}
  for(let i=0;i<8;i++)p.push([sj(.05),-.36-i*.09,.24+i*.03+sj(.04)]);
  const L=linker(p);L.knn(range(0,150),3);L.knn(range(150,22),3);
  for(let i=173;i<N;i++)L.add(i,i-1);
  L.near(172,range(0,150),3).forEach(j=>L.add(172,j));L.near(150,range(0,150),3).forEach(j=>L.add(150,j));
  L.random(34,.8);return{p,L,curve:.13}},
 lattice(){const p=[],layers=[],ci=[];
  [16,30,44,44,30,16].forEach((s,l)=>{layers.push(range(0,s).map(j=>{const r=.9*Math.sqrt(s/44)*Math.sqrt((j+.5)/s),th=j*2.399963+l;p.push([-1.08+l*.432,Math.cos(th)*r,Math.sin(th)*r]);ci.push(l%3);return p.length-1}))});
  const L=linker(p);
  for(let l=0;l<5;l++)for(const i of layers[l]){L.near(i,layers[l+1],2).forEach(j=>L.add(i,j));L.add(i,layers[l+1][sr()*layers[l+1].length|0])}
  for(let l=1;l<6;l++)for(const i of layers[l])if(!L.edges.some(e=>e[1]===i))L.near(i,layers[l-1],1).forEach(j=>L.add(j,i));
  return{p,L,curve:.015,sources:layers[0],sinks:new Set(layers[5]),ci,size:.9,wire:.7}},
 urchin(){const p=range(0,96).map(i=>fib(i,96,.62)),L=linker(p),core=range(0,96);
  for(let s=0;s<14;s++){const d=fib(s,14,1);let prev=-1;
   for(let j=0;j<6;j++){const r=.74+j*.135,id=p.push([d[0]*r+sj(.012),d[1]*r+sj(.012),d[2]*r+sj(.012)])-1;
    if(prev<0)L.near(id,core,3).forEach(k=>L.add(k,id));else L.add(prev,id);prev=id}}
  L.knn(core,4);return{p,L,curve:.012,tips:range(0,14).map(s=>101+s*6)}},
 shatter(){const axes=[[1,0,0],[-1,0,0],[0,1,0],[0,-1,0],[0,0,1],[0,0,-1]],groups=axes.map(()=>[]);
  const p=range(0,N).map(i=>{const c=fib(i,N,.82);let g=0,best=-9;
   axes.forEach((a,k)=>{const d=a[0]*c[0]+a[1]*c[1]+a[2]*c[2];if(d>best){best=d;g=k}});
   groups[g].push(i);return[0,1,2].map(k=>c[k]+axes[g][k]*.38+sj(.07))});
  const L=linker(p);groups.forEach(g=>L.knn(g,3));const brokenFrom=L.edges.length;L.random(18,1.1);
  return{p,L,curve:.16,brokenFrom}},
 cube(){const p=[],id=(i,j,k)=>i*30+j*5+k;
  for(let i=0;i<6;i++)for(let j=0;j<6;j++)for(let k=0;k<5;k++)p.push([-.85+i*.34,-.85+j*.34,-.68+k*.34]);
  const L=linker(p);
  for(let i=0;i<6;i++)for(let j=0;j<6;j++)for(let k=0;k<5;k++){if(i<5)L.add(id(i,j,k),id(i+1,j,k));if(j<5)L.add(id(i,j,k),id(i,j+1,k));if(k<4)L.add(id(i,j,k),id(i,j,k+1))}
  return{p,L,curve:0,size:.78,wire:.75}},
 spiral(){const p=range(0,12).map(i=>fib(i,12,.15)),L=linker(p),hub=range(0,12);L.knn(hub,3);
  const arms=range(0,4).map(a=>range(0,42).map(j=>{const r=.23+j/41*1.12,an=a*TAU/4+r*3.1+sj(.11);return p.push([Math.cos(an)*r+sj(.02),sj(.1)*(1.4-r),Math.sin(an)*r+sj(.02)])-1}));
  arms.forEach((ids,a)=>{L.near(ids[0],hub,2).forEach(k=>L.add(k,ids[0]));
   ids.forEach((id,j)=>{if(j)L.add(ids[j-1],id);if(j>1&&j%2===0)L.add(ids[j-2],id)});
   for(let j=3;j<26;j+=5)L.near(ids[j],arms[(a+1)%4],1).forEach(k=>L.add(ids[j],k))});
  return{p,L,curve:.05,size:.72}},
 helix(){const p=[];
  const strand=s=>range(0,70).map(j=>{const u=j/69,a=u*TAU*2.1+s*Math.PI;return p.push([Math.cos(a)*.56,-1.2+2.4*u,Math.sin(a)*.56])-1});
  const A=strand(0),B=strand(1),L=linker(p);
  [A,B].forEach(S=>S.forEach((id,j)=>{if(j)L.add(S[j-1],id);if(j>2&&j%3===0)L.add(S[j-3],id)}));
  for(let k=0;k<10;k++){const j=3+k*7,a=p[A[j]],b=p[B[j]];let prev=A[j];
   for(let m=1;m<=4;m++){const id=p.push([0,1,2].map(x=>a[x]+(b[x]-a[x])*m/5))-1;L.add(prev,id);prev=id}
   L.add(prev,B[j])}
  return{p,L,curve:0,sources:[A[69],B[69],A[66],B[66]],axis:1,size:.78}},
 hubs(){const p=range(0,84).map(i=>i<60?fib(i,60,.5):fib(i-60,24,.27)),L=linker(p);L.knn(range(0,84),3);
  const centers=[],ci=range(0,84).map(i=>i%3),members=[];
  for(let m=0;m<6;m++){const an=m*TAU/6,c=[Math.cos(an)*1.16,m%2?.2:-.2,Math.sin(an)*1.16];centers.push(c);
   const ids=range(0,16).map(j=>{const o=j===0?[0,0,0]:j<9?[Math.cos(j*TAU/8)*.2,sj(.05),Math.sin(j*TAU/8)*.2]:fib(j-9,7,.11);ci.push(m%3);return p.push([c[0]+o[0],c[1]+o[1],c[2]+o[2]])-1});
   members.push(ids);L.knn(ids,3);L.near(ids[0],range(0,60),3).forEach(k=>L.add(k,ids[0]))}
  return{p,L,curve:.07,ci,centers,members,labels:['КОД','ВЕБ','ФАЙЛЫ','ДАННЫЕ','API','ЧАТ'],size:.7}},
 swarm(){const p=range(0,60).map(i=>i<44?fib(i,44,.44):fib(i-44,16,.22)),L=linker(p),main=range(0,60);L.knn(main,3);
  const centers=[],ci=main.map(()=>0);
  const groups=range(0,5).map(s=>{const an=s*TAU/5+.3,c=[Math.cos(an)*1.14,s%2?.34:-.24,Math.sin(an)*1.14];centers.push(c);
   const ids=range(0,24).map(j=>{const o=fib(j,24,.25);ci.push(1+s%4);return p.push([c[0]+o[0],c[1]+o[1],c[2]+o[2]])-1});
   L.knn(ids,3);ids.slice().sort((a,b)=>Math.hypot(...p[a])-Math.hypot(...p[b])).slice(0,2).forEach(i=>L.near(i,main,1).forEach(k=>L.add(k,i)));
   return ids});
  groups.forEach((g,s)=>L.add(g[3],L.near(g[3],groups[(s+1)%5],1)[0]));
  return{p,L,curve:.1,ci,centers,size:.8}},
};
const SHAPES={};
function getShape(id){
 if(SHAPES[id])return SHAPES[id];
 seed=1337+id.length*31+id.charCodeAt(0);
 const{p,L,curve,...extra}=BUILD[id]();
 const edges=L.edges.map(([a,b])=>{const len=Math.max(.06,dist(p,a,b)),k=curve*1.6*len;return{a,b,len,ox:sj(k),oy:sj(k),oz:sj(k),shade:.55+sr()*.55}});
 const adj=range(0,N).map(()=>[]);
 edges.forEach((e,i)=>{adj[e.a].push({e:i,j:e.b});adj[e.b].push({e:i,j:e.a})});
 const rad=p.map(v=>Math.hypot(v[0],v[1],v[2]));
 return(SHAPES[id]={id,p,edges,adj,rad,curve,...extra})}

/* ================= WEBGL: свечение, ядро, постобработка ================= */
const PREC='#ifdef GL_FRAGMENT_PRECISION_HIGH\nprecision highp float;\n#else\nprecision mediump float;\n#endif\n';
const NOISE=`
float hash(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hash(i),hash(i+vec2(1.,0.)),f.x),mix(hash(i+vec2(0.,1.)),hash(i+vec2(1.,1.)),f.x),f.y);}
float fbm(vec2 p){float v=0.,a=.5;for(int i=0;i<4;i++){v+=a*noise(p);p=p*2.03+vec2(1.7,9.2);a*=.5;}return v;}
float sq(float x){return x*x;}`;
const TO_CLIP='vec4(px.x/uRes.x*2.-1.,1.-px.y/uRes.y*2.,0.,1.)';
const VS_FULL='attribute vec2 aQ;varying vec2 vUv;void main(){vUv=aQ*.5+.5;gl_Position=vec4(aQ,0.,1.);}';
/* дымка вокруг сети: прозрачная (альфа 0) — на стекле она становится мягким ореолом */
const FS_BG=`varying vec2 vUv;uniform vec2 uRes,uC;uniform float uUnit,uTime,uDanger,uBgK;uniform vec3 uBg,uA,uB;${NOISE}
void main(){
 vec2 p=(vec2(vUv.x,1.-vUv.y)*uRes-uC)/uUnit;float r=length(p),t=uTime;
 float n=fbm(p*1.25+vec2(t*.035,-t*.022)),m=fbm(p*2.3-vec2(t*.05,t*.03)+n*1.7);
 vec3 col=uBg*exp(-r*r*.8)*.5;
 col+=mix(uA,uB,smoothstep(.36,.64,n))*smoothstep(.45,.92,m)*exp(-r*r*.5)*(.16+.1*uDanger);
 col+=vec3(.2,0.,.012)*m*m*m*uDanger*(1.3+.9*sin(t*5.))*exp(-r*r*.35);
 gl_FragColor=vec4(col*uBgK,0.);
}`;
/* ядро: шар-сгусток; с uEye — глаз: щель зрачка и красные прожилки (угроза) или круглый зрачок и холодная радужка (спокойный) */
const VS_CORE=`attribute vec2 aQ;uniform vec2 uRes,uC;uniform float uR;varying vec2 vP;
void main(){vec2 px=uC+aQ*uR*2.2;vP=aQ*2.2;gl_Position=${TO_CLIP};}`;
const FS_CORE=`varying vec2 vP;uniform float uTime,uEye,uOpen,uEnergy,uSlit;uniform vec3 uA,uB,uI1,uI2,uI3,uE;uniform vec2 uLook;${NOISE}
void main(){
 vec2 p=vP;float d=length(p),t=uTime,k=clamp(uEye,0.,1.);
 float n=fbm(p*2.2+vec2(sin(t*.5),cos(t*.41))+1.8*fbm(p*3.-vec2(t*.6,t*.2)));
 vec2 hp=p-uLook*.18;
 float glow=exp(-d*d*1.9),rim=exp(-sq((d-.68-(n-.5)*.5)*8.)),hot=exp(-dot(hp,hp)*15.)*(1.+uEnergy);
 vec3 orb=uA*glow*(.2+.9*n)*.7+uB*rim*.85+vec3(1.)*hot*.5;
 float orbA=clamp(glow*.3+rim*.2+hot*.35,0.,.85);
 vec3 eye=vec3(0.);float eyeA=0.;
 if(k>.01){
  float x=p.x/1.55,lid=uOpen*.7*max(1.-x*x,0.),dl=abs(p.y)-lid;
  float inside=step(abs(x),1.)*(1.-smoothstep(-.02,.02,dl));
  vec2 q=p-uLook*vec2(.3,.1);float rr=length(q),ir=.58;
  float vein=1.-abs(noise(p*6.+fbm(p*3.+t*.25)*2.6)*2.-1.);vein=sq(sq(sq(vein)));
  vec3 c=uE*.11+uE*.8*vein*smoothstep(.45,1.35,d)*(.3+.7*uSlit);
  vec2 dir=q/max(rr,.001);
  float f=noise(dir*9.+rr*3.5-t*.35)*.6+noise(dir*24.-rr*8.)*.4;
  vec3 iris=mix(uI1,uI2,smoothstep(.3,.75,f));
  iris+=uI3*(1.-smoothstep(.1,.38,rr))*.8;
  iris*=1.-.75*smoothstep(ir-.14,ir,rr);
  c=mix(c,iris,1.-smoothstep(ir-.02,ir+.02,rr));
  float h=clamp(q.y/(ir*.95),-1.,1.),w=(.065+.035*sin(t*2.7)+.015*sin(t*9.1))*(1.-h*h);
  float slitP=(1.-smoothstep(-.012,.012,abs(q.x)-w))*step(abs(h),.999),slitG=exp(-sq((abs(q.x)-w)*22.))*(1.-h*h)*.7;
  float pr=.19+.025*sin(t*1.7)+.05*clamp(uEnergy,0.,1.);
  float roundP=1.-smoothstep(pr-.015,pr+.015,rr),roundG=exp(-sq((rr-pr)*24.))*.55;
  c+=uI3*mix(roundG,slitG,uSlit);
  c=mix(c,vec3(0.),mix(roundP,slitP,uSlit));
  vec2 hl=q-vec2(-.2,-.19);c+=vec3(1.,.95,.92)*exp(-dot(hl,hl)*200.)*.95;
  c*=1.-.6*smoothstep(-.3,0.,dl);
  float edge=exp(-sq(dl*15.))*(1.-smoothstep(.96,1.1,abs(x)));
  vec3 aura=uE*.9*exp(-d*d*.95)*.34*(.6+.6*n);
  eye=c*inside+uE*edge*1.3+aura*(1.-inside);
  eyeA=clamp(inside+edge*.7,0.,1.);
 }
 gl_FragColor=vec4(mix(orb,eye,k),mix(orbA,eyeA,k));
}`;
const VS_LINE=`attribute vec3 aP;attribute vec4 aC;uniform vec2 uRes;varying float vS;varying vec4 vC;
void main(){vS=aP.z;vC=aC;vec2 px=aP.xy;gl_Position=${TO_CLIP};}`;
const FS_LINE=`varying float vS;varying vec4 vC;
void main(){float s=min(abs(vS),1.),core=1.-smoothstep(.05,.42,s),a=((1.-s)*(1.-s)*.4+core*.8)*vC.a;gl_FragColor=vec4(vC.rgb*a*(1.+core*.3),a);}`;
const VS_DOT=`attribute vec4 aP;attribute vec4 aC;attribute float aK;uniform vec2 uRes;varying vec2 vU;varying vec4 vC;varying float vK;
void main(){vU=aP.zw;vC=aC;vK=aK;vec2 px=aP.xy;gl_Position=${TO_CLIP};}`;
const FS_DOT=`varying vec2 vU;varying vec4 vC;varying float vK;
void main(){
 float d=length(vU),a=0.;vec3 c=vC.rgb;
 if(vK<.5){float core=1.-smoothstep(.11,.23,d);a=core+max(exp(-d*d*5.5)-.0045,0.)*.52;c=mix(c,vec3(1.),core*.48);}
 else if(vK<1.5){float e=(d-.8)*11.;a=exp(-e*e);}
 else if(vK<2.5){float q=abs(vU.x)+abs(vU.y);a=(1.-smoothstep(0.,.13,abs(q-.66)))+(1.-smoothstep(.18,.3,q))+max(1.-q,0.)*.22;}
 else{a=exp(-abs(vU.x*vU.y)*75.)*max(1.-d,0.)+exp(-d*d*16.);c=mix(c,vec3(1.),exp(-d*d*22.));}
 gl_FragColor=vec4(c*a*vC.a,a*vC.a);
}`;
const FS_DOWN=`varying vec2 vUv;uniform sampler2D uTex;uniform vec2 uT;uniform float uCut;
void main(){
 vec3 c=texture2D(uTex,vUv).rgb*4.+texture2D(uTex,vUv+uT).rgb+texture2D(uTex,vUv-uT).rgb+texture2D(uTex,vUv+vec2(uT.x,-uT.y)).rgb+texture2D(uTex,vUv-vec2(uT.x,-uT.y)).rgb;
 c/=8.;float b=max(c.r,max(c.g,c.b));gl_FragColor=vec4(c*max(b-uCut,0.)/max(b,1e-4),1.);
}`;
const FS_UP=`varying vec2 vUv;uniform sampler2D uTex;uniform vec2 uT;
vec3 s(float x,float y){return texture2D(uTex,vUv+uT*vec2(x,y)).rgb;}
void main(){vec3 c=s(-2.,0.)+s(2.,0.)+s(0.,2.)+s(0.,-2.)+2.*(s(-1.,1.)+s(1.,1.)+s(1.,-1.)+s(-1.,-1.));gl_FragColor=vec4(c/12.,1.);}`;
/* сборка кадра: глитч, аберрация, свечение, тон-маппинг; края гаснут мягко (не круг — скруглённый прямоугольник);
   выход — с прозрачностью: в тёмном свет ложится на стекло, в светлом (uInk) становится насыщенными «чернилами»,
   а непрозрачное (глаз) остаётся собой */
const FS_OUT=`varying vec2 vUv;uniform sampler2D uScene,uBloom;uniform float uTime,uGlitch,uAberr,uFlash,uDanger,uBloomK,uInk,uPow,uGrain;uniform vec3 uFlashCol;uniform vec2 uFade;${NOISE}
void main(){
 vec2 uv=vUv;float tick=floor(uTime*14.);
 if(uGlitch>.03){
  float band=floor(uv.y*26.);
  if(hash(vec2(band,tick))<uGlitch*.3)uv.x+=(hash(vec2(band+7.,tick))-.5)*.14*uGlitch;
  float blk=hash(floor(uv*vec2(8.,15.))+tick*.37);
  if(blk<uGlitch*.04)uv+=(vec2(hash(vec2(tick,blk*91.)),hash(vec2(blk*57.,tick)))-.5)*.08;
 }
 vec2 dir=uv-.5,off=dir*uAberr*(.5+dot(dir,dir)*2.5);
 vec4 sc=texture2D(uScene,uv);
 vec3 col;
 col.r=texture2D(uScene,uv+off).r+texture2D(uBloom,uv+off*1.6).r*uBloomK;
 col.g=sc.g+texture2D(uBloom,uv).g*uBloomK;
 col.b=texture2D(uScene,uv-off).b+texture2D(uBloom,uv-off*1.6).b*uBloomK;
 col=1.-exp(-col*1.35);
 col+=uFlashCol*uFlash*(1.-col)*exp(-dot(dir,dir)*7.);
 col*=1.-uDanger*.1*step(.55,fract(gl_FragCoord.y/3.));
 vec2 e=abs(vUv-.5)*2.;
 float fade=(1.-smoothstep(uFade.x,1.,pow(pow(e.x,4.)+pow(e.y,4.),.25)))*uPow;
 float m=max(col.r,max(col.g,col.b));
 col=max(col+(hash(gl_FragCoord.xy+fract(uTime)*91.7)-.5)*uGrain*m,0.)*fade;
 float sa=clamp(sc.a,0.,1.)*fade;
 m=max(col.r,max(col.g,col.b));
 float aD=clamp(max(m,sa*.85),0.,1.);
 vec3 hue=col/max(m,1e-3);
 float aL=clamp(max(m*1.8,sa),0.,1.),od=clamp(sa-m*1.3,0.,1.);
 vec3 cL=mix(hue*mix(.4,.82,smoothstep(.5,1.,m))*aL,col,od);
 gl_FragColor=vec4(mix(col,cL,uInk),mix(aD,max(aL,od),uInk));
}`;

/* партии вершин: линии (полоса из треугольников с мягкими краями) и точки — за ядром (B) и перед ним (F) */
const makeBatch=(attrs,maxVerts)=>{const stride=attrs.reduce((a,b)=>a+b,0);return{attrs,stride,data:new Float32Array(stride*maxVerts),n:0,max:stride*maxVerts,buf:null,r:[]}};
const linesB=makeBatch([3,4],52000),linesF=makeBatch([3,4],52000),dotsB=makeBatch([4,4,1],6000),dotsF=makeBatch([4,4,1],6000);
const BATS=[linesB,linesF,dotsB,dotsF];
let R2D=false,LW=1;
const NX=new Float32Array(96),NY=new Float32Array(96);
/* лента по точкам (X,Y): полуширина w0→w1 (в «пикселях примера», LW переводит в пиксели холста), прозрачность a0→a1 */
function stroke(b,X,Y,n,w0,w1,c,a0,a1){
 if(n<2)return;
 if(R2D){if(b.r.length<1600)b.r.push({X:X.slice(0,n),Y:Y.slice(0,n),n,w:(w0+w1)*.5*LW,c:[c[0],c[1],c[2]],a:(a0+a1)*.5,a1});return}
 if(b.n+(n-1)*42>b.max)return;
 for(let i=0;i<n;i++){const p=i?i-1:0,q=i<n-1?i+1:n-1,dx=X[q]-X[p],dy=Y[q]-Y[p],l=Math.sqrt(dx*dx+dy*dy)||1;NX[i]=-dy/l;NY[i]=dx/l}
 const d=b.data,r=c[0],g=c[1],bl=c[2];let k=b.n;
 const v=(i,s)=>{const t=i/(n-1),h=(w0+(w1-w0)*t)*LW*s;d[k++]=X[i]+NX[i]*h;d[k++]=Y[i]+NY[i]*h;d[k++]=s;d[k++]=r;d[k++]=g;d[k++]=bl;d[k++]=a0+(a1-a0)*t};
 for(let i=0;i<n-1;i++){v(i,-1);v(i,1);v(i+1,-1);v(i+1,-1);v(i,1);v(i+1,1)}
 b.n=k}
/* светящаяся точка: 0 — шар, 1 — кольцо, 2 — ромб, 3 — звезда */
const QU=[-1,1,-1,-1,1,1],QV=[-1,-1,1,1,-1,1];
function dot(b,x,y,s,c,a,kind=0){
 if(a<=.004||s<=0)return;
 if(R2D){if(b.r.length<1400)b.r.push({x,y,s,c:[c[0],c[1],c[2]],a,k:kind});return}
 if(b.n+54>b.max)return;
 const d=b.data;let k=b.n;
 for(let i=0;i<6;i++){d[k++]=x+QU[i]*s;d[k++]=y+QV[i]*s;d[k++]=QU[i];d[k++]=QV[i];d[k++]=c[0];d[k++]=c[1];d[k++]=c[2];d[k++]=a;d[k++]=kind}
 b.n=k}

const GL=(()=>{
 let cv=null,gl=null,ok=false,bad=false,lost=false,isGL2=false,P=null,qb=null,texType=0,texFmt=0;
 const TG=new Map();
 const OPT={alpha:true,premultipliedAlpha:true,antialias:false,depth:false,stencil:false,preserveDrawingBuffer:false,powerPreference:'low-power'};
 function program(vs,fs,attribs){
  const p=gl.createProgram();
  for(const[type,src]of[[gl.VERTEX_SHADER,vs],[gl.FRAGMENT_SHADER,PREC+fs]]){const s=gl.createShader(type);gl.shaderSource(s,src);gl.compileShader(s);
   if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw new Error(String(gl.getShaderInfoLog(s)));gl.attachShader(p,s)}
  attribs.forEach((a,i)=>gl.bindAttribLocation(p,i,a));gl.linkProgram(p);
  if(!gl.getProgramParameter(p,gl.LINK_STATUS))throw new Error(String(gl.getProgramInfoLog(p)));
  const u={},n=+gl.getProgramParameter(p,gl.ACTIVE_UNIFORMS)||0;
  for(let i=n-1;i>=0;i--){const a=gl.getActiveUniform(p,i);if(a&&a.name)u[a.name]=gl.getUniformLocation(p,a.name)}
  return{p,u}}
 function build(){
  P={bg:program(VS_FULL,FS_BG,['aQ']),core:program(VS_CORE,FS_CORE,['aQ']),line:program(VS_LINE,FS_LINE,['aP','aC']),dot:program(VS_DOT,FS_DOT,['aP','aC','aK']),
   down:program(VS_FULL,FS_DOWN,['aQ']),up:program(VS_FULL,FS_UP,['aQ']),out:program(VS_FULL,FS_OUT,['aQ'])};
  qb=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,qb);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,1,-1,-1,1,-1,1,1,-1,1,1]),gl.STATIC_DRAW);
  for(const b of BATS)b.buf=gl.createBuffer();
  texType=gl.UNSIGNED_BYTE;texFmt=gl.RGBA;
  if(isGL2&&gl.getExtension('EXT_color_buffer_float')){texType=gl.HALF_FLOAT;texFmt=gl.RGBA16F}
  TG.clear()}
 function init(){
  if(ok)return true;if(bad||lost)return false;
  try{cv=document.createElement('canvas');cv.width=cv.height=8;
   gl=cv.getContext('webgl2',OPT);isGL2=!!gl;if(!gl)gl=cv.getContext('webgl',OPT);
   if(!gl||typeof gl.createProgram!=='function')throw new Error('нет WebGL');
   build();
   if(cv.addEventListener){
    cv.addEventListener('webglcontextlost',e=>{e.preventDefault();ok=false;lost=true});
    cv.addEventListener('webglcontextrestored',()=>{try{build();lost=false;ok=true}catch(e){bad=true}})}
   ok=true}catch(e){bad=true;ok=false}
  return ok}
 function quad(){gl.bindBuffer(gl.ARRAY_BUFFER,qb);gl.enableVertexAttribArray(0);gl.vertexAttribPointer(0,2,gl.FLOAT,false,0,0);gl.disableVertexAttribArray(1);gl.disableVertexAttribArray(2);gl.drawArrays(gl.TRIANGLES,0,6)}
 function flush(b){
  if(!b.n)return;
  gl.bindBuffer(gl.ARRAY_BUFFER,b.buf);gl.bufferData(gl.ARRAY_BUFFER,b.data.subarray(0,b.n),gl.DYNAMIC_DRAW);
  for(let i=0,off=0;i<3;i++){if(i>=b.attrs.length){gl.disableVertexAttribArray(i);continue}
   gl.enableVertexAttribArray(i);gl.vertexAttribPointer(i,b.attrs[i],gl.FLOAT,false,b.stride*4,off*4);off+=b.attrs[i]}
  gl.drawArrays(gl.TRIANGLES,0,b.n/b.stride)}
 function target(w,h){
  const tex=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,tex);
  gl.texImage2D(gl.TEXTURE_2D,0,texFmt,w,h,0,gl.RGBA,texType,null);
  for(const[k,v]of[[gl.TEXTURE_MIN_FILTER,gl.LINEAR],[gl.TEXTURE_MAG_FILTER,gl.LINEAR],[gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE],[gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE]])gl.texParameteri(gl.TEXTURE_2D,k,v);
  const fb=gl.createFramebuffer();gl.bindFramebuffer(gl.FRAMEBUFFER,fb);gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,tex,0);
  return{tex,fb,w,h}}
 /* цели — на каждый размер свои (панель, экран загрузки, окно обновления), не больше трёх */
 function targets(w,h){
  const key=w+'x'+h;let T=TG.get(key);if(T)return T;
  if(TG.size>=3){const[k0,old]=TG.entries().next().value;for(const t of[old.scene,...old.mips]){gl.deleteTexture(t.tex);gl.deleteFramebuffer(t.fb)}TG.delete(k0)}
  const nm=clamp(Math.round(Math.log2(Math.min(w,h)/22)),2,4);
  T={scene:target(w,h),mips:range(1,nm).map(i=>target(Math.max(2,w>>i),Math.max(2,h>>i)))};TG.set(key,T);return T}
 function bind(t,w,h){gl.bindFramebuffer(gl.FRAMEBUFFER,t?t.fb:null);gl.viewport(0,0,t?t.w:w,t?t.h:h)}
 function bloom(T){
  gl.activeTexture(gl.TEXTURE0);gl.disable(gl.BLEND);
  gl.useProgram(P.down.p);gl.uniform1i(P.down.u.uTex,0);
  let src=T.scene;
  T.mips.forEach((dst,i)=>{bind(dst);gl.bindTexture(gl.TEXTURE_2D,src.tex);gl.uniform2f(P.down.u.uT,1/src.w,1/src.h);gl.uniform1f(P.down.u.uCut,i?0:.2);quad();src=dst});
  gl.useProgram(P.up.p);gl.uniform1i(P.up.u.uTex,0);gl.enable(gl.BLEND);gl.blendFunc(gl.ONE,gl.ONE);
  for(let i=T.mips.length-1;i>0;i--){bind(T.mips[i-1]);gl.bindTexture(gl.TEXTURE_2D,T.mips[i].tex);gl.uniform2f(P.up.u.uT,.5/T.mips[i].w,.5/T.mips[i].h);quad()}
  gl.disable(gl.BLEND)}
 /* кадр в левый нижний угол холста-видеокарты (w×h); дальше его забирает drawImage */
 function render(w,h,U){
  if(!ok)return false;
  if(gl.isContextLost&&gl.isContextLost()){ok=false;lost=true;return false}
  if(cv.width<w||cv.height<h){cv.width=Math.max(cv.width,w);cv.height=Math.max(cv.height,h)}
  const T=targets(w,h),res=p=>gl.uniform2f(p.u.uRes,w,h);
  bind(T.scene);gl.disable(gl.BLEND);
  const bg=P.bg;gl.useProgram(bg.p);res(bg);gl.uniform2f(bg.u.uC,view.x,view.y);gl.uniform1f(bg.u.uUnit,view.unit);gl.uniform1f(bg.u.uTime,U.t);gl.uniform1f(bg.u.uDanger,S.danger);
  gl.uniform1f(bg.u.uBgK,U.bgK);gl.uniform3fv(bg.u.uBg,bgCol);gl.uniform3fv(bg.u.uA,pal[0]);gl.uniform3fv(bg.u.uB,pal[1]);quad();
  gl.enable(gl.BLEND);gl.blendFunc(gl.ONE,gl.ONE);
  gl.useProgram(P.line.p);res(P.line);flush(linesB);
  gl.useProgram(P.dot.p);res(P.dot);flush(dotsB);
  if(S.core>.03){const c=P.core,E=U.eye;gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA);gl.useProgram(c.p);res(c);
   gl.uniform2f(c.u.uC,view.x,view.y);gl.uniform1f(c.u.uR,coreRadius());gl.uniform1f(c.u.uTime,U.t);
   gl.uniform1f(c.u.uEye,E.mix);gl.uniform1f(c.u.uOpen,E.open);gl.uniform1f(c.u.uSlit,E.slit);gl.uniform1f(c.u.uEnergy,S.kick);gl.uniform2fv(c.u.uLook,S.look);
   gl.uniform3fv(c.u.uA,pal[0]);gl.uniform3fv(c.u.uB,pal[1]);gl.uniform3fv(c.u.uI1,E.i1);gl.uniform3fv(c.u.uI2,E.i2);gl.uniform3fv(c.u.uI3,E.i3);gl.uniform3fv(c.u.uE,E.e);
   quad();gl.blendFunc(gl.ONE,gl.ONE)}
  gl.useProgram(P.line.p);flush(linesF);gl.useProgram(P.dot.p);flush(dotsF);
  bloom(T);
  bind(null,w,h);
  const o=P.out;gl.useProgram(o.p);
  gl.activeTexture(gl.TEXTURE1);gl.bindTexture(gl.TEXTURE_2D,T.mips[0].tex);gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,T.scene.tex);
  gl.uniform1i(o.u.uScene,0);gl.uniform1i(o.u.uBloom,1);gl.uniform1f(o.u.uTime,U.t);gl.uniform1f(o.u.uGlitch,U.glitch);gl.uniform1f(o.u.uDanger,S.danger);
  gl.uniform1f(o.u.uAberr,U.aberr);gl.uniform1f(o.u.uFlash,U.flash);gl.uniform3fv(o.u.uFlashCol,S.flashCol);gl.uniform1f(o.u.uBloomK,U.bloomK);
  gl.uniform1f(o.u.uInk,U.ink);gl.uniform1f(o.u.uPow,U.pow);gl.uniform1f(o.u.uGrain,U.grain);gl.uniform2f(o.u.uFade,U.fade,0);
  quad();
  return true}
 return{init,render,get cv(){return cv},get ok(){return ok},get kind(){return ok?(isGL2?'webgl2':'webgl'):'2d'}}})();

/* ================= СИМУЛЯЦИЯ: нейроны, импульсы, эффекты ================= */
const S={
 id:'',mode:null,shape:null,prev:null,morph:1,heat:null,prevHeat:null,modeT:-9,cur:'',base0:'idle',force:null,
 t:0,yaw:1.05,pitch:.1,userYaw:0,userPitch:0,sway:0,
 core:.6,danger:0,breathe:.02,open:0,glitch:0,flash:0,flashCol:[1,0,0],shake:0,kick:0,zoom:1,dim:1,sag:0,hue:0,
 look:[0,0],lookT:[0,0],lookAt:0,spawn:0,fx:0,fx2:0,fired:0,wave:-1,beat2:0,beatT:-9,
 eye:0,eyeOpen:0,glance:0,glNext:40,nearT:-99,blinkT:0,blinkNext:2,
 mic:false,ear:0,micLvl:0,voice:0,voiceT:0,typeE:0,lvl:0,cpu:.2,power:1,bootZ:1,armed:0,hub:-1,lastAng:0,
 pose:{bx:0,by:0,rot:0,sx:1,sy:1},dark:true,last:null,cost:0,lastDraw:0,hv:null,
};
const pal=range(0,5).map(()=>[.5,.25,1]),bgCol=[.1,.03,.2];
let palT=pal.map(c=>c.slice()),bgT=bgCol.slice(),base=pal.map(c=>c.slice());
const neurons=[];
let signals=[],parts=[],rings=[],bolts=[],tentacles=[],walkers=[],filaments=[];
const GLYPHS='абвгдежзиклмнопрстуфхцчшэюя{}<>=+*#01';
const TOK=[];
const BANDS=new Float32Array(42);
const swapRemove=(a,i)=>{const last=a.pop();if(i<a.length)a[i]=last};
const dir3=()=>{const y=rnd(-1,1),th=rnd(TAU),q=Math.sqrt(1-y*y);return[Math.cos(th)*q,y,Math.sin(th)*q]};
const posOf=i=>[neurons[i].x,neurons[i].y,neurons[i].z];
function hueRot(c,a,o){const cs=Math.cos(a),sn=Math.sin(a),k=(1-cs)/3,s=Math.sqrt(1/3)*sn,r=c[0],g=c[1],b=c[2];
 o[0]=clamp(r*(cs+k)+g*(k-s)+b*(k+s),0,1);o[1]=clamp(r*(k+s)+g*(cs+k)+b*(k-s),0,1);o[2]=clamp(r*(k-s)+g*(k+s)+b*(cs+k),0,1);return o}

for(let i=0;i<N;i++){const d=dir3(),r=rnd(2.2,4.5);
 neurons.push({x:d[0]*r,y:d[1]*r,z:d[2]*r,vx:0,vy:0,vz:0,k:rnd(9,30),ph:rnd(TAU),a:0,ci:Math.random()*3|0,col:[1,1,1],size:Math.random()<.09?rnd(1.6,2.2):rnd(.65,1.2),dead:0,last:-9})}

function addSignal(e,from,to,gen,hot){
 if(signals.length>=MAXS)return;
 signals.push({e,from,to,t:0,v:S.mode.speed*(S.lvl>=3?.8:1)*rnd(.75,1.3)/Math.max(.14,S.shape.edges[e].len),gen,hot});S.fired++}
function pickNext(i,from,flow=S.mode.flow){
 const sh=S.shape,list=sh.adj[i];let best=null,bw=-1e9;
 for(const l of list){
  if(l.j===from&&list.length>1)continue;
  let w=Math.random();
  if(flow==='forward')w+=sh.p[l.j][0]>sh.p[i][0]+.05?2:-3;
  else if(flow==='backward')w+=sh.p[l.j][sh.axis||0]<sh.p[i][sh.axis||0]-.004?2:-3;
  else if(flow==='inward')w+=sh.rad[l.j]<sh.rad[i]-.01?2:-.5;
  else if(flow==='outward')w+=sh.rad[l.j]>sh.rad[i]+.01?2:-.5;
  else if(flow==='attack')w+=sh.rad[l.j]>sh.rad[i]+.01?1.1:0;
  if(w>bw){bw=w;best=l}}
 return bw<-1?null:best}
function pickStart(flow=S.mode.flow){
 const sh=S.shape;
 if(sh.sources&&(flow==='forward'||flow==='backward'&&Math.random()<.2))return pick(sh.sources);
 let i=Math.random()*N|0;
 if(flow==='inward'||flow==='attack'||flow==='outward')for(let k=0;k<5;k++){const j=Math.random()*N|0;if(flow==='inward'?sh.rad[j]>sh.rad[i]:sh.rad[j]<sh.rad[i])i=j}
 return i}
function emit(i,gen=0,hot=false,flow){const l=pickNext(i,-1,flow);if(l)addSignal(l.e,i,l.j,gen,hot)}
function spawnOne(flow){const i=pickStart(flow);neurons[i].a=Math.min(1.2,neurons[i].a+.45);emit(i,0,false,flow)}
function burst(x,y,z,col,count,speed,type='spark'){
 for(let k=0;k<count&&parts.length<280;k++){const d=dir3(),v=rnd(.3,1)*speed;
  parts.push({type,x,y,z,vx:d[0]*v,vy:d[1]*v,vz:d[2]*v,drag:3,g:-.5,age:0,life:rnd(.3,.85),col})}}
function token(i,ch){
 if(parts.length>220)return;const n=neurons[i];
 parts.push({type:'glyph',x:n.x,y:n.y,z:n.z,vx:rnd(.2,.55),vy:rnd(-.55,.1),vz:rnd(-.12,.12),drag:.5,g:-.25,age:0,life:rnd(.7,1.25),ch,col:n.col})}
function arrive(s){
 const i=s.to,n=neurons[i],m=S.mode;
 if(n.dead>0){if(Math.random()<.4)burst(n.x,n.y,n.z,pal[1],3,1);return}
 n.a=Math.min(1.3,n.a+.7);
 if(m.flow==='forward'&&S.shape.sinks&&S.shape.sinks.has(i)){const ch=TOK.length?TOK.shift():Math.random()<.45?pick(GLYPHS):'';if(ch)token(i,ch);return}
 if(s.gen<9&&Math.random()<m.branch){const l=pickNext(i,s.from);if(l)addSignal(l.e,i,l.j,s.gen+1,s.hot)}
 if(s.gen<4&&Math.random()<m.branch*.18)emit(i,s.gen+2)}
function makeBolt(a,b,jag){
 let pts=[a,b],d=Math.hypot(b[0]-a[0],b[1]-a[1],b[2]-a[2])*jag;
 for(let it=0;it<4;it++){const next=[pts[0]];for(let i=1;i<pts.length;i++){const p=pts[i-1],q=pts[i];next.push([0,1,2].map(k=>(p[k]+q[k])/2+rnd(-d,d)*.6),q)}pts=next;d*=.55}
 return pts}
const newTentacle=(k,age)=>({ang:k/6*TAU+rnd(-.4,.4),len:rnd(1.2,1.4)*EF,bend:rnd(-.5,.5),age,life:rnd(1.7,2.7)});

function setMode(id){
 const m=MODES[id]||MODES.idle,sh=getShape(m.shape),first=!S.mode,morph=sh!==S.shape;
 if(morph){S.prev=S.shape;S.prevHeat=S.heat;S.shape=sh;S.heat=new Float32Array(sh.edges.length);S.morph=S.prev?0:1}
 S.id=id;S.mode=m;S.modeT=S.t;
 base=range(0,5).map(k=>hex(m.colors[k%m.colors.length]));palT=base.map(c=>c.slice());bgT=hex(m.bg);
 if(first){pal.forEach((c,k)=>c.splice(0,3,...palT[k]));bgCol.splice(0,3,...bgT);S.core=m.core;S.pitch=m.pitch}
 signals=[];bolts=[];tentacles=[];walkers=[];filaments=[];parts=parts.filter(q=>q.type==='glyph');rings=[];
 S.fx=S.fx2=S.spawn=0;
 rings.push({r:.1,vr:3,age:0,life:.75,col:palT[0],w:3});
 const rm=RM.matches;
 if(!rm&&!first)S.glitch=Math.max(S.glitch,m.danger?1:.3);
 if(m.danger&&!rm){S.flash=.5;S.flashCol=[1,0,.08];S.shake=1.8;burst(0,0,0,palT[1],60,3.4,'ember')}
 if(m.danger)SFX.danger();else if(morph&&!first)SFX.morph();
 for(let k=Math.min(36,m.rate*1.4);k>0;k--)spawnOne()}
function poke(i){
 const n=neurons[i];n.a=1.35;n.dead=0;
 if(signals.length>MAXS-14)signals.length=MAXS-14;
 for(const l of S.shape.adj[i])addSignal(l.e,i,l.j,2,true);
 rings.push({node:i,r:.03,vr:1.2,age:0,life:.6,col:[1,1,1],w:2.5});
 burst(n.x,n.y,n.z,pal[1],16,1.7)}
/* ближайший к точке (доли холста панели) нейрон */
function nearest(fx,fy){
 const v=S.hv;if(!v)return Math.random()*N|0;
 const x=(fx*v.W-v.x)/v.unit,y=(fy*v.H-v.y)/v.unit;let best=0,bd=1e9;
 for(let i=0;i<N;i++){const d=(NXn[i]-x)**2+(NYn[i]-y)**2;if(d<bd){bd=d;best=i}}
 return best}
/* нейроны со стороны поля ввода (оно ниже панели): откуда приходят буквы */
function fromInput(){let best=0,bv=-1e9;for(let k=0;k<10;k++){const i=Math.random()*N|0,v=NYn[i]+rnd(-.15,.15);if(v>bv){bv=v;best=i}}return best}
function glance(d){if(S.mode.danger||S.mode.core<.3||S.glance>0||!GLC[S.id])return;S.glance=d;SFX.glance()}
function beat(k=.55){if(S.t-S.beatT<.3)return;S.beatT=S.t;S.kick=Math.min(1.5,S.kick+k);S.beat2=S.t+.17;
 rings.push({r:.08,vr:1.1,age:0,life:.55,col:pal[0],w:1.6});
 const sh=S.shape;for(let i=0;i<N;i++)if(sh.rad[i]<.55)neurons[i].a=Math.max(neurons[i].a,.9)}
function ring(r,vr,life,col,w,extra){rings.push(Object.assign({r,vr,age:0,life,col,w},extra||{}))}
function outward(n,hot){for(let k=0;k<n;k++){const i=pickStart('outward'),l=pickNext(i,-1,'outward');if(l)addSignal(l.e,i,l.j,3,hot)}}
function inward(n,hot){for(let k=0;k<n;k++){const i=pickStart('inward'),l=pickNext(i,-1,'inward');if(l)addSignal(l.e,i,l.j,3,hot)}}

/* события (звуки приложения — они же сигналы для сети): касание, сообщение, ответ, ошибка, файл, шаг инструмента… */
const CUE={
 pet:()=>{const t=now();poke(t-IN.tapT<700&&IN.tap?nearest(IN.tap[0],IN.tap[1]):fromInput())},
 send:()=>{ring(1.45,-1.8,.8,pal[0],2.2,{inward:1});inward(26,true);S.kick=Math.min(1.6,S.kick+.9);S.flash=Math.max(S.flash,.14);S.flashCol=pal[0].slice();S.glitch=Math.max(S.glitch,.12)},
 recv:()=>{ring(.1,2.6,.8,pal[1],2.6);outward(22,true);S.kick=Math.min(1.6,S.kick+.7)},
 err:()=>{if(RM.matches)return;S.glitch=Math.max(S.glitch,.55);S.shake=Math.max(S.shake,.35);for(let k=0;k<8;k++)pick(neurons).dead=rnd(.4,.9);const n=pick(neurons);burst(n.x,n.y,n.z,[1,.2,.15],10,1.4)},
 file:()=>{for(let k=0;k<3;k++){const d=dir3();parts.push({type:'packet',from:[0,0,0],to:[d[0]*1.2,d[1]*.8,d[2]*1.2],age:-k*.12,life:.6,col:pal[k%3]})}},
 tick:()=>{ring(.1,1.6,.45,pal[1],1.2);outward(6,false)},
 step:()=>{S.kick=Math.min(1.5,S.kick+.35);for(let k=0;k<10;k++)spawnOne()},
 boop:()=>glance(2),
 ok:()=>{S.wave=0;ring(.15,2.4,.9,pal[0],2.6);S.kick=Math.min(1.5,S.kick+.6)},
 tock:()=>beat(.45),
 whistle:()=>ring(.2,1.4,.9,pal[2],1.6),
 note:()=>{const i=Math.random()*N|0;rings.push({node:i,r:.03,vr:.8,age:0,life:.6,col:pal[Math.random()*3|0],w:1.6});neurons[i].a=1.3},
 sneeze:()=>{const n=pick(neurons);burst(n.x,n.y,n.z,pal[1],16,2);S.glitch=Math.max(S.glitch,.25)},
 laugh:()=>{for(let k=0;k<3;k++)ring(.12,1.5,.6,pal[k],1.4,{age:-k*.13})},
 crash:()=>{if(RM.matches)return;S.glitch=1;S.shake=1;S.flash=.4;S.flashCol=[1,.1,.15]},
 type:()=>spawnOne(),
};
CUE.achieve=CUE.fanfare=CUE.ok;CUE.clank=CUE.splat=CUE.firework=CUE.sneeze;
const CQ=[];
const ENTER={hello:()=>{glance(2.2);CUE.whistle()},wink:()=>glance(1.2),sudo:()=>glance(2.6),happy:()=>CUE.ok(),cool:()=>CUE.whistle(),
 laugh:()=>CUE.laugh(),surprised:()=>{S.kick=1.2;S.flash=.2;S.flashCol=pal[1].slice();ring(.1,2.8,.6,pal[1],2)}};

function effects(dt){
 const t=S.t,sh=S.shape,rm=RM.matches;S.fx+=dt;S.fx2+=dt;
 switch(S.id){
  case'think':{
   while(walkers.length<3)walkers.push({i:Math.random()*N|0,from:-1,left:8+Math.random()*12|0,acc:rnd(.07)});
   for(let k=walkers.length-1;k>=0;k--){const w=walkers[k];w.acc+=dt;if(w.acc<.07)continue;w.acc=0;
    const opts=sh.adj[w.i].filter(l=>l.j!==w.from),l=opts.length?pick(opts):null;
    if(!l||--w.left<0){for(const o of sh.adj[w.i])addSignal(o.e,w.i,o.j,6,true);
     rings.push({node:w.i,r:.02,vr:.9,age:0,life:.6,col:[1,.85,1],w:2});walkers.splice(k,1);if(Math.random()<.4)SFX.insight();continue}
    S.heat[l.e]=2.4;neurons[l.j].a=1.3;w.from=w.i;w.i=l.j}
   break}
  case'listen':{const e=Math.min(1,S.micLvl*3+S.typeE*.6);if(S.fx>.42-.24*e){S.fx=0;ring(1.3*EF,-1.3,1,pal[Math.random()*3|0],2.2,{inward:1})}break}
  case'speak':if(S.voice>.3&&S.fx>.16){S.fx=0;ring(.22,1.5,.75,pal[Math.random()*3|0],1.6);outward(2,false)}break;
  case'search':{
   while(tentacles.length<6)tentacles.push(newTentacle(tentacles.length,rnd(-.8,0)));
   for(let k=0;k<tentacles.length;k++){const q=tentacles[k];q.age+=dt;if(q.age>q.life)tentacles[k]=newTentacle(k,0)}
   const ang=(t*2.1)%TAU;if(ang<S.lastAng)SFX.sonar();S.lastAng=ang;
   for(let i=0;i<N;i++){const p=sh.p[i];let d=Math.atan2(p[2],p[0])-ang;d=Math.atan2(Math.sin(d),Math.cos(d));
    if(Math.abs(d)<.08&&t-neurons[i].last>1){neurons[i].last=t;neurons[i].a=1.15;if(Math.random()<.35)emit(i,6)}}
   break}
  case'analyze':{const x=Math.sin(t*1.1)*1.02;
   for(let i=0;i<N;i++){const n=neurons[i];if(Math.abs(n.x-x)<.1){n.a=Math.max(n.a,.85);if(Math.random()<dt*2.5)emit(i,6)}}
   break}
  case'danger':
   if(S.fx>.085){S.fx=0;bolts=[];
    for(let k=0;k<4;k++){const tip=pick(sh.tips);bolts.push(makeBolt([0,0,0],posOf(tip),.2));if(k<2)neurons[tip].a=1.2}
    if(Math.random()<.5)bolts.push(makeBolt(posOf(pick(sh.tips)),posOf(pick(sh.tips)),.28))}
   if(S.fx2>1.7){S.fx2=0;ring(.3,3,.6,[1,.04,.1],3.5);SFX.pulse();if(!rm){S.shake=Math.max(S.shake,.9);if(Math.random()<.65)S.glitch=.7}}
   if(Math.random()<dt*30)parts.push({type:'ember',x:rnd(-1.3,1.3),y:rnd(-1.3,-.7),z:rnd(-1.1,1.1),vx:rnd(-.15,.15),vy:rnd(.4,1.1),vz:rnd(-.15,.15),drag:.2,g:0,age:0,life:rnd(1,2.2),col:Math.random()<.65?pal[0]:pal[1]});
   break;
  case'overload':
   if(Math.random()<dt*22)parts.push({type:'ember',x:rnd(-1.2,1.2),y:rnd(-1.2,-.6),z:rnd(-1,1),vx:rnd(-.2,.2),vy:rnd(.5,1.3),vz:rnd(-.2,.2),drag:.2,g:0,age:0,life:rnd(.8,1.8),col:Math.random()<.6?pal[0]:pal[1]});
   if(S.fx2>1.1){S.fx2=rnd(-.4,.3);if(!rm){S.glitch=Math.max(S.glitch,.5);S.shake=Math.max(S.shake,.5)}ring(.2,2,.6,pal[0],3)}
   break;
  case'error':
   if(S.fx>.13){S.fx=0;const n=pick(neurons);n.dead=rnd(.4,1.6);burst(n.x,n.y,n.z,pal[Math.random()*2|0],7,1.4)}
   if(S.fx2>1.25){S.fx2=rnd(-.5,.4);if(!rm){S.glitch=.85;S.shake=.55}}
   break;
  case'doubt':
   if(S.fx>.35){S.fx=0;pick(neurons).dead=rnd(.2,.6)}
   if(S.fx2>2){S.fx2=rnd(-.8,0);if(!rm)S.glitch=Math.max(S.glitch,.35)}
   break;
  case'crash':
   if(S.fx>.08){S.fx=0;pick(neurons).dead=rnd(.8,2.4)}
   if(S.fx2>.9){S.fx2=rnd(-.4,.3);if(!rm){S.glitch=1;S.flash=.15;S.flashCol=[.4,.6,1]}}
   break;
  case'memory':if(S.fx>.085){S.fx=0;parts.push({type:'spiral',a:rnd(TAU),r:rnd(1.4,1.52)*EF,x:9,y:rnd(-.05,.05),z:9,age:0,life:1.5,col:pal[Math.random()*3|0]})}break;
  case'send':case'show':
   if(S.fx>(S.id==='show'?.07:.1)){S.fx=0;parts.push({type:'spiral',out:1,a:rnd(TAU),r:.16,x:9,y:rnd(-.05,.05),z:9,age:0,life:1.3,col:pal[Math.random()*3|0]})}
   if(S.id==='show'&&S.fx2>.45){S.fx2=0;ring(.1,2.4,.7,pal[Math.random()*3|0],2)}
   break;
  case'learn':case'dream':
   if(S.fx>(S.id==='dream'?.7:.09)&&filaments.length<(S.id==='dream'?6:24)){S.fx=0;const a=Math.random()*N|0;
    for(let k=0;k<30;k++){const b=Math.random()*N|0,d=dist(sh.p,a,b);if(d>.35&&d<1.05){filaments.push({a,b,age:0,life:S.id==='dream'?2.6:1.25});break}}}
   break;
  case'swarm':
   if(S.fx>.2){S.fx=0;const a=Math.random()*5|0,A=sh.centers[a],B=Math.random()<.5?[0,0,0]:sh.centers[(a+1+(Math.random()*4|0))%5],back=Math.random()<.5;
    parts.push({type:'packet',from:back?B:A,to:back?A:B,age:0,life:.65,col:pal[1+a%4]})}
   break;
  case'tools':
   if(S.fx>.15){S.fx=0;const m=S.hub>=0&&Math.random()<.65?S.hub:Math.random()*6|0,out=Math.random()<.5,c=sh.centers[m];
    parts.push({type:'packet',from:out?[0,0,0]:c,to:out?c:[0,0,0],age:0,life:.6,col:pal[m%3]})}
   if(S.hub>=0)for(const i of sh.members[S.hub])if(Math.random()<dt*3)neurons[i].a=Math.max(neurons[i].a,.9);
   break;
  case'success':if(S.fx>1.7){S.fx=0;S.wave=0;ring(.15,2.4,.9,pal[0],2.6)}break;
  case'bond':if(S.fx>S.mode.beat){S.fx=0;beat(.6);SFX.beat()}break;
  case'sad':if(S.fx>1.4){S.fx=0;const n=pick(neurons);parts.push({type:'ember',x:n.x,y:n.y,z:n.z,vx:0,vy:-.05,vz:0,drag:.5,g:-.35,age:0,life:1.8,col:pal[1]})}break;
  case'sleep':if(S.fx>3.6){S.fx=0;ring(.1,.45,2.2,pal[0],1.2)}break;
  case'vision':if(S.fx>2.4){S.fx=0;S.lookT=[rnd(-.8,.8),rnd(-.4,.4)];S.lookAt=S.t+1.6}break;
 }}

/* напряжение контекста: 2 — редкие сбои, 3 — сеть тускнеет, часть нейронов гаснет, сбои чаще */
function stress(dt){
 if(S.lvl<2||RM.matches)return;
 S.st=(S.st||0)-dt;
 if(S.st<=0){S.st=S.lvl>=3?rnd(2,5):rnd(4,9);S.glitch=Math.max(S.glitch,S.lvl>=3?.6:.35);if(S.lvl>=3)S.shake=Math.max(S.shake,.3);for(let k=0;k<3;k++)pick(neurons).dead=rnd(.4,1)}
 if(S.lvl>=3&&Math.random()<dt*6)pick(neurons).dead=rnd(1,2.5)}

function update(dt){
 S.t+=dt;
 const m=S.mode,rm=RM.matches,ease=1-Math.exp(-dt*3);
 S.morph=Math.min(1,S.morph+dt/.9);
 while(CQ.length){const f=CUE[CQ.shift()];if(f)try{f()}catch(e){}}
 if(m.rainbow&&!rm){S.hue+=dt*m.rainbow*1.4;for(let k=0;k<5;k++)hueRot(base[k],S.hue,palT[k])}
 for(let k=0;k<5;k++)for(let c=0;c<3;c++)pal[k][c]+=(palT[k][c]-pal[k][c])*ease;
 for(let c=0;c<3;c++)bgCol[c]+=(bgT[c]-bgCol[c])*ease;
 S.voice+=(S.voiceT-S.voice)*(S.voiceT>S.voice?.55:.18);
 S.ear+=((S.mic&&S.id!=='listen'?1:0)-S.ear)*ease*2;
 S.core+=(m.core*(1+S.voice*.3+S.typeE*.08)+(m.core<.3&&S.eye>.05?.9*S.eye:0)-S.core)*ease;
 S.danger+=((m.danger||0)-S.danger)*ease;
 S.breathe+=(m.breathe-S.breathe)*ease;
 S.pitch+=(m.pitch-S.pitch)*ease;
 S.zoom+=((m.zoom||1)*S.bootZ-S.zoom)*ease*(S.bootZ<1?2.2:1);
 S.dim+=((m.dim||1)*(S.lvl>=3?.84:1)-S.dim)*ease;
 S.sag+=((m.sag||0)-S.sag)*ease;
 S.open+=((m.danger||0)-S.open)*(1-Math.exp(-dt*(m.danger?4:9)));
 /* спокойный глаз: открывается в «зрении» и когда ядро «смотрит» на тебя; моргает */
 const eyeT=(m.eye||S.glance>0)&&!m.danger?1:0;
 S.eye+=(eyeT-S.eye)*(1-Math.exp(-dt*(eyeT?6:8)));
 S.eyeOpen+=((eyeT&&S.eye>.7?1:0)-S.eyeOpen)*(1-Math.exp(-dt*(eyeT?4:10)));
 if(S.glance>0)S.glance-=dt;
 if(S.t>S.blinkNext){S.blinkT=S.t;S.blinkNext=S.t+rnd(1.6,4.5)}
 S.glitch*=Math.exp(-dt*3.6);if(m.glitch&&!rm)S.glitch=Math.max(S.glitch,.06*m.glitch);
 S.flash*=Math.exp(-dt*5);S.shake*=Math.exp(-dt*4);S.kick*=Math.exp(-dt*4);
 if(rm){S.glitch=0;S.flash=0;S.shake=0}
 if(m.danger&&!rm)S.shake=Math.max(S.shake,.16);
 if(S.beat2&&S.t>S.beat2){S.beat2=0;S.kick=Math.min(1.5,S.kick+.3)}
 if(m.sway){let d=m.yaw-S.yaw;d=Math.atan2(Math.sin(d),Math.cos(d));S.yaw+=d*ease}
 else S.yaw+=m.spin*dt*(rm?.3:1);
 S.sway+=((m.sway||0)-S.sway)*ease;
 gaze(dt);
 const tk=1-Math.exp(-dt*2);S.userYaw+=(-S.look[0]*.32-S.userYaw)*tk;S.userPitch+=(S.look[1]*.16-S.userPitch)*tk;
 /* набор текста: импульсы от поля ввода к ядру, стирание — назад, вставка — волна */
 while(IN.q.length){const k=IN.q.shift();
  if(k==='k'||k==='v'){const i=fromInput();neurons[i].a=1.25;for(let j=0;j<2;j++)emit(i,4,true,'inward');rings.push({node:i,r:.02,vr:.9,age:0,life:.4,col:pal[1].slice(),w:1.2});S.typeE=Math.min(1.5,S.typeE+.3);S.kick=Math.min(1.5,S.kick+.08);if(k==='k')SFX.key()}
  else if(k==='d'){const i=fromInput();neurons[i].dead=.18;emit(i,6,false,'outward');S.typeE=Math.min(1.5,S.typeE+.15)}
  else{ring(1.3*EF,-1.5,.7,pal[0],2,{inward:1});inward(14,true);S.kick=Math.min(1.5,S.kick+.5);S.typeE=1.5;SFX.key()}}
 S.typeE*=Math.exp(-dt*2);
 const sh=S.shape,br=S.breathe,sag=S.sag;
 for(let i=0;i<N;i++){
  const n=neurons[i],g=sh.p[i],k=n.k,c=Math.sqrt(k)*1.35,s=1+Math.sin(S.t*1.5+n.ph*.3+sh.rad[i]*2.6)*br,gy=g[1]*s*(1-sag*.22)-sag*.2;
  n.vx+=((g[0]*s-n.x)*k-n.vx*c)*dt;n.vy+=((gy-n.y)*k-n.vy*c)*dt;n.vz+=((g[2]*s-n.z)*k-n.vz*c)*dt;
  n.x+=n.vx*dt;n.y+=n.vy*dt;n.z+=n.vz*dt;
  n.a*=Math.exp(-dt*3.2);if(n.dead>0)n.dead-=dt;
  const tc=pal[sh.ci?sh.ci[i]:n.ci],e2=Math.min(1,ease*2);
  n.col[0]+=(tc[0]-n.col[0])*e2;n.col[1]+=(tc[1]-n.col[1])*e2;n.col[2]+=(tc[2]-n.col[2])*e2}
 S.spawn+=dt*m.rate*(1+S.ear*.5+S.voice*.8+S.typeE*.4+(S.lvl===1?.1:0))*(S.lvl>=3?.7:1)*(.85+.3*S.cpu);
 while(S.spawn>=1){S.spawn--;spawnOne()}
 const cool=Math.exp(-dt*2.6);
 for(let i=0;i<S.heat.length;i++)S.heat[i]*=cool;
 if(S.morph<1&&S.prevHeat)for(let i=0;i<S.prevHeat.length;i++)S.prevHeat[i]*=cool;
 for(let i=signals.length-1;i>=0;i--){const s=signals[i];s.t+=s.v*dt;S.heat[s.e]=Math.min(2.4,S.heat[s.e]+dt*(s.hot?9:5));if(s.t>=1){swapRemove(signals,i);arrive(s)}}
 effects(dt);stress(dt);
 if(S.wave>=0){S.wave+=dt/.9;const R=S.wave*1.5;for(let i=0;i<N;i++)if(Math.abs(sh.rad[i]-R)<.1)neurons[i].a=Math.max(neurons[i].a,1.1);if(S.wave>1)S.wave=-1}
 for(let i=parts.length-1;i>=0;i--){const q=parts[i];q.age+=dt;
  if(q.age>=q.life){swapRemove(parts,i);continue}
  if(q.age<0)continue;
  if(q.type==='spiral'){
   if(q.out){q.r+=dt*1.05;q.a+=dt*3.2;if(q.r>1.45*EF)q.age=q.life}else{q.r-=dt*1.05;q.a-=dt*3.2;if(q.r<.16){q.age=q.life;S.kick=Math.min(1.5,S.kick+.4)}}
   q.x=Math.cos(q.a)*q.r;q.z=Math.sin(q.a)*q.r}
  else if(q.type!=='packet'){const k=Math.exp(-dt*q.drag);q.vx*=k;q.vy=q.vy*k+q.g*dt;q.vz*=k;q.x+=q.vx*dt;q.y+=q.vy*dt;q.z+=q.vz*dt}}
 for(const list of[rings,filaments])for(let i=list.length-1;i>=0;i--){const r=list[i];r.age+=dt;if(r.vr&&r.age>0)r.r+=r.vr*dt;if(r.age>=r.life)swapRemove(list,i)}
 /* приглашение «взглянуть»: курсор подошёл к ядру после долгого перерыва или просто иногда в покое */
 if(IN.rect&&IN.ptr&&now()-IN.ptrT<400){const dx=IN.ptr[0]-IN.rect[0],dy=IN.ptr[1]-IN.rect[1];if(dx*dx+dy*dy<130*130){if(S.t-S.nearT>25)glance(2.4);S.nearT=S.t}}
 if(S.id==='idle'&&S.t>S.glNext){S.glNext=S.t+rnd(50,110);glance(1.9)}
 SND.tick(dt)}

/* ================= ВЗГЛЯД ================= */
function gaze(dt){
 const t=now();let tx=null,ty=null;
 if(t-IN.typeT<2600&&IN.inp){tx=IN.inp[0];ty=IN.inp[1]}
 else if(IN.ptr&&t-IN.ptrT<4000){tx=IN.ptr[0];ty=IN.ptr[1]}
 if(tx!==null&&IN.rect){const dx=tx-IN.rect[0],dy=ty-IN.rect[1],L=Math.hypot(dx,dy)||1,k=Math.min(1,L/240);S.lookT=[dx/L*k,dy/L*k*.8];S.lookAt=S.t+.6}
 else if(S.t>S.lookAt){S.lookAt=S.t+rnd(.6,2.2);S.lookT=S.glance>0?[rnd(-.15,.15),rnd(0,.15)]:[rnd(-.7,.7),rnd(-.4,.4)]}
 for(let k=0;k<2;k++)S.look[k]+=(S.lookT[k]-S.look[k])*(1-Math.exp(-dt*9))}

/* ================= ВХОДЫ: курсор, касание, набор текста, микрофон, голос ================= */
const IN={ptr:null,ptrT:-1e9,tap:null,tapT:-1e9,typeT:-1e9,q:[],inp:null,rect:null,rectT:-1e9,ansN:0,micEl:null,fb:null,lvl:0};
try{
 const opt={passive:true,capture:true};
 document.addEventListener('pointermove',e=>{IN.ptr=[e.clientX,e.clientY];IN.ptrT=now()},opt);
 document.addEventListener('pointerdown',e=>{IN.ptr=[e.clientX,e.clientY];IN.ptrT=now();const r=IN.rect;
  if(r&&Math.abs(e.clientX-r[0])<=r[2]/2&&Math.abs(e.clientY-r[1])<=r[3]/2){IN.tap=[(e.clientX-r[4])/r[2],(e.clientY-r[5])/r[3]];IN.tapT=now()}},opt);
 document.addEventListener('input',e=>{const el=e.target;if(!el||el.id!=='inp'||!isOn()||!el.value)return;const it=e.inputType||'';IN.typeT=now();
  if(IN.q.length<24)IN.q.push(!e.isTrusted||!it?'v':/^delete/.test(it)?'d':/paste|drop/i.test(it)?'p':'k');
  try{const r=el.getBoundingClientRect(),pos=el.selectionStart||0;IN.inp=[r.left+12+(pos*7.2)%Math.max(40,r.width-24),r.top+r.height/2]}catch(x){}},true);
}catch(e){}
function hear(o){
 const an=window.personalComputerMic&&personalComputerMic()||null;
 if(!IN.micEl)IN.micEl=byId('mic');
 const rec=!!an||!!(IN.micEl&&IN.micEl.classList&&IN.micEl.classList.contains('rec'));
 if(rec!==S.mic){S.mic=rec;if(S.mode)rec?SFX.ear(1):SFX.ear(0)}
 const va=!rec&&window.personalComputerVoice&&personalComputerVoice()||null,src=an||va;
 if(src&&src.getByteFrequencyData){
  if(!IN.fb||IN.fb.length!==src.frequencyBinCount)IN.fb=new Uint8Array(src.frequencyBinCount);
  src.getByteFrequencyData(IN.fb);const bin=(src.context?src.context.sampleRate:48000)/src.fftSize,B=BANDS.length;let tot=0;
  for(let b=0;b<B;b++){const f0=80*Math.pow(62.5,b/B),f1=80*Math.pow(62.5,(b+1)/B),i0=Math.floor(f0/bin),i1=Math.max(i0+1,Math.ceil(f1/bin));let s=0;
   for(let i=i0;i<i1&&i<IN.fb.length;i++)s=Math.max(s,IN.fb[i]);const v=s/255;BANDS[b]+=(v-BANDS[b])*(v>BANDS[b]?.6:.25);tot+=BANDS[b]}
  IN.lvl=tot/B;IN.real=1}
 else{IN.real=0;IN.lvl*=.9;for(let b=0;b<BANDS.length;b++)BANDS[b]*=.9}
 S.micLvl=an?IN.lvl:0;
 const tts=!!(window.speechSynthesis&&speechSynthesis.speaking),mo=o.d&&o.d.face&&typeof o.d.face.mo==='number'?o.d.face.mo:null;
 S.voiceT=va?Math.min(1,IN.lvl*2.6):o.cur==='talking'||tts?(mo!==null?mo:.5+.5*Math.sin(S.t*9)):0}
function modeFor(o){
 if(S.force&&MODES[S.force])return S.force;
 let id=MAP[o.cur];if(!id)id=o.cur==='poke'?S.base0:'idle';else S.base0=id;
 if(S.mic&&(CALM[id]||id==='speak'||id==='listen'))return'listen';
 if(CALM[id]&&now()-IN.typeT<2600)return'listen';
 return id}
function inputs(o,cv,dt){
 const t=now();
 if(o.cur!==S.cur){S.cur=o.cur;S.hub=HUB[o.cur]??-1;const f=ENTER[o.cur];if(f&&S.mode)try{f()}catch(e){}}
 if(cv&&cv.getBoundingClientRect&&t-IN.rectT>500){IN.rectT=t;const r=cv.getBoundingClientRect();if(r&&r.width>0)IN.rect=[r.left+r.width/2,r.top+r.height/2,r.width,r.height,r.left,r.top]}
 hear(o);
 const lvl=o.ctx&&+o.ctx.lvl||0;if(lvl>S.lvl&&S.mode&&!RM.matches){S.glitch=Math.max(S.glitch,.45+lvl*.15);S.flash=.22;S.flashCol=lvl>=3?[1,.12,.1]:[1,.6,.1]}S.lvl=lvl;
 const d=o.d||{},pz=S.pose,pk=Math.min(1,dt*16);
 S.cpu=clamp((+d.cpu||20)/100,0,1);
 pz.bx+=((+d.bx||0)-pz.bx)*pk;pz.by+=((+d.by||0)-pz.by)*pk;pz.rot+=((+d.rot||0)-pz.rot)*pk;pz.sx+=((+d.sx||1)-pz.sx)*pk;pz.sy+=((+d.sy||1)-pz.sy)*pk;
 if(+d.by<-3&&!S.hop){S.hop=1;S.kick=Math.min(1.5,S.kick+.25)}else if(!(+d.by<-1))S.hop=0;
 if(o.shake&&!RM.matches)S.shake=Math.max(S.shake,Math.min(1.2,+o.shake||0));
 /* ответ пишется — настоящие буквы ответа вылетают из выходного слоя */
 const ans=o.live&&typeof o.live.ans==='string'?o.live.ans:'';
 if(ans.length<IN.ansN)IN.ansN=0;
 if(ans.length>IN.ansN){const add=ans.slice(IN.ansN).replace(/\s+/g,'');IN.ansN=ans.length;for(const ch of add.slice(-6))TOK.push(ch);if(TOK.length>12)TOK.splice(0,TOK.length-12)}
 /* питание экрана (перезагрузка): гаснет — сеть сжимается в точку; включается — вспыхивает заново */
 S.power=clamp(o.power??1,0,1);
 if(S.id==='boot'){if(S.power<.35){S.bootZ=.22;S.armed=1}else if(S.armed){S.armed=0;S.bootZ=1;ignite()}}else{S.bootZ=1;S.armed=0}
 const want=modeFor(o);
 if(want!==S.id&&(!S.mode||S.t-S.modeT>.3||URG[want]))setMode(want)}
function ignite(){
 if(RM.matches)return;
 burst(0,0,0,pal[0],50,3,'spark');ring(.05,3.2,.9,pal[1],3.5);ring(.05,2,1.1,pal[0],2);outward(30,true);
 S.flash=.6;S.flashCol=[.7,.85,1];S.kick=1.5;S.glitch=Math.max(S.glitch,.3)}

/* ================= ОТРИСОВКА СЕТИ ================= */
const view={W:100,H:100,x:50,y:50,unit:30,c:1,s:0,cp:1,sp:0,rc:1,rs:0,kx:1,ky:1};
const CAM=3.8;
const PX=new Float32Array(N),PY=new Float32Array(N),PS=new Float32Array(N),PZ=new Float32Array(N),NXn=new Float32Array(N),NYn=new Float32Array(N);
const QXs=new Float32Array(1200),QYs=new Float32Array(1200);
const BX=new Float32Array(96),BY=new Float32Array(96),EX=new Float32Array(96),EY=new Float32Array(96);
const PR={x:0,y:0,s:1,z:0},tmp=[0,0,0];
function project(x,y,z){
 const x1=x*view.c+z*view.s,z1=z*view.c-x*view.s,y2=y*view.cp+z1*view.sp,z2=z1*view.cp-y*view.sp,s=CAM/Math.max(.8,CAM+z2);
 const px=x1*s*view.unit*view.kx,py=-y2*s*view.unit*view.ky;
 PR.x=view.x+px*view.rc-py*view.rs;PR.y=view.y+px*view.rs+py*view.rc;PR.s=s;PR.z=z2;return PR}
const depthK=z=>clamp(1-z*.45,.28,1.45);
const coreRadius=()=>view.unit*.235*S.core*(1+S.kick*.08);
const eyeMix=()=>Math.max(S.danger,S.eye);
function eyeFade(x,y){
 const E=eyeMix();if(E<.05)return 1;
 const R=coreRadius(),dx=(x-view.x)/(R*1.6),dy=(y-view.y)/(R*.95),d=dx*dx+dy*dy;
 return d>=1.6?1:1-E*(1-clamp((d-.7)/.9,0,1))*.93}
const whiten=(c,m)=>{tmp[0]=c[0]+(1-c[0])*m;tmp[1]=c[1]+(1-c[1])*m;tmp[2]=c[2]+(1-c[2])*m;return tmp};
function setupView(gw,gh,k){
 const yaw=S.yaw+Math.sin(S.t*.42)*S.sway+S.userYaw,pitch=clamp(S.pitch+S.userPitch,-1.45,1.45),pz=S.pose,bu=gh/92;
 view.W=gw;view.H=gh;view.c=Math.cos(yaw);view.s=Math.sin(yaw);view.cp=Math.cos(pitch);view.sp=Math.sin(pitch);
 view.unit=Math.min(gw,gh)*.34*S.zoom;
 const sk=RM.matches?0:S.shake*view.unit*.022;
 view.x=gw/2+pz.bx*bu*.5+rnd(-sk,sk);view.y=gh/2+pz.by*bu*.5+rnd(-sk,sk);
 view.rc=Math.cos(pz.rot*.8);view.rs=Math.sin(pz.rot*.8);view.kx=pz.sx;view.ky=pz.sy;
 LW=Math.max(view.unit/100,.62*k)}
function drawEdges(sh,heat,alpha,current){
 if(alpha<.01)return;
 for(let k=0;k<sh.edges.length;k++){
  const e=sh.edges[k],a=neurons[e.a],b=neurons[e.b],q=project((a.x+b.x)*.5+e.ox,(a.y+b.y)*.5+e.oy,(a.z+b.z)*.5+e.oz),qx=q.x,qy=q.y;
  if(current){QXs[k]=qx;QYs[k]=qy}
  const h=heat?heat[k]:0,z=(PZ[e.a]+PZ[e.b])*.5;
  let al=alpha*depthK(z)*(.15*e.shade+h*.25+(a.a+b.a)*.07)*(sh.wire||1);
  if(sh.brokenFrom!==undefined&&k>=sh.brokenFrom)al*=Math.random()<.35?2.4:.12;
  if(a.dead>0||b.dead>0)al*=.25;
  if(z<=0)al*=eyeFade(qx,qy);
  if(al<.012)continue;
  const seg=sh.curve>.02?5:1,ax=PX[e.a],ay=PY[e.a],bx=PX[e.b],by=PY[e.b];
  for(let i=0;i<=seg;i++){const t=i/seg,u=1-t;BX[i]=u*u*ax+2*u*t*qx+t*t*bx;BY[i]=u*u*ay+2*u*t*qy+t*t*by}
  tmp[0]=(a.col[0]+b.col[0])*.5;tmp[1]=(a.col[1]+b.col[1])*.5;tmp[2]=(a.col[2]+b.col[2])*.5;
  const w=(1.6+h*1.2)*(PS[e.a]+PS[e.b])*.5;
  stroke(z>0?linesB:linesF,BX,BY,seg+1,w,w,tmp,al,al)}}
function drawSignals(){
 for(const s of signals){
  const ax=PX[s.from],ay=PY[s.from],bx=PX[s.to],by=PY[s.to],qx=QXs[s.e],qy=QYs[s.e];
  const z=PZ[s.from]+(PZ[s.to]-PZ[s.from])*s.t,t0=Math.max(0,s.t-(s.hot?.62:.44)),n=6;
  for(let i=0;i<n;i++){const t=t0+(s.t-t0)*i/(n-1),u=1-t;BX[i]=u*u*ax+2*u*t*qx+t*t*bx;BY[i]=u*u*ay+2*u*t*qy+t*t*by}
  const al=depthK(z)*(z<=0?eyeFade(BX[n-1],BY[n-1]):1)*S.morph,c=whiten(neurons[s.from].col,s.hot?.5:.16);
  stroke(z>0?linesB:linesF,BX,BY,n,.3,(s.hot?4.4:3)*PS[s.from],c,0,al);
  dot(z>0?dotsB:dotsF,BX[n-1],BY[n-1],view.unit*(s.hot?.08:.052)*PS[s.from],c,al)}}
function drawNeurons(){
 for(let i=0;i<N;i++){
  const n=neurons[i],z=PZ[i],a=n.a,size=view.unit*.083*n.size*PS[i]*(1+a*.55)*(S.shape.size||1);
  let al=depthK(z)*(.62+a*.36);
  if(n.dead>0)al*=Math.random()<.15?.9:.13;
  if(z<=0)al*=eyeFade(PX[i],PY[i]);
  const b=z>0?dotsB:dotsF;
  dot(b,PX[i],PY[i],size,whiten(n.col,clamp(a-.7,0,.5)),al);
  if(a>1)dot(b,PX[i],PY[i],size*2.2,n.col,(a-.95)*.9*al,3)}}
function line3(pts,w0,w1,c,a0,a1,batch){
 const n=Math.min(pts.length,96);let z=0;
 for(let i=0;i<n;i++){const q=project(pts[i][0],pts[i][1],pts[i][2]);EX[i]=q.x;EY[i]=q.y;z+=q.z}
 stroke(batch||(z>0?linesB:linesF),EX,EY,n,w0,w1,c,a0,a1)}
function dot3(p,size,c,a,kind){const q=project(p[0],p[1],p[2]);if(q.s<2.4)dot(q.z>0?dotsB:dotsF,q.x,q.y,view.unit*size*q.s,c,a,kind)}
const circle3=(r,y,n=56)=>range(0,n).map(i=>{const an=i/(n-1)*TAU;return[Math.cos(an)*r,y,Math.sin(an)*r]});
const quadBez=(a,c,b,t)=>[0,1,2].map(k=>(1-t)*(1-t)*a[k]+2*(1-t)*t*c[k]+t*t*b[k]);
const DUST=range(0,46).map(()=>{const d=dir3(),r=rnd(1.15,1.75);return{p:[d[0]*r,d[1]*r,d[2]*r],s:rnd(.5,1.3),ph:rnd(TAU)}});
function tiltedPoint(r,tx,tz,an){const x=Math.cos(an)*r,z=Math.sin(an)*r,y=-z*Math.sin(tx);return[x*Math.cos(tz)-y*Math.sin(tz),x*Math.sin(tz)+y*Math.cos(tz),z*Math.cos(tx)]}
/* столбики вокруг ядра: слушает — живой спектр микрофона (или волны набора), говорит — голос */
function bars(amp,k,out){
 const u=view.unit,R=u*1.06,t=S.t,M=72,talk=.55+.45*Math.sin(t*2.1)*Math.sin(t*.73+1);
 for(let i=0;i<M;i++){
  const an=i/M*TAU+t*.1,b=i<M/2?i:M-1-i,band=BANDS[Math.min(BANDS.length-1,Math.round(b/(M/2)*BANDS.length))];
  const v=IN.real?.03+.36*band:(.035+.24*Math.abs(Math.sin(i*.52+t*6.1)*Math.sin(i*.17-t*3.3))*talk)*amp,a=(.035*.5+v)*u;
  const r0=out?R*.62:R;
  BX[0]=view.x+Math.cos(an)*r0;BY[0]=view.y+Math.sin(an)*r0;BX[1]=view.x+Math.cos(an)*(r0+a);BY[1]=view.y+Math.sin(an)*(r0+a);
  stroke(linesF,BX,BY,2,2,2,pal[i%3],.85*k,.25*k)}}
function drawEffects(){
 const t=S.t,u=view.unit;
 for(const d of DUST)dot3(d.p,.02*d.s,pal[d.ph*3/TAU|0],.3+.25*Math.sin(t*1.3+d.ph),0);
 if(S.id==='think')for(let k=0;k<3;k++){
  const tx=[.45,1.3,-.85][k],tz=[.4,-.55,1][k],r=(1.27+k*.055)*EF,dir=k===1?-1:1,head=dir*t*(1.15+k*.3);
  line3(range(0,48).map(i=>tiltedPoint(r,tx,tz,i/47*TAU)),1.3,1.3,pal[k],.13,.13);
  line3(range(0,22).map(i=>tiltedPoint(r,tx,tz,head-dir*1.5*(1-i/21))),.4,3.6,pal[k],0,.85);
  dot3(tiltedPoint(r,tx,tz,head),.09,[1,.85,1],1,0)}
 if(S.id==='listen'){const e=S.mic?1:Math.min(1,.35+S.typeE*.65);bars(e,1,false)}
 else if(S.ear>.05)bars(1,S.ear,false);
 if(S.id==='speak'&&S.voice>.02)bars(.4+S.voice,Math.min(1,S.voice*1.6),true);
 if(S.danger>.25)for(const b of bolts){line3(b,3,8,pal[0],.02,.6*S.danger,linesF);line3(b,.8,2.3,[1,.8,.74],.05,.95*S.danger,linesF);dot3(b[b.length-1],.09,pal[1],.8*S.danger,3)}
 if(S.id==='search'){
  const ang=(t*2.1)%TAU,R1=1.27*EF;
  line3(circle3(.56*EF,0),1.3,1.3,pal[0],.2,.2);line3(circle3(R1,0),1.6,1.6,pal[0],.34,.34);
  for(let k=0;k<20;k++){const an=ang-k*.05;line3([[0,0,0],[Math.cos(an)*R1,0,Math.sin(an)*R1]],1.5,4.5,pal[0],0,.62*(1-k/20)*(k?.55:1.4))}
  for(const q of tentacles){
   if(q.age<0)continue;
   const p=q.age/q.life,grow=clamp(p/.42,0,1),fade=p>.8?(1-p)/.2:1,an=q.ang+t*.1,cos=Math.cos(an),sin=Math.sin(an),L=q.len*u;
   const ex=view.x+cos*L,ey=view.y+sin*L,mx=view.x+cos*L*.5-sin*q.bend*u,my=view.y+sin*L*.5+cos*q.bend*u;
   const at=v=>{const w=1-v;return[w*w*view.x+2*w*v*mx+v*v*ex,w*w*view.y+2*w*v*my+v*v*ey]};
   for(let i=0;i<20;i++){const a=at(i/19*grow);BX[i]=a[0];BY[i]=a[1]}
   stroke(linesF,BX,BY,20,6,2.6,pal[1],.05*fade,.9*fade);
   const tip=at(grow);
   if(p<.42){dot(dotsF,tip[0],tip[1],u*.1,[1,1,1],.95,3);continue}
   const since=clamp((p-.42)*3.5,0,1);
   dot(dotsF,ex,ey,u*.12,pal[2],fade,2);dot(dotsF,ex,ey,u*(.1+.24*since),pal[2],1-since,1);
   for(let k=0;k<4;k++){const back=1-(p-.42)/.4+k*.08;if(back>0&&back<1){const v=at(back);dot(dotsF,v[0],v[1],u*(.11-k*.018),whiten(pal[2],k?0:.4),1-k*.2)}}}}
 if(S.id==='analyze'){
  const x=Math.sin(t*1.1)*1.02,h=.99,d=.8,c=pal[1],corners=[[x,-h,-d],[x,h,-d],[x,h,d],[x,-h,d]];
  corners.forEach((p,i)=>{line3([p,corners[(i+1)%4]],3,3,c,.85,.85);dot3(p,.08,[1,1,1],.9,2)});
  for(let k=-2;k<=2;k++){line3([[x,k*.42,-d],[x,k*.42,d]],1.6,1.6,c,.28,.28);line3([[x,-h,k*.34],[x,h,k*.34]],1.6,1.6,c,.28,.28)}}
 if(S.id==='memory')for(const[r,sp]of[[1.36*EF,.26],[1.5*EF,-.18]]){
  line3(circle3(r,0),1.2,1.2,pal[1],.2,.2);
  for(let i=0;i<26;i++){const an=i/26*TAU+t*sp,lit=Math.pow(Math.max(0,Math.sin(i*2.7+t*2.2)),8);dot3([Math.cos(an)*r,0,Math.sin(an)*r],.042+.045*lit,pal[i%3],.55+lit*.7,2)}}
 for(const f of filaments){
  const a=posOf(f.a),b=posOf(f.b),grow=clamp(f.age/(f.life*.44),0,1),fade=f.age>f.life*.68?clamp((f.life-f.age)/(f.life*.32),0,1):1,c=[0,1,2].map(k=>(a[k]+b[k])*.66);
  line3(range(0,14).map(i=>quadBez(a,c,b,i/13*grow)),1.6,3,pal[1],.3*fade,.9*fade);
  dot3(quadBez(a,c,b,grow),.1,whiten(pal[1],.6),fade,grow<1?3:0)}
 for(const q of parts){
  if(q.age<0)continue;
  const k=q.age/q.life;
  if(q.type==='packet'){
   const at=v=>[0,1,2].map(j=>q.from[j]+(q.to[j]-q.from[j])*v+(j===1?Math.sin(Math.PI*v)*.22:0));
   line3(range(0,9).map(i=>at(Math.max(0,k-.3+.3*i/8))),.4,4.2,q.col,0,.95);dot3(at(k),.11,whiten(q.col,.5),1,0)}
  else if(q.type==='spiral'){
   const sg=q.out?-1:1,at=j=>[Math.cos(q.a+sg*j*.1)*(q.r+sg*j*.033),q.y,Math.sin(q.a+sg*j*.1)*(q.r+sg*j*.033)];
   line3(range(0,9).map(i=>at(8-i)),.4,3.6,q.col,0,.9);dot3(at(0),.08,whiten(q.col,.4),1,0)}
  else if(q.type!=='glyph')dot3([q.x,q.y,q.z],(q.type==='ember'?.046:.058)*(.4+1-k),q.col,1-k,0)}
 for(const r of rings){
  if(r.age<0)continue;
  const k=r.age/r.life,cx=r.node===undefined?view.x:PX[r.node],cy=r.node===undefined?view.y:PY[r.node];
  const al=r.inward?Math.sin(Math.PI*k)*.75:(1-k)*(1-k)*.95,R=Math.max(0,r.r)*u,n=56;
  for(let i=0;i<n;i++){const an=i/(n-1)*TAU,w=r.inward?1+.04*Math.sin((i%(n-1))/(n-1)*TAU*9+t*9):1;BX[i]=cx+Math.cos(an)*R*w;BY[i]=cy+Math.sin(an)*R*w}
  stroke(linesF,BX,BY,n,r.w*1.5,r.w*1.5,r.col,al,al)}}
function buildScene(){
 for(const b of BATS){b.n=0;b.r.length=0}
 for(let i=0;i<N;i++){const n=neurons[i],q=project(n.x,n.y,n.z);PX[i]=q.x;PY[i]=q.y;PS[i]=q.s;PZ[i]=q.z;NXn[i]=(q.x-view.x)/view.unit;NYn[i]=(q.y-view.y)/view.unit}
 if(S.prev&&S.morph<1)drawEdges(S.prev,S.prevHeat,1-S.morph,false);
 drawEdges(S.shape,S.heat,S.prev?S.morph:1,true);
 drawSignals();drawNeurons();drawEffects()}

/* цвета глаза: угроза — красный, щель; спокойный — холодный голубой, круглый зрачок */
const EYE_D={i1:[.3,0,0],i2:[1,.34,0],i3:[1,.8,.22],e:[1,.07,.12]},EYE_C={i1:[0,.1,.22],i2:[.22,.85,1],i3:[.72,1,1],e:[.16,.62,1]};
const EYE={mix:0,open:0,slit:1,i1:[0,0,0],i2:[0,0,0],i3:[0,0,0],e:[0,0,0]};
function eyeState(){
 const kd=S.danger/(S.danger+S.eye+1e-4);EYE.mix=eyeMix();EYE.slit=kd;
 for(const k of['i1','i2','i3','e'])for(let c=0;c<3;c++)EYE[k][c]=EYE_C[k][c]+(EYE_D[k][c]-EYE_C[k][c])*kd;
 const blinkD=1-.9*Math.pow(Math.max(0,Math.sin(S.t*1.25)),40),bt=S.t-S.blinkT,blinkC=bt<.16?.12+.88*Math.abs(bt/.08-1):1;
 EYE.open=Math.max(S.open*blinkD,S.eyeOpen*blinkC);return EYE}

/* ================= 2D: если WebGL нет — тот же мозг на обычном холсте ================= */
const css=(c,a)=>'rgba('+(clamp(c[0],0,1)*255|0)+','+(clamp(c[1],0,1)*255|0)+','+(clamp(c[2],0,1)*255|0)+','+clamp(a,0,1).toFixed(3)+')';
const ink=c=>{const m=Math.max(c[0],c[1],c[2],1e-3),k=.62/m;return[c[0]*k,c[1]*k,c[2]*k]};
const SPR=new Map();
function sprite(c,dark){
 const q=c.map(v=>Math.round(clamp(v,0,1)*8)/8),key=(dark?'d':'l')+q.join(',');let s=SPR.get(key);if(s)return s;
 if(SPR.size>120)SPR.clear();
 s=document.createElement('canvas');s.width=s.height=32;const g=s.getContext('2d'),gr=g.createRadialGradient(16,16,0,16,16,16),cc=dark?q:ink(q);
 gr.addColorStop(0,dark?'rgba(255,255,255,1)':css(cc,1));gr.addColorStop(.22,css(dark?whiten(cc,.3):cc,.9));gr.addColorStop(.5,css(cc,.28));gr.addColorStop(1,css(cc,0));
 g.fillStyle=gr;g.fillRect(0,0,32,32);SPR.set(key,s);return s}
function paint2D(ctx,U){
 const dark=!U.ink,pw=U.pow;
 ctx.globalCompositeOperation=dark?'lighter':'source-over';
 const R=view.unit*1.3,g=ctx.createRadialGradient(view.x,view.y,0,view.x,view.y,R);
 g.addColorStop(0,css(dark?bgCol:ink(bgCol),.32*pw*(dark?1:.35)));g.addColorStop(1,css(bgCol,0));ctx.fillStyle=g;ctx.fillRect(view.x-R,view.y-R,R*2,R*2);
 const lines=b=>{ctx.lineCap='round';for(const r of b.r){ctx.strokeStyle=css(dark?r.c:ink(r.c),Math.min(1,r.a*pw*(dark?1.4:1.1)));ctx.lineWidth=Math.max(.5,r.w*.75);ctx.beginPath();ctx.moveTo(r.X[0],r.Y[0]);for(let i=1;i<r.n;i++)ctx.lineTo(r.X[i],r.Y[i]);ctx.stroke()}};
 const dots=b=>{for(const d of b.r){const a=Math.min(1,d.a*pw);ctx.globalAlpha=a;
  if(d.k===1){ctx.globalAlpha=1;ctx.strokeStyle=css(dark?d.c:ink(d.c),a);ctx.lineWidth=Math.max(.5,d.s*.12);ctx.beginPath();ctx.arc(d.x,d.y,d.s*.8,0,TAU);ctx.stroke()}
  else if(d.k===2){ctx.globalAlpha=1;ctx.fillStyle=css(dark?whiten(d.c,.3):ink(d.c),a);ctx.beginPath();ctx.moveTo(d.x,d.y-d.s*.6);ctx.lineTo(d.x+d.s*.6,d.y);ctx.lineTo(d.x,d.y+d.s*.6);ctx.lineTo(d.x-d.s*.6,d.y);ctx.closePath();ctx.fill()}
  else ctx.drawImage(sprite(d.c,dark),d.x-d.s,d.y-d.s,d.s*2,d.s*2)}
  ctx.globalAlpha=1};
 lines(linesB);dots(dotsB);
 if(S.core>.03){const r=coreRadius()*1.6,E=U.eye,g2=ctx.createRadialGradient(view.x,view.y,0,view.x,view.y,r);
  g2.addColorStop(0,dark?'rgba(255,255,255,'+(.9*pw).toFixed(3)+')':css(ink(pal[0]),.95*pw));g2.addColorStop(.3,css(dark?pal[0]:ink(pal[0]),.6*pw));g2.addColorStop(.65,css(dark?pal[1]:ink(pal[1]),.25*pw));g2.addColorStop(1,css(pal[1],0));
  ctx.fillStyle=g2;ctx.beginPath();ctx.arc(view.x,view.y,r,0,TAU);ctx.fill();
  if(E.mix>.3&&E.open>.1){const R=coreRadius(),w=R*1.55,h=R*.7*E.open,lx=view.x+S.look[0]*R*.3,ly=view.y+S.look[1]*R*.1;
   ctx.globalCompositeOperation='source-over';ctx.globalAlpha=Math.min(1,E.mix);
   ctx.beginPath();ctx.moveTo(view.x-w,view.y);ctx.quadraticCurveTo(view.x,view.y-h*2,view.x+w,view.y);ctx.quadraticCurveTo(view.x,view.y+h*2,view.x-w,view.y);ctx.closePath();
   ctx.fillStyle=css([E.e[0]*.12,E.e[1]*.12,E.e[2]*.12],1);ctx.fill();ctx.save();ctx.clip();
   const gi=ctx.createRadialGradient(lx,ly,0,lx,ly,R*.58);gi.addColorStop(0,css(E.i3,1));gi.addColorStop(.5,css(E.i2,1));gi.addColorStop(1,css(E.i1,1));
   ctx.fillStyle=gi;ctx.beginPath();ctx.arc(lx,ly,R*.58,0,TAU);ctx.fill();ctx.fillStyle='#000';ctx.beginPath();
   if(E.slit>.5)ctx.ellipse(lx,ly,R*.07,R*.5,0,0,TAU);else ctx.arc(lx,ly,R*.19,0,TAU);ctx.fill();ctx.restore();
   ctx.strokeStyle=css(E.e,1);ctx.lineWidth=Math.max(.6,R*.08);ctx.stroke();ctx.globalAlpha=1;ctx.globalCompositeOperation=dark?'lighter':'source-over'}}
 lines(linesF);dots(dotsF);
 ctx.globalCompositeOperation='source-over'}

/* ================= ПОВЕРХ: буквы ответа, модули, мишень угрозы, отметки сбоев ================= */
const MONO='ui-monospace,"SF Mono","JetBrains Mono",Menlo,Consolas,monospace';
function corners(ctx,x,y,w,h,k){ctx.beginPath();for(const[sx,sy]of[[-1,-1],[1,-1],[1,1],[-1,1]]){ctx.moveTo(x+sx*w,y+sy*(h-k));ctx.lineTo(x+sx*w,y+sy*h);ctx.lineTo(x+sx*(w-k),y+sy*h)}ctx.stroke()}
function hexPath(ctx,x,y,r,rot){ctx.beginPath();for(let i=0;i<=6;i++){const an=rot+i/6*TAU;ctx[i?'lineTo':'moveTo'](x+Math.cos(an)*r,y+Math.sin(an)*r)}}
function hud(ctx,U,sc){
 const t=S.t,u=view.unit,dark=!U.ink,pw=U.pow,col=(c,a)=>css(dark?whiten(c,.45).slice():ink(c),a*pw),lw=Math.max(.6/sc,u*.012);
 ctx.textAlign='center';ctx.textBaseline='middle';ctx.lineWidth=lw;
 const sh=S.shape;
 if(sh.centers&&S.morph>.3){const al=clamp((S.morph-.3)/.7,0,1);
  sh.centers.forEach((p,i)=>{const q=project(p[0],p[1],p[2]),c=pal[sh.id==='hubs'?i%3:1+i%4],r=u*.27*q.s*(i===S.hub?1.25:1),a=al*clamp(depthK(q.z),.45,1)*(i===S.hub?1:.7);
   ctx.strokeStyle=col(c,.8*a);hexPath(ctx,q.x,q.y,r,t*(i%2?.5:-.5));ctx.stroke()})}
 const fs=Math.max(7.5/sc,u*.36);ctx.font='700 '+fs.toFixed(1)+'px '+MONO;
 for(const q of parts)if(q.type==='glyph'){const p=project(q.x,q.y,q.z),f=1-q.age/q.life;ctx.fillStyle=col(q.col,Math.min(1,f*1.6));ctx.fillText(q.ch,p.x,p.y)}
 if(S.id==='analyze'){for(let i=3,shown=0;i<N&&shown<4;i+=7){const n=neurons[i];if(n.a<.4)continue;shown++;ctx.strokeStyle=col(n.col,.95);corners(ctx,PX[i],PY[i],u*.1,u*.1,u*.055)}}
 if(S.id==='error'||S.id==='crash'){ctx.lineWidth=lw*1.4;
  for(let i=0,shown=0;i<N&&shown<4;i++){if(neurons[i].dead<.4)continue;shown++;const x=PX[i],y=PY[i],s=u*.06;ctx.strokeStyle=col(pal[2],.95);
   ctx.beginPath();ctx.moveTo(x-s,y-s);ctx.lineTo(x+s,y+s);ctx.moveTo(x+s,y-s);ctx.lineTo(x-s,y+s);ctx.stroke()}}
 if(S.danger>.05){const d=S.danger,er=coreRadius(),w=er*(1.9+.07*Math.sin(t*6)),h=er*1.12,cx=view.x,cy=view.y;
  ctx.strokeStyle=dark?'rgba(255,70,85,'+(d*pw).toFixed(3)+')':'rgba(200,10,30,'+(d*pw).toFixed(3)+')';ctx.lineWidth=lw*1.6;corners(ctx,cx,cy,w,h,er*.55);
  ctx.lineWidth=lw;ctx.beginPath();for(const s of[-1,1]){ctx.moveTo(cx+s*(w+er*.25),cy);ctx.lineTo(cx+s*(w+er*1.1),cy);ctx.moveTo(cx,cy+s*(h+er*.25));ctx.lineTo(cx,cy+s*(h+er*.8))}ctx.stroke()}}

/* ================= КАДР ================= */
function frameU(){
 const rm=RM.matches;
 return{t:S.t%900,pow:(.06+.94*S.power)*S.dim,ink:S.dark?0:1,bgK:S.dark?1:.42,grain:rm?0:.02+S.danger*.04,glitch:rm?0:S.glitch,flash:rm?0:S.flash,
  aberr:rm?0:.0022+S.danger*.007+S.glitch*.03,bloomK:.22+S.danger*.05,fade:.8,eye:eyeState()}}
function paint(ctx,W,H,mir){
 ctx.setTransform(1,0,0,1,0,0);ctx.clearRect(0,0,W,H);
 if(W<4||H<4||!S.mode)return;
 const k=Math.min(mir?1.25:1.6,(mir?640:420)/Math.max(W,H)),gw=Math.max(8,Math.round(W*k)),gh=Math.max(8,Math.round(H*k));
 setupView(gw,gh,k);
 if(!mir)S.hv={W:gw,H:gh,x:view.x,y:view.y,unit:view.unit};
 const U=frameU();
 R2D=!GL.init();
 buildScene();
 if(!R2D&&GL.render(gw,gh,U)){const cv=GL.cv;ctx.imageSmoothingEnabled=true;ctx.drawImage(cv,0,cv.height-gh,gw,gh,0,0,W,H)}
 else{if(!R2D){R2D=true;buildScene()}ctx.setTransform(W/gw,0,0,H/gh,0,0);paint2D(ctx,U)}
 ctx.setTransform(W/gw,0,0,H/gh,0,0);hud(ctx,U,W/gw);ctx.setTransform(1,0,0,1,0,0)}
function draw(ctx,o){
 const t0=now();
 try{
  S.dark=isDark();S.last=o;S.lastDraw=t0;
  const dt=clamp(+o.dt||.016,0,.25),cv=ctx.canvas;
  inputs(o,cv,dt);
  const n=Math.max(1,Math.ceil(dt/.034));for(let k=0;k<n;k++)update(dt/n);
  paint(ctx,cv.width,cv.height,false)}
 catch(e){if(!draw.err){draw.err=1;console.error('Personal Computer (нейроядро):',e)}}
 S.cost=S.cost*.9+(now()-t0)*.1}
/* экран загрузки и окно обновления: то же ядро, в размер их холста (по центру) */
function mirror(g2){
 if(!S.last)return;const c=g2.canvas,r=c.getBoundingClientRect?c.getBoundingClientRect():null,dpr=window.devicePixelRatio||1;
 if(r){const W=Math.round(r.width*dpr),H=Math.round(r.height*dpr);if(W>0&&H>0&&(c.width!==W||c.height!==H)){c.width=W;c.height=H}}
 try{paint(g2,c.width,c.height,true)}catch(e){}}

/* ================= ГОЛОС: звуки нейросети =================
   Тональность — ре минор. Свой маленький пульт: вход → лёгкий срез верхов → компрессор → общий выход движка index.html
   (там громкость из настроек и приглушение, пока он читает вслух), параллельно — тёмная реверберация (сгенерированный зал 2,6 с).
   Кирпичики: колокол FM, суб-удар, шумовой свип, «брам» (расстроенные пилы через фильтр), пэд, щелчок, скольжение, треск, гул. */
const NT={D2:73.42,Eb2:77.78,A2:110,D3:146.83,Fs3:185,A3:220,D4:293.66,E4:329.63,F4:349.23,A4:440,Bb3:233.08,C5:523.25,D5:587.33,E5:659.26,F5:698.46,G5:783.99,A5:880,C6:1046.5,D6:1174.66,F6:1396.91,A6:1760};
const AU={A:null,inp:null,send:null,comp:null,out:null,v:0,nb:null};
let TRIM=1; /* громкость звука, который сейчас собирается (см. TRIMS) */
function hall(A){const sr=A.sampleRate,n=Math.round(sr*2.6),b=A.createBuffer(2,n,sr);
 for(let c=0;c<2;c++){const d=b.getChannelData(c);let lp=0;for(let i=0;i<n;i++){const k=i/n,w=(Math.random()*2-1)*Math.pow(1-k,2.4);lp+=(w-lp)*(.16+.5*Math.pow(1-k,1.5));d[i]=lp*Math.min(1,i/(sr*.015))}}
 return b}
function rig(au){
 const A=au.A;
 if(AU.A!==A){AU.A=A;AU.nb=null;AU.v=0;
  const comp=A.createDynamicsCompressor();comp.threshold.value=-18;comp.knee.value=12;comp.ratio.value=3.5;comp.attack.value=.003;comp.release.value=.25;
  const lp=A.createBiquadFilter();lp.type='lowpass';lp.frequency.value=9500;lp.Q.value=.4;
  const inp=A.createGain();inp.connect(lp);lp.connect(comp);
  const rv=A.createConvolver();rv.buffer=hall(A);const wet=A.createGain();wet.gain.value=.34;const send=A.createGain();send.connect(rv);rv.connect(wet);wet.connect(comp);
  AU.inp=inp;AU.send=send;AU.comp=comp;AU.out=null}
 if(AU.out!==au.out){try{AU.comp.disconnect()}catch(e){}AU.comp.connect(au.out);AU.out=au.out}
 return A.currentTime+.012}
const busy=()=>AU.v>48;
function st(node,t,d,off){AU.v++;node.onended=()=>{AU.v--};if(off!==undefined)node.start(t,off);else node.start(t);node.stop(t+d)}
function out(g,wet){g.connect(AU.inp);if(wet>0){const s=AU.A.createGain();s.gain.value=wet;g.connect(s);s.connect(AU.send)}}
function adsr(g,t,a,v,d){v*=TRIM;const p=g.gain;p.setValueAtTime(1e-4,t);p.exponentialRampToValueAtTime(Math.max(v,2e-4),t+a);p.exponentialRampToValueAtTime(1e-4,t+a+d)}
function bell(t,f,d,v,ratio=3.5,idx=1.8,wet=.55){if(busy())return;const A=AU.A,c=A.createOscillator(),m=A.createOscillator(),mg=A.createGain(),g=A.createGain();
 c.frequency.value=f;m.frequency.value=f*ratio;mg.gain.setValueAtTime(f*idx,t);mg.gain.exponentialRampToValueAtTime(f*.02+.5,t+d*.7);
 m.connect(mg);mg.connect(c.frequency);c.connect(g);adsr(g,t,.003,v,d);out(g,wet);st(c,t,d+.05);st(m,t,d+.05)}
function sub(t,f0,f1,d,v,wet=.12){if(busy())return;const A=AU.A,o=A.createOscillator(),g=A.createGain();o.frequency.setValueAtTime(f0,t);o.frequency.exponentialRampToValueAtTime(f1,t+d*.8);o.connect(g);adsr(g,t,.005,v,d);out(g,wet);st(o,t,d+.05)}
function noiseBuf(){if(!AU.nb){const A=AU.A,b=A.createBuffer(1,A.sampleRate*2,A.sampleRate),a=b.getChannelData(0);for(let i=0;i<a.length;i++)a[i]=Math.random()*2-1;AU.nb=b}return AU.nb}
function nz(t,d,f0,f1,q,v,type='bandpass',wet=.4,a=.01){if(busy())return;const A=AU.A,s=A.createBufferSource(),f=A.createBiquadFilter(),g=A.createGain();s.buffer=noiseBuf();s.loop=true;
 f.type=type;f.Q.value=q;f.frequency.setValueAtTime(f0,t);f.frequency.exponentialRampToValueAtTime(f1,t+a+d);s.connect(f);f.connect(g);adsr(g,t,a,v,d);out(g,wet);st(s,t,a+d+.05,Math.random()*1.5)}
function tick(t,f,v,d=.012,wet=.2){if(busy())return;const A=AU.A,o=A.createOscillator(),g=A.createGain();o.type='triangle';o.frequency.setValueAtTime(f,t);o.frequency.exponentialRampToValueAtTime(f*.62,t+d);o.connect(g);adsr(g,t,.001,v,d);out(g,wet);st(o,t,d+.03)}
function glide(t,f0,f1,d,v,wet=.5){if(busy())return;const A=AU.A,o=A.createOscillator(),l=A.createOscillator(),lg=A.createGain(),g=A.createGain();o.frequency.setValueAtTime(f0,t);o.frequency.exponentialRampToValueAtTime(f1,t+d*.75);
 l.frequency.value=5.2;lg.gain.value=f0*.01;l.connect(lg);lg.connect(o.frequency);o.connect(g);adsr(g,t,.04,v,d);out(g,wet);st(o,t,d+.08);st(l,t,d+.08)}
function braam(t,d,v,notes,open=900,wet=.45){if(busy())return;const A=AU.A,f=A.createBiquadFilter(),g=A.createGain();f.type='lowpass';f.Q.value=5;
 f.frequency.setValueAtTime(110,t);f.frequency.exponentialRampToValueAtTime(open,t+.16);f.frequency.exponentialRampToValueAtTime(120,t+d);
 for(const n of notes)for(const dt of[-8,8]){const o=A.createOscillator();o.type='sawtooth';o.frequency.value=n;o.detune.value=dt+rnd(-4,4);o.connect(f);st(o,t,d+.12)}
 f.connect(g);g.gain.setValueAtTime(1e-4,t);g.gain.exponentialRampToValueAtTime(Math.max(v*TRIM,2e-4),t+.04);g.gain.setTargetAtTime(1e-4,t+d*.35,d*.2);out(g,wet)}
function pad(t,d,notes,v,a=.1,wet=.7){if(busy())return;const A=AU.A,f=A.createBiquadFilter(),g=A.createGain();f.type='lowpass';f.frequency.value=2200;f.Q.value=.5;
 for(const n of notes)for(const dt of[-7,7]){const o=A.createOscillator();o.type='triangle';o.frequency.value=n;o.detune.value=dt;o.connect(f);st(o,t,d+.2)}
 f.connect(g);g.gain.setValueAtTime(1e-4,t);g.gain.exponentialRampToValueAtTime(Math.max(v*TRIM,2e-4),t+a);g.gain.setTargetAtTime(1e-4,t+a+d*.3,d*.16);out(g,wet)}
function crackle(t,d,v,n=10){for(let i=0;i<n;i++)nz(t+Math.random()*d,.004+Math.random()*.012,2600+Math.random()*4200,2200,1.5,v*(.35+Math.random()*.65),'highpass',.25,.001)}
function zap(t){if(busy())return;const A=AU.A,o=A.createOscillator(),m=A.createOscillator(),mg=A.createGain(),g=A.createGain();
 o.frequency.setValueAtTime(1900,t);o.frequency.exponentialRampToValueAtTime(320,t+.11);m.frequency.value=173;mg.gain.setValueAtTime(900,t);mg.gain.exponentialRampToValueAtTime(10,t+.12);
 m.connect(mg);mg.connect(o.frequency);o.connect(g);adsr(g,t,.002,.04,.14);out(g,.3);st(o,t,.2);st(m,t,.2);crackle(t,.07,.016,4);sub(t,95,48,.2,.12)}
/* звуки приложения → голос нейросети: [категория, интервал мс, звук]; null — тишина (в «Космосе» не нужен) */
const SK=(cat,gap,f)=>{const s=[cat,gap,au=>{const t=rig(au);TRIM=s.k;try{f(t)}finally{TRIM=1}}];s.k=1;return s};
const SKIN={
 send:SK('ui',60,t=>{nz(t,.3,260,2600,1.3,.05,'bandpass',.5,.2);sub(t+.24,80,44,.38,.2);bell(t+.25,NT.D5,1.3,.045,3.5,1.4)}),
 recv:SK('ui',80,t=>{sub(t,58,46,.4,.12);bell(t,NT.A4,1.6,.042);bell(t+.09,NT.D5,1.7,.04);bell(t+.18,NT.F5,2.1,.036);pad(t,1.4,[NT.D3,NT.A3],.014,.05)}),
 err:SK('ui',120,t=>{braam(t,.5,.05,[NT.D2,NT.Eb2],650,.35);bell(t,NT.Bb3,.7,.03,1.414,3,.4);crackle(t,.14,.022,5)}),
 file:SK('ui',100,t=>{[NT.D5,NT.F5,NT.A5,NT.D6].forEach((f,i)=>tick(t+i*.045,f*2,.03,.02,.35));nz(t,.22,1800,6500,1.2,.014,'bandpass',.4,.04)}),
 tick:SK('ui',40,t=>bell(t,NT.A5,.5,.024,2,1,.4)),
 pet:SK('ui',60,t=>zap(t)),
 key:SK('ui',20,t=>tick(t,3000+rnd(-250,250),.016,.009,.12)),
 type:SK('room',90,t=>tick(t,pick([1760,1975,2093,2349,2637]),.012,.01,.15)),
 boop:SK('ui',60,t=>{glide(t,NT.A4,NT.D5,.42,.038,.55);bell(t+.14,NT.D6,.9,.012,3.5,1.2)}),
 ok:SK('ui',200,t=>{pad(t,1.9,[NT.D3,NT.Fs3,NT.A3,NT.E4],.032,.06);bell(t,NT.D5,2,.034);bell(t+.08,NT.A5,2.2,.024);sub(t,NT.D2,70,1,.1)}),
 crash:SK('ui',300,t=>{braam(t,1.5,.075,[36.71,NT.D2,NT.Eb2],1100,.55);nz(t,1,1400,180,.8,.05,'lowpass',.6,.005);sub(t,64,30,1.1,.24)}),
 boot:SK('room',500,t=>{nz(t,1,140,3200,2,.035,'bandpass',.5,.85);sub(t,38,NT.D2,1.1,.16);pad(t+.95,2.6,[NT.D3,NT.A3,NT.E4,NT.F4],.036,.05);bell(t+.95,NT.D5,2.6,.04);bell(t+1.06,NT.A5,2.6,.028);sub(t+.95,90,48,.5,.2)}),
 off:SK('room',300,t=>{glide(t,NT.A4,55,.8,.035,.4);nz(t,.75,3000,90,.7,.03,'lowpass',.4,.01)}),
 click:SK('ui',30,t=>{tick(t,1400,.022,.008,.1);tick(t+.018,2600,.016,.006,.1)}),
 whoosh:SK('room',150,t=>{nz(t,.55,240,1500,.9,.05,'bandpass',.5,.22);sub(t,80,48,.45,.08)}),
 clank:SK('room',120,t=>{crackle(t,.12,.03,8);tick(t,880,.03,.03,.3)}),
 pop:SK('ui',50,t=>bell(t,pick([NT.D5,NT.E5,NT.A5]),.6,.03,2.5,1.2,.45)),
 sip:null,
 zz:SK('room',4500,t=>nz(t,1.9,320,760,.7,.012,'bandpass',.6,.95)),
 note:SK('room',80,t=>bell(t,pick([NT.D5,NT.F5,NT.G5,NT.A5,NT.C6]),1.2,.028,3.5,1.6)),
 tock:SK('room',1100,t=>{sub(t,64,44,.16,.15,.1);sub(t+.17,58,40,.2,.11,.1)}),
 fanfare:SK('ui',800,t=>{[NT.D4,NT.A4,NT.D5,NT.F5,NT.A5,NT.D6].forEach((f,i)=>bell(t+i*.075,f,1.8-i*.1,.034-i*.002));pad(t,2,[NT.D3,NT.A3,NT.D4,NT.F4],.03,.08);sub(t,NT.D2,70,.9,.12)}),
 splat:SK('room',150,t=>{crackle(t,.1,.025,6);sub(t,90,50,.15,.08)}),
 eat:SK('room',60,t=>tick(t,2400,.02,.016,.2)),
 die:SK('room',300,t=>{bell(t,NT.F4,.6,.03,1.414,2.4,.4);bell(t+.13,NT.D4,.8,.03,1.414,2.4,.45);sub(t+.1,70,38,.45,.1)}),
 achieve:SK('ui',400,t=>{[NT.A5,NT.D6,NT.F6,NT.A6].forEach((f,i)=>bell(t+i*.055,f,1.4,.02,3.5,1.2,.6));nz(t,.65,3000,9000,.7,.01,'bandpass',.6,.3)}),
 laugh:SK('room',500,t=>[NT.A5,NT.F5,NT.D5,NT.A4].forEach((f,i)=>bell(t+i*.12,f,.5,.02,2,1.1,.4))),
 whistle:SK('room',300,t=>glide(t,880,1320,.5,.018,.6)),
 sneeze:SK('room',800,t=>crackle(t,.24,.035,14)),
 firework:SK('room',120,t=>{nz(t,.45,380,5200,1,.028,'bandpass',.5,.35);crackle(t+.4,.3,.02,9)}),
 blip:SK('blip',110,t=>tick(t,1800+rnd(900),.006,.008,.12)),
 step:SK('room',80,t=>{sub(t,96,56,.12,.085,.08);tick(t,2200,.01,.008,.12)}),
};
/* громкость каждого — по замерам рядом с прежними 8-битными (OfflineAudioContext: громкость за 100 мс без басов ниже 200 Гц и пик):
   не громче прежних, только ошибка, сбой и загрузка — чуть заметнее */
const TRIMS={send:.24,recv:.38,err:.55,file:3.3,tick:.09,pet:1,key:1.5,type:2.3,boop:.22,ok:.36,crash:.2,boot:.29,off:.56,click:1.6,whoosh:.54,clank:1.2,
 pop:.26,zz:1.5,note:.21,tock:.06,fanfare:.33,splat:1.25,eat:4,die:.86,achieve:.83,laugh:.8,whistle:.32,sneeze:.6,firework:.68,blip:6,step:.33};
for(const n in TRIMS)if(SKIN[n])SKIN[n].k=TRIMS[n];
/* свои звуки сети (не из приложения): озарение, сонар, перестройка, взгляд, угроза, сердце, слух, набор текста */
/* их громкость — тоже по замерам: фоновые (озарение, сонар, сердце) тише звуков приложения, угроза — как сбой */
const SFXK={'cz-insight':.3,'cz-sonar':.25,'cz-glance':.18,'cz-danger':.22,'cz-pulse':.4,'cz-beat':.25,'cz-ear':.7,'cz-key':3};
const fx=(name,gap,cat,f)=>{try{const au=window.sfx&&sfx.use&&sfx.use(cat,name,gap);if(au){const t=rig(au);TRIM=SFXK[name]||1;try{f(t)}finally{TRIM=1}}}catch(e){}};
const SFX={
 insight:()=>fx('cz-insight',900,'room',t=>bell(t,pick([NT.D5,NT.F5,NT.A5,NT.C6,NT.D6]),1.5,.014,3.5,1.4,.7)),
 sonar:()=>fx('cz-sonar',2800,'room',t=>{glide(t,1318,1244,1.1,.016,.9);tick(t,2637,.008,.01,.6)}),
 morph:()=>fx('cz-morph',1200,'room',t=>{[0,1,2,3].forEach(i=>tick(t+i*.035,2400-i*280,.01,.012,.3));nz(t,.25,500,1800,.9,.01,'bandpass',.4,.06)}),
 glance:()=>fx('cz-glance',5000,'room',t=>{pad(t,1.7,[NT.A2,NT.E4/2,NT.A3],.022,.35,.6);bell(t+.25,NT.E5,1.6,.01,3.5,1)}),
 danger:()=>fx('cz-danger',3000,'room',t=>{braam(t,1.8,.085,[36.71,NT.D2,NT.A2,NT.Eb2],1300,.6);sub(t,58,34,1.3,.3);nz(t,1.2,900,150,.8,.03,'lowpass',.6,.01)}),
 pulse:()=>fx('cz-pulse',1400,'room',t=>{sub(t,60,36,.32,.16,.2);tick(t,1200,.012,.01,.3)}),
 beat:()=>fx('cz-beat',700,'room',t=>{sub(t,62,44,.15,.1,.1);sub(t+.16,56,40,.2,.07,.1)}),
 ear:on=>fx('cz-ear',350,'ui',t=>on?(bell(t,NT.A4,.8,.02,2,1),bell(t+.09,NT.D5,1,.02,2,1)):(bell(t,NT.D5,.7,.016,2,1),bell(t+.09,NT.A4,.9,.016,2,1))),
 key:()=>fx('cz-key',70,'room',t=>tick(t,2600+rnd(-300,300),.006,.008,.2)),
};
/* гул ядра: две расстроенные пилы ре и ля через тёмный фильтр с медленным «дыханием»; в угрозе — громче, с диссонансом ми-бемоль */
const DR={A:null,g:null,f:null,x:null,t:0};
const SND={tick(dt){
 DR.t-=dt;if(DR.t>0)return;DR.t=.3;
 const lvl=isOn()&&S.mode?(HUM[S.id]||0)*(S.dim<.7?.6:1):0;
 let au=null;try{au=lvl>.001&&window.sfx&&sfx.use?sfx.use('room','cz-hum',0):null}catch(e){}
 if(!au){if(DR.g)try{DR.g.gain.setTargetAtTime(0,DR.A.currentTime,.4)}catch(e){}return}
 try{
  if(DR.A!==au.A){const A=au.A;rig(au);DR.A=A;
   const f=A.createBiquadFilter();f.type='lowpass';f.frequency.value=200;f.Q.value=1.4;const g=A.createGain();g.gain.value=0;const x=A.createGain();x.gain.value=0;
   const osc=(type,fr,det,to)=>{const o=A.createOscillator();o.type=type;o.frequency.value=fr;o.detune.value=det;o.connect(to);o.start()};
   osc('sawtooth',NT.D2,-6,f);osc('sawtooth',NT.A2,5,f);osc('sine',36.71,0,f);osc('sawtooth',NT.Eb2,3,x);x.connect(f);
   const l=A.createOscillator(),lg=A.createGain();l.frequency.value=.07;lg.gain.value=70;l.connect(lg);lg.connect(f.frequency);l.start();
   f.connect(g);g.connect(AU.inp);const s=A.createGain();s.gain.value=.25;g.connect(s);s.connect(AU.send);
   Object.assign(DR,{g,f,x})}
  rig(au);const t=au.A.currentTime,dang=S.danger;
  DR.g.gain.setTargetAtTime(lvl*.0075,t,.9);DR.x.gain.setTargetAtTime(dang*.7,t,.5);DR.f.frequency.setTargetAtTime(170+dang*240+S.ear*60,t,.8)}catch(e){}}};
/* сеть давно не рисуется (тема выключена, вкладка скрыта) — гул затихает */
try{window.setInterval&&setInterval(()=>{if(DR.g&&now()-S.lastDraw>800)try{DR.g.gain.setTargetAtTime(0,DR.A.currentTime,.3)}catch(e){}},1000)}catch(e){}

/* ================= НАРУЖУ ================= */
window.PCSoundSkin=n=>{
 if(!isOn())return undefined;
 if(CUE[n]&&CQ.length<16)CQ.push(n);
 return Object.prototype.hasOwnProperty.call(SKIN,n)?SKIN[n]:null};
window.PCCosmosCore={draw,mirror,
 set:id=>{S.force=id&&MODES[id]?id:null},modes:Object.keys(MODES),
 dbg:()=>({cur:S.cur,form:S.id,shape:S.shape&&S.shape.id,gl:GL.kind,signals:signals.length,parts:parts.length,lvl:S.lvl,mic:S.mic,ear:+S.ear.toFixed(2),
  voice:+S.voice.toFixed(2),eye:+S.eye.toFixed(2),glance:S.glance>0,typing:now()-IN.typeT<2600,cost:Math.round(S.cost*100)/100})};
})();
