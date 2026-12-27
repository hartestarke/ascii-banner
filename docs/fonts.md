# Tagline fonts

Taglines are set in an outline (`.ttf`) or a figlet (`.flf`) font. Thirty-two
are bundled, `plain` among them, which is no font but the text itself; `ascii-banner fonts` lists them, `ascii-banner fonts --sample
"Hello"` renders a sample in each, and the [gallery](gallery/README.md#fonts)
shows each one in a banner.

## Lines that differ

A tagline can be a list of lines, each with a look of its own: a name in big letters,
what it does in small ones under it.

```js
taglines: [
  [{ text: "Ada", font: "poster" }, { text: "builds analytical engines", font: "plain", color: "#7d8590" }],
  "a tagline as before",
],
```

A line takes `text`, `font`, `rows`, `ink`, `layout`, `shadow`, `shadowGlyphs`, `depth` (columns), and
`color` or `gradient`; a plain string in the list, and every key left out, is as the `tagline` block has
it. A line in another font than the block's starts from that font's own defaults. One line on its
own needs no list: `{ text: "Ada", font: "poster" }`.

- **Size.** The whole banner has one size of type, and a letter is as big as the number of
  rows it is drawn in. So `rows` is the size of a line in an outline font, and `plain` is the smallest there is.
  The widest tagline sets that one size for all of them: keep the big lines about as long as one another, or the small
  ones get too small to read. The build warns below 9 px.
- **`plain`** is one row of text as you type it, in the banner's monospace: Latin with its accents, Cyrillic, Greek,
  typographic marks, arrows and other signs. The field is cleared in a whole strip under it, so that it can be read.
  `#7d8590` is a grey that reads on light and dark pages.
- **Colours.** A line's `gradient` runs from the top of that line to its bottom. A line without
  colours keeps its part of `tagline.gradient`, which runs over the whole tagline. Under
  `tagline.field` a line with colours of its own keeps them, and the field fills the others, but
  for `plain` ones, whose strokes are too thin to show it: they are in the `accent`.
- Lines of different looks have a blank row between them. `tagline.maxHeight` is 0.75 for such
  a tagline unless you set it.
- Every reveal and every exit works on them as on any other.

## Outline fonts

| Name | Style | Cut out of | Rows | Lowercase | Cyrillic |
|---|---|---|---:|---|---|
| `sans` | Plain, heavy, the easiest to read | Russo One | 7 | yes | yes |
| `poster` | Tall and condensed; fits the longest lines | Anton | 8 | yes | no |
| `slab` | Fat, with square serifs | Alfa Slab One | 7 | yes | no |
| `marquee` | Block capitals with a line shadow, close to ANSI Shadow | Bungee | 6 | no, draws capitals | no |
| `stencil` | Army stencil | Black Ops One | 7 | yes | no |
| `techno` | Wide, rounded, one stroke | Audiowide | 7 | yes | no |
| `speed` | Slanted, with speed lines | Faster One | 7 | no, draws small capitals | no |
| `neon` | Bent out of parallel tubes | Monoton | 9 | no, draws small capitals | no |
| `gothic` | Blackletter | New Rocker | 8 | yes | no |
| `brush` | Joined handwriting | Pacifico | 8 | yes | yes |
| `swash` | Fat italic with curls | Shrikhand | 7 | yes | no |
| `horror` | Capitals that drip | Nosifer | 6 | no, draws capitals | no |

All twelve are under the SIL Open Font License 1.1;
[`fonts/outline/NOTICE.md`](../fonts/outline/NOTICE.md) names the originals and
their authors.

**A font of your own**: `tagline.font: "./fonts/Lobster.ttf"`. Any TrueType file
works, and so does any letter it has, not ASCII alone. Look at it first:

```sh
ascii-banner fonts --font ./fonts/Lobster.ttf --sample "Hello" --rows 8
```

Not read are OpenType fonts with PostScript outlines (most `.otf`), collections
and web fonts (`.woff`, `.woff2`): convert those to `.ttf`. A variable font
shows its default weight. Kerning and ligatures are left out. The font file does
not go into the SVG, only the text it was turned into, but its licence is yours
to check.

**How it is drawn.** `tagline.rows` rows go to a capital and the baseline falls
between two rows. Each text cell takes the glyph whose ink lies most like the part
of the letter in it, as [shape cells](fields.md#shape-cells) do for a field. A
letter starts on a whole column, so it looks the same wherever it stands. The
lines of all taglines share one baseline.

### `tagline.rows`

Text rows of a capital, 3 to 24; `null` = the font's default from the table, 7
for a font of your own. More rows draw finer letters, in smaller type: the line
still has to fit `tagline.fill` and `tagline.maxHeight` (0.55 of the height for
outline fonts unless you set it). Below 6 px of type the build warns. Thin strokes (`neon`, handwriting) want 8 or more. A character too
fine to show at the chosen size is named in a warning.

### `tagline.ink`

- `"blocks"` (the default): full, half and quarter blocks, two by two dots to a cell.
- `"solid"`: whole `█` cells only, for a coarse, square look.
- `"ascii"`: printable ASCII, `@` and `M` inside and `/ \ _ '` along the edges.
  It reads best large, over a quiet field.

## `tagline.shadow`

The letters' shadow, one column right and one row down, for any font. It takes the
place of one the font has drawn in:

- `"line"`: box-drawing strokes along the right and lower edges, as in ANSI Shadow.
- `"shade"`: a soft `░`.
- `"none"`: the letters alone; `ansi-shadow` then is plain solid blocks.
- `null` (the default): the font's own. `ansi-shadow`, `blocks-shadow` and
  `blocks-3d` have one drawn in, `marquee` casts a `"line"`, the others have none.

It is drawn at `tagline.shadowAlpha` in `tagline.shadowColor`.

## `tagline.depth`

Letters with depth: sides and undersides behind the faces, as if they were cut out of a slab.

```js
tagline: { font: "sans", depth: { size: 3 } }, // depth: 3 is short for it
```

A line comes in flat, whatever the reveal, then its depth grows out, sways as if one walked
past it, and folds up again before an exit takes the line. The faces never move, so they stay as sharp as without it.

For letters that just stand there in 3D, take all three away: `depth: { size: 3, sway: 0 }` with
`reveal: { preset: "none" }`, whose exit is `"none"` unless you give one. With no reveal the depth is there from a line's first moment.

| Key | Default | Meaning |
|---|---|---|
| `size` | `0` | columns the letters are deep, 1 to 8; `0` = flat. 2 to 4 suit most fonts; tight ones (`poster`) want less |
| `turn` | `0` | the side seen: `-1` = the left one, `1` = the right one, `0` = neither |
| `tilt` | `0.7` | `1` = the undersides, `-1` = the tops, `0` = neither |
| `perspective` | `0.8` | how far the far edges run together in the middle of the line, so that letters on the left show their right side and the other way round; `0` = all letters alike |
| `sway` | `0.6` | how far the view goes to either side of `turn` and back; `0` = still |
| `seconds` | `5` | about how long one sway there and back takes: a line stands for a whole number of them |

`{ size: 4, turn: 1, perspective: 0, sway: 0 }` is the plain extruded lettering of an old
poster. The sides are in fainter tones of the letters' colours, their gradient included, or in `tagline.shadowColor`;
under `tagline.field` they are in the middle one of its colours.

It works with every font drawn in blocks: the outline fonts, `ansi-shadow`, the block faces and any `.ttf` of yours in
`ink: "blocks"` or `"solid"`. Lines of thin strokes (`standard`, `plain`, `ink: "ascii"`) stay flat, and a banner of nothing else is an error.
So does a line much lower than the one beside it, whose letters the sides would fill up. A line's own `depth` settles it for that line:
`{ text: "Ada", depth: 5 }`, or `depth: 0` for a flat one. The sides count for `tagline.fill`, `margin`, `x` and `y`. Depth takes the
place of a shadow, one drawn into the font included; asking for both is an error.

Every step of the sway is stored once, so size and sway are what it weighs: for one word in `sans`,
13 KB still, 47 KB at `size: 3` and 144 KB at `size: 8`.

## `tagline.gradient`

2–8 `#rrggbb` stops, spread evenly from the top row of the taglines to the
bottom one, over all the lines of a tagline together. Noise, cursor and shadow
(with `shadowColor: null`) follow it. Pick stops that read on both white and
near-black, as for [the field](fields.md#colours). Not with `tagline.color`.

## `tagline.field`

A field that moves inside the letters: fire, rain, water or any other
[field preset](fields.md), seen only through them.

```js
tagline: { font: "poster", field: { preset: "fire", colors: ["#7F1D1D", "#B91C1C", "#EA580C", "#F59E0B", "#FCD34D"] } },
```

It is a second field, as large as the taglines and apart from the one behind
them, so `field` may be quiet or `"none"`. The letters are its mask, whatever draws
them at the moment: every reveal, every exit, every font and shadow works with it as it is.
What an exit takes off the letters, flames, dust or sand, has the middle one of its colours.

| Key | Default | Meaning |
|---|---|---|
| `preset` | `"none"` | any field preset. The ones that fill the width show best: `fire`, `rain`, `waves`, `mesh`, `caustics`, `stars`, `contour`, `ripples`. A scene with one subject (`eye`, `solid`, `blackhole`, ...) shows it in a letter or two |
| `options` | the preset's | its own knobs ([fields.md](fields.md#presets)). A letter's stroke is a few dots wide, so inside letters some start out denser: `fire` `{ width: 1.4, core: 1, sparks: 60 }`, `rain` `{ columns: 0.8, tail: 12, speed: 1 }`, `ripples` `{ wavelength: 0.07, decay: 0.8, rings: 2 }`, `interference` `{ spacing: 0.05, orbit: 0.3 }`, `ridges` `{ lines: 7 }`, `currents` `{ strokes: 420, swirl: 1.5 }`, `labyrinth` `{ walls: 40 }`, `honeycomb` `{ size: 0.03 }`, `scales` `{ size: 0.08, rings: 2 }`, `mosaic` `{ size: 0.12 }`, `braid` `{ swings: 2.5, size: 0.3 }`, `strings` `{ spans: 8 }`, `helix` `{ turns: 5 }` |
| `colors` | `null` | 2–8 `#rrggbb`, dark → bright. The first one fills a letter where the field is dark, so it has to read on the page by itself. `null` = `tagline.color` in five shades, faint to full |
| `fps`, `loopSeconds` | `10`, `4` | its own flipbook. Every frame is stored, so this is what it weighs; `fps: 0` = a still picture |
| `gamma` | `null` | > 1 = darker; `null` = the preset's |
| `dot` | `5` | px, about the side of its square dots; they divide a letter cell evenly |
| `dither` | `4` | `2`, `4` or `8`: a Bayer pattern of that size mixes one colour into the next; `0` = plain steps |

It takes the place of `tagline.gradient` and `shadowColor`, and with `colors` of
`tagline.color` too; both at once is an error. The shadow shows the same field at `shadowAlpha`.

On one word 0.8 of a 240 px banner tall, in five colours, it adds 40 to 100 KB (`stars`,
the lightest) and up to 150 to 290 KB (`interference`, the heaviest); `rain`, `waves` and
`fire` add 85 to 220 KB. Only the dots under a letter are stored, so a narrow word is at the
lower end. `fire` runs its simulation once more, which takes the build one to three seconds.

## Figlet fonts

| Name | Style | Author (from the font header) | Licence | Layout default | Lowercase |
|---|---|---|---|---|---|
| `ansi-shadow` | Solid `█` block letters with a box-drawing drop shadow | not named (`Font Author: ?`); a TheDraw font converted with patorjk.com's FIGfont editor | none stated, see [`fonts/ANSI-SHADOW-NOTICE.md`](../fonts/ANSI-SHADOW-NOTICE.md) | `full` (header: fit) | no, draws capitals |
| `standard` | The classic figlet face drawn with `_ \| / \` strokes | Glenn Chappell & Ian Chai | BSD-3-Clause | `header` = smush, rules 1-4 | yes |
| `big` | Standard drawn taller (8 rows) | Glenn Chappell | BSD-3-Clause | `header` = smush, rules 1-4 | yes |
| `slant` | Standard leaning to the right | Glenn Chappell | BSD-3-Clause | `header` = smush, rules 1-4 | yes |
| `small` | Compact Standard (5 rows) | Glenn Chappell | BSD-3-Clause | `header` = smush, rules 1-4 | yes |
| `shadow` | Open letters with a drop shadow to the lower right | Glenn Chappell | BSD-3-Clause | `header` = universal smush | yes |
| `block` | Heavy upright letters built from `_\|` cells | Glenn Chappell | BSD-3-Clause | `header` = fit | yes |
| `lean` | Block's letters slanted, built from `_/` cells | Glenn Chappell | BSD-3-Clause | `header` = fit | yes |
| `mini` | Tiny letters, three visible rows | Glenn Chappell | BSD-3-Clause | `header` = universal smush | yes |
| `script` | Cursive handwriting | Glenn Chappell | BSD-3-Clause | `header` = fit | yes |
| `banner` | Large letters made of `#`, like the Unix `banner` program | Ryan Youck | BSD-3-Clause | `header` = fit | yes |
| `smslant` | Small slanted letters | Glenn Chappell | BSD-3-Clause | `header` = smush, rules 1-4 | yes |
| `smshadow` | Small letters with a drop shadow | Glenn Chappell | BSD-3-Clause | `header` = universal smush | yes |
| `smscript` | Small cursive | Glenn Chappell | BSD-3-Clause | `header` = fit | yes |
| `blocks` | Square pixels drawn as `██` pairs, ANSI Shadow's scale | this project | MIT, see [`fonts/block/NOTICE.md`](../fonts/block/NOTICE.md) | `full` (header: full) | no, draws capitals |
| `blocks-shadow` | `blocks` with a `░` light-shade drop shadow | this project | MIT | `full` (header: full) | no, draws capitals |
| `blocks-thin` | One `█` per pixel: tall, narrow letters | this project | MIT | `full` (header: full) | no, draws capitals |
| `pixel` | Half blocks `▀` `▄`, two pixel rows per text row; the most compact | this project | MIT | `full` (header: full) | no, draws capitals |
| `blocks-3d` | `blocks` as solid blocks receding up and right, the top of every stroke in `▇` and its right side in `▉` (8 rows) | this project | MIT | `full` (header: full) | no, draws capitals |

The thirteen FIGlet fonts come verbatim from the official FIGlet distribution;
[`fonts/figlet/NOTICE.md`](../fonts/figlet/NOTICE.md) records the source
commit, the licence ([`fonts/figlet/LICENSE`](../fonts/figlet/LICENSE)) and
every author and modifier named in their headers. The five block faces are
original work for this project, generated from one bitmap by
`tools/mkfont.mjs`; [block-fonts.md](block-fonts.md) describes them.

## `tagline.font`

A bundled font name from the tables, or a path to any `.ttf` or `.flf` file, relative to
the config file (absolute paths work too). A bundled name wins over a file of
the same name in the config's directory: write `"./standard.flf"` to use such
a file.

Of a `.flf` only the printable ASCII glyphs (`' '` to `'~'`) are read. A character outside
them renders as the font's `?` glyph and the build prints a warning. Every
character a font draws must also exist in the embedded web font (JetBrains Mono: its main subset covers ASCII,
Box Drawing, Block Elements and the Geometric Shapes the glyph sets use, further ones
Latin, Cyrillic, Greek and signs; `fonts/NOTICE.md` lists the ranges), or the
build stops with an error. All thirteen FIGlet fonts draw plain ASCII only, and
the block faces only Block Elements.
ANSI Shadow itself has no shape for `+ = | { } \ ~`, quotes and `` ` ``; those are
drawn for this project in its manner.

## `tagline.layout`

For figlet fonts. How glyphs are spaced, as figlet does it (FIGfont version 2 horizontal layout,
left to right):

- `"full"`: glyphs butted together at their full drawn width.
- `"fit"`: glyphs moved together until they touch (kerning).
- `"smush"`: one column further, where the touching characters merge by the
  font's own smushing rules (equal character, underscore, hierarchy, opposite
  pair, big X, hardblank). A font that defines no rules gets universal
  smushing: the later glyph's character wins. This is figlet's `-S`.
- `"header"`: whatever the `.flf` header asks for. This is figlet's default.
  The full_layout header field decides when present, otherwise old_layout
  (-1 full, 0 fit, positive smush with those rules; like figlet, rule 6 is not
  taken from old_layout).
- `null` (the default): the bundled font's default from the table above, or
  `"header"` for a font given as a path.

With `"header"`, the thirteen FIGlet fonts render exactly as figlet and pyfiglet
render them.

`ansi-shadow` defaults to `"full"` although its header asks for fitting: the
tool has always set it full width and the default banner is tuned to that.
Set `layout: "fit"` to get figlet's own spacing for it.

## `tagline.shadowGlyphs`

For figlet fonts. Glyphs drawn at `tagline.shadowAlpha`; every other glyph is drawn solid. `null`
(the default) takes the bundled font's set: `"═║╔╗╚╝"` for `ansi-shadow`
(its box-drawing shadow), `"░"` for `blocks-shadow`, `"▇▉"` for `blocks-3d`
(its depth), `""` (single tone) for
the other block faces, the thirteen FIGlet fonts and a font given as a path. The FIGlet `shadow` and `smshadow` fonts draw
their shadow with the same `_ | / \` strokes as the letter edges, so no glyph
set separates the two. Set an explicit string to override, `""` to turn the
second tone off.
