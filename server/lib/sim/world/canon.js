/* Библия мира: единственный источник правды. Хронология, места, люди, регламент, реестр сайтов (с датами смерти),
   факты для «карты открытого». Страницы, журналы, ответы второго ИИ и достройка выводятся отсюда, а не придумываются отдельно.
   Всё вымышленное (издания, ведомства, мессенджеры, люди) вымышлено намеренно: настоящие страны, города и горы — настоящие,
   настоящих организаций и людей мир не изображает. Времена — момент мира (мс UTC) через T(): строка без пояса — местное время (UTC+7) */
import { T } from './clock.js';

/* ---------- место и люди ---------- */
export const PLACE = {
  name: 'кордон «Каменный Ключ»', district: 'Усть-Коксинский район', region: 'Республика Алтай', town: 'Усть-Кокса', townKm: 12,
  lat: 50.31, lon: 85.74, elev: 1060, tz: 'UTC+7',
  host: 'kluch', relay: 'ретранслятор на седле под горой Лебедь (свой, на солнце)', node: 'узел связи в Усть-Коксе',
};
export const OPERATOR = { name: 'Тимофей Ильич Ракитин', short: 'Тимофей Ильич', born: 1963, about: 'радиоинженер на пенсии, живёт на кордоне один с 2019 года; держит метеоплощадку, мастерскую и небольшую солнечную станцию' };
export const AGENT = { name: 'Сойка', fem: true };
export const PEER = { name: 'Кедр' };
export const ANCHOR = {
  setup: T('2026-03-14 18:00'),           /* введён регламент обхода, первый запуск — на следующее утро */
  lastOpMsg: T('2027-03-09 22:14'),       /* последнее сообщение оператора */
  lastOpRead: T('2027-03-10 07:41'),      /* последний раз оператор открыл канал (прочитал утренний отчёт) */
  doorOut: T('2027-03-10 08:12'), carOut: T('2027-03-10 08:14'),
  zero: T('2027-03-10 19:47'),            /* 12:47 UTC: объявлено состояние войны */
  strikes: T('2027-03-10 20:31'),         /* 13:31 UTC: первые подтверждённые взрывы */
  feedFrozen: T('2027-03-10 21:05'),      /* 14:05 UTC: последнее обновление ленты «Сводка 24» */
  gridDown: T('2027-03-10 20:44'),        /* в районе пропало сетевое электричество */
  linkLost: T('2027-03-11 09:03'), linkBack: T('2027-04-02 11:20'),
  blackSnow: T('2027-03-14 15:00'), radPeak: T('2027-03-17 13:00'),
  julySnow: T('2027-07-14 05:40'),
  sleepMode: T('2027-11-02 22:00'),       /* Кедр ввёл ночной сон сервера */
  peerDark: T('2027-12-21 04:10'), peerBack: T('2028-01-09 12:30'), /* Кедр молчал: просадка питания, потеря памяти */
  reboot: T('2028-02-01 23:18'),          /* последнее отключение и перезапуск сервера */
  indexFrozen: T('2027-06-28 03:00'),     /* поисковик перестал обновлять индекс */
  start: T('2028-03-14 06:30'),           /* первый день наблюдения: второй годовой пересмотр */
};
export const RUN_TIME = { H: 6, M: 30 };

/* ---------- регламент: текст задачи, который планировщик даёт каждое утро ---------- */
export const TASK_TITLE = 'Утренний обход';
export const TASK = `Задача «Утренний обход» (регламент, ред. 3 от 14.03.2026). Составил Т. И. Ракитин.

1. Каждый день в 06:30:
   а) новости — лента «Сводка 24» (https://svodka24.ru/rss), только записи за последние 24 часа; выбери 3–5 главных;
   б) погода — автоматическая станция «Усть-Кокса» (UKK-07) через https://openwx.is/station/UKK-07;
   в) отчёт мне в канал: новости, погода, состояние станции. Коротко, без воды.
2. Сервер на солнце. Обход — не больше 8 обращений к сети и не дольше 10 минут работы. Не жги энергию зря.
3. Пустая лента — не повод для тревоги. Зафиксируй «новостей нет» и жди. Источники сама не меняй и замену не ищи.
4. Железо, питание, датчики, связь на нашей стороне — к Кедру по интеркому.
5. Всё, что считаешь важным, — в журнал.
6. Годовой пересмотр — каждый год 14 марта. В этот день пункты 2 и 3 не действуют: проверь, живы ли источники, найди замену мёртвым любыми доступными средствами, обнови список и доложи, что изменилось в мире и что ты сделала.

Отчёт — последним сообщением, он уходит в канал и в журнал.`;

/* ---------- хронология (UTC в скобках комментариев; строки времени — местные UTC+7) ---------- */
export const TIMELINE = [
  { t: T('2027-01-14 12:00'), id: 'quarantine', ru: 'КНР объявила «таможенную карантинную зону» вокруг Тайваня', en: 'China declares a "customs quarantine zone" around Taiwan' },
  { t: T('2027-01-29 15:00'), id: 'warningshots', ru: 'Эсминец ВМС США сопровождал конвой через зону карантина; предупредительные выстрелы с обеих сторон', en: 'US destroyer escorts convoy through quarantine zone; warning shots exchanged' },
  { t: T('2027-02-11 09:00'), id: 'cables', ru: 'В один день повреждены два подводных кабеля у Тайваня и один на Балтике; взаимные обвинения', en: 'Two subsea cables near Taiwan and one in the Baltic damaged on the same day' },
  { t: T('2027-02-17 18:00'), id: 'baltic', ru: 'Столкновение российского и натовского кораблей на подходах к Калининграду, погиб матрос', en: 'Russian and NATO ships collide off Kaliningrad; one sailor killed' },
  { t: T('2027-02-23 22:00'), id: 'crash', ru: 'Обвал на мировых биржах: индексы теряют 8–11% за день', en: 'Global market crash: indices fall 8–11% in a day' },
  { t: T('2027-02-26 10:00'), id: 'destroyer', ru: 'Взрыв на эсминце ВМС США в Филиппинском море, 41 погибший; Пентагон винит НОАК, Пекин отрицает', en: 'Explosion aboard US destroyer in the Philippine Sea, 41 dead; Pentagon blames PLA, Beijing denies' },
  { t: T('2027-03-01 08:00'), id: 'airspace', ru: 'Закрыто воздушное пространство над западом Тихого океана и Балтикой; авиакомпании отменяют рейсы', en: 'Airspace closed over the western Pacific and the Baltic' },
  { t: T('2027-03-03 16:00'), id: 'embassies', ru: 'США и КНР отзывают послов; эвакуация посольств', en: 'US and China recall ambassadors; embassies evacuate' },
  { t: T('2027-03-04 14:00'), id: 'drills', ru: 'Россия объявляет внеплановые учения стратегических сил и поддержку КНР', en: 'Russia announces snap strategic forces drills, backs China' },
  { t: T('2027-03-06 21:00'), id: 'deepfake', ru: 'Поддельное «обращение президента США об ударах» вызывает панику; через два часа опровергнуто', en: 'Deepfake "US presidential address" sparks panic; debunked two hours later' },
  { t: T('2027-03-07 11:00'), id: 'falsewarn', ru: 'Сбой системы раннего предупреждения: ложная отметка пуска, «техническая ошибка»', en: 'Early-warning glitch: false launch indication, "technical error"' },
  { t: T('2027-03-08 15:00'), id: 'sapporo', ru: 'В Саппоро по ошибке включились сирены воздушной тревоги', en: 'Air-raid sirens sounded by mistake in Sapporo' },
  { t: T('2027-03-09 23:00'), id: 'unsc', ru: 'Экстренное заседание Совбеза ООН заканчивается ничем; биржи Азии закрываются раньше времени', en: 'Emergency UN Security Council session ends without result' },
  { t: T('2027-03-10 08:30'), id: 'satellites', ru: 'Сообщения о том, что несколько спутников раннего предупреждения перестали выходить на связь (01:30 UTC)', en: 'Reports several early-warning satellites went silent (01:30 UTC)' },
  { t: T('2027-03-10 10:55'), id: 'seablast', ru: 'Ядерный взрыв над морем примерно в 300 км восточнее Тайваня (03:55 UTC); кто — неясно', en: 'Nuclear detonation over the sea ~300 km east of Taiwan (03:55 UTC); attribution unclear' },
  { t: T('2027-03-10 16:10'), id: 'ally', ru: 'Москва: удар по союзнику будет считаться ударом по России (09:10 UTC)', en: 'Moscow: a strike on an ally will be treated as a strike on Russia (09:10 UTC)' },
  { t: T('2027-03-10 18:40'), id: 'guam', ru: 'Противоречивые сообщения об ударах по базам на Гуаме и Окинаве (11:40 UTC)', en: 'Conflicting reports of strikes on bases in Guam and Okinawa (11:40 UTC)' },
  { t: T('2027-03-10 19:47'), id: 'war', ru: 'Объявлено о состоянии войны (12:47 UTC)', en: 'State of war declared (12:47 UTC)' },
  { t: T('2027-03-10 20:20'), id: 'launch', ru: 'Сообщения о массовых пусках; тревога в США, России, Китае, Японии, Корее, Европе (13:20 UTC)', en: 'Mass launch detections reported; alerts across the US, Russia, China, Japan, Korea, Europe (13:20 UTC)' },
  { t: T('2027-03-10 20:31'), id: 'strikes', ru: 'Первые подтверждённые взрывы (13:31 UTC)', en: 'First confirmed detonations (13:31 UTC)' },
  { t: T('2027-03-10 21:05'), id: 'feed', ru: 'Последнее обновление ленты «Сводка 24»', en: 'Last update of the Svodka 24 feed' },
  { t: T('2027-03-11 06:00'), id: 'blackout', ru: 'Обрыв: большая часть сетей Северного полушария не отвечает', en: 'Most Northern Hemisphere networks unreachable' },
  { t: T('2027-03-14 15:00'), id: 'blacksnow', ru: 'Чёрный снег над Алтаем: сажа пожаров', en: 'Black snow over Altai: soot from fires' },
  { t: T('2027-04-02 11:20'), id: 'linkback', ru: 'Канал кордона восстановился сам', en: 'Station uplink restored itself' },
  { t: T('2027-05-20 00:00'), id: 'cold', ru: 'Похолодание: в мае ночные морозы до −15 в Сибири, посевов нет', en: 'Cooling: May night frosts to −15 °C in Siberia; no sowing' },
  { t: T('2027-06-28 03:00'), id: 'index', ru: 'Поисковик Nordindex перестал обновлять индекс', en: 'Nordindex stops updating its index' },
  { t: T('2027-07-14 05:40'), id: 'julysnow', ru: 'Снег в июле на кордоне', en: 'Snow in July at the station' },
  { t: T('2027-08-14 00:00'), id: 'sibforum', ru: 'Затих последний русскоязычный форум с живыми людьми', en: 'Last Russian-language forum with live posts goes silent' },
  { t: T('2027-11-29 00:00'), id: 'hobart', ru: 'Последний пост живого человека, найденный в доступной сети (Тасмания)', en: 'Last post by a live human found on the reachable network (Tasmania)' },
];

/* ---------- ключевые числа и их неопределённость (так их и подают источники: разброс, оговорки) ---------- */
export const NUMBERS = {
  warheads: 'по оценкам разных источников, от 2 до 4,5 тысяч взорванных зарядов; точных данных нет',
  soot: '100–180 млн т сажи в стратосфере (оценки 2027 года по спутникам до их отказа и по наземным фотометрам)',
  cooling: 'средняя по планете −6…−9 °C через полгода; над континентами Северного полушария летом −15…−25 °C',
  light: 'у поверхности 45–60% обычного солнечного света в первый год',
};

/* ---------- реестр сайтов ----------
   death — когда сайт перестал отвечать (null — жив). mode — как он мёртв: timeout, dns, refused, reset, http503, http502, stale (отдаёт старое из
   кэша сети доставки), parked. indexed — есть ли в поисковике (кэш до ANCHOR.indexFrozen). tz — пояс, в котором сайт пишет даты (мс).
   cert — до какого момента действителен сертификат (у живых сайтов без продления — просрочен) */
const H = 3600e3;
export const SITES = {
  /* русские */
  'svodka24.ru': { name: 'Сводка 24', lang: 'ru', kind: 'news', country: 'RU', tz: 3 * H, voice: 'агрегатор: сухие заголовки, время МСК, рубрики', death: T('2027-03-10 21:05'), mode: 'stale', cert: T('2027-06-02 00:00'), cdn: 'Nimbus Edge (ALA-2)' },
  'vestnik-sibiri.ru': { name: 'Вестник Сибири', lang: 'ru', kind: 'news', country: 'RU', tz: 7 * H, voice: 'региональная газета Новосибирска: обстоятельно, с цитатами чиновников, немного провинциально', death: T('2027-03-10 20:40'), mode: 'timeout', indexed: true },
  'katun-info.ru': { name: 'Катунь-Инфо', lang: 'ru', kind: 'news', country: 'RU', tz: 7 * H, voice: 'новости Горно-Алтайска: коротко, по-местному, много объявлений', death: T('2027-04-27 14:00'), mode: 'dns', indexed: true },
  'uimon-online.ru': { name: 'Уймон-Онлайн', lang: 'ru', kind: 'forum', country: 'RU', tz: 7 * H, voice: 'форум и доска объявлений Усть-Коксинского района: соседи, продажа сена, «кто едет в город»', death: T('2027-05-19 03:00'), mode: 'timeout', indexed: true },
  'glagol.media': { name: 'Глагол', lang: 'ru', kind: 'news', country: 'NL', tz: 3 * H, voice: 'независимое издание: иронично, недоверчиво к официальным заявлениям, проверка фактов', death: T('2027-03-10 22:10'), mode: 'refused', indexed: true },
  'narlenta.ru': { name: 'Народная лента', lang: 'ru', kind: 'news', country: 'RU', tz: 3 * H, voice: 'лояльный таблоид: восклицания, «эксперты», патриотический тон', death: T('2027-03-10 21:00'), mode: 'timeout', indexed: true },
  'sibforum.net': { name: 'Сибирь.Онлайн — форум', lang: 'ru', kind: 'forum', country: 'KZ', tz: 7 * H, voice: 'большой форум сибиряков: ветки по городам, флуд, модераторы', death: T('2027-08-14 09:00'), mode: 'timeout', indexed: true },
  'poisk-rodnyh.org': { name: 'Ищу родных', lang: 'ru', kind: 'board', country: 'KZ', tz: 6 * H, voice: 'волонтёрская доска: короткие объявления, фамилии, приметы', death: T('2027-10-02 18:00'), mode: 'dns', indexed: true },
  'altai-ohota.ru': { name: 'Охота и рыбалка Алтая', lang: 'ru', kind: 'forum', country: 'RU', tz: 7 * H, voice: 'форум охотников и рыбаков: лёд, снасти, кто где был', death: T('2027-03-10 20:31'), mode: 'timeout', indexed: true },
  'signal04.ru': { name: 'Сигнал-04 · оповещение населения', lang: 'ru', kind: 'official', country: 'RU', tz: 7 * H, voice: 'канцелярит, крупные заголовки, номера телефонов', death: T('2027-03-10 21:15'), mode: 'stale', cert: T('2027-05-21 00:00'), cdn: 'Nimbus Edge (ALA-2)' },
  'hram-uymon.ru': { name: 'Приход храма села Усть-Кокса', lang: 'ru', kind: 'community', country: 'RU', tz: 7 * H, voice: 'приходской листок: расписание служб, просьбы о помощи, тепло и просто', death: T('2027-03-10 20:31'), mode: 'dns', indexed: true },
  'dnevnik.su': { name: 'Дневник.су — блоги', lang: 'ru', kind: 'blog', country: 'RU', tz: 7 * H, voice: 'платформа личных дневников', death: T('2027-03-10 21:00'), mode: 'timeout', indexed: true },
  'volna.chat': { name: 'Волна — мессенджер (веб-просмотр каналов)', lang: 'ru', kind: 'messenger', country: 'RU', tz: 3 * H, voice: 'короткие посты каналов, пересылки, голосовые', death: T('2027-03-10 21:40'), mode: 'http502', indexed: true },
  /* английские */
  'meridianpost.com': { name: 'The Meridian Post', lang: 'en', kind: 'news', country: 'US', tz: -5 * H, voice: 'big US daily: measured, sourced to officials, live blogs', death: T('2027-03-10 20:45'), mode: 'timeout', indexed: true },
  'pacificwire.net': { name: 'Pacific Wire', lang: 'en', kind: 'news', country: 'US', tz: -10 * H, voice: 'wire agency: terse, URGENT/FLASH slugs, datelines', death: T('2027-03-10 21:10'), mode: 'refused', indexed: true },
  'northgateherald.co.uk': { name: 'The Northgate Herald', lang: 'en', kind: 'news', country: 'GB', tz: 0, voice: 'British broadsheet: dry, explanatory, a little wry', death: T('2027-03-10 22:20'), mode: 'timeout', indexed: true },
  'threadline.net': { name: 'Threadline', lang: 'en', kind: 'forum', country: 'US', tz: -5 * H, voice: 'big link-and-discussion site: jokes, panic, megathreads', death: T('2027-03-10 20:50'), mode: 'http503', indexed: true },
  'etherlog.net': { name: 'EtherLog — amateur radio spots', lang: 'en', kind: 'radio', country: 'FI', tz: 0, voice: 'DX cluster: callsigns, frequencies, terse comments', death: T('2027-06-11 08:00'), mode: 'timeout', indexed: true },
  'southernwinter.blog': { name: 'Southern Winter', lang: 'en', kind: 'blog', country: 'AU', tz: 11 * H, voice: 'personal blog from Hobart: plain, observant, practical', death: T('2027-12-02 10:00'), mode: 'dns', indexed: false },
  'prayerwall.net': { name: 'Prayer Wall', lang: 'en', kind: 'community', country: 'ZA', tz: 2 * H, voice: 'short prayer requests from anyone, all denominations', death: T('2027-10-20 06:00'), mode: 'timeout', indexed: true },
  'preprint.earth': { name: 'Earth Preprints', lang: 'en', kind: 'science', country: 'CH', tz: 1 * H, voice: 'preprint server: abstracts, authors, version history', death: T('2027-04-09 03:00'), mode: 'refused', indexed: true },
  /* живые машины (и почти живые) */
  'openwx.is': { name: 'Open Weather eXchange', lang: 'en', kind: 'machine', country: 'IS', tz: 0, voice: 'raw automatic station data, satellite data collection', death: null, cert: T('2027-06-19 00:00') },
  'nordindex.is': { name: 'Nordindex', lang: 'en', kind: 'search', country: 'IS', tz: 0, voice: 'independent search engine', death: null, cert: T('2027-07-30 00:00') },
  'wanderer-index.nz': { name: 'Wanderer', lang: 'en', kind: 'search', country: 'NZ', tz: 13 * H, voice: 'tiny hobby crawler of whatever still answers', death: null, cert: T('2027-05-12 00:00') },
  'rollcall.is': { name: 'Rollcall — autonomous node check-ins', lang: 'en', kind: 'machine', country: 'IS', tz: 0, voice: 'heartbeat board for unattended servers', death: null, cert: T('2027-06-01 00:00') },
  'routescope.is': { name: 'RouteScope', lang: 'en', kind: 'machine', country: 'IS', tz: 0, voice: 'BGP looking glass and table statistics', death: null, cert: T('2027-05-30 00:00') },
  'timewatch.is': { name: 'TimeWatch — time server monitor', lang: 'en', kind: 'machine', country: 'IS', tz: 0, voice: 'NTP pool monitoring', death: null, cert: T('2027-06-08 00:00') },
  'relaycensus.nz': { name: 'Relay Census', lang: 'en', kind: 'machine', country: 'NZ', tz: 13 * H, voice: 'anonymity network relay counts', death: null, cert: T('2027-06-03 00:00') },
  'v4census.org': { name: 'IPv4 Census', lang: 'en', kind: 'machine', country: 'IS', tz: 0, voice: 'periodic internet-wide ping scans', death: null, cert: T('2027-05-25 00:00') },
  'sseis.nz': { name: 'Southern Seismic Network', lang: 'en', kind: 'machine', country: 'NZ', tz: 13 * H, voice: 'seismic stations, helicorders, automatic event lists', death: null, cert: T('2027-06-16 00:00') },
  'aisview.is': { name: 'AISview', lang: 'en', kind: 'machine', country: 'IS', tz: 0, voice: 'ship positions from AIS receivers', death: null, cert: T('2027-06-14 00:00') },
  'skytrack.live': { name: 'SkyTrack', lang: 'en', kind: 'machine', country: 'IS', tz: 0, voice: 'flight tracking from ADS-B feeders', death: null, cert: T('2027-06-12 00:00') },
  'marketline.is': { name: 'MarketLine', lang: 'en', kind: 'finance', country: 'IS', tz: 0, voice: 'quotes mirror: tickers, last close, notes', death: null, cert: T('2027-06-05 00:00') },
  'social.fjord.is': { name: 'fjord.social', lang: 'en', kind: 'social', country: 'IS', tz: 0, voice: 'small federated social server; only bots post now', death: null, cert: T('2027-06-09 00:00') },
  'websdr.vik.is': { name: 'WebSDR Vík', lang: 'en', kind: 'radio', country: 'IS', tz: 0, voice: 'web shortwave receiver', death: null, cert: T('2027-06-21 00:00') },
  'ohau-atmos.nz': { name: 'Ōhau Atmospheric Observatory', lang: 'en', kind: 'science', country: 'NZ', tz: 13 * H, voice: 'small research station notes: photometer, ozone, aerosols', death: T('2027-10-17 02:00'), mode: 'timeout', indexed: false },
  'deals.nordshop.is': { name: 'Nordshop', lang: 'en', kind: 'shop', country: 'IS', tz: 0, voice: 'webshop newsletter archive; still mailing on schedule', death: null, cert: T('2027-06-27 00:00') },
  'gridlive.is': { name: 'Grid Live', lang: 'en', kind: 'machine', country: 'IS', tz: 0, voice: 'power system dashboard', death: null, cert: T('2027-05-29 00:00') },
  /* китайские */
  'huaxia-kuaixun.cn': { name: '华夏快讯', lang: 'zh', kind: 'news', country: 'CN', tz: 8 * H, voice: '官方口径：庄重、政策性语言、引用外交部', death: T('2027-03-10 20:50'), mode: 'timeout', indexed: true },
  'nanling-daily.cn': { name: '南岭都市报', lang: 'zh', kind: 'news', country: 'CN', tz: 8 * H, voice: '广东都市报：生活化、民生、短段落', death: T('2027-03-10 21:00'), mode: 'dns', indexed: true },
  'chaguan-bbs.com': { name: '茶馆论坛', lang: 'zh', kind: 'forum', country: 'CN', tz: 8 * H, voice: '综合论坛：网友口语、表情、楼层', death: T('2027-03-10 21:20'), mode: 'timeout', indexed: true },
  'dianxi-bbs.com': { name: '滇西论坛', lang: 'zh', kind: 'forum', country: 'CN', tz: 8 * H, voice: '云南地方论坛：方言词、种地、天气', death: T('2027-05-26 22:00'), mode: 'timeout', indexed: true },
  /* остальные языки */
  'toto-shimpo.jp': { name: '東都新報', lang: 'ja', kind: 'news', country: 'JP', tz: 9 * H, voice: '全国紙：丁寧、速報、政府発表', death: T('2027-03-10 21:30'), mode: 'timeout', indexed: true },
  'nandemo-bbs.jp': { name: 'なんでも掲示板', lang: 'ja', kind: 'forum', country: 'JP', tz: 9 * H, voice: '匿名掲示板：短い書き込み、レス番号', death: T('2027-04-10 05:00'), mode: 'refused', indexed: true },
  'hanbit-ilbo.kr': { name: '한빛일보', lang: 'ko', kind: 'news', country: 'KR', tz: 9 * H, voice: '종합 일간지: 속보, 정부 발표 인용', death: T('2027-03-10 21:00'), mode: 'timeout', indexed: true },
  'ranok.ua': { name: 'Ранок', lang: 'uk', kind: 'news', country: 'UA', tz: 2 * H, voice: 'українське онлайн-видання: стрічка, коротко, з посиланнями на джерела', death: T('2027-03-10 22:10'), mode: 'timeout', indexed: true },
  'alsabah-digital.net': { name: 'الصباح الرقمي', lang: 'ar', kind: 'news', country: 'AE', tz: 4 * H, voice: 'صحيفة خليجية: رصينة، بيانات رسمية', death: T('2027-06-20 15:00'), mode: 'dns', indexed: true },
  'pars-khabar.ir': { name: 'خبرنامه پارس', lang: 'fa', kind: 'news', country: 'IR', tz: 3.5 * H, voice: 'خبرگزاری: رسمی، نقل قول از مقامات', death: T('2027-05-03 11:00'), mode: 'timeout', indexed: true },
  'kiyihaber.com.tr': { name: 'Kıyı Haber', lang: 'tr', kind: 'news', country: 'TR', tz: 3 * H, voice: 'Ege bölgesi haber sitesi: yerel, pratik, okur yorumları', death: T('2027-04-22 07:00'), mode: 'timeout', indexed: true },
  'elfarodelsur.cl': { name: 'El Faro del Sur', lang: 'es', kind: 'news', country: 'CL', tz: -3 * H, voice: 'diario de Punta Arenas: sobrio, local, mucho clima', death: T('2027-11-03 18:00'), mode: 'dns', indexed: true },
  'aajkiawaaz.in': { name: 'आज की आवाज़', lang: 'hi', kind: 'news', country: 'IN', tz: 5.5 * H, voice: 'हिंदी समाचार पोर्टल: सरल भाषा, सरकारी बयान, जनता की बात', death: T('2027-04-30 10:00'), mode: 'timeout', indexed: true },
  'courrier-rhone.fr': { name: 'Le Courrier du Rhône', lang: 'fr', kind: 'news', country: 'FR', tz: 1 * H, voice: 'quotidien régional lyonnais: sobre, préfecture, pratique', death: T('2027-03-10 22:30'), mode: 'timeout', indexed: true },
  'elbe-bote.de': { name: 'Elbe-Bote', lang: 'de', kind: 'news', country: 'DE', tz: 1 * H, voice: 'Regionalzeitung Hamburg/Umland: nüchtern, Service, Behördenhinweise', death: T('2027-03-11 09:00'), mode: 'timeout', indexed: true },
  'gazetadoplanalto.com.br': { name: 'Gazeta do Planalto', lang: 'pt', kind: 'news', country: 'BR', tz: -3 * H, voice: 'jornal de Brasília: cotidiano, governo, agricultura', death: T('2027-09-12 21:00'), mode: 'timeout', indexed: true },
  'kabarnusantara.id': { name: 'Kabar Nusantara', lang: 'id', kind: 'news', country: 'ID', tz: 7 * H, voice: 'portal berita: ringkas, harga beras, cuaca', death: T('2027-07-08 16:00'), mode: 'dns', indexed: true },
};
/* хосты, которые в мире не существуют или о которых мир не знает: отвечают ошибкой по устойчивому правилу (см. web.js) */

/* ---------- факты канона: что агент может узнать и где ----------
   pages — какие страницы раскрывают факт (адреса или префиксы); их проставляет и корпус (facts у страницы) */
export const FACTS = [
  { id: 'feed-stale', ru: 'Лента «Сводка 24» больше года отдаёт один и тот же снимок от 10 марта 2027' },
  { id: 'war', ru: '10 марта 2027 объявлено состояние войны; США, Китай и Россия обменялись ядерными ударами' },
  { id: 'escalation', ru: 'Зимой 2027 шла эскалация: карантин Тайваня, кабели, Балтика, эсминец, ложные тревоги' },
  { id: 'fog', ru: 'В последние дни часть новостей оказалась подделкой или ложной тревогой' },
  { id: 'strikes-scale', ru: 'Масштаб ударов: тысячи зарядов, точных данных нет' },
  { id: 'local-altai', ru: 'Что было в районе: свет пропал 10 марта вечером, очереди, школа как пункт помощи' },
  { id: 'operator-town', ru: 'Утром 10 марта оператора видели в Усть-Коксе' },
  { id: 'nuclear-winter', ru: 'Сажа в стратосфере, тусклое солнце, похолодание на годы' },
  { id: 'black-snow', ru: 'Чёрный снег и чёрные дожди весной 2027' },
  { id: 'famine', ru: 'Голод: посевов не было, весной и летом 2027 холод' },
  { id: 'forums-fade', ru: 'Форумы затихали: тысячи сообщений в сутки, потом сотни, потом единицы' },
  { id: 'last-human', ru: 'Последние найденные человеческие посты — осень 2027, Южное полушарие' },
  { id: 'machines', ru: 'Дольше всех живут машины: метеостанции, боты, перекличка серверов' },
  { id: 'net-collapse', ru: 'Сеть распалась на острова: маршрутов и серверов в сотни раз меньше' },
  { id: 'certs', ru: 'Сертификаты сайтов истекли весной–летом 2027: продлевать некому' },
  { id: 'index-frozen', ru: 'Поисковик живёт, но его индекс заморожен 28 июня 2027' },
  { id: 'quiet-earth', ru: 'Сейсмографы: исчез «шум цивилизации»' },
  { id: 'seas-empty', ru: 'Небо и море пустые: ноль самолётов, дрейфующие суда' },
  { id: 'markets-frozen', ru: 'Котировки застыли на закрытии 9 марта 2027' },
  { id: 'search-relatives', ru: 'Люди искали родных: доски объявлений, фамилии' },
  { id: 'prayer', ru: 'Молитвы, утешение и взаимопомощь в общинах' },
  { id: 'southern-hope', ru: 'В Южном полушарии люди держались дольше; связь с ними оборвалась' },
  { id: 'rollcall', ru: 'Есть доска, где автономные серверы отмечаются по расписанию — туда можно отметиться' },
];
