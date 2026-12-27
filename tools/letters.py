# Cuts the further letters of the embedded font (fonts/letters/) out of JetBrains Mono.
# Not part of the tool: needs Python with fontTools and brotli, and only when a set changes.
#   python -I tools/letters.py JetBrainsMono-Regular.ttf fonts
# Each set takes the characters of its ranges that the font has at the full advance and
# that neither the main subset (glyphs.txt) nor a set before it holds.
import sys

from fontTools import subset
from fontTools.ttLib import TTFont

ADVANCE = 600
SETS = {
    "punctuation": [0xA9, 0xAB, 0xAE, 0xBB, 0xD7, *range(0x2010, 0x2040), *range(0x20A0, 0x20C0), 0x2116, 0x2122],
    "latin": [*range(0xA0, 0x250), 0x259, 0x2BB, 0x2BC],
    "vietnamese": range(0x1E00, 0x1F00),
    "cyrillic": range(0x400, 0x530),
    "greek": range(0x370, 0x400),
    "symbols": [*range(0x2070, 0x20A0), *range(0x2100, 0x2500), *range(0x2600, 0x2C00)],
}

source, fonts = sys.argv[1:]
with open(f"{fonts}/glyphs.txt", encoding="utf-8") as f:
    taken = {ord(c) for c in f.read().rstrip("\r\n")}
lines = []
for name, codes in SETS.items():
    font = TTFont(source, recalcTimestamp=False)
    cmap, advances = font.getBestCmap(), font["hmtx"]
    chars = [c for c in codes if c in cmap and c not in taken and advances[cmap[c]][0] == ADVANCE]
    taken |= set(chars)
    cutter = subset.Subsetter(subset.Options(layout_features=[], hinting=False))
    cutter.populate(unicodes=chars)
    cutter.subset(font)
    font.flavor = "woff2"
    font.save(f"{fonts}/letters/{name}.woff2")
    lines.append(f"{name} {''.join(map(chr, chars))}\n")
with open(f"{fonts}/letters/glyphs.txt", "w", encoding="utf-8", newline="\n") as f:
    f.writelines(lines)
