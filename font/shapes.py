"""
Measures how much ink every printable ASCII character puts in each eighth of its
cell (two columns by four rows) and writes src/core/shape-table.ts. The matcher
uses it to pick the character that looks most like a piece of a picture.

    .venv/bin/pip install freetype-py
    .venv/bin/python font/shapes.py path/to/glyphcharts-mono-400.ttf
"""

import sys
from pathlib import Path

import freetype

CELL_W, CELL_H = 120, 240
face = freetype.Face(sys.argv[1])
face.set_pixel_sizes(0, 200)  # 1000 units, so one unit is a fifth of a pixel
base = 960 // 5

rows = []
for code in range(0x20, 0x7F):
    face.load_char(chr(code), freetype.FT_LOAD_RENDER | freetype.FT_LOAD_NO_HINTING)
    g = face.glyph
    cells, ink = [0.0] * 8, bytes(g.bitmap.buffer)
    for y in range(g.bitmap.rows):
        for x in range(g.bitmap.width):
            px, py = g.bitmap_left + x, base - g.bitmap_top + y
            if 0 <= px < CELL_W and 0 <= py < CELL_H:
                cells[(py * 4 // CELL_H) * 2 + (px * 2 // CELL_W)] += ink[y * g.bitmap.pitch + x] / 255
    rows.append([c / (CELL_W / 2 * CELL_H / 4) for c in cells])

top = max(max(r) for r in rows)
digits = ["".join(chr(48 + round(c / top * 42)) for c in r) for r in rows]
lines = [digits[i : i + 10] for i in range(0, len(digits), 10)]
body = " +\n".join("  " + '"' + "".join(l).replace("\\", "\\\\").replace('"', '\\"') + '"' for l in lines)
out = Path(__file__).parent.parent / "src/core/shape-table.ts"
out.write_text(
    "// Written by font/shapes.py. Eight characters for each of ASCII 32 to 126: the ink\n"
    "// in each eighth of the cell, row by row, as a char code from 48 (none) to 90 (most).\n"
    f"export const SHAPE_TABLE =\n{body};\n"
)
for ch in "#@M=-+.:/|_'\"":
    print(ch, [round(c / top, 2) for c in rows[ord(ch) - 32]])
