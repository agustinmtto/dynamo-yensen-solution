"""Yensen. 39 seconds, 30 fps. Vector graphics, animated mobile UI and perspective product shots."""

import math
import sys
from functools import lru_cache as cache
from pathlib import Path

root = Path(__file__).resolve().parents[2]
out = root / "studio/frames"
sys.path.insert(0, str(out / "promo-lib"))
from math import cos, radians, sin

import skia as s
from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import instantiateVariableFont

W, H = 1080, 1920
R = s.Rect.MakeXYWH
P = s.Path
sample = s.SamplingOptions(s.FilterMode.kLinear)
Y = 0xFFFFCE3B
K = 0xFF141416
B = 0xFF060608
D = 0xFF28272A
F = 0xFFFFFEFA
A = 0xFFFFE899
WHT = 0xFFFFFFFF
G = 0xFFF5CC5A


def clamp(x):
    return max(0, min(1, x))


def unit(a, b):
    return clamp((t - a) / (b - a))


def smooth(x):
    return x * x * (3 - 2 * x)


def ramp(a, b):
    return smooth(unit(a, b))


def fast(a, d=0.48):
    return 1 - (1 - unit(a, a + d)) ** 4


def pop(a, d=0.5, b=1.1):
    x = unit(a, a + d) - 1
    return 1 + (b + 1) * x * x * x + b * x * x


def pos(a, b, u):
    return a + (b - a) * u


def paint(col, opacity=1, sw=0, blur=0):
    p = s.Paint(AntiAlias=True, Color=col)
    p.setAlphaf(p.getAlphaf() * clamp(opacity))
    if sw:
        p.setStyle(s.Paint.kStroke_Style)
        p.setStrokeWidth(sw)
        p.setStrokeCap(s.Paint.kRound_Cap)
        p.setStrokeJoin(s.Paint.kRound_Join)
    if blur:
        p.setMaskFilter(s.MaskFilter.MakeBlur(s.BlurStyle.kNormal_BlurStyle, blur))
    return p


def grad(x, y, X, U, cols, stops=None):
    p = paint(WHT)
    p.setShader(s.GradientShader.MakeLinear([(x, y), (X, U)], cols, stops))
    return p


def block(x, y, w, h, r, col, a=1, sw=0, blur=0):
    c.drawRoundRect(
        R(x, y, w, h),
        r,
        r,
        col if isinstance(col, s.Paint) else paint(col, a, sw, blur),
    )


def clip(x, y, w, h, r):
    c.clipRRect(s.RRect.MakeRectXY(R(x, y, w, h), r, r), True)


def circ(x, y, r, col, a=1, sw=0):
    if r > 0:
        c.drawCircle(x, y, r, paint(col, a, sw) if isinstance(col, int) else col)


def line(x, y, X, U, col, w, a=1):
    c.drawLine(x, y, X, U, paint(col, a, w))


def begin(x=0, y=0, z=1, rot=0):
    c.save()
    c.translate(x, y)
    c.rotate(rot)
    c.scale(z, z)


def end():
    c.restore()


def fill(col):
    c.drawRect(R(-10, -10, W + 20, H + 20), paint(col))


def back(col):
    fill(col)


def wave(y, col, flip=1, mag=1):
    h = mag * 170
    off = sin(t * 1.73) * 120
    path = (
        P()
        .moveTo(-40, y - h * 0.64)
        .cubicTo(300 + off, y + h * 1.55, 740 + off, y - h * 1.6, 1120, y + h * 0.22)
        .lineTo(1120, y + flip * 2400)
        .lineTo(-40, y + flip * 2400)
        .close()
    )
    c.drawPath(path, paint(col))


def orbit(x, y, r, col, w, alpha=1, ang=0):
    begin(x, y, 1, ang)
    c.drawOval(R(-r, -r * 0.8, 2 * r, 1.6 * r), paint(col, alpha, w))
    end()


@cache(None)
def face(w):
    dest = out / ("inter%d.ttf" % w)
    if not dest.exists():
        f = TTFont(
            root
            / "node_modules/@fontsource-variable/inter/files/inter-latin-wght-normal.woff2"
        )
        f = instantiateVariableFont(f, {"wght": w})
        f.flavor = None
        f.save(dest)
    return s.Typeface.MakeFromFile(str(dest))


@cache(256)
def shape(txt, sz, wt, track):
    font = s.Font(face(wt), sz)
    font.setSubpixel(True)
    font.setLinearMetrics(True)
    font.setHinting(s.FontHinting.kNone)
    widths = font.getWidths(font.textToGlyphs(txt))
    x = 0
    path = P()
    for glyph, width in zip(font.textToGlyphs(txt), widths):
        gp = font.getPath(glyph)
        if gp:
            path.addPath(gp, x, 0)
        x += width + track * sz
    return path, x - track * sz


def text(txt, x, y, sz, col=K, wt=720, align=0.5, maxw=948, track=-0.058, a=1, z=1):
    if z <= 0 or a <= 0:
        return
    path, w = shape(txt, sz, wt, track)
    begin(x, y, min(1, maxw / max(1, w)) * z)
    c.translate(-w * align, sz * 0.35)
    c.drawPath(path, paint(col, a))
    end()


def title(txt, y, sz, start, col=K, x=540, wt=750, maxw=940):
    v = fast(start, 0.51)
    if v <= 0:
        return
    begin(x, y)
    c.clipRect(R(-550, -sz * 0.75, 1100, sz * 1.48))
    text(txt, 0, (1 - v) * sz * 1.28, sz, col, wt, maxw=maxw, z=0.94 + 0.06 * v)
    end()


def mark(x, y, size, col=K):
    begin(x, y, size / 50, 12 * sin(t * 2))
    p = (
        P()
        .moveTo(0, -50)
        .cubicTo(5, -9, 9, -5, 43, 0)
        .cubicTo(9, 5, 5, 9, 0, 50)
        .cubicTo(-5, 9, -9, 5, -43, 0)
        .cubicTo(-9, -5, -5, -9, 0, -50)
    )
    c.drawPath(p, paint(col))
    end()


@cache(None)
def asset(name):
    im = (
        s.Image.open(str(out / "screens" / (name + ".png")))
        if "/" not in name
        else s.Image.open(str(root / name))
    )
    return im.makeRasterImage()


def picture(name, x, y, w, h, src=None, a=1):
    im = asset(name)
    rr = R(*src) if src else R(0, 0, im.width(), im.height())
    c.drawImageRect(im, rr, R(x, y, w, h), sample, paint(WHT, a))


def car(x, y, width, ang=0):
    if width <= 0:
        return
    begin(x, y, width / 432, ang)
    c.translate(-290, -197)
    c.drawOval(R(80, 242, 410, 59), paint(B, 0.38, 0, 13))
    path = (
        P()
        .moveTo(75, 178)
        .lineTo(80, 156)
        .lineTo(83, 143)
        .lineTo(96, 134)
        .cubicTo(118, 104, 148, 84, 179, 81)
        .cubicTo(226, 80, 289, 83, 340, 116)
        .lineTo(378, 136)
        .cubicTo(423, 144, 467, 153, 484, 175)
        .lineTo(497, 210)
        .lineTo(504, 215)
        .quadTo(509, 241, 501, 266)
        .quadTo(497, 287, 400, 297)
        .lineTo(287, 296)
        .quadTo(277, 319, 235, 314)
        .quadTo(211, 313, 204, 257)
        .lineTo(116, 231)
        .quadTo(112, 249, 83, 244)
        .quadTo(72, 240, 75, 178)
        .close()
    )
    c.clipPath(path, True)
    picture("public/catalogo/4529-1.webp", 0, 0, 539, 325)
    # Hide plate on the enlarged hero silhouette.
    c.drawPath(
        P().moveTo(468, 239).lineTo(496, 234).lineTo(496, 258).lineTo(470, 265).close(),
        paint(0xFF201F21),
    )
    end()


def pulse(x, y, start):
    u = unit(start - 0.09, start + 0.37)
    if 0 < u < 1:
        circ(x, y, 9 + 33 * u, Y, (1 - u) ** 1.3, 2.5)
        circ(x, y, 14 - 7 * u, B, 0.25 * (1 - u))
        circ(x, y, 10 - 3 * u, Y, 0.88 * (1 - u))


def screen(name, dx=0):
    picture(name, dx, 0, 390, 794)
    if name == "dash2" and 32.1 <= t < 33.39:
        for i, (x, h) in enumerate(
            zip([80, 130, 181, 232, 282, 332], [44, 76, 54, 98, 87, 130])
        ):
            v = fast(32.21 + i * 0.086, 0.53)
            if v < 1:
                block(x - 16, 390 - h - 20, 32, h + 20, 0, WHT)
                if v > 0:
                    block(
                        x - 14.5,
                        390 - h * v,
                        29,
                        h * v,
                        3,
                        grad(x, 390 - h, x, 390, [Y, 0xFFE6AB13]),
                    )
                    picture(
                        name,
                        x - 15,
                        390 - h * v - 20,
                        30,
                        19,
                        (3 * (x - 15), 3 * (390 - h - 20), 90, 57),
                        a=v,
                    )


@cache(None)
def hardware():
    global c
    old = c
    canvas = s.Surface(1080, 2100)
    c = canvas.getCanvas()
    c.scale(2, 2)
    c.translate(270, 525)
    block(-203, -420, 429, 891, 72, 0xFF160F04, 0.24, blur=23)
    block(-202, -430, 412, 890, 65, 0xFF160F04, 0.15, blur=8)
    c = old
    return canvas.makeImageSnapshot()


def phone(name, x, y, w, tilt=0, yaw=0, pitch=0, gesture=None, change=None, glint=0):
    if w < 8:
        return
    begin(x, y, w / 420, tilt)
    yaw = radians(yaw)
    pitch = radians(pitch)
    # A 3-D projection of the bevels, back, side keys, glass and screen.
    src = [(-210, -445), (210, -445), (210, 445), (-210, 445)]

    def plane(depth):
        dst = []
        for a, b in src:
            xx = a * cos(yaw) + depth * sin(yaw)
            zz = -a * sin(yaw) + depth * cos(yaw)
            yy = b * cos(pitch) - zz * sin(pitch)
            f = 1490 / (1490 - zz * cos(pitch) - b * sin(pitch))
            dst.append((xx * f, yy * f))
        m = s.Matrix()
        m.setPolyToPoly(src, dst)
        c.save()
        c.concat(m)

    c.drawImageRect(hardware(), R(-270, -525, 540, 1050), sample)
    for z in [-29, -17, -5]:
        plane(z)
        block(
            -210,
            -445,
            420,
            890,
            61,
            0xFF595858 if z == -29 else 0xFF878581 if z == -17 else 0xFF393737,
        )
        if z == -17:
            for bx, by, bh in [
                (-215, -278, 36),
                (-215, -199, 66),
                (-215, -119, 66),
                (202, -168, 95),
            ]:
                block(bx, by, 13, bh, 4, grad(bx, by, bx + 13, by, [K, 0xFFABA89E, K]))
        end()
    plane(0)
    block(-210, -445, 420, 890, 61, 0xFF1A1A1A)
    rim = grad(
        -199,
        -435,
        204,
        440,
        [
            0xFF6F6F6C,
            0xFFFAF9ED,
            0xFF474646,
            0xFFE5E2D9,
            0xFF646565,
            0xFFEBE8E0,
            0xFF373636,
        ],
    )
    rim.setStyle(s.Paint.kStroke_Style)
    rim.setStrokeWidth(3.1)
    block(-208.5, -443.5, 417, 887, 60, rim)
    block(-205, -440, 410, 880, 57, B)
    block(-203.5, -438.5, 407, 877, 56, 0xFF333337, 1, 0.85)
    c.save()
    clip(-195, -430, 390, 860, 49)
    dark = name in [
        "home",
        "home2",
        "saved",
        "stock",
        "received",
        "sell",
        "dash",
        "dash2",
        "period",
        "money",
        "chart",
        "detail",
        "firstdetail",
        "featured",
    ]
    top = 0xFF141416 if dark else WHT
    ink = WHT if dark else K
    block(-196, -431, 392, 864, 0, top)
    begin(-195, -391)
    if change and t < change[1] + change[2]:
        prev, start, dur, direction = change
        u = ramp(start, start + dur)
        c.save()
        c.clipRect(R(0, 0, 390, 794))
        if direction == "up":
            screen(prev)
            begin(0, (1 - u) * 795)
            screen(name)
            end()
        elif direction == "mix":
            screen(prev)
            picture(name, 0, 0, 390, 794, a=u)
        else:
            screen(prev, -390 * u)
            screen(name, 390 * (1 - u))
        end()
    else:
        screen(name)
    if name == "detail" and t >= 12.57:
        block(29, 514, 274, 68, 12, WHT, fast(12.57, 0.13))
    if gesture:
        for g in gesture:
            pulse(*g)
    end()
    block(
        -195,
        402.6,
        390,
        32,
        0,
        top if name in ["detail", "firstdetail", "liked", "listing"] else WHT,
    )
    block(-62, 418, 124, 4.6, 2.3, ink if name in ["detail", "firstdetail"] else K)
    text("9:41", -129, -408, 15, ink, 670, track=-0.036)
    block(-55, -421, 110, 29.5, 16, 0xFF000000)
    circ(39, -406, 5.1, 0xFF13131A)
    circ(39, -406, 2.8, 0xFF191F33)
    circ(40, -407, 0.95, 0xFF48536E)
    for i in range(4):
        block(99 + i * 4.6, -404 - 2.25 * i, 3.05, 3.9 + 2.25 * i, 1, ink)
    for r in [4, 7, 10]:
        c.drawArc(R(129 - r, -400 - r, 2 * r, 2 * r), 220, 100, False, paint(ink, 1, 2))
    block(143, -411, 21, 10.5, 3, ink, 0.65, 1)
    block(144.5, -409.5, 18, 7.5, 2, ink)
    block(165.5, -408, 1.5, 4, 1, ink, 0.65)
    if 0 < glint < 1:
        k = -700 + 1400 * glint
        block(
            -200,
            -440,
            400,
            880,
            0,
            grad(k - 165, -75, k + 165, 75, [0x00FFFFFF, 0x30FFFFFF, 0x00FFFFFF]),
        )
    end()
    end()
    end()


def wipe(start, x, y, col, d=0.34):
    if start < t < start + d:
        u = ramp(start, start + d)
        circ(x, y, (math.hypot(max(x, 1080 - x), max(y, 1920 - y)) + 14) * u, col)


def flat(name, x, y, w, rot=0):
    if w <= 1:
        return
    begin(x, y, w / 390, rot)
    block(-193, -383, 390, 794, 28, K, 0.21, blur=13)
    clip(-195, -397, 390, 794, 27)
    picture(name, -195, -397, 390, 794)
    end()


def badge(x, y, z):
    if z <= 0:
        return
    begin(x, y, z)
    circ(0, 7, 68, B, 0.16)
    circ(0, 0, 68, Y)
    circ(0, 0, 54, K, 1, 5)
    line(-24, 1, -6, 19, K, 10)
    line(-6, 19, 25, -16, K, 10)
    end()


def rotor(x, y, size, spin):
    begin(x, y, size / 500)
    circ(0, 14, 241, B, 0.11)
    circ(0, 0, 243, grad(-160, -180, 160, 210, [0xFF202126, 0xFF65676B, 0xFF0D0E12]))
    begin(0, 0, 1, spin)
    circ(
        0,
        0,
        232,
        grad(
            -140,
            -190,
            176,
            187,
            [0xFF999BA2, 0xFFEFEEEB, 0xFF909297, 0xFFF8F8F9, 0xFF949598],
        ),
    )
    for r in range(132, 229, 6):
        circ(0, 0, r, K, 0.13, 1)
    for j in range(18):
        begin(0, 0, 1, j * 20)
        for i in range(4):
            circ(148 + 21 * i, 3 * i * i - 8, 5.6, D)
        c.drawArc(R(25, -105, 441, 215), 207, 15, False, paint(K, 0.26, 2))
        end()
    circ(0, 0, 119, grad(-80, -86, 74, 100, [0xFF111316, 0xFF47474B, 0xFF0C0D10]))
    circ(0, 0, 101, 0xFF666568, 1, 2)
    circ(0, 0, 52, 0xFF0D0D11)
    circ(0, 0, 48, 0xFF999999, 1, 3)
    for j in range(5):
        begin(0, 0, 1, j * 72)
        circ(0, -78, 14, 0xFFA0A0A0)
        circ(0, -77, 12, 0xFF0D0D11)
        end()
    end()
    begin(0, 0, 1, -26)
    cal = (
        P()
        .moveTo(118, -96)
        .quadTo(119, -148, 158, -150)
        .lineTo(203, -150)
        .quadTo(238, -152, 247, -114)
        .quadTo(286, 0, 248, 114)
        .quadTo(235, 151, 211, 148)
        .lineTo(160, 149)
        .quadTo(119, 149, 118, 86)
        .close()
    )
    c.drawPath(cal, paint(K, 0.32, blur=12))
    c.drawPath(cal, grad(122, -122, 266, 63, [0xFFCD7507, Y, 0xFFFFE372, 0xFFEC9E06]))
    block(158, -107, 69, 214, 28, 0xFFA6600C, 0.37)
    block(
        161,
        -107,
        63,
        209,
        28,
        grad(162, -49, 233, -47, [0xFFED9D00, 0xFFFFD340, 0xFFFFDE7A]),
    )
    for i in [-1, 1]:
        circ(191, 76 * i, 12, K)
        circ(191, 76 * i, 9, 0xFF696667)
    end()
    end()


def payment_icon(index):
    # Icons follow the four movements linked to the same sale.
    circ(0, 0, 58, Y)
    if index == 0:
        block(-36, -22, 72, 44, 7, K, 1, 5)
        circ(0, 0, 11, K, 1, 5)
        for side in (-1, 1):
            circ(24 * side, 0, 2.9, K)
    elif index == 1:
        block(-36, -22, 72, 44, 6, K, 1, 5)
        line(-23, -8, -1, -8, K, 4)
        line(-23, 7, -12, 7, K, 4)
        line(0, 4, 8, 11, K, 5)
        line(8, 11, 24, -7, K, 5)
    elif index == 2:
        block(-29, -25, 58, 54, 7, K, 1, 5)
        line(-28, -9, 28, -9, K, 4)
        for x in [-15, 15]:
            line(x, -32, x, -18, K, 5)
        for x in [-15, 0, 15]:
            for y in [3, 16]:
                circ(x, y, 3, K)
    else:
        block(-34, -7, 68, 30, 8, K, 1, 5)
        for side in (-1, 1):
            line(29 * side, -7, 19 * side, -26, K, 5)
            line(16 * side, 7, 23 * side, 7, K, 5)
            line(24 * side, 23, 24 * side, 29, K, 7)
        line(-19, -26, 19, -26, K, 5)


def payment_paths():
    back(K)
    orbit(1190, -362, 664, Y, 115, 1, 21)
    orbit(-120, 2110, 650, Y, 132, 1, -18)
    title("Una venta.", 333, 131, 20, WHT)
    title("Varios pagos.", 476, 134, 20.12, Y)
    for i, (at, method, place) in enumerate(
        [
            (20.53, "Efectivo", "Caja"),
            (21.19, "Cheque", "Cartera"),
            (21.89, "Cuotas", "Por cobrar"),
            (22.64, "Usado", "Stock"),
        ]
    ):
        if t <= at:
            continue
        v = fast(at, 0.38)
        h = fast(at + 0.14, 0.39)
        begin(
            540 + (1 - v) * 790,
            761 + i * 218 - 19 * unit(20, 24),
            0.97 + 0.03 * v,
            -4 * (1 - v),
        )
        block(-452, -94, 904, 188, 49, WHT)
        begin(-358, 0, pop(at, 0.38, 0.68))
        payment_icon(i)
        end()
        text(method, -270, 0, 67, K, 710, 0, maxw=244)
        if h > 0:
            line(5, 0, 5 + 85 * h, 0, K, 6, h)
            line(5 + 85 * h, 0, 5 + 85 * h - 19, -19, K, 6, h)
            line(5 + 85 * h, 0, 5 + 85 * h - 19, 19, K, 6, h)
            text(place, 391, 0, 62, K, 615, 1, maxw=253, a=h)
        end()
    text(
        "Operación de ejemplo",
        540,
        1570,
        40,
        WHT,
        520,
        track=-0.025,
        a=fast(20.6) * 0.76,
    )
    wipe(23.53, 178, 1398, Y, 0.33)


def heading(top, bot, a, opposite=False):
    title(top, 238, 112, a, WHT if opposite else K)
    title(bot, 353, 117, a + 0.12, Y if opposite else K)


def stage():
    if t < 0.47:
        back(Y)
        text("¿Sabés", 540, 935, 242, K, 770, z=1.34 - 0.35 * fast(-0.01, 0.38))
    elif t < 1.18:
        back(WHT)
        begin(540, 925, 1.21 - 0.24 * fast(0.47, 0.55))
        text("cuánto", 0, -99, 224)
        title("te cuesta", 107, 206, 0.59, x=0)
        end()
    elif t < 2.89:
        back(Y)
        u = fast(1.19, 0.53)
        v = fast(1.69, 0.46)
        begin(540, 925 - 45 * unit(1.2, 2.9), 1.28 - 0.3 * u - 0.07 * unit(1.4, 2.85))
        text("realmente", 0, -96 * v, 173, K, 750)
        title("cada auto?", 90, 177, 1.62, x=0)
        end()
        if t > 2.04:
            path = P().moveTo(206, 1133).quadTo(403, 1079, 864, 1096)
            c.save()
            c.clipRect(R(170, 1060, 735 * fast(2.04, 0.48), 160))
            c.drawPath(path, paint(K, 1, 15))
            end()
        wipe(2.58, 538, 1745, WHT, 0.31)
    elif t < 5.15:
        back(WHT)
        u = fast(2.89, 0.76)
        v = pop(3.27, 0.7, 0.82)
        wave(2040 - u * 914, Y, 1, 1.55)
        title("Chevrolet", 229, 110, 2.91)
        title("Sonic.", 358, 158, 3.05)
        phone(
            "file",
            520 + 36 * unit(3, 5),
            2610 - 1320 * u - 50 * unit(3, 5),
            718 + 34 * unit(3, 5),
            -10 + 7 * unit(3, 5),
            28 - 38 * unit(3, 5),
            -5,
            glint=unit(3.27, 4.43),
        )
        mark(114, 759, 45 * v)
        mark(967, 997, 35 * v)
        car(
            -535 + 1078 * v + 24 * unit(3.75, 5.1),
            1174 - 28 * sin(3 * t),
            905 * v,
            -4 + 2 * v,
        )
        wipe(4.82, 1070, 1700, Y, 0.33)
    elif t < 8.94:
        back(Y)
        wave(685 - 90 * unit(5.15, 8.9), WHT)
        u = fast(5.15, 0.55)
        q = ramp(5.75, 6.34)
        z = ramp(7.02, 7.53)
        r = ramp(8.01, 8.43)
        title("Lo cargás una vez.", 245 - 380 * z, 98, 5.15)

        name = "stock"
        change = None
        if t > 5.88:
            name = "new"
            change = ("stock", 5.88, 0.26, "up")
        if t > 6.37:
            name = "filled"
            change = ("new", 6.37, 0.07, "mix")
        if t > 7.04:
            name = "state"
            change = ("filled", 7.04, 0.25, "up")
        if t > 7.85:
            name = "cost"
            change = ("state", 7.85, 0.22, "up")
        if t > 8.53:
            name = "saved"
            change = ("cost", 8.53, 0.12, "slide")
        phone(
            name,
            540 + 620 * (1 - u),
            1210 + 70 * (1 - u) + 92 * q + 19 * z - 191 * r + 124 * ramp(8.51, 8.79),
            752 + 93 * q - 34 * z - 42 * r,
            4 - 6 * q + 3 * z,
            24 - 34 * u + 11 * q,
            2,
            [(195, 290, 5.87), (188, 739, 8.43)],
            change,
        )
        title("Foto y precio.", 245 - 40 * r, 107, 7.23)
        if 7.27 < t < 8.22:
            begin(540, 1400 - 142 * z, pop(7.27, 0.34, 0.47) * (1 - ramp(7.96, 8.22)))
            block(-400, -97, 800, 194, 49, B, 0.26, blur=21)
            block(-400, -97, 800, 194, 49, K)
            text("Precio", -340, 0, 63, WHT, 600, 0)
            text("$ 15.000.000", 340, 0, 76, Y, 730, 1)
            end()
        if t > 8.52:
            badge(847, 534, pop(8.52, 0.34))
        wipe(8.62, 832, 540, WHT, 0.32)
    elif t < 11.04:
        back(WHT)
        wave(1080 + sin(4 * t) * 65, Y, 1, 1.8)
        heading("Ya está en", "tu portal.", 8.95)
        u = fast(8.94, 0.64)
        v = pop(9.66, 0.68, 0.58)
        w = unit(9.23, 11.04)
        x = 540
        for sign, n in [(-1, "home"), (1, "home2")]:
            if v > 0:
                flat(
                    n,
                    x + sign * v * (393 + 45 * w),
                    2480 - 1120 * u,
                    490 * v,
                    v * sign * (14 - 3 * w),
                )
        phone(
            "home" if t < 9.69 else "firstdetail",
            540,
            2370 - 1175 * u - 38 * w,
            660 - 56 * v,
            -2 + 3 * w,
            21 - 28 * u + 9 * w,
            1,
            change=("home", 9.69, 0.28, "up") if t >= 9.69 else None,
            glint=unit(9, 10.37),
        )
        wipe(10.75, 0, 1920, K, 0.29)
    elif t < 14:
        back(K)
        orbit(1455, 1154 + 60 * sin(4 * t), 920, Y, 174, 1, -23)
        title("¿Te interesa?", 234 - 410 * ramp(11.94, 12.45), 115, 11.04, WHT)
        u = fast(11.04, 0.53)
        z = ramp(12.1, 12.73)
        name = "listing" if t < 11.75 else "liked" if t < 12.16 else "detail"
        phone(
            name,
            540 - 180 * (1 - u),
            1256 + 520 * (1 - u) - 295 * z,
            788 + 191 * z,
            -6 + 7 * u + 2 * sin(t * 3),
            -19 + 32 * unit(11, 14),
            -3 + 5 * z,
            [(337, 190, 11.71), (195, 352, 12.13)],
            ("liked", 12.16, 0.3, "up") if name == "detail" else None,
        )
        if t > 12.57:
            begin(
                412 + 128 * fast(12.57, 0.41),
                1321 + 13 * fast(12.57, 0.41),
                0.575 + 0.425 * pop(12.57, 0.42, 0.58),
                2 * (1 - fast(12.57, 0.37)),
            )
            block(-422, -92, 844, 184, 92, B, 0.24, blur=20)
            clip(-422, -92, 844, 184, 92)
            picture("detail", -422, -92, 844, 184, (104, 1570, 628, 137))
            pulse(196, 0, 13.34)
            end()
        wipe(13.64, 737, 1395, WHT, 0.36)
    elif t < 16:
        back(WHT)
        u = fast(14, 0.58)
        orbit(-722 + 550 * u, 1680, 900, Y, 160, 1, -32)
        title("¿Le cambiaste", 482, 132, 14)
        title("los frenos?", 633, 159, 14.14)
        rotor(
            1534 - u * 978,
            1205 - 48 * unit(14, 16),
            646 * pop(14.14, 0.65, 0.51),
            430 * u + 65 * t,
        )
        mark(174, 962, 39 * u)
        mark(903, 1392, 56 * u)
        wipe(15.65, 555, 1170, Y, 0.35)
    elif t < 18.48:
        back(Y)
        title("Sumás el arreglo.", 234 - 454 * ramp(17.19, 17.73), 104, 16)
        wave(1130, WHT, 1, 2)
        u = fast(16, 0.61)
        z = ramp(16.98, 17.54)
        v = ramp(17.5, 18.01)
        name = "work0" if t < 17.15 else "work" if t < 17.63 else "worksave"
        phone(
            name,
            540 - 100 * (1 - u),
            1230 + 1190 * (1 - u) - 301 * v,
            772 + 44 * z,
            -6 + 8 * u - 3 * z,
            -20 + 27 * u - 10 * z,
            2,
            [(189, 760, 18.05)],
            ("work", 17.63, 0.17, "up") if t > 17.63 else None,
        )
        if 17.03 < t < 18.24:
            begin(
                540, 1520 - 267 * v, pop(17.03, 0.33, 0.74) * (1 - ramp(17.99, 18.23))
            )
            block(-391, -134, 782, 268, 51, K, 0.25, blur=21)
            block(-391, -134, 782, 268, 51, K)
            text("Frenos", -334, -58, 51, WHT, 590, 0)
            text("$ 500.000", 334, -58, 57, WHT, 650, 1)
            text("Costo total", -334, 48, 55, Y, 670, 0)
            text("$ 12.500.000", 334, 48, 61, Y, 730, 1)
            end()
        wipe(18.13, 530, 1590, WHT, 0.35)
    elif t < 20:
        back(WHT)
        wave(887, Y, 1, 1.85)
        heading("¿Cómo te", "pagaron?", 18.48)
        u = fast(18.48, 0.49)
        phone(
            "sale",
            540 + 590 * (1 - u),
            1250 + 367 * (1 - u),
            726 + 25 * unit(18.5, 20),
            -7 + 9 * u,
            25 - 28 * u,
            1,
            [(200, 645, 19.66)],
        )
        wipe(19.67, 535, 1659, K, 0.33)
    elif t < 23.86:
        payment_paths()
    elif t < 25.46:
        back(Y)
        wave(1010, WHT, 1, 1.5)
        title("Confirmás la venta.", 232, 108, 23.86)
        u = fast(23.86, 0.45)
        zoom = ramp(24.47, 24.93)
        phone(
            "confirm",
            540 - 150 * (1 - u),
            1199 + 1010 * (1 - u) - 45 * zoom,
            740 + 8 * zoom,
            6 - 7 * u + zoom,
            19 - 23 * u + 4 * zoom,
            1,
            [(232, 680, 24.92)],
        )
        badge(680, 1657, pop(24.94, 0.24, 0.75))
        wipe(25.12, 680, 1657, K, 0.34)
    elif t < 27.40:
        back(K)
        wave(1150 + sin(t * 4) * 45, Y, 1, 1.75)
        heading("El usado", "entra al stock.", 25.46, True)
        u = fast(25.46, 0.55)
        phone(
            "received",
            540 - 640 * (1 - u),
            1226 + 220 * (1 - u) - 36 * unit(25.46, 27.4),
            671,
            -7 + 10 * u - 3 * unit(25.5, 27.4),
            -22 + 29 * u,
            1,
        )
        if t > 25.92:
            z = pop(25.92, 0.45, 0.6)
            begin(540, 1598 + 42 * (1 - z), z)
            block(-456, -131, 912, 262, 48, K, 0.30, blur=22)
            clip(-456, -131, 912, 262, 48)
            picture("received", -456, -131, 912, 262, (110, 1843, 946, 272))
            end()
            badge(925, 1506, 0.83 * pop(26.17, 0.4))
        wipe(27.06, 937, 1518, WHT, 0.34)
    elif t < 29.51:
        back(WHT)
        wave(897, Y, 1, 1.6)
        heading("Y el cheque,", "en cartera.", 27.40)
        u = fast(27.4, 0.62)
        phone(
            "chequedetail",
            540 + 620 * (1 - u),
            1278 + 355 * (1 - u),
            741 + 25 * unit(27.4, 29.5),
            7 - 10 * u + 4 * unit(27.4, 29.51),
            24 - 32 * u,
            1,
        )
        if t > 27.92:
            z = pop(27.92, 0.42, 0.55)
            begin(540, 1495 + 78 * (1 - z), z)
            block(-452, -136, 904, 272, 53, K, 0.26, blur=20)
            block(-452, -136, 904, 272, 53, K)
            text("Vence el 05/01/2027", -383, -52, 55, WHT, 675, 0)
            text("En cartera", -383, 47, 82, Y, 745, 0)
            badge(326, 0, 1)
            end()
        wipe(29.16, 121, 211, WHT, 0.35)
    elif t < 32.1:
        back(WHT)
        wave(941, Y, 1, 1.7)
        heading("Todo en", "una ficha.", 29.51)
        u = fast(29.53, 0.62)
        phone(
            "file",
            540,
            2318 - 1011 * u - 17 * unit(29.8, 32),
            753 + 24 * unit(29.75, 32),
            -4 + 6 * u,
            -27 + 31 * u,
            -3,
        )
        # Pull the linked sale and workshop rows out of the actual record.
        if t > 29.82:
            v = pop(29.82, 0.53, 0.53)
            begin(540, 1359 + 43 * (1 - v), v)
            block(-467, -311, 934, 622, 58, K, 0.32, blur=26)
            clip(-467, -311, 934, 622, 58)
            picture("trace", -467, -311, 934, 622, (10, 1572, 1150, 766))
            end()
        if t > 30.17:
            block(115, 1261, 853 * fast(30.17, 0.36), 5, 2, Y)
            block(115, 1454, 853 * fast(30.51, 0.36), 5, 2, Y)
        wipe(31.75, 1030, 1320, K, 0.35)
    elif t < 35.91:
        back(K)
        wave(1150 + 75 * sin(t * 3.4), Y, 1, 1.9)
        u = fast(32.1, 0.58)
        v = ramp(33.38, 34.02)
        q = fast(34.15, 0.6)
        title("Stock, ventas", 222, 112, 32.1, WHT)
        title("y gastos.", 342, 122, 32.41, Y)
        if q:
            flat("money", 540 - 397 * q, 1305, 465 * q, -14 * q)
            flat("dash2", 540 + 397 * q, 1305, 465 * q, 14 * q)
        phone(
            "dash2" if not v else "chart",
            540,
            1285 + (1 - u) * 1120 - 151 * q,
            753 - 161 * q,
            -4 + 5 * u - 3 * v + 4 * q,
            -17 + 24 * u - 15 * v + 10 * q,
            1,
            change=("dash2", 33.38, 0.34, "slide") if v else None,
            glint=unit(34, 35.31),
        )
        wipe(35.51, 530, 1077, G, 0.4)
    else:
        back(G)
        v = fast(35.91, 0.66)
        orbit(1142, 136 + 45 * sin(t * 2), 617, 0xFFFFDF87, 119, 0.59, 30)
        orbit(-119, 1836 + 60 * sin(t * 2), 606, 0xFFFFDF87, 125, 0.59, -30)
        begin(540, 900 - 65 * v, pop(35.91, 0.68, 0.45))
        picture("public/brand.png", -421, -140, 842, 280, (257, 528, 709, 236))
        end()
        title("Tu concesionaria,", 1101, 68, 36.31, K, wt=565)
        title("en tu celular.", 1183, 78, 36.46, K, wt=745)
        reveal = fast(36.87, 0.76)
        begin(540, 1436 + 32 * (1 - reveal), 0.94 + 0.06 * reveal)
        picture("studio/promo/dynamo.png", -165, -31.46, 330, 62.92, a=reveal)
        end()


def frame(sec, scale=1):
    global c, t
    t = sec
    surface = s.Surface(round(W * scale), round(H * scale))
    c = surface.getCanvas()
    c.scale(scale, scale)
    stage()
    return surface.makeImageSnapshot()


def sheet(seconds, n=5, w=228, path="review"):
    h = round(w * H / W)
    srf = s.Surface((w + 4) * n, (h + 4) * math.ceil(len(seconds) / n))
    b = srf.getCanvas()
    b.clear(0xFF6F6F72)
    for j, i in enumerate(seconds):
        img = frame(i, 0.5)
        b.drawImageRect(img, R(j % n * (w + 4), j // n * (h + 4), w, h), sample)
    srf.makeImageSnapshot().save(str(out / (path + ".jpg")), s.kJPEG, 95)


if __name__ == "__main__":
    if "sample" in sys.argv:
        sheet(
            [
                0.33,
                0.89,
                2.31,
                4.15,
                5.7,
                6.86,
                7.65,
                8.35,
                9.9,
                11.67,
                13.21,
                15.34,
                16.89,
                17.67,
                21.41,
            ]
        )
        sheet(
            [
                22.38,
                23.04,
                23.87,
                24.77,
                26.3,
                27.9,
                30.69,
                32.97,
                33.98,
                34.9,
                36.97,
                38.7,
            ],
            4,
            258,
            "review2",
        )
