/* Personal Computer · тема «Космос»: живое небо за стеклом.
   Подгружает theme-cosmos.js (index.html не растёт: страница в лимите 700 КБ), отдаёт сервер (STATIC в server/lib/server.js),
   офлайн-кэш его хранит. Рисует видеокарта (WebGL): один полноэкранный холст позади всего.
   Тёмное оформление — настоящий глубокий космос, краски в нём — редкие акценты:
   • почти чёрное небо; через него наискосок идёт Млечный Путь — светящаяся россыпь звёздных облаков, тёплая у ядра галактики
     и холодная к краям, по оси — тёмные пылевые прожилки, вдоль — розовые островки водорода;
   • туманности у дальних концов полосы, подальше от текста: эмиссионная (водород — красно-розовый, в горячей середине — бирюзовый
     кислород, волокна и тёмные глобулы) и отражательная (голубая пыль вокруг яркой звезды, рядом красная кромка);
   • в стороне — галактика, как Андромеда, с пылевой полосой, и россыпь крошечных далёких галактик;
   • звёзды настоящих цветов (голубые, белые, жёлтые, оранжевые, красные) и яркости: тысячи едва заметных, сотни заметных,
     у самых ярких — ореол и лучи; густо в Млечном Пути, редко вне его, в пыли гаснут;
   • иногда что-то происходит: чиркает метеор, бывает звёздный дождь из одной точки или яркий болид, раз в несколько минут
     медленно проплывает комета (голубой ионный хвост и изогнутый пылевой), вспыхивает новая звезда (гаснет, оставляя
     расширяющуюся оболочку) или далёкая короткая вспышка;
   • небо живёт вместе с компьютером: пока он думает, пишет или ищет — звёзды мерцают живее, метеоры чаще; на успех — болид;
     на ошибку — небо краснеет; во сне — тускнеет и затихает.
   Как рисуется: неподвижное (фон, Млечный Путь, пыль, туманности, галактики, тысячи мелких звёзд) — один раз в текстуру
   (заново — при смене размера), каждый кадр — только она, звёзды поближе (мерцают, сдвигаются за мышью) и явления.
   Поэтому дёшево и в полном разрешении экрана: звёзды чёткие. Если текстура не получилась — всё считается каждый кадр.
   Светлое оформление — прежний космос пастелью на жемчужном небе (текучие туманности, галактика, звёзды, метеоры).
   Бережно к батарее: кадр не рисуется, пока вкладка скрыта или тема другая; в тёмном — 30 кадров в секунду, пока по небу
   ничего не летит; если видеокарта не успевает — холст уменьшается, потом 30 кадров в секунду.
   «Уменьшить движение» в системе — один неподвижный кадр. Нет WebGL или он потерян — остаётся небо из CSS (theme-cosmos.css).
   Наружу: на <html> — data-czgl, пока холст рисует; window.PCCosmosSky (для отладки: fire('comet') и др. — вызвать явление). */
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

/* ===== тёмное оформление: глубокий космос =====
   deep(uv) — всё неподвижное: фон, Млечный Путь с пылью, туманности, галактики, мелкие звёзды. uv — как у кадра (высота экрана = 1),
   uB — ось Млечного Пути (направление, сдвиг, полудлина в кадре), uG — где галактика; их считает скрипт под пропорции экрана.
   В альфе — сколько звёзд видно в этом месте (густо в полосе, гаснут в пыли): по ней кадр прореживает звёзды поближе */
const DEEP=`vec3 starCol(float h){
 vec3 c=vec3(1.0,0.95,0.88);
 c=mix(c,vec3(0.62,0.74,1.0),step(h,0.1));
 c=mix(c,vec3(0.82,0.88,1.0),step(0.1,h)*step(h,0.34));
 c=mix(c,vec3(1.0,0.82,0.6),step(0.72,h)*step(h,0.9));
 return mix(c,vec3(1.0,0.64,0.44),step(0.9,h));
}
float rdg(vec2 p){float s=0.0,a=0.5;for(int i=0;i<5;i++){float n=1.0-abs(2.0*vn(p)-1.0);s+=a*n*n;p=M*p;a*=0.5;}return s;}
vec2 at(float s,float d){return uB.xy*s+vec2(-uB.y,uB.x)*(d+uB.z);}
mat2 rot(float a){float c=cos(a),s=sin(a);return mat2(c,-s,s,c);}
/* мелкие звёзды: сетка, в клетке — одна звезда или ни одной; смотрим 2×2 ближайших клетки, чтобы звезда у края не резалась */
vec3 fstars(vec2 uv,float n,float seed,float p,float k){
 vec2 g=uv*n,id0=floor(g-0.5);vec3 s=vec3(0.0);
 for(int j=0;j<2;j++)for(int i=0;i<2;i++){
  vec2 id=id0+vec2(float(i),float(j));
  float h=h21(id+seed);
  if(h<p){
   float r=h/p,b=pow(fract(r*7.31),5.0);
   vec2 d=(g-id-h22(id*1.31+seed))/n*uR.y;
   float sg=(0.5+0.45*b)*uDp;
   s+=starCol(fract(r*13.7))*exp(-dot(d,d)/(sg*sg))*(0.16+1.3*b);
  }
 }
 return s*k;
}
/* эмиссионная туманность: водород — красно-розовый, в горячей середине — бирюзовый кислород; волокна и тёмные глобулы */
vec3 emis(vec2 uv,vec2 c,float r,float sd){
 vec2 p=(uv-c)/r;float rr=dot(p,p);
 if(rr>7.0)return vec3(0.0);
 vec2 w=vec2(fbm4(p*1.5+sd),fbm4(p*1.5+sd+5.3));
 float n=fbm5(p*1.9+w*2.2+sd*1.7),f=rdg(p*2.4+w*2.8+sd*2.3);
 float gas=smoothstep(0.32,0.78,n)*exp(-rr*0.75),fil=f*f*f*gas;
 float glob=smoothstep(0.58,0.78,fbm4(p*3.2+w+sd+9.0))*exp(-rr*1.2);
 vec3 col=vec3(0.7,0.07,0.13)*gas*0.5+vec3(1.0,0.34,0.36)*fil*0.75+vec3(0.12,0.62,0.62)*smoothstep(0.42,0.75,n)*exp(-rr*2.2)*0.34;
 return col*(1.0-0.85*glob);
}
/* отражательная туманность: пыль, подсвеченная голубой звездой; рядом — красная кромка */
vec3 refl(vec2 uv,vec2 c,float r,float sd){
 vec2 p=(uv-c)/r;float rr=dot(p,p);
 if(rr>8.0)return vec3(0.0);
 vec2 w=vec2(fbm4(p*1.2+sd),fbm4(p*1.2+sd+2.7));
 float n=fbm5(p*1.7+w*1.9+sd),m=smoothstep(0.28,0.8,n)*exp(-rr*0.7);
 vec2 e=p-vec2(0.7,-0.4);
 return vec3(0.2,0.36,0.9)*m*0.42+vec3(0.5,0.66,1.0)*exp(-rr*5.0)*0.3+vec3(0.75,0.14,0.26)*smoothstep(0.5,0.8,n)*exp(-dot(e,e)*1.6)*0.22;
}
/* галактика: диск с рукавами и пылевой полосой, тёплое ядро; a, b — полуоси */
vec3 galaxy(vec2 uv,vec2 c,float an,float a,float b){
 vec2 p=rot(an)*(uv-c)/vec2(a,b);
 float r=length(p);
 if(r>4.5)return vec3(0.0);
 float arm=0.7+0.3*sin(atan(p.y,p.x+1e-5)*2.0-log(r+0.04)*5.5);
 float lane=1.0-0.55*exp(-pow((p.y-0.2+0.06*p.x*p.x)/0.1,2.0))*smoothstep(0.12,0.5,abs(p.x))*(1.0-smoothstep(0.9,1.6,abs(p.x)));
 return vec3(0.72,0.78,1.0)*exp(-r*2.4)*arm*lane*0.16+vec3(1.0,0.86,0.66)*(exp(-r*r*50.0)*0.5+exp(-r*6.0)*0.14);
}
vec4 deep(vec2 uv){
 float asp=uR.x/uR.y,L=uB.w;
 vec2 bd=uB.xy,bn=vec2(-bd.y,bd.x);
 float s=dot(uv,bd),d=dot(uv,bn)-uB.z;
 /* фон — почти чёрный с синевой, едва неровный */
 vec3 col=vec3(0.011,0.015,0.03)*(0.7+0.6*fbm4(uv*1.1+21.0));
 /* Млечный Путь: звёздные облака вдоль оси, у ядра галактики шире, ярче и теплее */
 float sc=(s+0.42*L)/(0.42*L),bul=exp(-sc*sc);
 float w=0.12+0.04*vn(vec2(s*2.1,1.7))+0.05*bul;
 float band=exp(-d*d/(w*w)),halo=exp(-d*d/(7.0*w*w));
 vec2 q=vec2(s*2.2,d*5.5);
 float cl=fbm5(q*1.2+vec2(3.1,7.7)),cl2=fbm4(q*3.6+vec2(9.2,1.3));
 float grain=0.6+0.8*vn(uv*38.0+2.3)*vn(uv*83.0+7.1)+0.25*(vn(uv*17.0+5.5)-0.5);
 float glow=band*(0.12+1.9*cl*cl2)*(0.4+1.9*bul)*grain+halo*0.16*(0.5+1.2*bul);
 /* пыль: тёмные прожилки и рукава по оси полосы */
 vec2 wq=vec2(fbm4(q*1.3),fbm4(q*1.3+4.0));
 float dust=smoothstep(0.48,0.8,rdg(vec2(s*1.9,d*4.6)+wq*1.4+1.7))*exp(-d*d/(0.7*w*w));
 float ln=(d+0.012)/(0.32*w);
 dust=clamp(max(dust,smoothstep(0.4,0.68,fbm4(vec2(s*2.6,d*10.0)+wq*0.8+5.0))*exp(-ln*ln))*1.05,0.0,1.0);
 vec3 gc=mix(vec3(0.6,0.68,0.95),vec3(1.0,0.84,0.62),clamp(bul*0.9+cl*0.2,0.0,1.0));
 gc=mix(gc,vec3(0.62,0.4,0.26),dust*0.5);
 col+=gc*glow*0.2*(1.0-0.85*dust);
 /* розовые островки водорода вдоль полосы */
 col+=vec3(0.85,0.18,0.32)*smoothstep(0.6,0.85,fbm4(vec2(s*6.5,d*14.0)+12.0))*band*(1.0-dust)*0.045;
 /* туманности — у дальних концов полосы, подальше от текста посередине */
 col+=emis(uv,at(0.64*L,0.035),0.085,3.7);
 col+=refl(uv,at(-0.7*L,-0.075),0.07,8.1)*(1.0-0.6*dust);
 /* галактика, как Андромеда, и россыпь крошечных далёких */
 col+=galaxy(uv,uG,0.6,0.07,0.022);
 for(int i=0;i<6;i++){
  float fi=float(i);vec2 h=h22(vec2(fi*3.7+1.3,11.3));
  float gs=0.0035+0.006*h21(vec2(fi,7.7));
  vec2 p=rot(h21(vec2(fi,4.1))*3.14)*(uv-(h-0.5)*vec2(asp,1.0)*1.04)/vec2(gs,gs*(0.3+0.6*h.x));
  float r=dot(p,p);
  col+=mix(vec3(1.0,0.88,0.72),vec3(0.8,0.85,1.0),h.y)*(exp(-r*1.2)*0.05+exp(-r*12.0)*0.06);
 }
 /* мелкие звёзды: густо в полосе, редко вне её, гаснут в пыли; яркая голубая — в сердце отражательной туманности */
 float sd=0.22+0.78*band+0.4*bul*band,tr=1.0-0.9*dust;
 vec3 st=fstars(uv,520.0,19.0,0.6*band*(0.4+0.6*bul),0.18)+fstars(uv,330.0,1.0,0.55*sd,0.3)+fstars(uv,170.0,7.0,0.3+0.3*sd,0.55)+fstars(uv,84.0,13.0,0.34,0.9);
 vec2 bs=(uv-at(-0.7*L,-0.075))*uR.y;
 st+=vec3(0.75,0.85,1.0)*(exp(-dot(bs,bs)/(2.2*uDp*uDp))*2.2+exp(-length(bs)/(5.0*uDp))*0.25);
 return vec4(col+st*tr,tr*clamp(sd,0.3,1.0));
}
`;
/* запекание глубины в текстуру: та же картинка с запасом по краям (uMg) — под сдвиг за мышью и медленный дрейф;
   в текстуре корень яркости (тёмным тонам больше оттенков в 8 битах) и шум против ступенек */
const FSD=PREC+`uniform vec2 uR,uQ,uG;uniform float uMg,uDp;uniform vec4 uB;
`+NOISE+DEEP+`void main(){
 vec2 uv=(gl_FragCoord.xy/uQ-0.5)*(1.0+2.0*uMg)*vec2(uR.x/uR.y,1.0);
 vec4 d=deep(uv);
 gl_FragColor=vec4(sqrt(clamp(d.rgb,0.0,1.0))+(h21(gl_FragCoord.xy*1.37)-0.5)/255.0,d.a);
}`;
/* кадр: глубина из текстуры (или посчитанная тут же, если текстуры нет), звёзды поближе и явления */
const FSC=PREC+`uniform vec2 uR,uP,uO,uG;uniform float uT,uE,uF,uX,uD,uMg,uDp,uI;uniform vec4 uB,uC0,uC1,uN0,uN1;
uniform vec4 uM[4],uMB[4];uniform sampler2D uS;
`+NOISE+DEEP+`/* звёзды поближе: мерцают, у самых ярких — ореол и четыре луча */
vec3 stars(vec2 uv,float n,float seed,float p,float k,float big){
 vec2 g=uv*n,id0=floor(g-0.5);vec3 s=vec3(0.0);
 for(int j=0;j<2;j++)for(int i=0;i<2;i++){
  vec2 id=id0+vec2(float(i),float(j));
  float h=h21(id+seed);
  if(h<p){
   float r=h/p,b=pow(fract(r*5.77),3.0);
   vec2 v=(g-id-h22(id*1.37+seed))/n*uR.y;
   float sg=(0.6+big*b)*uDp,d2=dot(v,v),R=0.3/n*uR.y;
   float tw=1.0+0.3*sin(uT*(0.9+2.6*fract(r*31.0))+r*60.0)*step(0.4,fract(r*17.0));
   float e=exp(-d2/(sg*sg))*(0.3+1.5*b)+exp(-sqrt(d2)/(sg*2.8))*0.1*b;
   if(b>0.5){float sl=(5.0+40.0*(b-0.5))*uDp,sw=0.5*uDp;
    e+=(exp(-abs(v.x)/sw)*exp(-abs(v.y)/sl)+exp(-abs(v.y)/sw)*exp(-abs(v.x)/sl))*(b-0.5)*1.2*exp(-d2/(R*R));}
   s+=starCol(fract(r*13.1))*e*tw;
  }
 }
 return s*k;
}
/* метеор: a — голова (x, y), направление, видимость; b — длина хвоста, толщина (пикс.), яркость, вид (1 — болид) */
vec3 meteor(vec2 uv,vec4 a,vec4 b){
 if(a.w<=0.0)return vec3(0.0);
 vec2 dir=vec2(cos(a.z),sin(a.z)),tl=a.xy-dir*b.x,pa=uv-tl,ba=a.xy-tl;
 float t=clamp(dot(pa,ba)/dot(ba,ba),0.0,1.0),dd=length(pa-ba*t)*uR.y,w=b.y*uDp;
 float line=exp(-dd*dd/(w*w))*pow(t,2.2),head=exp(-length(uv-a.xy)*uR.y/(w*1.8));
 vec3 c=mix(vec3(0.8,0.88,1.0),vec3(0.62,1.0,0.72),b.w),ct=mix(c,vec3(1.0,0.62,0.32),b.w*(1.0-t));
 return (ct*line*1.2+c*head*1.6)*b.z*a.w;
}
/* комета: uC0 — голова (x, y), куда хвост, видимость; uC1 — кома, длина хвоста, изгиб пылевого хвоста, яркость */
vec3 comet(vec2 uv){
 if(uC0.w<=0.0)return vec3(0.0);
 vec2 p=uv-uC0.xy,td=vec2(cos(uC0.z),sin(uC0.z));
 float s=dot(p,td),q=dot(p,vec2(-td.y,td.x)),r=length(p),cr=uC1.x,L=uC1.y;
 vec3 col=vec3(0.72,1.0,0.9)*exp(-r*r/(cr*cr))*0.8+vec3(1.0)*exp(-r*uR.y/(1.3*uDp))*1.3;
 if(s>0.0){
  float wi=cr*0.3+s*0.045;
  col+=vec3(0.42,0.62,1.0)*exp(-q*q/(wi*wi))*exp(-s/(L*0.9))*0.5*(0.75+0.25*vn(vec2(s*60.0-uT*1.5,q*300.0)));
  float qc=q-uC1.z*s*s*2.0,wd=cr*0.55+s*0.2;
  col+=vec3(1.0,0.92,0.78)*exp(-qc*qc/(wd*wd))*exp(-s/(L*0.55))*0.45;
 }
 return col*uC1.w*uC0.w;
}
/* новая звезда: uN0 — где (x, y), яркость вспышки; uN1 — радиус оболочки, её видимость, оттенок.
   Оболочка — рваная и волокнистая: внутри бирюзовый кислород, по кромке — красный водород */
vec3 nova(vec2 uv){
 if(uN0.z<=0.0&&uN1.y<=0.0)return vec3(0.0);
 vec2 v=(uv-uN0.xy)*uR.y;
 float r=length(v),b=uN0.z,sl=(10.0+22.0*b)*uDp,sw=0.6*uDp;
 float e=exp(-r*r/(2.4*uDp*uDp))*b*3.0+exp(-r/(5.0*uDp*(0.6+b)))*b*0.45
  +(exp(-abs(v.x)/sw)*exp(-abs(v.y)/sl)+exp(-abs(v.y)/sw)*exp(-abs(v.x)/sl))*b*0.9;
 vec3 col=mix(vec3(0.75,0.85,1.0),vec3(1.0,0.86,0.72),uN1.z)*e;
 if(uN1.y>0.0){
  vec2 dir=v/(r+1e-3);
  float sr=uN1.x*uR.y,rim=sr*(0.82+0.36*vn(dir*2.2+uN1.z*9.0)+0.14*vn(dir*5.0+uN1.z*3.0));
  float sh=(r-rim)/(2.0*uDp+sr*0.22),fil=0.3+0.9*vn(v/(uDp*6.0)+uN1.z*20.0)*vn(v/(uDp*2.5)+3.0);
  vec3 shc=mix(vec3(0.2,0.75,0.8),vec3(0.95,0.28,0.36),smoothstep(-1.0,1.2,sh));
  col+=shc*(exp(-sh*sh)*fil*0.24+exp(-r*r/(rim*rim+1.0))*0.03)*uN1.y;
 }
 return col;
}
void main(){
 float asp=uR.x/uR.y;
 vec2 uv=(gl_FragCoord.xy-0.5*uR)/uR.y,du=uv+uO;
 vec4 dp;
 if(uI>0.5)dp=deep(du);
 else{dp=texture2D(uS,du/vec2(asp,1.0)/(1.0+2.0*uMg)+0.5);dp.rgb*=dp.rgb;}
 vec3 col=dp.rgb*(1.0+uE*0.12+uF*0.3)*(1.0-0.4*uD);
 col=mix(col,col*vec3(1.7,0.5,0.55),uX*0.6);
 vec3 st=stars(uv+uO*1.6+uP*0.012,46.0,3.0,0.3,0.6,1.0)*mix(1.0,dp.a,0.75)
  +stars(uv+uO*2.2+uP*0.026,13.0,9.0,0.24,1.0,1.5)*mix(1.0,dp.a,0.5);
 col+=st*(1.0+uE*0.15)*(1.0-0.3*uD);
 for(int i=0;i<4;i++)col+=meteor(uv,uM[i],uMB[i]);
 col+=comet(uv+uO*1.8)+nova(uv+uO*1.6);
 col=1.0-exp(-col*1.2);
 col+=(h21(gl_FragCoord.xy+fract(uT*7.0))-0.5)/255.0;
 gl_FragColor=vec4(col,1.0);
}`;

let cv=null,gl=null,PL=null,PD=null,PC=null,lost=false,failed=false,raf=0,last=0,T=40,Q=1,cap=0,slow=0,ema=16,rsz=0;
const par={x:0,y:0,tx:0,ty:0},mood={e:0,f:0,x:0,d:0,cur:''};
/* «запечённая» глубина: текстура и её кадровый буфер; inline — текстуры нет, глубина считается каждый кадр */
const SKY={tex:null,fb:null,w:0,h:0,key:'',dirty:true,inline:false};
const MG=.04,MAXPX=6.2e6;

function compile(type,src){const s=gl.createShader(type);gl.shaderSource(s,src);gl.compileShader(s);
 if(!gl.getShaderParameter(s,gl.COMPILE_STATUS)){const m=gl.getShaderInfoLog(s);gl.deleteShader(s);throw new Error(m||'шейдер не собрался')}return s}
function program(fs,names){const p=gl.createProgram();gl.attachShader(p,compile(gl.VERTEX_SHADER,VS));gl.attachShader(p,compile(gl.FRAGMENT_SHADER,fs));
 gl.bindAttribLocation(p,0,'a');gl.linkProgram(p);
 if(!gl.getProgramParameter(p,gl.LINK_STATUS))throw new Error(gl.getProgramInfoLog(p)||'программа не собралась');
 const u={};for(const k of names)u[k]=gl.getUniformLocation(p,k);return{p,u}}
function setup(){
 PL=program(FSL,['uR','uT','uE','uF','uX','uD','uP']);
 PD=program(FSD,['uR','uQ','uG','uMg','uDp','uB']);
 PC=program(FSC,['uR','uP','uO','uG','uT','uE','uF','uX','uD','uMg','uDp','uI','uB','uC0','uC1','uN0','uN1','uM','uMB','uS']);
 const b=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,b);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,3,-1,-1,3]),gl.STATIC_DRAW);
 gl.enableVertexAttribArray(0);gl.vertexAttribPointer(0,2,gl.FLOAT,false,0,0);
 Object.assign(SKY,{tex:null,fb:null,w:0,h:0,key:'',dirty:true,inline:false})}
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
/* холст: в тёмном — в полном разрешении экрана (звёзды чёткие, кадр дешёвый), в светлом газ мягкий — хватает трёх четвертей */
const dpr=()=>Math.min(window.devicePixelRatio||1,2);
function size(){const s=(isDark()?dpr():Math.min(1,.75*dpr()))*Q,
 w=Math.max(1,Math.round(innerWidth*s)),h=Math.max(1,Math.round(innerHeight*s));
 if(cv.width!==w||cv.height!==h){cv.width=w;cv.height=h}gl.viewport(0,0,w,h)}
/* раскладка неба под пропорции экрана: Млечный Путь круче на узком экране, галактика — в левом верхнем углу */
function scene(u,asp){const k=Math.min(1,Math.max(0,(asp-.5)/1.2)),th=(64-38*k)*Math.PI/180,c=Math.cos(th),s=Math.sin(th);
 gl.uniform4f(u.uB,c,s,-.05,Math.min(asp/2/c,.5/s));gl.uniform2f(u.uG,-asp*.31,.27)}
/* размер звёзд в пикселях холста: на плотном экране чуть крупнее, чтобы не терялись */
const px=()=>Math.max(1,Math.pow(cv.height/Math.max(1,innerHeight),.75));
function texture(w,h){
 if(SKY.tex&&SKY.w===w&&SKY.h===h)return true;
 if(SKY.tex)gl.deleteTexture(SKY.tex);if(SKY.fb)gl.deleteFramebuffer(SKY.fb);SKY.tex=SKY.fb=null;
 const t=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,t);
 gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,w,h,0,gl.RGBA,gl.UNSIGNED_BYTE,null);
 gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
 gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
 const f=gl.createFramebuffer();gl.bindFramebuffer(gl.FRAMEBUFFER,f);gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,t,0);
 const ok=gl.checkFramebufferStatus(gl.FRAMEBUFFER)===gl.FRAMEBUFFER_COMPLETE;gl.bindFramebuffer(gl.FRAMEBUFFER,null);
 if(!ok){gl.deleteTexture(t);gl.deleteFramebuffer(f);return false}
 Object.assign(SKY,{tex:t,fb:f,w,h});return true}
/* запечь глубину: размер — как у холста плюс запас по краям (не больше MAXPX точек и размера текстуры видеокарты) */
function bake(){const W=cv.width,H=cv.height,mx=+gl.getParameter(gl.MAX_TEXTURE_SIZE)||4096;
 let w=W*(1+2*MG),h=H*(1+2*MG);const k=Math.min(1,Math.sqrt(MAXPX/(w*h)),mx/Math.max(w,h));w=Math.max(1,Math.floor(w*k));h=Math.max(1,Math.floor(h*k));
 if(!texture(w,h)){SKY.inline=true;SKY.dirty=false;console.warn('Personal Computer (тема «Космос»): небо без текстуры — глубина считается каждый кадр');return}
 gl.bindFramebuffer(gl.FRAMEBUFFER,SKY.fb);gl.viewport(0,0,w,h);gl.useProgram(PD.p);const u=PD.u;
 gl.uniform2f(u.uR,W,H);gl.uniform2f(u.uQ,w,h);gl.uniform1f(u.uMg,MG);gl.uniform1f(u.uDp,px());scene(u,W/H);
 gl.drawArrays(gl.TRIANGLES,0,3);gl.bindFramebuffer(gl.FRAMEBUFFER,null);gl.viewport(0,0,W,H);
 SKY.key=W+'x'+H;SKY.dirty=false}

/* ===== явления: метеоры (бывает звёздный дождь из одной точки или болид), комета, новая звезда, короткая далёкая вспышка =====
   Всё случайно; скрипт ведёт их по времени и каждый кадр отдаёт шейдеру, где они и насколько видны */
const rnd=(a,b)=>a+Math.random()*(b-a),TAU=Math.PI*2;
const EV={t:0,mets:[],q:[],com:null,nova:null,next:{m:rnd(3,8),c:rnd(25,50),n:rnd(45,90)},last:{},
 m:new Float32Array(16),mb:new Float32Array(16),c0:new Float32Array(4),c1:new Float32Array(4),n0:new Float32Array(4),n1:new Float32Array(4)};
const aspect=()=>cv&&cv.height?cv.width/cv.height:innerWidth/Math.max(1,innerHeight);
function meteor(o={}){if(EV.mets.length>=4)return;const A=aspect(),fire=!!o.fire;
 const x=o.x??rnd(-.45,.45)*A,y=o.y??rnd(-.05,.42),ang=o.ang??rnd(200,340)*Math.PI/180;
 EV.mets.push({x,y,ang,v:fire?rnd(.32,.45):rnd(.55,1),dur:fire?rnd(1.5,2.2):rnd(.45,1),len:fire?rnd(.16,.26):rnd(.07,.2),
  w:fire?1.9:rnd(.9,1.3),b:fire?2.4:rnd(.6,1.3),k:fire?1:0,age:o.age||0});EV.last.m=EV.t}
/* звёздный дождь: несколько метеоров летят из одной точки (радианта) */
function shower(){const A=aspect(),R={x:rnd(-.5,.5)*A,y:rnd(.35,.7)},n=3+(Math.random()*4|0);
 for(let i=0;i<n;i++){const x=R.x+rnd(-.35,.35)*A,y=R.y-rnd(.15,.5);EV.q.push({at:EV.t+i*rnd(.4,1.4)+rnd(0,.5),x,y,ang:Math.atan2(y-R.y,x-R.x)})}}
function comet(at=0){const A=aspect(),dir=Math.random()<.5?1:-1,y0=rnd(.06,.38),dur=rnd(40,65);
 const x0=dir*rnd(.18,.45)*A,dx=-dir*rnd(.25,.45)*A,dy=rnd(-.14,.1),mv=Math.atan2(dy,dx);
 EV.com={x0,y0,dx,dy,dur,age:at*dur,tail:mv+Math.PI+rnd(-.6,.6),cr:rnd(.006,.009),len:rnd(.13,.24),cu:rnd(-1,1)*2.2,b:rnd(.8,1.1)};EV.last.c=EV.t}
function nova(kind,at=0){const A=aspect(),flash=kind==='flash'||(!kind&&Math.random()<.3),side=Math.random()<.5?-1:1;
 const x=A>.9?side*rnd(.24,.47)*A:rnd(-.42,.42)*A,dur=flash?rnd(1.8,2.6):rnd(10,16);
 EV.nova={x,y:rnd(-.38,.42),dur,age:at*dur,flash,hue:Math.random(),r:rnd(.03,.055),b:flash?rnd(.9,1.3):rnd(1,1.5)};EV.last.n=EV.t}
const sm=(a,b,x)=>{const t=Math.min(1,Math.max(0,(x-a)/(b-a)));return t*t*(3-2*t)};
function events(dt){const t=EV.t+=dt,rate=(1+mood.e*.8)*(1-mood.d*.7);
 if(t>=EV.next.m){EV.next.m=t+rnd(7,22)/rate;if(Math.random()<.14)shower();else meteor(Math.random()<.1?{fire:1}:{})}
 EV.q=EV.q.filter(m=>{if(t<m.at)return true;meteor(m);return false});
 if(!EV.com&&t>=EV.next.c){comet();EV.next.c=t+rnd(150,320)/Math.max(.4,rate)}
 if(!EV.nova&&t>=EV.next.n){nova();EV.next.n=t+rnd(60,150)/Math.max(.4,rate)}
 EV.m.fill(0);EV.mb.fill(0);
 EV.mets=EV.mets.filter(m=>(m.age+=dt)<m.dur);
 EV.mets.forEach((m,i)=>{const p=m.age/m.dur,k=Math.min(1,m.age*5);
  EV.m.set([m.x+Math.cos(m.ang)*m.v*m.age,m.y+Math.sin(m.ang)*m.v*m.age,m.ang,Math.pow(Math.sin(Math.PI*p),.6)],i*4);
  EV.mb.set([m.len*k,m.w,m.b*(m.k&&p>.7&&p<.8?1.8:1),m.k],i*4)});
 EV.c0[3]=0;const c=EV.com;
 if(c){c.age+=dt;const p=c.age/c.dur;if(p>=1)EV.com=null;
  else{EV.c0.set([c.x0+c.dx*p,c.y0+c.dy*p,c.tail,sm(0,.12,p)*(1-sm(.86,1,p))]);EV.c1.set([c.cr,c.len,c.cu,c.b])}}
 EV.n0[2]=0;EV.n1[1]=0;const n=EV.nova;
 if(n){n.age+=dt;const p=n.age/n.dur;if(p>=1)EV.nova=null;
  else if(n.flash)EV.n0.set([n.x,n.y,n.b*sm(0,.06,p)*Math.exp(-p*5),0]),EV.n1.set([0,0,n.hue,0]);
  else{const a=n.age,f=n.b*sm(0,.7,a)*Math.exp(-Math.max(0,a-.7)/2.6);
   EV.n0.set([n.x,n.y,f,0]);EV.n1.set([n.r*sm(.08,1,p),sm(.08,.3,p)*(1-sm(.6,1,p)),n.hue,0])}}}

function draw(){size();const W=cv.width,H=cv.height;
 if(!isDark()){gl.useProgram(PL.p);const u=PL.u;
  gl.uniform2f(u.uR,W,H);gl.uniform1f(u.uT,T);gl.uniform1f(u.uE,mood.e);gl.uniform1f(u.uF,mood.f);gl.uniform1f(u.uX,mood.x);gl.uniform1f(u.uD,mood.d);
  gl.uniform2f(u.uP,par.x,par.y);gl.drawArrays(gl.TRIANGLES,0,3);return}
 /* глубина: запечь, если её нет или сменился размер (во время перетаскивания окна — подождать, пока размер устоится) */
 const key=W+'x'+H;
 if(!SKY.inline&&(SKY.dirty||!SKY.tex||SKY.key!==key&&Date.now()-rsz>250))bake();
 gl.useProgram(PC.p);const u=PC.u;
 if(!SKY.inline){gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,SKY.tex);gl.uniform1i(u.uS,0)}
 /* медленный дрейф неба (круг — полчаса, как раз по кругу времени сцены) и сдвиг за мышью; не больше запаса текстуры */
 const a=T*TAU/1800;
 gl.uniform2f(u.uR,W,H);gl.uniform1f(u.uT,T);gl.uniform1f(u.uE,mood.e);gl.uniform1f(u.uF,mood.f);gl.uniform1f(u.uX,mood.x);gl.uniform1f(u.uD,mood.d);
 gl.uniform2f(u.uP,par.x,par.y);gl.uniform2f(u.uO,MG*.42*Math.sin(a)+par.x*.008,MG*.3*Math.sin(2*a+1)+par.y*.008);
 gl.uniform1f(u.uMg,MG);gl.uniform1f(u.uDp,px());gl.uniform1f(u.uI,SKY.inline?1:0);scene(u,W/H);
 gl.uniform4fv(u.uM,EV.m);gl.uniform4fv(u.uMB,EV.mb);gl.uniform4fv(u.uC0,EV.c0);gl.uniform4fv(u.uC1,EV.c1);gl.uniform4fv(u.uN0,EV.n0);gl.uniform4fv(u.uN1,EV.n1);
 gl.drawArrays(gl.TRIANGLES,0,3)}
/* настроение: плавно тянется к состоянию компьютера */
function feel(dt){const cur=(window.PCCosmos&&window.PCCosmos.cur)||'idle',k=Math.min(1,dt*1.5);
 if(cur!==mood.cur){if(JOY.has(cur)){mood.f=1;if(mood.cur&&isDark()&&cv&&EV.t-(EV.last.m||-9)>3)meteor({fire:1})}mood.cur=cur}
 mood.e+=((BUSY.has(cur)?1:LIVELY[cur]||0)-mood.e)*k;
 mood.x+=((BAD.has(cur)?1:0)-mood.x)*k;
 mood.d+=((SLEEP.has(cur)?1:0)-mood.d)*Math.min(1,dt*.6);
 mood.f*=Math.exp(-dt*1.2);
 const kp=Math.min(1,dt*2.2);par.x+=(par.tx-par.x)*kp;par.y+=(par.ty-par.y)*kp;
 /* время сцены течёт быстрее, пока компьютер занят, и медленнее во сне; по кругу, чтобы не терялась точность */
 T=(T+dt*(1+mood.e*1.2+mood.f*.6-mood.d*.6))%1800}
const live=()=>isOn()&&gl&&!lost&&!document.hidden;
function frame(now){raf=0;if(!live())return;
 const dt=last?Math.min(.1,(now-last)/1000):1/60,dk=isDark();
 /* в тёмном, пока по небу ничего не летит, хватает 30 кадров в секунду */
 const want=cap||(dk&&!EV.mets.length?30:0);
 if(want&&last&&now-last<1000/want-4){raf=requestAnimationFrame(frame);return}
 last=now;
 /* видеокарта не успевает — сначала холст поменьше, потом 30 кадров в секунду */
 if(!cap){ema=ema*.95+dt*1000*.05;if(ema>(want?40:26)){if(++slow>90){slow=0;ema=16;if(Q>.5){Q*=.85;SKY.dirty=true}else cap=30}}else slow=0}
 feel(dt);if(dk)events(dt);draw();raf=requestAnimationFrame(frame)}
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
addEventListener('resize',()=>{rsz=Date.now();if(gl&&isOn()&&!raf&&!lost)setTimeout(()=>{if(!raf&&gl&&isOn()&&!lost)draw()},300)});
/* параллакс — за мышью (на сенсорных экранах небо просто плывёт) */
if(matchMedia('(pointer:fine)').matches)addEventListener('pointermove',e=>{par.tx=e.clientX/innerWidth-.5;par.ty=.5-e.clientY/innerHeight},{passive:true});

/* отладка: fire('meteor' | 'fireball' | 'shower' | 'comet' | 'nova' | 'flash', с какой доли пути начать) */
const fire=(k,at=0)=>{if(!cv)return false;
 if(k==='meteor'||k==='fireball')meteor(k==='fireball'?{fire:1,age:at}:{age:at});else if(k==='shower')shower();
 else if(k==='comet')comet(at);else if(k==='nova'||k==='flash')nova(k,at);else return false;
 if(!raf&&live()&&!RM.matches)raf=requestAnimationFrame(frame);return true};
window.PCCosmosSky={get on(){return!!(raf||de.dataset.czgl!==undefined)},get quality(){return{scale:Q,cap,fps:Math.round(1000/ema),baked:!!SKY.tex,inline:SKY.inline}},
 get mood(){return{...mood}},get events(){const c=EV.com,n=EV.nova;return{meteors:EV.mets.length,comet:c?{x:c.x0+c.dx*c.age/c.dur,y:c.y0+c.dy*c.age/c.dur}:null,nova:n?{x:n.x,y:n.y,flash:n.flash}:null,next:{...EV.next},t:EV.t}},fire,sync};
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',kick);else kick();
})();
