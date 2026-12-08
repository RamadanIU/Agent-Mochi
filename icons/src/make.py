#!/usr/bin/env python3
"""Personal Computer · собирает значки и манифесты для всех тем.

    python3 icons/src/make.py

Нужны Pillow и Chromium с Playwright (векторный значок «Современной» темы рисует браузер).
Для каждого варианта <тема>[-dark] кладёт в icons/:
  <v>-64.png (значок вкладки), <v>-192.png и <v>-512.png (any: скруглённая плитка с прозрачными углами),
  <v>-mask-192.png и <v>-mask-512.png (maskable: во весь квадрат, рисунок — в безопасном круге 80 %),
  <v>-180.png (apple-touch-icon: во весь квадрат, без прозрачности),
  <v>.webmanifest — манифест с этими значками и цветами заставки (фон и полоска — как у темы).
Корневой manifest.webmanifest — тот же, что у темы по умолчанию («Для девочек», светлый вариант).
Какой манифест и значок у страницы — решает скрипт в начале index.html (по теме и светлому/тёмному оформлению).
"""
import json, os, subprocess, sys, tempfile
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
ICONS = os.path.dirname(HERE)
ROOT = os.path.dirname(ICONS)
sys.path.insert(0, HERE)
import pixel, modern  # noqa: E402

# цвета заставки: background_color — фон страницы темы (--bg), theme_color — верхняя панель (--card)
COLORS = {
    'girl': ('#ffe9f1', '#fff8ee'), 'girl-dark': ('#241a3a', '#33254f'),
    'boy': ('#e3f2ff', '#f4fbff'), 'boy-dark': ('#0f1c33', '#182a4a'),
    'lamp': ('#f6e3bf', '#fff3da'), 'lamp-dark': ('#24180f', '#33231a'),
    'modern': ('#f6f6f7', '#ffffff'), 'modern-dark': ('#0b0b0d', '#131315'),
}
VARIANTS = list(COLORS)

def save(im, name):
    im.save(os.path.join(ICONS, name), optimize=True)

def render_svgs(jobs):
    """jobs: [(svg, путь png 1024)] → Chromium рисует каждый SVG с прозрачным фоном"""
    js = r'''
const {chromium}=require('playwright');const fs=require('fs');
(async()=>{const jobs=JSON.parse(fs.readFileSync(process.argv[2],'utf8'));
const b=await chromium.launch();const p=await b.newPage({viewport:{width:1024,height:1024},deviceScaleFactor:1});
for(const [svg,out] of jobs){await p.setContent('<html><body style="margin:0;background:transparent">'+svg+'</body></html>');
 await p.screenshot({path:out,omitBackground:true,clip:{x:0,y:0,width:1024,height:1024}})}
await b.close()})().catch(e=>{console.error(e);process.exit(1)});'''
    with tempfile.TemporaryDirectory() as d:
        jf, sf = os.path.join(d, 'jobs.json'), os.path.join(d, 'r.js')
        open(jf, 'w').write(json.dumps(jobs))
        open(sf, 'w').write(js)
        env = dict(os.environ)
        try:
            env['NODE_PATH'] = subprocess.check_output(['npm', 'root', '-g'], text=True).strip()
        except Exception:
            pass
        subprocess.check_call(['node', sf, jf], env=env)

def modern_set(v, dark, tmp):
    paths = {}
    jobs = []
    for mode in ('any', 'mask', 'full'):
        p = os.path.join(tmp, f'{v}-{mode}.png')
        jobs.append((modern.svg(dark, mode), p))
        paths[mode] = p
    # SVG сохраняем рядом — по нему видно, что нарисовано
    open(os.path.join(HERE, f'{v}.svg'), 'w').write(jobs[0][0])
    return jobs, paths

def down(im, s):
    """уменьшение в два шага: сначала до 2×, потом LANCZOS — без «звона» на тонких линиях"""
    if im.width > s * 2:
        im = im.resize((s * 2, s * 2), Image.LANCZOS)
    return im.resize((s, s), Image.LANCZOS)

def manifest(v, prefix):
    bg, tc = COLORS[v]
    p = prefix
    return {
        'id': './',
        'name': 'Personal Computer',
        'short_name': 'Personal Computer',
        'description': 'Ламповый пиксельный компьютер-помощник с настоящим Linux внутри',
        'lang': 'ru',
        'start_url': '../' if p == '' else './',
        'scope': '../' if p == '' else './',
        'display': 'standalone',
        'display_override': ['standalone', 'minimal-ui'],
        'orientation': 'any',
        'background_color': bg,
        'theme_color': tc,
        'icons': [
            {'src': f'{p}{v}-192.png', 'sizes': '192x192', 'type': 'image/png', 'purpose': 'any'},
            {'src': f'{p}{v}-512.png', 'sizes': '512x512', 'type': 'image/png', 'purpose': 'any'},
            {'src': f'{p}{v}-mask-192.png', 'sizes': '192x192', 'type': 'image/png', 'purpose': 'maskable'},
            {'src': f'{p}{v}-mask-512.png', 'sizes': '512x512', 'type': 'image/png', 'purpose': 'maskable'},
        ],
    }

def main():
    with tempfile.TemporaryDirectory() as tmp:
        jobs, mp = [], {}
        for v in ('modern', 'modern-dark'):
            j, p = modern_set(v, v.endswith('-dark'), tmp)
            jobs += j
            mp[v] = p
        render_svgs(jobs)
        for v in VARIANTS:
            th, dark = v.split('-')[0], v.endswith('-dark')
            if th == 'modern':
                a, m, f = (Image.open(mp[v][k]).convert('RGBA') for k in ('any', 'mask', 'full'))
                out = {'64': down(a, 64), '192': down(a, 192), '512': down(a, 512),
                       'mask-192': down(m, 192).convert('RGB'), 'mask-512': down(m, 512).convert('RGB'),
                       '180': down(f, 180).convert('RGB')}
            else:
                out = pixel.render(th, dark)
                out['mask-192'] = out['mask-192'].convert('RGB')
                out['mask-512'] = out['mask-512'].convert('RGB')
            for k, im in out.items():
                save(im, f'{v}-{k}.png')
            with open(os.path.join(ICONS, f'{v}.webmanifest'), 'w', encoding='utf-8') as fh:
                json.dump(manifest(v, ''), fh, ensure_ascii=False, indent=2)
                fh.write('\n')
    # корневой манифест — тема по умолчанию
    m = manifest('girl', 'icons/')
    with open(os.path.join(ROOT, 'manifest.webmanifest'), 'w', encoding='utf-8') as fh:
        json.dump(m, fh, ensure_ascii=False, indent=2)
        fh.write('\n')
    print('готово:', ', '.join(VARIANTS))

if __name__ == '__main__':
    main()
