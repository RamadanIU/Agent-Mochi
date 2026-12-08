#!/usr/bin/env python3
"""Personal Computer · значки пиксельных тем («Для девочек», «Для мальчиков», «Ламповая»).

Рисунок — прежний значок приложения (icons/src/original/: ламповый компьютер с терминалом на экране, клавиатура,
клетчатый фон со ступенчатым свечением). У него всего 25 цветов, и у каждого своя роль — фон, свечение, обводка,
корпус, экран, текст на экране, лампочка. Здесь каждая роль перекрашивается в цвета темы: корпус, люминофор экрана,
фон и свечение вокруг; светлый вариант — на светлом фоне темы, тёмный — на тёмном. Сам рисунок не меняется.
"""
import colorsys
import os
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
ORIG = os.path.join(HERE, 'original')

def hx(h):
    h = h.lstrip('#')
    return (int(h[0:2], 16), int(h[2:4], 16), int(h[4:6], 16))

def mix(a, b, k):
    a, b = hx(a) if isinstance(a, str) else a, hx(b) if isinstance(b, str) else b
    return tuple(round(a[i] + (b[i] - a[i]) * k) for i in range(3))

def tint(c, hue, sat=1.0, light=0.0):
    """тот же тон по светлоте, другой оттенок: hue — градусы, sat — множитель насыщенности"""
    r, g, b = (x / 255 for x in hx(c))
    h, l, s = colorsys.rgb_to_hls(r, g, b)
    l = min(1, max(0, l + light))
    r, g, b = colorsys.hls_to_rgb(hue / 360, l, min(1, s * sat))
    return (round(r * 255), round(g * 255), round(b * 255))

# роли цветов прежнего значка
BG_A, BG_B = '#372345', '#311f3e'                     # клетка фона
GLOW = ['#522c4a', '#4c2536', '#763a48', '#653234', '#a25044']  # свечение вокруг компьютера: внешнее → внутреннее
INK = '#2b1d33'                                        # обводка
SHADOWS = ['#371d37', '#281834', '#241630']            # тени под монитором и клавиатурой
CASE = ['#fff5de', '#f0deba', '#e2cda5', '#d4bc92', '#b2966c', '#a0845c', '#78624a', '#4e3a28']
SCREEN = ['#1e130c', '#281a0f']                        # стекло и строки развёртки
TEXT = ['#96581e', '#ffb547', '#ffe2a0']               # строки, «>», курсор
LED = ['#288c50', '#6eff96']

# люминофор экрана: стекло, строки развёртки, текст, «>», курсор
PHOSPHOR = {
    'pink':  ['#1d0a19', '#2a1024', '#a83585', '#ff7ad8', '#ffd6f3'],
    'blue':  ['#08111f', '#0e1b30', '#2c6fb4', '#7cd0ff', '#dcf3ff'],
    'amber': ['#1e130c', '#281a0f', '#96581e', '#ffb547', '#ffe2a0'],
}

THEMES = {
    #        люминофор, оттенок корпуса (None — как было), насыщенность корпуса, оттенок свечения
    'girl': dict(ph='pink', case=(350, .95), glow=330,
                 light=dict(bg='#ffe9f1', line='#f3cfe0', ink='#4a2f5a', acc='#ff6b9d'),
                 dark=dict(hue=278, glow=325)),
    'boy':  dict(ph='blue', case=(212, .30), glow=210,
                 light=dict(bg='#e3f2ff', line='#bfdcf5', ink='#13294b', acc='#2f80ff'),
                 dark=dict(hue=218, glow=212)),
    'lamp': dict(ph='amber', case=None, glow=28,
                 light=dict(bg='#f6e3bf', line='#ecd3a5', ink='#4a2e1c', acc='#e08a2e'),
                 dark=dict(hue=24, glow=18)),
}

def palette(th, dark):
    T = THEMES[th]
    m = {}
    # корпус
    for c in CASE:
        m[c] = hx(c) if T['case'] is None else tint(c, T['case'][0], T['case'][1], .01)
    # экран
    ph = PHOSPHOR[T['ph']]
    m[SCREEN[0]], m[SCREEN[1]] = hx(ph[0]), hx(ph[1])
    m[TEXT[0]], m[TEXT[1]], m[TEXT[2]] = hx(ph[2]), hx(ph[3]), hx(ph[4])
    for c in LED:
        m[c] = hx(c)
    if dark:
        D = T['dark']
        # фон: та же светлота, оттенок темы (у «девочек» — почти прежний лиловый)
        for c in (BG_A, BG_B, INK, *SHADOWS):
            m[c] = tint(c, D['hue'], 1.1)
        for c in GLOW:
            m[c] = tint(c, D['glow'], 1.25)
    else:
        L = T['light']
        m[BG_A], m[BG_B] = hx(L['bg']), hx(L['line'])
        m[INK] = hx(L['ink'])
        m[SHADOWS[0]] = mix(L['line'], L['ink'], .32)
        m[SHADOWS[1]] = mix(L['line'], L['ink'], .42)
        m[SHADOWS[2]] = mix(L['line'], L['ink'], .52)
        # свечение — ступеньками цвета темы: снаружи слабее, у компьютера ярче
        for c, k in zip(GLOW, (.22, .30, .42, .36, .55)):
            m[c] = mix(L['bg'], L['acc'], k)
    return m

def recolor(name, th, dark):
    im = Image.open(os.path.join(ORIG, name + '.png')).convert('RGB')
    m = {hx(k): v for k, v in palette(th, dark).items()}
    data = [m.get(p, p) for p in im.getdata()]
    missing = {p for p in im.getdata() if p not in m}
    assert not missing, f'{name}: нет роли у цветов ' + ', '.join('#%02x%02x%02x' % p for p in missing)
    out = Image.new('RGB', im.size)
    out.putdata(data)
    return out

def render(th, dark):
    a512 = recolor('icon-512', th, dark)
    return {
        '64': a512.resize((64, 64), Image.LANCZOS),
        '192': recolor('icon-192', th, dark), '512': a512,
        # maskable 192 у прежнего значка был мельче 512-го — берём крупный и уменьшаем
        'mask-192': recolor('maskable-512', th, dark).resize((192, 192), Image.LANCZOS), 'mask-512': recolor('maskable-512', th, dark),
        '180': recolor('apple-touch-icon', th, dark),
    }
