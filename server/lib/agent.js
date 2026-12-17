/* Агент Personal Computer на сервере. Работа не зависит от браузера: чат только подписывается на события.
   Состояние чата (история для модели + журнал для экрана) лежит на диске и переживает перезапуск сервера:
   незаконченная задача после рестарта продолжается сама. */
import { EventEmitter } from 'node:events';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { CFG } from './config.js';
import { Doc, ensureDir, rid, writeJSONSync, readJSON } from './store.js';
import { runCmd, fileCmd, agentInfo } from './runner-client.js';
import { userDir, pullFile, storeFile, dropFids, sz } from './files.js';
import { apiFetch, cfBlock, cfMessage, silence, idleText } from './net.js';
import { agentNote } from './proxy.js';
import { isQwen, turn as qwenTurn, ask as qwenAsk, renew as qwenRenew, tokenLeft, parseToken, QWEN_BASE, CHECK as QW_CHECK } from './qwen.js';
import { isDeepSeek, turn as dsTurn, ask as dsAsk, parseToken as dsParse, signin as dsSignin, forget as dsForget, DS_BASE, CHECK as DS_CHECK } from './deepseek.js';
import { unseal } from './store.js';
import * as CO from './coarena.js';
import * as KR from './kiro.js';
import * as AG from './antigravity.js';
import * as ZC from './zcode.js';
import * as OC from './opencode.js';
import * as DSA from './dsapi.js';
import * as NV from './nvidia.js';
import * as GM from './gemini.js';
import * as TR from './tokenrouter.js';
import { deviceId as dsDeviceId } from './webcheck.js';
/* веб-чаты по токену аккаунта (Qwen, DeepSeek): свой протокол, история живёт на сайте, файлы уходят туда целиком */
const isWeb = base => isQwen(base) || isDeepSeek(base);
import { agentExt, extTool, mcpCall, MANAGE_TOOLS, EXT_TOOLS, BUILTIN, mcpPublic, skillList, tokens, setPresetSeed, presetsOff } from './ext.js';
import * as SA from './subagent.js';
import * as CP from './compact.js';

import { SYS_PROMPT as DEF_SYS_TEXT } from './sysprompt.js';
export const DEF_SYS = DEF_SYS_TEXT;
/* прежние подсказки по умолчанию: кто их не менял (сохранил как было), получает новую */
export const OLD_SYS = new Set(['Тебя зовут Personal Computer — ты ламповый пиксельный компьютер-помощник. Общайся тепло, по-доброму и чуть игриво (максимум один короткий смайл вроде ^_^ или «~» на ответ), но без лишней болтовни. Отвечай максимально коротко: одно-два предложения, а если хватает слова или числа — только им. Без вступлений, пересказа вопроса, пояснений и предложений помощи в конце. Делай строго то, что попросили, и ничего сверх этого: не добавляй советов и «бонусов», не выполняй лишних действий, не улучшай и не исправляй то, о чём не просили, не задавай уточняющих вопросов без крайней необходимости. У тебя есть доступ к настоящему Linux-серверу через инструмент run_command. Используй его, только когда нужно проверить факт или выполнить просьбу, а не угадывать. Не показывай команды и сырой вывод, если пользователь сам не просил, — только итог простыми словами. Отвечай на языке пользователя.', 'Тебя зовут Мочи — ты милый пиксельный зверёк-помощник. Общайся тепло, по-доброму и чуть игриво (максимум один короткий смайл вроде ^_^ или «~» на ответ), но без лишней болтовни. Отвечай максимально коротко: одно-два предложения, а если хватает слова или числа — только им. Без вступлений, пересказа вопроса, пояснений и предложений помощи в конце. Делай строго то, что попросили, и ничего сверх этого: не добавляй советов и «бонусов», не выполняй лишних действий, не улучшай и не исправляй то, о чём не просили, не задавай уточняющих вопросов без крайней необходимости. У тебя есть доступ к настоящему Linux-серверу через инструмент run_command. Используй его, только когда нужно проверить факт или выполнить просьбу, а не угадывать. В поле action кратко и по-человечески пиши, что делаешь. Не показывай команды и сырой вывод, если пользователь сам не просил, — только итог простыми словами. Отвечай на языке пользователя.']);
/* что умеет показывать веб-чат — модель должна знать, чтобы рисовать таблицы и схемы, а не ASCII-картинки */
const FMT = 'Оформление: чат показывает Markdown — заголовки, списки, таблицы, цитаты и врезки (> [!NOTE], > [!TIP], > [!WARNING]), `код` и блоки кода с языком, формулы LaTeX ($…$, $$…$$), схемы и графики в блоке ```mermaid (flowchart, sequenceDiagram, classDiagram, stateDiagram, erDiagram, gantt, pie, xychart-beta, quadrantChart, radar-beta, sankey-beta, treemap-beta, timeline, mindmap, journey, gitGraph, kanban, block-beta, packet-beta, architecture-beta, requirementDiagram, C4Context). Пользуйся этим, только когда правда помогает: сравнение — таблицей, процесс или связи — схемой, числа и динамика — графиком (xychart-beta, pie), сроки — gantt, вычисления — формулой. Короткий ответ оставляй простым текстом.';
/* think — размышление у Qwen и DeepThink у DeepSeek; effort — уровень размышления у Coarena ('' — как решит модель; см. coarena.js) */
/* subProvider / subModel — субагент по умолчанию ('' — как у главного агента), subMaxSteps — его лимит шагов (см. subagent.js) */
export const DEF_SETTINGS = { base: 'https://api.openai.com/v1', key: '', model: 'gpt-4o-mini', sys: DEF_SYS, vis: true, stepLimit: true, maxSteps: CFG.maxSteps, think: false, effort: '',
  subProvider: '', subModel: '', subMaxSteps: SA.DEF_SUB_STEPS };
/* лимит шагов подряд (настройки → Модель): число от 1 до MAX_STEPS */
export const MAX_STEPS = 10000;
/* пауза между шагами — у каждого провайдера своя (provs[адрес] = { …, pause, pauseSec }): например, чтобы не упираться
   в лимит запросов в минуту. pauseSec — секунды, от 0.1 до MAX_PAUSE; выключена — 0 */
export const MAX_PAUSE = 3600;
export const pauseOf = S => {
  const p = S?.provs?.[String(S.base || '').trim().replace(/\/+$/, '')];
  const n = +p?.pauseSec;
  return p?.pause && n > 0 ? Math.min(n, MAX_PAUSE) : 0;
};

/* к модулю Telegram (он подключается сам, чтобы не было кольцевых импортов); models — списки моделей провайдеров (server.js) */
export const hooks = { tg: null, models: null };

const RUN_TOOL = { type: 'function', function: { name: 'run_command', description: 'Выполнить shell-команду (bash) на Linux-сервере и получить вывод и код выхода. Каждый вызов — новая оболочка: текущая папка сохраняется, переменные окружения — нет.',
  parameters: { type: 'object', properties: {
    action: { type: 'string', description: 'Что ты делаешь сейчас — для пользователя: 2–6 слов на его языке, например «Проверяю версию ядра». Без команд и технических деталей.' },
    command: { type: 'string', description: 'Команда' },
    timeout: { type: 'number', description: 'Таймаут, сек (по умолчанию 120, максимум 3600). Для более долгого — запуск в фоне через nohup.' } }, required: ['action', 'command'] } } };
/* файлы: читать, править и создавать без cat/sed/heredoc (см. fileops.js — там же все проверки) */
const P_PATH = { type: 'string', description: 'Путь к файлу: абсолютный или от текущей папки' };
const READ_TOOL = { type: 'function', function: { name: 'read_file', description: 'Прочитать текстовый файл. Строки выводятся как «номер<TAB>текст» — номер и табуляция не часть файла. Длинный файл — частями: внизу подсказка, с какого offset продолжить. Для папки — её содержимое. Поиск по файлам — run_command (grep -rn, find).',
  parameters: { type: 'object', properties: {
    path: P_PATH,
    offset: { type: 'integer', description: 'С какой строки начать (с 1); отрицательный — последние строки (-50 — хвост лога)' },
    limit: { type: 'integer', description: 'Сколько строк показать (по умолчанию до 1000)' } }, required: ['path'] } } };
const P_EDIT = {
  old_string: { type: 'string', description: 'Точный текст, который нужно заменить' },
  new_string: { type: 'string', description: 'Текст на замену (пустой — удалить)' },
  replace_all: { type: 'boolean', description: 'true — заменить все вхождения' } };
const EDIT_TOOL = { type: 'function', function: { name: 'edit_file', description: 'Точечно изменить текстовый файл: заменить old_string на new_string. old_string копируй из read_file точно — с отступами, без номеров строк; он должен встречаться в файле один раз (добавь соседние строки для однозначности) или replace_all: true. Несколько правок одного файла — одним вызовом через edits: по порядку, все или ни одной. В ответе — изменённые строки с соседними, перечитывать файл не нужно.',
  parameters: { type: 'object', properties: { path: P_PATH, ...P_EDIT,
    edits: { type: 'array', description: 'Несколько правок {old_string, new_string, replace_all} вместо одной', items: { type: 'object', properties: { old_string: { type: 'string' }, new_string: { type: 'string' }, replace_all: { type: 'boolean' } }, required: ['old_string', 'new_string'] } } }, required: ['path'] } } };
const WRITE_TOOL = { type: 'function', function: { name: 'write_file', description: 'Создать файл (недостающие папки создаются) или целиком заменить его содержимое. Существующий файл сначала прочитай через read_file; для частичных изменений используй edit_file — он дешевле и надёжнее. Пиши содержимое полностью, без сокращений вроде «… остальное без изменений».',
  parameters: { type: 'object', properties: { path: P_PATH, content: { type: 'string', description: 'Полное содержимое файла' } }, required: ['path', 'content'] } } };
const FILE_TOOLS = new Set(['read_file', 'edit_file', 'write_file']);
/* картинка с диска → модели: результат инструмента бывает только текстом, поэтому сама картинка приходит
   следующим сообщением (как вложение пользователя) — так её видят все OpenAI-совместимые модели со зрением */
const VIEW_TOOL = { type: 'function', function: { name: 'view_image', description: 'Посмотреть картинку с сервера своими глазами: фото, скриншот, график, схему (PNG, JPEG, GIF, WebP до 8 МБ). Картинка придёт следующим сообщением. Другие форматы (SVG, PDF, HEIC, BMP) сначала сконвертируй в PNG через run_command.',
  parameters: { type: 'object', properties: { path: P_PATH }, required: ['path'] } } };
const SEND_TOOL = { type: 'function', function: { name: 'send_file', description: 'Передать пользователю файл с сервера: в чате появится карточка с кнопкой «Скачать» (и файл придёт в Telegram, если он подключён и пользователь не в чате). Используй, когда результат — файл (документ, архив, картинка, таблица, скрипт), а не текст. Один вызов — один файл; несколько файлов упакуй в архив (tar czf). Файл должен лежать в рабочей папке.',
  parameters: { type: 'object', properties: {
    path: { type: 'string', description: 'Путь к файлу (абсолютный или относительно текущей папки), например outbox/report.pdf' },
    name: { type: 'string', description: 'Имя файла для пользователя (необязательно)' },
    note: { type: 'string', description: 'Короткая подпись на языке пользователя (необязательно)' } }, required: ['path'] } } };
export const TG_TOOLS = [
  { type: 'function', function: { name: 'telegram_connect', description: 'Подключить Telegram-бота для управления Personal Computer и уведомлений. Нужен токен бота от @BotFather. Возвращает ссылку, по которой пользователь привязывает свой Telegram (её обязательно передай пользователю).',
    parameters: { type: 'object', properties: { token: { type: 'string', description: 'Токен бота вида 123456789:AA…' } }, required: ['token'] } } },
  { type: 'function', function: { name: 'telegram_status', description: 'Узнать, подключён ли Telegram: имя бота, привязан ли чат пользователя, режим уведомлений. Может выдать новую ссылку для привязки.',
    parameters: { type: 'object', properties: { new_link: { type: 'boolean', description: 'true — выдать новую ссылку привязки' } } } } },
  { type: 'function', function: { name: 'telegram_send', description: 'Отправить пользователю сообщение в Telegram (если бот подключён и привязан). Используй, когда пользователь просил уведомить его или прислать что-то в Telegram.',
    parameters: { type: 'object', properties: { text: { type: 'string', description: 'Текст сообщения' } }, required: ['text'] } } },
  { type: 'function', function: { name: 'telegram_notify_mode', description: 'Настроить, когда Personal Computer пишет в Telegram о завершении задач: away — только если пользователь не смотрит чат, always — всегда, off — никогда.',
    parameters: { type: 'object', properties: { mode: { type: 'string', enum: ['away', 'always', 'off'] } }, required: ['mode'] } } },
  { type: 'function', function: { name: 'telegram_disconnect', description: 'Отключить Telegram-бота от Personal Computer.', parameters: { type: 'object', properties: {} } } },
];

/* архив чата: что убрало сжатие контекста (старые сообщения, полные результаты инструментов). Модели инструмент
   показывается, только когда в архиве что-то есть (см. step) — до первого сжатия он не занимает места в запросе */
const SEARCH_TOOL = { type: 'function', function: { name: 'search_history', description: 'Найти в архиве этого чата то, что убрали из контекста при сжатии: старые сообщения пользователя и твои ответы, полный вывод команд, прочитанные файлы, страницы. query — слова для поиска (ищутся все); get — номер записи (из результатов поиска или из пометки «убран из контекста»), чтобы получить её целиком; offset — с какого символа продолжить длинную запись.',
  parameters: { type: 'object', properties: {
    query: { type: 'string', description: 'Что искать: слова, путь, команда, текст ошибки' },
    get: { type: 'integer', description: 'Номер записи архива — показать её целиком' },
    offset: { type: 'integer', description: 'С какого символа показывать запись (для длинных)' },
    limit: { type: 'integer', description: 'Сколько записей найти (по умолчанию 8, максимум 20)' } } } } };
/* встроенные инструменты, которые пользователь может выключить (Настройки → Инструменты) */
const GROUPS = { run_command: 'Сервер', send_file: 'Сервер', read_file: 'Файлы', view_image: 'Файлы', edit_file: 'Файлы', write_file: 'Файлы', mcp_manage: 'Расширения', skills_manage: 'Расширения',
  spawn_subagent: 'Субагенты', list_subagent_models: 'Субагенты', search_history: 'Память' };
const groupOf = n => GROUPS[n] || (n.startsWith('telegram_') ? 'Telegram' : 'Другое');
const builtins = () => [RUN_TOOL, READ_TOOL, VIEW_TOOL, EDIT_TOOL, WRITE_TOOL, SEND_TOOL, ...TG_TOOLS, ...SA.SUB_TOOLS, SEARCH_TOOL];
/* встроенные включает и выключает только пользователь: агенту об этом нужно знать, чтобы не пытаться обойти */
for (const t of [...builtins(), ...MANAGE_TOOLS]) BUILTIN.add(t.function.name);
const isOn = (S, n) => (S.tools || {})[n] !== false;

/* поиск в интернете раньше был встроенным (выключался в настройках модели и среди встроенных инструментов),
   теперь это предустановленный MCP-сервер: при его появлении переносим прежний выбор пользователя */
setPresetSeed((u, name, P) => {
  const v = getChat(u).set.v, t = v.tools || {};
  return name === 'search' ? { on: v.search !== false, off: (P.legacy || []).filter(n => t[n] === false) } : {};
});

/* что видит пользователь в настройках: все инструменты, их состояние и примерный «вес» в каждом запросе */
export async function toolCatalog(chat) {
  const S = chat.settings();
  const row = t => ({ name: t.function.name, group: groupOf(t.function.name), desc: t.function.description.split(/(?<=[.!?])\s/)[0].slice(0, 200), on: isOn(S, t.function.name), size: tokens(t) });
  return { builtin: [...builtins(), ...MANAGE_TOOLS].map(row), mcp: mcpPublic(chat.u), presets: presetsOff(chat.u), skills: await skillList(chat.u) };
}
export function setTools(chat, m) {
  const t = chat.set.v.tools ||= {};
  for (const [n, on] of Object.entries(m || {})) if (/^[\w-]{1,64}$/.test(n)) { if (on) delete t[n]; else t[n] = false; }
  chat.set.save();
}

/* Объяснение шага для пользователя: у run_command оно своё (action), остальным инструментам (файлы, поиск, MCP, навыки)
   добавляем такое же поле action. Его текст — подпись шага в облачке над компьютером и в журнале; самому инструменту
   поле не передаём (MCP-сервер о нём не знает). Инструменты со своим параметром action (mcp_manage, skills_manage) не трогаем */
const ACTION = { type: 'string', description: 'Что ты делаешь сейчас — для пользователя: 2–6 слов на его языке. Без технических деталей.' };
function withAction(tools) {
  const said = new Set();
  const out = tools.map(t => {
    const f = t.function, ps = f.parameters || {}, pr = ps.properties || {};
    if (pr.action || (ps.type && ps.type !== 'object')) return t;
    said.add(f.name);
    const req = BUILTIN.has(f.name) ? ['action', ...(ps.required || []).filter(x => x !== 'action')] : ps.required;
    return { ...t, function: { ...f, parameters: { ...ps, type: 'object', properties: { action: ACTION, ...pr }, ...(req ? { required: req } : {}) } } };
  });
  return { tools: out, said };
}
const actionText = a => typeof a === 'string' ? a.replace(/\s+/g, ' ').trim().slice(0, 80) : '';

const tailLine = out => (String(out).split('\n').map(l => l.trim()).filter(l => l && !/^\[(код выхода|таймаут|прервано)/.test(l)).pop() || '').slice(0, 200);
/* чьи размышления лежат в истории: провайдер и модель (сменили модель — старые размышления ей не передаём) */
const rsKey = S => String(S.base || '').trim().replace(/\/+$/, '') + '|' + S.model;
/* настройки Google (Gemini API) активного провайдера: встроенные инструменты, кэш, скорость, свои лимиты (provs[адрес].gm) */
export const gmOpts = S => GM.optsOf((S.provs || {})[String(S.base || '').trim().replace(/\/+$/, '')]?.gm);
/* Google: запасные ключи провайдера (основной — S.key) */
export const gmKeys = S => (S.provs || {})[String(S.base || '').trim().replace(/\/+$/, '')]?.keys2 || [];
const argsOk = s => { try { const a = JSON.parse(s); return !!a && typeof a === 'object' && !Array.isArray(a); } catch { return false; } };
const sleep = (ms, sig) => new Promise(ok => { const t = setTimeout(ok, ms); sig?.addEventListener('abort', () => { clearTimeout(t); ok(); }, { once: true }); });
const abortErr = () => Object.assign(new Error('остановлено'), { name: 'AbortError' });
/* часовой пояс сервера для подсказки: «Europe/Moscow (UTC+3)» */
export function tzName(d = new Date()) {
  const off = -d.getTimezoneOffset(), a = Math.abs(off);
  const utc = 'UTC' + (off ? (off > 0 ? '+' : '-') + Math.floor(a / 60) + (a % 60 ? ':' + String(a % 60).padStart(2, '0') : '') : '');
  let z = ''; try { z = Intl.DateTimeFormat().resolvedOptions().timeZone || ''; } catch {}
  return z && !/^(Etc\/)?(UTC|GMT|Universal|Zulu)$/i.test(z) ? z + ' (' + utc + ')' : utc;
}

/* ---------- кэш провайдера ----------
   Провайдер (OpenAI, DeepSeek, Qwen, Gemini, Claude…) берёт из кэша — дешевле и быстрее — только начало запроса,
   совпадающее с прошлым запросом байт в байт. Поэтому начало держим неизменным: в подсказке нет часов и минут,
   а старая переписка из окна уходит не по одному сообщению, а сразу порцией.
   Окно — последние 40–59 сообщений пользователя: начало сдвигается на 20 раз в 20 сообщений, а не на каждом */
export const WIN = 40, WIN_STEP = 20, HIST_MAX = 80;
export const winStart = n => n > WIN ? Math.floor((n - WIN) / WIN_STEP) * WIN_STEP : 0;
/* сколько входа провайдер взял из кэша: { in, hit } или null, если он об этом не сообщает.
   OpenAI, OpenRouter, Qwen (DashScope) — prompt_tokens_details.cached_tokens, DeepSeek API — prompt_cache_hit_tokens, Kimi — cached_tokens */
export function cacheOf(u) {
  if (!u || typeof u !== 'object') return null;
  const inp = +u.prompt_tokens || +u.input_tokens || 0, d = u.prompt_tokens_details || u.input_tokens_details || {};
  const v = [d.cached_tokens, u.prompt_cache_hit_tokens, u.cached_tokens].find(x => x != null && x !== '' && Number.isFinite(+x));
  return v == null || !(inp > 0) ? null : { in: inp, hit: Math.max(0, Math.min(+v, inp)) };
}
/* usage ответа модели → { in, out, rs, hit, ck }: токены входа и выхода, из выхода — размышления, из входа — взято из кэша
   (ck — провайдер про кэш сообщает); null, если usage не прислали. Anthropic считает вход без кэша
   (input_tokens + cache_read + cache_creation), остальные — целиком (prompt_tokens, input_tokens у Responses API) */
export function usageOf(u) {
  if (!u || typeof u !== 'object') return null;
  const n = x => { x = +x; return Number.isFinite(x) && x > 0 ? Math.round(x) : 0; };
  const cr = n(u.cache_read_input_tokens), cw = n(u.cache_creation_input_tokens);
  const inp = n(u.prompt_tokens) || n(u.input_tokens) + cr + cw, out = n(u.completion_tokens) || n(u.output_tokens);
  if (!inp && !out) return null;
  const o = u.completion_tokens_details || u.output_tokens_details || {}, c = cacheOf(u);
  return { in: inp, out, rs: Math.min(out, n(o.reasoning_tokens) || n(u.reasoning_tokens)), hit: c ? c.hit : Math.min(inp, cr), ck: c || 'cache_read_input_tokens' in u ? 1 : 0 };
}
/* из чего состоит разговор в окне. msgs — то, что уходит модели (Chat.wire): токены (оценка по размеру) по видам — твои сообщения (user),
   ответы и вызовы модели (ai), результаты инструментов (res); pend — что добавили после последнего ответа модели (результаты свежих
   инструментов: она их ещё не получила), в виды не входит; top — самые тяжёлые куски разговора с подписью */
export function splitMsgs(msgs) {
  const sum = { user: 0, ai: 0, res: 0, sum: 0 }, items = [], fn = new Map(), tk = s => s ? tokens(s) : 0;
  let last = msgs.length, pend = 0;
  while (last > 0 && msgs[last - 1].role !== 'assistant') last--;
  for (const m of msgs) for (const c of m.tool_calls || []) fn.set(c.id, c.function);
  const text = c => typeof c === 'string' ? c : Array.isArray(c) ? c.map(p => typeof p?.text === 'string' ? p.text : '').join('') : '';
  const arg = s => {
    let a = {}; try { a = JSON.parse(s) || {}; } catch {}
    const v = a.path ?? a.command ?? (Array.isArray(a.urls) ? a.urls[0] : a.url) ?? (Array.isArray(a.search_queries) ? a.search_queries[0] : a.query ?? a.objective) ?? a.name
      ?? Object.values(a).find(x => typeof x === 'string' && x !== a.action) ?? a.action ?? '';
    return oneLine(v, 70);
  };
  const lab = f => f.name + (arg(f.arguments) ? ' · ' + arg(f.arguments) : '');
  msgs.forEach((m, i) => {
    const wait = i >= last, add = (k, n, label) => { if (wait) pend += n; else { sum[k] += n; if (n >= 150) items.push({ k, n, label }); } };
    if (m.role === 'tool') { const f = fn.get(m.tool_call_id); add('res', tk(text(m.content)), f ? lab(f) : 'результат инструмента'); }
    else if (m.role === 'assistant') {
      add('ai', tk(text(m.content)), 'ответ: «' + oneLine(text(m.content), 50) + '»');
      for (const c of m.tool_calls || []) add('ai', tk(c.function.name) + tk(c.function.arguments), 'вызов · ' + lab(c.function));
      const rz = m.reasoning_content || m.reasoning || m.reasoning_details;
      if (rz) add('ai', tk(typeof rz === 'string' ? rz : JSON.stringify(rz)), 'размышления');
    } else if (m._sum) add('sum', tk(text(m.content)), 'сводка ранней части разговора');
    else add('user', tk(text(m.content)) + (m._att || 0), 'ты: «' + oneLine(text(m.content), 50) + '»');
  });
  return { ...sum, pend, top: items.sort((a, b) => b.n - a.n).slice(0, 8) };
}
/* размеры окон моделей, которые удалось узнать из списков провайдера (OpenRouter и другие шлюзы присылают context_length) */
const CTXLEN = new Map();
export function noteCtx(base, list) {
  const b = String(base || '').trim().replace(/\/+$/, '');
  for (const m of Array.isArray(list) ? list : []) {
    const id = typeof m === 'object' && m ? m.id || m.name || m.model : null, n = +(m?.context_length || m?.context_window || m?.max_context_length || m?.max_model_len);
    if (typeof id === 'string' && n > 0) CTXLEN.set(b + '|' + id, Math.round(n));
  }
  while (CTXLEN.size > 4000) CTXLEN.delete(CTXLEN.keys().next().value);
}
/* окна, которые назвал сам провайдер в ошибке «разговор не влез» («maximum context length is 32768 tokens»):
   до перезапуска сервера сжатие считает от них, даже если каталог провайдера обещал больше (см. compact.js) */
const LEARNED = new Map();
const winKey = S => String(S.base || '').trim().replace(/\/+$/, '') + '|' + S.model;
export function learnedWin(S) { return LEARNED.get(winKey(S)) || 0; }
function learnWin(S, n) {
  if (!(n >= 1000)) return;
  LEARNED.delete(winKey(S)); LEARNED.set(winKey(S), Math.round(n));
  while (LEARNED.size > 500) LEARNED.delete(LEARNED.keys().next().value);
}
/* окно выбранной модели → { n, src }: api — сообщил провайдер, user — задал пользователь в сводке, n = 0 — неизвестно.
   Угадывать по названию не пытаемся: ошибка в «заполнено на 100%» хуже, чем честное «не знаю» */
export function ctxWindow(S) {
  const m = S.model, b = String(S.base || '').trim().replace(/\/+$/, '');
  const info = KR.isKiro(b) ? KR.modelInfo(m) : AG.isAntigravity(b) ? AG.modelInfo(m) : OC.isOpencode(b) ? OC.catInfo(m) || OC.modelInfo(m) : ZC.isZcode(b) ? ZC.modelInfo(m)
    : TR.isTokenRouter(b) ? TR.modelInfo(m) : NV.isNvidia(b) ? NV.modelInfo(m) : DSA.isDsApi(b) ? DSA.modelInfo(m) : GM.isGemini(b) ? GM.modelInfo(m) : CO.isCoarena(b) ? CO.modelInfo(m) : null;
  const mine = +(S.ctxWin || {})[b + '|' + m];
  if (mine > 0) return { n: Math.round(mine), src: 'user' };
  const n = Math.round(+info?.ctx || CTXLEN.get(b + '|' + m) || 0);
  return n > 0 ? { n, src: 'api' } : { n: 0, src: '' };
}
const hostOf = base => { try { return new URL(base).hostname.toLowerCase(); } catch { return ''; } };
/* подсказки кэшу в теле запроса (только тем, кто их понимает — чужое поле другой шлюз может и не принять):
   OpenAI — prompt_cache_key: запросы одного чата попадают на машину, где лежит его кэш;
   OpenRouter — session_id: запросы чата идут к тому же провайдеру модели (кэш у каждого свой); Claude без метки
   cache_control не кэширует вовсе — верхнеуровневая метка, OpenRouter сам ставит её на конец запроса и двигает дальше;
   Qwen на OpenRouter кэширует только помеченное — метка на системной подсказке (она с инструментами — самая большая
   неизменная часть). OpenAI, DeepSeek API и DashScope присылают в потоке usage (и с ним — сколько взято из кэша)
   только по stream_options.include_usage. key — случайный идентификатор чата, без имени и id пользователя */
const USAGE = { stream_options: { include_usage: true } };
export function cacheHints(base, model, key) {
  const h = hostOf(base), m = String(model || '').toLowerCase().replace(/^~/, '');
  if (h === 'api.deepseek.com' || DSA.isDsApi(base) || /^dashscope(-intl|-us)?\.aliyuncs\.com$/.test(h)) return { body: USAGE, sysMark: false };
  if (!key) return { body: h === 'api.openai.com' ? USAGE : {}, sysMark: false };
  if (h === 'api.openai.com') return { body: { prompt_cache_key: key, ...USAGE }, sysMark: false };
  if (h === 'openrouter.ai' || h.endsWith('.openrouter.ai')) {
    const claude = m.startsWith('anthropic/'), qwen = m.startsWith('qwen/');
    return { body: { session_id: key, ...(claude ? { cache_control: { type: 'ephemeral' } } : {}) }, sysMark: qwen };
  }
  return { body: {}, sysMark: false };
}
/* ждём операцию, но не дольше, чем до «Стопа»: агент останавливается сразу, а сама операция доделывается в фоне.
   Команду исполнитель добивает сам (SIGTERM, через 3 с — SIGKILL), запросы к модели и MCP получают тот же сигнал;
   а подключение к MCP или поиску (до 10–30 с) и упрямый процесс больше не держат «Стоп» */
const until = (p, sig) => new Promise((ok, no) => {
  const ab = () => no(abortErr());
  if (sig.aborted) ab(); else sig.addEventListener('abort', ab, { once: true });
  Promise.resolve(p).then(v => { sig.removeEventListener('abort', ab); ok(v); }, e => { sig.removeEventListener('abort', ab); no(e); });
});

/* сообщения во время работы: ждут в очереди и уходят модели между шагами — после ответов инструментов */
const MID = '[во время работы] ', MAX_QUEUE = 20;
const MID_SYS = '\nПользователь может писать тебе прямо во время работы: такие сообщения начинаются с «[во время работы]» и приходят между шагами. Это дополнение, уточнение, новая просьба или вопрос по ходу дела: учти его и продолжай задачу с поправкой на сказанное (новую просьбу выполни вместе с текущей или сразу после неё). На вопрос ответь коротко прямо сейчас и, если задача не закончена, продолжай работу. Просят остановиться, бросить задачу или сделать иначе — так и сделай.';

function labelFor(n, a) {
  let s;
  if (n === 'run_command') s = a.action || 'Работаю на сервере';
  else if (n === 'send_file') s = 'Отправляю файл: ' + (a.name || String(a.path || '').split('/').pop());
  else if (n === 'view_image') s = 'Смотрю картинку: ' + String(a.path || '').split('/').pop();
  else if (FILE_TOOLS.has(n)) s = { read_file: 'Читаю файл', edit_file: 'Правлю файл', write_file: 'Пишу файл' }[n] + ': ' + String(a.path || '').replace(/\/+$/, '').split('/').pop();
  else if (/(^|__)web_search$/.test(n)) { const q = Array.isArray(a.search_queries) ? a.search_queries[0] : a.objective; s = 'Ищу в интернете' + (q ? ': ' + q : ''); }
  else if (/(^|__)web_fetch$/.test(n)) { let h = ''; try { h = new URL([].concat(a.urls || [])[0]).hostname.replace(/^www\./, ''); } catch {} s = 'Читаю страницу' + (h ? ': ' + h : ''); }
  else if (n === 'telegram_connect') s = 'Подключаю Telegram';
  else if (n === 'telegram_send') s = 'Пишу в Telegram';
  else if (n.startsWith('telegram_')) s = 'Настраиваю Telegram';
  else if (n === 'skill') s = 'Читаю навык: ' + (a.name || '');
  else if (n === 'spawn_subagent') s = 'Зову субагента' + (a.model ? ': ' + a.model : '');
  else if (n === 'list_subagent_models') s = 'Смотрю модели для субагента';
  else if (n === 'search_history') s = a.get !== undefined && a.get !== null && a.get !== '' ? 'Достаю из архива чата: #' + a.get : 'Ищу в архиве чата' + (a.query ? ': ' + a.query : '');
  else if (n === 'mcp_connect') s = 'Подключаю инструменты: ' + (a.server || '');
  else if (n === 'mcp_manage') s = a.action === 'list' ? 'Смотрю MCP-серверы' : 'Настраиваю MCP' + (a.name ? ': ' + a.name : '');
  else if (n === 'skills_manage') s = a.action === 'install' ? 'Устанавливаю навык' : a.action === 'list' ? 'Смотрю навыки' : 'Настраиваю навыки' + (a.name ? ': ' + a.name : '');
  else if (n.includes('__')) { const [srv, ...t] = n.split('__'); s = srv + ' · ' + t.join('__'); }
  else s = n;
  return String(s).slice(0, 80);
}

export function friendly(e) {
  const s = e.status;
  if (e.cf) return e.cf;
  /* провайдер сам объяснил по-человечески (Qwen: токен истёк, лимит, защита сайта) */
  if (e.human) return e.human;
  /* шлюзы вроде New API (JustWoker) отвечают 401/403, когда на ключе кончилась квота, — это не «неверный ключ» */
  if ((s === 401 || s === 403) && /quota|额度|余额|balance|credits?\b|insufficient[ _](funds|balance|credits?)/i.test(e.detail || '')) return 'На ключе кончились деньги или квота (HTTP ' + s + '). Пополни баланс у провайдера или выбери модель подешевле.';
  if (s === 401 || s === 403) return 'Ключ API не подошёл (HTTP ' + s + '). Проверь его в настройках.';
  if (s === 402) return 'На счёте нет денег для этой модели (HTTP 402). Пополни баланс или выбери бесплатную модель (у OpenRouter — с «:free» в конце).';
  if (s === 404) return 'Не нашёл модель или адрес API (HTTP 404). Проверь их в настройках.';
  if (s === 429) return 'Слишком много запросов или на счёте кончились деньги (HTTP 429). Подожди минутку и повтори.';
  if (s >= 500) return 'У сервера модели что-то сломалось (HTTP ' + s + '). Повтори чуть позже.';
  return e.message || 'ошибка';
}

/* ---------- история чатов ----------
   У пользователя много чатов: индекс chats.json (название, время последнего сообщения, превью) и по файлу на чат в chats/.
   Агент один, как и компьютер: он работает в «активном» чате (туда же пишет Telegram), а смотреть можно любой.
   Название сначала — начало первого сообщения, после второго ответа его придумывает модель (если не переименовали сами) */
const MAX_CONVS = 300, UNDO_MS = 60000;
/* архив чата (сжатие контекста): файл — не больше ARC_MAX байт, запись — не больше ARC_REC символов, search_history get — по ARC_GET */
const ARC_MAX = 32 * 2 ** 20, ARC_REC = 2 * 2 ** 20, ARC_GET = 30000;
/* «182,4k» — для заметки о сжатии */
const kfmt = n => n >= 1000 ? String(Math.round(n / 100) / 10).replace('.', ',') + 'k' : String(Math.max(0, Math.round(n)));
const newConv = () => ({ hist: [], log: [], seq: 0, run: null, cwd: null, sess: rid(16) });
/* итоги учёта (см. Chat.meter): запросов к модели; токены — вход, выход, из выхода мысли; hit — из кэша при cin входа (там, где провайдер о кэше сообщает);
   est — сколько ответов посчитано по оценке; ms — ждали модель; by — по инструментам */
const newStat = () => ({ calls: 0, in: 0, out: 0, rs: 0, hit: 0, cin: 0, est: 0, ms: 0, t0: 0, by: {} });
const oneLine = (s, n) => { s = String(s || '').replace(/\s+/g, ' ').trim(); return s.length > n ? s.slice(0, n - 1).trimEnd() + '…' : s; };
const TITLE_SYS = 'Придумай короткое название для чата по его началу: 2–5 слов, суть темы, на языке пользователя. Без кавычек, точки в конце, эмодзи и слов «чат», «диалог», «разговор», «вопрос». Ответь только названием.';
/* ответ модели → название: без рассуждений (<think>), разметки, кавычек и «Название:» */
export function cleanTitle(s) {
  if (Array.isArray(s)) s = s.map(p => p?.text || '').join('');
  s = String(s || '').replace(/<think>[\s\S]*?(<\/think>|$)/gi, '').replace(/[*_`#>]/g, '');
  s = (s.split('\n').map(x => x.trim()).find(Boolean) || '').replace(/^(название|title)\s*[:：—-]\s*/i, '').replace(/^["'«»“”„]+|["'«»“”„.!。]+$/g, '').trim();
  if (!s) return '';
  if (s.length > 60) s = s.slice(0, 60).replace(/\s+\S*$/, '') + '…';
  return s[0].toUpperCase() + s.slice(1);
}
/* что показать в списке, пока модель не придумала название: начало первого сообщения или имя файла */
const draftTitle = e => oneLine(e.text || (e.files || []).map(f => f.name).join(', '), 60);
/* файлы чата в хранилище сервера (миниатюры и отданные агентом) — удаляются вместе с ним */
const fidsOf = log => log.flatMap(e => [e.fid, ...(e.files || []).map(f => f.fid)]).filter(Boolean);

const chats = new Map();
export function getChat(u) {
  if (!chats.has(u.id)) chats.set(u.id, new Chat(u));
  return chats.get(u.id);
}
export const allChats = () => chats.values();

export class Chat extends EventEmitter {
  constructor(u) {
    super();
    this.setMaxListeners(50);
    this.u = u;
    this.dir = path.join(CFG.data, 'users', u.id);
    ensureDir(this.dir);
    this.set = new Doc(path.join(this.dir, 'settings.json'), () => ({ ...DEF_SETTINGS }));
    /* OpenCode — только по API-ключу: прежний вход в аккаунт (токен устройства) стираем, ключ sk-… оставляем */
    { const s = this.set.v;
      if (s.ocAuth) {
        if (s.ocAuth.how !== 'key') { for (const k of Object.keys(s.provs || {})) if (OC.isOpencode(k)) s.provs[k].key = ''; if (OC.isOpencode(s.base)) s.key = ''; }
        delete s.ocAuth; this.set.save();
      } }
    /* DeepSeek: «браузер», которым сервер ходит на chat.deepseek.com (User-Agent, cookies сайта, отпечаток устройства) — см. deepseek.js */
    this.ds = new Doc(path.join(this.dir, 'deepseek.json'), {});
    /* то же для chat.qwen.ai (там свои cookies — в том числе отметка о пройденном слайдере) */
    this.qw = new Doc(path.join(this.dir, 'qwen.json'), {});
    /* act — чат, где работает агент; cur — какой чат открывали последним (с него начинается новая вкладка) */
    this.idx = new Doc(path.join(this.dir, 'chats.json'), { act: null, cur: null, list: {} });
    this.naming = new Set(); this.chatsT = null;
    this.migrate();
    this.purge(true);
    const L = this.idx.v.list;
    this.cid = L[this.idx.v.act] && !L[this.idx.v.act].del ? this.idx.v.act : this.newConv();
    this.idx.v.act = this.cid;
    this.doc = new Doc(this.convFile(this.cid), newConv);
    this.clients = new Set();
    /* ctl — вся задача («Стоп»), stepCtl — текущий шаг («Прочитать сейчас»), ended — обещание конца задачи */
    this.ctl = null; this.stepCtl = null; this.ended = Promise.resolve(); this.partial = ''; this.gen = 0; this.noVis = 0;
    /* что агент уже видел из файлов (только в памяти): настоящий путь → {sig: версия, rng: [[с, по, ход]]};
       нужно, чтобы не перезаписать непрочитанный файл и не выводить заново то, что уже есть в разговоре */
    this.seen = new Map(); this.turn = 0; this.phKey = null;
    /* сжатие контекста: cmpNow — идёт пересказ (для сводки и индикатора), wantCmp — нажали «Сжать», пока агент работал
       (сожмём перед следующим шагом), cmpStuck — размер, при котором сжать ниже предела не вышло (не повторяем каждый шаг) */
    this.cmpNow = null; this.wantCmp = false; this.cmpStuck = 0;
    /* субагент, который работает прямо сейчас (для питомца и индикатора): провайдер, модель, шаг */
    this.subNow = null;
  }
  get running() { return !!this.ctl; }

  /* ---------- история чатов ---------- */
  convFile(id) { return path.join(this.dir, 'chats', id + '.json'); }
  meta(id = this.cid) { return this.idx.v.list[id]; }
  has(id) { const m = typeof id === 'string' && this.idx.v.list[id]; return !!m && !m.del; }
  /* содержимое чата: активный — из памяти, остальные — с диска */
  peek(id) { return id === this.cid ? this.doc.v : readJSON(this.convFile(id), newConv); }
  /* список поменялся — страницы перерисуют историю (одно событие на пачку изменений) */
  metaChanged() {
    this.idx.save();
    if (this.chatsT) return;
    this.chatsT = setTimeout(() => { this.chatsT = null; this.emit('chats'); }, 300);
    this.chatsT.unref?.();
  }

  /* прежний единственный чат (chat.json) становится первым в истории */
  migrate() {
    const old = path.join(this.dir, 'chat.json');
    if (Object.keys(this.idx.v.list).length || !fs.existsSync(old)) return;
    const v = readJSON(old, null);
    if (!v || !Array.isArray(v.log)) return;
    const id = rid(6), msgs = v.log.filter(e => e.kind === 'user' || e.kind === 'assistant'), first = v.log.find(e => e.kind === 'user');
    ensureDir(path.join(this.dir, 'chats'));
    fs.renameSync(old, this.convFile(id));
    const answers = msgs.filter(e => e.kind === 'assistant').length;
    this.idx.v.list[id] = { id, title: first ? draftTitle(first) : '', named: 0, t: v.log[0]?.t || Date.now(), last: msgs.at(-1)?.t || v.log.at(-1)?.t || Date.now(), n: msgs.length, answers, prev: oneLine(msgs.at(-1)?.text, 90) };
    this.idx.v.act = this.idx.v.cur = id;
    this.idx.flush();
    /* старый разговор длинный — название можно придумать сразу */
    if (answers >= 2) setTimeout(() => this.nameConv(id), 5000).unref?.();
  }

  /* новый чат; пустой (ещё без сообщений) не плодим — он один и переиспользуется */
  newConv() {
    const L = this.idx.v.list, empty = Object.values(L).find(m => !m.n && !m.del);
    if (empty) return empty.id;
    const id = rid(6), now = Date.now();
    L[id] = { id, title: '', named: 0, t: now, last: now, n: 0, answers: 0 };
    /* не больше MAX_CONVS: самые давние уходят (кроме активного) */
    const all = Object.values(L).filter(m => !m.del).sort((a, b) => b.last - a.last);
    for (const m of all.slice(MAX_CONVS)) if (m.id !== this.cid) { m.del = 1; }
    if (all.length > MAX_CONVS) this.purge(true);
    this.metaChanged();
    return id;
  }

  /* сделать чат активным: агент свободен — переключаемся; занят в другом чате — ошибка с его названием */
  use(id) {
    if (id === undefined || id === null || id === this.cid) return;
    if (!this.has(id)) throw Object.assign(new Error('Такого чата больше нет — возможно, его удалили'), { status: 404 });
    if (this.running) throw Object.assign(new Error('Personal Computer сейчас работает в чате «' + (this.meta()?.title || 'Новый чат') + '». Дождись или останови его.'), { status: 409, busy: true });
    if (this.doc.t) this.doc.flush();
    this.doc.drop();
    this.cid = id; this.doc = new Doc(this.convFile(id), newConv);
    /* заговорили в чате или начали новый — его и открывает новая вкладка */
    this.idx.v.act = this.idx.v.cur = id; this.idx.save();
    this.seen.clear(); this.turn = 0; this.phKey = null; this.partial = '';
    this.cmpStuck = 0; this.wantCmp = false;
  }

  /* «Новый чат» (и /new в Telegram): задача останавливается, прошлый разговор остаётся в истории */
  async fresh() {
    await this.stop();
    this.use(this.newConv());
    this.emit('run', this.runState());
    return this.cid;
  }

  listConvs(q) {
    const all = Object.values(this.idx.v.list).filter(m => !m.del && m.n > 0).sort((a, b) => b.last - a.last)
      .map(m => ({ id: m.id, title: m.title || 'Новый чат', named: !!m.named, t: m.t, last: m.last, n: m.n, prev: m.prev || '' }));
    q = String(q || '').replace(/\s+/g, ' ').trim().toLowerCase().slice(0, 100);
    if (!q) return all;
    /* поиск: по названию, а потом по тексту сообщений — с кусочком текста вокруг найденного */
    const out = [];
    for (const m of all) {
      if (m.title.toLowerCase().includes(q)) { out.push(m); continue; }
      const e = this.peek(m.id).log.find(x => (x.kind === 'user' || x.kind === 'assistant') && String(x.text || '').toLowerCase().includes(q));
      if (!e) continue;
      const t = String(e.text).replace(/\s+/g, ' '), i = t.toLowerCase().indexOf(q), a = Math.max(0, i - 30);
      out.push({ ...m, hit: (a ? '…' : '') + t.slice(a, i + q.length + 60) + (i + q.length + 60 < t.length ? '…' : '') });
      if (out.length >= 50) break;
    }
    return out;
  }

  rename(id, title) {
    if (!this.has(id)) throw Object.assign(new Error('Такого чата больше нет'), { status: 404 });
    const t = oneLine(title, 80);
    if (!t) throw Object.assign(new Error('Название не может быть пустым'), { status: 400 });
    Object.assign(this.meta(id), { title: t, named: 1 });
    this.metaChanged();
  }

  /* удаление — с возможностью вернуть: чат прячется сразу, а стирается через минуту */
  async remove(id) {
    if (!this.has(id)) return false;
    if (id === this.cid && this.running) await this.stop();
    this.meta(id).del = Date.now();
    if (id === this.cid) this.use(this.newConv());
    this.metaChanged();
    this.emit('gone', id);
    this.emit('run', this.runState());
    setTimeout(() => this.purge(), UNDO_MS + 500).unref?.();
    return true;
  }
  restore(id) {
    const m = this.meta(id);
    if (!m || !m.del) return false;
    delete m.del;
    this.metaChanged();
    return true;
  }
  /* стереть удалённые насовсем: файл чата, вложения для модели и файлы в хранилище */
  purge(all) {
    const L = this.idx.v.list;
    let n = 0;
    for (const m of Object.values(L)) {
      if (!m.del || (!all && Date.now() - m.del < UNDO_MS) || m.id === this.cid) continue;
      const v = readJSON(this.convFile(m.id), newConv);
      this.dropParts([...(v.hist || []), ...(v.queue || []).map(q => q.msg)]);
      dropFids(this.u, fidsOf(v.log || []));
      fs.rm(this.convFile(m.id), { force: true }, () => {});
      fs.rm(this.arcFile(m.id), { force: true }, () => {});
      delete L[m.id]; n++;
    }
    if (n) this.idx.save();
  }

  /* название от модели: короткий отдельный запрос без инструментов; не вышло — попробуем после следующего ответа */
  async nameConv(id) {
    const m = this.meta(id), S = this.settings();
    if (!m || m.del || m.named || this.naming.has(id)) return;
    this.naming.add(id);
    try {
      const log = this.peek(id).log.filter(e => (e.kind === 'user' || e.kind === 'assistant') && e.text).slice(0, 8);
      if (!log.length) return;
      const text = log.map(e => (e.kind === 'user' ? 'Пользователь: ' : 'Ассистент: ') + oneLine(e.text, 600)).join('\n');
      /* Qwen и DeepSeek: короткий вопрос во временном чате (он сразу удаляется), а не в чате разговора */
      /* Kiro: короткий вопрос самой «дешёвой» моделью каталога — кредиты на название почти не тратятся */
      if (KR.isKiro(S.base)) {
        const t = cleanTitle(await KR.ask({ token: await this.krKey(), auth: this.settings().krAuth, model: S.model, prompt: TITLE_SYS + '\n\n' + text, signal: AbortSignal.timeout(90000) }));
        if (t && !m.named && !m.del) { Object.assign(m, { title: t, named: 1 }); this.metaChanged(); }
        return;
      }
      /* Antigravity: короткий вопрос быстрой моделью Gemini Flash, у которой ещё есть лимит */
      if (AG.isAntigravity(S.base)) {
        const t = cleanTitle(await AG.ask({ token: await this.agKey(), auth: this.settings().agAuth, model: S.model, prompt: TITLE_SYS + '\n\n' + text, signal: AbortSignal.timeout(90000) }));
        if (t && !m.named && !m.del) { Object.assign(m, { title: t, named: 1 }); this.metaChanged(); }
        return;
      }
      /* Google (Gemini API): самая дешёвая быстрая модель (Flash-Lite), без размышлений — название почти бесплатно */
      if (GM.isGemini(S.base)) {
        const t = cleanTitle(await GM.ask({ key: S.key, keys: gmKeys(S), model: S.model, prompt: TITLE_SYS + '\n\n' + text, opts: gmOpts(S), signal: AbortSignal.timeout(90000) }));
        if (t && !m.named && !m.del) { Object.assign(m, { title: t, named: 1 }); this.metaChanged(); }
        return;
      }
      /* TokenRouter: та же модель в её родном формате, без размышления — название короткое */
      if (TR.isTokenRouter(S.base)) {
        const t = cleanTitle(await TR.ask({ key: S.key, model: S.model, prompt: TITLE_SYS + '\n\n' + text, signal: AbortSignal.timeout(90000) }));
        if (t && !m.named && !m.del) { Object.assign(m, { title: t, named: 1 }); this.metaChanged(); }
        return;
      }
      /* OpenCode: тот же модель и тот же API, без размышления — название короткое */
      if (OC.isOpencode(S.base)) {
        const t = cleanTitle(await OC.ask({ token: S.key, model: S.model, prompt: TITLE_SYS + '\n\n' + text, signal: AbortSignal.timeout(90000) }));
        if (t && !m.named && !m.del) { Object.assign(m, { title: t, named: 1 }); this.metaChanged(); }
        return;
      }
      if (isWeb(S.base)) {
        const q = { model: S.model, prompt: TITLE_SYS + '\n\n' + text, signal: AbortSignal.timeout(90000) };
        const t = cleanTitle(isQwen(S.base) ? await qwenAsk({ key: await this.qwenKey(), ...this.qwState(), ...q }) : await dsAsk({ key: this.dsToken(), ...this.dsState(), ...q }));
        if (t && !m.named && !m.del) { Object.assign(m, { title: t, named: 1 }); this.metaChanged(); }
        return;
      }
      const h = { 'Content-Type': 'application/json' }, co = CO.isCoarena(S.base), zc = ZC.isZcode(S.base), da = DSA.isDsApi(S.base), nv = NV.isNvidia(S.base);
      if (S.key) h.Authorization = 'Bearer ' + S.key;
      /* NVIDIA: название — без размышлений, а у моделей, которые думают всегда, — с запасом на мысли */
      const nvx = nv ? NV.extra({ model: S.model, think: false, stream: false, max: NV.modelInfo(S.model)?.must ? 4096 : 256 }) : null;
      /* Coarena: название — на самом низком уровне размышления, иначе думающая модель тратит на него весь ответ */
      if (co) await CO.catalog().catch(() => null);
      /* DeepSeek API: думает по умолчанию — для названия размышление выключаем (иначе платим за мысли) */
      const sig = AbortSignal.timeout(nv ? 120000 : 60000);
      let r = await apiFetch((co ? CO.apiBase(S.base) : zc ? ZC.apiBase(S.zcAuth) : da ? DSA.apiBase(S.base) : nv ? NV.apiBase() : S.base.replace(/\/+$/, '')) + '/chat/completions', { method: 'POST', headers: h, signal: sig,
        body: JSON.stringify({ model: S.model, messages: [{ role: 'system', content: TITLE_SYS + (nvx?.sys ? '\n' + nvx.sys : '') }, { role: 'user', content: text }], stream: false, ...(co ? CO.extra({ model: S.model, effort: 'none', stream: false }) : zc ? ZC.extra({ model: S.model, think: false }) : da ? { ...DSA.extra({ model: S.model, think: false, stream: false, user: DSA.userTag(this.u?.id) }), max_tokens: 200 } : nv ? nvx.body : {}) }) });
      if (nv) r = await NV.settle(r, { key: S.key, signal: sig });
      if (!r.ok) return;
      const raw = (await r.json().catch(() => null))?.choices?.[0]?.message?.content;
      const t = cleanTitle(nv ? NV.splitThink(raw)?.text ?? raw : raw);
      /* пока модель думала, чат переименовали или удалили — их выбор главнее */
      if (!t || m.named || m.del) return;
      Object.assign(m, { title: t, named: 1 });
      this.metaChanged();
    } catch (e) { console.warn('agent: название чата:', e.message); }
    finally { this.naming.delete(id); }
  }
  get away() { return this.clients.size === 0; }
  settings() { const s = { ...DEF_SETTINGS, ...this.set.v }; if (OLD_SYS.has(s.sys)) s.sys = DEF_SYS; return s; }
  /* rc — в каком чате работает агент (rt — его название), ctx — сколько токенов занимает его разговор (цвет экрана компьютера) */
  runState() {
    const r = this.doc.v.run;
    return { running: this.running, rc: this.cid, rt: this.meta()?.title || '', ctx: this.ctxSize(), ...(this.doc.v.cache ? { cache: this.doc.v.cache } : {}), ...(r ? { origin: r.origin, t: r.t, steps: r.steps } : {}), ...(this.chk ? { wait: 'check', at: this.chk.at } : {}), ...(this.pauseAt && this.running ? { pause: this.pauseAt } : {}), ...(this.subNow && this.running ? { sub: this.subNow } : {}), ...(this.cmpNow && this.running ? { cmp: this.cmpNow } : {}) };
  }
  /* заполненность контекста: что модель видела в последнем запросе (по её usage или по оценке), а у чата без запросов — оценка истории */
  ctxSize() {
    const v = this.doc.v;
    if (typeof v.ctx === 'number') return v.ctx;
    return v.hist.length ? tokens(v.hist.map(CP.bare)) : 0;
  }
  /* c — какой чат показываем (не обязательно тот, где работает агент) */
  snapshot(id = this.cid) {
    const own = id === this.cid, v = this.peek(id);
    return { c: id, title: this.meta(id)?.title || '', log: v.log, seq: v.seq, partial: own ? this.partial : '', queue: own ? this.queueView() : [], ...this.runState() };
  }
  /* очередь для экрана: без готового сообщения для модели */
  queueView() { return (this.doc.v.queue || []).map(({ id, text, files, origin, t }) => ({ id, text, files, origin, t })); }

  /* ---------- размышления модели: по шагам, отдельно от журнала ----------
     tools — что модель сделала после размышления (подписи шагов, как в облачке) */
  /* n — номер шага в учёте (см. meter), tok — сколько токенов заняли мысли */
  thought(text, calls, said, n, tok) {
    const th = this.doc.v.th ||= [];
    const tools = calls.map(c => { let a = {}; try { a = JSON.parse(c.function.arguments || '{}') || {}; } catch {} const n = c.function.name; return (said.has(n) && actionText(a.action)) || labelFor(n, a); });
    th.push({ t: Date.now(), ...(n ? { n } : {}), ...(tok ? { tok } : {}), text: String(text).slice(-20000), ...(tools.length ? { tools } : {}) });
    if (th.length > 300) th.splice(0, th.length - 300);
  }
  thoughts(id = this.cid) { return this.peek(id).th || []; }

  /* ---------- учёт: токены, время, инструменты ----------
     Окно «Сводка» (долгое нажатие на компьютер) показывает, сколько потрачено и куда ушло окно. Всё лежит в разговоре и живёт с ним:
     st — итоги за всё время, steps — последние 300 шагов (вызовов модели) с токенами, cx — что занимает окно в каждом запросе
     (подсказка и инструменты). Точные числа — из usage ответа; провайдер его не прислал — оценка по размеру текста (x < 2) */
  meter({ t, ms, use, used, cache, finish, text, calls, think, sys, tools, X, ctx, usd, saved }) {
    const v = this.doc.v, st = v.st ||= newStat();
    const outE = tokens([text || '', calls.map(c => c.function)]), thE = think ? tokens(think) : 0;
    let inn, out, rs = 0, hit = 0, ck = 0, x = 2;
    if (use) ({ in: inn, out, rs, hit, ck } = use);
    /* провайдер назвал вход и сумму (Google, OpenCode): выход — разница */
    else if (cache && used >= cache.in) { inn = cache.in; out = used - cache.in; hit = cache.hit; ck = 1; }
    else if (used) { out = Math.min(used, outE + thE); inn = used - out; x = 1; }
    else { out = outE + thE; inn = Math.max(0, ctx - out); x = 0; }
    const re = !rs && thE ? 1 : 0;
    if (re) rs = Math.min(out, thE);
    const n = ++st.calls;
    st.in += inn; st.out += out; st.rs += rs; st.ms += ms; st.t0 ||= t;
    if (ck) { st.cin += inn; st.hit += hit; }
    if (x < 2) st.est++;
    /* стоимость (там, где провайдер её знает: Google) — в долларах, и сколько из неё сэкономил кэш */
    if (Number.isFinite(usd)) { st.usd = (st.usd || 0) + usd; st.saved = (st.saved || 0) + (+saved || 0); }
    const S = v.steps ||= [];
    S.push({ n, t, ms, in: inn, out, ...(Number.isFinite(usd) ? { usd: Math.round(usd * 1e6) / 1e6 } : {}), ...(rs ? { rs } : {}), ...(re ? { re } : {}), ...(ck ? { hit } : {}), ctx, x, ...(finish ? { fin: String(finish).slice(0, 30) } : {}), seq: v.seq, ...(text ? { say: oneLine(text, 200) } : {}), tc: calls.length });
    if (S.length > 300) S.splice(0, S.length - 300);
    /* постоянная часть окна: системная подсказка, схемы инструментов (встроенные, MCP, навыки) и подсказки о них */
    const pr = X.prompt ? tokens(X.prompt) : 0, sk = X.skillsPrompt ? tokens(X.skillsPrompt) : 0, cx = { sys: Math.max(0, tokens(sys) - pr), tool: 0, mcp: Math.max(0, pr - sk), skill: sk };
    for (const d of tools) cx[X.route.has(d.function.name) ? 'mcp' : d.function.name === 'skill' ? 'skill' : 'tool'] += tokens(d);
    v.cx = cx;
    return n;
  }
  /* ---------- сводка по чату: окно по долгому нажатию на компьютер ----------
     Одним ответом: модель и её окно, токены (за всё время и по шагам), из чего состоит окно и что в нём тяжелее всего,
     задачи → шаги → инструменты. Мысли — только заголовком (текст — thoughts). id — любой чат из истории */
  insight(id = this.cid) {
    const own = id === this.cid, v = this.peek(id), S = this.settings(), now = Date.now();
    const steps = v.steps || [], L = [...(v.log || [])].sort((a, b) => a.seq - b.seq), th = v.th || [], st = v.st || null, cx = v.cx || null;
    const win = ctxWindow(S), last = steps.at(-1), tl = L.filter(e => e.kind === 'tool');
    /* окно. Постоянное (подсказка, инструменты) — из учёта последнего шага, разговор — из истории. Всё это оценка по размеру текста;
       когда провайдер назвал итог (usage последнего шага), все части подгоняются под него одним коэффициентом — у них общая погрешность
       оценки (язык, JSON), поэтому доли честные, а сумма сходится с итогом. Не сходится слишком сильно — оценка как есть */
    const sp = splitMsgs(this.wire({ stat: true }, v.hist || [])), est = (cx ? cx.sys + cx.tool + cx.mcp + cx.skill : 0) + sp.sum + sp.user + sp.ai + sp.res;
    let exact = !!last && !!cx && last.x >= 1 && last.ctx === v.ctx && est > 0, k = exact ? v.ctx / est : 1;
    if (k < 0.25 || k > 4) { k = 1; exact = false; }
    const raw = [['sys', cx?.sys], ['tool', cx?.tool], ['mcp', cx?.mcp], ['skill', cx?.skill], ['sum', sp.sum], ['user', sp.user], ['ai', sp.ai], ['res', sp.res]]
      .map(([key, n]) => ({ k: key, n: (n || 0) * k })).filter(x => x.n > 0);
    /* чат начат до учёта: подсказку и инструменты по отдельности не знаем, но итог есть — остаток окна одной строкой */
    if (!cx && v.ctx > est) raw.unshift({ k: 'fix', n: v.ctx - est });
    /* округление так, чтобы сумма частей сошлась с итогом ровно (лишние токены — частям с наибольшим остатком) */
    const parts = raw.map(x => ({ k: x.k, n: Math.floor(x.n), r: x.n % 1 }));
    let miss = Math.round(raw.reduce((a, x) => a + x.n, 0)) - parts.reduce((a, x) => a + x.n, 0);
    for (const x of [...parts].sort((a, b) => b.r - a.r)) { if (miss-- <= 0) break; x.n++; }
    const fit = parts.map(({ k: key, n }) => ({ k: key, n })).filter(x => x.n > 0);
    if (sp.pend) fit.push({ k: 'pend', n: Math.round(sp.pend * k) });
    const total = fit.reduce((a, x) => a + x.n, 0);
    /* задачи → шаги → инструменты. Задача — от сообщения пользователя до следующего; шаг — вызов модели и её инструменты */
    const tasks = [];
    for (const e of L) if (e.kind === 'user' && !e.mid) tasks.push({ seq: e.seq, t: e.t, text: oneLine(e.text || (e.files || []).map(f => f.name).join(', '), 160), ...(e.files?.length ? { files: e.files.length } : {}), steps: [], ev: [] });
    let head = null;
    const into = seq => { let r = null; for (const t of tasks) { if (t.seq <= seq) r = t; else break; } return r || head || (head = { seq: 0, t: 0, text: '', cut: 1, steps: [], ev: [] }, tasks.unshift(head), head); };
    const thBy = new Map(th.filter(x => x.n).map(x => [x.n, x]));
    const rows = steps.map(s => { const q = thBy.get(s.n); return { ...s, tools: [], ...(q ? { th: { len: q.text.length, ...(q.tok ? { tok: q.tok } : {}), snip: oneLine(q.text, 240) } } : {}) }; });
    const byN = new Map(rows.map(s => [s.n, s]));
    for (const s of rows) into(s.seq).steps.push(s);
    for (const e of tl) {
      const row = { seq: e.seq, name: e.name, label: e.label || e.name, state: e.state, t: e.t, ...(e.u ? { u: e.u } : {}), ...(e.code ? { code: e.code } : {}), ...(e.tail ? { tail: e.tail } : {}),
        ...(e.hint ? { hint: String(e.hint).slice(0, 600) } : {}), ...(e.tok ? { tok: e.tok } : {}), ...(e.sub ? { sub: e.sub } : {}), ...(e.fid ? { fid: e.fid } : {}) };
      const s = byN.get(e.st);
      if (s) { s.tools.push(row); continue; }
      /* записи без учёта шага (чат до обновления или шаг уже вытеснен): одной группой в своей задаче */
      const t = into(e.seq); let g = t.steps.find(x => x.legacy);
      if (!g) t.steps.push(g = { n: 0, legacy: 1, t: e.t, tools: [] });
      g.tools.push(row);
    }
    for (const e of L) {
      const key = e.kind === 'error' ? 'err' : e.kind === 'note' ? 'note' : e.kind === 'file' ? 'file' : e.kind === 'user' && e.mid ? 'msg' : '';
      if (!key) continue;
      const t = into(e.seq);
      if (t.ev.length < 40) t.ev.push({ k: key, t: e.t, text: oneLine(e.text || e.name, 200) });
    }
    const running = own && this.running;
    for (const t of tasks) {
      t.steps.sort((a, b) => a.n - b.n);
      const ts = t.steps.flatMap(s => s.tools), real = t.steps.filter(s => !s.legacy);
      const times = [t.t || Infinity, ...t.steps.map(s => s.t || Infinity)].filter(Number.isFinite);
      if (!t.t) t.t = times.length ? Math.min(...times) : 0;
      Object.assign(t, { n: real.length, tools: ts.length, bad: ts.filter(x => x.state === 'bad').length, in: real.reduce((a, s) => a + s.in, 0), out: real.reduce((a, s) => a + s.out, 0) });
      t.ms = Math.max(0, Math.max(t.t, ...t.steps.map(s => (s.t || 0) + (s.ms || 0)), ...ts.map(x => x.u || x.t || 0), ...t.ev.map(x => x.t)) - t.t);
    }
    if (running && tasks.length) { const t = tasks.at(-1); t.run = 1; t.ms = Math.max(0, now - t.t); }
    /* по инструментам: учёт за всё время; у чата до обновления — из журнала (без токенов) */
    const by = st ? st.by : tl.reduce((m, e) => { const r = m[e.name] ||= { n: 0, bad: 0, ms: 0, tok: 0 }; r.n++; if (e.state === 'bad') r.bad++; r.ms += Math.max(0, (e.u || e.t) - e.t); return m; }, {});
    /* чем занят агент сию секунду */
    let act = null;
    if (running) {
      const r = tl.filter(e => e.state === 'run').at(-1);
      act = this.chk ? { ph: 'wait', since: now } : this.cmpNow ? { ph: 'cmp', since: this.cmpNow.t } : r ? { ph: 'tool', since: r.t, label: r.label || r.name }
        : { ph: 'model', since: Math.max(v.run?.t || 0, last ? last.t + last.ms : 0, ...tl.map(e => e.u || e.t)) };
    }
    const P = SA.provOf(S.base);
    return { c: id, title: this.meta(id)?.title || '', now, own,
      model: { id: S.model, prov: P.name, think: !!S.think, effort: S.effort || '' },
      busy: !own && this.running ? { c: this.cid, t: this.meta()?.title || 'Новый чат' } : null,
      run: running ? { t: v.run?.t || 0, steps: v.run?.steps || 0, origin: v.run?.origin || '', ...(this.subNow ? { sub: this.subNow } : {}), act } : null,
      win, ctx: { total, exact, known: !!cx, ...(sp.pend ? { pend: Math.round(sp.pend * k) } : {}), ...(win.n ? { free: Math.max(0, win.n - total) } : {}) },
      parts: fit, top: sp.top.map(x => ({ ...x, n: Math.round(x.n * k) })), curve: steps.slice(-100).map(s => ({ n: s.n, t: s.t, ctx: s.ctx })),
      tot: st ? { calls: st.calls, in: st.in, out: st.out, rs: st.rs, hit: st.hit, cin: st.cin, est: st.est, ms: st.ms, t0: st.t0, ...(st.sub ? { sub: st.sub } : {}), ...(st.cmp ? { cmp: st.cmp } : {}), ...(st.usd != null ? { usd: st.usd, saved: st.saved || 0 } : {}) } : null,
      cmp: this.cmpView(v, own),
      quota: own ? this.limView() : null,
      by: Object.entries(by).map(([name, r]) => ({ name, ...r })).sort((a, b) => b.tok - a.tok || b.n - a.n),
      tasks, thN: th.length, lim: S.stepLimit !== false ? { steps: S.maxSteps, done: running ? (v.run?.steps || 0) - (v.run?.base || 0) : 0 } : null };
  }
  /* лимиты модели для сводки: Google — свой счёт запросов и токенов против потолков (из 429 или из настроек),
     Antigravity — сколько осталось от лимита модели. null — провайдер лимитов не сообщает */
  limView() {
    const S = this.settings();
    if (GM.isGemini(S.base) && S.key) {
      /* лимиты того ключа, с которым пойдёт следующий шаг (основной или запасной) */
      const o = gmOpts(S), info = GM.modelInfo(S.model), K = GM.keysOf(S.key, gmKeys(S)), k = GM.pickKey(K, S.model, o.lim[S.model] || {}), L = GM.limits(k, S.model, o.lim[S.model]);
      return L ? { kind: 'gm', model: info?.name || S.model, ...L, free: info?.free ?? null, speed: o.tier, price: GM.priceOf(info, { tier: o.tier }), ...(K.length > 1 ? { keys: K.length, keyNo: K.indexOf(k) } : {}) } : null;
    }
    if (AG.isAntigravity(S.base)) { const m = AG.modelInfo(S.model); return m && m.q != null ? { kind: 'frac', model: m.name || S.model, left: m.q, reset: m.reset || 0 } : null; }
    /* TokenRouter: сколько потрачено этим ключом и сколько на нём осталось (если у ключа свой лимит), цена модели */
    if (TR.isTokenRouter(S.base) && S.key) {
      const u = TR.usageOf(S.key), m = TR.modelInfo(S.model);
      if (!u) TR.touchUsage(S.key);
      return u || m?.price ? { kind: 'tr', model: m?.name || S.model, ...(u ? { used: u.used, left: u.left, unlimited: u.unlimited, exp: u.exp, at: u.at } : {}), ...(m?.price ? { price: TR.priceAt(m, 0), tiers: !!m.tiers } : {}) } : null;
    }
    return null;
  }
  /* размер окна модели, который пользователь задал сам (сводка → «задать»); n = 0 — снова брать у провайдера */
  setWindow(n) {
    const S = this.settings(), key = String(S.base || '').trim().replace(/\/+$/, '') + '|' + S.model, W = this.set.v.ctxWin ||= {};
    n = Math.round(+n);
    if (n > 0) {
      if (n < 1000 || n > 1e8) throw Object.assign(new Error('Окно модели — от 1 000 до 100 000 000 токенов'), { status: 400 });
      delete W[key]; W[key] = n;
    } else delete W[key];
    const ks = Object.keys(W); while (ks.length > 60) delete W[ks.shift()];
    this.set.save();
    return ctxWindow(this.settings());
  }
  /* сжатие контекста для сводки: настройки, предел, последнее сжатие, есть ли архив. web — веб-чат (Qwen, DeepSeek):
     историю держит сайт, сам он не сжимается — только по кнопке (новый чат на сайте со сводкой) */
  cmpView(v = this.doc.v, own = true) {
    const S = this.settings(), o = CP.cmpOpts(S), B = this.cmpBudget(S), kx = v.kx || 1;
    return { ...o, T: B.T, W: B.W, known: B.known, learned: learnedWin(S), web: isWeb(S.base), full: this.cmpFull(S),
      ...(Math.abs(kx - 1) > 0.02 ? { kx } : {}), last: v.cmp || null, arc: own ? this.arcHas() : (v.arcN || 0) > 0 };
  }
  /* токены сводок (сжатие контекста) — в итог чата отдельной строкой */
  addCmp(r) {
    const u = r?.use, st = this.doc.v.st ||= newStat(), c = st.cmp ||= { calls: 0, in: 0, out: 0 };
    c.calls++; c.in += u?.in || Math.max(0, (r?.used || 0) - tokens(r?.text || '')); c.out += u?.out || tokens(r?.text || '');
  }
  /* токены субагента — в итог чата отдельной строкой (у него свой контекст, но платит за него тот же чат) */
  addSub(s) {
    if (!s || !s.calls) return;
    const r = (this.doc.v.st ||= newStat()).sub ||= { n: 0, calls: 0, in: 0, out: 0 }, c = s.cmp || {};
    /* сводки, которыми субагент сжимал свой контекст, — тоже его расход */
    r.n++; r.calls += s.calls + (c.calls || 0); r.in += s.in + (c.in || 0); r.out += s.out + (c.out || 0);
    this.doc.save();
  }
  /* итог по инструменту: сколько раз вызван, сколько сбоев, сколько работал и сколько токенов заняли его результаты */
  tally(e) {
    const by = (this.doc.v.st ||= newStat()).by, k = by[e.name] || Object.keys(by).length < 80 ? e.name : '…';
    const r = by[k] ||= { n: 0, bad: 0, ms: 0, tok: 0 };
    r.n++; if (e.state === 'bad') r.bad++;
    r.ms += Math.max(0, (e.u || Date.now()) - e.t); r.tok += e.tok || 0;
  }

  /* ---------- журнал для экрана ---------- */
  push(e) {
    const L = this.doc.v.log;
    e = { ...e, seq: ++this.doc.v.seq, t: Date.now() };
    L.push(e);
    if (L.length > 400) L.splice(0, L.length - 400);
    this.doc.save();
    if (e.kind === 'user' || e.kind === 'assistant' || e.kind === 'file') this.touch(e);
    this.emit('log', e, this.cid);
    return e;
  }
  update(e) { e.u = Date.now(); this.doc.save(); this.emit('log', e, this.cid); }
  /* новое сообщение → время, счётчик и превью чата в истории */
  touch(e) {
    const m = this.meta(); if (!m) return;
    m.last = e.t;
    if (e.kind !== 'file') m.n = (m.n || 0) + 1;
    if (e.kind === 'user' && !m.title) m.title = draftTitle(e);
    m.prev = oneLine(e.kind === 'file' ? '📎 ' + e.name : e.text || (e.files || []).map(f => '📎 ' + f.name).join(' '), 90);
    this.metaChanged();
  }

  /* ---------- вложения (картинки/PDF для модели) хранятся отдельными файлами ---------- */
  partsFile(id) { return path.join(this.dir, 'parts', id + '.json'); }
  saveParts(parts) { const id = rid(8); ensureDir(path.join(this.dir, 'parts')); writeJSONSync(this.partsFile(id), parts); return id; }
  loadParts(id) { return readJSON(this.partsFile(id), []); }
  dropParts(msgs) { for (const m of msgs) if (m._pf) fs.rm(this.partsFile(m._pf), { force: true }, () => {}); }

  /* в запрос уходят вложения трёх последних сообщений с файлами; уровень отката: 1 — без PDF, 2 — без всего */
  /* o.dsThink — запрос к DeepSeek API с размышлением: каждому ответу модели — его reasoning_content (см. ниже) */
  /* o.nvRs === false — NVIDIA не принял размышления в истории: шлём без них */
  /* H — чья история (по умолчанию — активного чата); o.stat — для сводки: вложения не читаем с диска, а оцениваем их по размеру файла (m._att, токены) */
  wire(o = {}, H = this.doc.v.hist) {
    const S = this.settings(), co = CO.isCoarena(S.base), ag = AG.isAntigravity(S.base) || ZC.isZcode(S.base) || OC.isOpencode(S.base) || TR.isTokenRouter(S.base), key = rsKey(S);
    const da = DSA.isDsApi(S.base), daBase = String(S.base || '').trim().replace(/\/+$/, '') + '|', nv = NV.isNvidia(S.base), gm = GM.isGemini(S.base);
    /* модель DeepSeek только для текста (V4 Pro) — картинки и PDF не шлём: они лежат в inbox/, агент откроет их инструментами.
       NVIDIA: картинки — только моделям со зрением, PDF не принимает ни одна (файл лежит в inbox/, агент прочтёт его сам) */
    const lvl = S.vis === false || ((da && DSA.modelInfo(S.model)?.img === false) || (nv && !NV.modelInfo(S.model)?.img) || (gm && GM.modelInfo(S.model)?.img === false) || (TR.isTokenRouter(S.base) && TR.modelInfo(S.model)?.img === false)) ? 2 : nv ? Math.max(1, this.noVis) : this.noVis;
    const rec = new Set(H.map((m, i) => m._pf ? i : -1).filter(i => i >= 0).slice(-3));
    const out = [];
    for (const i of this.winIdx(H)) {
      const { _pf, _vi, _mid, _qw, _ds, _occ, _fl, _rs, _sum, _clr, ...m } = H[i];
      /* служебные поля (_…) модели не отправляем — и те, что появятся потом */
      for (const k of Object.keys(m)) if (k[0] === '_') delete m[k];
      /* сводка (сжатие контекста): для сводки по чату — своей строкой, а не «твоё сообщение» */
      if (_sum && o.stat) m._sum = 1;
      /* размышления модели (Coarena, Antigravity, Z Code): возвращаем их той же модели того же провайдера — без них
         думающая модель теряет нить между вызовами инструментов, а чужой модели они ни к чему */
      if (_rs && (co || ag) && _rs.b === key) Object.assign(m, _rs.f);
      /* Google (Gemini API): ход той же модели — дословно, с подписями размышлений и вызовами инструментов Google (m.gm, см. gemini.contentsOf) */
      if (_rs && gm && _rs.b === key && _rs.f?.gm) m.gm = _rs.f.gm;
      /* NVIDIA: размышления той же модели — ей обратно (Step, GLM, Kimi, DeepSeek читают их и не теряют нить между инструментами) */
      if (_rs && nv && o.nvRs !== false && _rs.b === key && typeof _rs.f?.reasoning_content === 'string') m.reasoning_content = _rs.f.reasoning_content;
      /* DeepSeek API: в запросе с инструментами размышления ВСЕХ прошлых ответов модели возвращаются ей (иначе 400) —
         от любой модели DeepSeek API; ответ без размышлений (их тогда не было или писал другой провайдер) — с пустыми */
      if (da && o.dsThink && m.role === 'assistant') m.reasoning_content = _rs && String(_rs.b).startsWith(daBase) && typeof _rs.f?.reasoning_content === 'string' ? _rs.f.reasoning_content : '';
      /* Ollama не принимает историю, где аргументы вызова — не JSON-объект (обрезаны или пустые): шлём {} — модель и так получила ошибку */
      if (m.tool_calls) m.tool_calls = m.tool_calls.map(c => argsOk(c.function.arguments) ? c : { ...c, function: { ...c.function, arguments: '{}' } });
      if (_pf && lvl < 2 && rec.has(i)) {
        if (o.stat) { try { m._att = Math.min(4000, Math.max(300, Math.round(fs.statSync(this.partsFile(_pf)).size / 700))); } catch {} }
        else {
          const ps = this.loadParts(_pf).filter(p => lvl < 1 || p.type === 'image_url');
          if (ps.length) m.content = [{ type: 'text', text: m.content }, ...(da ? ps.map(DSA.filePart) : ps)];
        }
      } else if (_vi) m.content += lvl < 2 ? ' (картинка была открыта давно и уже не передаётся — открой её снова, если нужно)' : ' (модель не принимает картинки — изображение не передано, ты его не видишь)';
      out.push(m);
    }
    return out;
  }
  /* ключ кэша для провайдера (см. cacheHints): случайный id переписки, у старых чатов без него — хэш, не раскрывающий id */
  cacheKey() { return 'pc-' + (this.doc.v.sess || crypto.createHash('sha256').update(String(this.u?.id) + ':' + this.cid).digest('hex').slice(0, 16)); }
  hasPdf() { return this.wire().some(m => Array.isArray(m.content) && m.content.some(p => p.type === 'file')); }

  /* ---------- окно истории ----------
     Со сжатием контекста (по умолчанию, см. compact.js) модель получает всю историю: её размер держит сжатие по токенам —
     начало запроса не меняется, пока разговор растёт, и кэш провайдера работает до самого сжатия. Без него (выключено
     в сводке, веб-чаты Qwen и DeepSeek) — прежнее окно из последних 40–59 сообщений пользователя. Сводка — всегда первой */
  cmpFull(S = this.settings()) { return !isWeb(S.base) && CP.cmpOpts(S).auto; }
  winIdx(H = this.doc.v.hist) {
    const n = H.length, s = H[0]?._sum ? 1 : 0;
    let from = s;
    if (!this.cmpFull()) {
      const us = []; for (let i = s; i < n; i++) if (H[i].role === 'user') us.push(i);
      const k = winStart(us.length); if (k) from = us[k];
    }
    const out = s ? [0] : [];
    for (let i = from; i < n; i++) out.push(i);
    return out;
  }
  /* без сжатия — старое режем кратно порции окна (см. winStart) и с запасом в порцию до его начала: начало запроса к модели
     не сдвигается. Срезанное — в архив чата (search_history), сводка остаётся. Со сжатием историю держит compactNow */
  trimHist() {
    if (this.cmpFull()) return;
    const H = this.doc.v.hist, s = H[0]?._sum ? 1 : 0, us = [];
    for (let i = s; i < H.length; i++) if (H[i].role === 'user') us.push(i);
    if (us.length <= HIST_MAX) return;
    const cut = us[winStart(us.length) - WIN_STEP], gone = H.splice(s, cut - s);
    this.arcMsgs(gone);
    this.dropParts(gone);
  }
  /* сколько токенов займёт сообщение в запросе (оценка): само, размышления той же модели (их ей возвращают),
     вложения из трёх последних сообщений с файлами — по размеру файла, как в сводке */
  msgTok(m, att = false) {
    let n = CP.tokOf(m);
    if (m._rs && m._rs.b === rsKey(this.settings())) n += tokens(m._rs.f);
    if (att && m._pf) { try { n += Math.min(4000, Math.max(300, Math.round(fs.statSync(this.partsFile(m._pf)).size / 700))); } catch {} }
    return n;
  }
  histTok(H = this.doc.v.hist) {
    const rec = new Set(H.map((m, i) => m._pf ? i : -1).filter(i => i >= 0).slice(-3));
    let n = 0;
    for (const i of this.winIdx(H)) n += this.msgTok(H[i], rec.has(i));
    return n;
  }
  /* постоянная часть запроса вне шага (кнопка «Сжать»): подсказка и инструменты из учёта последнего шага */
  fixedTok() { const c = this.doc.v.cx; return c ? c.sys + c.tool + c.mcp + c.skill : tokens(this.settings().sys) + 4000; }
  cmpBudget(S = this.settings()) { return CP.budget(ctxWindow(S).n, CP.cmpOpts(S), learnedWin(S)); }

  /* ---------- архив чата: что убрало сжатие ----------
     Строки JSON в chats/<чат>.arc.jsonl рядом с файлом чата (данные сервера — агенту напрямую не видны, только через
     search_history). Запись: { i, t, k: res — результат инструмента | args — аргументы вызовов | msg — сообщение | sum — прежняя сводка,
     role, name, arg, text }. У субагента архив — в памяти (arcMem). Больше ARC_MAX — старые записи уходят */
  arcFile(id = this.cid) { return path.join(this.dir, 'chats', id + '.arc.jsonl'); }
  arcHas() { return this.arcMem ? this.arcMem.length > 0 : (this.doc.v.arcN || 0) > 0 && fs.existsSync(this.arcFile()); }
  arcPut(rec) {
    const v = this.doc.v, i = v.arcN = (v.arcN || 0) + 1, r = { i, t: Date.now(), ...rec, text: String(rec.text ?? '').slice(0, ARC_REC) };
    if (this.arcMem) { this.arcMem.push(r); if (this.arcMem.length > 2000) this.arcMem.splice(0, 500); return i; }
    const f = this.arcFile();
    try {
      ensureDir(path.dirname(f));
      fs.appendFileSync(f, JSON.stringify(r) + '\n', { mode: 0o600 });
      if (fs.statSync(f).size > ARC_MAX) {
        const lines = fs.readFileSync(f, 'utf8').split('\n').filter(Boolean);
        let size = 0, k = lines.length;
        while (k > 0 && size + lines[k - 1].length < ARC_MAX * 0.7) size += lines[--k].length + 1;
        fs.writeFileSync(f + '.tmp', lines.slice(k).join('\n') + '\n', { mode: 0o600 }); fs.renameSync(f + '.tmp', f);
      }
    } catch (e) { console.warn('agent: архив чата:', e.message); return 0; }
    return i;
  }
  arcAll() {
    if (this.arcMem) return this.arcMem;
    let raw = ''; try { raw = fs.readFileSync(this.arcFile(), 'utf8'); } catch { return []; }
    const out = [];
    for (const l of raw.split('\n')) { if (!l) continue; try { out.push(JSON.parse(l)); } catch {} }
    return out;
  }
  /* сообщения, которые уходят из истории, → в архив. Убранное уровнем A уже лежит там целиком — второй раз не кладём */
  arcMsgs(msgs) {
    const fn = CP.callIndex(msgs);
    for (const m of msgs) {
      if (m._sum) { this.arcPut({ k: 'sum', text: CP.sumText(m) }); continue; }
      if (m._clr?.a && m.role === 'tool') continue;
      if (m.role === 'tool') { const f = fn.get(m.tool_call_id); this.arcPut({ k: 'res', name: f?.name || '', arg: f ? CP.argLabel(f, 300) : '', text: CP.textOf(m.content) }); continue; }
      const text = [CP.textOf(m.content).trim(), ...(m.tool_calls || []).map(c => '→ ' + c.function?.name + ' ' + (c.function?.arguments || ''))].filter(Boolean).join('\n');
      if (text) this.arcPut({ k: 'msg', role: m.role, text });
    }
  }
  /* search_history: поиск по словам (все слова; не нашлось — хоть одно), новые выше; get — запись целиком, частями */
  searchHistory(a) {
    const all = this.arcAll();
    if (!all.length) return 'Архив этого чата пуст: из контекста пока ничего не убирали.';
    const kind = r => r.k === 'res' ? 'результат ' + (r.name || 'инструмента') + (r.arg ? ' · ' + r.arg : '') : r.k === 'args' ? 'аргументы вызова ' + (r.name || '') : r.k === 'sum' ? 'прежняя сводка' : r.role === 'user' ? 'сообщение пользователя' : 'ответ агента';
    const when = t => new Date(t).toLocaleString('ru-RU', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
    if (a.get !== undefined && a.get !== null && a.get !== '') {
      const r = all.find(x => x.i === Math.round(+a.get));
      if (!r) return 'Ошибка: в архиве нет записи ' + a.get + (all.length ? ' (есть с ' + all[0].i + ' по ' + all.at(-1).i + ')' : '') + '.';
      const off = Math.max(0, Math.round(+a.offset) || 0), part = r.text.slice(off, off + ARC_GET);
      return '#' + r.i + ' · ' + kind(r) + ' · ' + when(r.t) + (r.text.length > ARC_GET || off ? ' · символы ' + off + '–' + (off + part.length) + ' из ' + r.text.length : '') + '\n' + part
        + (off + part.length < r.text.length ? '\n[продолжение — search_history с get: ' + r.i + ', offset: ' + (off + part.length) + ']' : '');
    }
    const q = String(a.query || '').toLowerCase().replace(/\s+/g, ' ').trim();
    if (!q) return 'Ошибка: нужен query (что искать) или get (номер записи).';
    const words = [...new Set(q.split(' ').filter(w => w.length > 1))].slice(0, 12), lim = Math.min(20, Math.max(1, Math.round(+a.limit) || 8));
    if (!words.length) words.push(q);
    const score = (r, every) => { const t = (kind(r) + '\n' + r.text).toLowerCase(); let n = 0; for (const w of words) { const c = t.split(w).length - 1; if (!c && every) return 0; n += Math.min(c, 20); } return n; };
    let hits = all.map(r => ({ r, n: score(r, true) })).filter(x => x.n);
    const loose = !hits.length && words.length > 1;
    if (loose) hits = all.map(r => ({ r, n: score(r, false) })).filter(x => x.n);
    if (!hits.length) return 'В архиве ничего не нашлось по «' + oneLine(q, 100) + '». Записей в архиве: ' + all.length + '.';
    hits.sort((x, y) => y.n - x.n || y.r.i - x.r.i);
    const snip = r => { const t = r.text.replace(/\s+/g, ' '), l = t.toLowerCase(), p = Math.max(0, ...words.map(w => l.indexOf(w)).filter(x => x >= 0).slice(0, 1)), a0 = Math.max(0, p - 120);
      return (a0 ? '…' : '') + t.slice(a0, p + 280) + (p + 280 < t.length ? '…' : ''); };
    return 'Найдено в архиве: ' + hits.length + (hits.length > lim ? ', показаны ' + lim : '') + (loose ? ' (не все слова сразу)' : '') + '. Запись целиком — search_history с get: номер.\n\n'
      + hits.slice(0, lim).map(({ r }) => '#' + r.i + ' · ' + kind(r) + ' · ' + when(r.t) + ' · ' + r.text.length + ' символов\n' + snip(r)).join('\n\n');
  }

  /* ---------- сжатие контекста (уровни — в compact.js) ----------
     reason: auto — перед шагом разговор подошёл к пределу; overflow — провайдер не принял запрос (level 1, 2 — жёстче);
     manual — кнопка «Сжать» в сводке (или /compact в Telegram). fixed — постоянная часть запроса (подсказка и инструменты),
     step — номер шага для строки в журнале. Оценка размера — по тексту, поправленная коэффициентом kx: во сколько раз
     провайдер насчитал больше (см. step). → { done, before, after, how } или null, если сжимать не нужно или нечего */
  async compactNow({ sig, fixed = this.fixedTok(), reason = 'auto', level = 0, step = 0 } = {}) {
    const H = this.doc.v.hist, v = this.doc.v, S = this.settings(), web = isWeb(S.base), force = reason !== 'auto', B = this.cmpBudget(S);
    const kx = () => v.kx || 1, tk = m => this.msgTok(m), est = () => Math.round(kx() * (fixed + this.histTok()));
    const P0 = est();
    /* по кнопке — только если есть что сжимать: короткий разговор пересказ лишь испортит */
    if (reason === 'manual' && P0 - kx() * fixed < 1500) return null;
    if (!force) {
      if (P0 <= B.T) { this.cmpStuck = 0; return null; }
      /* уже сжимали, а меньше предела не стало (огромное сообщение, подсказка) — не повторяем на каждом шаге */
      if (this.cmpStuck && P0 < this.cmpStuck * 1.15) return null;
      if (kx() * fixed >= B.T * 0.9) { this.cmpStuck = P0; return null; }
    }
    /* цель — сколько оставить. Провайдер отверг запрос — и от его размера: окно, на которое мы рассчитывали, могло быть
       неверным (а ошибка его не назвала) */
    const over = reason === 'overflow', hard = level >= 2;
    const goal = Math.round(Math.min(B.T * (hard ? 0.35 : level ? 0.5 : CP.TARGET), over ? P0 * (hard ? 0.35 : 0.55) : Infinity));
    const arc = r => this.arcPut(r), how = new Set();
    let sum = null, err = null;
    /* A: хватит убрать старые результаты инструментов — модель не нужна */
    if (!web && reason !== 'manual') {
      const can = CP.clearOld(H, { dry: true, tk }).freed * kx();
      if (P0 - can <= goal && CP.clearOld(H, { need: (P0 - goal) / kx(), tk, arc }).n) how.add('A');
    }
    /* B: старую часть пересказывает модель, свежий хвост (keep токенов) — дословно */
    if (reason === 'manual' || est() > goal) {
      /* хвост дословно: обычно 30% предела, но так, чтобы с постоянной частью и самой сводкой уложиться в цель
         (большая подсказка с инструментами при маленьком окне), и не меньше 10% предела */
      const cur = Math.max(0, est() - kx() * fixed), room = goal - kx() * fixed - Math.min(4000, B.T * 0.1);
      const keep = Math.round((reason === 'manual' ? Math.min(B.T * CP.KEEP, cur * 0.2) : over ? Math.min(B.T * (hard ? 0.12 : 0.2), cur * (hard ? 0.12 : 0.25))
        : Math.max(B.T * 0.1, Math.min(B.T * CP.KEEP, room))) / kx());
      const cut = CP.pickCut(H, keep, tk);
      if (cut > 0) {
        const r = await this.retell(H, cut, { sig, step, B, web, S });
        sum = r; err = r.err; how.add(err ? 'D' : 'B');
      }
    }
    /* A ещё раз — в оставшемся хвосте, C — аварийно: огромные отдельные сообщения */
    if (!web && est() > goal && CP.clearOld(H, { need: (est() - goal) / kx(), tk, arc, keep: level ? 3 : 8 }).n) how.add('A');
    if (!web && est() > (level ? goal : B.T) && CP.clipHuge(H, { max: Math.max(1500, Math.round(Math.min(B.T, P0) * (hard ? 0.1 : 0.2) / kx())), tk, arc }).n) how.add('C');
    if (!how.size) { if (!force) this.cmpStuck = P0; return null; }
    /* прочитанное могло уйти из контекста — тот же кусок файла снова выдаём целиком (см. fileTool) */
    for (const x of this.seen.values()) x.rng = [];
    const P1 = est();
    this.cmpStuck = P1 > B.T ? P1 : 0;
    v.cmp = { n: (v.cmp?.n || 0) + 1, t: Date.now(), before: P0, after: P1, how: [...how].join(''), reason, ...(sum ? { msgs: sum.n } : {}), ...(err ? { err: oneLine(friendly(err), 200) } : {}) };
    v.ctx = P1; delete v.cache;
    this.emit('ctx', v.ctx, null);
    const what = [how.has('B') ? 'ранняя часть разговора (' + sum.n + ' сообщ.) пересказана, свежее — как есть'
      : how.has('D') ? 'ранняя часть разговора убрана без пересказа — модель не ответила (' + oneLine(friendly(err), 120) + '), остались выдержки' : '',
      how.has('A') ? 'старые результаты инструментов убраны' : '', how.has('C') ? 'самые длинные сообщения сокращены' : ''].filter(Boolean).join('; ');
    this.push({ kind: 'note', text: (reason === 'overflow' ? 'Модель не приняла такой длинный разговор — контекст сжат: ' : 'Контекст сжат: ') + what
      + ' (~' + kfmt(P0) + ' → ~' + kfmt(P1) + ' токенов). Убранное — в архиве чата' + (web && sum ? '; дальше — новый чат на сайте со сводкой' : '') + '.',
      cmp: { before: P0, after: P1, how: v.cmp.how, ...(sum ? { sum: CP.clipMid(sum.text, 20000) } : {}) } });
    this.doc.save();
    return { done: true, before: P0, after: P1, how: v.cmp.how };
  }
  /* уровень B: H[..cut) → сводка первым сообщением (прежняя сводка входит в новую). Длинное — порциями: каждая следующая
     дополняет сводку предыдущей. Модель не ответила — выдержки без неё (compact.digest): хуже пересказа, но не потеря всего.
     «Стоп» — ничего не меняется. Веб-чат — дальше новый чат на сайте: метки его чатов снимаем */
  async retell(H, cut, { sig, step, B, web, S }) {
    const s = H[0]?._sum ? 1 : 0, gone = H.slice(s, cut), prev = s ? CP.sumText(H[0]) : '', fn = CP.callIndex(H);
    let arcMap = null;
    const orig = m => { if (!m._clr?.a) return null; arcMap ||= new Map(this.arcAll().map(r => [r.i, r])); return arcMap.get(m._clr.a)?.text ?? null; };
    const room = web ? 9000 : Math.max(3000, Math.min(60000, Math.round(B.W * 0.45) - tokens(prev)));
    const parts = CP.chunks(gone, room, m => CP.renderOne(m, { fn, orig }));
    this.cmpNow = { t: Date.now(), n: gone.length };
    const e = this.push({ kind: 'tool', name: 'compact', label: 'Сжимаю контекст', hint: gone.length + ' сообщ. → сводка', state: 'run', ...(step ? { st: step } : {}) });
    this.emit('tool', e);
    this.emit('run', this.runState());
    let text = prev, done = 0, err = null;
    try {
      for (const p of parts) {
        const t = await this.summarize(CP.sumAsk({ prev: text, part: p.text, words: CP.wordsFor(p.tok + tokens(text)), last: p === parts.at(-1) }), sig);
        if (!t) throw new Error('модель вернула пустую сводку');
        text = t; done++;
      }
      if (!parts.length && !text) text = CP.digest('', gone);
    } catch (x) {
      if (sig?.aborted || x.name === 'AbortError') { e.state = 'bad'; e.tail = 'остановлено'; this.update(e); throw abortErr(); }
      err = x;
      console.warn('agent: сводка не вышла:', x.message);
      text = CP.digest(done ? text : prev, done ? parts.slice(done).flatMap(p => p.msgs) : gone, friendly(x));
    } finally { this.cmpNow = null; this.emit('run', this.runState()); }
    /* субагент: поручение оркестратора — дословно в каждой сводке, иначе цель размоется пересказами */
    if (this.cmpPin) text = String(text).replace(/\n*## Поручение оркестратора \(дословно\)[\s\S]*$/, '') + '\n\n## Поручение оркестратора (дословно)\n' + CP.clipMid(this.cmpPin, 12000);
    const meta = { n: gone.length + (s ? H[0]._sum.n || 0 : 0), t: Date.now(), ...(err ? { how: 'digest' } : {}) };
    const removed = H.splice(0, cut, CP.sumMsg(text, meta, { search: isOn(S, 'search_history') }));
    this.arcMsgs(removed);
    this.dropParts(removed);
    if (web) for (const m of H) { delete m._qw; delete m._ds; }
    this.seen.clear();
    e.state = err ? 'bad' : 'ok'; if (err) e.tail = 'без пересказа: ' + oneLine(friendly(err), 160);
    this.update(e);
    return { text, n: gone.length, err };
  }
  /* разовый вопрос модели без инструментов (сводка): тот же провайдер и модель, без размышления. Отдельный «чат» на время
     вопроса — как у субагента (см. subagent.js): поток ответа и заметки не уходят на экран. Qwen и DeepSeek — во временном
     чате на сайте, который сразу удаляется (их ask), а не в чате разговора */
  async summarize(prompt, sig) {
    const S = this.settings();
    if (isQwen(S.base)) return CP.cleanSum(await qwenAsk({ key: await this.qwenKey(), ...this.qwState(), model: S.model, prompt: CP.SUM_SYS + '\n\n' + prompt, signal: sig }));
    if (isDeepSeek(S.base)) return CP.cleanSum(await dsAsk({ key: this.dsToken(), ...this.dsState(), model: S.model, prompt: CP.SUM_SYS + '\n\n' + prompt, signal: sig }));
    const base = String(S.base || '').trim().replace(/\/+$/, ''), P = S.provs || {};
    /* Google: без встроенных инструментов (поиск, запуск кода) — сводке они ни к чему */
    const provs = GM.isGemini(base) ? { ...P, [base]: { ...(P[base] || {}), gm: { ...(P[base]?.gm || {}), search: false, url: false, code: false, maps: false, cache: 'auto' } } } : P;
    const t = Object.create(this);
    Object.assign(t, {
      doc: { v: { hist: [{ role: 'user', content: prompt }], log: [], th: [], seq: 0, cwd: null, act: [], sess: (this.doc.v.sess || rid(8)) + '-cmp', ctx: 0 }, save() {}, flush() {}, drop() {} },
      cid: this.cid + '~cmp', partial: '', noVis: 2, chk: null, stepCtl: null, arcMem: [],
      settings: () => ({ ...this.settings(), think: false, effort: '', provs }),
      emit: () => false, push: e => e, update() {},
      async waitCheck(e) { throw e; },
    });
    const r = await t.callModel(CP.SUM_SYS, [], sig);
    this.addCmp(r);
    return CP.cleanSum(r.text);
  }
  /* кнопка «Сжать» (и /compact): работает — сожмём перед следующим шагом; свободен — сейчас, как маленькая задача
     («Стоп» её прерывает, сообщения, пришедшие за это время, ждут в очереди и получают ответ сразу после) */
  async compactCmd(c) {
    this.use(c);
    if (this.running) { if (this.cmpNow) return { busy: true }; this.wantCmp = true; return { queued: true }; }
    const g = this.gen, ctl = new AbortController();
    let fin;
    this.ctl = ctl; this.ended = new Promise(ok => { fin = ok; });
    this.emit('run', this.runState());
    let r = null, err = null;
    try { r = await this.compactNow({ sig: ctl.signal, reason: 'manual' }); }
    catch (e) { if (!ctl.signal.aborted) err = e; }
    finally {
      if (this.ctl === ctl) this.ctl = null;
      this.emit('run', this.runState()); fin();
      if (g === this.gen && !this.running && this.doc.v.queue?.length) { const o = this.doc.v.queue[0].origin; this.takeQueue(); this.start(o); }
    }
    if (err) throw Object.assign(new Error(friendly(err)), { status: 502 });
    if (ctl.signal.aborted) return { stopped: true };
    return r || { nothing: true };
  }

  /* незакрытые вызовы инструментов получают ответ, иначе модель не примет историю */
  repair(why = 'Прервано пользователем') {
    const H = this.doc.v.hist;
    let i = H.length - 1; while (i >= 0 && H[i].role === 'tool') i--;
    const a = H[i];
    if (a && a.tool_calls) {
      const got = new Set(H.slice(i + 1).map(x => x.tool_call_id));
      for (const c of a.tool_calls) if (!got.has(c.id)) H.push({ role: 'tool', tool_call_id: c.id, content: why });
    }
    /* прерванные шаги — на экран сразу: агент не ждёт, пока убитая команда закончится */
    for (const e of this.doc.v.log) if (e.kind === 'tool' && e.state === 'run') { e.state = 'bad'; this.update(e); }
    this.doc.save();
  }

  /* ---------- управление ---------- */
  /* Personal Computer свободен — сообщение начинает задачу. Занят — ждёт в очереди и уходит модели в ближайшей паузе между шагами
     (после текущей команды или ответа модели) с пометкой MID: модель понимает, что это дополнение или вопрос по ходу дела */
  submit({ text = '', files = [], parts = [], origin = 'web', c }) {
    text = String(text).slice(0, 100000);
    if (!text.trim() && !files.length) throw Object.assign(new Error('пустое сообщение'), { status: 400 });
    this.use(c);
    const busy = this.running, Q = this.doc.v.queue ||= [];
    if (busy && Q.length >= MAX_QUEUE) throw Object.assign(new Error('Personal Computer ещё не прочёл прошлые сообщения — подожди немного'), { status: 429 });
    const content = (text.trim() || 'Файлы во вложении.') + (files.length
      ? '\n\n[Пользователь загрузил файлы на сервер:\n' + files.map(f => '- ' + f.path + ' (' + sz(f.size) + ')').join('\n') + ']' : '');
    const m = busy ? { role: 'user', content: MID + content, _mid: 1 } : { role: 'user', content };
    if (parts.length) m._pf = this.saveParts(parts);
    /* сами файлы (путь на сервере) — для провайдеров, которые принимают файлы целиком (Qwen, DeepSeek); модели не показывается */
    if (files.length) m._fl = files.map(f => ({ path: f.path, name: f.name, size: f.size }));
    const pub = { text, origin, files: files.map(f => ({ name: f.name, size: f.size, fid: f.fid || null })) };
    if (busy) {
      const q = { id: rid(6), t: Date.now(), ...pub, msg: m };
      Q.push(q);
      if (origin === 'tg' && this.doc.v.run) this.doc.v.run.tg = 1;
      this.doc.save();
      this.emit('queue', this.queueView(), this.cid);
      return { queued: q.id };
    }
    this.doc.v.hist.push(m);
    this.turn++;
    this.trimHist();
    this.push({ kind: 'user', ...pub });
    this.start(origin);
    return {};
  }

  /* очередь → в историю (сразу после ответов инструментов) и на экран: модель увидит сообщения следующим шагом */
  takeQueue() {
    const Q = this.doc.v.queue;
    if (!Q?.length) return [];
    const all = Q.splice(0);
    for (const q of all) {
      this.doc.v.hist.push(q.msg);
      this.push({ kind: 'user', text: q.text, origin: q.origin, files: q.files, mid: 1 });
    }
    this.turn++;
    this.trimHist();
    this.emit('queue', [], this.cid);
    return all;
  }

  /* «Прочитать сейчас»: бросить текущий шаг (команду или ответ модели), чтобы модель прочла очередь немедленно */
  hurry() {
    if (!this.stepCtl || !this.doc.v.queue?.length) return false;
    this.stepCtl.abort();
    return true;
  }

  /* отозвать сообщение, которое модель ещё не прочла → оно само (текст вернётся в поле ввода) или null */
  unqueue(id) {
    const Q = this.doc.v.queue || [], i = Q.findIndex(q => q.id === id);
    if (i < 0) return null;
    const [q] = Q.splice(i, 1);
    this.dropParts([q.msg]);
    this.doc.save();
    this.emit('queue', this.queueView(), this.cid);
    return q;
  }

  retry(origin = 'web', c) {
    if (this.running) throw Object.assign(new Error('Personal Computer уже работает'), { status: 409 });
    this.use(c);
    const H = this.doc.v.hist, last = H[H.length - 1];
    if (!last || last.role === 'assistant') throw Object.assign(new Error('нечего повторять'), { status: 400 });
    this.start(origin);
  }

  /* «Стоп» действует сразу: всё, чего ждёт агент, обёрнуто в until. Обещание — конец задачи (журнал уже записан) */
  stop() {
    if (!this.ctl) return Promise.resolve();
    this.ctl.abort();
    return this.ended;
  }

  clear() {
    this.gen++;
    this.ctl?.abort(); this.ctl = null; this.stepCtl = null; this.partial = ''; this.chk = null;
    this.seen.clear(); this.phKey = null; this.cmpNow = null; this.wantCmp = false; this.cmpStuck = 0;
    this.dropParts(this.doc.v.hist);
    this.dropParts((this.doc.v.queue || []).map(q => q.msg));
    try { fs.rmSync(this.arcFile(), { force: true }); } catch {}
    Object.assign(this.doc.v, { hist: [], log: [], th: [], run: null, sess: rid(16), act: [], queue: [], ctx: 0, steps: [] });
    delete this.doc.v.cache; delete this.doc.v.st; delete this.doc.v.cx; delete this.doc.v.cmp; delete this.doc.v.kx; delete this.doc.v.arcN;
    this.doc.save();
    this.emit('reset', this.cid);
    this.emit('run', this.runState());
  }

  async start(origin, resumed) {
    const g = this.gen, ctl = new AbortController();
    let fin;
    this.ctl = ctl; this.partial = ''; this.ended = new Promise(ok => { fin = ok; });
    this.doc.v.run = resumed && this.doc.v.run ? this.doc.v.run : { origin, t: Date.now(), steps: 0, ...(origin === 'tg' ? { tg: 1 } : {}) };
    this.doc.save();
    const run = this.doc.v.run;
    this.emit('run', this.runState());
    let text = '', err = null;
    try { text = await this.loop(ctl.signal, g); }
    catch (e) { if (!ctl.signal.aborted) err = e; }
    if (g !== this.gen) return fin(); /* чат очистили — старая задача молча уходит */
    if (ctl.signal.aborted && this.partial.trim()) {
      /* остановили посреди ответа — то, что модель успела написать, оставляем */
      this.doc.v.hist.push({ role: 'assistant', content: this.partial });
      this.push({ kind: 'assistant', text: this.partial });
    }
    this.partial = '';
    if (this.chk) this.checkDone(err ? 'fail' : 'stop');
    this.repair(err ? 'Прервано: ' + friendly(err) : 'Прервано пользователем');
    /* сообщения, которые модель так и не прочла, остаются в переписке: «Повторить» или «Продолжить» ответит на них */
    const left = this.takeQueue().length;
    if (err) { console.warn('agent:', this.u.name, err.message); this.push({ kind: 'error', text: friendly(err), detail: err.detail || '', retry: true }); }
    else if (ctl.signal.aborted) this.push({ kind: 'note', text: left ? 'Остановлено · Personal Computer ещё не ответил на сообщения выше' : 'Остановлено', ...(left ? { retry: true } : {}) });
    this.doc.v.run = null; this.doc.save();
    this.ctl = null;
    /* второй ответ в чате — модель придумывает ему название */
    const m = this.meta();
    if (m && !err && !ctl.signal.aborted && text) { m.answers = (m.answers || 0) + 1; this.idx.save(); if (m.answers >= 2 && !m.named) this.nameConv(this.cid); }
    this.emit('run', this.runState());
    this.emit('done', { origin: run.origin, tg: !!run.tg, text, err, stopped: ctl.signal.aborted && !err, steps: run.steps, ms: Date.now() - run.t });
    fin();
    /* «Сжать» нажали, когда шагов уже не осталось, — сжимаем сейчас, а не перед следующим сообщением */
    if (this.wantCmp && !this.running) { this.wantCmp = false; this.compactCmd().catch(e => console.warn('agent: сжатие контекста:', e.message)); }
  }

  /* подсказка собирается только из того, что сейчас включено: выключенный инструмент не занимает память.
     Дата — без часов и минут: подсказка идёт первой в каждом запросе, а провайдер берёт из кэша только неизменное
     начало запроса — время с минутами сбрасывало бы кэш всей переписки каждую минуту, дата меняется раз в сутки.
     Точное время модель узнаёт командой date */
  async system(names, extra = '', offB = []) {
    const S = this.settings(), has = n => names.has(n), dir = userDir(this.u), now = new Date();
    const run = has('run_command'), I = run ? await agentInfo() : null;
    const tgOn = TG_TOOLS.some(t => has(t.function.name));
    const FT = [['read_file', 'читай через read_file'], ['edit_file', 'правь через edit_file'], ['write_file', 'создавай через write_file']].filter(([n]) => has(n)).map(x => x[1]);
    const inst = I?.pm === 'apt-get' ? 'apt-get install -y' : I?.pm === 'apk' ? 'apk add' : I?.pm === 'pacman' ? 'pacman -S --noconfirm' : I?.pm === 'zypper' ? 'zypper -n install' : (I?.pm || 'dnf') + ' install -y';
    /* полный доступ включает администратор (настройки → Сервер → «Доступ агента»); сам агент его не включит */
    const pkg = !run ? '' : I.sudo || I.root
      ? `У тебя полный root-доступ к серверу${I.root ? '' : ': sudo без пароля'}. Системное делай${I.root ? '' : ' через sudo'}: пакеты — ${I.root ? '' : 'sudo '}${inst} …, службы — ${I.root ? '' : 'sudo '}systemctl …; системные файлы (/etc и т. п.) читай и правь файловыми инструментами — когда прав не хватает, они сами работают от root. Ты администратор сервера, но действуй бережно: перед необратимым (удаление чужих данных, переустановка системы, настройки SSH и firewall, из-за которых пропадёт доступ к серверу) спроси пользователя. Службы personalcomputer*, /etc/personalcomputer и /var/lib/personalcomputer/data — это ты сама: не трогай их без прямой просьбы (перезапуск personalcomputer-runner оборвёт твою же команду); обновиться — sudo personalcomputer update.`
      : 'Прав root и sudo нет: системные пакеты ставить нельзя. Инструменты ставь к себе: python3 -m venv ~/venv && ~/venv/bin/pip install …, npm install -g … (префикс ~/.local), бинарники — в ~/.local/bin. Если для задачи нужен root (системные пакеты, службы, /etc), скажи пользователю: полный доступ включает администратор в настройках → Сервер → «Доступ агента» (или на сервере: sudo personalcomputer root on).';
    return S.sys
      + '\n' + FMT
      + '\nВ поле action у инструментов коротко (2–6 слов) и по-человечески пиши, что делаешь сейчас, — пользователь видит это, пока идёт шаг.'
      + `\nСегодня ${now.toLocaleDateString('ru-RU', { day: 'numeric', month: 'long', year: 'numeric' })}, часовой пояс сервера ${tzName(now)}.` + (run ? ' Точное время — команда date.' : '')
      + (run ? `\nСервер: ${I.os}, ядро ${I.kernel}, ${I.arch}, ${I.cpus || '?'} CPU, ${I.mem || '?'} МБ RAM. Ты работаешь как пользователь ${I.user}. ${pkg} Установлено: ${(I.tools || []).join(', ') || '—'}, node.` + agentNote() : '')
      + `\nРабочая папка пользователя: ${dir} (inbox/ — файлы от пользователя, outbox/ — для файлов пользователю). Задачи выполняются на сервере в фоне: пользователь может закрыть браузер, работа продолжится, а результат он увидит в чате.`
      + ' У пользователя есть вкладка «Файлы» — проводник по серверу с твоими же правами: там он сам открывает, смотрит и правит файлы, поэтому, сделав файл, достаточно назвать путь. Пути в `обратных кавычках` в его сообщении — файлы, выбранные там.'
      + (run ? ' Долгие процессы (серверы, длинные загрузки, сборки дольше часа) запускай в фоне: nohup команда > файл.log 2>&1 & — и проверяй позже. Команды, ждущие ввода, не работают (stdin пустой): используй флаги -y и т. п.' : '')
      + (FT.length ? ` Файлы ${FT.join(', ')}${run ? ' — не через cat, sed, echo > или heredoc в run_command; run_command — для поиска (grep -rn, find), запуска, сборки и git' : ''}.` : '')
      + (has('send_file') ? ' Чтобы отдать файл пользователю, создай его (лучше в outbox/) и вызови send_file; не выводи содержимое файлов текстом вместо этого. Имена с пробелами бери в кавычки.' : '')
      + (tgOn ? '\n' + (hooks.tg?.statusLine(this.u) || 'Telegram не подключён.') + ' Если пользователь хочет управлять тобой из Telegram или получать уведомления: попроси создать бота у @BotFather (команда /newbot) и прислать токен, затем вызови telegram_connect и дай пользователю ссылку из ответа.' : '')
      + (offB.length ? '\nВыключено пользователем: ' + offB.join(', ') + '. Включить их может только он сам в настройках — ты не можешь.' : '')
      + extra
      + ((isWeb(S.base) ? this.doc.v.hist.some(m => m._fl) : this.wire().some(m => Array.isArray(m.content))) ? '\nКартинки и PDF из сообщений пользователя ты видишь напрямую; те же файлы лежат в inbox/, если их нужно обработать.' : '')
      + (has('view_image') ? '\nЧтобы увидеть картинку с сервера (фото, скриншот, график), вызови view_image — не гадай по имени файла и не читай её через read_file.' : '')
      + SA.orchestratorPrompt(has)
      + (this.doc.v.hist.some(m => m._mid) ? MID_SYS : '');
  }

  /* ---------- цикл агента ----------
     Шаг — вызов модели и её инструменты. У шага свой сигнал (поверх сигнала задачи): «Прочитать сейчас» бросает только его,
     а задача продолжается с новыми сообщениями. Перед каждым шагом — сообщения, присланные во время работы */
  async loop(sig, g) {
    const H = this.doc.v.hist, run = this.doc.v.run;
    let ask = false; /* в этом шаге модель отвечает на сообщения из Telegram — её пояснение по ходу дела тоже туда */
    let first = true;
    for (;;) {
      let step = this.stepCtl = new AbortController();
      /* пауза между шагами (настройки провайдера): перед каждым шагом, кроме первого. «Стоп» обрывает её вместе с задачей,
         «Прочитать сейчас» — только паузу: шаг с новыми сообщениями начинается сразу */
      const wait = first ? 0 : pauseOf(this.settings());
      first = false;
      if (wait) {
        this.pauseAt = Date.now() + wait * 1000;
        try { await sleep(wait * 1000, AbortSignal.any([sig, step.signal])); } finally { this.pauseAt = 0; }
        if (sig.aborted || g !== this.gen) throw abortErr();
        if (step.signal.aborted) step = this.stepCtl = new AbortController();
      }
      const got = this.takeQueue();
      if (got.length) { run.base = run.steps; ask = got.some(q => q.origin === 'tg'); }
      try {
        const text = await this.step(AbortSignal.any([sig, step.signal]), g, H, run, ask);
        ask = false;
        /* ответ готов, но пока модель писала, пришли сообщения — отвечаем и на них */
        if (text !== null && !this.doc.v.queue?.length) return text;
      } catch (e) {
        if (sig.aborted || g !== this.gen || !step.signal.aborted) throw e;
        /* шаг бросили ради новых сообщений: недописанный ответ остаётся, незакрытые вызовы закрываем */
        if (this.partial.trim()) { H.push({ role: 'assistant', content: this.partial }); this.push({ kind: 'assistant', text: this.partial }); }
        this.partial = '';
        this.repair('Прервано: пользователь прислал новое сообщение — оно ниже');
      } finally { if (this.stepCtl === step) this.stepCtl = null; }
    }
  }

  /* один шаг → текст ответа (модель закончила) или null (были инструменты — нужен следующий шаг) */
  async step(sig, g, H, run, ask) {
    const chk = () => { if (sig.aborted || g !== this.gen) throw abortErr(); };
    /* субагенту (depth ≥ MAX_DEPTH) инструменты субагентов не показываем: рекурсии не будет */
    const S = this.settings(), deep = (this.depth || 0) >= SA.MAX_DEPTH, on = t => isOn(S, t.function.name) && !(deep && SA.SUB_TOOL_NAMES.has(t.function.name));
    /* лимит — шагов подряд без сообщений пользователя */
    if (S.stepLimit !== false && run.steps - (run.base || 0) >= S.maxSteps) throw new Error('Personal Computer сделал ' + S.maxSteps + ' шагов подряд и остановился, чтобы не зациклиться. Нажми «Повторить», чтобы продолжить. Лимит шагов меняется в настройках → Модель.');
    run.steps++;
    const offB = [...builtins(), ...MANAGE_TOOLS].filter(t => !isOn(S, t.function.name) && !(deep && SA.SUB_TOOL_NAMES.has(t.function.name))).map(t => t.function.name);
    const X = await until(agentExt(this, S.tools), sig); chk();
    /* search_history — когда есть архив (что-то уже убрали из контекста): до первого сжатия искать негде */
    const build = async () => {
      const { tools, said } = withAction([...builtins().filter(t => on(t) && (t.function.name !== 'search_history' || this.arcHas())), ...X.defs]);
      const names = new Set(tools.map(t => t.function.name));
      return { tools, said, names, sys: await until(this.system(names, X.prompt, offB), sig) };
    };
    let B = await build(); chk();
    /* сжатие контекста: разговор подошёл к пределу (или просили кнопкой «Сжать») — сначала ужимаем, потом спрашиваем модель */
    const pre = (this.doc.v.st?.calls || 0) + 1;
    if (this.cmpFull(S) || this.wantCmp) {
      const manual = this.wantCmp;
      this.wantCmp = false;
      if (await this.compactNow({ sig, fixed: tokens(B.sys) + tokens(B.tools), reason: manual ? 'manual' : 'auto', step: pre })) { chk(); B = await build(); }
      chk();
    }
    let { tools, said, names, sys } = B;
    const ctx = { X, names };
    const t0 = Date.now();
    let reply;
    /* провайдер не принял запрос: разговор не влез в окно. Запоминаем окно (если ошибка его называет) и сжимаем —
       до двух раз, каждый раз жёстче. Сжатие выключено — прежняя ошибка («начни новый чат») */
    for (let over = 0; ; over++) {
      try { reply = await until(this.callModel(sys, tools, sig), sig); break; }
      catch (e) {
        if (sig.aborted || g !== this.gen || !CP.isOverflow(e) || this.partial || !CP.cmpOpts(S).auto) throw e;
        const said2 = [e.message, e.detail, e.human].filter(Boolean).join(' '), wn = CP.winFromError(said2), used = CP.usedFromError(said2);
        if (wn) learnWin(S, wn);
        /* сколько провайдер насчитал на самом деле — поправка к оценке (наш счёт по тексту бывает в разы меньше) */
        const est = tokens(sys) + tokens(tools) + this.histTok();
        if (used > est) this.doc.v.kx = CP.kxClamp(Math.max(this.doc.v.kx || 1, used / Math.max(1, est)));
        if (over >= 2) throw Object.assign(new Error(e.message), { status: e.status, detail: e.detail || '', human: 'Разговор не помещается в модель даже после сжатия контекста. Начни новый чат или выбери модель с окном побольше (настройки → Модель).' });
        console.warn('agent: разговор не влез в модель (' + oneLine(said2, 200) + ') — сжимаю, уровень ' + (over + 1));
        const r = await this.compactNow({ sig, fixed: tokens(sys) + tokens(tools), reason: 'overflow', level: over + 1, step: pre });
        chk();
        /* сжимать нечего: место занимает постоянная часть — подсказка и описания инструментов */
        if (!r) throw Object.assign(new Error(e.message), { status: e.status, detail: e.detail || '', human: 'Запрос не помещается в модель, а сжать разговор сильнее не выходит: много места занимают подсказка и описания инструментов. Отключи лишние инструменты (MCP, навыки) или выбери модель с окном побольше (настройки → Модель).' });
        ({ tools, said, names, sys } = await build()); chk();
        ctx.names = names;
      }
    }
    const { text, calls, used, cache, qw, ds, rs, think, use, finish, usd, saved } = reply;
    const ms = Date.now() - t0;
    /* оценка запроса — до ответа в истории: с ней сравним то, что насчитал провайдер (поправка kx, см. ниже) */
    const estIn = isWeb(S.base) ? 0 : tokens(sys) + tokens(tools) + this.histTok();
    /* субагент после лимита шагов: только отчёт — вызовы инструментов не выполняем */
    if (this.noTools) calls.splice(0);
    /* _qw / _ds — скрытая метка чата Qwen / DeepSeek под ответом: следующий шаг продолжит тот же чат (см. webchat.js);
       _rs — размышления модели в том виде, в каком их вернул API (уйдут ей обратно в следующем запросе, см. wire) */
    H.push({ role: 'assistant', content: text || null, ...(calls.length ? { tool_calls: calls } : {}), ...(qw ? { _qw: qw } : {}), ...(ds ? { _ds: ds } : {}), ...(rs ? { _rs: { b: rsKey(S), f: rs } } : {}) });
    /* контекст: модель назвала usage — верим ей, нет — оценка по запросу и ответу */
    this.doc.v.ctx = used || tokens([sys, tools, this.wire(), H.at(-1)]);
    /* кэш: сколько входа провайдер взял из кэша в этом запросе (если он об этом сообщает) */
    if (cache) this.doc.v.cache = cache; else delete this.doc.v.cache;
    this.emit('ctx', this.doc.v.ctx, this.doc.v.cache || null);
    this.partial = '';
    /* учёт шага: токены, время, постоянная часть окна — для сводки */
    const n = this.meter({ t: t0, ms, use, used, cache, finish, text, calls, think, sys, tools, X, ctx: this.doc.v.ctx, usd, saved });
    /* провайдер назвал вход — поправляем оценку, по которой сжатие решает, пора ли (веб-чаты шлют только новое — не по ним) */
    const sx = this.doc.v.steps.at(-1);
    if (estIn && sx?.x >= 1) { const k = CP.calib(this.doc.v.kx, sx.in, estIn); if (k) this.doc.v.kx = k; }
    /* размышления в чат не попадают: чат — только разговор, а что делает модель, и так видно по облачку компьютера.
       Они лежат отдельно (th) — их открывает долгое нажатие на компьютер (там же — токены, шаги и инструменты) */
    if (think) this.thought(think, calls, said, n, this.doc.v.steps.at(-1)?.rs);
    if (text) this.push({ kind: 'assistant', text });
    this.doc.save();
    if (!calls.length) return text;
    if (text && ask) this.emit('aside', text);
    ctx.imgs = [];
    for (const tc of calls) {
      let a = {}, bad = false;
      try { a = JSON.parse(tc.function.arguments || '{}') || {}; } catch { bad = true; }
      if (typeof a !== 'object' || Array.isArray(a)) { a = {}; bad = true; }
      const nm = tc.function.name;
      /* объяснение модели — подпись шага; инструменту поле не нужно */
      const act = said.has(nm) ? actionText(a.action) : '';
      if (said.has(nm)) delete a.action;
      const e = this.push({ kind: 'tool', name: nm, label: act || labelFor(nm, a), hint: nm === 'run_command' ? String(a.command || '').slice(0, 2000) : FILE_TOOLS.has(nm) || nm === 'view_image' ? String(a.path || '').slice(0, 500) : '', state: 'run', st: n });
      this.emit('tool', e);
      ctx.entry = e;
      let out;
      try {
        out = bad ? 'Ошибка: аргументы вызова — невалидный JSON (возможно, обрезаны). Повтори вызов с корректным JSON, длинное содержимое раздели на части.'
          : !ctx.names.has(nm) ? 'Ошибка: инструмента ' + nm + ' сейчас нет (он выключен пользователем или не подключён). Обойдись без него.'
          : await until(this.tool(nm, a, sig, ctx), sig);
      } catch (x) { if (sig.aborted || g !== this.gen) throw abortErr(); out = 'Ошибка: ' + x.message; }
      if (g !== this.gen) throw abortErr();
      out = String(out);
      e.state = /^Ошибка|\[таймаут|\[прервано|\[не выполнено/.test(out) ? 'bad' : 'ok';
      e.tok = tokens(out); /* сколько токенов занял результат в разговоре (оценка) */
      /* для журнала на экране: код выхода команды и последняя строка вывода, если что-то не так («E: Could not get lock …») */
      if (nm === 'run_command') { const m = out.match(/\[код выхода: (-?\d+)\]/); if (m) e.code = +m[1]; }
      if (e.state === 'bad' || e.code) e.tail = tailLine(out);
      /* субагент вернул ошибку (JSON с status ≠ completed) — в журнале это сбой с причиной */
      if (e.sub && e.sub.status !== 'completed') { e.state = 'bad'; e.tail = e.sub.error || e.sub.status; }
      this.update(e);
      this.tally(e);
      H.push({ role: 'tool', tool_call_id: tc.id, content: out });
      this.doc.save();
      chk();
    }
    if (ctx.imgs.length) {
      H.push({ role: 'user', content: '[Картинки из view_image: ' + ctx.imgs.map(x => x.at).join(', ') + ']', _pf: this.saveParts(ctx.imgs.map(x => x.part)), _vi: 1 });
      this.doc.save();
    }
    return null;
  }

  async tool(nm, a, sig, { X, imgs, entry }) {
    if (nm === 'run_command') {
      if (!a.command) return 'Ошибка: нет параметра command';
      /* out — куда исполнитель положит весь вывод, если модели уйдут только его начало и конец */
      const r = await runCmd({ cmd: String(a.command), cwd: this.doc.v.cwd || userDir(this.u), timeout: a.timeout, out: path.join(userDir(this.u), '.pc', 'out') }, sig);
      if (r.cwd) this.doc.v.cwd = r.cwd;
      const note = r.killed ? '[прервано пользователем]' : r.timedOut ? '[таймаут: команда работала дольше ' + Math.min(Math.max(+a.timeout || 120, 1), 3600) + ' с и была прервана. Повтори с большим timeout или запусти в фоне через nohup]' : '';
      return (r.out || '(нет вывода)') + '\n[код выхода: ' + r.code + ']' + (note ? '\n' + note : '');
    }
    if (FILE_TOOLS.has(nm)) return await this.fileTool(nm, a, sig);
    if (nm === 'view_image') {
      if (KR.isKiro(this.settings().base) && KR.modelInfo(this.settings().model)?.img === false) return 'Ошибка: эта модель Kiro не видит картинки — смотреть нечем. Опиши файл по метаданным (run_command: file, identify) или скажи пользователю, что для картинок нужна модель Claude.';
      if (ZC.isZcode(this.settings().base) && ZC.modelInfo(this.settings().model)?.img === false) return 'Ошибка: эта модель GLM не видит картинки — смотреть нечем. Опиши файл по метаданным (run_command: file, identify) или скажи пользователю, что для картинок нужна модель GLM с «V» в названии (например, GLM-4.6V).';
      if (NV.isNvidia(this.settings().base) && !NV.modelInfo(this.settings().model)?.img) return 'Ошибка: эта модель NVIDIA (' + this.settings().model + ') работает только с текстом — смотреть картинку нечем. Опиши файл по метаданным (run_command: file, identify) или скажи пользователю, что картинки видят модели со зрением (в настройках → Модель они помечены «картинки»).';
      if (DSA.isDsApi(this.settings().base) && DSA.modelInfo(this.settings().model)?.img === false) return 'Ошибка: эта модель DeepSeek (' + this.settings().model + ') работает только с текстом — смотреть картинку нечем. Опиши файл по метаданным (run_command: file, identify) или скажи пользователю, что картинки видит модель deepseek-flash (настройки → Модель).';
      if (TR.isTokenRouter(this.settings().base) && TR.modelInfo(this.settings().model)?.img === false) return 'Ошибка: эта модель TokenRouter (' + this.settings().model + ') работает только с текстом — смотреть картинку нечем. Опиши файл по метаданным (run_command: file, identify) или скажи пользователю, что картинки видят модели, помеченные в настройках → Модель «картинки» (Claude, GPT, Gemini и другие).';
      if (OC.isOpencode(this.settings().base) && OC.catInfo(this.settings().model)?.img === false) return 'Ошибка: эта модель OpenCode (' + this.settings().model + ') работает только с текстом — смотреть картинку нечем. Опиши файл по метаданным (run_command: file, identify) или скажи пользователю, что картинки видят модели, помеченные в настройках → Модель «картинки» (Claude, GPT, Gemini и другие).';
      if (GM.isGemini(this.settings().base) && GM.modelInfo(this.settings().model)?.img === false) return 'Ошибка: эта модель Google (' + this.settings().model + ') работает только с текстом — смотреть картинку нечем. Опиши файл по метаданным (run_command: file, identify) или скажи пользователю выбрать модель Gemini.';
      if (AG.isAntigravity(this.settings().base) && AG.modelInfo(this.settings().model)?.img === false) return 'Ошибка: эта модель Antigravity не видит картинки — смотреть нечем. Опиши файл по метаданным (run_command: file, identify) или скажи пользователю, что для картинок нужна модель Gemini или Claude.';
      if (!isWeb(this.settings().base) && (this.settings().vis === false || this.noVis >= 2)) return 'Ошибка: эта модель не видит картинки (или зрение выключено в настройках) — смотреть нечем. Опиши файл по метаданным (run_command: file, identify) или скажи пользователю, что нужна модель со зрением.';
      if (!String(a.path || '').trim()) return 'Ошибка: нет параметра path';
      if (imgs.length >= 5) return 'Ошибка: за один шаг — не больше 5 картинок; остальные открой следующим шагом';
      const r = await fileCmd({ fop: 'image', path: String(a.path), cwd: this.doc.v.cwd || userDir(this.u) }, sig);
      if (r.err) return 'Ошибка: ' + r.err;
      imgs.push({ at: r.text, part: { type: 'image_url', image_url: { url: 'data:' + r.type + ';base64,' + r.data } } });
      /* копия — для журнала шагов: там видно, что именно посмотрела модель (удаляется вместе с чатом) */
      if (entry) try {
        const ext = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/gif': 'gif', 'image/webp': 'webp' }[r.type] || 'png';
        const base = String(a.path).split('/').pop() || 'image';
        const st = await storeFile(this.u, new RegExp('\\.(' + (ext === 'jpg' ? 'jpe?g' : ext) + ')$', 'i').test(base) ? base : base + '.' + ext, Buffer.from(r.data, 'base64'), { vi: 1 });
        entry.fid = st.fid;
      } catch {}
      return 'Картинка ' + r.text + ' открыта — она в следующем сообщении.';
    }
    if (nm === 'send_file') {
      const f = await pullFile(a.path, this.doc.v.cwd || userDir(this.u));
      const name = a.name ? String(a.name).replace(/[\\/]/g, '_').slice(0, 120) : f.name;
      const st = await storeFile(this.u, name, f.data);
      const note = a.note ? String(a.note).slice(0, 200) : '';
      this.push({ kind: 'file', fid: st.fid, name: st.name, size: st.size, note });
      this.emit('file', { name: st.name, data: f.data, note });
      return 'Файл «' + st.name + '» (' + sz(st.size) + ') отправлен пользователю: в чате появилась кнопка «Скачать».';
    }
    if (nm.startsWith('telegram_')) {
      if (!hooks.tg) return 'Ошибка: Telegram недоступен на этом сервере';
      return await hooks.tg.tool(this, nm, a);
    }
    if (nm === 'list_subagent_models') {
      if ((this.depth || 0) >= SA.MAX_DEPTH) return 'Ошибка: субагенту инструменты субагентов недоступны';
      return JSON.stringify(await SA.listModels(this, a, hooks.models));
    }
    if (nm === 'spawn_subagent') return JSON.stringify(await this.spawnSub(a, sig, entry));
    if (nm === 'search_history') return this.searchHistory(a);
    if (X.route.has(nm)) return await mcpCall(this.u, X.route.get(nm), a, sig, { session: this.doc.v.sess, model: this.settings().model });
    if (EXT_TOOLS.has(nm)) return await extTool(this, nm, a);
    return 'Ошибка: неизвестный инструмент ' + nm;
  }

  /* ---------- субагенты (subagent.js) ----------
     Субагент работает внутри шага главного агента: «Стоп» и «Прочитать сейчас» останавливают и его.
     Наружу — события subagent (start → step… → end | error) для питомца и индикатора; запись шага в журнале
     получает провайдера и модель, а при сбое — причину */
  async spawnSub(a, sig, entry) {
    const progress = ev => {
      if (ev.phase === 'start' || ev.phase === 'step') this.subNow = { provider: ev.provider, name: ev.providerName, model: ev.model, step: ev.step, max: ev.max, t: this.subNow?.t || Date.now() };
      else this.subNow = null;
      /* в журнале — кто работает (провайдер · модель), но не поручение: промты и шаги субагента пользователю не показываем */
      if (entry && ev.phase === 'start') { entry.sub = { provider: ev.provider, model: ev.model }; entry.hint = ev.providerName + ' · ' + ev.model; this.update(entry); }
      this.emit('subagent', { ...ev, ...(entry ? { seq: entry.seq } : {}) });
    };
    let r;
    try { r = await SA.runSubagent(this, a, sig, { friendly, progress }); }
    finally {
      if (this.subNow) { this.subNow = null; this.emit('subagent', { phase: 'end', status: 'cancelled', ...(entry ? { seq: entry.seq } : {}) }); }
    }
    if (entry) entry.sub = { ...(entry.sub || {}), provider: r.provider_used, model: r.model_used, status: r.status, steps: r.steps_taken, ...(r.error ? { error: oneLine(r.error.message, 200) } : {}) };
    return r;
  }

  /* ---------- файлы ---------- */
  remember(real, sig, rng) {
    const S = this.seen, k = S.get(real), v = k && k.sig === sig ? k : { sig, rng: [] };
    if (rng) { v.rng.push([...rng, this.turn]); if (v.rng.length > 20) v.rng.shift(); }
    S.delete(real); S.set(real, v);
    if (S.size > 300) S.delete(S.keys().next().value);
  }

  async fileTool(nm, a, sig) {
    const p = typeof a.path === 'string' ? a.path : '', cwd = this.doc.v.cwd || userDir(this.u);
    if (!p.trim()) return 'Ошибка: нет параметра path';
    if (nm === 'read_file') {
      const r = await fileCmd({ fop: 'read', path: p, cwd, offset: a.offset, limit: a.limit }, sig);
      if (r.err) return 'Ошибка: ' + r.err;
      if (r.sig) {
        /* тот же кусок той же версии файла уже есть выше в разговоре — не тратим токены повторно */
        const k = this.seen.get(r.real);
        if (r.from && k && k.sig === r.sig && k.rng.some(([f, t, turn]) => f <= r.from && r.to <= t && this.turn - turn < 30))
          return `[${p}: файл не менялся с прошлого чтения — строки ${r.from}–${r.to} уже есть выше в разговоре]`;
        this.remember(r.real, r.sig, r.from ? [r.from, r.to] : null);
      }
      return r.text;
    }
    /* заглушку («// ... остальное без изменений») пропускаем, только если модель повторила тот же вызов */
    const key = crypto.createHash('sha1').update(nm + '\0' + JSON.stringify(a)).digest('hex');
    let r;
    if (nm === 'edit_file') {
      let more = a.edits;
      if (typeof more === 'string') try { more = JSON.parse(more); } catch { return 'Ошибка: edits должен быть массивом объектов {old_string, new_string}'; }
      const edits = [];
      if (a.old_string !== undefined || a.new_string !== undefined) edits.push({ old_string: a.old_string, new_string: a.new_string, replace_all: a.replace_all });
      if (Array.isArray(more)) edits.push(...more);
      if (!edits.length) return 'Ошибка: нужны old_string и new_string (или массив edits)';
      if (edits.length > 50) return 'Ошибка: слишком много правок за раз (максимум 50) — раздели на несколько вызовов';
      r = await fileCmd({ fop: 'edit', path: p, cwd, edits, allowPh: this.phKey === key }, sig);
    } else {
      if (typeof a.content !== 'string') return 'Ошибка: нет параметра content (для пустого файла — пустая строка)';
      if (a.content.length > 4e6) return 'Ошибка: слишком большое содержимое для одного вызова — создай файл частями (write_file + edit_file) или командой';
      const q = { fop: 'write', path: p, cwd, content: a.content, allowPh: this.phKey === key };
      r = await fileCmd(q, sig);
      if (r.need) {
        /* непустой файл перезаписываем, только если агент видел именно эту его версию */
        const k = this.seen.get(r.real);
        if (!k) return `Ошибка: ${p} уже существует (${r.lines != null ? 'строк: ' + r.lines + ', ' : ''}${sz(r.size)}), а ты его не читала — перезапись стёрла бы содержимое. Прочитай его через read_file или правь через edit_file.`;
        if (k.sig !== r.sig) return `Ошибка: ${p} изменился после того, как ты его читала (например, командой). Перечитай его через read_file перед перезаписью или правь через edit_file.`;
        r = await fileCmd({ ...q, expect: r.sig }, sig);
        if (r.need) return `Ошибка: ${p} изменился прямо во время записи — перечитай его и повтори.`;
      }
    }
    if (r.ph) this.phKey = key;
    if (r.err) return 'Ошибка: ' + r.err;
    this.phKey = null;
    this.remember(r.real, r.sig, null);
    return r.text;
  }

  async callModel(sys, tools, sig) {
    const S = this.settings();
    /* Qwen (chat.qwen.ai): свой протокол, история живёт в чате Qwen — отправляется только новое.
       Антибот Alibaba показал слайдер — задача не падает, а ждёт проверку (waitCheck) и продолжает сама */
    if (isQwen(S.base)) {
      const go = key => { this.partial = ''; return qwenTurn({ key, ...this.qwState(), model: S.model, think: !!S.think, sys, tools, hist: this.doc.v.hist, signal: sig,
        onText: d => { this.partial += d; this.emit('delta', d, this.cid); }, getFiles: m => this.webFiles(m) }); };
      for (;;) {
        try {
          /* обновить заранее не вышло — пробуем с тем, что есть: вдруг ещё жив */
          const key = await this.qwenKey().catch(x => { if (x.captcha) throw x; return this.qwenToken(); });
          let r;
          try { r = await go(key); }
          catch (e) {
            /* токен отозвали раньше срока — обновляем и пробуем ещё раз, пока пользователь ничего не увидел */
            if (e.status !== 401 || sig.aborted || this.partial) throw e;
            const k2 = await this.qwenKey(true).catch(x => { throw x.captcha ? x : Object.assign(x, { human: 'Токен Qwen истёк, а обновить его не вышло: ' + (x.human || x.message) }); });
            if (k2 === key) throw e;
            r = await go(k2);
          }
          if (this.chk) this.checkDone('ok');
          return r;
        } catch (e) {
          if (!e.captcha || sig.aborted || this.partial) throw e;
          await this.waitCheck(e, sig);
        }
      }
    }
    /* DeepSeek (chat.deepseek.com): так же, как Qwen, — свой протокол, отправляется только новое.
       Токен истёк, а вход по паролю сохранён — входим заново и повторяем, пока пользователь ничего не увидел.
       Сайт попросил проверку «я не робот» — задача не падает, а ждёт её (waitCheck) и продолжает сама */
    if (isDeepSeek(S.base)) {
      const go = key => { this.partial = ''; return dsTurn({ key, ...this.dsState(), model: S.model, think: !!S.think, sys, tools, hist: this.doc.v.hist, signal: sig,
        onText: d => { this.partial += d; this.emit('delta', d, this.cid); }, getFiles: m => this.webFiles(m) }); };
      for (;;) {
        try {
          let r;
          const key = this.dsToken();
          try { r = await go(key); }
          catch (e) {
            if (e.status !== 401 || sig.aborted || this.partial || !this.settings().dsAuth) throw e;
            const k2 = await this.dsRelogin(sig);
            if (k2 === key) throw e;
            r = await go(k2);
          }
          if (this.chk) this.checkDone('ok');
          return r;
        } catch (e) {
          if (!e.captcha || sig.aborted || this.partial) throw e;
          await this.waitCheck(e, sig);
        }
      }
    }
    /* Google (Gemini API): родной generateContent — подписи размышлений, кэш, встроенные инструменты Google, учёт лимитов
       (gemini.js). Заметки (жду лимит, Google перегружен) — в журнал; работа поиска и запуска кода Google — строками журнала */
    if (GM.isGemini(S.base)) {
      this.partial = '';
      return await GM.turn({ key: S.key, keys: gmKeys(S), model: S.model, sys, tools, msgs: this.wire(), think: S.think !== false, effort: S.effort, opts: gmOpts(S),
        conv: this.u.id + ':' + this.cid, signal: sig, onText: d => { this.partial += d; this.emit('delta', d, this.cid); },
        onNote: t => { if (!sig.aborted) this.push({ kind: 'note', text: t }); },
        onTool: t => this.push({ kind: 'tool', name: t.name, label: t.label, hint: t.hint || '', ...(t.tail ? { tail: t.tail } : {}), state: t.ok ? 'ok' : 'bad' }) });
    }
    /* Kiro (kiro.dev): свой API (как у Kiro IDE) с родными инструментами; доступ живёт час — обновляем заранее,
       а если Kiro всё-таки сказал «доступ истёк» — обновляем и повторяем, пока пользователь ничего не увидел */
    if (KR.isKiro(S.base)) {
      for (let again = false; ; again = true) {
        const key = await this.krKey(again);
        if (!key) throw Object.assign(new Error('нет входа в Kiro'), { human: 'Сначала войди в Kiro: настройки → Модель → «Kiro (kiro.dev)» → «Войти через Google» (или GitHub, или AWS Builder ID).', detail: '' });
        this.partial = '';
        try {
          return await KR.turn({ token: key, auth: this.settings().krAuth, model: S.model, sys, tools, msgs: this.wire(), think: !!S.think, effort: S.effort,
            conv: this.u.id + ':' + this.cid, signal: sig, onText: d => { this.partial += d; this.emit('delta', d, this.cid); } });
        } catch (e) {
          if (!e.auth || sig.aborted || this.partial) throw e;
          if (again || !this.settings().krAuth?.rt) throw Object.assign(e, { human: (e.status === 403 && !/истёк/.test(e.human || '') ? e.human : 'Доступ к Kiro истёк, а обновить его не вышло.') + ' Войди снова: настройки → Модель → Kiro.' });
        }
      }
    }
    /* Antigravity (Google): свой API (как у самого Antigravity) с родными инструментами; доступ живёт час — обновляем
       заранее, а если Google сказал «доступ истёк» — обновляем и повторяем; проект не пустил — узнаём проект заново.
       Всё это — пока пользователь ничего не увидел */
    if (AG.isAntigravity(S.base)) {
      let again = false, proj = false;
      for (;;) {
        const key = await this.agKey(again);
        if (!key) throw Object.assign(new Error('нет входа в Antigravity'), { human: 'Сначала войди в Antigravity: настройки → Модель → «Antigravity (Google)» → «Войти через Google».', detail: '' });
        this.partial = '';
        try {
          return await AG.turn({ token: key, auth: this.settings().agAuth, model: S.model, sys, tools, msgs: this.wire(), effort: S.effort,
            conv: this.u.id + ':' + this.cid, signal: sig, onText: d => { this.partial += d; this.emit('delta', d, this.cid); } });
        } catch (e) {
          if (sig.aborted || this.partial) throw e;
          if (e.project && !proj) {
            proj = true;
            const a = this.settings().agAuth, p = await AG.project(key).catch(() => null);
            if (p && a && p.project !== a.project) { this.setAgAuth({ ...a, project: p.project, tier: p.tier || a.tier }); continue; }
            throw e;
          }
          if (!e.auth) throw e;
          if (again || !this.settings().agAuth?.rt) throw Object.assign(e, { human: (e.status === 403 && !/истёк/.test(e.human || '') ? e.human : 'Доступ к Antigravity истёк, а обновить его не вышло.') + ' Войди снова: настройки → Модель → Antigravity.' });
          again = true;
        }
      }
    }
    /* TokenRouter (tokenrouter.com): один ключ — модели разных компаний, каждая в своём родном формате
       (Messages, Responses, generateContent, Chat Completions); цена шага — по точным токенам ответа */
    if (TR.isTokenRouter(S.base)) {
      if (!S.key) throw Object.assign(new Error('нет API-ключа TokenRouter'), { status: 401, human: 'Вставь API-ключ TokenRouter: настройки → Модель → «TokenRouter». Ключ создаётся в консоли tokenrouter.com → API Keys.', detail: '' });
      this.partial = '';
      return await TR.turn({ key: S.key, model: S.model, sys, tools, msgs: this.wire(), think: !!S.think, effort: S.effort,
        conv: this.u.id + ':' + this.cid, signal: sig, onText: d => { this.partial += d; this.emit('delta', d, this.cid); },
        onNote: t => { if (!sig.aborted) this.push({ kind: 'note', text: t }); } });
    }
    /* OpenCode (opencode.ai): официальный API по ключу — модели Zen и Go родным для каждой API
       (chat-completions, messages, responses, Gemini) */
    if (OC.isOpencode(S.base)) {
      if (!S.key) throw Object.assign(new Error('нет API-ключа OpenCode'), { status: 401, human: 'Вставь API-ключ OpenCode: настройки → Модель → «OpenCode». Ключ создаётся в консоли opencode.ai.', detail: '' });
      if (OC.isFreeZen(S.model)) throw Object.assign(new Error('бесплатная модель Zen'), { human: 'Бесплатные модели OpenCode Zen работают только в самом OpenCode. Выбери платную модель Zen или модель подписки Go: настройки → Модель.', detail: '' });
      this.partial = '';
      return await OC.turn({ token: S.key, model: S.model, sys, tools, msgs: this.wire(), think: !!S.think, effort: S.effort,
        conv: this.u.id + ':' + this.cid, signal: sig, onText: d => { this.partial += d; this.emit('delta', d, this.cid); } });
    }
    /* Coarena: каталог моделей нужен до запроса — уровни размышления и потолок ответа у каждой модели свои */
    const co = CO.isCoarena(S.base);
    if (co) await CO.catalog().catch(e => console.warn('coarena:', e.message));
    /* Z Code (z.ai): обычный OpenAI-совместимый запрос, но адрес — по плану аккаунта (Coding Plan или обычный API),
       а ключ — тот, что сервер сам взял в кабинете при входе */
    const zc = ZC.isZcode(S.base);
    if (zc && !S.key) throw Object.assign(new Error('нет входа в Z Code'), { human: 'Сначала войди в Z Code: настройки → Модель → «Z Code (z.ai)» → «Войти через Z.ai».', detail: '' });
    /* DeepSeek API: модели и их умения — из каталога (/models по ключу); размышление — переключатель «Размышление»,
       глубина — «Уровень размышления». daThink сбрасывается, если DeepSeek не принял историю с размышлениями */
    const da = DSA.isDsApi(S.base);
    if (da && !S.key) throw Object.assign(new Error('нет ключа DeepSeek API'), { status: 401, human: 'Вставь ключ DeepSeek API: настройки → Модель → «DeepSeek API». Ключ создаётся на platform.deepseek.com/api_keys.', detail: '' });
    if (da) await DSA.catalog(S.key).catch(e => console.warn('deepseek api:', e.message));
    let daThink = da && S.think !== false, daBusy = 0;
    /* NVIDIA Build: модели и их умения — из открытого каталога; как включить размышление, у каждого семейства своё (nvidia.js).
       nvRs — возвращать ли модели её размышления; nvMax — свой потолок ответа (модель не приняла наш); nvThink — размышление
       (null — как у модели: субагент); nvWait — сколько раз ждали лимит запросов в минуту */
    const nv = NV.isNvidia(S.base);
    if (nv && !S.key) throw Object.assign(new Error('нет ключа NVIDIA'), { status: 401, human: 'Вставь ключ NVIDIA: настройки → Модель → «NVIDIA Build». Ключ (nvapi-…) бесплатно создаётся на build.nvidia.com — кнопка «Get API Key».', detail: '' });
    if (nv) await NV.catalog(S.key).catch(e => console.warn('nvidia:', e.message));
    let nvRs = true, nvMax = 0, nvWait = 0, nvThink = typeof S.think === 'boolean' ? S.think : null;
    let effort = S.effort, emptied = 0;
    for (let attempt = 0; ; attempt++) {
      const msgs = this.wire({ dsThink: daThink, nvRs }), hasM = msgs.some(m => Array.isArray(m.content));
      const nvx = nv ? NV.extra({ model: S.model, think: nvThink, effort, tools: tools.length > 0, max: nvMax }) : null;
      const ch = cacheHints(S.base, S.model, this.cacheKey());
      const h = { 'Content-Type': 'application/json' };
      if (S.key) h.Authorization = 'Bearer ' + S.key;
      /* тишина: модель может долго не присылать ни байта (пишет большой файл — вызов инструмента приходит одним куском
         в конце) — не обрываем: через 3 минуты один раз говорим, что ждём, а обрываем только после CFG.modelIdleMin */
      const idle = silence({ onLong: d => { if (!sig.aborted) this.push({ kind: 'note', text: 'Модель молчит уже ' + d + ' — скорее всего, пишет большой ответ целиком. Жду, не прерываю; остановить — «Стоп».' }); } });
      const poke = idle.poke;
      const signal = AbortSignal.any([sig, idle.signal]);
      try {
        const url = (co ? CO.apiBase(S.base) : zc ? ZC.apiBase(S.zcAuth) : da ? DSA.apiBase(S.base) : nv ? NV.apiBase() : S.base.replace(/\/+$/, '')) + '/chat/completions';
        const sy = nvx?.sys ? sys + '\n' + nvx.sys : sys;
        let r = await apiFetch(url, { method: 'POST', headers: h, signal,
          body: JSON.stringify({ model: S.model, messages: [{ role: 'system', content: ch.sysMark ? [{ type: 'text', text: sy, cache_control: { type: 'ephemeral' } }] : sy }, ...msgs], ...(tools.length ? { tools } : {}), stream: true, ...ch.body, ...(co ? CO.extra({ model: S.model, effort }) : zc ? ZC.extra({ model: S.model, think: S.think }) : da ? DSA.extra({ model: S.model, think: daThink, effort, user: DSA.userTag(this.u?.id) }) : nv ? nvx.body : {}) }) });
        /* NVIDIA поставил запрос в очередь (202 + NVCF-REQID) — ждём результат; каждый опрос — не «тишина» */
        if (nv && r.status === 202) r = await NV.settle(r, { key: S.key, signal, onWait: poke });
        if (!r.ok) {
          const full = await r.text().catch(() => ''), et = full.slice(0, 300);
          /* разговор не влез в окно модели: тот же запрос повторять бесполезно — его сожмёт step (compactNow) и спросит снова.
             413 с картинками — сначала без них (ниже): чаще всего не влезли как раз они */
          if (CP.overflowText(full) && !(r.status === 413 && hasM && this.noVis < 2))
            throw Object.assign(new Error('HTTP ' + r.status), { status: r.status, long: true, detail: CP.overflowText(et) ? et : full.slice(0, 600),
              human: 'Разговор не помещается в модель (HTTP ' + r.status + '). Начни новый чат, выбери модель с окном побольше или включи сжатие контекста (долгое нажатие на компьютер → «Контекст»).' });
          /* Coarena объясняет ошибку кодом: условия не приняты, лимит на сегодня, ключ истёк — повторять бесполезно,
             а «2 запроса одновременно» и «слишком часто» проходят сами — ждём и пробуем снова */
          if (co) {
            let j = null; try { j = JSON.parse(full); } catch {}
            const code = String(j?.error?.code || j?.error?.type || ''), hm = CO.human(r.status, j);
            if (r.status === 429 && code !== 'insufficient_quota' && attempt < 5) {
              const ra = +r.headers.get('retry-after'); await sleep(ra > 0 && ra < 120 ? ra * 1000 : [5000, 10000, 20000, 30000, 60000][attempt], sig); if (sig.aborted) throw abortErr(); continue;
            }
            if (hm && ![500, 502, 503, 504].includes(r.status)) throw Object.assign(new Error(hm), { status: r.status, human: hm, detail: code ? 'Coarena: ' + code : et });
          }
          /* Z Code: лимит Coding Plan, нет подписки, ключ удалён — повторять бесполезно; перегрузка и «слишком часто» — ждём */
          if (zc) {
            let j = null; try { j = JSON.parse(full); } catch {}
            const hm = ZC.human(r.status, j);
            if (hm?.retry && attempt < 4) { const ra = +r.headers.get('retry-after'); await sleep(ra > 0 && ra < 120 ? ra * 1000 : [3000, 8000, 20000, 40000][attempt], sig); if (sig.aborted) throw abortErr(); continue; }
            if (hm && !hm.retry) throw Object.assign(new Error(hm.text), { status: r.status, human: hm.text, ...(hm.relogin ? { relogin: true } : {}), detail: et });
          }
          /* DeepSeek API: не принял историю с размышлениями — один повтор без размышления (там reasoning_content не нужен);
             ключ, деньги, параметры — повторять бесполезно; «много одновременных запросов» и перегрузка — ждём и повторяем */
          if (da) {
            let j = null; try { j = JSON.parse(full); } catch {}
            if (daThink && DSA.reasoningRefused(r.status, j)) { daThink = false; this.push({ kind: 'note', text: 'DeepSeek не принял размышления из истории — этот шаг модель сделает без размышления' }); continue; }
            if ((r.status === 429 || r.status === 503) && attempt < 5) { const ra = +r.headers.get('retry-after'); await sleep(ra > 0 && ra < 120 ? ra * 1000 : [3000, 8000, 20000, 40000, 60000][attempt], sig); if (sig.aborted) throw abortErr(); continue; }
            const hm = DSA.human(r.status, j);
            if (hm && (r.status < 500 || attempt >= 3) && !(hasM && [400, 413, 422].includes(r.status) && this.noVis < 2)) throw Object.assign(new Error(hm), { status: r.status, human: hm, detail: et });
          }
          /* NVIDIA: строгая схема у модели — убираем то, что она не приняла, и повторяем; лимит запросов в минуту — ждём;
             ключ, кредиты, доступ к модели — повторять бесполезно */
          if (nv) {
            let j = null; try { j = JSON.parse(full); } catch {}
            const why = NV.diagnose(r.status, j, full);
            if (why === 'rs' && nvRs) { nvRs = false; continue; }
            if (why === 'extras' && !NV.isPlain(S.model)) { NV.markPlain(S.model); this.push({ kind: 'note', text: 'Модель NVIDIA не приняла настройки размышления — дальше шлю без них (она думает, как задумано по умолчанию)' }); continue; }
            if (why === 'max' && nvMax !== 4096) { nvMax = 4096; continue; }
            if (why === 'tools') throw Object.assign(new Error(NV.noTools(S.model)), { status: r.status, human: NV.noTools(S.model), detail: et });
            if (r.status === 429 && nvWait < 6) {
              if (!nvWait) this.push({ kind: 'note', text: 'NVIDIA: лимит запросов в минуту — жду и повторяю' });
              const ra = +r.headers.get('retry-after'); await sleep(ra > 0 && ra < 120 ? ra * 1000 : [5000, 10000, 20000, 30000, 60000, 60000][nvWait], sig); nvWait++;
              if (sig.aborted) throw abortErr(); continue;
            }
            const hm = NV.human(r.status, j, full);
            if (hm && (r.status < 500 || attempt >= 3) && !(hasM && [400, 413, 422].includes(r.status) && this.noVis < 2)) throw Object.assign(new Error(hm), { status: r.status, human: hm, detail: et });
          }
          /* страница блокировки Cloudflare: ключ ни при чём, повторять бесполезно */
          const cf = cfBlock(r.status, full, r.headers);
          if (cf) throw Object.assign(new Error('HTTP ' + r.status), { status: r.status, cf: cfMessage(cf, url, r.headers), detail: '' });
          if (hasM && [400, 404, 413, 415, 422].includes(r.status) && this.noVis < 2) {
            this.noVis = this.hasPdf() && this.noVis < 1 ? 1 : 2;
            this.push({ kind: 'note', text: this.noVis === 1 ? 'Эта модель не принимает PDF напрямую — отправляю только картинки, а PDF остаётся на сервере.' : 'Эта модель не принимает картинки — отправляю только пути к файлам. Проверь модель в настройках.' });
            continue;
          }
          if ([408, 429, 500, 502, 503, 504, 529].includes(r.status) && attempt < 3) { await sleep([3000, 10000, 30000][attempt], sig); if (sig.aborted) throw abortErr(); continue; }
          throw Object.assign(new Error('HTTP ' + r.status), { status: r.status, detail: et });
        }
        let out = await this.readReply(r, poke, co ? { model: S.model } : null);
        /* NVIDIA: размышления прямо в тексте (<think>…</think>) — отдельно от ответа */
        if (nv && out.text) {
          const sp = NV.splitThink(out.text);
          if (sp) out = !sp.text.trim() && !out.calls.length ? { empty: true, finish: out.finish || '', reasoning: true, text: '', calls: [] }
            : { ...out, text: sp.text, ...(sp.think ? { think: ((out.think ? out.think + '\n' : '') + sp.think).trim() } : {}) };
        }
        /* Coarena: думающая модель промолчала (часто — размышления съели весь лимит ответа). Один раз пробуем снова
           на уровне пониже — об этом пишем в чат; не вышло — объясняем, что случилось */
        /* DeepSeek API: не хватило мощностей посреди ответа — повторяем (что модель успела написать, уже на экране,
           но в историю не попадёт: следующий запрос начнёт ответ заново) */
        if (da && out.finish === 'insufficient_system_resource' && daBusy++ < 3 && !sig.aborted) {
          this.push({ kind: 'note', text: 'У DeepSeek не хватило мощностей — повторяю запрос' });
          await sleep([3000, 10000, 30000][daBusy - 1], sig); if (sig.aborted) throw abortErr(); continue;
        }
        if (out.empty) {
          /* NVIDIA: размышления съели весь ответ — повтор без размышления (а модели, что думают всегда, — с потолком побольше) */
          if (nv && !emptied++ && !sig.aborted && out.finish !== 'content_filter') {
            const info = NV.modelInfo(S.model) || {};
            this.push({ kind: 'note', text: out.finish === 'length' ? (info.must ? 'Модель потратила весь ответ на размышления — повторяю с потолком ответа побольше' : 'Модель потратила весь ответ на размышления — повторяю без размышления') : 'Модель вернула пустой ответ — повторяю' });
            if (out.finish === 'length') { if (info.must) nvMax = info.out || 65536; else nvThink = false; }
            continue;
          }
          if (da && !emptied++ && !sig.aborted && out.finish !== 'content_filter') {
            this.push({ kind: 'note', text: out.finish === 'length' ? 'Модель потратила весь ответ на размышления — повторяю без размышления' : 'Модель вернула пустой ответ — повторяю' });
            if (out.finish === 'length') daThink = false;
            continue;
          }
          if (co && !emptied++ && !sig.aborted) {
            const low = CO.effortFor(out.finish === 'length' || !effort ? 'low' : effort, CO.modelInfo(S.model));
            this.push({ kind: 'note', text: out.finish === 'length' ? 'Модель потратила весь ответ на размышления — повторяю с уровнем «' + (CO.EFFORT_NAMES[low] || low) + '»' : 'Модель вернула пустой ответ — повторяю' });
            if (out.finish === 'length') effort = low;
            continue;
          }
          throw Object.assign(new Error(co ? CO.emptyWhy({ ...out, model: S.model, headers: r.headers }) : da ? DSA.emptyWhy(out) : nv ? NV.emptyWhy(out) : 'Модель вернула пустой ответ. Нажми «Повторить» или выбери другую модель в настройках.'), { detail: out.finish ? 'finish_reason: ' + out.finish : '' });
        }
        return out;
      } catch (e) {
        if (sig.aborted) throw abortErr();
        const net = e instanceof TypeError || idle.fired() || e.name === 'AbortError';
        /* сеть подвела — повторяем; оборвали по тишине — нет: долгий ответ начался бы заново */
        if (net && !idle.fired() && attempt < 3) { await sleep([3000, 10000, 30000][attempt], sig); if (sig.aborted) throw abortErr(); continue; }
        if (net) throw Object.assign(new Error(idle.fired() ? idleText() : 'Не достучался до модели (' + (e.cause?.code || e.message) + '). ' + (e.proxy ? 'Проверь прокси: настройки → Сервер → «Прокси» → «Проверить».' : 'Проверь адрес API в настройках.')), { detail: '' });
        throw e;
      } finally { idle.stop(); }
    }
  }

  /* ---------- токен Qwen: живёт недолго, обновляем сами (qwen.js → renew) ----------
     Перед запросом: осталось меньше 2 минут — обновляем. force — обновить сейчас (Qwen ответил 401).
     Обновить нечем (нет пароля, сайт не продлил) — отдаём старый: модель ответит понятной ошибкой */
  qwenToken() { const S = this.settings(); return parseToken(isQwen(S.base) ? S.key : (S.provs || {})[QWEN_BASE]?.key || ''); }
  async qwenKey(force) {
    const key = this.qwenToken();
    if (!force) this.qwUsed = Date.now();
    if (!force && tokenLeft(key) > 120e3) return key;
    if (!this.qwRenew) this.qwRenew = (async () => {
      try {
        const t = await qwenRenew({ token: key, ...(this.settings().qwAuth || {}) }, undefined, this.qw.v, () => this.qw.save());
        if (t) this.setQwenKey(t);
        return t || key;
      } finally { this.qwRenew = null; }
    })();
    return this.qwRenew;
  }
  setQwenKey(t) {
    const s = this.set.v, P = s.provs ||= {};
    if (isQwen(s.base)) s.key = t;
    P[QWEN_BASE] = { ...(P[QWEN_BASE] || {}), key: t, model: P[QWEN_BASE]?.model || (isQwen(s.base) ? s.model : '') || '' };
    this.set.save();
  }

  /* ---------- доступ к Kiro: живёт час, обновляем по refresh-токену (kiro.js → refresh) ----------
     Осталось меньше 5 минут — обновляем перед запросом; force — Kiro сказал «доступ истёк». Сеть подвела, а старый
     доступ ещё жив — отдаём его */
  krToken() { const S = this.settings(); return KR.isKiro(S.base) ? S.key : (S.provs || {})[KR.KR_BASE]?.key || ''; }
  async krKey(force) {
    const a = this.settings().krAuth, key = this.krToken();
    if (!a?.rt) return key;
    if (!force && key && KR.tokenLeft(a) > 300e3) return key;
    if (!this.krRenew) this.krRenew = (async () => {
      try { const r = await KR.refresh(a); this.setKrAuth(r.auth, r.token); return r.token; }
      finally { this.krRenew = null; }
    })();
    try { return await this.krRenew; }
    catch (e) { if (!force && !e.relogin && key && KR.tokenLeft(a) > 0) return key; throw e; }
  }
  /* вход в Kiro: auth — что нужно для обновления (krAuth), token — сам доступ (ключ провайдера) */
  setKrAuth(auth, token) {
    const s = this.set.v, P = s.provs ||= {};
    if (auth) s.krAuth = auth;
    if (token !== undefined) {
      if (KR.isKiro(s.base)) s.key = token;
      P[KR.KR_BASE] = { ...(P[KR.KR_BASE] || {}), key: token, model: P[KR.KR_BASE]?.model || (KR.isKiro(s.base) ? s.model : '') || '' };
    }
    this.set.save();
  }

  /* ---------- доступ к Antigravity: живёт час, обновляем по refresh-токену (antigravity.js → refresh) ----------
     Как у Kiro: меньше 5 минут — обновляем перед запросом; force — Google сказал «доступ истёк» */
  agToken() { const S = this.settings(); return AG.isAntigravity(S.base) ? S.key : (S.provs || {})[AG.AG_BASE]?.key || ''; }
  async agKey(force) {
    const a = this.settings().agAuth, key = this.agToken();
    if (!a?.rt) return key;
    if (!force && key && AG.tokenLeft(a) > 300e3) return key;
    if (!this.agRenew) this.agRenew = (async () => {
      try { const r = await AG.refresh(a); this.setAgAuth(r.auth, r.token); return r.token; }
      finally { this.agRenew = null; }
    })();
    try { return await this.agRenew; }
    catch (e) { if (!force && !e.relogin && key && AG.tokenLeft(a) > 0) return key; throw e; }
  }
  /* вход в Antigravity: auth — что нужно для обновления (agAuth), token — сам доступ (ключ провайдера) */
  setAgAuth(auth, token) {
    const s = this.set.v, P = s.provs ||= {};
    if (auth) s.agAuth = auth;
    if (token !== undefined) {
      if (AG.isAntigravity(s.base)) s.key = token;
      P[AG.AG_BASE] = { ...(P[AG.AG_BASE] || {}), key: token, model: P[AG.AG_BASE]?.model || (AG.isAntigravity(s.base) ? s.model : '') || '' };
    }
    this.set.save();
  }

  /* вход в Z Code: auth — сайт, план, адрес API (zcAuth), key — API-ключ, который сервер взял в кабинете (не истекает) */
  setZcAuth(auth, key) {
    const s = this.set.v, P = s.provs ||= {};
    if (auth) s.zcAuth = auth;
    if (key !== undefined) {
      if (ZC.isZcode(s.base)) s.key = key;
      P[ZC.ZC_BASE] = { ...(P[ZC.ZC_BASE] || {}), key, model: P[ZC.ZC_BASE]?.model || (ZC.isZcode(s.base) ? s.model : '') || '' };
    }
    this.set.save();
  }

  /* токен DeepSeek: активный провайдер — его ключ, иначе сохранённый (для названия чата после переключения) */
  dsToken() { const S = this.settings(); return dsParse(isDeepSeek(S.base) ? S.key : (S.provs || {})[DS_BASE]?.key || ''); }
  /* «браузер» DeepSeek и Qwen этого пользователя: deepseek.js и qwen.js его дополняют (cookies, User-Agent) — сохраняем с задержкой */
  dsState() { return { st: this.ds.v, save: () => this.ds.save() }; }
  qwState() { return { st: this.qw.v, save: () => this.qw.save() }; }
  setDsKey(t) {
    const s = this.set.v, P = s.provs ||= {};
    if (isDeepSeek(s.base)) s.key = t;
    P[DS_BASE] = { ...(P[DS_BASE] || {}), key: t, model: P[DS_BASE]?.model || 'deepseek' };
    this.set.save();
  }
  /* ---------- вход в DeepSeek по сохранённому паролю (токен истёк) ----------
     Пароль лежит на сервере зашифрованным (store.seal), отпечаток устройства — в «браузере» (ds.v.dev).
     Одновременно — один вход; не вышло — понятная причина: что именно сделать */
  async dsRelogin(sig) {
    const a = this.settings().dsAuth;
    if (!a?.login || !a.pw) throw Object.assign(new Error('нет сохранённого входа'), { status: 401 });
    if (!this.dsLogin) this.dsLogin = (async () => {
      try {
        const old = this.dsToken(), save = () => this.ds.save(), pw = unseal(a.pw);
        const go = device => dsSignin(this.ds.v, { login: a.login, password: pw, device }, AbortSignal.any([sig || AbortSignal.timeout(30000), AbortSignal.timeout(30000)]), save);
        let r;
        /* сайт перестал узнавать устройство — свежий отпечаток из браузера на сервере, и ещё раз */
        try { r = await go(); } catch (e) { if (!e.device) throw e; const d = await dsDeviceId(this).catch(() => ''); if (!d) throw e; r = await go(d); }
        if (old) dsForget(old);
        this.setDsKey(r.token);
        return r.token;
      } catch (e) {
        if (e.captcha) throw e;
        throw Object.assign(e, { human: 'Токен DeepSeek истёк, а войти заново не вышло: ' + (e.human || e.message) });
      } finally { this.dsLogin = null; }
    })();
    return this.dsLogin;
  }

  /* ---------- проверка «я не робот» (DeepSeek, Qwen) ----------
     Задача не падает: в чате — карточка «Пройти проверку», а агент ждёт. Продолжает сам, как только проверку прошли
     в окне приложения (checkPassed — его зовёт webcheck.js), или пробует снова через 5, 15, 30 минут и дальше раз в час:
     защита сайта часто отпускает сама. «Стоп» действует как обычно; после ~4 часов ожидания задача останавливается */
  async waitCheck(e, sig) {
    const WAITS = [5, 15, 30, 60, 60, 60, 60], n = this.chk?.n || 0, prov = e.prov === 'qwen' ? 'qwen' : 'deepseek', name = prov === 'qwen' ? 'Qwen' : 'DeepSeek';
    if (n >= WAITS.length) { this.checkDone('fail'); throw Object.assign(e, { human: name + ' так и не пустил без проверки «я не робот» — задача остановлена. Нажми «Повторить», когда будешь рядом: появится кнопка «Пройти проверку».' }); }
    const at = Date.now() + WAITS[n] * 60e3 * (+process.env.PERSONALCOMPUTER_CHECK_WAIT_SCALE || 1);
    let entry = this.chk?.entry;
    if (!entry) {
      /* карточки прошлых ожиданий (сервер перезапускался посреди ожидания) больше не ждут */
      for (const x of this.doc.v.log.slice(-60)) if (x.kind === 'check' && (x.state === 'wait' || x.state === 'try')) { x.state = 'stop'; delete x.at; this.update(x); }
      entry = this.push({ kind: 'check', prov, check: e.check || 'captcha', text: prov === 'qwen' ? QW_CHECK : DS_CHECK, state: 'wait', at, ...(e.url ? { url: e.url } : {}) });
    }
    else { entry.state = 'wait'; entry.at = at; if (e.url) entry.url = e.url; this.update(entry); }
    this.chk = { n: n + 1, at, entry, wake: null };
    this.emit('run', this.runState());
    if (n === 0) this.emit('check', { at, prov });
    await new Promise(ok => {
      const t = setTimeout(ok, Math.max(0, at - Date.now()));
      this.chk.wake = () => { clearTimeout(t); ok(); };
      sig.addEventListener('abort', this.chk.wake, { once: true });
    });
    if (sig.aborted) throw abortErr();
    if (this.chk) { this.chk.entry.state = 'try'; this.update(this.chk.entry); }
  }
  /* проверку прошли в окне приложения — ждущая задача продолжает сразу */
  checkPassed() { if (!this.chk) return false; this.chk.passed = 1; this.chk.wake?.(); return true; }
  /* ожидание кончилось: ok — сайт снова отвечает, stop — задачу остановили, fail — так и не пустили */
  checkDone(state) {
    const c = this.chk; if (!c) return;
    this.chk = null;
    c.entry.state = state; delete c.entry.at; this.update(c.entry);
    this.emit('run', this.runState());
  }

  /* файлы сообщения для Qwen и DeepSeek: загруженные пользователем — с диска (как есть, любой формат), картинки view_image — из вложений */
  async webFiles(m) {
    if (m._fl) {
      const out = [];
      for (const f of m._fl) try { const r = await pullFile(f.path); out.push({ name: f.name || r.name, data: r.data, at: f.path }); } catch {}
      return out;
    }
    if (m._vi && m._pf) {
      /* подпись картинки — «путь (размер)» */
      const at = String(m.content || '').replace(/^\[Картинки из view_image: |\]$/g, '').split(', ').map(x => x.replace(/\s+\([^()]*\)$/, ''));
      return this.loadParts(m._pf).filter(p => p.type === 'image_url').map((p, i) => {
        const d = /^data:([^;,]+);base64,(.*)$/s.exec(p.image_url?.url || '');
        return d && { name: (at[i] || 'image').split('/').pop() || 'image.png', mime: d[1], data: Buffer.from(d[2], 'base64'), at: at[i] };
      }).filter(Boolean);
    }
    return [];
  }

  /* ответ модели (поток SSE или JSON) → { text, calls, used, think, rs } или { empty, finish, reasoning }, если модель промолчала.
     think — текст размышлений для экрана; rs — поля размышлений как их прислал API (reasoning_content, reasoning,
     reasoning_details), чтобы вернуть их модели. co — это Coarena: пустой ответ решает callModel (повтор, объяснение) */
  async readReply(r, poke, co) {
    let text = '', calls = [], usage = null, think = '', finish = '', rkey = '', rdet = [];
    const apiErr = e => Object.assign(new Error(typeof e === 'string' ? e : (e && e.message) || 'ошибка модели'), { detail: e && typeof e === 'object' ? JSON.stringify(e).slice(0, 300) : '' });
    /* части вызовов инструментов: по index, а если его нет — по id */
    const merge = t => {
      let ix = t.index;
      if (typeof ix !== 'number') { if (t.id) { ix = calls.findIndex(c => c && c.id === t.id); if (ix < 0) ix = calls.length; } else ix = Math.max(0, calls.length - 1); }
      const c = calls[ix] ??= { id: '', type: 'function', function: { name: '', arguments: '' } };
      if (t.id) c.id = t.id;
      const fn = t.function || {};
      if (fn.name && c.function.name !== fn.name) c.function.name += fn.name;
      if (fn.arguments != null) c.function.arguments += typeof fn.arguments === 'string' ? fn.arguments : JSON.stringify(fn.arguments);
    };
    const delta = d => { text += d; this.partial = text; this.emit('delta', d, this.cid); };
    /* размышления: строкой (reasoning_content у DeepSeek/Kimi/Qwen, reasoning у OpenRouter-подобных) или
       массивом reasoning_details (там же подписи Claude — без них думающая модель не продолжит после инструментов) */
    const rz = (k, v) => { if (typeof v === 'string' && v) { think += v; rkey ||= k; } };
    const det = arr => {
      for (const x of arr) {
        if (!x || typeof x !== 'object') continue;
        const ix = typeof x.index === 'number' ? x.index : rdet.length, cur = rdet[ix];
        if (!cur || (x.type && cur.type && x.type !== cur.type)) { rdet[ix] = { ...x }; if (!rkey && typeof x.text === 'string') think += x.text; if (!rkey && typeof x.summary === 'string') think += x.summary; continue; }
        for (const f of ['text', 'summary', 'data']) if (typeof x[f] === 'string') { cur[f] = (cur[f] || '') + x[f]; if (!rkey && f !== 'data') think += x[f]; }
        for (const [k, v] of Object.entries(x)) if (!['text', 'summary', 'data', 'index'].includes(k) && v != null) cur[k] = v;
      }
    };
    /* сообщение или дельта: content строкой или частями (text / thinking), размышления, вызовы инструментов */
    const take = (m, stream) => {
      if (typeof m.content === 'string' && m.content) delta(m.content);
      else if (Array.isArray(m.content)) for (const p of m.content) {
        if (!p) continue;
        if (/^(thinking|reasoning)/.test(p.type || '')) rz('reasoning_content', p.thinking ?? p.text ?? p.reasoning);
        else if (typeof p.text === 'string' && p.text) delta(p.text);
      }
      /* шлюзы (Coarena, OpenRouter) часто шлют один и тот же кусок сразу в двух полях — берём одно, первое найденное:
         иначе каждое слово удваивается («я, я, сделаю, сделаю»), а удвоенное уходит модели обратно и сбивает её */
      const rf = ['reasoning_content', 'reasoning', 'reasoning_text'].find(k => typeof m[k] === 'string' && m[k]);
      if (rf) rz(rf === 'reasoning_text' ? 'reasoning' : rf, m[rf]);
      if (Array.isArray(m.reasoning_details)) det(m.reasoning_details);
      if (Array.isArray(m.tool_calls)) { if (stream) { for (const t of m.tool_calls) if (t) merge(t); } else calls = m.tool_calls.slice(); }
    };
    if (!(r.headers.get('content-type') || '').includes('event-stream')) {
      /* Coarena и другие шлюзы, пока модель долго думает, шлют пустые строки — JSON.parse их пропускает */
      const j = JSON.parse((await r.text()).trim() || 'null');
      if (j && j.error) throw apiErr(j.error);
      usage = j?.usage || null;
      const ch = j?.choices?.[0], m = ch?.message;
      if (!m) throw new Error('пустой ответ модели');
      finish = ch.finish_reason || '';
      take(m, false);
    } else {
      const dec = new TextDecoder(); let buf = '';
      const lines = ls => {
        for (const l0 of ls) {
          const l = l0.replace(/\r$/, ''); if (!l.startsWith('data:')) continue;
          const p = l.slice(5).trim(); if (!p || p === '[DONE]') continue;
          let j; try { j = JSON.parse(p); } catch { continue; }
          if (j && j.error) throw apiErr(j.error);
          if (j?.usage) usage = j.usage;
          const ch = j?.choices?.[0]; if (!ch) continue;
          if (ch.finish_reason) finish = ch.finish_reason;
          if (ch.delta) take(ch.delta, true);
        }
      };
      for await (const chunk of r.body) {
        poke();
        buf += dec.decode(chunk, { stream: true });
        const ls = buf.split('\n'); buf = ls.pop(); lines(ls);
      }
      buf += dec.decode(); if (buf) lines([buf]);
    }
    calls = calls.filter(c => c && c.function && c.function.name).map((c, i) => {
      const fn = c.function, ar = fn.arguments;
      return { ...c, type: 'function', id: c.id || 'call_' + Date.now().toString(36) + '_' + i, function: { name: fn.name, arguments: typeof ar === 'string' ? ar : JSON.stringify(ar ?? {}) } };
    });
    if (!text && !calls.length) return { empty: true, finish, reasoning: !!think, text: '', calls: [] };
    const used = (+usage?.prompt_tokens || 0) + (+usage?.completion_tokens || 0);
    const rd = rdet.filter(Boolean), rs = rkey || rd.length ? { ...(rkey ? { [rkey]: think } : {}), ...(rd.length ? { reasoning_details: rd } : {}) } : null;
    const cache = cacheOf(usage), use = usageOf(usage);
    return { text, calls, used: used > 0 ? used : 0, ...(use ? { use } : {}), ...(finish ? { finish } : {}), ...(cache ? { cache } : {}), ...(think.trim() ? { think: think.trim() } : {}), ...(rs ? { rs } : {}) };
  }

  /* убрать секрет (токен бота) из истории и журнала — он уже сохранён в защищённом месте */
  scrub(secret, repl = '[токен бота сохранён на сервере]') {
    if (!secret) return;
    const fix = s => typeof s === 'string' ? s.split(secret).join(repl) : s;
    for (const m of this.doc.v.hist) {
      m.content = fix(m.content);
      for (const c of m.tool_calls || []) c.function.arguments = fix(c.function.arguments);
    }
    for (const e of this.doc.v.log) { e.text = fix(e.text); e.hint = fix(e.hint); if (e.cmp?.sum) e.cmp.sum = fix(e.cmp.sum); }
    this.doc.save();
    /* архив чата (то, что убрало сжатие контекста) — тоже */
    if (this.arcMem) { for (const r of this.arcMem) { r.text = fix(r.text); r.arg = fix(r.arg); } return; }
    if (!this.arcHas()) return;
    try {
      const f = this.arcFile(), raw = fs.readFileSync(f, 'utf8');
      if (!raw.includes(JSON.stringify(secret).slice(1, -1)) && !raw.includes(secret)) return;
      const out = raw.split('\n').filter(Boolean).map(l => { try { const r = JSON.parse(l); r.text = fix(r.text); r.arg = fix(r.arg); return JSON.stringify(r); } catch { return ''; } }).filter(Boolean);
      fs.writeFileSync(f + '.tmp', out.join('\n') + '\n', { mode: 0o600 }); fs.renameSync(f + '.tmp', f);
    } catch (e) { console.warn('agent: архив чата:', e.message); }
  }
}

/* после перезапуска сервера: незаконченные задачи продолжаются */
export function resumeAll(users) {
  for (const u of users) {
    const c = getChat(u), r = c.doc.v.run;
    if (!r) {
      /* очередь без задачи — сервер упал между сообщением и концом задачи: отвечаем на сообщения */
      if (c.doc.v.queue?.length) { const o = c.doc.v.queue[0].origin; c.takeQueue(); c.start(o); }
      continue;
    }
    c.repair('Прервано: сервер перезапускался. Если команда важна — проверь её результат и при необходимости повтори.');
    if (Date.now() - r.t < 6 * 3600e3) {
      c.push({ kind: 'note', text: 'Сервер перезапускался — продолжаю работу' });
      c.start(r.origin, true);
    } else {
      c.doc.v.run = null; c.doc.save();
      c.takeQueue();
      c.push({ kind: 'error', text: 'Работа прервалась: сервер был выключен.', retry: true });
    }
  }
}
