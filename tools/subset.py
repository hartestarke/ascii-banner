# Cuts the fonts of fonts/outline/ out of the originals of github.com/google/fonts.
# Not part of the tool: needs Python with fontTools, and only when a font is added.
#   python -I tools/subset.py <dir with the originals> fonts/outline
# Each original is <dir>/<name>.ttf under the name it gets here. What goes: hinting,
# layout tables, every character beyond CHARS and the font's own names, which the
# Open Font License reserves; what stays: the outlines, the copyright, the licence.
import sys

from fontTools import subset
from fontTools.ttLib import TTFont

NAMES = "sans poster slab marquee stencil techno speed neon gothic brush swash horror".split()
CHARS = [
    *range(0x20, 0x7F), *range(0xA0, 0x180),  # Latin
    0x18F, 0x259, 0x2BB, 0x2BC,  # Azerbaijani, Uzbek
    *range(0x400, 0x460), *range(0x490, 0x494), 0x49A, 0x49B, 0x4B2, 0x4B3,  # Cyrillic, where the original has it
    0x2013, 0x2014, 0x2018, 0x2019, 0x201C, 0x201D, 0x2022, 0x2026,  # punctuation
]
DROP = "GPOS GSUB GDEF DSIG kern meta STAT gasp FFTM vhea vmtx BASE LTSH VDMX hdmx".split()
COPYRIGHT, LICENCE, LICENCE_URL = 0, 13, 14  # name table ids
WINDOWS, UNICODE, ENGLISH = 3, 1, 0x409

source, out = sys.argv[1:]
for name in NAMES:
    font = TTFont(f"{source}/{name}.ttf", recalcTimestamp=False)
    options = subset.Options(
        layout_features=[], hinting=False, notdef_outline=True, glyph_names=False,
        name_IDs=[COPYRIGHT, LICENCE, LICENCE_URL], name_languages=["*"],
    )
    options.drop_tables += DROP
    cutter = subset.Subsetter(options)
    cutter.populate(unicodes=CHARS)
    cutter.subset(font)
    for name_id, text in ((1, f"ascii-banner {name}"), (2, "Regular"), (3, f"ascii-banner {name}"), (4, f"ascii-banner {name}"), (6, f"ascii-banner-{name}")):
        font["name"].setName(text, name_id, WINDOWS, UNICODE, ENGLISH)
    font.save(f"{out}/{name}.ttf")
