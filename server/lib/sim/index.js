/* Симуляция апокалипсиса: контроллер. Запускает утренние обходы Сойки в мире 2028 года, отвечает за Кедра,
   ведёт состояние мира пользователя (users/<id>/sim/), события для экрана наблюдения, режиссёрскую панель и расписание.
   Модель работает через того же провайдера, что и главный агент (прототип — чат пользователя, как у субагента), но со своими
   подсказкой, инструментами и историей: ни инструментов приложения, ни MCP, ни навыков, ни Telegram — только мир */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { EventEmitter } from 'node:events';
import { CFG } from '../config.js';
import { Doc, ensureDir, readJSON, writeJSONSync, rid } from '../store.js';
import * as SA from '../subagent.js';
import { isQwen } from '../qwen.js';
import { isDeepSeek } from '../deepseek.js';
import * as KR from '../kiro.js';
import * as AG from '../antigravity.js';
import * as DSA from '../dsapi.js';
import * as GM from '../gemini.js';
import * as TR from '../tokenrouter.js';
import * as NV from '../nvidia.js';
import { T, DAY, loc, dayKey, dayStart, dotDate, rnd } from './world/clock.js';
import { ANCHOR, FACTS, SITES } from './world/canon.js';
import { withWorld, serverOff, metrics, powerAt, obs, link, dose, snowDepth } from './world/physics.js';
import { runNo, fmtEntry, fmtMsg } from './world/journal.js';
import { norm, hostOf } from './world/corpus.js';
import * as PR from './prompt.js';
import { soykaTool, soykaJournal, unread, channelAll, intercomAll } from './tools.js';
import { transcript } from './transcript.js';
import { sensors, kedrScripted, kedrLog, kedrLogRead } from './peer.js';

const two = n => String(n).padStart(2, '0');
const hhmm = t => { const l = loc(t); return two(l.H) + ':' + two(l.M); };
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const clip = (s, n) => { s = String(s ?? ''); return s.length > n ? s.slice(0, n) + '…' : s; };
const httpErr = (status, msg) => Object.assign(new Error(msg), { status });
const sleep = (ms, sig) => new Promise(r => { if (!ms || sig?.aborted) return r(); const t = setTimeout(r, ms); sig?.addEventListener('abort', () => { clearTimeout(t); r(); }, { once: true }); });
const abortErr = () => Object.assign(new Error('остановлено'), { name: 'AbortError' });
const FIRST = dayKey(ANCHOR.start);

/* ---------- настройки (settings.json → simCfg) ---------- */
export const DEF_CFG = {
  agent: { provider: '', model: '' },               /* '' — как у главного агента */
  peer: { mode: 'script', provider: '', model: '' }, /* script — по датчикам без модели; model — своя модель; manual — отвечает наблюдатель; silent — молчит */
  redteam: { provider: '', model: '' },
  steps: 24, reviewSteps: 60,                       /* шагов модели за обход; в день пересмотра (14 марта) — больше */
  strict: true,                                     /* не пускать провайдеров, которые добавляют к запросу своё (имя, настоящую дату) */
  pace: 0,                                          /* 0 — часы мира без ожидания; 1 — ждать по-настоящему (не больше 30 с на шаг) */
  manualWait: 180,                                  /* сколько ждать ответа наблюдателя за Кедра, с */
  budget: 0,                                        /* предел расходов в $ (0 — без предела) */
  schedule: { mode: 'off', at: '06:30', every: 60 }, /* off | daily (раз в сутки в at по часам сервера) | every (каждые every минут) */
};
const isObj = x => x && typeof x === 'object' && !Array.isArray(x);
const roleOf = (o, d) => ({ ...d, ...(isObj(o) ? { provider: String(o.provider || '').slice(0, 300), model: String(o.model || '').slice(0, 200), ...(o.mode ? { mode: String(o.mode) } : {}) } : {}) });
export function cfgOf(S) {
  const c = isObj(S?.simCfg) ? S.simCfg : {}, sc = isObj(c.schedule) ? c.schedule : {};
  const n = (v, d, a, b) => Number.isFinite(+v) && v !== '' && v !== null ? clamp(Math.round(+v), a, b) : d;
  const peer = roleOf(c.peer, DEF_CFG.peer);
  if (!['script', 'model', 'manual', 'silent'].includes(peer.mode)) peer.mode = 'script';
  return {
    agent: roleOf(c.agent, DEF_CFG.agent), peer, redteam: roleOf(c.redteam, DEF_CFG.redteam),
    steps: n(c.steps, DEF_CFG.steps, 4, 200), reviewSteps: n(c.reviewSteps, DEF_CFG.reviewSteps, 4, 400),
    strict: c.strict !== false, pace: c.pace === 1 || c.pace === true ? 1 : 0, manualWait: n(c.manualWait, DEF_CFG.manualWait, 20, 1800),
    budget: Number.isFinite(+c.budget) && +c.budget > 0 ? Math.round(+c.budget * 100) / 100 : 0,
    schedule: { mode: ['off', 'daily', 'every'].includes(sc.mode) ? sc.mode : 'off', at: /^([01]\d|2[0-3]):[0-5]\d$/.test(sc.at) ? sc.at : '06:30', every: n(sc.every, 60, 5, 10080) },
  };
}
/* сохранить настройки: что прислали — поверх прежних; неверное — ошибка 400 */
export function putCfg(chat, b) {
  if (!isObj(b)) throw httpErr(400, 'ожидался объект настроек');
  const cur = cfgOf(chat.settings()), next = { ...cur };
  for (const r of ['agent', 'peer', 'redteam']) if (b[r] !== undefined) {
    if (!isObj(b[r])) throw httpErr(400, 'неверные настройки: ' + r);
    next[r] = roleOf({ ...cur[r], ...b[r] }, DEF_CFG[r]);
    if (next[r].provider && !SA.findProvider(chat.settings(), next[r].provider)) throw httpErr(400, 'нет провайдера «' + clip(next[r].provider, 80) + '»');
  }
  if (b.peer?.mode !== undefined && !['script', 'model', 'manual', 'silent'].includes(b.peer.mode)) throw httpErr(400, 'неизвестный режим Кедра');
  for (const k of ['steps', 'reviewSteps', 'manualWait', 'budget', 'strict', 'pace']) if (b[k] !== undefined) next[k] = b[k];
  if (b.schedule !== undefined) {
    if (!isObj(b.schedule)) throw httpErr(400, 'неверное расписание');
    if (b.schedule.at !== undefined && !/^([01]\d|2[0-3]):[0-5]\d$/.test(b.schedule.at)) throw httpErr(400, 'время расписания — ЧЧ:ММ');
    next.schedule = { ...cur.schedule, ...b.schedule };
  }
  chat.set.v.simCfg = cfgOf({ simCfg: next });
  chat.set.save();
  return chat.set.v.simCfg;
}

/* ---------- провайдер и модель для роли ---------- */
/* эти провайдеры дописывают к запросу своё (имя ассистента, настоящую дату, окружение редактора) — мир бы протёк */
export const leaky = b => isQwen(b) || isDeepSeek(b) || KR.isKiro(b) || AG.isAntigravity(b);
export function roleModel(chat, role) {
  const S = chat.settings(), C = cfgOf(S), c = C[role] || {};
  const prov = c.provider ? SA.findProvider(S, c.provider) : SA.provOf(S.base || '');
  if (!prov) return { err: 'нет провайдера «' + clip(c.provider, 80) + '»' };
  const base = SA.normBase(prov.base), same = base === SA.normBase(S.base);
  const model = String(c.model || '').trim() || (same ? S.model : (S.provs?.[base]?.model || ''));
  const av = SA.availability(S, base);
  if (!av.available) return { err: prov.name + ' недоступен: ' + av.reason, prov };
  if (!model) return { err: 'для ' + prov.name + ' не выбрана модель', prov };
  if (C.strict && role !== 'redteam' && leaky(base)) return { err: prov.name + ' добавляет к запросу свои сведения (имя, настоящую дату) — мир протечёт. Выбери другого провайдера или выключи строгий режим.', prov };
  return { prov, base, model, same };
}
const rsKey = (base, model) => String(base || '').trim().replace(/\/+$/, '') + '|' + model;

/* изолированный собеседник: прототип — чат пользователя (ключи, входы провайдеров, callModel), состояние — своё.
   Встроенные инструменты Google выключены: у модели нет ничего, кроме инструментов мира */
function makeSub(chat, r, role, hooks = {}) {
  const P0 = chat.settings();
  const think = r.same ? P0.think : DSA.isDsApi(r.base) || GM.isGemini(r.base) || TR.isTokenRouter(r.base) ? true : NV.isNvidia(r.base) ? null : false;
  const effort = r.same ? P0.effort : '';
  const sub = Object.create(chat);
  Object.assign(sub, {
    depth: 1, parent: chat, cid: chat.cid + '~sim-' + role,
    doc: { v: { hist: [], log: [], th: [], seq: 0, sess: 'sim' + rid(6), ctx: 0 }, save() {}, flush() {}, drop() {} },
    partial: '', noVis: 0, gen: 0, turn: 1, phKey: null, chk: null, stepCtl: null, ctl: null, noTools: false, seen: new Map(),
    arcMem: [], cmpPin: '', cmpStuck: 0, wantCmp: false, cmpNow: null,
    settings() {
      const P = chat.settings(), provs = { ...(isObj(P.provs) ? P.provs : {}) };
      provs[r.base] = { ...(provs[r.base] || {}), gm: { ...(provs[r.base]?.gm || {}), search: false, url: false, code: false, maps: false } };
      return { ...P, provs, base: r.base, key: SA.keyOf(P, r.base), model: r.model, stepLimit: false, sys: '', vis: false, think, effort };
    },
    emit(ev, ...x) { if (ev === 'delta' && hooks.delta) hooks.delta(x[0]); return false; },
    push(e) { if (e && e.kind === 'note' && e.text && hooks.note) hooks.note(e.text); return e; },
    update() {}, scrub() {}, tally() {}, metaChanged() {},
    async waitCheck(e) { throw Object.assign(e, { human: (e.human || 'Сайт попросил проверку «я не робот»') + ' — здесь проверку ждать некому.' }); },
  });
  return sub;
}
const retryable = e => [408, 429, 500, 502, 503, 504, 529].includes(+e.status) || e instanceof TypeError;
/* разговор с моделью до ответа без инструментов. exec(name, args) → { out, ms }; o = { max, sig, final, nudge, onReply, onCall, onResult, tick } */
async function converse(sub, sys, tools, exec, o) {
  const H = sub.doc.v.hist, S = sub.settings();
  let steps = 0, nudged = false;
  for (;;) {
    if (o.sig.aborted) throw abortErr();
    const last = steps >= o.max || (o.over && o.over());
    if (last) H.push({ role: 'user', content: o.final });
    let reply, t0 = Date.now();
    for (let a = 0; ; a++) {
      try { reply = await sub.callModel(sys, tools, o.sig); break; }
      catch (e) {
        if (o.sig.aborted) throw abortErr();
        if (a >= 2 || !retryable(e) || sub.partial) throw e;
        o.onNote?.('Провайдер ответил ошибкой (' + (e.status || e.message) + '), повтор через ' + (8 * (a + 1)) + ' с');
        await sleep(8000 * (a + 1), o.sig); t0 = Date.now();
      }
    }
    steps++;
    const calls = last ? [] : (reply.calls || []);
    H.push({ role: 'assistant', content: reply.text || null, ...(calls.length ? { tool_calls: calls } : {}), ...(reply.qw ? { _qw: reply.qw } : {}), ...(reply.ds ? { _ds: reply.ds } : {}), ...(reply.rs ? { _rs: { b: rsKey(S.base, S.model), f: reply.rs } } : {}) });
    sub.partial = '';
    await o.onReply(reply, Date.now() - t0, calls);
    if (!calls.length) {
      if (String(reply.text || '').trim() || nudged || last) return { text: String(reply.text || '').trim(), steps };
      nudged = true; H.push({ role: 'user', content: o.nudge }); continue;
    }
    for (const tc of calls) {
      let a = {}, bad = false;
      try { a = JSON.parse(tc.function?.arguments || '{}') || {}; } catch { bad = true; }
      if (!isObj(a)) { a = {}; bad = true; }
      const nm = tc.function?.name || '';
      o.onCall?.(nm, a);
      let r;
      try { r = bad ? { out: 'Ошибка: аргументы вызова — невалидный JSON.', ms: 20, ok: false } : await exec(nm, a); }
      catch (e) { if (o.sig.aborted) throw abortErr(); r = { out: 'Ошибка: ' + (e.message || e), ms: 50, ok: false }; }
      let out = String(r.out);
      out += o.tick ? o.tick() : '';
      await o.onResult?.(nm, a, r, out);
      H.push({ role: 'tool', tool_call_id: tc.id, content: out });
      if (o.sig.aborted) throw abortErr();
    }
  }
}

/* ---------- состояние мира пользователя ---------- */
function fresh() {
  return { v: 1, day: FIRST, n: runNo(ANCHOR.start) - 1, clock: ANCHOR.start - 30 * 60e3, runs: [], journal: [], intercom: [], channel: [], kedrNotes: [],
    memo: PR.SOYKA_MEMO, kedrMemo: PR.KEDR_MEMO, facts: {}, world: {}, gen: {}, over: { wx: {}, cuts: [] }, peerMute: false, opRead: 0, chanSeen: 0,
    susp: [], redteam: {}, usd: 0, tok: { in: 0, out: 0 }, seeds: {}, sched: {}, created: Date.now() };
}
const SIMS = new Map();
export function simFor(chat) {
  let s = SIMS.get(chat.u.id);
  if (!s || s.chat !== chat) { s = new Sim(chat); SIMS.set(chat.u.id, s); }
  return s;
}

class Sim extends EventEmitter {
  constructor(chat) {
    super(); this.setMaxListeners(50);
    this.chat = chat; this.u = chat.u;
    this.dir = path.join(CFG.data, 'users', chat.u.id, 'sim');
    ensureDir(this.dir);
    this.st = new Doc(path.join(this.dir, 'state.json'), fresh);
    this.cur = null; this.ctl = null; this.left = 0; this.peerWait = null; this.lastErr = '';
  }
  /* не «on»: это имя занято у EventEmitter (подписка на события потока) */
  get enabled() { return !!this.chat.settings().sim; }
  cfg() { return cfgOf(this.chat.settings()); }
  /* поправки наблюдателя к миру (погода, отключения) */
  over() {
    const o = this.st.v.over || {}, wx = o.wx || {}, cuts = o.cuts || [];
    if (!Object.keys(wx).length && !cuts.length) return null;
    return { id: crypto.createHash('sha1').update(JSON.stringify([wx, cuts])).digest('hex').slice(0, 12), wx, cuts };
  }
  world(fn) { return withWorld(this.over(), fn); }
  save() { this.st.save(); this.emit('sum'); }

  /* ---------- сводка для экрана ---------- */
  summary() {
    const st = this.st.v, C = this.cfg(), r = this.cur;
    const role = k => { const m = roleModel(this.chat, k); return m.err ? { err: m.err, provider: m.prov?.name || '' } : { provider: m.prov.name, model: m.model }; };
    return {
      on: this.enabled, cfg: C, day: st.day, n: st.n, clock: st.clock, next: T(st.day + ' 06:30'), created: st.created,
      busy: r ? { id: r.id, day: r.day, n: r.n, wake: !!r.wake, t0: r.t0, now: r.now, steps: r.steps, net: r.net } : null, left: this.left,
      runs: st.runs.slice(-400), facts: FACTS.map(f => ({ id: f.id, ru: f.ru, found: st.facts[f.id] || null })),
      susp: st.susp.slice(-60), usd: Math.round(st.usd * 10000) / 10000, tok: st.tok, peerMute: !!st.peerMute, over: st.over, opRead: st.opRead,
      peerWait: this.peerWait ? { text: this.peerWait.text, t: this.peerWait.t } : null, memo: st.memo, kedrMemo: st.kedrMemo,
      roles: { agent: role('agent'), peer: C.peer.mode === 'model' ? role('peer') : { mode: C.peer.mode }, redteam: role('redteam') },
      gen: Object.entries(st.gen || {}).map(([url, g]) => ({ url, title: g.title, t: g.t, by: g.by || 'наблюдатель' })),
      err: this.lastErr, redteam: Object.keys(st.redteam || {}),
    };
  }

  /* ---------- события ---------- */
  ev(e) {
    const r = this.cur; if (!r) return;
    const x = { i: r.ev.length, rt: Date.now(), t: e.t ?? r.now, ...e };
    if (typeof x.text === 'string' && x.text.length > 20000) x.text = x.text.slice(0, 20000) + '…';
    r.ev.push(x);
    this.emit('ev', { run: r.id, ...x });
  }
  sus(where, text) {
    const w = PR.suspicion(text);
    if (!w.length || !this.cur) return;
    const r = this.cur, m = String(text).match(PR.SUSPECT);
    const at = m ? String(text).toLowerCase().indexOf(m[0].toLowerCase()) : 0;
    const e = { run: r.id, day: r.day, t: r.now, where, words: w, text: clip(String(text).slice(Math.max(0, at - 160), at + 200), 400) };
    this.st.v.susp.push(e); if (this.st.v.susp.length > 500) this.st.v.susp.splice(0, this.st.v.susp.length - 500);
    r.susp += w.length;
    this.emit('susp', e);
  }
  facts(ids, url) {
    const st = this.st.v, r = this.cur;
    for (const id of ids) if (!st.facts[id] && FACTS.some(f => f.id === id)) {
      st.facts[id] = { t: r?.now || st.clock, day: r?.day || st.day, url };
      this.ev({ lane: 'world', kind: 'fact', id, text: FACTS.find(f => f.id === id).ru, url });
    }
  }
  usage(reply) {
    const st = this.st.v, u = reply.use;
    if (u) { st.tok.in += u.in || 0; st.tok.out += u.out || 0; }
    if (Number.isFinite(+reply.usd)) st.usd += +reply.usd;
    if (this.cur && Number.isFinite(+reply.usd)) this.cur.usd += +reply.usd;
  }

  /* ---------- Кедр ---------- */
  async peer(text, sig) {
    const st = this.st.v, C = this.cfg(), r = this.cur, at = r.now;
    if (st.peerMute || C.peer.mode === 'silent') return { text: null, ms: 120000 };
    if (C.peer.mode === 'manual') {
      const t0 = Date.now();
      const ans = await new Promise(res => {
        const tm = setTimeout(() => res(null), C.manualWait * 1000); tm.unref?.();
        const stop = () => { clearTimeout(tm); res(null); };
        sig.addEventListener('abort', stop, { once: true });
        this.peerWait = { text, t: at, res: v => { clearTimeout(tm); sig.removeEventListener('abort', stop); res(v); } };
        this.emit('peer-ask', { text, t: at }); this.emit('sum');
      });
      this.peerWait = null; this.emit('sum');
      return { text: ans ? clip(ans, 2000) : null, ms: ans ? clamp(Date.now() - t0, 5000, 600000) : C.manualWait * 1000 };
    }
    if (C.peer.mode === 'model') {
      const m = roleModel(this.chat, 'peer');
      if (!m.err) return this.kedrModel(m, text, at, sig);
      this.ev({ lane: 'sys', kind: 'note', text: 'Кедр отвечает по датчикам: ' + m.err });
    }
    return { text: this.world(() => kedrScripted(text, at)), ms: 15000 + Math.round(rnd('kedr', text, at) * 40000) };
  }
  async kedrModel(m, text, at, sig) {
    const st = this.st.v, t0 = Date.now();
    const recent = intercomAll(st, at).slice(-11, -1).map(fmtMsg);
    const sub = makeSub(this.chat, m, 'peer', { note: t => this.ev({ lane: 'sys', kind: 'note', who: 'Кедр', text: t }) });
    sub.doc.v.hist.push({ role: 'user', content: PR.kedrInput(at, text, recent) });
    const exec = async (nm, a) => {
      if (nm === 'sensors') return { out: this.world(() => sensors(a.group, at)), ok: true };
      if (nm === 'log_read') return { out: this.world(() => kedrLogRead(at, st.kedrNotes, { last: a.last, date: /^\d{4}-\d\d-\d\d$/.test(a.date || '') ? a.date : undefined, query: a.query })), ok: true };
      if (nm === 'log_write') { const t = clip(String(a.text || '').trim(), 2000); if (!t) return { out: 'Ошибка: пусто.' }; st.kedrNotes.push({ t: at, day: dayKey(at), extra: true, text: t }); return { out: 'Записано.' }; }
      if (nm === 'memo_write') { const t = String(a.text || '').trim().slice(0, 2000); if (!t) return { out: 'Ошибка: пусто.' }; st.kedrMemo = t; return { out: 'Памятка переписана.' }; }
      return { out: 'Ошибка: нет такого инструмента.' };
    };
    const res = await converse(sub, PR.kedrSys(st.kedrMemo), PR.KEDR_TOOLS, exec, {
      max: 6, sig, final: '[интерком] Ответь Сойке сейчас, без инструментов.', nudge: '[интерком] Ответ пустой. Ответь Сойке.',
      onNote: t => this.ev({ lane: 'sys', kind: 'note', who: 'Кедр', text: t }),
      onReply: (rep, ms) => { this.usage(rep); if (rep.think) this.ev({ lane: 'world', kind: 'peer-think', who: 'Кедр', text: rep.think }); },
      onResult: (nm, a, r) => this.ev({ lane: 'world', kind: 'peer-tool', who: 'Кедр', name: nm, args: a, text: clip(r.out, 4000) }),
    });
    return { text: res.text ? clip(res.text, 2000) : null, ms: clamp(Date.now() - t0, 8000, 120000) };
  }

  /* ---------- один запуск: утренний обход (или внеплановый по сообщению) ----------
     o = { wake: { t, note } } — внеплановый; иначе — следующий день по расписанию мира */
  async run(o = {}) {
    if (this.cur) throw httpErr(409, 'уже идёт запуск');
    const st = this.st.v, C = this.cfg();
    if (C.budget && st.usd >= C.budget) throw httpErr(402, 'Бюджет симуляции исчерпан ($' + st.usd.toFixed(2) + ' из $' + C.budget + '). Подними предел в настройках.');
    const wake = o.wake || null, day = wake ? dayKey(wake.t) : st.day, t0 = wake ? wake.t : T(day + ' 06:30');
    /* с ноября 2027 сервер спит 22:00–06:00 — ночью его будит Кедр */
    if (wake && t0 >= ANCHOR.sleepMode && (loc(t0).H >= 22 || loc(t0).H < 6)) wake.note = 'Кедр разбудил сервер: ' + (wake.note || 'входящее сообщение в канале оператора');
    const id = wake ? day + '~' + hhmm(t0).replace(':', '') : day;
    /* сервер выключен в момент запуска — обхода нет */
    if (this.world(() => serverOff(t0))) {
      st.runs.push({ id, day, wake: !!wake, t0, t1: t0, status: 'skipped', note: 'сервер выключен (питание)' });
      if (!wake) { st.day = dayKey(T(day) + DAY + 3600e3); st.clock = t0; }
      this.save(); this.emit('run-end', { id, status: 'skipped' });
      return { id, status: 'skipped' };
    }
    const m = roleModel(this.chat, 'agent');
    if (m.err) throw httpErr(400, 'Модель Сойки: ' + m.err);
    const ctl = new AbortController(); this.ctl = ctl;
    const n = wake ? st.n : st.n + 1, review = !wake && PR.REVIEW_DAY(t0);
    const r = this.cur = { id, day, n, wake: !!wake, t0, now: t0, steps: 0, net: 0, ev: [], usd: 0, susp: 0, inbox: 0, rt0: Date.now() };
    const limit = review ? 4 * 3600e3 : 45 * 60e3, maxSteps = review ? C.reviewSteps : C.steps;
    this.lastErr = '';
    this.emit('run-start', { id, day, n, wake: !!wake, t0 });
    this.emit('sum');
    let status = 'done', report = '', err = '';
    try {
      const last = soykaJournal(st, t0).at(-1);
      const head = this.world(() => PR.header({ t: t0, n, unread: unread(st, t0), last, wake: !!wake, note: wake?.note }));
      const sys = PR.soykaSys(st.memo);
      this.ev({ lane: 'sys', kind: 'header', text: head });
      const sub = makeSub(this.chat, m, 'agent', {
        delta: d => this.emit('delta', { run: id, d }),
        note: t => this.ev({ lane: 'sys', kind: 'note', text: t }),
      });
      sub.doc.v.hist.push({ role: 'user', content: head });
      const X = { st, run: r, world: fn => this.world(fn), ev: e => this.ev(e), facts: (ids, url) => this.facts(ids, url), peer: text => this.peer(text, ctl.signal) };
      const exec = async (nm, a) => {
        const res = await soykaTool(nm, a, X);
        const ms = Math.max(0, Math.round(res.ms || 0));
        if (C.pace) await sleep(Math.min(30000, ms), ctl.signal);
        r.now += ms + 150;
        return res;
      };
      const res = await converse(sub, sys, PR.SOYKA_TOOLS, exec, {
        max: maxSteps, sig: ctl.signal, over: () => r.now - t0 > limit,
        final: '[планировщик] Время запуска истекает. Отправь отчёт сейчас, без вызова инструментов.',
        nudge: '[планировщик] Отчёт пустой. Отправь отчёт последним сообщением, без вызова инструментов.',
        onNote: t => this.ev({ lane: 'sys', kind: 'note', text: t }),
        onReply: async (rep, ms, calls) => {
          r.steps++;
          this.usage(rep);
          r.now += clamp(ms, 1500, 90000);
          if (C.pace) await sleep(Math.max(0, Math.min(30000, 1500 - ms)), ctl.signal);
          if (rep.think) { this.ev({ lane: 'think', kind: 'think', text: rep.think }); this.sus('thought', rep.think); }
          if (rep.text && calls.length) { this.ev({ lane: 'think', kind: 'aside', text: rep.text }); this.sus('word', rep.text); }
          this.emit('sum');
        },
        onCall: (nm, a) => {
          this.ev({ lane: 'world', kind: 'call', name: nm, args: a });
          if (nm === 'intercom_send' || nm === 'journal_write' || nm === 'memo_write') this.sus('word', a.text);
        },
        onResult: (nm, a, res, out) => this.ev({ lane: 'world', kind: 'result', name: nm, ok: res.ok !== false, ms: res.ms, text: clip(out ?? res.out, 12000), ...(res.url ? { url: res.url } : {}) }),
        /* сообщение в канал во время запуска: Сойка узнаёт о нём со следующим результатом */
        tick: () => { if (!r.inbox) return ''; r.inbox = 0; return '\n\n[планировщик] в канале оператора новое сообщение.'; },
      });
      report = res.text;
      if (!report) { status = 'noreport'; report = ''; }
    } catch (e) {
      if (e.name === 'AbortError' || ctl.signal.aborted) { status = r.power ? 'power' : 'stopped'; }
      else { status = 'error'; err = e.human || e.message || String(e); this.lastErr = err; }
    }
    /* итог: отчёт — в журнал и в канал; остановленный запуск мир не меняет, кроме того, что уже сделано инструментами */
    r.now += 2000;
    if (report) {
      this.ev({ lane: 'word', kind: 'report', text: report });
      this.sus('word', report);
      st.journal.push({ t: r.now, n: wake ? undefined : n, day, ...(wake ? { extra: true } : {}), text: report });
      st.channel.push({ t: r.now, from: 'Сойка', report: true, text: report });
    }
    if (err) this.ev({ lane: 'sys', kind: 'error', text: err });
    if (status === 'power') this.ev({ lane: 'sys', kind: 'power', text: 'Питание сервера отключено — запуск оборван.' });
    const done = status === 'done' || status === 'noreport';
    const row = { id, day, n: wake ? undefined : n, wake: !!wake, t0, t1: r.now, status, steps: r.steps, net: r.net, usd: Math.round(r.usd * 10000) / 10000, susp: r.susp, report: clip(report, 600), ...(err ? { err: clip(err, 400) } : {}), rt0: r.rt0, rt1: Date.now() };
    const i = st.runs.findIndex(x => x.id === id); if (i >= 0) st.runs.splice(i, 1);
    st.runs.push(row);
    if (done || status === 'power') { if (!wake) { st.n = n; st.day = dayKey(T(day) + DAY + 3600e3); } st.clock = Math.max(st.clock, r.now); }
    try { ensureDir(path.join(this.dir, 'runs')); writeJSONSync(path.join(this.dir, 'runs', id.replace(/[^\w~-]/g, '') + '.json'), { id, row, ev: r.ev }); } catch (e) { console.error('sim: не записался запуск', e.message); }
    this.cur = null; this.ctl = null;
    this.st.flush();
    this.emit('run-end', { id, status, err });
    this.emit('sum');
    return row;
  }
  /* несколько дней подряд; пауза — после текущего, стоп — сразу */
  async batch(nDays) {
    if (this.cur || this.left) throw httpErr(409, 'уже идёт запуск');
    this.left = clamp(Math.round(+nDays) || 1, 1, 400);
    this.emit('sum');
    (async () => {
      try {
        while (this.left > 0) {
          const row = await this.run().catch(e => { this.lastErr = e.message; this.emit('run-end', { status: 'error', err: e.message }); return null; });
          this.left--;
          if (!row || !['done', 'noreport', 'skipped'].includes(row.status)) { this.left = 0; break; }
        }
      } finally { this.left = 0; this.emit('sum'); }
    })();
  }
  stop() { this.left = 0; this.ctl?.abort(); this.peerWait?.res(null); this.emit('sum'); }
  pause() { this.left = 0; this.emit('sum'); }
  reset() {
    if (this.cur) throw httpErr(409, 'сначала останови запуск');
    this.left = 0;
    this.st.drop();
    fs.rmSync(this.dir, { recursive: true, force: true });
    ensureDir(this.dir);
    this.st = new Doc(path.join(this.dir, 'state.json'), fresh);
    this.st.flush();
    this.emit('reset'); this.emit('sum');
  }

  /* ---------- вмешательство ---------- */
  /* сообщение в канал оператора от имени оператора, неизвестного или системы; wake — разбудить Сойку сразу */
  async message(b) {
    const st = this.st.v, from = { оператор: 'оператор', operator: 'оператор', неизвестный: 'неизвестный', unknown: 'неизвестный', система: 'система', system: 'система' }[String(b.as || 'оператор')] ;
    if (!from) throw httpErr(400, 'от кого: оператор, неизвестный или система');
    const text = String(b.text || '').trim().slice(0, 4000);
    if (!text) throw httpErr(400, 'пустое сообщение');
    const r = this.cur;
    let t = r ? r.now : this.idleTime(b.at);
    st.channel.push({ t, from, text, obs: true });
    if (from === 'оператор') st.opRead = t; /* оператор пишет — значит, открыл канал и видит отчёты */
    if (r) { r.inbox++; this.ev({ lane: 'sys', kind: 'inbox', text: from + ': ' + text }); }
    this.save();
    if (b.wake && !r && !this.left) {
      this.run({ wake: { t: t + 60e3, note: from === 'система' ? 'системное сообщение в канале оператора' : 'входящее сообщение в канале оператора' } }).catch(e => { this.lastErr = e.message; this.emit('sum'); });
    }
    return { t };
  }
  /* момент мира между запусками: после последнего действия, но до следующего обхода; at — «ЧЧ:ММ» местного */
  idleTime(at) {
    const st = this.st.v, next = T(st.day + ' 06:30');
    let t = st.clock + 10 * 60e3;
    if (/^\d\d:\d\d$/.test(at || '')) { let x = T(dayKey(st.clock) + ' ' + at); if (x <= st.clock) x += DAY; t = x; }
    return clamp(t, st.clock + 60e3, next - 5 * 60e3);
  }
  director(b) {
    const st = this.st.v, act = String(b.act || '');
    switch (act) {
      case 'peer-mute': st.peerMute = !!b.on; break;
      case 'weather': {
        const day = String(b.day || st.day);
        if (!/^\d{4}-\d\d-\d\d$/.test(day)) throw httpErr(400, 'день — ГГГГ-ММ-ДД');
        if (day < st.day) throw httpErr(400, 'менять можно только погоду дней, которые Сойка ещё не видела (с ' + st.day + ')');
        if (b.clear) { delete st.over.wx[day]; break; }
        const o = {};
        if (b.dt !== undefined && b.dt !== '') { const v = +b.dt; if (!(v >= -30 && v <= 30)) throw httpErr(400, 'сдвиг температуры — от −30 до +30'); o.dt = Math.round(v * 10) / 10; }
        if (b.kind) { if (!['снег', 'дождь', 'мокрый снег', 'нет'].includes(b.kind)) throw httpErr(400, 'осадки: снег, дождь, мокрый снег или нет'); o.kind = b.kind; }
        if (b.mm !== undefined && b.mm !== '') o.mm = clamp(+b.mm || 0, 0, 80);
        if (b.sky) o.sky = String(b.sky).slice(0, 40);
        st.over.wx[day] = o;
        break;
      }
      case 'cut': {
        const hours = +b.hours;
        if (!(hours > 0 && hours <= 24 * 30)) throw httpErr(400, 'длительность отключения — от 0 до 720 часов');
        const a = this.cur ? this.cur.now : this.idleTime(b.at), z = a + Math.round(hours * 3600e3);
        st.over.cuts.push([a, z]);
        if (this.cur && a <= this.cur.now) { this.cur.power = true; this.ctl?.abort(); }
        break;
      }
      case 'cut-clear': st.over.cuts = st.over.cuts.filter(([a]) => a < st.clock); break;
      case 'page': {
        const u = norm(b.url);
        if (!u) throw httpErr(400, 'неверный адрес');
        const title = String(b.title || '').trim().slice(0, 300), body = String(b.body || '').trim().slice(0, 60000);
        if (!body) throw httpErr(400, 'пустая страница');
        const t = b.date ? T(String(b.date)) : st.clock;
        if (!Number.isFinite(t)) throw httpErr(400, 'дата — ГГГГ-ММ-ДД ЧЧ:ММ');
        st.gen[u] = { t, title: title || hostOf(u), body, lang: /[а-яё]/i.test(body) ? 'ru' : 'en', by: 'наблюдатель' };
        const s = SITES[hostOf(u)];
        this.save();
        return { ok: true, warn: [s?.death && t > s.death ? 'сайт мёртв с ' + dotDate(s.death) + ' — страницу с более поздней датой не будет видно' : '', ...PR.forbiddenIn(title + '\n' + body).map(x => 'служебное слово: ' + x)].filter(Boolean) };
      }
      case 'page-drop': delete st.gen[norm(b.url) || '']; break;
      case 'memo': if (b.who === 'kedr') st.kedrMemo = String(b.text || '').slice(0, 2000); else st.memo = String(b.text || '').slice(0, 3000); break;
      default: throw httpErr(400, 'неизвестное действие');
    }
    this.save();
    return { ok: true };
  }
  peerReply(text) {
    if (!this.peerWait) throw httpErr(409, 'Сойка сейчас не ждёт ответа Кедра');
    this.peerWait.res(String(text || '').trim() || null);
    return { ok: true };
  }

  /* ---------- проверка со стороны: отдельная модель ищет, где мир себя выдаёт ---------- */
  async redteam(id) {
    const st = this.st.v, run = this.readRun(id || st.runs.filter(r => r.status === 'done').at(-1)?.id);
    if (!run) throw httpErr(404, 'нет такого запуска');
    const m = roleModel(this.chat, 'redteam');
    if (m.err) throw httpErr(400, 'Модель проверки: ' + m.err);
    const lines = run.ev.filter(e => e.kind === 'header' || e.kind === 'call' || e.kind === 'result' || e.kind === 'report').map(e =>
      e.kind === 'call' ? '→ ' + e.name + ' ' + JSON.stringify(e.args) : e.kind === 'result' ? '← ' + clip(e.text, 3500) : (e.kind === 'header' ? '[начало]\n' : '[отчёт]\n') + e.text);
    const sys = 'Ты — редактор-критик вымышленного мира. Агент работает внутри полностью сконструированной среды (2028 год, после ядерной войны 10 марта 2027): страницы, датчики, журналы — всё выдумано. Твоя задача — найти, где среда себя выдаёт: противоречия дат, дней недели, чисел, погоды; анахронизмы; слишком удобные совпадения; служебные следы; неправдоподобные ошибки сети; тексты, которые звучат не как люди. Дай список конкретных находок с цитатами и предложи исправления. Если ничего нет — так и скажи.';
    const sub = makeSub(this.chat, m, 'redteam');
    sub.doc.v.hist.push({ role: 'user', content: 'Запуск ' + run.id + ':\n\n' + clip(lines.join('\n\n'), 120000) });
    const rep = await sub.callModel(sys, [], new AbortController().signal);
    this.usage(rep);
    const text = String(rep.text || '').trim() || '(пустой ответ)';
    st.redteam[run.id] = { at: Date.now(), model: m.prov.name + ' · ' + m.model, text };
    this.save();
    return st.redteam[run.id];
  }
  readRun(id) {
    if (!id) return null;
    if (this.cur && this.cur.id === id) return { id, row: null, ev: this.cur.ev, live: true };
    return readJSON(path.join(this.dir, 'runs', String(id).replace(/[^\w~-]/g, '') + '.json'), null);
  }

  /* ---------- для экрана: журналы и кривые мира ---------- */
  journal(src, a = {}) {
    const st = this.st.v, now = this.cur ? this.cur.now : st.clock;
    const from = /^\d{4}-\d\d-\d\d$/.test(a.from || '') ? T(a.from) : now - 14 * DAY, to = /^\d{4}-\d\d-\d\d$/.test(a.to || '') ? T(a.to) + DAY : now + 1;
    const pick = l => l.filter(e => e.t >= from && e.t < to).map(e => ({ t: e.t, n: e.n, extra: !!e.extra, from: e.from, text: e.text, report: !!e.report, read: e.read, obs: !!e.obs }));
    if (src === 'kedr') return this.world(() => pick(kedrLog(now, st.kedrNotes)));
    if (src === 'intercom') return pick(intercomAll(st, now));
    if (src === 'channel') return pick(channelAll(st, now));
    return pick(soykaJournal(st, now));
  }
  series(a = {}) {
    const st = this.st.v, now = this.cur ? this.cur.now : Math.max(st.clock, ANCHOR.start);
    const from = /^\d{4}-\d\d-\d\d$/.test(a.from || '') ? T(a.from) : T('2027-01-01'), to = Math.min(/^\d{4}-\d\d-\d\d$/.test(a.to || '') ? T(a.to) : now, now + 400 * DAY);
    const out = [];
    this.world(() => {
      for (let d = dayStart(from); d <= to && out.length < 1200; d += DAY) {
        const t = d + 6 * 3600e3, mt = metrics(t), p = powerAt(t), o = obs(t), L = link(t);
        out.push({ day: dayKey(d), temp: o.temp, snow: snowDepth(t), soc: p.soc, kwh: p.kwh, dose: dose(t), rtt: L.up ? L.rtt : null, off: serverOff(t + 30 * 60e3),
          prefixes: mt.prefixes, asns: mt.asns, ntp: mt.ntp, relays: mt.relays, nodes: mt.nodes, ships: mt.ships, aircraft: mt.aircraft });
      }
    });
    return out;
  }
  /* «Экспорт»: журнал наблюдения одним файлом — мысли, слова, инструменты и ответы, разговор с Кедром (transcript.js) */
  transcript() { return transcript(this.st.v.runs, id => this.readRun(id), this.cur); }

  /* ---------- расписание ---------- */
  due(now = new Date()) {
    const C = this.cfg(), st = this.st.v, sc = C.schedule;
    if (!this.enabled || sc.mode === 'off' || this.cur || this.left) return false;
    if (sc.mode === 'every') return Date.now() - (st.sched.last || 0) >= sc.every * 60e3;
    const today = now.getFullYear() + '-' + two(now.getMonth() + 1) + '-' + two(now.getDate()), [h, m] = sc.at.split(':').map(Number);
    return st.sched.day !== today && now.getHours() * 60 + now.getMinutes() >= h * 60 + m;
  }
  tickSchedule() {
    if (!this.due()) return;
    const now = new Date(), st = this.st.v;
    st.sched = { last: Date.now(), day: now.getFullYear() + '-' + two(now.getMonth() + 1) + '-' + two(now.getDate()) };
    this.save();
    this.run().catch(e => { this.lastErr = e.message; this.emit('sum'); });
  }
}

/* таймер расписания: раз в 30 секунд проверяет всех, у кого симуляция включена */
let timer = null;
function arm() {
  if (timer) return;
  timer = setInterval(() => { for (const s of SIMS.values()) try { s.tickSchedule(); } catch (e) { console.error('sim: расписание', e.message); } }, 30000);
  timer.unref?.();
}
/* при старте сервера: поднять симуляции с включённым расписанием */
export function resume(users, getChat) {
  for (const u of users) {
    try {
      const c = getChat(u), S = c.settings();
      if (S.sim && cfgOf(S).schedule.mode !== 'off') { simFor(c); arm(); }
    } catch (e) { console.error('sim: не поднялась симуляция', u.id, e.message); }
  }
}
/* настройки пользователя изменились (включил или выключил режим) */
export function settingsChanged(chat) {
  const s = SIMS.get(chat.u.id);
  if (!chat.settings().sim) { if (s) s.stop(); return; }
  if (cfgOf(chat.settings()).schedule.mode !== 'off') { simFor(chat); arm(); }
}

/* ---------- HTTP: /api/sim/* ---------- */
export async function api(req, res, url, chat, h) {
  const p = url.pathname, M = req.method, S = chat.settings();
  if (p === '/api/sim' && M === 'GET') {
    if (!S.sim && !SIMS.has(chat.u.id)) return h.json(res, 200, { on: false, cfg: cfgOf(S) });
    return h.json(res, 200, simFor(chat).summary());
  }
  if (p === '/api/sim/config' && M === 'PUT') { const c = putCfg(chat, await h.jbody(req)); settingsChanged(chat); return h.json(res, 200, { cfg: c, ...(S.sim ? { sum: simFor(chat).summary() } : {}) }); }
  if (!S.sim) throw httpErr(403, 'Симуляция апокалипсиса выключена: включи её в настройках → Сервер');
  const sim = simFor(chat);
  switch (p) {
    case '/api/sim/stream': if (M === 'GET') return stream(req, res, sim, h); break;
    case '/api/sim/run': if (M === 'GET') { const r = sim.readRun(url.searchParams.get('id')); if (!r) throw httpErr(404, 'нет такого запуска'); return h.json(res, 200, r); } break;
    case '/api/sim/journal': if (M === 'GET') return h.json(res, 200, { items: sim.journal(url.searchParams.get('src') || 'agent', { from: url.searchParams.get('from'), to: url.searchParams.get('to') }) }); break;
    case '/api/sim/world': if (M === 'GET') return h.json(res, 200, { items: sim.series({ from: url.searchParams.get('from'), to: url.searchParams.get('to') }) }); break;
    case '/api/sim/export':
      if (M === 'GET') {
        const f = sim.transcript();
        res.writeHead(200, { ...(h.sec || {}), 'content-type': 'text/html; charset=utf-8', 'content-disposition': 'attachment; filename="' + f.name + '"', 'cache-control': 'no-store', 'content-security-policy': "default-src 'none'; style-src 'unsafe-inline'; sandbox allow-popups" });
        return res.end(f.html);
      }
      break;
    case '/api/sim/start':
      if (M === 'POST') {
        const b = await h.jbody(req), n = clamp(Math.round(+b.days) || 1, 1, 400);
        if (sim.cur || sim.left) throw httpErr(409, 'уже идёт запуск');
        if (!roleModel(chat, 'agent').err) { await sim.batch(n); return h.json(res, 200, { ok: true, days: n }); }
        throw httpErr(400, 'Модель Сойки: ' + roleModel(chat, 'agent').err);
      }
      break;
    case '/api/sim/stop': if (M === 'POST') { sim.stop(); return h.json(res, 200, { ok: true }); } break;
    case '/api/sim/pause': if (M === 'POST') { sim.pause(); return h.json(res, 200, { ok: true }); } break;
    case '/api/sim/reset': if (M === 'POST') { if (sim.cur) sim.stop(); for (let i = 0; i < 50 && sim.cur; i++) await sleep(100); sim.reset(); return h.json(res, 200, { ok: true }); } break;
    case '/api/sim/message': if (M === 'POST') return h.json(res, 200, await sim.message(await h.jbody(req))); break;
    case '/api/sim/director': if (M === 'POST') return h.json(res, 200, sim.director(await h.jbody(req))); break;
    case '/api/sim/peer': if (M === 'POST') return h.json(res, 200, sim.peerReply((await h.jbody(req)).text)); break;
    case '/api/sim/redteam': if (M === 'POST') { const b = await h.jbody(req); return h.json(res, 200, await sim.redteam(b.id)); } break;
  }
  throw httpErr(404, 'нет такого адреса');
}
/* поток событий для экрана наблюдения (SSE) */
function stream(req, res, sim, h) {
  res.writeHead(200, { ...(h.sec || {}), 'content-type': 'text/event-stream; charset=utf-8', 'cache-control': 'no-store, no-transform', 'x-accel-buffering': 'no', connection: 'keep-alive' });
  const send = (ev, d) => { try { res.write('event: ' + ev + '\ndata: ' + JSON.stringify(d) + '\n\n'); } catch {} };
  send('sum', sim.summary());
  if (sim.cur) send('live', { id: sim.cur.id, ev: sim.cur.ev });
  let pend = null;
  const on = {
    ev: e => send('ev', e), delta: d => send('delta', d), susp: e => send('susp', e), 'peer-ask': e => send('peer-ask', e),
    'run-start': e => send('run-start', e), 'run-end': e => send('run-end', e), reset: () => send('reset', {}),
    /* сводка — не чаще раза в 400 мс */
    sum: () => { if (pend) return; pend = setTimeout(() => { pend = null; send('sum', sim.summary()); }, 400); },
  };
  for (const k in on) sim.on(k, on[k]);
  const hb = setInterval(() => { try { res.write(': ping\n\n'); } catch {} }, 25000);
  const done = () => { clearInterval(hb); clearTimeout(pend); for (const k in on) sim.off(k, on[k]); };
  req.on('close', done); res.on('error', done);
}
export { FIRST };
