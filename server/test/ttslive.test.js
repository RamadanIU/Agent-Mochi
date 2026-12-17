/* Озвучка через Gemini Live (эксперимент): фальшивый Google Live API. Модели ведут себя по-разному, как настоящие могут:
   2.5 Flash Native Audio читает дословно; 3.8 Live в первый раз отвечает на вопрос вместо чтения (строгая проверка
   должна прочитать заново в новой сессии); 3.8 Live Extended Thinking не принимает настройку размышления (повтор без неё);
   Live 1 у ключа нет. Звук — PCM base64 в serverContent.modelTurn.parts[].inlineData, расшифровка — outputTranscription */
import { test, after, before } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { startPersonalComputer, registered } from './helpers.js';
import { acceptWs } from '../lib/ws.js';
import * as TL from '../lib/ttslive.js';

const KEY = 'AIza' + 'Sy' + 't1t2s3l4v5'.repeat(3) + 'tts';
let m, g, base, sessions = [];
const PREFIX = 'Прочитай вслух дословно, ничего не добавляя и не отвечая:\n\n';
const pcmOf = t => Buffer.from(t.split('').flatMap(ch => [ch.charCodeAt(0) & 255, 0]));

before(async () => {
  g = http.createServer((q, s) => {
    if (q.url.startsWith('/v1beta/models')) {
      s.writeHead(200, { 'content-type': 'application/json' });
      return s.end(JSON.stringify({ models: [
        { name: 'models/gemini-2.5-flash-native-audio-preview-12-2025', supportedGenerationMethods: ['bidiGenerateContent'] },
        { name: 'models/gemini-3.8-live', supportedGenerationMethods: ['bidiGenerateContent'] },
        { name: 'models/gemini-5-live-preview', displayName: 'Gemini 5 Live Preview', supportedGenerationMethods: ['bidiGenerateContent'] },
        { name: 'models/gemini-transcribe-live-1', supportedGenerationMethods: ['bidiGenerateContent'] },
        { name: 'models/gemini-4-hydrogen', supportedGenerationMethods: ['generateContent'] },
      ] }));
    }
    s.writeHead(404); s.end();
  });
  g.on('upgrade', (req, socket, head) => {
    const ws = acceptWs(req, socket, head), S = { setup: null, turns: [] };
    sessions.push(S);
    const send = o => ws.send(Buffer.from(JSON.stringify(o)));
    ws.on('message', d => {
      const j = JSON.parse(String(d));
      if (j.setup) {
        S.setup = j.setup;
        const id = j.setup.model.replace('models/', '');
        if (id === 'gemini-live-1') return ws.close(1008, 'models/gemini-live-1 is not found for API version v1beta, or is not supported for bidiGenerateContent.');
        if (id === 'gemini-3.8-live-extended-thinking' && j.setup.generationConfig.thinkingConfig) return ws.close(1007, 'Invalid JSON payload received. Unknown name "thinkingLevel" at \'setup.generation_config.thinking_config\'.');
        return send({ setupComplete: {} });
      }
      const text = j.clientContent?.turns?.[0]?.parts?.[0]?.text;
      if (text == null) return;
      S.turns.push(text);
      const id = S.setup.model.replace('models/', ''), body = text.startsWith(PREFIX) ? text.slice(PREFIX.length) : text;
      /* 3.8 Live в первой сессии каждого прогона «отвечает» на текст */
      const said = id === 'gemini-3.8-live' && sessions.filter(x => x.setup?.model === S.setup.model).length % 2 === 1 ? 'Конечно! Зонт брать не нужно, на улице сухо.' : body;
      const audio = pcmOf(said).toString('base64');
      send({ serverContent: { modelTurn: { parts: [{ inlineData: { mimeType: 'audio/pcm;rate=24000', data: audio.slice(0, 8) } }] } } });
      send({ serverContent: { outputTranscription: { text: said.slice(0, 5) } } });
      send({ serverContent: { modelTurn: { parts: [{ inlineData: { mimeType: 'audio/pcm;rate=24000', data: audio.slice(8) } }] }, outputTranscription: { text: said.slice(5) } } });
      send({ serverContent: { turnComplete: true } });
    });
  });
  await new Promise(ok => g.listen(0, '127.0.0.1', ok));
  base = 'http://127.0.0.1:' + g.address().port + '/v1beta';
  process.env.PERSONALCOMPUTER_GEMINI_URL = base;
  m = await startPersonalComputer({ PERSONALCOMPUTER_GEMINI_URL: base });
});
after(async () => { await m?.stop(); g?.close(); });

/* поток событий (data: {...}) целиком */
async function events(c, p, body) {
  const r = await c(p, { method: 'POST', body: JSON.stringify(body) });
  assert.equal(r.status, 200);
  assert.match(r.headers.get('content-type'), /event-stream/);
  return (await r.text()).split('\n\n').filter(l => l.startsWith('data: ')).map(l => JSON.parse(l.slice(6)));
}

test('сверка прочитанного, куски, подача текста', () => {
  assert.equal(TL.score('Привет! Как дела?', 'привет как дела'), 1);
  assert.equal(TL.score('Ёлка зелёная.', 'Елка зеленая'), 1);
  assert.ok(TL.score('Как ты думаешь, стоит ли брать зонт?', 'Конечно! Зонт брать не нужно.') < 0.5);
  assert.equal(TL.score('текст', null), null);
  const p = TL.pieces('Первое предложение. ' + 'Второе предложение подлиннее. '.repeat(30));
  assert.ok(p[0].length <= 160 && p.every(x => x.length <= 460), JSON.stringify(p.map(x => x.length)));
  assert.equal(p.join(' ').replace(/\s+/g, ' '), ('Первое предложение. ' + 'Второе предложение подлиннее. '.repeat(30)).trim());
  assert.equal(TL.wrapText('А', 'plain'), 'А');
  assert.ok(TL.wrapText('А', 'ask').endsWith('\n\nА'));
  assert.match(TL.sysText('весело'), /word for word[\s\S]*Voice style: весело\./);
  const o = TL.cleanOpts({ voice: 'Evil', wrap: 'x', model: 'drop table' });
  assert.deepEqual([o.voice, o.wrap, o.model, o.strict], [TL.DEF_VOICE, 'plain', TL.DEF_MODEL, true]);
});

test('нет ключа Gemini — ошибка nokey, текст целиком остаётся браузеру', async () => {
  const c = await registered(m, 'tts1');
  const ev = await events(c, '/api/tts', { text: 'Привет. Как дела?' });
  assert.equal(ev[0].t, 'error'); assert.equal(ev[0].code, 'nokey'); assert.equal(ev[0].rest, 'Привет. Как дела?');
});

test('2.5 Flash Native Audio: настройки сессии, звук по кускам, расшифровка сверена', async () => {
  const c = await registered(m, 'tts2');
  assert.equal((await c.json('/api/settings', { base, key: KEY, model: 'gemini-4-hydrogen' }, 'PUT')).status, 200);
  const n0 = sessions.length;
  const ev = await events(c, '/api/tts', { text: 'Привет! Я Personal Computer. Как ты думаешь, стоит ли брать зонт?', voice: 'Puck', style: 'бодро', strict: true });
  const S = sessions[n0];
  assert.equal(sessions.length, n0 + 1, 'одна сессия на весь текст');
  assert.equal(S.setup.model, 'models/gemini-2.5-flash-native-audio-preview-12-2025');
  assert.deepEqual(S.setup.generationConfig, { responseModalities: ['AUDIO'], speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: 'Puck' } } }, thinkingConfig: { thinkingBudget: 0 } });
  assert.deepEqual(S.setup.outputAudioTranscription, {});
  assert.match(S.setup.systemInstruction.parts[0].text, /speech synthesizer[\s\S]*Voice style: бодро\./);
  assert.deepEqual(S.turns, ['Привет! Я Personal Computer. Как ты думаешь, стоит ли брать зонт?']);
  const parts = ev.filter(e => e.t === 'part'), audio = Buffer.concat(ev.filter(e => e.t === 'a').map(e => Buffer.from(e.d, 'base64')));
  assert.equal(parts.length, 1); assert.equal(parts[0].score, 1); assert.equal(parts[0].tries, 1);
  assert.deepEqual(audio, pcmOf(S.turns[0]));
  assert.ok(ev.filter(e => e.t === 'a').every(e => e.r === 24000));
  assert.equal(ev.at(-1).t, 'done');
});

test('строгая проверка: модель ответила вместо чтения — читает заново в новой сессии, неудачный звук не уходит', async () => {
  const c = await registered(m, 'tts3');
  assert.equal((await c.json('/api/settings', { base, key: KEY, model: 'gemini-4-hydrogen' }, 'PUT')).status, 200);
  const n0 = sessions.length;
  const t = 'Как ты думаешь, стоит ли брать зонт?';
  const ev = await events(c, '/api/tts', { text: t, model: 'gemini-3.8-live', wrap: 'ask', strict: true });
  assert.equal(sessions.length, n0 + 2);
  assert.equal(sessions[n0].turns[0], PREFIX + t, 'подача «прочитай дословно»');
  assert.equal(sessions[n0].setup.generationConfig.thinkingConfig, undefined, '3.8 Live — без настройки размышления');
  const part = ev.find(e => e.t === 'part');
  assert.deepEqual([part.score, part.tries], [1, 2]);
  assert.deepEqual(Buffer.concat(ev.filter(e => e.t === 'a').map(e => Buffer.from(e.d, 'base64'))), pcmOf(t));
  /* без строгой проверки — звук сразу, как есть, и честная оценка */
  const ev2 = await events(c, '/api/tts', { text: t, model: 'gemini-3.8-live', strict: false });
  const p2 = ev2.find(e => e.t === 'part');
  assert.ok(p2.score < 0.5 && p2.tries === 1);
});

test('список Live-моделей: известные и новые из models.list, без распознавания и текстовых', async () => {
  const c = await registered(m, 'tts4');
  let r = await c.json('/api/tts/models', undefined, 'GET');
  assert.equal(r.j.key, false); assert.equal(r.j.list.length, TL.MODELS.length);
  assert.equal((await c.json('/api/settings', { base, key: KEY, model: 'gemini-4-hydrogen' }, 'PUT')).status, 200);
  r = await c.json('/api/tts/models', undefined, 'GET');
  const ids = r.j.list.map(x => x.id);
  assert.ok(ids.includes('gemini-5-live-preview') && !ids.includes('gemini-transcribe-live-1') && !ids.includes('gemini-4-hydrogen'));
  assert.equal(r.j.list.find(x => x.id === 'gemini-3.8-live').listed, true);
  assert.equal(r.j.list.find(x => x.id === 'gemini-live-1').listed, false);
  assert.equal(r.j.voices.Leda, 'юный');
});

test('эксперимент: все модели × два способа подачи, оценка, звук, ошибки', async () => {
  const c = await registered(m, 'tts5');
  assert.equal((await c.json('/api/settings', { base, key: KEY, model: 'gemini-4-hydrogen' }, 'PUT')).status, 200);
  const ev = await events(c, '/api/tts/test', { voice: 'Kore' });
  assert.equal(ev[0].t, 'start'); assert.equal(ev[0].runs, TL.MODELS.length * 2); assert.equal(ev[0].text, TL.TEST_TEXT);
  const res = ev.filter(e => e.t === 'res');
  assert.equal(res.length, TL.MODELS.length * 2);
  const of = (id, w) => res.find(r => r.model === id && r.wrap === w);
  const a = of('gemini-2.5-flash-native-audio-preview-12-2025', 'plain');
  assert.ok(a.ok); assert.equal(a.score, 1); assert.equal(a.heard, TL.TEST_TEXT);
  assert.deepEqual(Buffer.from(a.audio, 'base64'), pcmOf(TL.TEST_TEXT));
  assert.ok(a.sec >= 0 && a.r === 24000 && a.firstMs >= 0 && a.openMs >= 0);
  assert.ok(of('gemini-3.8-live-extended-thinking', 'ask').ok, 'без настройки размышления — получилось: ' + JSON.stringify(res.map(r => [r.model, r.wrap, r.ok, r.score, r.err])));
  const l1 = of('gemini-live-1', 'plain');
  assert.equal(l1.ok, false); assert.equal(l1.code, 'model'); assert.match(l1.err, /недоступна/);
  assert.equal(ev.at(-1).t, 'done');
});
