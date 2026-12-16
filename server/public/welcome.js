/* Personal Computer · приветствие нового чата.
   Вместо титульной вывески и четырёх одинаковых кнопок — то, что полезно увидеть при входе:
   • плашка «сегодня»: приветствие по времени суток, дата, день недели, часы и город (для погоды);
   • сервер: свободное место на диске, свободная память, загрузка процессора, сколько работает — GET api/welcome;
     плитка нажимается — Personal Computer разбирается, что занимает диск, ест память, грузит процессор;
   • три вопроса из разных тем (новости, погода, финансы и крипта, сервер и безопасность, технологии, «сегодня»).
     Их больше трёх десятков; какие показать, зависит от времени суток, дня недели, месяца и состояния сервера
     (диск почти полон — первым будет «что занимает диск»). Каждые несколько секунд один вопрос сменяется другим,
     пока на них не навели мышь; «другие» — сразу три новых. Недавно показанные стараются не повторяться.
   Город для погоды — из часового пояса браузера, его можно сменить на плашке (хранится в этом браузере).
   index.html создаёт пустой .empty и зовёт window.personalComputerWelcome(d) — здесь его заполняем.
   Стили пиксельных тем — здесь, на переменных темы; «Современной» — в theme-modern.css, «Космоса» — в theme-cosmos.css (.pcw …).
   Всё, что пришло с сервера (имя, ОС), вставляется только через esc(). */
(() => {
'use strict';
if (window.personalComputerWelcome) return;

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const ls = { get: k => { try { return localStorage.getItem(k); } catch (e) { return null; } }, set: (k, v) => { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, v); } catch (e) {} } };
const plural = (n, a, b, c) => { const m = Math.abs(n) % 100, k = m % 10; return m > 10 && m < 20 ? c : k === 1 ? a : k >= 2 && k <= 4 ? b : c; };
const RM = matchMedia('(prefers-reduced-motion: reduce)');

/* ---------- формат ---------- */
const NF1 = new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 1 }), NF0 = new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 0 });
/* байты: 512 МБ · 3,4 ГБ · 47 ГБ · 1,8 ТБ */
const fmtB = b => {
  b = Math.max(0, +b || 0);
  const [v, u] = b >= 2 ** 40 ? [b / 2 ** 40, 'ТБ'] : b >= 2 ** 30 ? [b / 2 ** 30, 'ГБ'] : [b / 2 ** 20, 'МБ'];
  return (v < 10 && u !== 'МБ' ? NF1 : NF0).format(v) + ' ' + u;
};
/* сколько работает сервер: 12 мин · 5 ч 20 мин · 3 дн 4 ч */
const upt = s => {
  s = Math.max(0, Math.round(+s || 0));
  const d = Math.floor(s / 86400), h = Math.floor(s % 86400 / 3600), m = Math.floor(s % 3600 / 60);
  return d ? d + ' дн' + (h ? ' ' + h + ' ч' : '') : h ? h + ' ч' + (m ? ' ' + m + ' мин' : '') : Math.max(1, m) + ' мин';
};
/* ОС коротко: «Debian GNU/Linux 12 (bookworm)» → «Debian 12», «Ubuntu 24.04.5 LTS» → «Ubuntu 24.04.5» */
const osName = s => String(s || 'Linux').replace(/\s*\(.*\)\s*$/, '').replace(/\s+GNU\/Linux\b/, '').replace(/\s+LTS\b/, '').trim() || 'Linux';
const MON = ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'];
const WD = ['воскресенье', 'понедельник', 'вторник', 'среда', 'четверг', 'пятница', 'суббота'];
const hello = h => h >= 5 && h < 12 ? 'Доброе утро' : h >= 12 && h < 17 ? 'Добрый день' : h >= 17 && h < 23 ? 'Добрый вечер' : 'Доброй ночи';
/* номер недели по ISO 8601 */
const isoWeek = t => { const d = new Date(Date.UTC(t.getFullYear(), t.getMonth(), t.getDate())), w = d.getUTCDay() || 7; d.setUTCDate(d.getUTCDate() + 4 - w); return Math.ceil(((d - Date.UTC(d.getUTCFullYear(), 0, 1)) / 864e5 + 1) / 7); };
/* строка под датой: день недели и — в декабре — сколько осталось до Нового года */
function daySub(t) {
  const wd = WD[t.getDay()];
  if (t.getMonth() === 0 && t.getDate() === 1) return wd + ' · с Новым годом!';
  if (t.getMonth() === 11) {
    const n = Math.round((new Date(t.getFullYear() + 1, 0, 1) - new Date(t.getFullYear(), 11, t.getDate())) / 864e5);
    return wd + ' · ' + (n === 1 ? 'завтра Новый год!' : 'до Нового года ' + n + ' ' + plural(n, 'день', 'дня', 'дней'));
  }
  return wd + ' · ' + isoWeek(t) + '-я неделя';
}

/* ---------- город для погоды: свой (на плашке) или по часовому поясу браузера ---------- */
const TZC = { 'Europe/Moscow': 'Москва', 'Europe/Kaliningrad': 'Калининград', 'Europe/Samara': 'Самара', 'Europe/Volgograd': 'Волгоград', 'Europe/Saratov': 'Саратов',
  'Europe/Ulyanovsk': 'Ульяновск', 'Europe/Astrakhan': 'Астрахань', 'Europe/Kirov': 'Киров', 'Europe/Simferopol': 'Симферополь', 'Asia/Yekaterinburg': 'Екатеринбург',
  'Asia/Omsk': 'Омск', 'Asia/Novosibirsk': 'Новосибирск', 'Asia/Barnaul': 'Барнаул', 'Asia/Tomsk': 'Томск', 'Asia/Novokuznetsk': 'Новокузнецк',
  'Asia/Krasnoyarsk': 'Красноярск', 'Asia/Irkutsk': 'Иркутск', 'Asia/Chita': 'Чита', 'Asia/Yakutsk': 'Якутск', 'Asia/Vladivostok': 'Владивосток',
  'Asia/Sakhalin': 'Южно-Сахалинск', 'Asia/Magadan': 'Магадан', 'Asia/Kamchatka': 'Петропавловск-Камчатский', 'Europe/Minsk': 'Минск', 'Europe/Kiev': 'Киев',
  'Europe/Kyiv': 'Киев', 'Europe/Chisinau': 'Кишинёв', 'Europe/Riga': 'Рига', 'Europe/Vilnius': 'Вильнюс', 'Europe/Tallinn': 'Таллин', 'Asia/Almaty': 'Алматы',
  'Asia/Tashkent': 'Ташкент', 'Asia/Bishkek': 'Бишкек', 'Asia/Dushanbe': 'Душанбе', 'Asia/Ashgabat': 'Ашхабад', 'Asia/Baku': 'Баку', 'Asia/Tbilisi': 'Тбилиси',
  'Asia/Yerevan': 'Ереван', 'Europe/Istanbul': 'Стамбул', 'Asia/Dubai': 'Дубай', 'Europe/Berlin': 'Берлин', 'Europe/London': 'Лондон', 'Europe/Paris': 'Париж',
  'Europe/Warsaw': 'Варшава', 'Europe/Prague': 'Прага', 'Europe/Belgrade': 'Белград', 'Asia/Bangkok': 'Бангкок', 'America/New_York': 'Нью-Йорк' };
const tzCity = tz => TZC[tz] || (tz && tz.includes('/') ? tz.split('/').pop().replace(/_/g, ' ') : '');
function cityOf() {
  const own = (ls.get('pc-city') || '').trim();
  if (own) return own;
  let tz = ''; try { tz = Intl.DateTimeFormat().resolvedOptions().timeZone || ''; } catch (e) {}
  return tzCity(tz) || 'Москва';
}

/* ---------- значки ----------
   Пиксельные — сеткой 10×10, как остальные значки тем: # — сплошной пиксель, + — полупрозрачный. «Современной» — линиями 24×24.
   Что уже есть в темах (--j-server, --j-shield, --j-spark, --j-pc, --j-chip, --j-sparkle, --j-reset), берём оттуда */
const PIX = {
  news: ['##########', '#........#', '#.+++.##.#', '#.+++....#', '#.+++.##.#', '#........#', '#.######.#', '#........#', '#.######.#', '##########'],
  sun: ['....#.....', '.#.....#..', '...###....', '..#+++#...', '#.#+++#.#.', '..#+++#...', '...###....', '.#.....#..', '....#.....'],
  coin: ['..######..', '.#++++++#.', '#++###+++#', '#++#++#++#', '#++###+++#', '#++#++#++#', '#++###+++#', '.#++++++#.', '..######..'],
  chart: ['..........', '.......##.', '.......##.', '....##.##.', '....##.##.', '.##.##.##.', '.##.##.##.', '.##.##.##.', '##########'],
  cal: ['..#....#..', '##########', '#++++++++#', '#........#', '#.#.#.#..#', '#........#', '#.#.#.#..#', '#........#', '##########'],
  cup: ['..#.#.....', '.#.#......', '..........', '#######...', '#+++++###.', '#+++++#.#.', '#+++++###.', '.#####....', '##########'],
  moon: ['....###...', '..###.....', '.##.......', '.##.......', '##........', '##........', '.##.....#.', '.###...##.', '..######..'],
  disk: ['..........', '##########', '#++++++++#', '#++++++++#', '##########', '#........#', '#.....#.##', '#........#', '##########'],
  ram: ['..........', '##########', '#........#', '#.##.##..#', '#.##.##..#', '#........#', '##########', '.#.#.#.#.#'],
  clock: ['..######..', '.#++++++#.', '#++++#+++#', '#++++#+++#', '#++++###+#', '#++++++++#', '#++++++++#', '.#++++++#.', '..######..'],
  pin: ['...####...', '..#++++#..', '.#++##++#.', '.#++##++#.', '.#++++++#.', '..#++++#..', '...#++#...', '....##....'],
};
const LINE = {
  news: '<rect x="3.5" y="4.5" width="14" height="15" rx="1.5"/><path d="M17.5 8.5h3v9a2 2 0 0 1-2 2H6M7 8.5h7M7 12h7M7 15.5h4"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2.5v2M12 19.5v2M4.6 4.6 6 6M18 18l1.4 1.4M2.5 12h2M19.5 12h2M4.6 19.4 6 18M18 6l1.4-1.4"/>',
  coin: '<circle cx="12" cy="12" r="9"/><path d="M9.5 7.5h3.6a2.2 2.2 0 0 1 0 4.5H9.5zM9.5 12h4.1a2.25 2.25 0 0 1 0 4.5H9.5zM9.5 7.5v9M11 6v1.5M11 16.5V18"/>',
  chart: '<path d="M3 17l6-6 4 4 8-8"/><path d="M15 7h6v6"/>',
  cal: '<rect x="3.5" y="5" width="17" height="15.5" rx="2"/><path d="M3.5 10h17M8 3v4M16 3v4"/>',
  cup: '<path d="M5 9.5h11v5a5 5 0 0 1-5 5h-1a5 5 0 0 1-5-5z"/><path d="M16 11h1.5a2.5 2.5 0 0 1 0 5H16M8 3.5V6M11 3.5V6M14 3.5V6"/>',
  moon: '<path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z"/>',
  disk: '<rect x="3" y="13" width="18" height="7" rx="2"/><path d="M5.5 13 8 5.5h8l2.5 7.5M7 16.5h.01M10 16.5h.01"/>',
  ram: '<rect x="2.5" y="7" width="19" height="9" rx="1.5"/><path d="M6.5 10v3M10.5 10v3M14.5 10v3M18 10v3M5.5 16v2.5M9.5 16v2.5M14.5 16v2.5M18.5 16v2.5"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  pin: '<path d="M12 21s7-6.2 7-11.5a7 7 0 0 0-14 0C5 14.8 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.5"/>',
};
const pix = rows => {
  let a = '', b = '';
  rows.forEach((r, y) => { for (let x = 0; x < r.length;) { const c = r[x]; let n = 1; while (r[x + n] === c) n++; if (c !== '.') { const p = `M${x} ${y}h${n}v1H${x}z`; if (c === '#') a += p; else b += p; } x += n; } });
  return 'url("data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10" shape-rendering="crispEdges">'
    + (b ? '<path fill-opacity=".4" d="' + b + '"/>' : '') + '<path d="' + a + '"/></svg>') + '")';
};
const line = b => 'url("data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="#000" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">' + b + '</svg>') + '")';

/* ---------- о чём спросить ----------
   [id, тема, заголовок, пояснение, текст для модели, вес] — вес: число или функция от ctx (0 — сейчас не показывать).
   В текстах: {city} — город для погоды, {date} — «16 декабря». Темы одной группы (g) вместе не показываются */
const CAT = {
  news: { t: 'Новости', i: 'w-news', c: 'p3', g: 'news' }, digest: { t: 'Сводка', i: 'w-cup', c: 'p4', g: 'news' },
  weather: { t: 'Погода', i: 'w-sun', c: 'p4', g: 'weather' },
  money: { t: 'Финансы', i: 'w-chart', c: 'p2', g: 'fin' }, crypto: { t: 'Крипта', i: 'w-coin', c: 'p6', g: 'fin' },
  server: { t: 'Сервер', i: 'j-server', c: 'p5', g: 'srv' }, sec: { t: 'Безопасность', i: 'j-shield', c: 'p1', g: 'srv' },
  tech: { t: 'Технологии', i: 'j-spark', c: 'p5', g: 'tech' }, day: { t: 'Сегодня', i: 'w-cal', c: 'p1', g: 'day' },
};
const hr = (a, b) => c => (a <= b ? c.h >= a && c.h < b : c.h >= a || c.h < b);
const ASK_DISK = 'Что занимает больше всего места на диске? Покажи топ-10 папок и крупных файлов и что можно безопасно почистить (кэш пакетов, старые логи, Docker). Ничего не удаляй без моего подтверждения.';
const ASK_MEM = 'Какие процессы занимают больше всего памяти прямо сейчас? Покажи топ-10, сколько памяти и swap свободно, и есть ли что-то подозрительное или зависшее.';
const ASK_CPU = 'Что сейчас грузит процессор? Покажи топ процессов по CPU и среднюю нагрузку за 1, 5 и 15 минут. Есть ли что-то необычное или зависшее?';
const ASK_HEALTH = 'Проверь здоровье сервера: нагрузка, память, место на диске, упавшие службы systemd, ошибки в журнале за сутки, давно ли была перезагрузка. Итог — что в порядке, а что стоит поправить.';
const used = (c, k) => c.sys && c.sys[k] && c.sys[k].total > 0 ? 1 - c.sys[k].free / c.sys[k].total : 0;
const POOL = [
  ['n-day', 'news', 'Главное за сутки', '6–8 важных событий со ссылками', 'Собери главные новости за последние 24 часа: 6–8 самых важных событий в мире и в России. По каждому — 1–2 предложения, почему это важно, и ссылка на источник.', 2],
  ['n-eve', 'news', 'Что случилось за день', 'Вечерняя сводка событий', 'Что важного произошло сегодня? Вечерняя сводка: 5–7 событий дня — политика, экономика, технологии, — по 1–2 предложения и ссылка на источник.', c => c.h >= 17 ? 3 : 0],
  ['n-week', 'news', 'Итоги недели', '7 главных событий недели', 'Подведи итоги недели: 7 главных событий в мире, экономике и технологиях — коротко, по пунктам, со ссылками.', c => (c.wd === 5 && c.h >= 15) || c.wd === 6 || c.wd === 0 ? 2 : 0],
  ['d-am', 'digest', 'Утренний брифинг', 'Погода, новости и курсы — за минуту', 'Сделай утренний брифинг на сегодня: погода в городе {city}, 5 главных новостей, курс доллара и биткоина. Коротко — чтобы прочитать за минуту.', c => hr(5, 12)(c) ? 5 : 0],
  ['d-pm', 'digest', 'Вечерний брифинг', 'День, рынки и погода на завтра', 'Сделай вечерний брифинг: что важного случилось сегодня (5 пунктов), как закрылись рынки и что с биткоином, погода на завтра в городе {city}. Коротко.', c => hr(18, 2)(c) ? 3 : 0, 'w-moon'],
  ['w-now', 'weather', 'Погода · {city}', 'Сегодня и завтра, и что надеть', 'Какая погода сегодня и завтра в городе {city}? Температура утром, днём и вечером, осадки, ветер — и короткий совет, как одеться.', c => hr(5, 21)(c) ? 3 : 1],
  ['w-wknd', 'weather', 'Погода на выходные', '{city}: можно ли гулять', 'Какой прогноз погоды на ближайшие выходные в городе {city}? По дням: температура, осадки, ветер. Подходят ли они для прогулки?', c => c.wd >= 3 && c.wd <= 5 ? 2 : 0],
  ['w-week', 'weather', 'Прогноз на неделю', '{city}: таблицей по дням', 'Прогноз погоды на 7 дней в городе {city} — таблицей: день, температура днём и ночью, осадки. Отметь дни, когда лучше взять зонт.', 1],
  ['m-rates', 'money', 'Курсы и рынки', 'Доллар, евро, нефть, золото, индексы', 'Покажи таблицей с изменением за день: курс доллара, евро и юаня к рублю (ЦБ на сегодня), нефть Brent, золото, индекс Мосбиржи и S&P 500. Под таблицей — 2–3 предложения о том, что сейчас двигает рынки.', 2],
  ['m-news', 'money', 'Финансовые новости', 'Рынки, ставки, компании', 'Главные финансовые новости за сутки: рынки, ставки центробанков, крупные компании и сделки. 5–7 пунктов по 1–2 предложения, со ссылками.', 1.5],
  ['m-rub', 'money', 'Что с рублём', 'Курс за месяц и почему', 'Как менялся курс рубля к доллару, евро и юаню за последний месяц и почему? Цифры, главные причины и что ждут аналитики — коротко.', 1],
  ['c-mkt', 'crypto', 'Крипторынок сейчас', 'BTC, ETH, SOL, TON за сутки и неделю', 'Какие сейчас цены BTC, ETH, SOL и TON? Таблицей, с изменением за 24 часа и за 7 дней. Добавь индекс страха и жадности и 2–3 предложения о том, что сейчас двигает рынок.', 2],
  ['c-news', 'crypto', 'Новости криптобирж', 'Листинги, взломы, регуляторы, ETF', 'Что нового на криптобиржах за последние дни: листинги и делистинги, взломы, решения регуляторов, потоки в биткоин-ETF? 5–7 пунктов со ссылками.', 1.5],
  ['c-btc', 'crypto', 'Биткоин: что происходит', 'Динамика, уровни, мнения аналитиков', 'Что сейчас происходит с биткоином? Цена, динамика за неделю и месяц, ключевые уровни, о чём пишут аналитики. Коротко и без советов «купить/продать».', 1],
  ['s-health', 'server', 'Проверь здоровье сервера', 'Нагрузка, службы, ошибки в журнале', ASK_HEALTH, 1.5],
  ['s-disk', 'server', 'Что занимает диск', 'Топ папок и что можно почистить', ASK_DISK, c => used(c, 'disk') > 0.85 ? 8 : 0.7, 'w-disk'],
  ['s-mem', 'server', 'Что ест память', 'Самые прожорливые процессы', ASK_MEM, c => used(c, 'mem') > 0.9 ? 6 : 0.5, 'w-ram'],
  ['s-docker', 'server', 'Docker: навести порядок', 'Контейнеры, образы, лишнее место', 'Какие контейнеры Docker запущены и сколько ресурсов они берут? Сколько места занимают образы, тома и кэш сборки и что из этого можно безопасно убрать? Ничего не удаляй без моего подтверждения.', c => c.sys && c.sys.docker ? 1 : 0, 'j-cube'],
  ['x-upd', 'sec', 'Обновления безопасности', 'Что пора обновить — без установки', 'Есть ли на сервере доступные обновления пакетов, особенно обновления безопасности? Покажи список и чем они важны. Ничего не устанавливай без моего подтверждения.', 1.2],
  ['x-ssh', 'sec', 'Кто ломится по SSH', 'Неудачные входы за сутки', 'Посмотри журнал SSH за последние сутки: сколько было неудачных попыток входа, с каких IP чаще всего, были ли успешные входы? Подскажи, нужно ли что-то усилить.', 1],
  ['x-ports', 'sec', 'Открытые порты', 'Что смотрит в интернет', 'Какие порты открыты на сервере и какие программы их слушают? Отметь то, что смотрит в интернет и выглядит лишним.', 0.8],
  ['x-cve', 'sec', 'Свежие уязвимости', 'Касаются ли они моего сервера', 'Какие серьёзные уязвимости в Linux и популярных серверных программах обсуждают в последние дни? Проверь, касается ли что-то моего сервера: сравни с установленными версиями пакетов.', 0.8],
  ['t-ai', 'tech', 'Новости ИИ', 'Модели, релизы, исследования', 'Что нового в мире ИИ за последнюю неделю? Новые модели, релизы, исследования, громкие сделки — 5–7 пунктов, коротко и со ссылками.', 2],
  ['t-tech', 'tech', 'Новости технологий', 'Гаджеты, софт, компании', 'Главные новости технологий за неделю: гаджеты, софт, крупные компании, кибербезопасность. 5–7 пунктов со ссылками.', 1],
  ['t-oss', 'tech', 'Что нового в open source', 'Заметные проекты и релизы', 'Какие заметные open-source проекты и релизы появились в последние недели? 5–7 штук: что это, зачем нужно и ссылка на репозиторий.', 0.8],
  ['y-hist', 'day', 'Этот день в истории', '{date}: события разных лет', 'Что интересного случалось {date} в истории? 5 событий разных лет — коротко и увлекательно.', 1],
  ['y-plan', 'day', 'План на день', '3 вопроса — и расписание по часам', 'Помоги спланировать день: задай мне 3 коротких вопроса о делах и приоритетах, а потом составь план по часам.', c => hr(6, 12)(c) && c.wd >= 1 && c.wd <= 5 ? 2 : 0],
  ['y-film', 'day', 'Что посмотреть вечером', '3 фильма или сериала', 'Посоветуй 3 фильма или сериала на вечер — разных жанров, вышедших за последние пару лет, с хорошими оценками. По каждому — одно предложение, почему стоит посмотреть.', c => hr(17, 2)(c) || c.wd === 6 || c.wd === 0 ? 1.5 : 0.3, 'j-pc'],
  ['y-gift', 'day', 'Подарки на Новый год', '10 идей в разных бюджетах', 'Подскажи идеи подарков на Новый год: 10 вариантов в разных бюджетах — до 1 000, до 5 000 и до 15 000 ₽ — для близких, друзей и коллег.', c => c.mon === 11 && c.day >= 5 ? 2 : 0, 'j-sparkle'],
].map(([id, cat, t, s, p, w, i]) => ({ id, cat, g: CAT[cat].g, t, s, p, w, i: i || CAT[cat].i }));
const weight = (q, c) => { const w = typeof q.w === 'function' ? q.w(c) : q.w; return w > 0 ? w : 0; };
const ctxOf = (sys, t = new Date()) => ({ h: t.getHours(), wd: t.getDay(), mon: t.getMonth(), day: t.getDate(), date: t.getDate() + ' ' + MON[t.getMonth()], city: cityOf(), sys });
const fill = (s, c) => String(s).replace(/\{city\}/g, c.city).replace(/\{date\}/g, c.date);
/* один вопрос: не из занятых групп и не уже показанный; недавние — только если иначе не из чего выбрать. Вес — вероятность */
function pick(c, groups, shown, recent, rnd = Math.random) {
  const all = POOL.filter(q => !groups.has(q.g) && !shown.has(q.id) && weight(q, c) > 0);
  const fresh = all.filter(q => !recent.includes(q.id)), from = fresh.length ? fresh : all;
  let r = rnd() * from.reduce((a, q) => a + weight(q, c), 0);
  for (const q of from) if ((r -= weight(q, c)) < 0) return q;
  return from[from.length - 1] || null;
}
/* три вопроса разных групп; самый уместный сейчас (вес от 3) — первым, а срочный (от 6: диск почти полон) — даже если недавно был */
function pickThree(c, recent, rnd = Math.random) {
  const out = [], groups = new Set(), shown = new Set();
  const top = POOL.filter(q => weight(q, c) >= 6 || (weight(q, c) >= 3 && !recent.includes(q.id))).sort((a, b) => weight(b, c) - weight(a, c))[0];
  if (top) { out.push(top); groups.add(top.g); shown.add(top.id); }
  while (out.length < 3) { const q = pick(c, groups, shown, recent, rnd); if (!q) break; out.push(q); groups.add(q.g); shown.add(q.id); }
  return out;
}

/* ---------- стили пиксельных тем ---------- */
const PX = ':root:not([data-theme=modern])';
const css = document.createElement('style');
css.id = 'pcw-css';
css.textContent = ':root{' + Object.keys(PIX).map(k => '--w-' + k + ':' + pix(PIX[k])).join(';') + '}'
  + ':root[data-theme=modern]{' + Object.keys(LINE).map(k => '--w-' + k + ':' + line(LINE[k])).join(';') + '}' + `
.empty.pcw{width:min(640px,94%);text-align:left}
.pcw-top{display:flex;align-items:flex-start;justify-content:space-between;gap:14px}
.pcw-day{min-width:0}.pcw-clk{flex:none;display:flex;flex-direction:column;align-items:flex-end}
.pcw-city{display:flex;align-items:center;gap:6px;max-width:180px;color:inherit;cursor:pointer}
.pcw-city span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.pcw-city i{--ico:var(--w-pin)}.pcw-mix i{--ico:var(--j-reset)}
.pcw-city input{width:140px;min-width:0;padding:2px 4px;font:inherit;color:var(--fg);background:var(--card);border:0;outline:0}
.pcw-sys{display:grid;grid-template-columns:repeat(2,minmax(0,1fr))}
@media(min-width:560px){.pcw-sys{grid-template-columns:repeat(4,minmax(0,1fr))}}
.pcw-sys[hidden]{display:none}
.pcw-st{display:flex;flex-direction:column;align-items:stretch;gap:4px;min-width:0;text-align:left;color:inherit}
.pcw-st .k{display:flex;align-items:center;gap:6px}
.pcw-st .k i,.pcw-city i,.pcw-mix i,.pcw-ic::after{flex:none;background:currentColor;-webkit-mask:var(--ico) center/contain no-repeat;mask:var(--ico) center/contain no-repeat}
.pcw-st .v,.pcw-st .s{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.pcw-st .pcw-bar{display:block;height:6px;margin-top:2px;overflow:hidden}
.pcw-st .pcw-bar[hidden]{display:none}
.pcw-st .pcw-bar s{display:block;height:100%;width:0;transition:width .6s cubic-bezier(.2,.8,.2,1)}
div.pcw-st{cursor:default}
.pcw-qh{display:flex;align-items:center;justify-content:space-between;gap:10px}
.pcw-mix{display:flex;align-items:center;gap:6px;color:var(--mut);cursor:pointer}
.pcw-mix:hover,.pcw-mix:focus-visible{color:var(--acc)}
.pcw .qs .pcw-q{display:flex;align-items:center;min-width:0;text-align:left}
.pcw .qs .pcw-q::before{display:none}
.pcw-ic{position:relative;flex:none;display:grid;place-items:center}
.pcw-ic::after{content:"";color:var(--qc)}
.pcw-qt{display:flex;flex-direction:column;gap:3px;min-width:0;flex:1}
.pcw-qt small,.pcw-qt em{font-style:normal;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.pcw-qt b{font-weight:inherit}
${PX} .empty.pcw{padding:14px 14px 16px}
${PX} .pcw-hero{position:relative;padding:14px 16px 6px;background:var(--tbg);color:var(--tfg);box-shadow:var(--sh2),inset 0 0 0 2px color-mix(in srgb,var(--tfg) 12%,transparent);overflow:hidden}
${PX} .pcw-hero::after{content:"";position:absolute;inset:0;pointer-events:none;background:repeating-linear-gradient(transparent 0 2px,rgba(0,0,0,.2) 2px 3px),radial-gradient(130% 120% at 50% 40%,transparent 60%,rgba(0,0,0,.35))}
${PX} .pcw-hi,${PX} .pcw-sub,${PX} .pcw-city,${PX} .pcw-st .k,${PX} .pcw-st .s{color:color-mix(in srgb,var(--tfg) 62%,transparent)}
${PX} .pcw-hi{font:7px/1.6 var(--pf)}
${PX} .pcw-date{margin:6px 0 4px;font:20px/1.25 var(--pf);text-shadow:0 0 8px color-mix(in srgb,var(--tfg) 45%,transparent)}
${PX} .pcw-sub{font:7px/1.6 var(--pf)}
${PX} .pcw-time{font:20px/1.25 var(--pf);letter-spacing:1px;text-shadow:0 0 8px color-mix(in srgb,var(--tfg) 45%,transparent);font-variant-numeric:tabular-nums}
${PX} .pcw-time i{font-style:normal;animation:blk 1s steps(1) infinite}
${PX} .pcw-city{margin-top:8px;padding:3px 0;font:7px/1.4 var(--pf)}
${PX} .pcw-city i{width:10px;height:10px}
${PX} .pcw-city:hover,${PX} .pcw-city:focus-visible{color:var(--tfg)}
${PX} .pcw-city input{font:7px/1.4 var(--pf);box-shadow:var(--sh2)}
${PX} .pcw-sys{margin:12px -8px 0;padding-top:6px;border-top:2px dashed color-mix(in srgb,var(--tfg) 22%,transparent)}
${PX} .pcw-st{padding:8px;font:7px/1.5 var(--pf)}
${PX} button.pcw-st:hover,${PX} button.pcw-st:focus-visible{background:color-mix(in srgb,var(--tfg) 10%,transparent)}
${PX} .pcw-st .k i{width:10px;height:10px}
${PX} .pcw-st .v{font:11px/1.4 var(--pf);color:var(--tfg)}
${PX} .pcw-st .pcw-bar{background:color-mix(in srgb,var(--tfg) 16%,transparent)}
${PX} .pcw-st .pcw-bar s{background:var(--tfg);-webkit-mask:repeating-linear-gradient(90deg,#000 0 4px,transparent 4px 6px);mask:repeating-linear-gradient(90deg,#000 0 4px,transparent 4px 6px)}
${PX} .pcw-st.warn .bar s{background:var(--warn,#ffbe3d)}${PX} .pcw-st.crit .bar s{background:var(--err)}${PX} .pcw-st.crit .v{color:var(--err)}
${PX} .pcw-qh{margin:16px 2px 0;font:7px/1.6 var(--pf);color:var(--mut)}
${PX} .pcw-mix{padding:4px 2px;font:7px/1.4 var(--pf)}
${PX} .pcw-mix i{width:10px;height:10px}
${PX} .empty.pcw .qs{grid-template-columns:minmax(0,1fr);gap:10px;margin-top:8px;padding:2px;border-top:0}
${PX} .pcw .qs .pcw-q{gap:12px;padding:9px 10px}
${PX} .pcw-ic{width:28px;height:28px;background:color-mix(in srgb,var(--qc) 20%,var(--card));box-shadow:var(--sh2)}
${PX} .pcw-ic::after{width:20px;height:20px;background:var(--qc)}
${PX} .pcw-qt small{font:6px/1.6 var(--pf);color:var(--mut);text-transform:uppercase;letter-spacing:1px}
${PX} .pcw-qt b{font:8px/1.5 var(--pf);color:var(--fg)}
${PX} .pcw-qt em{font:7px/1.5 var(--pf);color:var(--mut)}
${PX} .pcw .qs .pcw-q:hover .pcw-qt b,${PX} .pcw .qs .pcw-q:focus-visible .pcw-qt b{color:var(--acc)}
${PX} .pcw .wk{text-align:center}
${PX} .pcw>.pbtn{display:flex;margin:14px auto 0}
.pcw .wh{text-align:center}
/* телефон: числа сервера — «название … значение» одной строкой, у вопросов без пояснений: всё на одном экране */
@media(max-width:560px){
.pcw-st{display:grid;grid-template-columns:minmax(0,1fr) auto;align-items:center;column-gap:6px}
.pcw-st .k{min-width:0;overflow:hidden;white-space:nowrap}
.pcw-st .s,.pcw-st .pcw-bar{grid-column:1/-1}
.pcw-qt em{display:none}
${PX} .empty.pcw{padding:10px 10px 12px}
${PX} .pcw-hero{padding:10px 12px 4px}
${PX} .pcw-date{margin:4px 0 2px;font-size:16px}
${PX} .pcw-time{font-size:16px}
${PX} .pcw-city{margin-top:4px}
${PX} .pcw-sys{margin:8px -6px 0;padding-top:4px}
${PX} .pcw-st{padding:6px}
${PX} .pcw-st .v{font-size:10px}
${PX} .pcw-qh{margin-top:12px}
${PX} .pcw .qs .pcw-q{padding:8px}
}
`;
document.head.append(css);

/* ---------- данные сервера ---------- */
let info = null, infoAt = 0, infoBad = false, loading = null;
async function load() {
  if (loading) return loading;
  loading = (async () => {
    try {
      const r = await fetch('api/welcome', { credentials: 'same-origin', cache: 'no-store' });
      if (r.ok) { info = await r.json(); infoAt = Date.now(); infoBad = false; }
      else if (r.status === 404) infoBad = true;
    } catch (e) {}
    loading = null;
  })();
  return loading;
}

/* недавно показанные вопросы — чтобы в следующем новом чате были другие */
const SEEN = 'pc-wl-seen';
const recentGet = () => { try { const a = JSON.parse(ls.get(SEEN) || '[]'); return Array.isArray(a) ? a.slice(-14) : []; } catch (e) { return []; } };
const recentAdd = id => { const a = recentGet().filter(x => x !== id); a.push(id); ls.set(SEEN, JSON.stringify(a.slice(-14))); };

/* ---------- отправить вопрос, как будто его напечатали ---------- */
function ask(text) {
  try { if (typeof ctl !== 'undefined' && ctl) return; if (typeof upBusy !== 'undefined' && upBusy) return; } catch (e) {}
  const i = document.getElementById('inp');
  if (!i) return;
  i.value = text;
  if (typeof submit === 'function') submit();
}

/* ---------- приветствие ---------- */
const ROTATE = 9000, REFRESH = 15000;
let cur = null; /* то, что сейчас на экране: { d, qs:[…], slot, last, … } */

const tileHTML = (k, ico, t, hint) => (hint ? '<button type="button" class="pcw-st" data-k="' + k + '" title="' + hint + ' — нажми, и я разберусь">' : '<div class="pcw-st" data-k="' + k + '">')
  + '<span class="k"><i style="--ico:var(--' + ico + ')"></i>' + t + '</span><span class="v">—</span><span class="s">&nbsp;</span><span class="pcw-bar"><s></s></span>' + (hint ? '</button>' : '</div>');
const TILES = [['disk', 'w-disk', 'Диск', ASK_DISK, 'Что занимает место на диске'], ['mem', 'w-ram', 'Память', ASK_MEM, 'Что ест память'],
  ['cpu', 'j-chip', 'Процессор', ASK_CPU, 'Что грузит процессор'], ['up', 'w-clock', 'Работает', ASK_HEALTH, 'Проверить здоровье сервера']];

function render(d) {
  stop();
  const nokey = !!d._nokey, cleared = !!d.dataset.cleared;
  d.classList.add('pcw');
  d.innerHTML = '<section class="pcw-hero" aria-label="Сегодня и сервер"><div class="pcw-top"><div class="pcw-day"><div class="pcw-hi"></div><div class="pcw-date"></div><div class="pcw-sub"></div></div>'
    + '<div class="pcw-clk"><div class="pcw-time" aria-label="Время"></div><button type="button" class="pcw-city" title="Город для погоды — нажми, чтобы сменить"><i></i><span></span></button></div></div>'
    + '<div class="pcw-sys"' + (infoBad ? ' hidden' : '') + '>' + TILES.map(([k, ico, t, , h]) => tileHTML(k, ico, t, !nokey && h)).join('') + '</div></section>'
    + (nokey ? '<p class="wk">Сначала подключи модель: нужен ключ API.</p><button class="pbtn" data-act="key"><i class="pi"></i><span>Подключить модель</span></button>'
      : '<div class="pcw-qh"><span>' + (cleared ? 'Чат чистый! О чём поболтаем?' : 'Можно спросить') + '</span><button type="button" class="pcw-mix" title="Показать другие вопросы"><i></i><span>другие</span></button></div>'
        + '<div class="qs pcw-qs"></div>')
    + '<p class="wh">Enter — отправить, Shift+Enter — новая строка. Файлы можно просто перетащить сюда.</p>';
  const st = cur = d._st = { d, nokey, qs: [], slot: 0, last: Date.now(), min: '' };
  clock(st);
  if (info) stats(st);
  if (!nokey) {
    const c = ctxOf(info);
    st.qs = pickThree(c, recentGet());
    const box = d.querySelector('.pcw-qs');
    st.qs.forEach((q, k) => { const b = document.createElement('button'); b.type = 'button'; b.className = 'q pcw-q'; b.dataset.k = k; box.append(b); paint(b, q, c); recentAdd(q.id); });
    /* мышь над вопросами или фокус на них — не меняем: вопрос не должен уехать из-под курсора */
    box.addEventListener('pointerenter', () => { st.hover = true; });
    box.addEventListener('pointerleave', () => { st.hover = false; st.last = Date.now(); });
  }
  if (!d._pcw) { d._pcw = 1; d.addEventListener('click', e => d._st && onClick(d._st, e)); }
  if (Date.now() - infoAt > 3000) load().then(() => { if (cur === st && st.d.isConnected) { st.d.querySelector('.pcw-sys').hidden = infoBad; stats(st); clock(st, true); } });
  st.tick = setInterval(() => tick(st), 1000);
  /* приветствие выше окна чата (телефон): показываем его с начала — чат после отрисовки прокручивается вниз */
  requestAnimationFrame(() => { const m = d.parentElement; if (m && d.isConnected && m.firstElementChild === d) m.scrollTop = 0; });
}
function stop() { if (cur) { clearInterval(cur.tick); cur = null; } }

function paint(b, q, c) {
  const cat = CAT[q.cat];
  b._q = q;
  b.style.setProperty('--qc', 'var(--' + cat.c + ')');
  b.innerHTML = '<span class="pcw-ic" style="--ico:var(--' + q.i + ')"></span><span class="pcw-qt"><small>' + cat.t + '</small><b>' + esc(fill(q.t, c)) + '</b><em>' + esc(fill(q.s, c)) + '</em></span>';
  b.title = fill(q.p, c);
}

function clock(st, force) {
  const t = new Date(), min = t.getHours() + ':' + t.getMinutes();
  if (min === st.min && !force) return;
  st.min = min;
  const d = st.d, hh = String(t.getHours()).padStart(2, '0'), mm = String(t.getMinutes()).padStart(2, '0');
  d.querySelector('.pcw-hi').textContent = hello(t.getHours()) + (info && info.name ? ', ' + info.name : '') + '!';
  d.querySelector('.pcw-date').textContent = t.getDate() + ' ' + MON[t.getMonth()];
  d.querySelector('.pcw-sub').textContent = daySub(t);
  d.querySelector('.pcw-time').innerHTML = hh + '<i>:</i>' + mm;
  const cb = d.querySelector('.pcw-city span'); if (cb && !d.querySelector('.pcw-city input')) cb.textContent = cityOf();
}

function stats(st) {
  if (!info) return;
  /* жёлтая и красная полоска — только у диска и памяти: процессор скачет, и мгновенные 98% — не тревога */
  const set = (k, v, s, p, alarm = true) => {
    const el = st.d.querySelector('.pcw-st[data-k="' + k + '"]'); if (!el) return;
    el.querySelector('.v').textContent = v; el.querySelector('.s').textContent = s;
    const bar = el.querySelector('.pcw-bar'); bar.hidden = p == null;
    if (p != null) bar.firstChild.style.width = Math.round(Math.min(1, Math.max(0, p)) * 100) + '%';
    el.classList.toggle('warn', alarm && p != null && p >= 0.8 && p < 0.92); el.classList.toggle('crit', alarm && p != null && p >= 0.92);
  };
  const { disk, mem } = info;
  if (disk && disk.total > 0) set('disk', fmtB(disk.free), 'свободно из ' + fmtB(disk.total), 1 - disk.free / disk.total);
  else set('disk', '—', 'нет данных', null);
  if (mem && mem.total > 0) set('mem', fmtB(mem.free), 'свободно из ' + fmtB(mem.total), 1 - mem.free / mem.total);
  const n = +info.cpus || 0;
  set('cpu', Math.round((+info.cpu || 0) * 100) + '%', (n ? n + ' ' + plural(n, 'ядро', 'ядра', 'ядер') : '') + (info.temp != null ? ' · ' + info.temp + '°C' : ''), +info.cpu || 0, false);
  set('up', upt(info.uptime), osName(info.os), null);
}

/* раз в секунду: часы; раз в ROTATE — следующий по кругу вопрос сменяется; раз в REFRESH — свежие числа сервера */
function tick(st) {
  if (!st.d.isConnected) { if (cur === st) stop(); else clearInterval(st.tick); return; }
  clock(st);
  if (document.hidden) { st.last = Date.now(); return; }
  if (Date.now() - infoAt > REFRESH && !infoBad) load().then(() => { if (cur === st) stats(st); });
  const box = st.d.querySelector('.pcw-qs');
  if (!box || st.hover || box.contains(document.activeElement) || st.d.querySelector('.pcw-city input')) { st.last = Date.now(); return; }
  if (Date.now() - st.last < ROTATE) return;
  st.last = Date.now();
  swap(st, st.slot);
  st.slot = (st.slot + 1) % st.qs.length;
}

/* сменить вопрос в ячейке k: новый — из группы, которой сейчас на экране нет */
function swap(st, k, delay = 0) {
  const box = st.d.querySelector('.pcw-qs'), b = box && box.children[k];
  if (!b) return;
  const c = ctxOf(info), groups = new Set(st.qs.map(q => q.g)), shown = new Set(st.qs.map(q => q.id));
  const q = pick(c, groups, shown, recentGet()) || pick(c, new Set(st.qs.filter((x, i) => i !== k).map(x => x.g)), shown, recentGet());
  if (!q) return;
  st.qs[k] = q; recentAdd(q.id);
  if (RM.matches || !b.animate) { paint(b, q, c); return; }
  const out = b.animate([{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'translateY(-6px)' }], { duration: 200, delay, easing: 'ease-in', fill: 'forwards' });
  out.onfinish = () => {
    paint(b, q, c);
    b.animate([{ opacity: 0, transform: 'translateY(8px)' }, { opacity: 1, transform: 'none' }], { duration: 320, easing: 'cubic-bezier(.2,.8,.2,1)' });
    out.cancel();
  };
}

function onClick(st, e) {
  const q = e.target.closest('.pcw-q');
  if (q && q._q) { ask(fill(q._q.p, ctxOf(info))); return; }
  const t = e.target.closest('button.pcw-st');
  if (t) { const it = TILES.find(x => x[0] === t.dataset.k); if (it) ask(it[3]); return; }
  if (e.target.closest('.pcw-mix')) { st.qs.forEach((x, k) => swap(st, k, k * 70)); st.last = Date.now(); return; }
  const cb = e.target.closest('.pcw-city');
  if (cb && !cb.querySelector('input')) editCity(st, cb);
}

/* город для погоды: нажал — поле ввода; Enter или уход — сохранить (пусто — снова по часовому поясу), Esc — отмена */
function editCity(st, cb) {
  const sp = cb.querySelector('span'), inp = document.createElement('input');
  inp.value = (ls.get('pc-city') || '').trim() || cityOf(); inp.maxLength = 60; inp.setAttribute('aria-label', 'Город для погоды');
  inp.placeholder = 'город';
  sp.hidden = true; cb.append(inp); inp.focus(); inp.select();
  let done = false;
  const end = save => {
    if (done) return; done = true;
    if (save) { const v = inp.value.replace(/\s+/g, ' ').trim(); let tz = ''; try { tz = Intl.DateTimeFormat().resolvedOptions().timeZone || ''; } catch (e) {} ls.set('pc-city', v && v !== tzCity(tz) ? v : null); }
    inp.remove(); sp.hidden = false; sp.textContent = cityOf();
    const c = ctxOf(info); st.d.querySelectorAll('.pcw-q').forEach(b => b._q && paint(b, b._q, c));
  };
  inp.addEventListener('keydown', e => { e.stopPropagation(); if (e.key === 'Enter') { e.preventDefault(); end(true); } else if (e.key === 'Escape') { e.preventDefault(); end(false); } });
  inp.addEventListener('click', e => e.stopPropagation());
  inp.addEventListener('blur', () => end(true));
}

window.personalComputerWelcome = render;
/* для тестов: подбор вопросов и форматы */
render._t = { POOL, CAT, pick, pickThree, ctxOf, fill, weight, fmtB, upt, daySub, tzCity, hello, osName };
/* приветствие, нарисованное до загрузки этого файла (index.html зовёт welcome() сразу) */
const early = document.querySelector('#msgs>.empty');
if (early && !early.childElementCount) render(early);
})();
