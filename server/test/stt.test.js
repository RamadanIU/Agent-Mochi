/* Голосовой ввод через Gemini Live: браузер ↔ /api/stt ↔ фальшивый Google Live API (WebSocket BidiGenerateContent).
   Фальшивый Google, как настоящий, шлёт JSON двоичными сообщениями, ждёт setup первым сообщением, отвечает setupComplete,
   а ошибку ключа или лимита сообщает закрытием соединения с причиной */
import { test, after, before } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { startPersonalComputer, registered, sleep } from './helpers.js';
import { acceptWs, connectWs } from '../lib/ws.js';
import * as STT from '../lib/stt.js';

const KEY = 'AIza' + 'Sy' + 'v1o2i3c4e5'.repeat(3) + 'stt', KEY2 = 'AIza' + 'Sy' + 'q9u8o7t6a5'.repeat(3) + 'st2';
let m, g, base, conns = [], behave = null;

before(async () => {
  g = http.createServer((q, s) => { s.writeHead(404); s.end(); });
  g.on('upgrade', (req, socket, head) => {
    const u = new URL(req.url, 'http://x');
    assert.equal(u.pathname, '/ws/google.ai.generativelanguage.v1beta.GenerativeService.BidiGenerateContent');
    const key = u.searchParams.get('key');
    if (key !== KEY && key !== KEY2) { socket.end('HTTP/1.1 400 Bad Request\r\ncontent-type: application/json\r\n\r\n{"error":{"code":400,"message":"API key not valid. Please pass a valid API key.","status":"INVALID_ARGUMENT"}}'); return; }
    const ws = acceptWs(req, socket, head), c = { key, ws, setup: null, audio: [], end: 0 };
    conns.push(c);
    const send = o => ws.send(Buffer.from(JSON.stringify(o)));
    ws.on('message', d => {
      const j = JSON.parse(String(d));
      if (j.setup) { c.setup = j.setup; return behave(c, 'setup', send); }
      if (j.realtimeInput?.audio) { c.audio.push(j.realtimeInput.audio); return behave(c, 'audio', send); }
      if (j.realtimeInput?.audioStreamEnd) { c.end++; return behave(c, 'end', send); }
    });
  });
  await new Promise(ok => g.listen(0, '127.0.0.1', ok));
  base = 'http://127.0.0.1:' + g.address().port + '/v1beta';
  process.env.PERSONALCOMPUTER_GEMINI_URL = base;
  m = await startPersonalComputer({ PERSONALCOMPUTER_GEMINI_URL: base });
});
after(async () => { await m?.stop(); g?.close(); });

/* «браузер»: WebSocket к /api/stt с cookie и Origin */
async function open(c, start) {
  const ws = await connectWs(m.base.replace('http', 'ws') + '/api/stt', { headers: { Cookie: c.cookie(), Origin: m.base } });
  const got = [];
  ws.on('message', d => got.push(JSON.parse(d)));
  const wait = async (f, ms = 5000) => { for (let t = Date.now(); Date.now() - t < ms; await sleep(20)) { const x = got.find(f); if (x) return x; } throw new Error('не дождался: ' + JSON.stringify(got)); };
  if (start) ws.sendJSON({ t: 'start', ...start });
  return { ws, got, wait, pcm: (n = 3200, v = 7) => ws.send(Buffer.alloc(n, v)) };
}
const tx = (sc) => ({ serverContent: sc });

test('словарь и настройки: встроенные слова, свои — первыми, без повторов; ключи Gemini из всех провайдеров Google', () => {
  const o = STT.cleanOpts({ mode: 'x', lang: 'ru-RU; drop', vocab: ['  Мочи  тест ', 'gemini', 'X'.repeat(200)], model: 'evil' });
  assert.equal(o.mode, 'smart'); assert.equal(o.lang, ''); assert.equal(o.model, STT.DEF_MODEL);
  assert.equal(o.vocab[0], 'Мочи тест'); assert.equal(o.vocab[1], 'gemini'); assert.equal(o.vocab[2].length, 80);
  assert.ok(!o.vocab.includes('Gemini'), 'повтор без учёта регистра не добавляется');
  assert.ok(o.vocab.includes('Personal Computer') && o.vocab.includes('иншаАллах'));
  assert.equal(STT.cleanOpts({ lang: 'en-US', mode: 'verbatim' }).lang, 'en-US');
  assert.equal(STT.classify('You exceeded your current quota'), 'quota');
  assert.equal(STT.classify('API key not valid'), 'key');
  assert.equal(STT.classify('models/x is not found for API version v1beta'), 'model');
  assert.equal(STT.classify('User location is not supported for the API use.'), 'region');
  const S = { base: 'https://api.openai.com/v1', key: 'sk-x', provs: { [base]: { key: KEY, keys2: [KEY2, KEY] }, 'https://api.openai.com/v1': { key: 'sk-x' } } };
  assert.deepEqual(STT.geminiKeys(S), [KEY, KEY2]);
});

test('без входа и с чужого сайта — отказ', async () => {
  await assert.rejects(connectWs(m.base.replace('http', 'ws') + '/api/stt', { headers: { Origin: m.base } }), e => e.status === 403);
  const c = await registered(m, 'stt0');
  await assert.rejects(connectWs(m.base.replace('http', 'ws') + '/api/stt', { headers: { Cookie: c.cookie(), Origin: 'https://evil.example' } }), e => e.status === 403);
});

test('нет ключа Gemini — понятная ошибка nokey (браузер переключится на своё распознавание)', async () => {
  const c = await registered(m, 'stt1');
  const s = await open(c, { source: '' });
  const e = await s.wait(x => x.t === 'error');
  assert.equal(e.code, 'nokey'); assert.match(e.msg, /Gemini API/);
  await s.wait(x => x.t === 'done');
});

test('умный режим: текст поля уходит на правку голосом, звук — PCM 16 кГц, в ответ — весь исправленный текст', async () => {
  const c = await registered(m, 'stt2');
  assert.equal((await c.json('/api/settings', { base, key: KEY, model: 'gemini-4-hydrogen' }, 'PUT')).status, 200);
  behave = (gc, ev, send) => {
    if (ev === 'setup') send({ setupComplete: {} });
    if (ev === 'audio' && gc.audio.length === 2) send(tx({ interimInputTranscription: { text: 'замени вторник на среду' } }));
    if (ev === 'audio' && gc.audio.length === 3) send(tx({ inputTranscription: { text: 'Встреча в среду в 15:00.', languageCode: 'ru' } }));
    if (ev === 'end') send(tx({ turnComplete: true }));
  };
  const s = await open(c, { mode: 'smart', source: 'Встреча во вторник в 15:00.', vocab: ['Мочи'], lang: '' });
  s.pcm(3200, 1); /* звук до готовности Google — не теряется */
  const r = await s.wait(x => x.t === 'ready');
  assert.equal(r.model, 'gemini-transcribe-live-1');
  s.pcm(3200, 2); s.pcm(3201, 3);
  const it = await s.wait(x => x.t === 'interim');
  assert.equal(it.text, 'замени вторник на среду');
  const f = await s.wait(x => x.t === 'final');
  assert.deepEqual([f.doc, f.lang], ['Встреча в среду в 15:00.', 'ru']);
  s.ws.sendJSON({ t: 'stop' });
  await s.wait(x => x.t === 'done');
  const gc = conns.at(-1);
  assert.equal(gc.key, KEY);
  assert.equal(gc.setup.model, 'models/gemini-transcribe-live-1');
  assert.deepEqual(gc.setup.generationConfig, { responseModalities: ['TEXT'] });
  const it2 = gc.setup.inputAudioTranscription;
  assert.equal(it2.mode, 'SMART'); assert.equal(it2.sourceText, 'Встреча во вторник в 15:00.');
  assert.equal(it2.languageCodes, undefined, 'автоопределение — без languageCodes');
  assert.equal(it2.customVocabulary[0], 'Мочи'); assert.ok(it2.customVocabulary.includes('Personal Computer'));
  assert.equal(gc.audio.length, 3); assert.equal(gc.audio[0].mimeType, 'audio/pcm;rate=16000');
  assert.deepEqual(Buffer.from(gc.audio[0].data, 'base64'), Buffer.alloc(3200, 1));
  assert.equal(Buffer.from(gc.audio[2].data, 'base64').length, 3200, 'нечётный байт отрезан');
  assert.equal(gc.end, 1);
});

test('лимит на первом ключе — запасной ключ; правка руками и goAway — новая сессия с готовым текстом', async () => {
  const c = await registered(m, 'stt3');
  assert.equal((await c.json('/api/settings', { base, key: KEY, model: 'gemini-4-hydrogen', gmKeys: [KEY2] }, 'PUT')).status, 200);
  let n = 0;
  behave = (gc, ev, send) => {
    if (ev === 'setup') {
      if (gc.key === KEY) return gc.ws.close(1011, 'You exceeded your current quota, please check your plan and billing details.');
      n++;
      send({ setupComplete: {} });
      if (n === 1) setTimeout(() => send(tx({ inputTranscription: { text: 'Привет, мир.' } })), 30);
      if (n === 2) setTimeout(() => { send(tx({ inputTranscription: { text: 'Привет, дорогой мир!' } })); setTimeout(() => send({ goAway: { timeLeft: '1s' } }), 30); }, 30);
    }
  };
  const s = await open(c, { mode: 'smart', source: '', lang: 'ru-RU' });
  await s.wait(x => x.t === 'final' && x.doc === 'Привет, мир.');
  assert.equal(conns.at(-1).key, KEY2);
  assert.deepEqual(conns.at(-1).setup.inputAudioTranscription.languageCodes, ['ru-RU']);
  assert.equal(conns.at(-1).setup.inputAudioTranscription.sourceText, undefined, 'пустое поле — без sourceText');
  /* поправили поле руками */
  s.ws.sendJSON({ t: 'source', text: 'Привет, мир!' });
  await s.wait(x => x.t === 'final' && x.doc === 'Привет, дорогой мир!');
  assert.equal(conns.at(-1).setup.inputAudioTranscription.sourceText, 'Привет, мир!');
  /* goAway — переподключились, продолжая с готового текста */
  for (let i = 0; i < 100 && n < 3; i++) await sleep(20);
  assert.equal(n, 3);
  assert.equal(conns.at(-1).setup.inputAudioTranscription.sourceText, 'Привет, дорогой мир!');
  s.ws.sendJSON({ t: 'cancel' });
  await s.wait(x => x.t === 'done');
});

test('дословный режим — фразы дописываются; длинный текст поля Google не отдаём, новое — в конец; плохая модель — запасная', async () => {
  const c = await registered(m, 'stt4');
  assert.equal((await c.json('/api/settings', { base, key: KEY, model: 'gemini-4-hydrogen' }, 'PUT')).status, 200);
  behave = (gc, ev, send) => {
    if (ev !== 'setup') return;
    if (gc.setup.model === 'models/gemini-transcribe-live-1') return gc.ws.close(1008, 'models/gemini-transcribe-live-1 is not found for API version v1beta, or is not supported for bidiGenerateContent.');
    send({ setupComplete: {} });
    setTimeout(() => { send(tx({ inputTranscription: { text: 'как дела' } })); send(tx({ inputTranscription: { text: ' у тебя' } })); }, 20);
  };
  let s = await open(c, { mode: 'verbatim', source: 'Привет', model: 'gemini-transcribe-live-1' });
  await s.wait(x => x.t === 'final' && x.doc === 'Привет как дела у тебя');
  assert.equal(conns.at(-1).setup.model, 'models/gemini-3.5-transcribe-live');
  assert.equal(conns.at(-1).setup.inputAudioTranscription.mode, 'VERBATIM');
  assert.equal(conns.at(-1).setup.inputAudioTranscription.sourceText, undefined);
  s.ws.sendJSON({ t: 'cancel' });
  const long = 'а'.repeat(20000);
  behave = (gc, ev, send) => { if (ev === 'setup') { send({ setupComplete: {} }); setTimeout(() => send(tx({ inputTranscription: { text: 'Конец.' } })), 20); } };
  s = await open(c, { mode: 'smart', source: long, model: 'gemini-3.5-transcribe-live' });
  const f = await s.wait(x => x.t === 'final');
  assert.equal(f.doc, long + ' Конец.');
  assert.equal(conns.at(-1).setup.inputAudioTranscription.sourceText, undefined, 'больше 24 КБ — не на правку');
  s.ws.sendJSON({ t: 'cancel' });
});

test('плохой ключ — понятная ошибка', async () => {
  const c = await registered(m, 'stt5');
  assert.equal((await c.json('/api/settings', { base, key: 'AIza' + 'Sy' + '0'.repeat(33), model: 'gemini-4-hydrogen' }, 'PUT')).status, 200);
  const s = await open(c, { source: '' });
  const e = await s.wait(x => x.t === 'error');
  assert.equal(e.code, 'key'); assert.match(e.msg, /не принял ключ/);
});
