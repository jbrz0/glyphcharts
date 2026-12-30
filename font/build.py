"""
Builds Glyphcharts Mono: the Latin of JetBrains Mono (SIL OFL) on a cell of
exactly 600 x 1200 units, plus braille, blocks, shades, box drawing, arrows and
a few marks redrawn to that cell. Everything a chart is made of tiles without
seams at `line-height: 1.2`.

    python3 -m venv .venv && .venv/bin/pip install fonttools brotli
    .venv/bin/python font/build.py path/to/JetBrainsMono-Variable.(ttf|woff2)

Writes font/glyphcharts-mono-400.woff2 and -700.woff2. The box drawing table is
read from the Unicode names, so the same rules give src/core/box-table.ts.
"""

import math
import sys
import unicodedata
from pathlib import Path

from fontTools import subset
from fontTools.pens.ttGlyphPen import TTGlyphPen
from fontTools.ttLib import TTFont
from fontTools.varLib import instancer

HERE = Path(__file__).parent
W, TOP, BOTTOM = 600, 960, -240
H = TOP - BOTTOM
CX, CY = W / 2, (TOP + BOTTOM) / 2
# Browsers round the baseline to a whole pixel, which can leave a hairline
# between two rows of blocks. Ink that reaches an edge goes a touch past it
BLEED = 45
FAMILY = "Glyphcharts Mono"

LATIN = (
    list(range(0x20, 0x7F))
    + list(range(0xA1, 0x100))
    + [0x2018, 0x2019, 0x201C, 0x201D, 0x2022, 0x2026, 0x2212, 0x20AC, 0x2032, 0x2033]
)

WEIGHTS = {"SINGLE": 1, "LIGHT": 1, "HEAVY": 2, "DOUBLE": 3}
SIDES = {
    "UP": "u",
    "RIGHT": "r",
    "DOWN": "d",
    "LEFT": "l",
    "HORIZONTAL": "rl",
    "VERTICAL": "ud",
}


def box_arms(code):
    """{side: weight} for a box drawing character, or None for dashes, arcs and diagonals."""
    words = unicodedata.name(chr(code)).replace("BOX DRAWINGS ", "").replace("-", " ").split()
    if {"DASH", "ARC", "DIAGONAL"} & set(words):
        return None
    arms, waiting, weight = {}, [], None
    leads = words[0] in WEIGHTS
    for word in words:
        if word in WEIGHTS:
            weight = WEIGHTS[word]
            if not leads:
                for side in waiting:
                    arms[side] = weight
                waiting = []
        elif word in SIDES:
            for side in SIDES[word]:
                if leads:
                    arms[side] = weight
                else:
                    waiting.append(side)
    return arms


class Draw:
    """Contours in font units, all clockwise so that overlaps stay filled."""

    def __init__(self, bleed=0):
        self.pen = TTGlyphPen(None)
        self.bleed = bleed

    def poly(self, pts):
        pts = [(x, y + self.bleed * ((y >= TOP) - (y <= BOTTOM))) for x, y in pts]
        area = sum(a[0] * b[1] - b[0] * a[1] for a, b in zip(pts, pts[1:] + pts[:1]))
        pts = [(round(x), round(y)) for x, y in (pts if area < 0 else pts[::-1])]
        self.pen.moveTo(pts[0])
        for p in pts[1:]:
            self.pen.lineTo(p)
        self.pen.closePath()

    def rect(self, x0, y0, x1, y1):
        self.poly([(x0, y0), (x0, y1), (x1, y1), (x1, y0)])

    def circle(self, cx, cy, r, hole=False):
        n = 8
        k = r / math.cos(math.pi / n)
        pts = []
        for i in range(n):
            a = -2 * math.pi * i / n
            pts.append((k * math.cos(a + math.pi / n), k * math.sin(a + math.pi / n)))
            pts.append((r * math.cos(a), r * math.sin(a)))
        if hole:
            pts = pts[::-1]
        pts = [(round(cx + x), round(cy + y)) for x, y in pts]
        # Even entries are off-curve, odd ones on-curve (swapped when reversed)
        off = [p for i, p in enumerate(pts) if (i % 2 == 0) != hole]
        on = [p for i, p in enumerate(pts) if (i % 2 == 1) != hole]
        self.pen.moveTo(on[-1])
        order = list(zip(off, on)) if not hole else list(zip(off, on))
        for o, p in order:
            self.pen.qCurveTo(o, p)
        self.pen.closePath()

    def stroke(self, pts, width):
        """A polyline with mitred joins and square cut ends."""
        left, right = [], []
        for i, p in enumerate(pts):
            a = pts[max(0, i - 1)]
            b = pts[min(len(pts) - 1, i + 1)]
            d1 = _unit(a, p) if i else _unit(p, b)
            d2 = _unit(p, b) if i < len(pts) - 1 else d1
            nx, ny = -(d1[1] + d2[1]), d1[0] + d2[0]
            n = math.hypot(nx, ny)
            nx, ny = nx / n, ny / n
            cos = nx * -d1[1] + ny * d1[0]
            w = width / 2 / max(0.3, cos)
            left.append((p[0] + nx * w, p[1] + ny * w))
            right.append((p[0] - nx * w, p[1] - ny * w))
        self.poly(left + right[::-1])

    def glyph(self):
        return self.pen.glyph()


def _unit(a, b):
    d = math.hypot(b[0] - a[0], b[1] - a[1]) or 1
    return ((b[0] - a[0]) / d, (b[1] - a[1]) / d)


def arc(cx, cy, r, a0, a1, n=14):
    return [
        (cx + r * math.cos(math.radians(a0 + (a1 - a0) * i / n)),
         cy + r * math.sin(math.radians(a0 + (a1 - a0) * i / n)))
        for i in range(n + 1)
    ]


def draw_box(code, light, heavy):
    d = Draw(BLEED)
    gap = light * 1.45  # half the distance between the two lines of a double
    arms = box_arms(code)
    name = unicodedata.name(chr(code))
    if arms is None:
        weight = heavy if "HEAVY" in name else light
        if "DASH" in name:
            n = {"DOUBLE": 2, "TRIPLE": 3, "QUADRUPLE": 4}[name.split()[3]]
            for i in range(n):
                if "HORIZONTAL" in name:
                    s = W / n
                    d.rect(s * i + s * 0.2, CY - weight / 2, s * i + s * 0.8, CY + weight / 2)
                else:
                    s = H / n
                    d.rect(CX - weight / 2, BOTTOM + s * i + s * 0.2, CX + weight / 2, BOTTOM + s * i + s * 0.8)
        elif "ARC" in name:
            r = W / 2
            sx = 1 if "RIGHT" in name else -1
            sy = -1 if "DOWN" in name else 1
            cx, cy = CX + sx * r, CY + sy * r
            start = 180 if sx > 0 else 0
            end = {(1, -1): 90, (-1, -1): 90, (1, 1): 270, (-1, 1): -90}[(sx, sy)]
            pts = arc(cx, cy, r, start, end)
            d.stroke([(CX, TOP if sy > 0 else BOTTOM)] + pts, light)
        else:
            up = [(0, BOTTOM), (W, TOP)]
            down = [(0, TOP), (W, BOTTOM)]
            if "CROSS" in name or "UPPER RIGHT TO LOWER LEFT" in name:
                d.stroke(up, light * 1.1)
            if "CROSS" in name or "UPPER LEFT TO LOWER RIGHT" in name:
                d.stroke(down, light * 1.1)
        return d.glyph()

    half = {1: light / 2, 2: heavy / 2, 3: gap + light / 2}
    across = max([half[w] for s, w in arms.items() if s in "ud"], default=0)
    along = max([half[w] for s, w in arms.items() if s in "rl"], default=0)
    for side, w in arms.items():
        if w != 3:
            t = half[w]
            # Single arms stop at the near line of a double they meet
            dv = any(arms.get(s) == 3 for s in "ud")
            dh = any(arms.get(s) == 3 for s in "rl")
            if side == "r":
                d.rect(CX + (gap - light / 2 if dv and "l" not in arms else -across), CY - t, W, CY + t)
            if side == "l":
                d.rect(0, CY - t, CX - (gap - light / 2 if dv and "r" not in arms else -across), CY + t)
            if side == "u":
                d.rect(CX - t, CY + (gap - light / 2 if dh and "d" not in arms else -along), CX + t, TOP)
            if side == "d":
                d.rect(CX - t, BOTTOM, CX + t, CY - (gap - light / 2 if dh and "u" not in arms else -along))
            continue
        # Each line of a double ends on whichever line of the crossing it meets
        for sign in (1, -1):
            if side in "rl":
                toward = "u" if sign > 0 else "d"
                other = "d" if sign > 0 else "u"
                back = "l" if side == "r" else "r"
                if toward in arms:
                    inner = gap if arms[toward] == 3 else 0
                elif back in arms:
                    inner = 0
                elif other in arms:
                    inner = -gap if arms[other] == 3 else 0
                else:
                    inner = 0
                y = CY + sign * gap
                a = CX + inner - light / 2 if side == "r" else 0
                b = W if side == "r" else CX - inner + light / 2
                d.rect(a, y - light / 2, b, y + light / 2)
            else:
                toward = "r" if sign > 0 else "l"
                other = "l" if sign > 0 else "r"
                back = "d" if side == "u" else "u"
                if toward in arms:
                    inner = gap if arms[toward] == 3 else 0
                elif back in arms:
                    inner = 0
                elif other in arms:
                    inner = -gap if arms[other] == 3 else 0
                else:
                    inner = 0
                x = CX + sign * gap
                a = CY + inner - light / 2 if side == "u" else BOTTOM
                b = TOP if side == "u" else CY - inner + light / 2
                d.rect(x - light / 2, a, x + light / 2, b)
    return d.glyph()


def draw_block(code):
    # Not the dithers: dots that overlap would show up as a brighter line
    d = Draw(0 if 0x2591 <= code <= 0x2593 else BLEED)
    if code == 0x2580:
        d.rect(0, CY, W, TOP)
    elif 0x2581 <= code <= 0x2588:
        d.rect(0, BOTTOM, W, BOTTOM + H * (code - 0x2580) / 8)
    elif 0x2589 <= code <= 0x258F:
        d.rect(0, BOTTOM, W * (0x2590 - code) / 8, TOP)
    elif code == 0x2590:
        d.rect(CX, BOTTOM, W, TOP)
    elif code == 0x2594:
        d.rect(0, TOP - H / 8, W, TOP)
    elif code == 0x2595:
        d.rect(W * 7 / 8, BOTTOM, W, TOP)
    elif 0x2591 <= code <= 0x2593:
        # A four by eight dither that carries on across cells
        cols, rows = 4, 8
        s = W / cols
        for r in range(rows):
            for c in range(cols):
                quarter = r % 2 == 0 and c % 2 == (r // 2) % 2
                on = {0x2591: quarter, 0x2592: (r + c) % 2 == 0, 0x2593: not quarter}[code]
                if on:
                    d.rect(c * s, TOP - (r + 1) * s, (c + 1) * s, TOP - r * s)
    else:
        quads = {
            0x2596: "c", 0x2597: "d", 0x2598: "a", 0x2599: "acd", 0x259A: "ad",
            0x259B: "abc", 0x259C: "abd", 0x259D: "b", 0x259E: "bc", 0x259F: "bcd",
        }[code]
        for q in quads:
            x = 0 if q in "ac" else CX
            y = CY if q in "ab" else BOTTOM
            d.rect(x, y, x + CX, y + H / 2)
    return d.glyph()


def draw_mark(code, light):
    """Arrows and figures, centred on the same axis the box lines run along."""
    d = Draw()
    r = 205
    t = light * 1.15

    def tri(angle, size=230):
        pts = [
            (CX + size * math.cos(math.radians(angle + a)), CY + size * math.sin(math.radians(angle + a)))
            for a in (0, 120, 240)
        ]
        shift = size / 4
        dx, dy = -math.cos(math.radians(angle)) * shift, -math.sin(math.radians(angle)) * shift
        d.poly([(x + dx, y + dy) for x, y in pts])

    def ring(outer, inner):
        d.circle(CX, CY, outer)
        d.circle(CX, CY, inner, hole=True)

    if code in (0x2190, 0x2191, 0x2192, 0x2193, 0x2194, 0x2195, 0x2196, 0x2197, 0x2198, 0x2199):
        angles = {0x2192: [0], 0x2191: [90], 0x2190: [180], 0x2193: [270], 0x2194: [0, 180],
                  0x2195: [90, 270], 0x2197: [45], 0x2196: [135], 0x2199: [225], 0x2198: [315]}[code]
        for a in angles:
            reach = 250 if a % 180 == 0 else 330 if a % 90 == 0 else 270
            ux, uy = math.cos(math.radians(a)), math.sin(math.radians(a))
            tip = (CX + ux * reach, CY + uy * reach)
            tail = (CX - ux * reach, CY - uy * reach) if len(angles) == 1 else (CX, CY)
            d.stroke([tail, (tip[0] - ux * t * 0.7, tip[1] - uy * t * 0.7)], t)
            wing = 190
            ends = [
                (tip[0] + wing * math.cos(math.radians(a + 180 + s)), tip[1] + wing * math.sin(math.radians(a + 180 + s)))
                for s in (42, -42)
            ]
            d.stroke([ends[0], tip, ends[1]], t)
    elif code == 0x25CF:
        d.circle(CX, CY, r)
    elif code == 0x25CB:
        ring(r, r - t)
    elif code == 0x25C9:
        ring(r, r - t)
        d.circle(CX, CY, 95)
    elif code == 0x25E6:
        ring(130, 130 - t)
    elif code == 0x25C6:
        d.poly([(CX - 250, CY), (CX, CY + 250), (CX + 250, CY), (CX, CY - 250)])
    elif code == 0x25C7:
        d.stroke([(CX, CY + 215), (CX + 215, CY), (CX, CY - 215), (CX - 215, CY), (CX, CY + 215)], t)
    elif code == 0x25A0:
        d.rect(CX - 190, CY - 190, CX + 190, CY + 190)
    elif code == 0x25A1:
        e = 190 - t / 2
        for x0, y0, x1, y1 in ((-190, -190, 190, -190 + t), (-190, 190 - t, 190, 190), (-190, -190, -190 + t, 190), (190 - t, -190, 190, 190)):
            d.rect(CX + x0, CY + y0, CX + x1, CY + y1)
    elif code == 0x25AA:
        d.rect(CX - 110, CY - 110, CX + 110, CY + 110)
    elif code in (0x25B2, 0x25B6, 0x25BC, 0x25C0):
        tri({0x25B2: 90, 0x25B6: 0, 0x25BC: 270, 0x25C0: 180}[code], 260)
    elif code in (0x25B4, 0x25B8, 0x25BE, 0x25C2):
        tri({0x25B4: 90, 0x25B8: 0, 0x25BE: 270, 0x25C2: 180}[code], 185)
    elif 0x23BA <= code <= 0x23BD:
        # Scan lines: the four heights a flat line can take besides the middle
        y = TOP - H * {0x23BA: 1, 0x23BB: 5, 0x23BC: 11, 0x23BD: 15}[code] / 16
        d.rect(0, y - light / 2, W, y + light / 2)
    elif code in (0x2713, 0x2717):
        if code == 0x2713:
            d.stroke([(90, 340), (240, 180), (520, 560)], t * 1.1)
        else:
            d.stroke([(110, 170), (490, 550)], t * 1.1)
            d.stroke([(110, 550), (490, 170)], t * 1.1)
    return d.glyph()


MARKS = [
    0x23BA, 0x23BB, 0x23BC, 0x23BD,
    0x2190, 0x2191, 0x2192, 0x2193, 0x2194, 0x2195, 0x2196, 0x2197, 0x2198, 0x2199,
    0x25CF, 0x25CB, 0x25C9, 0x25E6, 0x25C6, 0x25C7, 0x25A0, 0x25A1, 0x25AA,
    0x25B2, 0x25B6, 0x25BC, 0x25C0, 0x25B4, 0x25B8, 0x25BE, 0x25C2, 0x2713, 0x2717,
]


def build(source, weight, light, heavy, dot):
    font = TTFont(source)
    font = instancer.instantiateVariableFont(font, {"wght": weight})
    options = subset.Options()
    options.layout_features = []
    options.hinting = False
    options.glyph_names = False
    options.notdef_outline = True
    options.name_IDs = [0, 1, 2, 3, 4, 5, 6, 13, 14]
    sub = subset.Subsetter(options)
    sub.populate(unicodes=LATIN)
    sub.subset(font)

    glyf, hmtx = font["glyf"], font["hmtx"]
    order = list(font.getGlyphOrder())
    cmap = dict(font.getBestCmap())

    def add(name, glyph, code=None):
        order.append(name)
        glyf.glyphs[name] = glyph
        glyph.recalcBounds(glyf)
        hmtx.metrics[name] = (W, getattr(glyph, "xMin", 0) if glyph.numberOfContours else 0)
        if code is not None:
            cmap[code] = name

    glyf.glyphOrder = order
    for code in range(0x2500, 0x2580):
        add(f"box{code:X}", draw_box(code, light, heavy), code)
    for code in range(0x2580, 0x25A0):
        add(f"block{code:X}", draw_block(code), code)
    for code in MARKS:
        add(f"mark{code:X}", draw_mark(code, light), code)

    # Braille: one dot, placed up to eight times. The pitch is the same inside a
    # cell and across cells, so a line of dots never breaks its step
    one = Draw()
    one.circle(150, TOP - 150, dot)
    add("dot", one.glyph())
    spots = [(0, 0), (0, 1), (0, 2), (1, 0), (1, 1), (1, 2), (0, 3), (1, 3)]
    for bits in range(256):
        pen = TTGlyphPen({n: None for n in order})
        for i, (c, r) in enumerate(spots):
            if bits >> i & 1:
                pen.addComponent("dot", (1, 0, 0, 1, c * 300, -r * 300))
        add(f"br{bits:02X}", pen.glyph(), 0x2800 + bits)

    font.setGlyphOrder(order)
    font["maxp"].numGlyphs = len(order)
    for table in font["cmap"].tables:
        if table.isUnicode():
            table.cmap = dict(cmap)
    font["cmap"].tables = [t for t in font["cmap"].tables if t.isUnicode() and t.format == 4][:1]

    # The line box is the cell, so `line-height: normal` tiles as well as 1.2 does
    hhea, os2 = font["hhea"], font["OS/2"]
    hhea.ascent = os2.sTypoAscender = os2.usWinAscent = TOP
    hhea.descent = os2.sTypoDescender = BOTTOM
    os2.usWinDescent = -BOTTOM
    hhea.lineGap = os2.sTypoLineGap = 0
    os2.fsSelection |= 1 << 7
    os2.usWeightClass = weight
    font["post"].formatType = 3.0
    font["post"].isFixedPitch = 1
    style = "Bold" if weight >= 600 else "Regular"
    # JetBrains Mono's licence travels with it; the name doesn't
    for record in list(font["name"].names):
        if record.nameID in (1, 2, 3, 4, 5, 6):
            font["name"].removeNames(nameID=record.nameID)
    for nid, value in {
        1: FAMILY, 2: style, 3: f"{FAMILY} {style} 1.0", 4: f"{FAMILY} {style}",
        5: "Version 1.000", 6: f"GlyphchartsMono-{style}",
    }.items():
        font["name"].setName(value, nid, 3, 1, 0x409)
    for tag in ("GPOS", "GSUB", "GDEF", "STAT", "DSIG", "gasp", "prep", "fpgm", "cvt "):
        if tag in font:
            del font[tag]
    return font


def box_table():
    rows = []
    for code in range(0x2500, 0x2580):
        arms = box_arms(code)
        if arms:
            rows.append(chr(code) + "".join(str(arms.get(s, 0)) for s in "urdl"))
    lines = [rows[i : i + 12] for i in range(0, len(rows), 12)]
    body = " +\n".join('  "' + "".join(r) + '"' for r in lines)
    return (
        "// Written by font/build.py from the Unicode names. Each entry is a character and\n"
        "// the weight of its up, right, down and left arms: 0 none, 1 light, 2 heavy, 3 double.\n"
        f"export const BOX_TABLE =\n{body};\n"
    )


if __name__ == "__main__":
    source = sys.argv[1]
    for weight, light, heavy, dot in ((400, 62, 150, 112), (700, 92, 190, 128)):
        font = build(source, weight, light, heavy, dot)
        if "--ttf" in sys.argv:
            font.flavor = None
            font.save(HERE / f"glyphcharts-mono-{weight}.ttf")
        font.flavor = "woff2"
        out = HERE / f"glyphcharts-mono-{weight}.woff2"
        font.save(out)
        print(out.name, out.stat().st_size, "bytes")
    (HERE.parent / "src/core/box-table.ts").write_text(box_table())
