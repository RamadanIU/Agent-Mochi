/* WebSocket (RFC 6455) без сторонних библиотек — для голосового ввода: браузер ↔ сервер (acceptWs) и
   сервер ↔ Google Live API (connectWs). Только то, что нужно: текстовые и двоичные сообщения, склейка фрагментов,
   ping/pong, закрытие с кодом и причиной. Сжатие (permessage-deflate) не предлагаем — собеседник шлёт без него.
   connectWs ходит через прокси из настроек (tunnel.js): сокет до хоста через SOCKS5 / HTTP CONNECT, поверх — TLS. */
import crypto from 'node:crypto';
import net from 'node:net';
import tls from 'node:tls';
import { EventEmitter } from 'node:events';
import { tunnel } from './tunnel.js';

const GUID = '258EAFA5-E914-47DA-95CA-C5AB0DC85B11';
const acceptOf = key => crypto.createHash('sha1').update(key + GUID).digest('base64');

/* одно соединение: mask — маскировать ли свои кадры (так обязан делать клиент) */
export class WsConn extends EventEmitter {
  constructor(socket, { mask = false, head = null, maxMsg = 16 << 20 } = {}) {
    super();
    this.socket = socket; this.mask = mask; this.maxMsg = maxMsg;
    this.buf = Buffer.alloc(0); this.frags = []; this.fragOp = 0; this.fragLen = 0;
    this.open = true; this.closeSent = false; this.closed = false;
    socket.setNoDelay?.(true);
    socket.on('data', d => this.#feed(d));
    socket.on('error', () => {});
    socket.on('close', () => this.#gone(1006, ''));
    if (head?.length) queueMicrotask(() => this.#feed(head));
  }
  get readyState() { return this.closed ? 3 : this.closeSent ? 2 : 1; }
  #feed(d) {
    this.buf = this.buf.length ? Buffer.concat([this.buf, d]) : d;
    for (;;) {
      const b = this.buf;
      if (b.length < 2) return;
      const fin = b[0] & 0x80, op = b[0] & 0x0f, masked = b[1] & 0x80;
      let len = b[1] & 0x7f, off = 2;
      if (len === 126) { if (b.length < 4) return; len = b.readUInt16BE(2); off = 4; }
      else if (len === 127) { if (b.length < 10) return; const hi = b.readUInt32BE(2); if (hi) return this.#fail(1009, 'message too big'); len = b.readUInt32BE(6); off = 10; }
      if (len > this.maxMsg) return this.#fail(1009, 'message too big');
      const mk = masked ? off : -1; if (masked) off += 4;
      if (b.length < off + len) return;
      let p = b.subarray(off, off + len);
      if (masked) { p = Buffer.from(p); for (let i = 0; i < p.length; i++) p[i] ^= b[mk + (i & 3)]; }
      this.buf = b.subarray(off + len);
      if (op >= 8) { this.#control(op, p); if (this.closed) return; continue; }
      if (op === 0) { if (!this.fragOp) return this.#fail(1002, 'unexpected continuation'); }
      else if (this.fragOp) return this.#fail(1002, 'expected continuation');
      else this.fragOp = op;
      this.fragLen += p.length;
      if (this.fragLen > this.maxMsg) return this.#fail(1009, 'message too big');
      this.frags.push(p);
      if (!fin) continue;
      const msg = this.frags.length === 1 ? this.frags[0] : Buffer.concat(this.frags), bin = this.fragOp === 2;
      this.frags = []; this.fragOp = 0; this.fragLen = 0;
      if (this.closeSent) continue;
      this.emit('message', bin ? msg : msg.toString('utf8'), bin);
    }
  }
  #control(op, p) {
    if (op === 9) return this.#frame(10, p);
    if (op === 10) return;
    if (op === 8) {
      const code = p.length >= 2 ? p.readUInt16BE(0) : 1005, reason = p.length > 2 ? p.subarray(2).toString('utf8') : '';
      if (!this.closeSent) { this.closeSent = true; this.#frame(8, p.length >= 2 ? p.subarray(0, 2) : Buffer.alloc(0)); }
      this.#gone(code, reason);
      this.socket.end();
      setTimeout(() => this.socket.destroy(), 1000).unref?.();
    }
  }
  #fail(code, reason) { this.close(code, reason); setTimeout(() => this.socket.destroy(), 200).unref?.(); }
  #gone(code, reason) {
    if (this.closed) return;
    this.closed = true; this.open = false;
    this.emit('close', code, reason);
  }
  #frame(op, data) {
    if (this.socket.destroyed || !this.socket.writable) return false;
    const n = data.length, h = Buffer.alloc(2 + (n < 126 ? 0 : n < 65536 ? 2 : 8) + (this.mask ? 4 : 0));
    h[0] = 0x80 | op;
    let o = 2;
    if (n < 126) h[1] = n;
    else if (n < 65536) { h[1] = 126; h.writeUInt16BE(n, 2); o = 4; }
    else { h[1] = 127; h.writeUInt32BE(0, 2); h.writeUInt32BE(n, 6); o = 10; }
    if (this.mask) {
      h[1] |= 0x80;
      const k = crypto.randomBytes(4); k.copy(h, o);
      const m = Buffer.from(data); for (let i = 0; i < m.length; i++) m[i] ^= k[i & 3];
      return this.socket.write(Buffer.concat([h, m]));
    }
    return this.socket.write(n ? Buffer.concat([h, data]) : h);
  }
  /* строка — текстовое сообщение, Buffer / Uint8Array — двоичное */
  send(data) {
    if (this.closeSent || this.closed) return false;
    if (typeof data === 'string') return this.#frame(1, Buffer.from(data, 'utf8'));
    return this.#frame(2, Buffer.isBuffer(data) ? data : ArrayBuffer.isView(data) ? Buffer.from(data.buffer, data.byteOffset, data.byteLength) : Buffer.from(data));
  }
  sendJSON(o) { return this.send(JSON.stringify(o)); }
  close(code = 1000, reason = '') {
    if (this.closed) return;
    if (!this.closeSent) {
      this.closeSent = true;
      const r = Buffer.from(String(reason).slice(0, 120), 'utf8'), p = Buffer.alloc(2 + r.length);
      p.writeUInt16BE(code, 0); r.copy(p, 2);
      this.#frame(8, p);
    }
    /* ответа на закрытие ждём недолго: собеседник мог пропасть */
    setTimeout(() => { if (!this.closed) { this.socket.destroy(); this.#gone(code, reason); } }, 3000).unref?.();
  }
  terminate() { this.socket.destroy(); this.#gone(1006, ''); }
}

/* сервер: запрос на смену протокола от браузера → WsConn (или null — ответили ошибкой) */
export function acceptWs(req, socket, head, { maxMsg } = {}) {
  const key = String(req.headers['sec-websocket-key'] || '');
  if (String(req.headers.upgrade || '').toLowerCase() !== 'websocket' || !/^[A-Za-z0-9+/]{22}==$/.test(key) || String(req.headers['sec-websocket-version'] || '') !== '13') {
    socket.end('HTTP/1.1 400 Bad Request\r\nConnection: close\r\n\r\n');
    return null;
  }
  socket.write('HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ' + acceptOf(key) + '\r\n\r\n');
  return new WsConn(socket, { mask: false, head, maxMsg });
}

/* клиент: ws:// или wss:// (px — прокси для tunnel.js или null). Ошибка рукопожатия — Error со status и body */
export async function connectWs(url, { headers = {}, px = null, ms = 15000, maxMsg } = {}) {
  const u = new URL(url), secure = u.protocol === 'wss:' || u.protocol === 'https:';
  const host = u.hostname.replace(/^\[|\]$/g, ''), port = +u.port || (secure ? 443 : 80);
  const raw = px ? await tunnel(px, host, port, ms) : null;
  const sock = await new Promise((ok, no) => {
    const s = secure ? tls.connect({ ...(raw ? { socket: raw } : { host, port }), servername: net.isIP(host) ? undefined : host, ALPNProtocols: ['http/1.1'] })
      : raw || net.connect(port, host);
    if (raw && !secure) return ok(s);
    const t = setTimeout(() => { s.destroy(); no(Object.assign(new Error('нет ответа от ' + host), { code: 'ETIMEDOUT' })); }, ms);
    s.once(secure ? 'secureConnect' : 'connect', () => { clearTimeout(t); s.off('error', bad); ok(s); });
    const bad = e => { clearTimeout(t); no(e); };
    s.once('error', bad);
  });
  const key = crypto.randomBytes(16).toString('base64');
  let rq = `GET ${u.pathname}${u.search} HTTP/1.1\r\nHost: ${u.host}\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Key: ${key}\r\nSec-WebSocket-Version: 13\r\n`;
  for (const [k, v] of Object.entries(headers)) rq += `${k}: ${String(v).replace(/[\r\n]/g, '')}\r\n`;
  sock.write(rq + '\r\n');
  const { status, hdrs, rest } = await new Promise((ok, no) => {
    let b = Buffer.alloc(0);
    const t = setTimeout(() => { sock.destroy(); no(Object.assign(new Error('нет ответа от ' + host), { code: 'ETIMEDOUT' })); }, ms);
    const fin = () => { clearTimeout(t); sock.off('data', on); sock.off('error', bad); sock.off('close', cl); };
    const on = d => {
      b = Buffer.concat([b, d]);
      const i = b.indexOf('\r\n\r\n');
      if (i < 0) { if (b.length > 65536) { fin(); sock.destroy(); no(new Error('слишком длинный ответ')); } return; }
      fin();
      const lines = b.subarray(0, i).toString('latin1').split('\r\n'), st = +(/^HTTP\/1\.[01] (\d{3})/.exec(lines[0]) || [])[1] || 0, h = {};
      for (const l of lines.slice(1)) { const j = l.indexOf(':'); if (j > 0) h[l.slice(0, j).trim().toLowerCase()] = l.slice(j + 1).trim(); }
      ok({ status: st, hdrs: h, rest: b.subarray(i + 4) });
    };
    const bad = e => { fin(); no(e); };
    const cl = () => { fin(); no(Object.assign(new Error('соединение закрыто'), { code: 'ECONNRESET' })); };
    sock.on('data', on); sock.once('error', bad); sock.once('close', cl);
  });
  if (status !== 101 || hdrs['sec-websocket-accept'] !== acceptOf(key)) {
    /* тело ошибки (JSON Google) — сколько успеет прийти за полсекунды */
    let body = rest.toString('utf8');
    await new Promise(ok => { const t = setTimeout(ok, 500); sock.on('data', d => { body += d; if (body.length > 8192) { clearTimeout(t); ok(); } }); sock.once('end', () => { clearTimeout(t); ok(); }); });
    sock.destroy();
    throw Object.assign(new Error('HTTP ' + status), { status, body: body.slice(0, 8192) });
  }
  return new WsConn(sock, { mask: true, head: rest, maxMsg });
}
