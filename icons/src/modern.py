#!/usr/bin/env python3
"""Personal Computer · значок темы «Современная»: векторный рисунок (SVG 1024×1024), Chromium переводит его в PNG.

Тот же сюжет, что у пиксельного значка (компьютер с терминалом на экране и клавиатура), только по-современному:
тонкий алюминиевый моноблок на подставке, на экране — обои-«сияние» и окно терминала с «>» и мигающим курсором,
плоская клавиатура в перспективе и мышь, мягкие тени и блики. Плитка — светлая (молочная) или тёмная (графит),
со свечением экрана позади.
"""

def lerp(a, b, k):
    return a + (b - a) * k

# клавиатура в перспективе: задний край и передний
KY0, KY1 = 742, 806
KXL0, KXR0, KXL1, KXR1 = 262, 738, 234, 766

def kb(u, t):
    return lerp(lerp(KXL0, KXL1, t), lerp(KXR0, KXR1, t), u), lerp(KY0, KY1, t)

def quad(u0, t0, u1, t1):
    return ' '.join(f'{x:.1f},{y:.1f}' for x, y in (kb(u0, t0), kb(u1, t0), kb(u1, t1), kb(u0, t1)))

def keys():
    out = []
    n_rows, u0, u1, t0, t1 = 5, .035, .965, .10, .90
    rh = (t1 - t0) / n_rows
    for r in range(n_rows):
        a, b = t0 + r * rh + rh * .12, t0 + (r + 1) * rh - rh * .12
        if r < 4:
            n = 14
            w = (u1 - u0) / n
            # у второго и третьего ряда — длинные клавиши по краям, как у настоящей клавиатуры
            cuts = [i * w for i in range(n + 1)]
            if r == 1: cuts = [0, 1.5 * w] + [(1.5 + i) * w for i in range(1, 12)] + [u1 - u0]
            if r == 2: cuts = [0, 1.8 * w] + [(1.8 + i) * w for i in range(1, 11)] + [12.8 * w, u1 - u0]
            for i in range(len(cuts) - 1):
                out.append(f'<polygon points="{quad(u0 + cuts[i] + w * .07, a, u0 + cuts[i + 1] - w * .07, b)}"/>')
        else:
            w = (u1 - u0) / 14
            for c0, c1 in ((0, 1.3), (1.3, 2.6), (2.6, 3.9), (3.9, 10.1), (10.1, 11.4), (11.4, 12.7), (12.7, 14)):
                out.append(f'<polygon points="{quad(u0 + c0 * w + w * .07, a, u0 + c1 * w - w * .07, b)}"/>')
    return '\n'.join(out)

# моноблок
MX, MY, MW, MH, MR = 192, 176, 640, 432, 26   # корпус
GL = 366                                       # высота стеклянной части (ниже — алюминиевый «подбородок»)
SX, SY, SW, SH = MX + 14, MY + 14, MW - 28, GL - 22  # экран

def pc(dark):
    cx = MX + MW / 2
    # окно терминала
    wx, wy, ww, wh = SX + 92, SY + 62, SW - 184, SH - 116
    lines = [  # строки «кода»: (отступ, [(ширина, цвет)])
        (0, [(64, '#7aa7ff'), (110, '#c9d6ff'), (52, '#b392ff')]),
        (0, [(40, '#7aa7ff'), (150, '#c9d6ff')]),
        (28, [(92, '#5fd3c4'), (70, '#c9d6ff'), (44, '#ffb86b')]),
        (28, [(120, '#c9d6ff'), (56, '#b392ff')]),
    ]
    txt = []
    ly = wy + 70
    for ind, segs in lines:
        x = wx + 58 + ind
        for w, c in segs:
            txt.append(f'<rect x="{x}" y="{ly}" width="{w}" height="12" rx="6" fill="{c}" opacity=".9"/>')
            x += w + 14
        ly += 30
    px, py = wx + 30, ly + 8
    return f'''
  <!-- тени -->
  <ellipse cx="512" cy="{MY + MH + 108}" rx="130" ry="16" fill="#000" opacity="{.5 if dark else .22}" filter="url(#blurS)"/>
  <ellipse cx="500" cy="{KY1 + 18}" rx="300" ry="20" fill="#000" opacity="{.5 if dark else .2}" filter="url(#blurM)"/>
  <ellipse cx="826" cy="{KY1 + 10}" rx="32" ry="10" fill="#000" opacity="{.5 if dark else .22}" filter="url(#blurS)"/>

  <!-- подставка -->
  <path d="M{cx - 62},{MY + MH - 4} L{cx + 62},{MY + MH - 4} L{cx + 74},{MY + MH + 92} L{cx - 74},{MY + MH + 92} Z" fill="url(#neck)"/>
  <path d="M{cx - 62},{MY + MH - 4} L{cx + 62},{MY + MH - 4} L{cx + 64},{MY + MH + 12} L{cx - 64},{MY + MH + 12} Z" fill="#000" opacity=".18"/>
  <path d="M{cx - 132},{MY + MH + 92} L{cx + 132},{MY + MH + 92} Q{cx + 148},{MY + MH + 92} {cx + 150},{MY + MH + 104} L{cx - 150},{MY + MH + 104} Q{cx - 148},{MY + MH + 92} {cx - 132},{MY + MH + 92} Z" fill="url(#foot)"/>
  <rect x="{cx - 150}" y="{MY + MH + 103}" width="300" height="7" rx="3.5" fill="url(#footEdge)"/>

  <!-- корпус: алюминий -->
  <rect x="{MX}" y="{MY}" width="{MW}" height="{MH}" rx="{MR}" fill="url(#alu)" filter="url(#bodyShadow)"/>
  <rect x="{MX + .75}" y="{MY + .75}" width="{MW - 1.5}" height="{MH - 1.5}" rx="{MR - .75}" fill="none" stroke="{'#5b606a' if dark else '#a6abb5'}" stroke-width="1.5"/>
  <!-- стекло -->
  <path d="M{MX + 2},{MY + GL} V{MY + MR} Q{MX + 2},{MY + 2} {MX + MR},{MY + 2} H{MX + MW - MR} Q{MX + MW - 2},{MY + 2} {MX + MW - 2},{MY + MR} V{MY + GL} Z" fill="#0a0b0f"/>
  <circle cx="{cx}" cy="{MY + 8}" r="2.6" fill="#262a33"/>
  <rect x="{SX}" y="{SY}" width="{SW}" height="{SH}" rx="6" fill="url(#wall)"/>
  <g clip-path="url(#scr)">
    <!-- обои: «сияние» -->
    <ellipse cx="{SX + 120}" cy="{SY + 60}" rx="260" ry="150" fill="#3d7bff" opacity=".75" filter="url(#blurXL)"/>
    <ellipse cx="{SX + SW - 90}" cy="{SY + 110}" rx="230" ry="140" fill="#9a5cff" opacity=".7" filter="url(#blurXL)"/>
    <ellipse cx="{SX + SW / 2}" cy="{SY + SH + 30}" rx="320" ry="110" fill="#19c3e6" opacity=".55" filter="url(#blurXL)"/>
    <path d="M{SX - 20},{SY + SH * .72} C{SX + 160},{SY + SH * .52} {SX + 330},{SY + SH * .95} {SX + SW + 20},{SY + SH * .58} V{SY + SH + 20} H{SX - 20} Z" fill="#0b1640" opacity=".55"/>
    <!-- строка меню -->
    <rect x="{SX}" y="{SY}" width="{SW}" height="20" fill="#fff" opacity=".14"/>
    <rect x="{SX + 16}" y="{SY + 7}" width="34" height="6" rx="3" fill="#fff" opacity=".8"/>
    <rect x="{SX + 60}" y="{SY + 7}" width="26" height="6" rx="3" fill="#fff" opacity=".55"/>
    <rect x="{SX + 96}" y="{SY + 7}" width="30" height="6" rx="3" fill="#fff" opacity=".55"/>
    <rect x="{SX + SW - 70}" y="{SY + 7}" width="54" height="6" rx="3" fill="#fff" opacity=".7"/>
    <!-- окно терминала -->
    <g filter="url(#winShadow)">
      <rect x="{wx}" y="{wy}" width="{ww}" height="{wh}" rx="14" fill="#0d1020" fill-opacity=".86"/>
    </g>
    <rect x="{wx + .75}" y="{wy + .75}" width="{ww - 1.5}" height="{wh - 1.5}" rx="13.5" fill="none" stroke="#fff" stroke-opacity=".16" stroke-width="1.5"/>
    <path d="M{wx},{wy + 36} V{wy + 14} Q{wx},{wy} {wx + 14},{wy} H{wx + ww - 14} Q{wx + ww},{wy} {wx + ww},{wy + 14} V{wy + 36} Z" fill="#fff" opacity=".07"/>
    <circle cx="{wx + 22}" cy="{wy + 18}" r="6.5" fill="#ff5f57"/><circle cx="{wx + 42}" cy="{wy + 18}" r="6.5" fill="#febc2e"/><circle cx="{wx + 62}" cy="{wy + 18}" r="6.5" fill="#28c840"/>
    <rect x="{wx + ww / 2 - 46}" y="{wy + 15}" width="92" height="6" rx="3" fill="#fff" opacity=".35"/>
    <!-- «>» -->
    <path d="M{wx + 30},{wy + 70} l14,10 l-14,10" fill="none" stroke="#7aa7ff" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>
    {''.join(txt)}
    <path d="M{px},{py} l14,10 l-14,10" fill="none" stroke="#7aa7ff" stroke-width="5" stroke-linecap="round" stroke-linejoin="round" filter="url(#glowS)"/>
    <rect x="{px + 26}" y="{py - 2}" width="16" height="24" rx="2.5" fill="#e8f0ff" filter="url(#glowS)"/>
    <!-- отражение на стекле -->
    <polygon points="{SX - 20},{SY} {SX + 300},{SY} {SX + 90},{SY + SH} {SX - 20},{SY + SH}" fill="url(#glare)"/>
  </g>
  <!-- алюминиевый «подбородок» -->
  <rect x="{MX + 2}" y="{MY + GL}" width="{MW - 4}" height="1.5" fill="#fff" opacity=".9"/>
  <circle cx="{cx}" cy="{MY + GL + (MH - GL) / 2}" r="7" fill="url(#led)"/>

  <!-- клавиатура -->
  <path d="M{KXL1},{KY1} L{KXR1},{KY1} L{KXR1 - 3},{KY1 + 10} Q{KXR1 - 5},{KY1 + 13} {KXR1 - 12},{KY1 + 13} L{KXL1 + 12},{KY1 + 13} Q{KXL1 + 5},{KY1 + 13} {KXL1 + 3},{KY1 + 10} Z" fill="url(#kbLip)"/>
  <polygon points="{KXL0},{KY0} {KXR0},{KY0} {KXR1},{KY1} {KXL1},{KY1}" fill="url(#kbTop)" stroke="{'#6b707a' if dark else '#aeb3bc'}" stroke-width="1.5" stroke-linejoin="round"/>
  <g fill="url(#key)" stroke="{'#8f949e' if dark else '#b8bdc6'}" stroke-width="1" stroke-linejoin="round">
{keys()}
  </g>
  <line x1="{KXL1 + 3}" y1="{KY1 + .5}" x2="{KXR1 - 3}" y2="{KY1 + .5}" stroke="#fff" stroke-width="1.5" stroke-opacity=".9"/>

  <!-- мышь -->
  <path d="M824,{KY0 - 4} C842,{KY0 - 4} 848,{KY0 + 16} 848,{KY0 + 34} C848,{KY1 - 4} 840,{KY1 + 6} 824,{KY1 + 6} C808,{KY1 + 6} 800,{KY1 - 4} 800,{KY0 + 34} C800,{KY0 + 16} 806,{KY0 - 4} 824,{KY0 - 4} Z" fill="url(#mouse)" stroke="{'#7d828c' if dark else '#b3b8c1'}" stroke-width="1.5"/>
  <path d="M809,{KY0 + 12} C812,{KY0 + 3} 818,{KY0} 824,{KY0}" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round" opacity=".95"/>
'''

def defs(dark):
    acc = '#3d6dff' if dark else '#6e9bff'
    return f'''
  <linearGradient id="tile" x1="0" y1="0" x2="0" y2="1">
    {'<stop offset="0" stop-color="#2a2a31"/><stop offset=".55" stop-color="#141418"/><stop offset="1" stop-color="#09090b"/>' if dark else
     '<stop offset="0" stop-color="#ffffff"/><stop offset=".6" stop-color="#f3f4f7"/><stop offset="1" stop-color="#e3e6ec"/>'}
  </linearGradient>
  <radialGradient id="tileGlow" cx=".5" cy=".42" r=".55">
    <stop offset="0" stop-color="{acc}" stop-opacity="{.45 if dark else .28}"/>
    <stop offset=".55" stop-color="#8b5cf6" stop-opacity="{.12 if dark else .07}"/>
    <stop offset="1" stop-color="{acc}" stop-opacity="0"/>
  </radialGradient>
  <linearGradient id="tileRim" x1="0" y1="0" x2="0" y2="1">
    <stop offset="0" stop-color="#fff" stop-opacity="{.22 if dark else .9}"/><stop offset=".25" stop-color="#fff" stop-opacity="0"/>
    <stop offset=".8" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity="{.5 if dark else .10}"/>
  </linearGradient>
  <linearGradient id="alu" x1="0" y1="0" x2="1" y2="1">
    <stop offset="0" stop-color="#f7f8fa"/><stop offset=".5" stop-color="#dfe2e7"/><stop offset="1" stop-color="#bfc3cb"/>
  </linearGradient>
  <linearGradient id="neck" x1="0" y1="0" x2="1" y2="0">
    <stop offset="0" stop-color="#b9bec6"/><stop offset=".3" stop-color="#eef0f3"/><stop offset=".7" stop-color="#d9dce2"/><stop offset="1" stop-color="#a9aeb7"/>
  </linearGradient>
  <linearGradient id="foot" x1="0" y1="0" x2="0" y2="1">
    <stop offset="0" stop-color="#d7dae0"/><stop offset="1" stop-color="#f4f5f7"/>
  </linearGradient>
  <linearGradient id="footEdge" x1="0" y1="0" x2="0" y2="1">
    <stop offset="0" stop-color="#b4b9c2"/><stop offset="1" stop-color="#8d929c"/>
  </linearGradient>
  <linearGradient id="wall" x1="0" y1="0" x2="1" y2="1">
    <stop offset="0" stop-color="#16246b"/><stop offset=".5" stop-color="#2b1f6e"/><stop offset="1" stop-color="#0b1238"/>
  </linearGradient>
  <linearGradient id="glare" x1="0" y1="0" x2="1" y2="1">
    <stop offset="0" stop-color="#fff" stop-opacity=".16"/><stop offset="1" stop-color="#fff" stop-opacity=".02"/>
  </linearGradient>
  <radialGradient id="led" cx=".4" cy=".35" r=".7">
    <stop offset="0" stop-color="#ffffff"/><stop offset="1" stop-color="#c3c7cf"/>
  </radialGradient>
  <linearGradient id="kbTop" x1="0" y1="0" x2="0" y2="1">
    <stop offset="0" stop-color="#d3d6dc"/><stop offset="1" stop-color="#eceef1"/>
  </linearGradient>
  <linearGradient id="kbLip" x1="0" y1="0" x2="0" y2="1">
    <stop offset="0" stop-color="#b8bcc4"/><stop offset="1" stop-color="#8a8f99"/>
  </linearGradient>
  <linearGradient id="key" x1="0" y1="0" x2="0" y2="1">
    <stop offset="0" stop-color="#ffffff"/><stop offset="1" stop-color="#eef0f3"/>
  </linearGradient>
  <linearGradient id="mouse" x1="0" y1="0" x2="0" y2="1">
    <stop offset="0" stop-color="#ffffff"/><stop offset="1" stop-color="#d8dbe1"/>
  </linearGradient>
  <filter id="bodyShadow" x="-.2" y="-.2" width="1.4" height="1.5"><feDropShadow dx="0" dy="14" stdDeviation="18" flood-color="{'#000' if dark else '#1b2a4a'}" flood-opacity="{.55 if dark else .18}"/></filter>
  <filter id="winShadow" x="-.3" y="-.3" width="1.6" height="1.7"><feDropShadow dx="0" dy="10" stdDeviation="14" flood-color="#020414" flood-opacity=".55"/></filter>
  <filter id="glowS" x="-1" y="-1" width="3" height="3">
    <feGaussianBlur in="SourceAlpha" stdDeviation="4" result="b"/>
    <feFlood flood-color="#8fb8ff" flood-opacity=".95"/><feComposite in2="b" operator="in" result="g"/>
    <feMerge><feMergeNode in="g"/><feMergeNode in="SourceGraphic"/></feMerge>
  </filter>
  <filter id="blurXL" x="-1" y="-1" width="3" height="3"><feGaussianBlur stdDeviation="46"/></filter>
  <filter id="blurM" x="-.5" y="-2" width="2" height="5"><feGaussianBlur stdDeviation="14"/></filter>
  <filter id="blurS" x="-.5" y="-2" width="2" height="5"><feGaussianBlur stdDeviation="6"/></filter>
  <clipPath id="scr"><rect x="{SX}" y="{SY}" width="{SW}" height="{SH}" rx="6"/></clipPath>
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
        k = 1.04
    else:
        shape = '<rect width="1024" height="1024" fill="url(#tile)"/><rect width="1024" height="1024" fill="url(#tileGlow)"/>'
        k = .84 if mode == 'mask' else .98
    # рисунок центрируется по своей рамке (x 192…862, y 176…820)
    cx, cy = (192 + 862) / 2, (176 + 820) / 2
    tr = f'translate(512,512) scale({k}) translate({-cx},{-cy})'
    return f'''<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024" viewBox="0 0 1024 1024">
<defs>{defs(dark)}</defs>
{shape}
<g transform="{tr}">{pc(dark)}</g>
</svg>'''
