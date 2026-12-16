/* Исполнитель команд агента. Работает отдельной службой от имени personalcomputer-agent (без доступа к данным сервера)
   и слушает unix-сокет, доступный только группе personalcomputer. Протокол — JSON-строки:
     → {id, op:'exec', cmd, cwd, timeout}   ← {id, op:'done', out, code, cwd, timedOut, killed}
     → {id, op:'kill'}
     → {id, op:'info'}                      ← {id, op:'info', ...}
     → {id, op:'spawn', cmd, cwd, env}      ← {id, op:'line', line}…  ← {id, op:'exit', code, err}
     → {id, op:'write', data}               (долгий процесс со stdin/stdout — stdio-серверы MCP)
     → {id, op:'file', fop, path, cwd, …}  ← {id, op:'file', text | err, real, sig, …}   (read_file / edit_file / write_file / view_image)
     → {id, op:'fs', fop, path, …}          ← {id, op:'fs', …}   (проводник: список, поиск, копирование… — см. fsx.js)
   Проводнику нужны и сырые байты — для них отдельное соединение, где первая строка — запрос:
     → {op:'get', path, start, end, tar}    ← заголовок JSON {name, size, sig…} или {err}, дальше байты файла, потом конец
     → {op:'put', dir, name, size, over}, затем ровно size байт   ← {path, name, size} или {err}
   Каждая команда — новый bash: текущая папка сохраняется между вызовами (её возвращаем), stdin — /dev/null.
   Прерывание/таймаут убивают всю группу процессов. */
import { spawn, execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import net from 'node:net';
import path from 'node:path';
import crypto from 'node:crypto';
import { StringDecoder } from 'node:string_decoder';
import { fileURLToPath } from 'node:url';
import { CFG } from './config.js';
import { pipeline } from 'node:stream';
import { fileOp, resolvePath } from './fileops.js';
import { fsOp, fsOpen, fsPrepPut, fsPut } from './fsx.js';
import { readHead, bodyOf, lines } from './rawio.js';
import { mirror } from './mirror.js';

const SHELL = ['/bin/bash', '/usr/bin/bash'].find(p => fs.existsSync(p)) || '/bin/sh';
const SCRIPT = `trap 'pwd >"$PERSONALCOMPUTER_CWDF" 2>/dev/null' EXIT
exec 2>&1
eval "$PERSONALCOMPUTER_CMD"`;
const KEEP_HEAD = 4000, KEEP_TAIL = 12000, MEM = 2 * 2 ** 20;

/* убираем цвета и «перерисовки» прогресс-баров — модели нужен чистый текст */
export function cleanOut(s) {
  return s
    .replace(/\x1b\[[0-9;?]*[ -/]*[@-~]|\x1b\][^\x07\x1b]*(?:\x07|\x1b\\)|\x1b[()][A-Za-z0-9]|\x1b[=>]/g, '')
    .replace(/\r\n/g, '\n')
    .split('\n').map(l => { const i = l.lastIndexOf('\r'); return i >= 0 ? l.slice(i + 1) : l; }).join('\n')
    .replace(/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/g, '');
}

/* прокси (настройки → Сервер → «Прокси»): переменные для команд и stdio-серверов MCP — их присылает сервер.
   Терминалу — тот же набор файлом ~/.local/state/personalcomputer/proxy.env: его читает оболочка терминала при запуске */
const PROXY_KEYS = /^(https?|no)_proxy$/i;
let proxyEnv = {};
export function setProxyEnv(env) {
  const e = {};
  for (const [k, v] of Object.entries(env && typeof env === 'object' ? env : {})) if (PROXY_KEYS.test(k) && typeof v === 'string' && !/[\0\n]/.test(v)) e[k] = v;
  proxyEnv = e;
  const f = path.join(os.homedir(), '.local/state/personalcomputer/proxy.env');
  try {
    if (!Object.keys(e).length) return void fs.rmSync(f, { force: true });
    fs.mkdirSync(path.dirname(f), { recursive: true });
    const sq = v => "'" + v.replace(/'/g, "'\\''") + "'";
    fs.writeFileSync(f + '.tmp', '# Прокси Personal Computer (настройки → Сервер → «Прокси»). Файл пишет сервер — правки затрутся.\nexport ' + Object.entries(e).map(([k, v]) => k + '=' + sq(v)).join(' ') + '\n', { mode: 0o600 });
    fs.renameSync(f + '.tmp', f);
  } catch (x) { console.warn('runner: proxy.env:', x.message); }
}

function agentEnv(home) {
  const e = { ...process.env };
  for (const k of Object.keys(e)) if (/^PERSONALCOMPUTER_|^NOTIFY_SOCKET$|^INVOCATION_ID$|^JOURNAL_STREAM$/.test(k)) delete e[k];
  const nodeBin = path.dirname(process.execPath);
  return {
    ...e, ...proxyEnv,
    HOME: home, USER: os.userInfo().username, LOGNAME: os.userInfo().username,
    SHELL, LANG: e.LANG || 'C.UTF-8', LC_ALL: e.LC_ALL || 'C.UTF-8',
    PATH: [path.join(home, '.local/bin'), nodeBin, '/usr/local/sbin', '/usr/local/bin', '/usr/sbin', '/usr/bin', '/sbin', '/bin'].join(':'),
    NPM_CONFIG_PREFIX: path.join(home, '.local'),
    TERM: 'dumb', NO_COLOR: '1', PAGER: 'cat', GIT_PAGER: 'cat', SYSTEMD_PAGER: '', GIT_TERMINAL_PROMPT: '0',
    DEBIAN_FRONTEND: 'noninteractive', PIP_DISABLE_PIP_VERSION_CHECK: '1', PYTHONUNBUFFERED: '1',
  };
}

/* полный вывод длинной команды — в файл: модели уходит начало и конец, а целиком она прочтёт его оттуда (read_file, grep).
   Папка — out (рабочая папка пользователя/.pc/out, её называет сервер); файлов там — не больше OUT_FILES и не старше
   OUT_DAYS дней, каждый — не больше OUT_MAX байт */
const OUT_MAX = 64 * 2 ** 20, OUT_FILES = 40, OUT_DAYS = 7, CLEAN_MAX = 16 * 2 ** 20, CUT = KEEP_HEAD + KEEP_TAIL + 200;
export function pruneOut(dir, keep = OUT_FILES) {
  let list = [];
  try {
    list = fs.readdirSync(dir).filter(n => /^(cmd|mcp)-[\w.-]+\.(log|txt)$/.test(n))
      .map(n => { const p = path.join(dir, n); try { const st = fs.lstatSync(p); return st.isFile() ? { p, t: st.mtimeMs } : null; } catch { return null; } }).filter(Boolean);
  } catch { return; }
  list.sort((a, b) => b.t - a.t);
  const old = Date.now() - OUT_DAYS * 864e5;
  list.forEach((x, i) => { if (i >= keep || x.t < old) try { fs.unlinkSync(x.p); } catch {} });
}
/* новый файл для вывода: { f, fd } или null (тогда просто без файла). Папки, которые пришлось создать, — как рабочая
   папка (setgid, rwx владельцу и группе): файлы туда кладут и исполнитель (команды), и сервер (ответы MCP).
   Папка принадлежит агенту, поэтому ей не доверяем (как в files.js): симлинком её могли увести за пределы рабочей папки
   root — тогда не создаём, не чистим и не пишем ничего; файл — только новый (O_EXCL|O_NOFOLLOW), и где он оказался на
   самом деле, проверяем по открытому дескриптору */
const inRoot = (p, root) => p === root || p.startsWith(root.endsWith(path.sep) ? root : root + path.sep);
const realOf = p => { try { return fs.realpathSync(p); } catch { return null; } };
const fdReal = fd => { try { return fs.readlinkSync('/proc/self/fd/' + fd); } catch { return null; } };
export function outFile(dir, kind = 'cmd', ext = 'log', root = CFG.work) {
  if (typeof dir !== 'string' || !path.isAbsolute(dir) || dir.includes('\0')) return null;
  try {
    const R = realOf(root);
    if (!R) return null;
    /* то, что уже есть на пути, — внутри root (сюда же попадёт и симлинк: realpath его раскроет) */
    let a = dir;
    for (;;) { try { fs.lstatSync(a); break; } catch { if (a === path.dirname(a)) return null; a = path.dirname(a); } }
    const ra = realOf(a);
    if (!ra || !inRoot(ra, R)) return null;
    const first = fs.mkdirSync(dir, { recursive: true, mode: 0o2770 });
    if (first) for (let d = dir; ; d = path.dirname(d)) { try { fs.chmodSync(d, 0o2770); } catch {} if (d === first || d === path.dirname(d)) break; }
    const real = realOf(dir);
    if (!real || !inRoot(real, R)) return null;
    pruneOut(real, OUT_FILES - 1);
    const name = kind + '-' + new Date().toISOString().replace(/[:T]/g, '-').slice(0, 19) + '-' + crypto.randomBytes(3).toString('hex') + '.' + ext;
    const fd = fs.openSync(path.join(real, name), fs.constants.O_WRONLY | fs.constants.O_CREAT | fs.constants.O_EXCL | fs.constants.O_NOFOLLOW, 0o660);
    const at = fdReal(fd);
    if (at && !inRoot(at, R)) { try { fs.closeSync(fd); } catch {} try { fs.unlinkSync(at); } catch {} return null; }
    return { f: path.join(dir, name), fd };
  } catch { return null; }
}

/* текст целиком → файл в dir: путь или null */
export function saveOut(dir, text, kind = 'mcp', ext = 'txt', root = CFG.work) {
  const o = outFile(dir, kind, ext, root);
  if (!o) return null;
  try { fs.writeSync(o.fd, String(text).slice(0, OUT_MAX)); return o.f; }
  catch { try { fs.unlinkSync(o.f); } catch {} return null; }
  finally { try { fs.closeSync(o.fd); } catch {} }
}

export function execCommand({ cmd, cwd, timeout, out: outDir, root = CFG.work }, done) {
  const home = os.homedir();
  let dir = cwd && fs.existsSync(cwd) ? cwd : home;
  const sec = Math.min(Math.max(+timeout || 120, 1), 3600);
  const cwdf = path.join(os.tmpdir(), '.personalcomputer-cwd-' + crypto.randomBytes(6).toString('hex'));
  const env = { ...agentEnv(home), PERSONALCOMPUTER_CMD: String(cmd), PERSONALCOMPUTER_CWDF: cwdf };
  let head = '', tail = '', total = 0, timedOut = false, killed = false, finished = false, killT;
  /* файл с полным выводом — как только вывод перерос то, что уйдёт модели (до этого всё лежит в head) */
  let full = null, tried = false, fsz = 0, over = false;
  const put = d => {
    if (!full || over) return;
    const b = typeof d === 'string' ? Buffer.from(d) : d;
    if (fsz + b.length > OUT_MAX) { over = true; return; }
    try { fs.writeSync(full.fd, b); fsz += b.length; } catch { over = true; }
  };
  const t0 = Date.now();
  let ch;
  try {
    ch = spawn(SHELL, ['-c', SCRIPT], { cwd: dir, env, detached: true, stdio: ['ignore', 'pipe', 'pipe'] });
  } catch (e) {
    done({ out: 'Ошибка запуска: ' + e.message, code: -1, cwd: dir });
    return { kill() {} };
  }
  const scr = mirror(cmd, dir); /* показать команду и вывод в терминале (если он открыт) */
  const dec = new StringDecoder('utf8');
  const onData = b => {
    const s = b.toString('utf8'); total += s.length;
    scr?.out(dec.write(b));
    if (full) put(b);
    if (head.length < MEM) head += s; else { tail += s; if (tail.length > MEM) tail = tail.slice(-MEM / 2); }
    if (!tried && outDir && total > CUT && head.length < MEM) { tried = true; full = outFile(outDir, 'cmd', 'log', root); put(head); }
  };
  ch.stdout.on('data', onData); ch.stderr.on('data', onData);
  const group = sig => { try { process.kill(-ch.pid, sig); } catch { try { ch.kill(sig); } catch {} } };
  const stop = why => {
    if (finished) return;
    if (why === 'time') timedOut = true; else killed = true;
    group('SIGTERM');
    killT = setTimeout(() => group('SIGKILL'), 3000);
  };
  const to = setTimeout(() => stop('time'), sec * 1000);
  const finish = (code, signal) => {
    if (finished) return; finished = true;
    clearTimeout(to); clearTimeout(killT);
    /* фоновые процессы (cmd &) могут держать вывод открытым — не ждём их */
    ch.stdout.destroy(); ch.stderr.destroy();
    let newCwd = dir;
    try { const p = fs.readFileSync(cwdf, 'utf8').trim(); if (p && fs.existsSync(p)) newCwd = p; } catch {}
    try { fs.unlinkSync(cwdf); } catch {}
    let out = cleanOut(head + tail).replace(/\s+$/, ''), file = null;
    if (full) {
      try { if (over) fs.writeSync(full.fd, '\n…[вывод длиннее ' + OUT_MAX / 2 ** 20 + ' МБ — дальше не сохранён]\n'); fs.closeSync(full.fd); } catch {}
      /* без цветов и перерисовок прогресс-баров — как то, что видит модель; после чистки вывод влез целиком — файл не нужен */
      try {
        if (out.length <= CUT) fs.unlinkSync(full.f);
        else { if (fsz <= CLEAN_MAX) fs.writeFileSync(full.f, cleanOut(fs.readFileSync(full.f, 'utf8'))); file = full.f; }
      } catch { file = null; }
    }
    if (out.length > CUT)
      out = out.slice(0, KEEP_HEAD) + `\n…(пропущено ${out.length - KEEP_HEAD - KEEP_TAIL} символов${file ? '; весь вывод — в файле ' + file + ': read_file с offset или grep' : ''})…\n` + out.slice(-KEEP_TAIL);
    const res = { out, code: code ?? (signal ? 128 + (os.constants.signals[signal] || 0) : -1), signal, cwd: newCwd, timedOut, killed, ms: Date.now() - t0, bytes: total, ...(file ? { file } : {}) };
    scr?.end(res);
    done(res);
  };
  ch.on('exit', (code, signal) => setTimeout(() => finish(code, signal), 120));
  ch.on('error', e => { onData(Buffer.from('Ошибка: ' + e.message)); finish(-1); });
  return { kill: () => stop('kill') };
}

/* долгий процесс (stdio-сервер MCP): stdin — наш, stdout — построчно, stderr — хвост для сообщения об ошибке */
const MAX_LINE = 16 * 2 ** 20;
export function spawnProcess({ cmd, cwd, env }, onLine, onExit) {
  const home = os.homedir();
  const dir = cwd && fs.existsSync(cwd) ? cwd : home;
  const extra = {};
  for (const [k, v] of Object.entries(env && typeof env === 'object' ? env : {})) if (/^[A-Za-z_][A-Za-z0-9_]*$/.test(k) && !/^PERSONALCOMPUTER_/.test(k)) extra[k] = String(v);
  let ch, out = '', err = '', finished = false, killT;
  const dec = new StringDecoder('utf8');
  try {
    ch = spawn(SHELL, ['-c', 'eval "$PERSONALCOMPUTER_CMD"'], { cwd: dir, env: { ...agentEnv(home), ...extra, PERSONALCOMPUTER_CMD: String(cmd) }, detached: true, stdio: ['pipe', 'pipe', 'pipe'] });
  } catch (e) {
    setImmediate(() => onExit(-1, 'Ошибка запуска: ' + e.message));
    return { write() {}, kill() {} };
  }
  const group = sig => { try { process.kill(-ch.pid, sig); } catch { try { ch.kill(sig); } catch {} } };
  const kill = () => { if (finished || killT) return; group('SIGTERM'); killT = setTimeout(() => group('SIGKILL'), 3000); };
  ch.stdout.on('data', b => {
    out += dec.write(b);
    if (out.length > MAX_LINE) { out = ''; err += '\n[слишком длинная строка вывода]'; kill(); return; }
    let i;
    while ((i = out.indexOf('\n')) >= 0) { const l = out.slice(0, i).replace(/\r$/, ''); out = out.slice(i + 1); if (l.trim()) onLine(l); }
  });
  ch.stderr.on('data', b => { err = (err + b.toString('utf8')).slice(-4000); });
  ch.stdin.on('error', () => {});
  ch.on('error', e => { err += '\nОшибка: ' + e.message; });
  /* stderr дочитываем чуть позже: в нём причина падения */
  ch.on('exit', (code, signal) => setTimeout(() => {
    if (finished) return; finished = true; clearTimeout(killT);
    ch.stdout.destroy(); ch.stderr.destroy();
    onExit(code ?? (signal ? 128 + (os.constants.signals[signal] || 0) : -1), cleanOut(err).trim().slice(-1500));
  }, 120));
  return { write: d => { if (!finished && ch.stdin.writable) ch.stdin.write(String(d)); }, kill };
}

let infoCache = null;
export function sysInfo() {
  if (infoCache) return infoCache;
  let osName = os.type();
  try {
    const t = fs.readFileSync('/etc/os-release', 'utf8');
    osName = (t.match(/^PRETTY_NAME="?([^"\n]*)"?/m) || [])[1] || osName;
  } catch {}
  const has = c => { try { execFileSync(SHELL, ['-c', 'command -v ' + c], { stdio: 'ignore' }); return true; } catch { return false; } };
  const pm = ['apt-get', 'dnf', 'yum', 'apk', 'pacman', 'zypper'].find(has) || '';
  let sudo = false;
  if (has(CFG.sudo)) try { execFileSync(CFG.sudo, ['-n', 'true'], { stdio: 'ignore', timeout: 5000 }); sudo = true; } catch {}
  infoCache = {
    os: osName, kernel: os.release(), arch: os.arch(), shell: SHELL, user: os.userInfo().username,
    home: os.homedir(), pm, sudo, root: process.getuid?.() === 0, cpus: os.cpus().length,
    mem: Math.round(os.totalmem() / 2 ** 20), tools: ['git', 'python3', 'curl', 'tmux', 'docker'].filter(has),
  };
  return infoCache;
}

/* ---------- файловые инструменты при полном доступе ----------
   Сначала — от имени personalcomputer-agent (файлы в рабочих папках остаются его). Не хватило прав, а у агента root
   (sudo без пароля) — тот же fileOp ещё раз от root: sudo node personalcomputer.js fileop, запрос JSON на stdin, ответ на stdout.
   Так правка /etc/nginx/… через edit_file работает так же, как через «sudo tee». В разработке — только с PERSONALCOMPUTER_AGENT_SUDO=1 */
const PERSONALCOMPUTER_JS = fileURLToPath(new URL('../personalcomputer.js', import.meta.url));
const DENIED = new Set(['EACCES', 'EPERM']);
const rootFiles = () => (CFG.agentSudo || !CFG.dev) && process.getuid?.() !== 0 && sysInfo().sudo;

/* sudo node personalcomputer.js <cmd>: запрос — на stdin; ответ — JSON на stdout (fsget — заголовок и байты, см. agentFsOpen) */
function spawnRoot(cmd) {
  return spawn(CFG.sudo, ['-n', '--', process.execPath, PERSONALCOMPUTER_JS, cmd], { cwd: os.homedir(), stdio: ['pipe', 'pipe', 'pipe'] });
}
function rootJson(cmd, q, body) {
  return new Promise((ok, no) => {
    let ch, out = '', err = '';
    try { ch = spawnRoot(cmd); } catch (e) { return no(e); }
    const t = body ? null : setTimeout(() => { try { ch.kill('SIGKILL'); } catch {} }, 120e3);
    ch.stdout.on('data', d => { out += d; });
    ch.stderr.on('data', d => { err = (err + d).slice(-2000); });
    ch.stdin.on('error', () => {});
    ch.on('error', e => { clearTimeout(t); no(e); });
    ch.on('close', code => {
      clearTimeout(t);
      let r = null; try { r = JSON.parse(out); } catch {}
      if (r && typeof r === 'object') ok(r); else no(new Error(cleanOut(err).trim().split('\n').pop() || 'sudo завершился с кодом ' + code));
    });
    if (!body) return ch.stdin.end(JSON.stringify(q));
    /* загрузка от root: заголовок, потом байты */
    ch.stdin.write(JSON.stringify(q) + '\n');
    pipeline(body, ch.stdin, e => { if (e) try { ch.kill('SIGKILL'); } catch {} });
  });
}
const fileOpAsRoot = q => rootJson('fileop', q);

export async function agentFileOp(q) {
  const r = await fileOp(q);
  if (!DENIED.has(r.code) || !rootFiles()) return r;
  /* путь — уже готовый: у root другой HOME, а «~» и относительные пути — от папки агента */
  let r2;
  try { r2 = await fileOpAsRoot({ ...q, path: resolvePath(q.path, q.cwd) }); }
  catch (e) { return { ...r, err: r.err + ` (повторить от root не вышло: ${e.message})` }; }
  if (r2.text && q.fop !== 'read') r2.text += '\n[сделано от root: прав personalcomputer-agent не хватило]';
  return { ...r2, root: true };
}

/* ---------- проводник (fsx.js) с тем же повтором от root ----------
   Пути заранее делаем абсолютными: у root другой HOME. Удалять и уносить домашнюю папку агента нельзя и от root. */
const denied = r => DENIED.has(r.code) || (Array.isArray(r.errors) && r.errors.some(e => DENIED.has(e.code)));
function fsAbs(q) {
  const a = { ...q, keep: [os.homedir()] };
  for (const k of ['path', 'dest', 'dir']) if (typeof a[k] === 'string' && a[k].trim()) a[k] = resolvePath(a[k], q.cwd);
  if (Array.isArray(a.paths)) a.paths = a.paths.filter(x => typeof x === 'string').map(x => resolvePath(x, q.cwd));
  delete a.signal; delete a.id; delete a.op;
  return a;
}

export async function agentFsOp(q) {
  const a = fsAbs(q), r = await fsOp({ ...a, signal: q.signal });
  if (!denied(r) || !rootFiles()) return r;
  try {
    if (!Array.isArray(r.errors)) return { ...await rootJson('fsop', a), root: true };
    /* несколько путей: от root повторяем только те, где не хватило прав */
    const again = r.errors.filter(e => DENIED.has(e.code)).map(e => e.path);
    const r2 = await rootJson('fsop', { ...a, paths: again });
    if (r2.err) return r;
    return { done: [...r.done, ...(r2.done || []).map(x => ({ ...x, root: true }))], errors: [...r.errors.filter(e => !DENIED.has(e.code)), ...(r2.errors || [])], root: true };
  } catch (e) { return { ...r, err: r.err ? r.err + ` (повторить от root не вышло: ${e.message})` : r.err }; }
}

/* поток байтов: {head, stream} или {err} */
export async function agentFsOpen(q) {
  const a = fsAbs(q), r = await fsOpen(a);
  if (!DENIED.has(r.code) || !rootFiles()) return r;
  let ch;
  try { ch = spawnRoot('fsget'); } catch { return r; }
  ch.stdin.on('error', () => {}); ch.stderr.resume();
  ch.on('error', () => {});
  ch.stdin.end(JSON.stringify(a));
  try {
    const { head, stream } = await readHead(ch.stdout);
    if (head.err) { try { ch.kill('SIGKILL'); } catch {} return head; }
    stream.once('close', () => { try { ch.kill('SIGKILL'); } catch {} });
    return { head: { ...head, root: true }, stream };
  } catch (e) { try { ch.kill('SIGKILL'); } catch {} return { ...r, err: r.err + ` (повторить от root не вышло: ${e.message})` }; }
}

/* загрузка: права проверяются до чтения тела — не хватило, тело целиком уходит root-помощнику */
export async function agentFsPut(q, src) {
  const a = fsAbs(q), prep = await fsPrepPut(a);
  if (!DENIED.has(prep.code) || !rootFiles()) return fsPut(a, src, prep);
  try { return { ...await rootJson('fsput', a, src), root: true }; }
  catch (e) { src.resume?.(); return { ...prep, err: prep.err + ` (повторить от root не вышло: ${e.message})` }; }
}

/* сырое соединение: get — отдать байты, put — принять ровно size байт и ответить итогом */
async function rawConn(conn, m, rest) {
  conn.on('error', () => {});
  if (m.op === 'get') {
    const r = await agentFsOpen(m);
    if (r.err || !r.stream) return conn.end(JSON.stringify({ err: r.err || 'не открылся', code: r.code }) + '\n');
    conn.write(JSON.stringify(r.head) + '\n');
    pipeline(r.stream, conn, () => {});
    return;
  }
  const r = await agentFsPut(m, bodyOf(conn, rest, Math.max(0, Math.floor(+m.size || 0))));
  if (!conn.destroyed) conn.end(JSON.stringify(r) + '\n');
}

/* ---------- служба: unix-сокет ---------- */
export function startRunner(sock) {
  try { fs.unlinkSync(sock); } catch {}
  const srv = net.createServer(conn => {
    const jobs = new Map();
    let first = true;
    const send = o => { if (!conn.destroyed) conn.write(JSON.stringify(o) + '\n'); };
    lines(conn, (m, rest) => {
      /* сырое соединение проводника — только первым сообщением */
      if (first && (m.op === 'get' || m.op === 'put')) { rawConn(conn, m, rest).catch(() => conn.destroy()); return true; }
      first = false;
      if (m.op === 'exec' && !jobs.has(m.id)) {
        jobs.set(m.id, execCommand(m, r => { jobs.delete(m.id); send({ id: m.id, op: 'done', ...r }); }));
      } else if (m.op === 'spawn' && !jobs.has(m.id)) {
        jobs.set(m.id, spawnProcess(m, line => send({ id: m.id, op: 'line', line }), (code, err) => { jobs.delete(m.id); send({ id: m.id, op: 'exit', code, err }); }));
      } else if (m.op === 'file') {
        agentFileOp(m).then(r => send({ ...r, id: m.id, op: 'file' }), e => send({ id: m.id, op: 'file', err: e.message }));
      } else if (m.op === 'fs' && !jobs.has(m.id)) {
        const ac = new AbortController();
        jobs.set(m.id, { kill: () => ac.abort() });
        agentFsOp({ ...m, signal: ac.signal }).then(r => r, e => ({ err: e.message })).then(r => { jobs.delete(m.id); send({ ...r, id: m.id, op: 'fs' }); });
      } else if (m.op === 'write') jobs.get(m.id)?.write?.(m.data);
      else if (m.op === 'kill') jobs.get(m.id)?.kill();
      else if (m.op === 'info') send({ id: m.id, op: 'info', ...sysInfo() });
      else if (m.op === 'penv') setProxyEnv(m.env);
    });
    /* сервер отключился (перезапуск) — его команды больше никто не ждёт */
    const drop = () => { for (const j of jobs.values()) j.kill(); jobs.clear(); };
    conn.on('close', drop); conn.on('error', drop);
  });
  const old = process.umask(0o007);
  srv.listen(sock, () => {
    process.umask(old);
    try { fs.chmodSync(sock, 0o660); } catch {}
    console.log('runner: слушаю', sock, 'как', os.userInfo().username);
  });
  return srv;
}
