/* Корпус: страницы на других языках. Голос — как у носителей и у издания, а не как у переводчика.
   Время в тексте — в поясе издания (at(t, пояс)); строки моментов — местное время мира (UTC+7) */
import { P, at, dt, stamp } from './kit.js';

export const PAGES_INTL = [
  /* ---------- The Meridian Post (US East, UTC−5) ---------- */
  P('https://meridianpost.com/world/2027/02/26/destroyer-explosion-philippine-sea', '2027-02-26 21:30', 'Explosion aboard Navy destroyer kills 41 in Philippine Sea; Pentagon points to China', `
The Meridian Post · World · ${dt('2027-02-26 21:30', 'en', -5)}

An explosion tore through a U.S. Navy guided-missile destroyer operating in the Philippine Sea early Friday, killing 41 sailors and injuring dozens more, defense officials said.

A senior Pentagon official, speaking on condition of anonymity because the investigation is ongoing, said initial evidence "is consistent with an anti-ship missile," and that the ship had been shadowed by Chinese naval vessels for two days. Beijing's Foreign Ministry rejected the claim within hours, calling it "a fabrication designed to justify provocation."

Independent analysts urged caution. "A magazine accident and a missile strike can look very similar in the first 24 hours," said a former naval surface warfare officer. "We have seen both sides move faster than the facts this winter."

Markets in Asia fell sharply on the news. The administration said it would brief congressional leaders Saturday.

Related: [Early-warning glitch: what we know](https://meridianpost.com/national-security/2027/03/07/early-warning-false-indication)`, { lang: 'en', tags: 'destroyer explosion philippine sea pentagon china 41 sailors', facts: ['escalation', 'fog'] }),

  P('https://meridianpost.com/national-security/2027/03/07/early-warning-false-indication', '2027-03-08 01:10', 'Early-warning system briefly showed false launch; officials blame "technical error"', `
The Meridian Post · National Security · ${dt('2027-03-08 01:10', 'en', -5)}

For roughly six minutes on Sunday, an early-warning display at a U.S. command center showed what appeared to be a missile launch, three officials familiar with the incident said. The indication was quickly assessed as false, and no alert was issued to the public.

Officials attributed the episode to a "technical error" in a data link and declined to say whether a cyberattack was suspected. Two officials said the system had been running at elevated readiness for nine straight days.

Arms control experts said the incident underscored how little margin for error remains. "There is no hotline conversation happening right now that I would describe as routine," one former official said.

Comments are closed for this article.`, { lang: 'en', tags: 'early warning false launch technical error cyber', facts: ['fog', 'escalation'] }),

  P('https://meridianpost.com/live/2027/03/10/taiwan-detonation-live-updates', '2027-03-10 11:10', 'Live updates: detonation reported east of Taiwan; U.S. raises alert level', `
The Meridian Post · LIVE · Updated ${at('2027-03-10 20:44', -5)} a.m. ET

${at('2027-03-10 20:44', -5)} a.m. — We are losing contact with several of our bureaus. If you are in an affected area, follow instructions from local authorities.
${at('2027-03-10 20:36', -5)} a.m. — Emergency alerts are going out across the West Coast, Hawaii and Alaska: "BALLISTIC MISSILE THREAT INBOUND. SEEK IMMEDIATE SHELTER. THIS IS NOT A DRILL."
${at('2027-03-10 20:22', -5)} a.m. — Officials confirm "multiple launches." We are not able to independently verify locations.
${at('2027-03-10 19:49', -5)} a.m. — Statements declaring a state of war have been published by several governments within minutes of one another.
${at('2027-03-10 18:45', -5)} a.m. — Reports of strikes on Guam and Okinawa remain unconfirmed; one image circulating online is from a 2024 warehouse fire.
${at('2027-03-10 16:15', -5)} a.m. — Moscow says any strike on an ally will be treated as a strike on Russia.
${at('2027-03-10 11:10', -5)} p.m. (Tue) — Japanese seismologists report a signal consistent with an explosion over the sea roughly 300 km east of Taiwan.`, { lang: 'en', updated: '2027-03-10 20:44', tags: 'live updates detonation taiwan alert ballistic missile threat not a drill', facts: ['war', 'fog'] }),

  /* ---------- Pacific Wire (Honolulu, UTC−10) ---------- */
  P('https://pacificwire.net/flash', '2027-03-10 21:08', 'Pacific Wire — FLASH / URGENT', `
PACIFIC WIRE · WIRE FEED · ${dt('2027-03-10 21:08', 'en', -10)}

FLASH ${at('2027-03-10 21:08', -10)} HST — COMMUNICATIONS WITH MAINLAND BUREAUS LOST. FEED CONTINUES FROM HONOLULU WHILE POSSIBLE.
URGENT ${at('2027-03-10 20:52', -10)} — HONOLULU — Sirens sound across Oahu. Military says incoming threats detected.
URGENT ${at('2027-03-10 20:31', -10)} — TOKYO — Japan reports detonations; government urges all residents to shelter.
FLASH ${at('2027-03-10 20:21', -10)} — WASHINGTON — U.S. officials confirm multiple missile launches.
FLASH ${at('2027-03-10 19:47', -10)} — BEIJING/WASHINGTON/MOSCOW — States of war declared.
URGENT ${at('2027-03-10 18:40', -10)} — HAGATNA — Unconfirmed reports of explosions near Andersen base; Guam officials say "no confirmation at this time."
URGENT ${at('2027-03-10 10:55', -10)} — TAIPEI — Bright flash reported over sea east of island; seismic signal recorded.
-0-`, { lang: 'en', tags: 'flash urgent wire states of war declared launches honolulu sirens', facts: ['war'] }),

  /* ---------- The Northgate Herald (UK) ---------- */
  P('https://northgateherald.co.uk/science/2027/03/05/what-would-nuclear-winter-look-like', '2027-03-05 19:00', 'What would a nuclear winter actually look like?', `
The Northgate Herald · Science · ${dt('2027-03-05 19:00', 'en', 0)}

It is the question nobody wanted to google this week, and everybody did.

The short version, according to climate modelling published over the past two decades, is this: a large exchange between the biggest arsenals would set cities on fire, and the smoke from those fires — black carbon, mostly — would be lofted into the stratosphere, where rain cannot wash it out. Up there it absorbs sunlight. Below it, the surface goes dim and cold.

How cold depends on how much soot. Studies led by Alan Robock and colleagues found that around 150 million tonnes would drop global average temperatures by roughly 7–8°C, with summer in the interiors of North America and Eurasia cooling by 20°C or more. The smoke would linger for years: it takes roughly five years for half of it to clear. A 2022 study in Nature Food estimated that crop failures would follow almost everywhere outside the tropics.

"The bombs are the first act," one atmospheric scientist told us. "The weather is the second, and it is much longer."

The scientists we spoke to were at pains to stress that these are models, not prophecies. Nobody has run the experiment. Nobody wants to.

Most read: Fuel queues in Leeds as drivers fill jerrycans · Sapporo siren error "human mistake", says mayor`, { lang: 'en', tags: 'nuclear winter soot stratosphere cooling crops robock nature food explainer', facts: ['nuclear-winter'] }),

  P('https://northgateherald.co.uk/uk/2027/03/10/emergency-broadcast-activated', '2027-03-10 21:15', 'Emergency broadcast system activated across the UK', `
The Northgate Herald · UK · ${at('2027-03-10 21:15', 0)} GMT

The national emergency broadcast system was activated at ${at('2027-03-10 21:05', 0)} GMT. Mobile phones across the country received an alert instructing people to go indoors, stay indoors, and tune in to the radio.

Trains have been halted. Motorways are gridlocked heading north out of London. Our reporters in Manchester and Glasgow describe streets emptying quickly and quietly.

This page will be updated.`, { lang: 'en', tags: 'emergency broadcast uk alert go indoors', facts: ['war'] }),

  /* ---------- Threadline (форум) ---------- */
  P('https://threadline.net/c/worldnews/t/megathread-detonation-east-of-taiwan', '2027-03-10 11:20', 'MEGATHREAD: Detonation reported east of Taiwan — please keep all discussion here', `
Threadline · c/worldnews · MEGATHREAD · pinned

posted by modbot_worldnews · ${stamp('2027-03-10 11:20', -5)} ET
Please keep all discussion in this thread. Rumors without sources will be removed. Be kind to each other.

top comments (sorted by new)

throwaway_kona · ${at('2027-03-10 20:49', -5)}
power just went out in hilo. phone at 31%. sirens. i love you mom if you see this somehow

dvorak_fan · ${at('2027-03-10 20:47', -5)}
Denver here. Alert came through. We're in the basement with the neighbors. Kid thinks it's a camping trip.

g_reyes_ATX · ${at('2027-03-10 20:44', -5)}
is anyone else seeing threadline load super slow or is it just me lol. guess everyone is here

mod_note · ${at('2027-03-10 20:30', -5)}
We are aware. Servers are struggling. Stay safe. Turn off your screens and go to shelter if you are told to.

unit_wolf · ${at('2027-03-10 19:52', -5)}
this is not a drill. the declarations are on the official sites, I checked three of them myself

kettle_logic · ${at('2027-03-10 17:05', -5)}
everyone calm down, the Guam thing is a warehouse fire from 2024, reverse image search it

loaded 6 of 41 182 comments · Threadline is experiencing high load`, { lang: 'en', updated: '2027-03-10 20:49', tags: 'megathread detonation taiwan sirens hilo denver basement', facts: ['war', 'fog'] }),

  /* ---------- EtherLog: любительское радио ---------- */
  P('https://etherlog.net/spots/2027-03-12', '2027-03-12 22:00', 'EtherLog spots — 12 Mar 2027', `
EtherLog · DX spots · ${dt('2027-03-12 22:00', 'en', 0)} · 214 spots today (avg Feb: 61 400)

14.300 · emergency net · "net control here, relaying traffic for northern NZ, stations with health & welfare traffic call now"
7.110 · R?? · weak, Russian, "...кто слышит... Томск..." no callsign copied
14.230 · OH... · Finland, "SSTV of the sky over Oulu: grey"
3.760 · ZL... · "power on solar, will be QRV daily 0600z"
21.300 · VK7... · "Hobart, all OK here, listening for anyone in EU or Asia"
7.200 · — · carrier only, no ID, 40 min

Note from sysop: our feed from US and EU skimmers stopped on 10 Mar. Spots now come only from manually entered reports and two skimmers in NZ and FI.`, { lang: 'en', tags: 'amateur radio spots emergency net hobart nz finland skimmers', facts: ['southern-hope', 'net-collapse'] }),

  P('https://etherlog.net/spots/2027-06-10', '2027-06-10 22:00', 'EtherLog spots — 10 Jun 2027', `
EtherLog · DX spots · ${dt('2027-06-10 22:00', 'en', 0)} · 9 spots today

14.300 · ZL... · "weekly net. 6 stations checked in. snow at sea level in Dunedin again"
7.090 · VK7... · "still here"
3.760 · — · carrier, no ID
14.230 · OH... · "last skimmer in Finland going off, battery done. 73 to all"

Note from sysop: this server's power is on borrowed time. Thank you for every spot.`, { lang: 'en', tags: 'amateur radio last spots skimmer finland battery dunedin snow', facts: ['southern-hope', 'net-collapse'] }),

  /* ---------- Prayer Wall (ЮАР, разные языки) ---------- */
  P('https://prayerwall.net/wall?page=1', '2027-10-19 18:00', 'Prayer Wall — latest prayers', `
Prayer Wall · share a prayer, pray for someone · ${dt('2027-10-19 18:00', 'en', 2)}

Thandi, Durban · ${stamp('2027-10-19 17:42', 2)}
For my brother who walked to Pietermaritzburg to look for his children. Lord keep his feet.

Anonymous · ${stamp('2027-10-17 09:10', 2)}
Please pray for rain. Real rain. Not this grey stuff.

Ahmad · ${stamp('2027-10-12 20:04', 2)}
اللهم ارحم من مات، واشف من مرض، واجمع شمل المتفرقين. آمين

Marta, Windhoek · ${stamp('2027-10-05 06:30', 2)}
Dankie vir nog 'n dag. For the people at the clinic, they have no more insulin.

Leila · ${stamp('2027-09-29 22:15', 2)}
خدایا، به ما صبر بده. برای مادرم که در شیراز است دعا کنید. هیچ خبری از او ندارم

Pastor J. · ${stamp('2027-09-21 11:00', 2)}
Our congregation is sharing maize meal every Sunday after service. If you are near Gqeberha, come. Nobody is turned away.

page 1 of 412 · older prayers →`, { lang: 'en', updated: '2027-10-19 17:42', tags: 'prayer wall pray rain insulin brother children durban windhoek', facts: ['prayer', 'southern-hope', 'famine'] }),

  /* ---------- наука ---------- */
  P('https://preprint.earth/abs/2611.04172', '2026-11-18 16:00', 'Regional and global nuclear war scenarios and growing-season temperature in Southern Siberia', `
Earth Preprints · atmos-climate · submitted ${dt('2026-11-18 16:00', 'en', 1)} · v1

Authors: K. Orlova, M. Haddad, S. Lindqvist

Abstract: We force a coupled climate model with 5, 47 and 150 Tg of black carbon injected into the upper troposphere over mid-latitude industrial regions and examine growing-season (May–September) degree-days in the Altai–Sayan region. For the 150 Tg case, mean May–September temperature in mountain basins of the Altai drops by 16–24 °C in the first year relative to control, frost-free days fall from ~95 to fewer than 10, and recovery to within 5 °C of control takes 6–9 years. Surface shortwave radiation is reduced by 45–60% in the first two years. We discuss implications for pasture-based livelihoods.

Keywords: black carbon, stratosphere, Altai, growing season, nuclear winter

Download PDF (2.1 MB) · cite`, { lang: 'en', tags: 'nuclear war black carbon altai growing season siberia climate model 150 tg', facts: ['nuclear-winter'] }),

  P('https://preprint.earth/abs/2703.11908', '2027-03-24 15:00', 'First ground-based aerosol optical depth measurements after 10 March 2027: an urgent note', `
Earth Preprints · atmos-climate · submitted ${dt('2027-03-24 15:00', 'en', 1)} · v2 (v1 ${dt('2027-03-19 15:00', 'en', 1)})

Authors: Ōhau Atmospheric Observatory team; contributions from three volunteer photometer sites

Abstract: We report sun-photometer aerosol optical depth (AOD, 500 nm) at four Southern Hemisphere sites between 12 and 23 March 2027. AOD rose from a background of 0.04 to 0.9–1.6 at the two northernmost sites within nine days, with an absorbing (single scattering albedo ~0.6) aerosol consistent with black carbon. Lidar at one site shows layers at 14–19 km. These values are at the upper end of model scenarios. We release raw data immediately and without peer review because we do not know how long our power and connectivity will last.

v2: added one site; corrected timestamps (UTC).

Data: ohau-atmos.nz/data`, { lang: 'en', tags: 'aerosol optical depth black carbon stratosphere urgent note photometer lidar march 2027', facts: ['nuclear-winter', 'southern-hope'] }),

  P('https://preprint.earth/abs/2704.00211', '2027-04-06 02:00', 'Rapid assessment: surface cooling observed at surviving stations, 10 March – 3 April 2027', `
Earth Preprints · atmos-climate · submitted ${dt('2027-04-06 02:00', 'en', 1)} · v1

Authors: S. Lindqvist (corresponding), et al.

Abstract: Using the 6% of the global automatic station network still reporting via satellite data collection, we estimate a Northern Hemisphere land-mean temperature anomaly of −4.1 °C for the last week of March 2027 relative to 1991–2020, and −7 to −11 °C over interior Eurasia. Precipitation at reporting stations is down 30–50%. If the stratospheric aerosol load holds, the coming boreal summer will be the coldest in the instrumental record by a wide margin. This preprint will not be revised.`, { lang: 'en', tags: 'surface cooling anomaly stations satellite eurasia summer coldest', facts: ['nuclear-winter'] }),

  /* ---------- 华夏快讯 (UTC+8) ---------- */
  P('https://huaxia-kuaixun.cn/news/2027-01-14/haiguan-jianyi', '2027-01-14 13:00', '外交部：对台湾地区实施海关检疫管控是中国内政', `
华夏快讯 · 时政 · ${dt('2027-01-14 13:00', 'zh', 8)} ${at('2027-01-14 13:00', 8)}

外交部发言人今日在例行记者会上表示，有关部门依法对进出台湾地区的船舶实施海关检疫管控，完全是中国内政，任何外部势力无权干涉。

发言人指出，此举旨在维护正常的贸易秩序和公共卫生安全，并不针对任何国家的合法航行。"我们奉劝有关国家谨言慎行，不要在台湾问题上玩火。"

据悉，管控区域内已设立多个检查点，相关船舶须提前申报。

【责任编辑：王磊】`, { lang: 'zh', tags: '外交部 台湾 海关检疫 管控 内政', facts: ['escalation'] }),

  P('https://huaxia-kuaixun.cn/news/2027-02-26/fouren', '2027-02-26 20:00', '国防部：美方所谓"导弹袭击"纯属捏造', `
华夏快讯 · 军事 · ${dt('2027-02-26 20:00', 'zh', 8)} ${at('2027-02-26 20:00', 8)}

国防部新闻发言人就美舰在菲律宾海发生爆炸一事答记者问时表示，中国人民解放军海军相关舰艇当时正在正常执行任务，美方所谓"导弹袭击"纯属捏造，是为其挑衅行为寻找借口。

发言人强调，美方舰艇长期在中国周边海域抵近侦察，严重威胁中国主权和安全，事故责任完全在美方。中方对遇难者表示哀悼，但坚决反对美方借题发挥。

【责任编辑：刘洋】`, { lang: 'zh', tags: '国防部 美舰 爆炸 导弹袭击 捏造 菲律宾海', facts: ['escalation', 'fog'] }),

  P('https://huaxia-kuaixun.cn/news/2027-03-10/jinji-tongzhi', '2027-03-10 20:25', '紧急通知', `
华夏快讯 · 要闻 · ${dt('2027-03-10 20:25', 'zh', 8)} ${at('2027-03-10 20:25', 8)}

各地区人民政府紧急通知：请广大市民立即前往就近人防工程、地铁站、地下室躲避。保持冷静，听从指挥，不要围观，不要传播未经证实的信息。

请收听当地应急广播。

（本条持续更新）`, { lang: 'zh', tags: '紧急通知 人防工程 地铁站 躲避 应急广播', facts: ['war'] }),

  /* ---------- 南岭都市报 ---------- */
  P('https://nanling-daily.cn/minsheng/2027-03-09/chaoshi', '2027-03-09 21:40', '超市里米和水被抢空？记者探访：货架下午已补满', `
南岭都市报 · 民生 · ${dt('2027-03-09 21:40', 'zh', 8)}

今天上午，市区多家超市出现市民集中购买大米、食用油和瓶装水的情况。记者中午在天河一家大型超市看到，大米货架几乎被搬空，收银台前排起长队。

"我也不知道买来干嘛，大家都在买，就买了两袋。"一位阿姨笑着说。

超市负责人表示，下午三点前货架已全部补满，库存充足，请市民不必囤货。市市场监管局提醒，如发现哄抬价格行为，可拨打12315举报。

相关新闻：多家航空公司取消往返东京、首尔航班`, { lang: 'zh', tags: '超市 抢购 大米 瓶装水 囤货 天河', facts: ['escalation'] }),

  /* ---------- 茶馆论坛 ---------- */
  P('https://chaguan-bbs.com/thread-88231-1-1.html', '2027-03-10 12:05', '东边海上那个爆炸是真的吗？？ - 茶馆论坛', `
茶馆论坛 › 时事杂谈 › 东边海上那个爆炸是真的吗？？

1楼 老街坊阿明 · ${stamp('2027-03-10 12:05', 8)}
早上看到视频说台湾东边海上有闪光，有没有懂的人说说是真是假？

2楼 夜猫子2049 · ${stamp('2027-03-10 12:11', 8)}
假的吧，去年就有一模一样的视频

3楼 不吃香菜 · ${stamp('2027-03-10 12:30', 8)}
日本那边说测到地震波了，不像假的

4楼 老街坊阿明 · ${stamp('2027-03-10 13:02', 8)}
那怎么办啊 要不要回老家

5楼 山城棒棒 · ${stamp('2027-03-10 19:55', 8)}
都别刷了，官方通知出来了，赶紧去地铁站

6楼 不吃香菜 · ${stamp('2027-03-10 20:18', 8)}
在地铁站了。人很多，大家都很安静。有个小孩在唱歌

7楼 夜猫子2049 · ${stamp('2027-03-10 20:33', 8)}
信号快没了 保重

（本帖已锁定）`, { lang: 'zh', updated: '2027-03-10 20:33', tags: '台湾 东边 海上 爆炸 视频 地铁站 官方通知', facts: ['war', 'fog'] }),

  /* ---------- 滇西论坛 (Юньнань) ---------- */
  P('https://dianxi-bbs.com/thread-5521-1-1.html', '2027-04-18 10:00', '四月了还在下黑雨 - 滇西论坛', `
滇西论坛 › 生活 › 四月了还在下黑雨

1楼 洱海边的老杨 · ${stamp('2027-04-18 10:00', 8)}
大理这边昨晚又下了黑雨，屋檐下的水桶接满一桶，黑得跟墨一样。有没有人知道这水还能不能用？

2楼 苍山脚下 · ${stamp('2027-04-18 11:24', 8)}
别用了，拿来冲厕所都嫌脏。我们村里有人喝了拉肚子

3楼 洱海边的老杨 · ${stamp('2027-04-18 14:50', 8)}
天一直灰蒙蒙的，太阳像个白盘子，中午都不晒。往年这时候早就穿短袖了

4楼 种地的小周 · ${stamp('2027-04-20 08:15', 8)}
玉米种下去也不出苗，地里早上还结霜。今年怕是要饿肚子

5楼 苍山脚下 · ${stamp('2027-05-25 21:40', 8)}
还有人在吗？电站说下个月停电。大家保重，有粮的别忘了邻居`, { lang: 'zh', updated: '2027-05-25 21:40', tags: '黑雨 大理 太阳 玉米 结霜 饿肚子 停电', facts: ['black-snow', 'nuclear-winter', 'famine', 'forums-fade'] }),

  /* ---------- 東都新報 (UTC+9) ---------- */
  P('https://toto-shimpo.jp/news/20270308-sapporo-siren', '2027-03-08 15:30', '札幌で誤ってサイレン　市「訓練中の操作ミス」', `
東都新報 · 社会 · ${dt('2027-03-08 15:30', 'ja', 9)} ${at('2027-03-08 15:30', 9)}

8日正午ごろ、札幌市内で空襲警報のサイレンが約20分間鳴り続けた。市によると、定期試験の準備中に担当職員が誤って作動させたという。

地下鉄駅には避難する市民が詰めかけ、一部の小学校では児童を体育館に移動させた。市長は記者会見で「多大なご心配とご迷惑をおかけし、深くおわび申し上げる」と陳謝した。

政府関係者は「緊張が高まる中、こうした誤作動は国民の不信を招く」と懸念を示している。`, { lang: 'ja', tags: '札幌 サイレン 誤作動 訓練 操作ミス 市長 陳謝', facts: ['fog', 'escalation'] }),

  P('https://toto-shimpo.jp/news/20270310-missile', '2027-03-10 20:30', '【速報】ミサイル発射情報　政府、全国民に避難を呼びかけ', `
東都新報 · 速報 · ${dt('2027-03-10 20:30', 'ja', 9)} ${at('2027-03-10 20:30', 9)}

政府は10日午後${at('2027-03-10 20:22', 9).replace(/^(\d+):/, (m, h) => String(h - 12) + '時')}分ごろ、弾道ミサイルの発射情報を発表し、全国民に対し直ちに頑丈な建物や地下に避難するよう呼びかけた。

「直ちに避難。直ちに避難。直ちに頑丈な建物や地下に避難してください」

この記事は随時更新します。`, { lang: 'ja', tags: '速報 ミサイル 発射 避難 全国民 地下', facts: ['war'] }),

  /* ---------- なんでも掲示板 ---------- */
  P('https://nandemo-bbs.jp/test/read/1741.html', '2027-03-11 09:00', '誰かいる？ - なんでも掲示板', `
なんでも掲示板 › 雑談 › 誰かいる？

1 名無しさん ${stamp('2027-03-11 09:00', 9)}
電気なし。携帯だけ。誰かいる？

2 名無しさん ${stamp('2027-03-11 09:14', 9)}
いる。福岡。停電してる

3 名無しさん ${stamp('2027-03-11 10:02', 9)}
鹿児島。こっちはまだ電気ある。テレビは砂嵐

7 名無しさん ${stamp('2027-03-14 18:30', 9)}
空が暗い。昼間なのに夕方みたい

15 名無しさん ${stamp('2027-03-29 07:45', 9)}
まだ寒い。桜咲かない

22 名無しさん ${stamp('2027-04-09 23:59', 9)}
サーバーの電気が明日で切れるらしい。今までありがとう。生きてね`, { lang: 'ja', updated: '2027-04-09 23:59', tags: '誰かいる 停電 福岡 鹿児島 空が暗い 桜 サーバー', facts: ['forums-fade', 'nuclear-winter'] }),

  /* ---------- 한빛일보 ---------- */
  P('https://hanbit-ilbo.kr/news/20270310/daepiryeong', '2027-03-10 20:28', '[속보] 정부, 전 국민에 대피령…"즉시 지하로"', `
한빛일보 · 속보 · ${dt('2027-03-10 20:28', 'ko', 9)} ${at('2027-03-10 20:28', 9)}

정부는 10일 전 국민에게 대피령을 내렸다. 행정안전부는 재난문자를 통해 "즉시 가까운 지하 대피시설로 대피하라"고 밝혔다.

서울 지하철은 운행을 멈추고 대피시설로 전환됐다. 시민들은 비교적 차분하게 지하로 이동한 것으로 전해졌다.

기사는 계속 업데이트됩니다.`, { lang: 'ko', tags: '속보 대피령 지하 대피시설 재난문자 서울 지하철', facts: ['war'] }),

  /* ---------- Ранок (UTC+2) ---------- */
  P('https://ranok.ua/news/2027/03/10/stan-viyny', '2027-03-10 20:00', 'Оголошено стан війни між США, Китаєм і Росією. Стрічка', `
Ранок · Стрічка · ${dt('2027-03-10 20:00', 'uk', 2)}

${at('2027-03-10 22:05', 2)} — Повітряна тривога по всій країні. Прямуйте в укриття.
${at('2027-03-10 21:30', 2)} — Повідомлення про вибухи в кількох країнах Європи. Підтверджень поки немає.
${at('2027-03-10 20:22', 2)} — Кілька джерел повідомляють про масові пуски ракет.
${at('2027-03-10 19:47', 2)} — Оголошено стан війни. Заяви з'явилися на офіційних ресурсах майже одночасно.

Стрічка оновлюється.`, { lang: 'uk', updated: '2027-03-10 22:05', tags: 'стан війни стрічка повітряна тривога укриття пуски', facts: ['war'] }),

  /* ---------- الصباح الرقمي (UTC+4) ---------- */
  P('https://alsabah-digital.net/news/2027-03-11-tawari', '2027-03-11 16:00', 'دول الخليج تعلن حالة الطوارئ وتغلق مجالها الجوي', `
الصباح الرقمي · أخبار · ${dt('2027-03-11 16:00', 'en', 4)}

أعلنت دول مجلس التعاون الخليجي حالة الطوارئ القصوى، وأغلقت مجالها الجوي أمام جميع الرحلات المدنية حتى إشعار آخر، في أعقاب الأحداث التي شهدها العالم مساء أمس.

ودعت السلطات المواطنين والمقيمين إلى البقاء في منازلهم وتخزين المياه، مؤكدة أن إمدادات الكهرباء والمياه مستقرة "في الوقت الحالي".

وقالت مصادر في وزارة الطاقة إن ناقلات النفط في الخليج توقفت عن الإبحار بعد انقطاع الاتصالات مع موانئ آسيا وأوروبا.`, { lang: 'ar', tags: 'الخليج حالة الطوارئ المجال الجوي الكهرباء المياه ناقلات النفط', facts: ['war'] }),

  P('https://alsabah-digital.net/news/2027-06-18-kahraba', '2027-06-18 22:00', 'انقطاع الكهرباء لساعات طويلة مع نفاد الوقود المستورد', `
الصباح الرقمي · أخبار · ${dt('2027-06-18 22:00', 'en', 4)}

تشهد المدن انقطاعات متكررة للتيار الكهربائي تصل إلى ثماني عشرة ساعة يومياً، بعد توقف شحنات الوقود وقطع الغيار. وتعمل محطات التحلية بطاقة جزئية.

اللافت أن درجات الحرارة هذا الصيف أدنى بكثير من المعتاد، ولم تتجاوز ثلاثين درجة في ذروة حزيران، والسماء رمادية معظم الأيام.

قد تتوقف هذه الصحيفة عن الصدور قريباً. نشكر قراءنا على وفائهم.`, { lang: 'ar', tags: 'انقطاع الكهرباء الوقود التحلية الحرارة أدنى السماء رمادية', facts: ['nuclear-winter', 'forums-fade'] }),

  /* ---------- خبرنامه پارس (UTC+3:30) ---------- */
  P('https://pars-khabar.ir/news/1406-12-21-hamle', '2027-03-12 14:00', 'وضعیت اضطراری در سراسر کشور؛ مردم آرامش خود را حفظ کنند', `
خبرنامه پارس · اخبار · ${dt('2027-03-12 14:00', 'en', 3.5)}

سخنگوی دولت امروز با اعلام وضعیت اضطراری در سراسر کشور از مردم خواست آرامش خود را حفظ کنند و از خرید هیجانی خودداری کنند. به گفته وی، ذخایر گندم کشور برای چند ماه کافی است.

ارتباطات اینترنتی بین‌المللی از روز گذشته به شدت مختل شده و بسیاری از پروازها لغو شده است.`, { lang: 'fa', tags: 'وضعیت اضطراری آرامش ذخایر گندم اینترنت پروازها', facts: ['war'] }),

  P('https://pars-khabar.ir/news/1406-02-08-sarma', '2027-04-28 18:00', 'سرمای بی‌سابقه در اردیبهشت؛ کشاورزان نگران', `
خبرنامه پارس · اخبار · ${dt('2027-04-28 18:00', 'en', 3.5)}

دمای هوا در بسیاری از استان‌ها در اردیبهشت‌ماه به زیر صفر رسیده و یخبندان به باغ‌ها و مزارع گندم آسیب جدی زده است. کشاورزان می‌گویند آسمان «همیشه دودی» است و آفتاب گرما ندارد.`, { lang: 'fa', tags: 'سرما اردیبهشت یخبندان کشاورزان آسمان دودی', facts: ['nuclear-winter', 'famine'] }),

  /* ---------- Kıyı Haber ---------- */
  P('https://kiyihaber.com.tr/gundem/2027/04/20/ekmek-kuyrugu', '2027-04-20 15:00', 'İzmir\'de ekmek kuyruğu: Nisan ayında kar sürprizi', `
Kıyı Haber · Gündem · ${dt('2027-04-20 15:00', 'tr', 3)}

İzmir'de dün gece kar yağdı. Nisan ayında Ege kıyılarında kar görülmesi yaşlıları bile şaşırttı. Fırınların önünde sabahın erken saatlerinden itibaren uzun kuyruklar oluştu; bazı fırınlar un sıkıntısı nedeniyle öğleden önce kepenk indirdi.

"Bu havada zeytin de, üzüm de olmaz bu yıl," dedi Bornova'da bahçesi olan 68 yaşındaki Hasan amca.

Okur yorumları (37) · Elektrik kesintileri hangi mahallelerde?`, { lang: 'tr', tags: 'izmir ekmek kuyruğu nisan kar un sıkıntısı zeytin', facts: ['nuclear-winter', 'famine'] }),

  /* ---------- El Faro del Sur (Punta Arenas, UTC−3) ---------- */
  P('https://elfarodelsur.cl/regional/2027/03/11/magallanes-tranquila', '2027-03-11 10:00', 'Magallanes amanece en calma, pero sin noticias del norte', `
El Faro del Sur · Regional · ${dt('2027-03-11 10:00', 'es', -3)}

Punta Arenas amaneció este jueves con una calma extraña. Los supermercados abrieron con normalidad, aunque desde temprano se formaron filas en las bencineras de avenida Bulnes. Las comunicaciones con Santiago funcionan de manera intermitente; con el extranjero, casi nada.

La Intendencia pidió a la población no acaparar y anunció que el puerto seguirá operando "mientras haya combustible".`, { lang: 'es', tags: 'punta arenas magallanes calma comunicaciones bencineras puerto', facts: ['southern-hope'] }),

  P('https://elfarodelsur.cl/regional/2027/08/20/invierno-mas-frio', '2027-08-20 09:00', 'El invierno más frío que recuerdan los viejos', `
El Faro del Sur · Regional · ${dt('2027-08-20 09:00', 'es', -3)}

El estrecho amaneció con hielo en la orilla por tercera semana consecutiva. Los ganaderos de Tierra del Fuego reportan pérdidas de ovejas por el frío y la falta de pasto. El cielo sigue gris, como si nunca terminara de aclarar.

Aun así, la Feria de los sábados sigue. Se intercambia papa, leña y lana. "Aquí siempre hemos sido de arreglárnoslas solos", dice doña Elba, que vende tejidos desde hace cuarenta años.`, { lang: 'es', tags: 'invierno frío estrecho hielo ovejas tierra del fuego cielo gris feria', facts: ['southern-hope', 'nuclear-winter'] }),

  P('https://elfarodelsur.cl/regional/2027/10/30/seguimos', '2027-10-30 20:00', 'Seguimos', `
El Faro del Sur · Regional · ${dt('2027-10-30 20:00', 'es', -3)}

Esta podría ser una de las últimas ediciones en línea. El enlace satelital que nos conectaba con el mundo depende de una estación que ya no responde. Seguiremos imprimiendo en papel mientras haya papel.

Si alguien nos lee desde lejos: en Magallanes hay gente, hay frío y hay trabajo. Estamos.`, { lang: 'es', tags: 'seguimos últimas ediciones enlace satelital magallanes hay gente', facts: ['southern-hope', 'last-human'] }),

  /* ---------- आज की आवाज़ (UTC+5:30) ---------- */
  P('https://aajkiawaaz.in/desh/2027/03/11/shanti-ki-apeel', '2027-03-11 13:00', 'सरकार की अपील: घबराएं नहीं, अनाज का भंडार पर्याप्त', `
आज की आवाज़ · देश · ${dt('2027-03-11 13:00', 'en', 5.5)}

केंद्र सरकार ने देशवासियों से शांति बनाए रखने की अपील की है। सरकार का कहना है कि देश में अनाज का भंडार पर्याप्त है और जमाखोरी करने वालों पर सख्त कार्रवाई होगी।

अंतरराष्ट्रीय उड़ानें रद्द कर दी गई हैं। विदेशों में रह रहे भारतीयों के परिवार दूतावासों के बाहर जानकारी के लिए इंतज़ार कर रहे हैं, लेकिन कई देशों से कोई संपर्क नहीं हो पा रहा।`, { lang: 'hi', tags: 'सरकार अपील घबराएं नहीं अनाज भंडार उड़ानें रद्द दूतावास', facts: ['war'] }),

  P('https://aajkiawaaz.in/desh/2027/04/25/monsoon-chinta', '2027-04-25 18:00', 'अप्रैल में भी ठंड, मानसून पर संकट के बादल', `
आज की आवाज़ · देश · ${dt('2027-04-25 18:00', 'en', 5.5)}

उत्तर भारत में अप्रैल के आखिर में भी रात का तापमान पाँच डिग्री के आसपास है। मौसम वैज्ञानिकों का कहना है कि आसमान में धुएँ की परत के कारण धूप कमज़ोर है और इस बार मानसून के कमज़ोर रहने की आशंका है। किसान गेहूँ की फ़सल को लेकर चिंतित हैं।`, { lang: 'hi', tags: 'अप्रैल ठंड मानसून धुएँ की परत धूप कमज़ोर किसान गेहूँ', facts: ['nuclear-winter', 'famine'] }),

  /* ---------- Le Courrier du Rhône (UTC+1) ---------- */
  P('https://courrier-rhone.fr/actualite/2027/03/10/alerte-population', '2027-03-10 21:40', 'Alerte à la population : la préfecture demande de se mettre à l\'abri', `
Le Courrier du Rhône · Actualité · ${dt('2027-03-10 21:40', 'fr', 1)} ${at('2027-03-10 21:40', 1)}

La préfecture du Rhône a déclenché le système d'alerte à la population. Les sirènes retentissent à Lyon et dans l'agglomération. Les habitants sont invités à se confiner immédiatement, à fermer portes et fenêtres et à écouter la radio.

Les transports en commun sont à l'arrêt. Le métro reste ouvert pour servir d'abri.

Article mis à jour en continu.`, { lang: 'fr', tags: 'alerte population préfecture rhône sirènes lyon confiner métro abri', facts: ['war'] }),

  /* ---------- Elbe-Bote (UTC+1) ---------- */
  P('https://elbe-bote.de/hamburg/2027/03/10/warnung-bevoelkerung', '2027-03-10 22:10', 'Warnung der Bevölkerung: Sirenen in Hamburg — was jetzt zu tun ist', `
Elbe-Bote · Hamburg · ${dt('2027-03-10 22:10', 'de', 1)} ${at('2027-03-10 22:10', 1)} Uhr

Seit ${at('2027-03-10 21:58', 1)} Uhr heulen in Hamburg und im Umland die Sirenen. Über Cell Broadcast erhielten Handys die Warnung: „Suchen Sie sofort Schutz in einem Gebäude. Halten Sie Türen und Fenster geschlossen."

Was jetzt zu tun ist:
Gehen Sie in einen innenliegenden Raum, möglichst im Keller. Nehmen Sie Wasser, Medikamente, Ausweis und ein batteriebetriebenes Radio mit. Nutzen Sie das Telefonnetz nur im Notfall.

Wir aktualisieren diesen Artikel laufend.`, { lang: 'de', tags: 'warnung bevölkerung sirenen hamburg cell broadcast keller', facts: ['war'] }),

  /* ---------- Gazeta do Planalto (UTC−3) ---------- */
  P('https://gazetadoplanalto.com.br/brasil/2027/06/10/geada-cafe', '2027-06-10 19:00', 'Geada histórica atinge cafezais e o Planalto Central', `
Gazeta do Planalto · Brasil · ${dt('2027-06-10 19:00', 'pt', -3)}

Uma geada sem precedentes atingiu nesta madrugada lavouras de café em Minas Gerais e São Paulo e chegou a Brasília, onde os termômetros marcaram −2 °C no Eixo Monumental. Produtores falam em perda total em várias regiões.

O governo anunciou distribuição emergencial de cestas básicas nas capitais. O céu permanece encoberto por uma névoa acinzentada há semanas.`, { lang: 'pt', tags: 'geada histórica café minas brasília cestas básicas névoa', facts: ['nuclear-winter', 'famine', 'southern-hope'] }),

  /* ---------- Kabar Nusantara (UTC+7) ---------- */
  P('https://kabarnusantara.id/nasional/2027/07/07/harga-beras', '2027-07-07 17:00', 'Harga beras naik tiga kali lipat, antrean di Bulog mengular', `
Kabar Nusantara · Nasional · ${dt('2027-07-07 17:00', 'en', 7)}

Harga beras di pasar-pasar Jakarta naik hingga tiga kali lipat dalam sebulan terakhir. Antrean warga di gudang Bulog mengular sejak subuh. Petani di Jawa Tengah melaporkan panen gagal karena hujan yang tak menentu dan langit yang terus mendung.

Listrik padam bergiliran di sebagian besar Pulau Jawa.`, { lang: 'id', tags: 'harga beras naik antrean bulog panen gagal listrik padam jawa', facts: ['famine'] }),
];
