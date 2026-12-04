"""Build the mixed-case game text face from the archived Locus Bitmap WOFF.

Requires fontTools. The archived face stays byte-for-byte intact. Coordinates
are the same 128-unit grid and 768-unit advance as the original capitals.
"""
import json
from pathlib import Path
from fontTools.pens.ttGlyphPen import TTGlyphPen
from fontTools.ttLib import TTFont


assets = Path(__file__).resolve().parents[1] / "plate" / "locus"
font = TTFont(assets / "locus.woff", recalcTimestamp=False)
# The pre-module Canvas renderer and the web font share one checked-in set of rows.
painter = (assets.parent / "locus-paint.js").read_text(encoding="utf-8")
rows, _ = json.JSONDecoder().raw_decode(painter.split("const readingMasks = ", 1)[1])


def glyph(bits):
    pen = TTGlyphPen(None)
    for row, mask in enumerate(bits):
        for col in range(5):
            if mask & (16 >> col):
                left, top = 128 * col, 128 * (7 - row)
                pen.moveTo((left, top))
                pen.lineTo((left + 128, top))
                pen.lineTo((left + 128, top - 128))
                pen.lineTo((left, top - 128))
                pen.closePath()
    return pen.glyph()


cmap = font.getBestCmap()
for char, bits in rows.items():
    code = ord(char)
    if not char.islower() and code in cmap:
        continue
    name = "text%04X" % code
    font["glyf"][name] = glyph(bits)
    font["hmtx"][name] = (768, min((col * 128 for row in bits for col in range(5) if row & (16 >> col)), default=0))
    for table in font["cmap"].tables:
        if table.isUnicode():
            table.cmap[code] = name
for record in font["name"].names:
    if record.nameID in (1, 3, 4, 6):
        value = "LocusText-Regular" if record.nameID == 6 else "Locus Text"
        record.string = value.encode(record.getEncoding())
font.save(assets / "locus-text.woff")
