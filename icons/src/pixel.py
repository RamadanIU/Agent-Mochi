#!/usr/bin/env python3
"""Personal Computer · значки приложения для пиксельных тем («Для девочек», «Для мальчиков», «Ламповая»).

Рисуется по клеткам (сетка 64×64 для обычного значка, 80×80 для maskable — там всё должно уместиться
в безопасный круг 80 %), затем клетки увеличиваются без сглаживания и, если размер не делится нацело,
аккуратно уменьшаются (LANCZOS). Талисман — тот же ламповый компьютер, что живёт в шапке приложения:
кремовый корпус, экран-ЭЛТ с лицом (глаза-«таблетки» и улыбка) в цвете люминофора темы, клавиатура.
У каждой темы — свой корпус, люминофор, наклейка и фон (клетка, как в самом приложении), у каждой —
светлый и тёмный вариант (как оформление темы в системе со светлой или тёмной темой).

Запуск: python3 icons/src/make.py (собирает все значки и манифесты; этот файл — только рисунок).
"""
from PIL import Image

def hx(h, a=255):
    h = h.lstrip('#')
    return (int(h[0:2], 16), int(h[2:4], 16), int(h[4:6], 16), a)

def mix(c1, c2, k):
    return tuple(round(c1[i] + (c2[i] - c1[i]) * k) for i in range(3)) + (255,)

# ---------- палитры ----------
PH = {  # люминофор: тёмный → светлый (как THEMES в index.html)
    'pink':  ['#1a0414', '#5e1350', '#c22aa0', '#ff7ad8', '#ffe1f6'],
    'blue':  ['#040d1a', '#123f6b', '#2a86c9', '#7cd0ff', '#e6f7ff'],
    'amber': ['#1a0e04', '#5c3409', '#c27415', '#ffb238', '#fff1c9'],
}
THEMES = {
    'girl': dict(ph='pink', acc='#ff6b9d', sticker='heart',
                 case=['#fffaf3', '#f6e6da', '#e2c8bf', '#b896a0'],
                 light=dict(bg='#ffe9f1', line='#f3cfe0', ink='#4a2f5a', glow='#ff6b9d'),
                 dark=dict(bg='#241a3a', line='#2e2247', ink='#140c22', glow='#ff7eb0')),
    'boy':  dict(ph='blue', acc='#2f80ff', sticker='star',
                 case=['#fbfdff', '#e4ecf3', '#c3d1de', '#8ea2b8'],
                 light=dict(bg='#e3f2ff', line='#bfdcf5', ink='#13294b', glow='#2f80ff'),
                 dark=dict(bg='#0f1c33', line='#14264a', ink='#060e1c', glow='#3fa0ff')),
    'lamp': dict(ph='amber', acc='#d9741e', sticker='note',
                 case=['#fff6e2', '#f0dfbd', '#d8bf92', '#a8885c'],
                 light=dict(bg='#f6e3bf', line='#ecd3a5', ink='#4a2e1c', glow='#ffa53d'),
                 dark=dict(bg='#24180f', line='#2c1e14', ink='#120a05', glow='#ffa53d')),
}

class G:
    """холст из клеток"""
    def __init__(self, n):
        self.n = n
        self.im = Image.new('RGBA', (n, n), (0, 0, 0, 0))
        self.p = self.im.load()
    def px(self, x, y, c):
        if 0 <= x < self.n and 0 <= y < self.n:
            if len(c) == 4 and c[3] < 255:
                o = self.p[x, y]
                a = c[3] / 255
                if o[3] == 0:
                    self.p[x, y] = c
                else:
                    self.p[x, y] = tuple(round(o[i] + (c[i] - o[i]) * a) for i in range(3)) + (max(o[3], c[3]),)
            else:
                self.p[x, y] = c
    def rect(self, x, y, w, h, c):
        for j in range(y, y + h):
            for i in range(x, x + w):
                self.px(i, j, c)
    def get(self, x, y):
        return self.p[x, y]

def bitmap(g, x, y, rows, c):
    for j, r in enumerate(rows):
        for i, ch in enumerate(r):
            if ch == '#':
                g.px(x + i, y + j, c)

def outlined(g, x, y, rows, fill, out, hi=None):
    """фигура с обводкой в 1 клетку (наклейки)"""
    h, w = len(rows), len(rows[0])
    on = lambda i, j: 0 <= j < h and 0 <= i < w and rows[j][i] == '#'
    for j in range(-1, h + 1):
        for i in range(-1, w + 1):
            if not on(i, j) and any(on(i + a, j + b) for a, b in ((1, 0), (-1, 0), (0, 1), (0, -1))):
                g.px(x + i, y + j, out)
    bitmap(g, x, y, rows, fill)
    if hi:
        for j in range(h):
            for i in range(w):
                if on(i, j) and not on(i, j - 1) and not on(i - 1, j):
                    g.px(x + i, y + j, hi)

HEART = ['.##.##.', '#######', '#######', '.#####.', '..###..', '...#...']
STAR = ['...#...', '...#...', '#######', '.#####.', '..###..', '.##.##.', '.#...#.']
NOTE = ['######', '######', '######', '######', '#####.', '####..']

def sprite(g, ox, oy, th, dark):
    """компьютер-талисман 46×44 клеток с левым верхним углом в (ox, oy)"""
    T = THEMES[th]
    v = T['dark' if dark else 'light']
    OUT = hx(v['ink']) if not dark else hx('#120a1c') if th == 'girl' else hx(v['ink'])
    C0, C1, C2, C3 = (hx(c) for c in T['case'])  # блик, корпус, тень, глубокая тень
    ph = [hx(c) for c in PH[T['ph']]]
    SCR = mix(ph[0], hx('#000000'), .15)
    ACC = hx(T['acc'])
    X = lambda x: ox + x
    Y = lambda y: oy + y

    # --- корпус монитора ---
    BX, BY, BW, BH = 2, 5, 42, 30
    g.rect(X(BX), Y(BY), BW, BH, OUT)
    g.rect(X(BX + 1), Y(BY + 1), BW - 2, BH - 2, C1)
    for cx, cy, dx, dy in ((BX, BY, 1, 1), (BX + BW - 1, BY, -1, 1), (BX, BY + BH - 1, 1, -1), (BX + BW - 1, BY + BH - 1, -1, -1)):
        g.p[X(cx), Y(cy)] = (0, 0, 0, 0)
        g.px(X(cx + dx), Y(cy + dy), OUT)
    g.rect(X(BX + 2), Y(BY + 1), BW - 4, 1, C0)            # блик сверху
    g.rect(X(BX + 1), Y(BY + 2), 1, BH - 5, C0)            # блик слева
    g.rect(X(BX + 2), Y(BY + BH - 2), BW - 4, 1, C2)       # тень снизу
    g.rect(X(BX + BW - 2), Y(BY + 2), 1, BH - 4, C2)       # тень справа
    g.rect(X(BX + BW - 3), Y(BY + 3), 1, BH - 6, mix(C1, C2, .5))

    # --- экран ---
    SX, SY, SW, SH = BX + 4, BY + 3, BW - 8, 19
    g.rect(X(SX - 1), Y(SY - 1), SW + 2, 1, C2)            # углубление рамки: тень сверху-слева, блик снизу-справа
    g.rect(X(SX - 1), Y(SY - 1), 1, SH + 2, C2)
    g.rect(X(SX), Y(SY + SH), SW + 1, 1, C0)
    g.rect(X(SX + SW), Y(SY), 1, SH + 1, C0)
    g.rect(X(SX), Y(SY), SW, SH, OUT)
    ix, iy, iw, ih = SX + 1, SY + 1, SW - 2, SH - 2
    cxs, cys = ix + (iw - 1) / 2, iy + (ih - 1) / 2
    for j in range(ih):
        for i in range(iw):
            # свечение ЭЛТ: светлее к середине, ступеньками
            d = ((i + ix - cxs) / (iw / 2)) ** 2 + ((j + iy - cys) / (ih / 2)) ** 2
            k = .30 if d < .25 else .2 if d < .55 else .1 if d < .95 else 0
            g.px(X(ix + i), Y(iy + j), mix(SCR, ph[1], k))
    for cx, cy in ((ix, iy), (ix + iw - 1, iy), (ix, iy + ih - 1), (ix + iw - 1, iy + ih - 1)):
        g.px(X(cx), Y(cy), OUT)

    # лицо: глаза-«таблетки», ореол, улыбка
    ey = iy + 3
    for ex in (ix + 8, ix + iw - 12):
        for a, b in ((-1, 1), (-1, 2), (-1, 3), (-1, 4), (4, 1), (4, 2), (4, 3), (4, 4), (0, -1), (1, -1), (2, -1), (3, -1), (0, 6), (1, 6), (2, 6), (3, 6)):
            g.px(X(ex + a), Y(ey + b), ph[1] if (a, b) not in ((0, -1), (3, -1), (0, 6), (3, 6)) else mix(ph[1], SCR, .5))
        g.rect(X(ex), Y(ey), 4, 6, ph[3])
        for cx, cy in ((ex, ey), (ex + 3, ey), (ex, ey + 5), (ex + 3, ey + 5)):
            g.px(X(cx), Y(cy), ph[2])
        g.px(X(ex + 1), Y(ey + 1), ph[4])
        g.px(X(ex + 1), Y(ey + 2), mix(ph[3], ph[4], .6))
        g.rect(X(ex), Y(ey + 5), 4, 1, ph[2])
        g.px(X(ex), Y(ey + 5), mix(ph[2], SCR, .5)); g.px(X(ex + 3), Y(ey + 5), mix(ph[2], SCR, .5))
    my = ey + 9
    g.rect(X(ix + 13), Y(my + 1), 4, 1, ph[3])
    g.px(X(ix + 12), Y(my), ph[3]); g.px(X(ix + 17), Y(my), ph[3])
    g.px(X(ix + 11), Y(my - 1), ph[2]); g.px(X(ix + 18), Y(my - 1), ph[2])
    if th == 'girl':  # румянец
        for bx in (ix + 5, ix + iw - 7):
            g.rect(X(bx), Y(my - 1), 2, 1, mix(ph[2], SCR, .25))
    # блик на стекле
    for a, b, al in ((1, 4, 50), (2, 3, 70), (3, 2, 70), (4, 1, 50), (1, 6, 35), (2, 5, 45), (3, 4, 45), (4, 3, 45), (5, 2, 45), (6, 1, 35)):
        g.px(X(ix + a), Y(iy + b), (255, 255, 255, al))
    # строки развёртки: каждая вторая — темнее
    for j in range(iy + 1, iy + ih - 1, 2):
        for i in range(ix + 1, ix + iw - 1):
            c = g.get(X(i), Y(j))
            g.p[X(i), Y(j)] = mix(c, SCR, .22)

    # --- панель под экраном ---
    py = SY + SH + 2
    g.rect(X(BX + 4), Y(py), 2, 2, hx('#2fbf71'))            # лампочка питания
    g.px(X(BX + 4), Y(py), hx('#9dffc4'))
    g.px(X(BX + 3), Y(py + 2), (47, 191, 113, 70))
    for k in range(3):
        g.rect(X(BX + 8), Y(py + k * 2 - 0), 6, 1, C2)       # решётка
    # «PC»
    bitmap(g, X(BX + 17), Y(py - 1), ['###', '#.#', '###', '#..', '#..'], C3)
    bitmap(g, X(BX + 21), Y(py - 1), ['###', '#..', '#..', '#..', '###'], C3)
    # дисковод
    g.rect(X(BX + 27), Y(py), 10, 1, OUT)
    g.rect(X(BX + 27), Y(py + 1), 10, 1, C0)
    g.rect(X(BX + 34), Y(py + 3), 3, 1, C2)
    # радуга-наклейка
    for k, c in enumerate(('#ff5c7a', '#ffb020', '#5fc15a', '#2f80ff')):
        g.px(X(BX + 28 + k), Y(py + 3), hx(c))

    # --- ножки и клавиатура ---
    g.rect(X(BX + 4), Y(BY + BH), 5, 1, OUT)
    g.rect(X(BX + BW - 9), Y(BY + BH), 5, 1, OUT)
    KX, KY, KW, KH = 4, 37, 38, 7
    g.rect(X(KX), Y(KY), KW, KH, OUT)
    g.rect(X(KX + 1), Y(KY + 1), KW - 2, KH - 2, C1)
    for cx, cy, dx, dy in ((KX, KY, 1, 1), (KX + KW - 1, KY, -1, 1), (KX, KY + KH - 1, 1, -1), (KX + KW - 1, KY + KH - 1, -1, -1)):
        g.p[X(cx), Y(cy)] = (0, 0, 0, 0)
    g.rect(X(KX + 1), Y(KY + 1), KW - 2, 1, C0)
    g.rect(X(KX + 1), Y(KY + KH - 2), KW - 2, 1, C2)
    for i in range(KX + 2, KX + KW - 3, 3):
        g.rect(X(i), Y(KY + 2), 2, 1, C2)
        g.px(X(i), Y(KY + 2), C3)
    for i in list(range(KX + 3, KX + 11, 3)) + list(range(KX + KW - 10, KX + KW - 3, 3)):
        g.rect(X(i), Y(KY + 4), 2, 1, C2)
        g.px(X(i), Y(KY + 4), C3)
    g.rect(X(KX + 12), Y(KY + 4), KW - 24, 1, C2)             # пробел
    g.px(X(KX + 12), Y(KY + 4), C3)
    # мышка с проводом
    mx, my = KX + KW + 1, KY + 2
    outlined(g, X(mx), Y(my), ['###', '###', '###', '###'], C1, OUT)
    g.px(X(mx + 1), Y(my), C2)
    g.px(X(mx), Y(my + 1), C0)
    g.rect(X(mx), Y(my + 3), 3, 1, C2)
    g.px(X(mx + 1), Y(my - 2), OUT)
    g.px(X(mx), Y(my - 3), OUT)
    g.px(X(mx - 1), Y(my - 3), OUT)

    # --- наклейка темы на углу монитора ---
    st = T['sticker']
    if st == 'heart':
        outlined(g, X(BX + BW - 6), Y(BY - 3), HEART, ACC, OUT, hx('#ffd1e1'))
    elif st == 'star':
        outlined(g, X(BX + BW - 6), Y(BY - 4), STAR, hx('#ffc23d'), OUT, hx('#fff1b8'))
    else:
        outlined(g, X(BX + BW - 6), Y(BY - 3), NOTE, hx('#ffd166'), OUT)
        g.rect(X(BX + BW - 5), Y(BY - 1), 3, 1, hx('#e0a83a'))
        g.rect(X(BX + BW - 5), Y(BY + 1), 2, 1, hx('#e0a83a'))
        g.px(X(BX + BW - 2), Y(BY + 1), hx('#f2c25a'))
        g.px(X(BX + BW - 3), Y(BY + 2), hx('#f2c25a'))

SPRITE_W, SPRITE_H = 48, 45

def silhouette(sp):
    """тень спрайта: жёсткая пиксельная тень, как у карточек в приложении"""
    a = sp.im.split()[3]
    return a

def background(g, th, dark, full, rad):
    """плитка фона: клетка темы, ступенчатое свечение вокруг компьютера, мягкая виньетка"""
    T = THEMES[th]
    v = T['dark' if dark else 'light']
    n = g.n
    BG, LN, GL = hx(v['bg']), hx(v['line']), hx(v['glow'])
    cell = n // 8
    c = (n - 1) / 2
    for y in range(n):
        for x in range(n):
            if not full:  # скруглённые ступеньками углы
                inside = True
                for qx, qy in ((rad, rad), (n - 1 - rad, rad), (rad, n - 1 - rad), (n - 1 - rad, n - 1 - rad)):
                    if ((x < rad and qx == rad) or (x > n - 1 - rad and qx == n - 1 - rad)) and ((y < rad and qy == rad) or (y > n - 1 - rad and qy == n - 1 - rad)):
                        if (x - qx) ** 2 + (y - qy) ** 2 > (rad + .3) ** 2:
                            inside = False
                if not inside:
                    continue
            col = LN if ((x // cell) + (y // cell)) % 2 else BG
            d = ((x - c) ** 2 + (y - c * 0.98) ** 2) ** .5 / (n / 2)
            # свечение ступеньками с шахматным размытием на границах
            bands = (.40, .55, .70, .86)
            alpha = (.34, .24, .15, .07) if dark else (.30, .20, .12, .05)
            k = 0
            for b, a in zip(bands, alpha):
                edge = b - .03 < d < b + .03
                if d < b or (edge and (x + y) % 2 == 0):
                    k = a
                    break
            col = mix(col, GL, k)
            # виньетка
            if d > .95:
                col = mix(col, hx('#000000'), .10 if dark else .05)
            g.p[x, y] = col
    if not full:  # блик по верхнему краю и тень снизу плитки
        for x in range(n):
            for y in range(n):
                if g.p[x, y][3]:
                    g.p[x, y] = mix(g.p[x, y], hx('#ffffff'), .35 if not dark else .10)
                    break
            for y in range(n - 1, -1, -1):
                if g.p[x, y][3]:
                    g.p[x, y] = mix(g.p[x, y], hx('#000000'), .12 if not dark else .25)
                    break

def compose(th, dark, n, full, rad=0, dy=0):
    g = G(n)
    background(g, th, dark, full, rad)
    sp = G(n)
    ox, oy = (n - SPRITE_W) // 2 + 1, (n - SPRITE_H) // 2 + dy
    sprite(sp, ox, oy, th, dark)
    # жёсткая тень на 2 клетки вправо-вниз
    a = sp.im.split()[3]
    sh = Image.new('RGBA', (n, n), (0, 0, 0, 0))
    v = THEMES[th]['dark' if dark else 'light']
    shc = hx(v['ink'])[:3] + ((95,) if dark else (60,))
    sh.paste(Image.new('RGBA', (n, n), shc), (2, 2), a.point(lambda x: 255 if x > 0 else 0))
    if not full:
        sh = Image.composite(sh, Image.new('RGBA', (n, n), (0, 0, 0, 0)), g.im.split()[3])
    out = Image.alpha_composite(g.im, sh)
    out = Image.alpha_composite(out, sp.im)
    return out

def scale(im, size):
    n = im.width
    k = -(-size // n)
    big = im.resize((n * k, n * k), Image.NEAREST)
    return big if n * k == size else big.resize((size, size), Image.LANCZOS)

def render(th, dark):
    """все размеры одной темы: any (скруглённая плитка), maskable (во весь квадрат, с полями), apple (во весь квадрат)"""
    anyi = compose(th, dark, 64, False, rad=13)
    mask = compose(th, dark, 80, True)
    full = compose(th, dark, 64, True)
    return {
        '64': anyi,
        '192': scale(anyi, 192), '512': scale(anyi, 512),
        'mask-192': scale(mask, 192), 'mask-512': scale(mask, 512),
        '180': scale(full, 180).convert('RGB'),
    }
