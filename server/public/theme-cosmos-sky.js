/* Personal Computer · тема «Космос»: живое небо за стеклом.
   Подгружает theme-cosmos.js (index.html не растёт: страница в лимите 700 КБ), отдаёт сервер (STATIC в server/lib/server.js),
   офлайн-кэш его хранит. Рисует видеокарта (WebGL): один полноэкранный холст позади всего.
   Тёмное оформление — тёмная пастельная дымка: почти чёрное фиолетовое небо, по нему медленно течёт дым (шум, искажённый шумом);
   цвет дыма переливается — оттенок дрейфует по кругу, по экрану идёт градиент, внутри облаков играет перелив
   и перламутровый отлив; по краям — виньетка.
   Небо живёт вместе с компьютером: пока он думает, пишет или ищет — дым течёт и переливается быстрее; на успех — вспыхивает ярче;
   на ошибку — краснеет; во сне — тускнеет и затихает.
   Светлое оформление — прежний космос пастелью на жемчужном небе (текучие туманности, галактика, звёзды, метеоры).
   Бережно к батарее: кадр не рисуется, пока вкладка скрыта или тема другая; холст — три четверти разрешения экрана
   (дымка мягкая), в тёмном — 30 кадров в секунду; если видеокарта не успевает — холст уменьшается, потом 30 кадров в секунду.
   «Уменьшить движение» в системе — один неподвижный кадр. Нет WebGL или он потерян — остаётся небо из CSS (theme-cosmos.css).
   Наружу: на <html> — data-czgl, пока холст рисует; window.PCCosmosSky (для отладки: quality, mood). */
(()=>{
'use strict';
if(window.PCCosmosSky)return;
const de=document.documentElement,RM=matchMedia('(prefers-reduced-motion: reduce)'),DKQ=matchMedia('(prefers-color-scheme: dark)');
const isOn=()=>de.dataset.cosmos!==undefined&&de.dataset.theme==='modern';
const isDark=()=>{const s=de.dataset.scheme;return s==='dark'||s!=='light'&&DKQ.matches};

/* настроение неба — по состоянию компьютера (его считает index.html, нейросеть отдаёт в PCCosmos.cur) */
const BUSY=new Set(['thinking','planning','processing','analyzing','calculating','delegating','translating','memory','shell','terminal','coding','building',
 'testing','debugging','writing','drawing','searching','browsing','reading','calendar','downloading','uploading','sending','matrix','update','game','pong','demo']);
const LIVELY={music:.7,dance:.8,party:.9,talking:.35,listening:.3,answer:.3,laugh:.4};
const JOY=new Set(['success','party','love','happy','hello','laugh','dance','cool']);
const BAD=new Set(['error','bsod','overheat','angry','rmrf','stopped']);
const SLEEP=new Set(['sleeping','screensaver']);

const VS='attribute vec2 a;void main(){gl_Position=vec4(a,0.0,1.0);}';
const PREC=`#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
`;
/* шум — общий для всех шейдеров */
const NOISE=`float h21(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
vec2 h22(vec2 p){float n=h21(p);return vec2(n,h21(p+n+17.17));}
float vn(vec2 p){vec2 i=floor(p),f=fract(p),u=f*f*(3.0-2.0*f);
 return mix(mix(h21(i),h21(i+vec2(1.0,0.0)),u.x),mix(h21(i+vec2(0.0,1.0)),h21(i+vec2(1.0,1.0)),u.x),u.y);}
const mat2 M=mat2(1.6,1.2,-1.2,1.6);
float fbm4(vec2 p){float s=0.0,a=0.5;for(int i=0;i<4;i++){s+=a*vn(p);p=M*p;a*=0.5;}return s;}
float fbm5(vec2 p){float s=0.0,a=0.5;for(int i=0;i<5;i++){s+=a*vn(p);p=M*p;a*=0.5;}return s;}
`;

/* ===== светлое оформление: пастельный космос на жемчужном небе — текучий газ (шум, искажённый шумом), галактика, звёзды, метеоры ===== */
const FSL=PREC+`uniform vec2 uR;uniform float uT,uE,uF,uX,uD;uniform vec2 uP;
`+NOISE+`vec3 stars(vec2 uv,float sc,float seed,float th,float big){
 vec2 g=uv*sc,id=floor(g),f=fract(g)-0.5;
 float h=h21(id+seed);
 if(h<th)return vec3(0.0);
 vec2 v=f-(h22(id+seed*1.37)-0.5)*0.6;
 float b=fract(h*17.31),sz=(0.55+big*b*b)*sc/uR.y,d2=dot(v,v);
 float tw=0.6+0.4*sin(uT*(0.7+b*2.6)+h*61.0);
 float e=exp(-d2/(sz*sz))+exp(-sqrt(d2)/(sz*3.5))*0.22*b;
 if(b>0.86)e+=(exp(-abs(v.x)/(sz*0.5))*exp(-abs(v.y)/(sz*7.0))+exp(-abs(v.y)/(sz*0.5))*exp(-abs(v.x)/(sz*7.0)))*(b-0.86)*3.5;
 e*=1.0-smoothstep(0.1,0.2,sqrt(d2));
 vec3 c=mix(vec3(0.72,0.8,1.0),vec3(1.0,0.86,0.72),fract(h*91.7));
 c=mix(c,vec3(0.85,0.7,1.0),step(0.82,fract(h*53.1)));
 return c*e*tw*(0.45+0.75*b);
}
vec3 meteor(vec2 uv,float k,float asp){
 float per=7.0+k*5.0,tt=uT+k*3.7,cyc=floor(tt/per),ph=tt-cyc*per,dur=0.9+0.5*h21(vec2(cyc,k+3.1));
 if(ph>dur)return vec3(0.0);
 vec2 r=h22(vec2(cyc*1.7,k*9.3+1.0));
 if(r.y<0.25)return vec3(0.0);
 float sx=r.x>0.5?1.0:-1.0,pr=ph/dur;
 vec2 dir=normalize(vec2(-sx,-0.45-0.35*r.y));
 vec2 st=vec2(sx*asp*(0.08+0.32*fract(r.x*7.13)),0.1+0.32*r.y);
 vec2 hd=st+dir*pr*(0.55+0.3*r.x),tl=hd-dir*(0.05+0.25*min(1.0,pr*2.5));
 vec2 pa=uv-tl,ba=hd-tl;
 float t=clamp(dot(pa,ba)/dot(ba,ba),0.0,1.0),d=length(pa-ba*t),w=1.6/uR.y;
 return vec3(0.85,0.9,1.0)*(exp(-d*d/(w*w))*t*t*1.3+exp(-length(uv-hd)*uR.y/4.0)*0.9)*sin(3.14159*pr);
}
vec3 nebCol(vec2 q,vec2 r,float t){
 vec3 c=mix(vec3(0.48,0.18,0.95),vec3(0.12,0.62,1.0),smoothstep(0.25,0.85,q.x+0.25*sin(t*0.05)));
 c=mix(c,vec3(0.95,0.22,0.68),smoothstep(0.35,0.95,r.y+0.25*sin(t*0.037+1.3)));
 c=mix(c,vec3(0.1,0.88,0.72),0.6*smoothstep(0.6,1.05,r.x+0.2*sin(t*0.043+2.1)));
 return mix(c,vec3(1.0,0.55,0.3),0.35*smoothstep(0.78,1.0,q.y+0.15*sin(t*0.031+4.0)));
}
void main(){
 float asp=uR.x/uR.y,t=uT;
 vec2 uv=(gl_FragCoord.xy-0.5*uR)/uR.y;
 float an=t*0.005,ca=cos(an),sa=sin(an);
 vec2 p=mat2(ca,sa,-sa,ca)*(uv+uP*0.02)*1.7;
 vec2 q=vec2(fbm4(p+vec2(0.0,t*0.022)),fbm4(p+vec2(5.2,1.3)-t*0.018));
 vec2 r=vec2(fbm4(p+3.0*q+vec2(1.7,9.2)+t*0.03),fbm4(p+3.0*q+vec2(8.3,2.8)-t*0.024));
 float n=fbm5(p+3.2*r);
 float mask=smoothstep(0.3,0.65,fbm4(uv*0.9+vec2(t*0.009,-t*0.006)+7.3));
 float dust=smoothstep(0.5,0.8,fbm4(p*2.4+r*1.6+11.0));
 float dens=pow(smoothstep(0.25,0.8,n),1.2)*(0.25+0.75*mask)*(1.0-0.45*dust);
 vec3 nc=mix(nebCol(q,r,t),vec3(1.0,0.16,0.22),uX*0.6);
 float bri=(1.0+uF*0.7+uE*0.15)*(1.0-0.45*uD);
 float gs=mix(0.22,0.38,clamp((asp-0.5)/1.3,0.0,1.0));
 vec2 gd=uv-vec2(asp*0.24,0.2)-uP*0.012;
 gd=mat2(0.8776,-0.4794,0.4794,0.8776)*gd;gd.y*=2.3;gd/=gs;
 float gr=length(gd)+1e-4,gt=atan(gd.y,gd.x),spin=t*0.045;
 float arms=pow(0.5+0.5*cos(2.0*(gt-spin)+log(gr+0.03)*4.2),2.5)*(0.55+0.9*vn(gd*5.0+vec2(spin*2.0,0.0)));
 float gal=arms*exp(-gr*1.7)*(1.0-smoothstep(0.2,1.2,gr))+exp(-gr*gr*90.0)*1.4+exp(-gr*9.0)*0.3+exp(-gr*2.4)*0.18;
 vec3 st=stars(uv+uP*0.006+vec2(t*0.0025,t*0.0008),62.0,1.0,0.72,0.9)
  +stars(uv+uP*0.018+vec2(t*0.006,t*0.002),34.0,7.0,0.86,1.6)
  +stars(uv+uP*0.04+vec2(t*0.012,t*0.004),18.0,13.0,0.94,2.6);
 st*=(1.0+uE*0.35)*(1.0-0.35*uD);
 vec3 mt=meteor(uv,0.0,asp)+meteor(uv,1.0,asp);
 vec3 col=mix(vec3(0.985,0.97,1.0),vec3(0.9,0.915,0.985),smoothstep(0.0,1.2,length(uv*vec2(0.8,1.0))+uv.y*0.2));
 col*=mix(vec3(1.0),mix(vec3(1.0),nc,0.66),clamp(dens*1.8*bri,0.0,1.0));
 col+=vec3(dens*0.04);
 col=mix(col,mix(vec3(0.62,0.55,1.0),vec3(1.0,0.82,0.68),exp(-gr*5.0)),clamp(gal*0.32*bri,0.0,0.6));
 float si=clamp(dot(st,vec3(0.333)),0.0,1.0),mi=clamp(dot(mt,vec3(0.333)),0.0,1.0);
 col=mix(col,vec3(0.42,0.36,0.88),si*0.4)+vec3(si*0.1);
 col=mix(col,vec3(0.5,0.42,0.98),mi*0.7);
 col+=(h21(gl_FragCoord.xy+fract(t*7.0))-0.5)/255.0;
 gl_FragColor=vec4(col,1.0);
}`;

/* ===== тёмное оформление: тёмная пастельная дымка =====
   Течение дыма — шум, искажённый шумом; плотность — крупные клубы плюс мелкая рябь.
   Цвет: своё поле оттенка, градиент по экрану, дрейф тона по кругу, перелив внутри облака и перламутровый отлив.
   uT — время дымки, uP — сдвиг за мышью; uF — вспышка на успех, uX — ошибка (краснеет), uD — сон (тускнеет) */
const FSH=PREC+`uniform vec2 uR,uP;uniform float uT,uF,uX,uD;
float hash(vec2 p){p=fract(p*vec2(443.897,441.423));p+=dot(p,p.yx+19.19);return fract((p.x+p.y)*p.x);}
float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.0-2.0*f);
 return mix(mix(hash(i),hash(i+vec2(1.0,0.0)),f.x),mix(hash(i+vec2(0.0,1.0)),hash(i+vec2(1.0,1.0)),f.x),f.y);}
float fbm(vec2 p){float s=0.0,a=0.5;mat2 r=mat2(0.8,0.6,-0.6,0.8);
 for(int i=0;i<5;i++){s+=a*noise(p);p=r*p*2.02;a*=0.5;}return s;}
vec3 hsv2rgb(vec3 c){vec4 K=vec4(1.0,2.0/3.0,1.0/3.0,3.0);vec3 p=abs(fract(c.xxx+K.xyz)*6.0-K.www);
 return c.z*mix(K.xxx,clamp(p-K.xxx,0.0,1.0),c.y);}
void main(){
 vec2 uv=(gl_FragCoord.xy-0.5*uR)/min(uR.x,uR.y)+uP*0.02;
 float T=uT,t=T*0.07;
 /* течение дыма */
 vec2 q=vec2(fbm(uv*1.1+vec2(0.0,t)),fbm(uv*1.1+vec2(5.2,1.3)-t*0.6));
 vec2 p=uv+0.55*q;
 /* плотность дымки */
 float big=fbm(p*1.6+vec2(t*0.2,0.0)),fine=fbm(p*3.5-vec2(0.0,t*0.12));
 float cloud=big*0.85+fine*0.15,density=smoothstep(0.6,0.88,cloud);
 /* цвет: поле оттенка, градиент по экрану, дрейф тона (полный круг ~13 с) */
 float hueField=smoothstep(0.3,0.7,fbm(uv*0.9+vec2(T*0.14,5.3)));
 float baseHue=0.58+hueField*0.3+uv.x*0.22+uv.y*0.14+T*0.075;
 /* перелив внутри облака */
 float shimmer=fbm(p*3.5+vec2(T*0.45,-T*0.35));
 float localHue=baseHue+(shimmer-0.5)*0.55;
 float sat=0.32+0.16*smoothstep(0.3,0.9,big),val=0.36+0.3*smoothstep(0.5,0.95,cloud);
 vec3 smoke=hsv2rgb(vec3(localHue,sat,val));
 /* перламутровый отлив */
 float film=pow(sin(cloud*12.0+shimmer*8.0+T*2.2)*0.5+0.5,2.2);
 smoke=mix(smoke,hsv2rgb(vec3(localHue+0.12,sat*0.85,min(val*1.18,0.74))),film*0.55);
 /* фон */
 vec3 bg=mix(vec3(0.018,0.014,0.028),vec3(0.035,0.022,0.045),fbm(uv*0.6+vec2(T*0.15,0.0)));
 /* сборка; настроение компьютера */
 float bri=(1.0+uF*0.3)*(1.0-0.4*uD);
 vec3 col=bg+smoke*density*0.88*bri+vec3(0.018,0.014,0.028)*big;
 col=mix(col,col*vec3(1.7,0.5,0.55),uX*0.6);
 /* виньетка */
 col*=1.0-0.45*dot(uv*1.1,uv*1.1);
 col=pow(max(col,0.0),vec3(0.98));
 col+=(hash(gl_FragCoord.xy+fract(T*7.0))-0.5)/255.0;
 gl_FragColor=vec4(col,1.0);
}`;

let cv=null,gl=null,PL=null,PH=null,lost=false,failed=false,raf=0,last=0,T=40,H=0,Q=1,cap=0,slow=0,ema=16;
const par={x:0,y:0,tx:0,ty:0},mood={e:0,f:0,x:0,d:0,cur:''};

function compile(type,src){const s=gl.createShader(type);gl.shaderSource(s,src);gl.compileShader(s);
 if(!gl.getShaderParameter(s,gl.COMPILE_STATUS)){const m=gl.getShaderInfoLog(s);gl.deleteShader(s);throw new Error(m||'шейдер не собрался')}return s}
function program(fs,names){const p=gl.createProgram();gl.attachShader(p,compile(gl.VERTEX_SHADER,VS));gl.attachShader(p,compile(gl.FRAGMENT_SHADER,fs));
 gl.bindAttribLocation(p,0,'a');gl.linkProgram(p);
 if(!gl.getProgramParameter(p,gl.LINK_STATUS))throw new Error(gl.getProgramInfoLog(p)||'программа не собралась');
 const u={};for(const k of names)u[k]=gl.getUniformLocation(p,k);return{p,u}}
function setup(){
 PL=program(FSL,['uR','uT','uE','uF','uX','uD','uP']);
 PH=program(FSH,['uR','uT','uF','uX','uD','uP']);
 const b=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,b);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,3,-1,-1,3]),gl.STATIC_DRAW);
 gl.enableVertexAttribArray(0);gl.vertexAttribPointer(0,2,gl.FLOAT,false,0,0)}
function init(){
 if(gl||failed||!document.body)return!!gl;
 try{
  cv=document.createElement('canvas');cv.id='cz-sky';cv.setAttribute('aria-hidden','true');
  gl=cv.getContext('webgl',{alpha:false,antialias:false,depth:false,stencil:false,preserveDrawingBuffer:false,powerPreference:'low-power'});
  if(!gl)throw new Error('нет WebGL');
  setup();
  cv.addEventListener('webglcontextlost',e=>{e.preventDefault();lost=true;stop();sync()});
  cv.addEventListener('webglcontextrestored',()=>{try{setup();lost=false}catch(e){failed=true}sync()});
  document.body.prepend(cv);return true}
 catch(e){failed=true;gl=null;if(cv)cv.remove();cv=null;console.warn('Personal Computer (тема «Космос»): небо без WebGL —',e.message);return false}}
/* холст: и дымка, и пастельный газ мягкие — хватает трёх четвертей разрешения экрана */
const dpr=()=>Math.min(window.devicePixelRatio||1,2);
function size(){const s=Math.min(1,.75*dpr())*Q,
 w=Math.max(1,Math.round(innerWidth*s)),h=Math.max(1,Math.round(innerHeight*s));
 if(cv.width!==w||cv.height!==h){cv.width=w;cv.height=h}gl.viewport(0,0,w,h)}

function draw(){size();const W=cv.width,H2=cv.height,dk=isDark(),P=dk?PH:PL,u=P.u;
 gl.useProgram(P.p);
 gl.uniform2f(u.uR,W,H2);gl.uniform1f(u.uT,dk?H:T);gl.uniform1f(u.uF,mood.f);gl.uniform1f(u.uX,mood.x);gl.uniform1f(u.uD,mood.d);
 if(!dk)gl.uniform1f(u.uE,mood.e);
 gl.uniform2f(u.uP,par.x,par.y);gl.drawArrays(gl.TRIANGLES,0,3)}
/* настроение: плавно тянется к состоянию компьютера */
function feel(dt){const cur=(window.PCCosmos&&window.PCCosmos.cur)||'idle',k=Math.min(1,dt*1.5);
 if(cur!==mood.cur){if(JOY.has(cur))mood.f=1;mood.cur=cur}
 mood.e+=((BUSY.has(cur)?1:LIVELY[cur]||0)-mood.e)*k;
 mood.x+=((BAD.has(cur)?1:0)-mood.x)*k;
 mood.d+=((SLEEP.has(cur)?1:0)-mood.d)*Math.min(1,dt*.6);
 mood.f*=Math.exp(-dt*1.2);
 const kp=Math.min(1,dt*2.2);par.x+=(par.tx-par.x)*kp;par.y+=(par.ty-par.y)*kp;
 /* время сцены течёт быстрее, пока компьютер занят, и медленнее во сне; по кругу, чтобы не терялась точность.
    У дымки свой круг — длиннее (почти три часа): на стыке картинка вздрагивает, пусть это будет редко */
 const sp=dt*(1+mood.e*1.2+mood.f*.6-mood.d*.6);
 T=(T+sp)%1800;H=(H+sp)%1e4}
const live=()=>isOn()&&gl&&!lost&&!document.hidden;
function frame(now){raf=0;if(!live())return;
 const dt=last?Math.min(.1,(now-last)/1000):1/60;
 /* в тёмном дымке хватает 30 кадров в секунду */
 const want=cap||(isDark()?30:0);
 if(want&&last&&now-last<1000/want-4){raf=requestAnimationFrame(frame);return}
 last=now;
 /* видеокарта не успевает — сначала холст поменьше, потом 30 кадров в секунду */
 if(!cap){ema=ema*.95+dt*1000*.05;if(ema>(want?40:26)){if(++slow>90){slow=0;ema=16;if(Q>.5)Q*=.85;else cap=30}}else slow=0}
 feel(dt);draw();raf=requestAnimationFrame(frame)}
function stop(){if(raf)cancelAnimationFrame(raf);raf=0;last=0}
/* включить или выключить по теме, видимости вкладки и «Уменьшить движение» */
function sync(){
 if(!isOn()){stop();delete de.dataset.czgl;return}
 if(!init()||lost){delete de.dataset.czgl;return}
 de.dataset.czgl='';
 if(RM.matches){stop();feel(0);draw();return}
 if(!raf&&!document.hidden)raf=requestAnimationFrame(frame)}
const kick=()=>setTimeout(sync,0);

new MutationObserver(kick).observe(de,{attributes:true,attributeFilter:['data-theme','data-scheme','data-cosmos']});
document.addEventListener('visibilitychange',()=>{if(document.hidden)stop();else kick()});
RM.addEventListener?.('change',kick);DKQ.addEventListener?.('change',kick);
addEventListener('resize',()=>{if(gl&&isOn()&&!raf&&!lost)setTimeout(()=>{if(!raf&&gl&&isOn()&&!lost)draw()},300)});
/* параллакс — за мышью (на сенсорных экранах небо просто плывёт) */
if(matchMedia('(pointer:fine)').matches)addEventListener('pointermove',e=>{par.tx=e.clientX/innerWidth-.5;par.ty=.5-e.clientY/innerHeight},{passive:true});

window.PCCosmosSky={get on(){return!!(raf||de.dataset.czgl!==undefined)},get quality(){return{scale:Q,cap,fps:Math.round(1000/ema)}},
 get mood(){return{...mood}},sync};
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',kick);else kick();
})();
