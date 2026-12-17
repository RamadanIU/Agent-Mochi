/* Голосовой ввод (кнопка микрофона у поля сообщения). Страница подключает этот файл после client.js;
   общие с ней $, cfg и озвучка (personalComputerStop), питомец (petSet). */
(()=>{
const SR=window.SpeechRecognition||window.webkitSpeechRecognition;
const pick=a=>a[Math.random()*a.length|0];
const say=(m,t,ms)=>window.petSet&&petSet(m,t,ms);
const stop=()=>window.personalComputerStop&&personalComputerStop();
const vl=()=>cfg.vlang||(window.personalComputerGuess?personalComputerGuess():'ru-RU');
/* --- голосовой ввод ---
   Основной — Gemini Live через сервер (/api/stt, ключ Gemini остаётся на сервере): текст появляется прямо в поле, пока
   говоришь. Умный режим сам ставит знаки препинания и понимает правку голосом («замени…», «удали…»): Google присылает
   весь исправленный текст, и поле заменяется им. Черновик фразы (пока говоришь) показываем после готового текста.
   Поправил поле руками во время записи — дальше Google правит уже новый текст. Запасной путь — распознавание браузера
   (нет ключа Gemini, выбран «Браузер» или нет нужных возможностей у браузера). */
const mic=$('#mic'),inp=$('#inp');let rec=null,listening=false;
const PHL={go:['Слушаю тебя…','Говори, я записываю!','Я весь внимание…','Микрофон навострил!','Говори-говори~','Ловлю каждое слово…'],
 ok:['Записал!','Понял! Можно отправлять.','Готово, проверь текст~','Всё расслышал!','Записал слово в слово~','Отправляем?'],
 edit:['Поправил!','Исправил, как ты сказал~','Готово, переписал!'],
 none:['Я ничего не услышал…','Тишина… попробуй ещё раз?','Ой, не расслышал…','Скажи погромче?'],
 deny:['Мне нужен микрофон… разреши его в браузере','Без микрофона я тебя не слышу…','Разреши микрофон — и я услышу!'],
 net:['Нет связи с распознаванием речи…','Сервис распознавания не отвечает…','Распознавание молчит… попробуй позже']};
const MD=navigator.mediaDevices,AC=window.AudioContext||window.webkitAudioContext;
const canLive=!!(MD&&MD.getUserMedia&&AC&&window.AudioWorkletNode&&window.WebSocket);
if(SR||canLive)mic.hidden=false;
const micUI=on=>{listening=on;mic.classList.toggle('rec',on);mic.setAttribute('aria-pressed',on)};
const sttMode=()=>['smart','verbatim','browser'].includes(cfg.stt)?cfg.stt:'smart';
const joinT=(a,b)=>{a=a||'';b=(b||'').trim();return !a?b:!b?a:/\s$/.test(a)?a+b:a+' '+b};
/* своё событие input (isTrusted=false): высота поля подстраивается, а наш обработчик правки руками его не путает с клавиатурой */
const setInp=v=>{inp.value=v;inp.dispatchEvent(new Event('input'));inp.scrollTop=inp.scrollHeight};
const vocabList=()=>String(cfg.vocab||'').split(/[\n,;]+/).map(x=>x.trim()).filter(Boolean).slice(0,900);

/* распознавание браузера (как раньше) */
function browserStart(){
  const r=new SR(),base=inp.value;let got='',err='';rec=r;
  r.lang=cfg.slang||vl();r.interimResults=true;r.continuous=false;r.maxAlternatives=1;
  r.onstart=()=>{micUI(true);say('listen',pick(PHL.go))};
  r.onresult=e=>{let f='',im='';for(let i=0;i<e.results.length;i++){const a=e.results[i];if(a.isFinal)f+=a[0].transcript;else im+=a[0].transcript}
    got=(f+im).trim();setInp(base+(base&&got&&!/\s$/.test(base)?' ':'')+got)};
  r.onerror=e=>{err=e.error||'error'};
  r.onend=()=>{micUI(false);rec=null;
    if(err==='not-allowed'||err==='service-not-allowed')say('sad',pick(PHL.deny),5000);
    else if(err==='network')say('sad',pick(PHL.net),4500);
    else if(err==='no-speech'||(!got&&(!err||err==='aborted')))say('sad',pick(PHL.none),3000);
    else if(err&&err!=='aborted')say('sad','Не вышло распознать голос ('+err+')',4000);
    else if(got){say('happy',pick(PHL.ok),2500);inp.focus()}};
  try{r.start()}catch(e){micUI(false);rec=null}}

/* Gemini Live */
let L=null;
/* живой спектр микрофона, пока идёт запись (нейроядро темы «Космос» слушает по-настоящему) */
window.personalComputerMic=()=>L&&!L.ending&&L.an||null;
function liveStart(){
  const s={doc:inp.value,interim:'',ws:null,ctx:null,stream:null,node:null,q:[],got:false,edited:false,err:'',msg:'',last:Date.now(),t:null,typed:null,ending:false};
  L=s;micUI(true);say('listen',pick(PHL.go));
  /* звук — только после касания: AudioContext создаём сразу, в обработчике нажатия (iPhone иначе не даст звук) */
  try{s.ctx=new AC();s.ctx.resume&&s.ctx.resume()}catch(e){return liveEnd(s,'Этот браузер не умеет записывать звук')}
  try{s.ws=new WebSocket((location.protocol==='https:'?'wss:':'ws:')+'//'+location.host+location.pathname.replace(/[^/]*$/,'')+'api/stt');s.ws.binaryType='arraybuffer'}catch(e){return liveEnd(s,pick(PHL.net))}
  s.ws.onopen=()=>{s.ws.send(JSON.stringify({t:'start',mode:sttMode()==='verbatim'?'verbatim':'smart',source:s.doc,lang:cfg.slang||'',vocab:vocabList(),model:cfg.sttm||''}));
    for(const b of s.q)s.ws.send(b);s.q=[]};
  s.ws.onmessage=e=>{let m;try{m=JSON.parse(e.data)}catch(x){return}liveMsg(s,m)};
  s.ws.onclose=()=>{if(L===s)liveEnd(s,s.msg||(s.got||s.ending?'':pick(PHL.net)))};
  /* 45 секунд тишины — заканчиваем сами */
  s.t=setInterval(()=>{if(L===s&&!s.ending&&Date.now()-s.last>45000)liveStop()},3000);
  micOn(s)}
async function micOn(s){
  try{
    s.stream=await MD.getUserMedia({audio:{channelCount:1,echoCancellation:true,noiseSuppression:true,autoGainControl:true}});
    if(L!==s||s.ending)return micOff(s);
    await s.ctx.audioWorklet.addModule('srv/stt-worklet.js');
    if(L!==s||s.ending)return micOff(s);
    const src=s.ctx.createMediaStreamSource(s.stream),mute=s.ctx.createGain();mute.gain.value=0;
    s.node=new AudioWorkletNode(s.ctx,'stt-pcm');
    s.node.port.onmessage=e=>{if(s.ending)return;const b=e.data.pcm;if(e.data.peak>.03)s.last=Date.now();
      if(s.ws.readyState===1)s.ws.send(b);else if(s.ws.readyState===0){s.q.push(b);if(s.q.length>200)s.q.shift()}};
    src.connect(s.node);s.node.connect(mute);mute.connect(s.ctx.destination);
    try{s.an=s.ctx.createAnalyser();s.an.fftSize=512;s.an.smoothingTimeConstant=.5;src.connect(s.an)}catch(e){s.an=null}
  }catch(e){
    if(L!==s)return;
    const deny=e&&(e.name==='NotAllowedError'||e.name==='SecurityError');
    try{s.ws.send(JSON.stringify({t:'cancel'}))}catch(x){}
    liveEnd(s,deny?pick(PHL.deny):e&&e.name==='NotFoundError'?'Не нашёл микрофон…':'Не вышло включить микрофон'+(e&&e.message?' ('+e.message+')':''))}}
function micOff(s){try{s.node&&(s.node.port.onmessage=null,s.node.disconnect())}catch(e){}try{s.stream&&s.stream.getTracks().forEach(t=>t.stop())}catch(e){}try{s.ctx&&s.ctx.state!=='closed'&&s.ctx.close()}catch(e){}}
function liveMsg(s,m){
  if(L!==s)return;
  if(m.t==='interim'){s.last=Date.now();s.interim=m.text||'';setInp(joinT(s.doc,s.interim))}
  else if(m.t==='final'){s.last=Date.now();const prev=s.doc,d=String(m.doc??'');s.doc=d;s.interim='';s.got=true;
    /* умный режим переписал уже написанное — значит, это была правка голосом */
    if(prev.trim()&&!d.startsWith(prev.trim())){s.edited=true;say('happy',pick(PHL.edit),2000)}
    setInp(d)}
  else if(m.t==='error'){s.err=m.code||'';s.msg=m.msg||'';
    /* нет ключа Gemini — сразу распознаём браузером, если он умеет */
    if(m.code==='nokey'&&SR){liveEnd(s,'',true);say('think',m.msg,6000);browserStart()}}
  else if(m.t==='done')liveEnd(s,s.msg)}
/* договорил: микрофон выключаем сразу, последнюю фразу Google дописывает ещё секунду-другую */
function liveStop(){const s=L;if(!s||s.ending)return;s.ending=true;micOff(s);micUI(false);mic.classList.add('wait');
  try{s.ws.readyState===1?s.ws.send(JSON.stringify({t:'stop'})):s.ws.close()}catch(e){}
  setTimeout(()=>{if(L===s)liveEnd(s)},9000)}
/* отправили сообщение во время записи — бросаем без ожидания (текст уже в поле) */
function liveCancel(){const s=L;if(!s)return;try{s.ws.readyState===1&&s.ws.send(JSON.stringify({t:'cancel'}))}catch(e){}liveEnd(s,'',true)}
function liveEnd(s,msg,quiet){
  if(L!==s)return;L=null;
  clearInterval(s.t);clearTimeout(s.typed);micOff(s);micUI(false);mic.classList.remove('wait');
  try{s.ws&&s.ws.readyState<2&&s.ws.close()}catch(e){}
  /* черновик последней фразы так и не стал готовым текстом — оставляем то, что было сказано */
  if(s.interim&&!quiet)setInp(joinT(s.doc,s.interim));
  if(quiet)return;
  if(msg)say('sad',msg,6000);
  else if(s.got){if(!s.edited)say('happy',pick(PHL.ok),2500);inp.focus()}
  else say('sad',pick(PHL.none),3000)}
/* поле поправили руками во время записи: Google дальше правит уже этот текст */
inp.addEventListener('input',e=>{const s=L;if(!s||!e.isTrusted||s.ending)return;s.doc=inp.value;s.interim='';clearTimeout(s.typed);
  s.typed=setTimeout(()=>{if(L===s&&s.ws.readyState===1)s.ws.send(JSON.stringify({t:'source',text:s.doc}))},700)});
/* отправка (кнопка или Enter) — запись заканчивается */
document.addEventListener('click',e=>{if(L&&e.target.closest&&e.target.closest('#send'))liveCancel()},true);
document.addEventListener('keydown',e=>{if(L&&e.target===inp&&e.key==='Enter'&&!e.shiftKey&&!e.isComposing)liveCancel()},true);
addEventListener('visibilitychange',()=>{if(document.hidden&&L)liveStop()});
mic.onclick=()=>{
  if(L){liveStop();return}
  if(listening){try{rec&&rec.stop()}catch(e){}return}
  stop();
  if(sttMode()!=='browser'&&canLive)liveStart();
  else if(SR)browserStart();
  else say('sad','Этот браузер не умеет распознавать речь…',4000)};
/* настройки: модель и словарь — только для Gemini */
/* подсказки — здесь, а не в index.html: страница в пределах 700 КБ */
$('#c-stth').textContent='Умное: Gemini сам ставит знаки препинания и заглавные, убирает «э-э» и правит написанное по команде — «замени вторник на среду», «удали последнее предложение». Дословное — всё как сказано. Нужен ключ Gemini API (вкладка «Модель», «Google (Gemini API)»), без него — распознавание браузера.';
$('#c-vocabh').textContent='Эти слова Gemini напишет точно как здесь. Уже встроены: названия моделей и провайдеров, Linux, Docker, Telegram и другие термины, исламские слова (намаз, хадис, иншаАллах…).';
window.sttUI=()=>{const b=$('#c-stt').value==='browser';$('#f-sttm').hidden=b;$('#f-vocab').hidden=b;$('#c-vocabh').hidden=b};
$('#c-stt').addEventListener('change',sttUI);
})();

/* Озвучка ответов через Gemini Live (сервер: lib/ttslive.js). Страница (speak в index.html) сначала спрашивает
   ttsLive(текст): true — читает Gemini Live, false — читает браузер, как раньше. Звук приходит потоком (PCM 16 бит,
   24 кГц, base64 в событиях) и играется через Web Audio кусок за куском без пауз. Нет ключа, лимит или ошибка —
   недочитанное дочитывает браузер. */
(()=>{
const AC=window.AudioContext||window.webkitAudioContext;
const talk=on=>window.petSpeak&&petSpeak(on);
let ax=null,gen=0,ctl=null,srcs=new Set(),next=0,bypass=false,noKey=false,talking=false,van=null;
const actx=()=>{if(!ax&&AC)try{ax=new AC()}catch(e){}if(ax&&ax.state==='suspended')ax.resume().catch(()=>{});return ax};
/* голос идёт через анализатор: по нему нейроядро темы «Космос» пульсирует в такт речи */
const vout=()=>{if(!van)try{van=ax.createAnalyser();van.fftSize=512;van.smoothingTimeConstant=.55;van.connect(ax.destination)}catch(e){return ax.destination}return van};
window.personalComputerVoice=()=>talking&&van||null;
/* звук разрешён только после касания — будим контекст первым же касанием */
addEventListener('pointerdown',()=>{if(cfg.tte!=='browser')actx()},true);
const H={'content-type':'application/json','x-personalcomputer':'1'};
/* поток событий сервера (data: {...}\n\n) */
async function events(url,body,signal,on){
  const r=await fetch(url,{method:'POST',headers:H,body:JSON.stringify(body),signal});
  if(!r.ok||!r.body)throw new Error('HTTP '+r.status);
  const rd=r.body.getReader(),dec=new TextDecoder();let buf='';
  for(;;){const{value,done}=await rd.read();if(done)break;buf+=dec.decode(value,{stream:true});let i;
    while((i=buf.indexOf('\n\n'))>=0){const l=buf.slice(0,i);buf=buf.slice(i+2);if(l.startsWith('data: '))try{on(JSON.parse(l.slice(6)))}catch(e){}}}}
const pcm=(b64,rate)=>{const s=atob(b64),n=s.length>>1,f=new Float32Array(n);
  for(let i=0;i<n;i++){let v=s.charCodeAt(2*i)|s.charCodeAt(2*i+1)<<8;if(v>32767)v-=65536;f[i]=v/32768}
  const a=ax.createBuffer(1,n||1,rate||24000);a.copyToChannel?a.copyToChannel(f,0):a.getChannelData(0).set(f);return a};
function play(b64,rate,my){
  if(my!==gen||!ax)return;const s=ax.createBufferSource();s.buffer=pcm(b64,rate);s.connect(vout());
  next=Math.max(next,ax.currentTime+.05);s.start(next);next+=s.buffer.duration;srcs.add(s);
  if(!talking){talking=true;talk(true)}
  s.onended=()=>{srcs.delete(s);if(my===gen&&!srcs.size&&ctl&&ctl.fin){talking=false;talk(false)}}}
function stopLive(){gen++;try{ctl&&ctl.abort()}catch(e){}ctl=null;for(const s of srcs)try{s.stop()}catch(e){}srcs.clear();next=0;if(talking){talking=false;talk(false)}}
/* недочитанное — браузеру (после того, что уже звучит) */
function viaBrowser(t,my){const w=ax?Math.max(0,next-ax.currentTime)*1000:0;
  setTimeout(()=>{if(my!==gen||!t)return;bypass=true;try{window.personalComputerSay&&personalComputerSay(t)}finally{bypass=false}},w)}
window.ttsLiveStop=stopLive;
window.ttsLive=t=>{
  if(bypass||cfg.tte==='browser'||noKey||!AC||!window.fetch||!actx())return false;
  const my=gen,ac=new AbortController();ctl=ac;let rest=t,said=false;
  events('api/tts',{text:t,model:cfg.ttm||'',voice:cfg.ttv||'',style:cfg.ttst||'',wrap:cfg.ttw||'plain',strict:cfg.ttsx!==false},ac.signal,m=>{
    if(my!==gen)return;
    if(m.t==='a')play(m.d,m.r,my);
    else if(m.t==='part'){said=true;rest=rest.slice(rest.indexOf(m.text)>=0?rest.indexOf(m.text)+m.text.length:0)}
    else if(m.t==='error'){if(m.code==='nokey')noKey=true;
      if(!said||m.code!=='net')window.petSet&&petSet('sad',m.msg,5000);
      viaBrowser(m.rest!=null?m.rest:rest,my);ac.fin=true}
  }).catch(e=>{if(my===gen&&e.name!=='AbortError')viaBrowser(rest,my)}).finally(()=>{if(my!==gen)return;ac.fin=true;if(!srcs.size&&talking){talking=false;talk(false)}});
  return true};

/* --- настройки «Озвучка» --- */
const css=document.createElement('style');css.textContent=`
#c-ttxr{display:grid;gap:8px}#c-ttxr:empty{display:none}
.ttx{border:2px solid var(--line,currentColor);border-radius:8px;padding:8px;display:grid;gap:4px}
.ttx>.h{display:flex;align-items:center;gap:8px;flex-wrap:wrap}.ttx>.h>b{flex:1;min-width:0}
.ttx .sc{font-weight:700}.ttx .sc.ok{color:var(--ok,#2a9d5c)}.ttx .sc.bad{color:var(--err,#d33)}
.ttx small{opacity:.8;overflow-wrap:anywhere}.ttx .act{display:flex;gap:8px;flex-wrap:wrap}
#dlg .ttx .act>.pbtn{width:auto;flex:1 1 0;min-height:30px;padding:2px 10px;margin:0}
.ttx.best{border-color:var(--acc)}`;document.head.append(css);
const g=document.querySelector('.grp[data-i="tts"]'),anchor=$('#c-vlang')&&$('#c-vlang').closest('label');
if(!g||!anchor)return;
const NAMES={'gemini-2.5-flash-native-audio-preview-12-2025':'2.5 Flash Native Audio','gemini-3.1-flash-live-preview':'3.1 Flash Live','gemini-3.8-live':'3.8 Live','gemini-3.8-live-extended-thinking':'3.8 Live Extended Thinking','gemini-4-live':'4 Live','gemini-live-1':'Live 1'};
const VOICES={Leda:'юный',Zephyr:'яркий',Puck:'бодрый',Kore:'твёрдый',Aoede:'лёгкий',Achird:'дружелюбный',Sulafat:'тёплый',Vindemiatrix:'добрый',Sadachbia:'живой',Laomedeia:'бодрый',Despina:'мягкий',Achernar:'нежный',Autonoe:'яркий',Callirrhoe:'спокойный',Erinome:'чистый',Iapetus:'чистый',Charon:'рассказчик',Rasalgethi:'рассказчик',Fenrir:'взволнованный',Orus:'твёрдый',Alnilam:'твёрдый',Enceladus:'с придыханием',Umbriel:'спокойный',Algieba:'мягкий',Algenib:'с хрипотцой',Schedar:'ровный',Gacrux:'зрелый',Pulcherrima:'напористый',Zubenelgenubi:'непринуждённый',Sadaltager:'знающий'};
const opt=(v,t)=>{const o=document.createElement('option');o.value=v;o.textContent=t;return o};
const box=document.createElement('div');box.style.display='contents';box.innerHTML=`
<label class="f">Чем читать<select id="c-tte"><option value="live">Gemini Live — без лимита</option><option value="browser">Браузер</option></select></label>
<small class="hint">Gemini Live — разговорные модели Google со звуком: на бесплатном уровне у них нет лимита запросов в минуту и в сутки (у обычных моделей озвучки — около 10 в сутки). Это эксперимент: Live-модели созданы для разговора, поэтому им велено только читать текст, а «Проверять дословность» сверяет прочитанное с текстом. Кнопка «Эксперимент» сравнит все Live-модели на одном тексте. Нет ключа Gemini или ошибка — читает браузер.</small>
<label class="f" id="f-ttm">Модель<select id="c-ttm"></select></label>
<label class="f" id="f-ttv">Голос<select id="c-ttv"></select></label>
<label class="f" id="f-ttst">Манера речи<input id="c-ttst" type="text" maxlength="300" placeholder="например: весело, как маленький робот" autocomplete="off"></label>
<label class="sw" id="f-ttsx"><span>Проверять дословность<small>Сверяю прочитанное с текстом; не совпало — модель читает заново. Начинает говорить чуть позже</small></span><input type="checkbox" role="switch" id="c-ttsx"></label>
<label class="f" id="f-ttw">Подача текста<select id="c-ttw"><option value="plain">Просто текст</option><option value="ask">С просьбой «прочитай дословно»</option></select></label>
<button class="pbtn" id="c-ttx" type="button"><i class="pi"></i><span>Эксперимент: все Live-модели</span></button>
<div id="c-ttxr" aria-live="polite"></div>`;
anchor.after(box);
for(const id in NAMES)$('#c-ttm').append(opt(id,NAMES[id]));
for(const v in VOICES)$('#c-ttv').append(opt(v,v+' — '+VOICES[v]));
const live=()=>$('#c-tte').value!=='browser';
const ui=()=>{for(const id of['#f-ttm','#f-ttv','#f-ttst','#f-ttsx','#f-ttw','#c-ttx'])$(id).hidden=!live();$('#c-ttxr').hidden=!live()};
$('#c-tte').addEventListener('change',ui);
/* модели, которые видит ключ (и новые Live-модели из models.list) */
let listed=false;
async function loadModels(){if(listed)return;listed=true;
  try{const j=await api('api/tts/models'),s=$('#c-ttm'),cur=s.value;s.textContent='';
    for(const m of j.list||[])s.append(opt(m.id,(NAMES[m.id]||m.name||m.id)+(m.listed===false?' (нет у ключа)':'')));
    s.value=cur||cfg.ttm||j.def;if(!s.value)s.value=j.def}catch(e){listed=false}}
function fill(){$('#c-tte').value=cfg.tte==='browser'?'browser':'live';$('#c-ttm').value=cfg.ttm||'gemini-2.5-flash-native-audio-preview-12-2025';if(!$('#c-ttm').value)$('#c-ttm').selectedIndex=0;
  $('#c-ttv').value=VOICES[cfg.ttv]?cfg.ttv:'Leda';$('#c-ttst').value=cfg.ttst||'';$('#c-ttsx').checked=cfg.ttsx!==false;$('#c-ttw').value=cfg.ttw==='ask'?'ask':'plain';ui();loadModels()}
/* окно настроек заполняет поля в fill() (index.html) и зовёт sttUI — заодно заполняем и эти */
const sttUI0=window.sttUI;window.sttUI=()=>{sttUI0&&sttUI0();fill()};
/* «Сохранить» (client.js) кладёт поля в cfg — после этого ключ могли добавить: пробуем Gemini снова */
window.ttsSaved=()=>{noKey=false};
fill();

/* --- эксперимент: каждая Live-модель читает один и тот же текст двумя способами подачи --- */
const WR={plain:'просто текст',ask:'«прочитай дословно»'};
let xc=null;
$('#c-ttx').onclick=async()=>{
  const b=$('#c-ttx'),R=$('#c-ttxr'),lab=b.querySelector('span');
  if(xc){xc.abort();return}
  actx();R.textContent='';xc=new AbortController();lab.textContent='Остановить эксперимент';
  const rows=[],head=document.createElement('small');head.className='xs';R.append(head);
  try{await events('api/tts/test',{voice:$('#c-ttv').value,style:$('#c-ttst').value},xc.signal,m=>{
    if(m.t==='start')head.textContent='Текст: «'+m.text+'» — '+m.runs+' прогонов…';
    else if(m.t==='error')head.textContent=m.msg;
    else if(m.t==='res'){rows.push(m);const d=document.createElement('div');d.className='ttx';m.el=d;
      const h=document.createElement('div');h.className='h';const act=document.createElement('div');act.className='act';const t=document.createElement('b');t.textContent=(NAMES[m.model]||m.model)+' · '+WR[m.wrap];h.append(t);
      if(m.ok){const sc=document.createElement('span');sc.className='sc '+(m.score==null?'':m.score>=.8?'ok':'bad');
        sc.textContent=m.score==null?'нет расшифровки':Math.round(m.score*100)+'% слово в слово';h.append(sc);
        const p=document.createElement('button');p.type='button';p.className='pbtn';p.textContent='Слушать · '+m.sec+' с';
        p.onclick=()=>{stopLive();const my=gen;actx();next=0;ctl={fin:true};play(m.audio,m.r,my)};act.append(p);
        const u=document.createElement('button');u.type='button';u.className='pbtn';u.textContent='Выбрать';
        u.onclick=()=>{$('#c-ttm').value=m.model;$('#c-ttw').value=m.wrap;$('#c-tte').value='live';ui();window.petSet&&petSet('happy','Выбрал '+(NAMES[m.model]||m.model)+'! Не забудь «Сохранить»',3500)};act.append(u)}
      d.append(h);const s=document.createElement('small');
      /* что услышали — только если прочитано не слово в слово: видно, что модель сказала вместо текста */
      s.textContent=m.ok?'Заговорил через '+((m.openMs+(m.firstMs||0))/1000).toFixed(1)+' с, весь текст — за '+((m.openMs+m.ms)/1000).toFixed(1)+' с.'+(m.score!=null&&m.score<1?' Услышано: «'+(m.heard||'—')+'»':''):m.err;
      d.append(s);if(m.ok)d.append(act);R.append(d)}
    else if(m.t==='done'){const ok=rows.filter(r=>r.ok&&r.score!=null).sort((a,b)=>b.score-a.score||(a.openMs+a.firstMs)-(b.openMs+b.firstMs));
      if(ok[0]){ok[0].el.classList.add('best');head.textContent='Готово. Лучше всех: '+(NAMES[ok[0].model]||ok[0].model)+' · '+WR[ok[0].wrap]+' — '+Math.round(ok[0].score*100)+'%.'}
      else head.textContent='Готово: ни одна модель не прочитала текст.'}})}
  catch(e){if(e.name!=='AbortError')head.textContent='Не получилось: '+e.message}
  finally{xc=null;lab.textContent='Эксперимент: все Live-модели'}};
})();
