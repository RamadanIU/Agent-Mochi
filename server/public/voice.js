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
window.sttUI=()=>{const b=$('#c-stt').value==='browser';$('#f-sttm').hidden=b;$('#f-vocab').hidden=b;$('#c-vocabh').hidden=b};
$('#c-stt').addEventListener('change',sttUI);
})();
