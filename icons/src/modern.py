#!/usr/bin/env python3
"""Personal Computer · значок темы «Современная»: векторный рисунок (SVG 1024×1024), Chromium переводит его в PNG.

Тот же талисман, что и в шапке приложения в этой теме: тонкий алюминиевый ноутбук, на тёмно-синем стекле —
светящиеся глаза-«таблетки» и улыбка, жёлтый стикер на крышке и радужная наклейка на корпусе.
Клавиатура и тачпад — в перспективе, экран подсвечивает клавиши, под ноутбуком — мягкая тень.
Плитка — как у системных значков: светлая (молочно-белая) или тёмная (графит), со свечением экрана позади.
"""

def lerp(a, b, k):
    return a + (b - a) * k

# корпус в перспективе: задний край (у шарнира) и передний
Y0, Y1 = 648, 772
XL0, XR0, XL1, XR1 = 238, 786, 146, 878

def deck(u, t):
    """точка на поверхности корпуса: u — поперёк (0…1), t — от шарнира к краю (0…1)"""
    y = lerp(Y0, Y1, t)
    return lerp(lerp(XL0, XL1, t), lerp(XR0, XR1, t), u), y

def quad(u0, t0, u1, t1):
    pts = [deck(u0, t0), deck(u1, t0), deck(u1, t1), deck(u0, t1)]
    return ' '.join(f'{x:.1f},{y:.1f}' for x, y in pts)

def keys():
    out = []
    rows = [(0.10, 0.19), (0.215, 0.305), (0.33, 0.42), (0.445, 0.535)]
    for r, (t0, t1) in enumerate(rows):
        n = 13 if r < 3 else 0
        u0, u1 = 0.075, 0.925
        if n:
            w = (u1 - u0) / n
            for i in range(n):
                a, b = u0 + i * w + w * .1, u0 + (i + 1) * w - w * .1
                out.append(f'<polygon points="{quad(a, t0, b, t1)}"/>')
        else:  # нижний ряд: модификаторы и пробел
            segs = [(0, 1.2), (1.2, 2.4), (2.4, 3.6), (3.6, 9.4), (9.4, 10.6), (10.6, 11.8), (11.8, 13)]
            w = (u1 - u0) / 13
            for a, b in segs:
                out.append(f'<polygon points="{quad(u0 + a * w + w * .1, t0, u0 + b * w - w * .1, t1)}"/>')
    return '\n'.join(out)

def laptop(dark):
    lid = dict(x=226, y=236, w=572, h=402, r=30)
    scr = dict(x=lid['x'] + 22, y=lid['y'] + 22, w=lid['w'] - 44, h=lid['h'] - 52, r=10)
    cx = lid['x'] + lid['w'] / 2
    cy = scr['y'] + scr['h'] / 2 - 6
    ex, ew, eh = 82, 66, 124
    face_glow = '#8fb8ff'
    return f'''
  <!-- тень под ноутбуком -->
  <ellipse cx="512" cy="{Y1 + 34}" rx="400" ry="34" fill="#000" opacity="{.42 if dark else .20}" filter="url(#blurL)"/>
  <ellipse cx="512" cy="{Y1 + 22}" rx="360" ry="14" fill="#000" opacity="{.45 if dark else .22}" filter="url(#blurS)"/>

  <!-- корпус: верх -->
  <polygon points="{XL0},{Y0} {XR0},{Y0} {XR1},{Y1} {XL1},{Y1}" fill="url(#deckTop)" stroke="{'#6b707a' if dark else '#a9aeb8'}" stroke-width="2" stroke-linejoin="round"/>
  <!-- подсветка клавиатуры экраном -->
  <polygon points="{XL0},{Y0} {XR0},{Y0} {XR1},{Y1} {XL1},{Y1}" fill="url(#spill)"/>
  <!-- углубление под клавиатуру -->
  <polygon points="{quad(0.06, 0.075, 0.94, 0.56)}" fill="#000" opacity=".10" stroke="#000" stroke-opacity=".08" stroke-width="2" stroke-linejoin="round"/>
  <g fill="url(#key)" stroke="#000" stroke-opacity=".35" stroke-width="1.2" stroke-linejoin="round">
{keys()}
  </g>
  <!-- тачпад -->
  <polygon points="{quad(0.355, 0.63, 0.645, 0.93)}" fill="url(#pad)" stroke="#9ea3ad" stroke-opacity=".55" stroke-width="2" stroke-linejoin="round"/>
  <!-- радужная наклейка -->
  <g transform="translate({deck(0.86, 0.80)[0]:.1f},{deck(0.86, 0.80)[1]:.1f})">
    <rect x="-24" y="-8" width="48" height="15" rx="4" fill="#fff" opacity=".9"/>
    <rect x="-20" y="-5" width="10" height="9" rx="2" fill="#ff5c7a"/><rect x="-10" y="-5" width="10" height="9" fill="#ffb020"/>
    <rect x="0" y="-5" width="10" height="9" fill="#34c759"/><rect x="10" y="-5" width="10" height="9" rx="2" fill="#2f6bff"/>
  </g>
  <!-- передний торец с выемкой -->
  <path d="M{XL1 - 2},{Y1} L{XR1 + 2},{Y1} L{XR1 - 6},{Y1 + 20} Q{XR1 - 10},{Y1 + 24} {XR1 - 22},{Y1 + 24} L{XL1 + 22},{Y1 + 24} Q{XL1 + 10},{Y1 + 24} {XL1 + 6},{Y1 + 20} Z" fill="url(#lip)"/>
  <path d="M452,{Y1 + 1} L572,{Y1 + 1} Q568,{Y1 + 11} 556,{Y1 + 11} L468,{Y1 + 11} Q456,{Y1 + 11} 452,{Y1 + 1} Z" fill="#000" opacity=".16"/>
  <line x1="{XL1 + 4}" y1="{Y1 + 1}" x2="{XR1 - 4}" y2="{Y1 + 1}" stroke="#fff" stroke-opacity=".85" stroke-width="2"/>

  <!-- шарнир -->
  <rect x="{lid['x'] + 40}" y="{lid['y'] + lid['h'] - 6}" width="{lid['w'] - 80}" height="18" rx="9" fill="url(#hinge)"/>

  <!-- крышка: алюминиевая рамка, чёрная окантовка, экран -->
  <rect x="{lid['x']}" y="{lid['y']}" width="{lid['w']}" height="{lid['h']}" rx="{lid['r']}" fill="url(#alu)" filter="url(#lidShadow)"/>
  <rect x="{lid['x'] + .75}" y="{lid['y'] + .75}" width="{lid['w'] - 1.5}" height="{lid['h'] - 1.5}" rx="{lid['r'] - .75}" fill="none" stroke="{'#5d626c' if dark else '#a3a8b2'}" stroke-width="1.5"/>
  <rect x="{lid['x'] + 2.5}" y="{lid['y'] + 2.5}" width="{lid['w'] - 5}" height="{lid['h'] - 5}" rx="{lid['r'] - 2.5}" fill="none" stroke="url(#aluRim)" stroke-width="2"/>
  <rect x="{lid['x'] + 9}" y="{lid['y'] + 9}" width="{lid['w'] - 18}" height="{lid['h'] - 18}" rx="{lid['r'] - 8}" fill="#0b0c10"/>
  <circle cx="{cx}" cy="{lid['y'] + 15}" r="3.2" fill="#2a2d36"/><circle cx="{cx - .8}" cy="{lid['y'] + 14.2}" r="1" fill="#6f7a96"/>
  <rect x="{scr['x']}" y="{scr['y']}" width="{scr['w']}" height="{scr['h']}" rx="{scr['r']}" fill="url(#screen)"/>
  <g clip-path="url(#scrClip)">
    <rect x="{scr['x']}" y="{scr['y']}" width="{scr['w']}" height="{scr['h']}" fill="url(#bloom)"/>
    <!-- лицо -->
    <g filter="url(#glowBig)" opacity=".85">
      <rect x="{cx - ex - ew / 2}" y="{cy - eh / 2 - 22}" width="{ew}" height="{eh}" rx="{ew / 2}" fill="{face_glow}"/>
      <rect x="{cx + ex - ew / 2}" y="{cy - eh / 2 - 22}" width="{ew}" height="{eh}" rx="{ew / 2}" fill="{face_glow}"/>
    </g>
    <g filter="url(#glowSmall)">
      <rect x="{cx - ex - ew / 2}" y="{cy - eh / 2 - 22}" width="{ew}" height="{eh}" rx="{ew / 2}" fill="url(#eye)"/>
      <rect x="{cx + ex - ew / 2}" y="{cy - eh / 2 - 22}" width="{ew}" height="{eh}" rx="{ew / 2}" fill="url(#eye)"/>
      <path d="M{cx - 50},{cy + 76} Q{cx},{cy + 120} {cx + 50},{cy + 76}" fill="none" stroke="#eaf1ff" stroke-width="17" stroke-linecap="round"/>
    </g>
    <!-- блики в глазах -->
    <ellipse cx="{cx - ex - 12}" cy="{cy - 62}" rx="9" ry="16" fill="#fff" opacity=".95"/>
    <ellipse cx="{cx + ex - 12}" cy="{cy - 62}" rx="9" ry="16" fill="#fff" opacity=".95"/>
    <!-- румянец -->
    <ellipse cx="{cx - 150}" cy="{cy + 62}" rx="30" ry="12" fill="#ff7ab0" opacity=".28" filter="url(#blurS)"/>
    <ellipse cx="{cx + 150}" cy="{cy + 62}" rx="30" ry="12" fill="#ff7ab0" opacity=".28" filter="url(#blurS)"/>
    <!-- отражение на стекле -->
    <polygon points="{scr['x'] - 20},{scr['y']} {scr['x'] + 250},{scr['y']} {scr['x'] + 60},{scr['y'] + scr['h']} {scr['x'] - 20},{scr['y'] + scr['h']}" fill="url(#glare)"/>
  </g>
  <rect x="{scr['x'] + .5}" y="{scr['y'] + .5}" width="{scr['w'] - 1}" height="{scr['h'] - 1}" rx="{scr['r']}" fill="none" stroke="#fff" stroke-opacity=".06" stroke-width="1.5"/>

  <!-- жёлтый стикер на углу крышки -->
  <g transform="translate({lid['x'] + lid['w'] - 14},{lid['y'] + 8}) rotate(8)" filter="url(#stickShadow)">
    <path d="M-34,-30 H30 V18 L18,30 H-34 Z" fill="url(#note)"/>
    <path d="M30,18 L18,30 L18,22 Q18,18 22,18 Z" fill="#e7b43a"/>
    <rect x="-24" y="-16" width="40" height="5" rx="2.5" fill="#d49b22" opacity=".55"/>
    <rect x="-24" y="-4" width="30" height="5" rx="2.5" fill="#d49b22" opacity=".55"/>
    <rect x="-24" y="8" width="20" height="5" rx="2.5" fill="#d49b22" opacity=".55"/>
  </g>
'''

def defs(dark):
    return f'''
  <linearGradient id="tile" x1="0" y1="0" x2="0" y2="1">
    {'<stop offset="0" stop-color="#2a2a31"/><stop offset=".55" stop-color="#141418"/><stop offset="1" stop-color="#09090b"/>' if dark else
     '<stop offset="0" stop-color="#ffffff"/><stop offset=".6" stop-color="#f3f4f7"/><stop offset="1" stop-color="#e3e6ec"/>'}
  </linearGradient>
  <radialGradient id="tileGlow" cx=".5" cy=".46" r=".52">
    <stop offset="0" stop-color="{'#3d6dff' if dark else '#6e9bff'}" stop-opacity="{.42 if dark else .30}"/>
    <stop offset=".55" stop-color="{'#3d6dff' if dark else '#6e9bff'}" stop-opacity="{.12 if dark else .08}"/>
    <stop offset="1" stop-color="{'#3d6dff' if dark else '#6e9bff'}" stop-opacity="0"/>
  </radialGradient>
  <linearGradient id="tileRim" x1="0" y1="0" x2="0" y2="1">
    <stop offset="0" stop-color="#fff" stop-opacity="{.22 if dark else .9}"/><stop offset=".25" stop-color="#fff" stop-opacity="0"/>
    <stop offset=".8" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity="{.5 if dark else .10}"/>
  </linearGradient>
  <linearGradient id="alu" x1="0" y1="0" x2="1" y2="1">
    <stop offset="0" stop-color="#f6f7f9"/><stop offset=".45" stop-color="#d9dce2"/><stop offset="1" stop-color="#b7bbc4"/>
  </linearGradient>
  <linearGradient id="deckTop" x1="0" y1="0" x2="0" y2="1">
    <stop offset="0" stop-color="#c9cdd4"/><stop offset=".35" stop-color="#e4e6ea"/><stop offset="1" stop-color="#f7f8fa"/>
  </linearGradient>
  <linearGradient id="deckEdge" x1="0" y1="0" x2="0" y2="1">
    <stop offset="0" stop-color="#a9aeb8"/><stop offset="1" stop-color="#ffffff"/>
  </linearGradient>
  <linearGradient id="spill" x1="0" y1="0" x2="0" y2="1">
    <stop offset="0" stop-color="#5b9bff" stop-opacity=".28"/><stop offset=".5" stop-color="#5b9bff" stop-opacity=".06"/><stop offset="1" stop-color="#5b9bff" stop-opacity="0"/>
  </linearGradient>
  <linearGradient id="key" x1="0" y1="0" x2="0" y2="1">
    <stop offset="0" stop-color="#3a3d45"/><stop offset="1" stop-color="#1d1f24"/>
  </linearGradient>
  <linearGradient id="pad" x1="0" y1="0" x2="0" y2="1">
    <stop offset="0" stop-color="#dfe2e7"/><stop offset="1" stop-color="#eef0f3"/>
  </linearGradient>
  <linearGradient id="lip" x1="0" y1="0" x2="0" y2="1">
    <stop offset="0" stop-color="#c4c8cf"/><stop offset=".5" stop-color="#a3a8b1"/><stop offset="1" stop-color="#7e838d"/>
  </linearGradient>
  <linearGradient id="hinge" x1="0" y1="0" x2="0" y2="1">
    <stop offset="0" stop-color="#3b3e46"/><stop offset="1" stop-color="#15161a"/>
  </linearGradient>
  <radialGradient id="screen" cx=".5" cy=".45" r=".75">
    <stop offset="0" stop-color="#173a6e"/><stop offset=".55" stop-color="#0b1d3d"/><stop offset="1" stop-color="#050b18"/>
  </radialGradient>
  <radialGradient id="bloom" cx=".5" cy=".42" r=".5">
    <stop offset="0" stop-color="#4f8dff" stop-opacity=".35"/><stop offset="1" stop-color="#4f8dff" stop-opacity="0"/>
  </radialGradient>
  <linearGradient id="eye" x1="0" y1="0" x2="0" y2="1">
    <stop offset="0" stop-color="#ffffff"/><stop offset=".6" stop-color="#eef4ff"/><stop offset="1" stop-color="#c3d8ff"/>
  </linearGradient>
  <linearGradient id="glare" x1="0" y1="0" x2="1" y2="1">
    <stop offset="0" stop-color="#fff" stop-opacity=".13"/><stop offset="1" stop-color="#fff" stop-opacity=".02"/>
  </linearGradient>
  <linearGradient id="note" x1="0" y1="0" x2="0" y2="1">
    <stop offset="0" stop-color="#ffe27a"/><stop offset="1" stop-color="#ffcf47"/>
  </linearGradient>
  <linearGradient id="aluRim" x1="0" y1="0" x2="0" y2="1">
    <stop offset="0" stop-color="#fff" stop-opacity=".95"/><stop offset=".5" stop-color="#fff" stop-opacity=".35"/><stop offset="1" stop-color="#fff" stop-opacity=".6"/>
  </linearGradient>
  <filter id="lidShadow" x="-.2" y="-.2" width="1.4" height="1.5"><feDropShadow dx="0" dy="10" stdDeviation="16" flood-color="{'#000' if dark else '#1b2a4a'}" flood-opacity="{.5 if dark else .16}"/></filter>
  <filter id="glowBig" x="-1" y="-1" width="3" height="3"><feGaussianBlur stdDeviation="22"/></filter>
  <filter id="glowSmall" x="-.5" y="-.5" width="2" height="2">
    <feGaussianBlur in="SourceAlpha" stdDeviation="6" result="b"/>
    <feFlood flood-color="#9cc0ff" flood-opacity=".9"/><feComposite in2="b" operator="in" result="g"/>
    <feMerge><feMergeNode in="g"/><feMergeNode in="SourceGraphic"/></feMerge>
  </filter>
  <filter id="blurL" x="-.5" y="-2" width="2" height="5"><feGaussianBlur stdDeviation="22"/></filter>
  <filter id="blurS" x="-.5" y="-2" width="2" height="5"><feGaussianBlur stdDeviation="7"/></filter>
  <filter id="stickShadow" x="-.5" y="-.5" width="2" height="2"><feDropShadow dx="0" dy="3" stdDeviation="3" flood-color="#000" flood-opacity=".28"/></filter>
  <clipPath id="scrClip"><rect x="248" y="258" width="528" height="350" rx="10"/></clipPath>
'''

def squircle(s=1024, inset=0):
    """скруглённый квадрат с плавным (как у системных значков) переходом к углу"""
    a, b = inset, s - inset
    r = (b - a) * .225
    k = r * .45
    return (f'M{a + r},{a} H{b - r} C{b - k},{a} {b},{a + k} {b},{a + r} V{b - r} C{b},{b - k} {b - k},{b} {b - r},{b} '
            f'H{a + r} C{a + k},{b} {a},{b - k} {a},{b - r} V{a + r} C{a},{a + k} {a + k},{a} {a + r},{a} Z')

def svg(dark, mode):
    """mode: any — плитка со скруглением и прозрачными углами; mask — во весь квадрат, рисунок в безопасном круге;
    full — во весь квадрат (значок iOS: углы скругляет сама система)"""
    if mode == 'any':
        shape = f'<path d="{squircle()}" fill="url(#tile)"/><path d="{squircle()}" fill="url(#tileGlow)"/>' \
                f'<path d="{squircle(1024, 2)}" fill="none" stroke="url(#tileRim)" stroke-width="4"/>'
        k = 1.05
    else:
        shape = '<rect width="1024" height="1024" fill="url(#tile)"/><rect width="1024" height="1024" fill="url(#tileGlow)"/>'
        k = .86 if mode == 'mask' else .98
    # рисунок центрируется по своей рамке (x 146…878, y 228…806)
    cy = (228 + 806) / 2
    tr = f'translate(512,{512 + (8 if mode == "any" else 4)}) scale({k}) translate(-512,{-cy})'
    return f'''<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024" viewBox="0 0 1024 1024">
<defs>{defs(dark)}</defs>
{shape}
<g transform="{tr}">{laptop(dark)}</g>
</svg>'''
