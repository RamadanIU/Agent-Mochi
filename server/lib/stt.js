/* Голосовой ввод через Gemini Live (модель gemini-transcribe-live-1): браузер шлёт сюда по WebSocket (/api/stt) звук
   микрофона — PCM 16 кГц, 16 бит, моно, кусками по ~100 мс, — а сервер пересылает его в Google Live API и возвращает текст.
   Ключ Gemini остаётся на сервере (берётся из настроек → Модель → «Google (Gemini API)», с запасными ключами),
   и запрос идёт через прокси из настроек (как запросы модели) — там, где Google не пускает напрямую.

   Протокол с браузером (JSON-строки; звук — двоичными сообщениями):
     → {t:'start', mode:'smart'|'verbatim', source, lang, vocab:[…], model}   первое сообщение
     → {t:'source', text}   пользователь поправил поле руками — дальше правим голосом уже этот текст
     → {t:'stop'}           договорил: дописать последнее и закончить;  → {t:'cancel'} — бросить сразу
     ← {t:'ready', model}   Google готов слушать
     ← {t:'interim', text}  то, что говорится сейчас (черновик, меняется)
     ← {t:'final', text, doc, lang}  фраза закончена: doc — весь текст поля целиком
     ← {t:'error', code, msg}  ← {t:'done'}

   Режим SMART (умный): Google сам ставит знаки препинания и заглавные, убирает «э-э», а ещё понимает команды правки
   («замени вторник на среду», «удали последнее предложение»): текст поля уходит ему как sourceText, и в ответ
   (inputTranscription) приходит ВЕСЬ исправленный текст — им поле заменяется. Черновик (interimInputTranscription) —
   это сказанное дословно, его только показываем после текста. Очень длинный текст (больше SRC_MAX) Google не отдаём:
   с ним он может обрезать ответ — тогда новое просто дописывается в конец.
   Режим VERBATIM (дословный): каждая законченная фраза дописывается в конец.
   Сессия Live живёт до 10 минут (и Google может попросить переподключиться — goAway): переподключаемся сами,
   продолжая с уже готового текста. */
import { acceptWs, connectWs } from './ws.js';
import * as GM from './gemini.js';
import * as PX from './proxy.js';

export const STT_PATH = '/api/stt';
export const MODELS = ['gemini-transcribe-live-1', 'gemini-3.5-transcribe-live'];
export const DEF_MODEL = MODELS[0];
const SRC_MAX = 24 * 1024;          /* байт текста, который отдаём на правку голосом */
const VOCAB_MAX = 1000, TERM_MAX = 80;
const QUEUE_MAX = 16000 * 2 * 20;   /* звук до готовности Google — не больше 20 секунд */
const PER_USER = 2;
const IDLE_MS = 30000;              /* браузер не шлёт звук 30 секунд — закрываемся */
const STOP_MS = 7000;               /* после «стоп» ждём последнюю фразу не дольше */

/* Встроенный словарь: то, что распознаётся хуже всего — названия (латиницей), термины и арабские слова.
   Свои слова пользователь дописывает в настройках; вместе — не больше 1000 */
export const VOCAB = [
  'Personal Computer', 'Mochi', 'Agent Mochi',
  'Gemini', 'Gemini Live', 'Google AI Studio', 'Claude', 'Claude Code', 'Anthropic', 'ChatGPT', 'OpenAI', 'Qwen', 'DeepSeek', 'Kiro',
  'Antigravity', 'OpenCode', 'OpenRouter', 'TokenRouter', 'Ollama', 'LM Studio', 'Z Code', 'GLM', 'NVIDIA', 'Gemma', 'Llama', 'Mistral',
  'Telegram', 'GitHub', 'Linux', 'Ubuntu', 'Debian', 'Docker', 'Caddy', 'Xray', 'VLESS', 'VMess', 'Trojan', 'Shadowsocks', 'Hysteria',
  'ttyd', 'tmux', 'Node.js', 'npm', 'Python', 'JavaScript', 'TypeScript', 'HTML', 'CSS', 'JSON', 'API', 'MCP', 'SSH', 'sudo', 'root',
  'systemd', 'nginx', 'PDF', 'MP4', 'TTS', 'Wi-Fi', 'VPN', 'URL',
  'Islamic Universities',
  'Аллах', 'Коран', 'сура', 'аят', 'хадис', 'сунна', 'шариат', 'фикх', 'акыда', 'намаз', 'дуа', 'зикр', 'ураза', 'закят', 'хадж', 'умра',
  'Рамадан', 'ифтар', 'сухур', 'мечеть', 'имам', 'халяль', 'харам', 'макрух', 'иншаАллах', 'машаАллах', 'альхамдулиллях', 'СубханАллах',
  'бисмиллях', 'Аллаху акбар', 'ассаляму алейкум', 'ва алейкум ассалям', 'джазакаЛлаху хайран', 'Мекка', 'Медина', 'Кааба', 'сахаба',
];

const ACTIVE = new Map(); /* uid → число открытых сессий */
const join = (a, b) => { a = String(a || ''); b = String(b || '').trim(); return !a ? b : !b ? a : /\s$/.test(a) ? a + b : a + ' ' + b; };
const bytes = s => Buffer.byteLength(String(s || ''), 'utf8');

/* ключи Gemini из настроек: сначала текущего провайдера (если это Google), потом все сохранённые Google-провайдеры с запасными */
export function geminiKeys(S) {
  const out = [];
  if (GM.isGemini(S?.base)) out.push(S.key);
  for (const [b, p] of Object.entries(S?.provs || {})) if (GM.isGemini(b) && p) out.push(p.key, ...(Array.isArray(p.keys2) ? p.keys2 : []));
  const all = [...new Set(out.map(k => String(k || '').trim()).filter(Boolean))];
  /* ключи, которые Google недавно отверг, — в конец */
  return [...all.filter(k => !GM.keyBad(k)), ...all.filter(k => GM.keyBad(k))];
}

export function cleanOpts(o = {}) {
  const mode = o.mode === 'verbatim' ? 'verbatim' : 'smart';
  const lang = /^[a-z]{2,3}(-[A-Za-z0-9]{2,8}){0,2}$/.test(String(o.lang || '')) ? String(o.lang) : '';
  const model = MODELS.includes(o.model) ? o.model : DEF_MODEL;
  const seen = new Set(), vocab = [];
  for (const t of [...(Array.isArray(o.vocab) ? o.vocab : []), ...VOCAB]) {
    const s = String(t ?? '').replace(/\s+/g, ' ').trim().slice(0, TERM_MAX), k = s.toLowerCase();
    if (s && !seen.has(k)) { seen.add(k); vocab.push(s); }
    if (vocab.length >= VOCAB_MAX) break;
  }
  return { mode, lang, model, vocab, source: String(o.source ?? '').slice(0, 200000) };
}

/* ответ Google с ошибкой → что делать: другой ключ, другая модель или сказать человеку */
export function classify(text, status = 0) {
  const t = String(text || '');
  if (/location is not supported|user location|not available in your (country|region)|FAILED_PRECONDITION.*location/i.test(t)) return 'region';
  if (status === 429 || /RESOURCE_EXHAUSTED|quota|rate.?limit|too many requests/i.test(t)) return 'quota';
  if (/API.?key|API_KEY_INVALID|PERMISSION_DENIED|unauthenticated|UNAUTHENTICATED|SERVICE_DISABLED|has not been used|is disabled/i.test(t) || status === 401 || status === 403) return 'key';
  if (/not found|NOT_FOUND|is not supported for|unsupported model|unknown model|does not exist/i.test(t) || status === 404) return 'model';
  return 'other';
}
const HUMAN = {
  nokey: 'Нет ключа Gemini API — распознаю голос браузером. Для умного распознавания вставь ключ: настройки, вкладка «Модель», провайдер «Google (Gemini API)».',
  key: 'Google не принял ключ Gemini API (проверь его: настройки, вкладка «Модель», «Google (Gemini API)»).',
  quota: 'Лимит Gemini на распознавание речи сейчас исчерпан — попробуй через минуту.',
  region: 'Google не пускает в Gemini из страны сервера — включи прокси: настройки, вкладка «Сервер», «Прокси».',
  model: 'Модель распознавания речи недоступна для этого ключа.',
  net: 'Не достучался до Google (Gemini Live)',
  other: 'Google не смог распознать речь',
};

export function wsUrl(key) {
  const b = new URL(GM.apiBase());
  return (b.protocol === 'http:' ? 'ws:' : 'wss:') + '//' + b.host + '/ws/google.ai.generativelanguage.v1beta.GenerativeService.BidiGenerateContent?key=' + encodeURIComponent(key);
}

class Session {
  constructor(c, u, keys) {
    this.c = c; this.u = u; this.keys = keys;
    this.g = null; this.ready = false; this.gen = 0; this.q = []; this.qLen = 0;
    this.opts = null; this.prefix = ''; this.doc = ''; this.stopping = false; this.over = false;
    this.ki = 0; this.mi = 0; this.drops = 0; this.lastAudio = Date.now();
    this.idle = setInterval(() => { if (Date.now() - this.lastAudio > IDLE_MS) this.finish(); }, 5000);
    this.idle.unref?.();
    c.on('message', (d, bin) => this.onClient(d, bin));
    c.on('close', () => this.finish(true));
  }
  say(o) { if (this.c.readyState === 1) this.c.sendJSON(o); }
  fail(code, extra = '') { this.say({ t: 'error', code, msg: HUMAN[code] + (extra ? ' (' + extra + ')' : '') }); this.finish(); }

  onClient(d, bin) {
    if (this.over) return;
    if (bin) {
      if (!this.opts || d.length < 2) return;
      this.lastAudio = Date.now();
      const pcm = d.length & 1 ? d.subarray(0, d.length - 1) : d;
      if (this.ready) return this.audio(pcm);
      this.q.push(pcm); this.qLen += pcm.length;
      while (this.qLen > QUEUE_MAX) this.qLen -= this.q.shift().length;
      return;
    }
    let m; try { m = JSON.parse(d); } catch { return; }
    if (m?.t === 'start' && !this.opts) {
      this.opts = cleanOpts(m);
      this.setDoc(this.opts.source);
      if (!this.keys.length) return this.fail('nokey');
      this.connect();
    } else if (m?.t === 'source' && this.opts) {
      /* поле поправили руками: Google должен править уже новый текст — новая сессия с ним */
      this.setDoc(String(m.text ?? '').slice(0, 200000));
      if (!this.stopping) this.connect();
    } else if (m?.t === 'stop') {
      if (this.stopping) return;
      this.stopping = true;
      if (this.ready) this.g.sendJSON({ realtimeInput: { audioStreamEnd: true } });
      this.stopT = setTimeout(() => this.finish(), STOP_MS);
    } else if (m?.t === 'cancel') this.finish();
  }
  /* текст поля: короткий — Google правит его целиком; длинный — остаётся как есть, новое дописывается в конец */
  setDoc(t) {
    this.doc = t;
    const smart = this.opts.mode === 'smart';
    if (smart && bytes(t) <= SRC_MAX) this.prefix = '';
    else this.prefix = t;
  }
  audio(pcm) { this.g?.sendJSON({ realtimeInput: { audio: { data: pcm.toString('base64'), mimeType: 'audio/pcm;rate=16000' } } }); }

  async connect() {
    const gen = ++this.gen;
    this.ready = false;
    if (this.g) { const o = this.g; this.g = null; try { o.close(1000, 'restart'); } catch {} }
    const key = this.keys[this.ki], model = MODELS.includes(this.opts.model) ? [this.opts.model, ...MODELS.filter(x => x !== this.opts.model)][this.mi] : MODELS[this.mi];
    const url = wsUrl(key);
    let g;
    try {
      const px = await PX.via(url, 'model');
      g = await connectWs(url, { px });
    } catch (e) {
      if (gen !== this.gen || this.over) return;
      if (e.status) return this.retry(classify(e.body, e.status), 'HTTP ' + e.status);
      return this.fail('net', e.code || e.message);
    }
    if (gen !== this.gen || this.over) { g.close(1000); return; }
    this.g = g;
    const smart = this.opts.mode === 'smart', src = this.prefix ? '' : this.doc;
    g.sendJSON({ setup: { model: 'models/' + model, generationConfig: { responseModalities: ['TEXT'] },
      inputAudioTranscription: { mode: smart ? 'SMART' : 'VERBATIM',
        ...(this.opts.lang ? { languageCodes: [this.opts.lang] } : {}),
        ...(this.opts.vocab.length ? { customVocabulary: this.opts.vocab } : {}),
        ...(smart && src.trim() ? { sourceText: src } : {}) } } });
    g.on('message', d => { if (gen === this.gen) this.onGoogle(d, model); });
    g.on('close', (code, reason) => {
      if (gen !== this.gen || this.over) return;
      if (!this.ready) return this.retry(classify(reason), reason || 'код ' + code);
      if (this.stopping) return this.finish();
      /* сессия кончилась (10 минут) или оборвалась — продолжаем в новой, с уже готовым текстом */
      if (++this.drops > 5) return this.fail('other', 'связь всё время рвётся');
      this.setDoc(this.doc);
      this.connect();
    });
  }
  /* не вышло подключиться: следующий ключ (лимит, плохой ключ) или следующая модель (нет такой) */
  retry(kind, detail) {
    if ((kind === 'quota' || kind === 'key') && this.ki + 1 < this.keys.length) { this.ki++; return this.connect(); }
    if (kind === 'model' && this.mi + 1 < MODELS.length) { this.mi++; return this.connect(); }
    this.fail(kind === 'other' ? 'other' : kind, String(detail || '').slice(0, 200));
  }
  onGoogle(d, model) {
    let j; try { j = JSON.parse(Buffer.isBuffer(d) ? d.toString('utf8') : d); } catch { return; }
    if (j.setupComplete) {
      this.ready = true; this.drops = 0;
      this.say({ t: 'ready', model });
      for (const p of this.q) this.audio(p);
      this.q = []; this.qLen = 0;
      if (this.stopping) this.g.sendJSON({ realtimeInput: { audioStreamEnd: true } });
      return;
    }
    if (j.goAway) { if (!this.stopping) { this.setDoc(this.doc); this.connect(); } return; }
    if (j.error) return this.retry(classify(j.error.message || JSON.stringify(j.error), j.error.code), j.error.message);
    const sc = j.serverContent || j.server_content;
    if (!sc) return;
    const it = sc.interimInputTranscription || sc.interim_input_transcription;
    if (it) this.say({ t: 'interim', text: String(it.text || '') });
    const ft = sc.inputTranscription || sc.input_transcription;
    if (ft) {
      const text = String(ft.text ?? '');
      /* SMART: весь текст целиком (поле заменяется), VERBATIM: только фраза — дописываем */
      this.doc = this.opts.mode === 'smart' ? join(this.prefix, text) : join(this.doc, text);
      this.say({ t: 'final', text, doc: this.doc, lang: ft.languageCode || ft.language_code || '' });
      if (this.stopping) { clearTimeout(this.stopT); this.stopT = setTimeout(() => this.finish(), 600); }
    }
    if ((sc.turnComplete || sc.generationComplete) && this.stopping) { clearTimeout(this.stopT); this.stopT = setTimeout(() => this.finish(), 300); }
  }
  finish(gone) {
    if (this.over) return;
    this.over = true; this.gen++;
    clearInterval(this.idle); clearTimeout(this.stopT);
    const n = (ACTIVE.get(this.u.id) || 1) - 1; if (n > 0) ACTIVE.set(this.u.id, n); else ACTIVE.delete(this.u.id);
    try { this.g?.close(1000); } catch {}
    if (!gone) { this.say({ t: 'done' }); this.c.close(1000); }
  }
}

/* запрос на /api/stt (сессия и Origin уже проверены) */
export function sttUpgrade(req, socket, head, u, settings) {
  if ((ACTIVE.get(u.id) || 0) >= PER_USER) { socket.end('HTTP/1.1 429 Too Many Requests\r\nConnection: close\r\n\r\n'); return; }
  const c = acceptWs(req, socket, head, { maxMsg: 1 << 20 });
  if (!c) return;
  ACTIVE.set(u.id, (ACTIVE.get(u.id) || 0) + 1);
  new Session(c, u, geminiKeys(settings()));
}
