# Fields

The field is the animated glyph layer behind the taglines. A brightness
function is sampled for every cell (105 × 15 at the template's 880 × 240,
14 px glyphs) and every flipbook frame (`fps × loopSeconds`, 200 with most
presets).
Each value in [0, 1] is quantised onto a glyph ramp, and the ramp's levels
fold into one to three alpha bands. The brightness comes from a **preset**
(`field.preset` + `field.options`) or from your own `field.sample` function.
The [gallery](gallery/README.md#fields) renders every preset small.

Byte figures below are full banners built from `banner.config.mjs` (three
taglines) with only `field.preset` changed and `field.options: {}`, 880 × 240.
The size to aim for is 1 MiB (1,048,576 bytes): past it the build warns, and
past 3 MiB it fails (`budget.maxBytes: null`; both grow per 240 px of canvas
height, so a banner made taller by cards gets more).

## The `field` block

```js
field: {
  fontSize: null,     // glyph size, px (bigger = fewer cells = smaller file); null = the preset's look
  rowPitch: null,     // px between rows; null = the preset's
  fps: null,          // flipbook rate; 0 = one still frame, at stillAt; null = the preset's
  loopSeconds: null,  // loop length; frames = fps × loopSeconds; null = the preset's
  stillAt: null,      // second shown under prefers-reduced-motion; null = 7, or 0.7 of a shorter loop
  alpha: { lo: 0.3, hi: 0.95 },
  colors: null,       // 1–3 #rrggbb, dimmest band first; null = [accent]
  gradient: null,     // 2–8 #rrggbb stops, left → right; not with colors
  bands: null,        // 1 | 2 | 3 alpha bands; null = the preset's default
  ramp: null,         // glyph ramp string or glyph set name; null = the preset's default
  gamma: null,        // applied to every preset's output (not to `sample`); null = the preset's
  dither: 0,          // 0 = jittered quantising; 2 | 4 | 8 = Bayer ordered dither
  cells: null,        // "ramp"; "half": two ▀ ▄ pixels per cell; "shape": glyphs by shape; null = the preset's
  preset: "waves",    // or "none": no field, taglines only
  options: {},        // merged over the preset's defaults
  sample: null,       // (x, y, t) => [0, 1]; replaces the preset
}
```

- **The preset's look.** Shades that change slowly read best in large cells, lines
  a few px wide fall between them. So `null` in `cells`, `fontSize`, `rowPitch`,
  `fps` and `loopSeconds` takes what the preset is drawn for, and
  `field: { preset: "honeycomb" }` is all it needs:

  | preset | `cells` | `fontSize` | `rowPitch` | `fps` | `loopSeconds` |
  |---|---|---|---|---|---|
  | `ridges`, `currents`, `labyrinth`, `honeycomb`, `scales`, `mosaic`, `braid`, `strings` | `"shape"` | 8 | 9.5 | 8 | 8 |
  | `helix` | `"shape"` | 10 | 12 | 8 | 8 |
  | `aurora` | `"ramp"` | 10 | 12 | 8 | 8 |
  | all others, and `sample` | `"ramp"` | 14 | 16 | 10 | 20 |

  Any value you give wins over it. With the presets of the first three lines the
  rows follow a `fontSize` of your own; with the others `rowPitch` stays 16. A
  loop has to be a whole number of frames, so for a `loopSeconds` of your own a
  `null` in `fps` takes the nearest rate that makes it one (4.1 s: 10 instead of 8).
- **`ramp`**: levels dim → bright, separated by spaces. Characters within a
  level are interchangeable variants, fixed per cell. Level 0 (blank) is
  implicit. Instead of a string you can name a glyph set: `classic` (the
  waves ramp below), `digits` `7 4 1 2 6 3 9 5 0 8`, `dots` `· • ○ ◉ ●`,
  `squares` `▫ ▪ □ ■`, `shapes` `◇ △ ◆ ▲`, `shade` `░ ▒ ▓ █`, `binary` `0 1`,
  `lines` `┊ ┆ │ ┃`, and `shape`, which is made for
  [shape cells](#shape-cells) (`ascii-banner presets` lists them). A single lowercase
  word is read as a set name, so a misspelt one is an error. A glyph beyond
  ASCII takes 3 bytes of the file: on a field that lights most cells, like
  waves at the template size, every set but `classic`, `digits`, `binary` and `shape`
  goes past 1 MiB unless `bands: 1`.
  Every glyph must
  be in the bundled font subset (ASCII, `°` `·` `•` `∘` `∙`, Box Drawing
  U+2500–257F, Block Elements U+2580–259F, and the Geometric Shapes
  U+25A0–25FF that JetBrains Mono has), or the build fails and names the
  missing glyphs. `null` takes the preset's ramp. The
  [gallery](gallery/README.md#glyph-sets) shows each set on waves.
- **`bands`**: how many fill classes the levels fold into. 3 = lo / mid / hi
  (each band coloured as its middle level, the original look). 2 = `alpha.lo` /
  `alpha.hi`. 1 = everything at `alpha.hi`, the smallest file. `null` takes the
  preset's default. The count is capped at the ramp's number of levels, so
  `binary` (two levels) gets at most 2 bands and `colors` is checked against,
  and drawn on, the bands that exist.
- **`gamma`**: `pow(v, gamma)` on the preset's value; > 1 deepens the darks.
  `null` takes the preset's: 1.35, but 1.15 for `blackhole`
  and 1 for `solid`, the other scenes and [the ten patterns](#the-ten-patterns),
  whose shading already is a brightness.
- **`dither`**: `0` quantises as `floor((v ± 0.05 jitter) × levels)`. A
  matrix size `n` replaces the jitter with an n × n Bayer threshold,
  `floor(v × levels + bayer(col, row))`, so a gradient turns into a regular
  ordered-dither pattern. Try `dither: 4` with waves.
- **`cells`**: `"ramp"`, one ramp glyph per cell; `"half"`, two block
  pixels per cell: see [Half-block cells](#half-block-cells); or `"shape"`,
  the glyph shaped like what the cell shows: see [Shape cells](#shape-cells).
- **`options`**: unknown keys are a config error that names the preset, and
  each value must have the default's type. The legacy keys `field.waves` and
  `field.drive` are still accepted as aliases of the waves options. Giving
  both forms of one key, or a legacy key with another preset, is an error.
- **`sample`**: when set, it wins over the preset (see below).
- **`colors`**, **`gradient`**: the field's hues, see [Colours](#colours).

**Loop seam.** The build samples one full loop later (frame NF; for `sample`,
t = loopSeconds) against frame 0 and warns when any cell jumps by more than
0.02. All built-in presets are exactly periodic.

**Size.** Each frame row is written in whichever of two layouts is shorter.
One layout is a `<text>` per band. The other is a single `<text>` with an
`<a>` per glyph run: without a link it draws like `<tspan>`, in half the bytes. Dense, banded presets favour the first, sparse ones
the second. Raw size grows with lit cells and with band changes along a row.
`bands: 1` roughly halves a dense field.

## Text only, field only, a still field

- **Text only**: `field: { preset: "none" }`. No frames and no knockout mask
  (there is nothing to cut). The other `field` keys are still checked but do
  nothing, and a null `reveal.pool` takes the `classic` set. `taglines: []`
  with it is an error: nothing would be drawn.
- **Field only**: `taglines: []`.
- **A still field**: `field: { fps: 0 }`. One frame, the loop at `stillAt`
  seconds: pixel for pixel the frame reduced-motion visitors see. No flipbook
  animation and no seam check; `stillAt` must still lie within `loopSeconds`.
  The template config shrinks to 66 KB (one frame instead of 200).

Text only or a still field, with one tagline and `reveal: { preset: "none" }`
([reveals.md](reveals.md#none)), is a static image: no `@keyframes` and no CSS
animation at all. `{ taglines: ["hello world"], field: { preset: "none" },
reveal: { preset: "none" } }` is 13 KB, most of it the embedded font.

## Colours

By default the field, the taglines and their shadows are all `accent` at
different alphas. That one hue is what keeps the banner theme-neutral on
GitHub: `<picture>` follows the OS colour scheme, not the GitHub theme, so a
transparent banner has to read on light, dark and dimmed pages alike. Extra
hues work as long as each one reads on both white and near-black. Taglines
take `tagline.color` or `tagline.gradient`, and `tagline.shadowColor` (see
[Reveals](reveals.md#config)). The [gallery](gallery/README.md#colours) has a
sample of each.

- **`colors`**: 1–3 `#rrggbb`, dimmest band first. Band *i* takes entry *i*
  and bands past the end take the last entry, so `["#2D8CE6", "#E62D42"]` on
  3 bands is blue / red / red. More entries than the resolved `bands` is an
  error. Each band keeps its alpha from `alpha.lo`..`alpha.hi`. `null` =
  `[accent]`. A few bytes.
- **`gradient`**: 2–8 `#rrggbb` stops, spread evenly left → right across the
  banner width. Every band fills with the same horizontal gradient at its own
  alpha, so the hue follows x and the brightness still comes from the band.
  Giving both `colors` and `gradient` is an error. It adds 10 to 20 % to the
  file, and so does a [palette](#palettes), which brings one.
- The knockout is a mask and takes no colour.

### Palettes

`palette: "lagoon"` picks colours that go together in one word: the accent (cards
included), the field's gradient, the letters' gradient and the colours of a
[field inside them](fonts.md#taglinefield).

| Name | Look |
|---|---|
| `ember` | red to orange |
| `amber` | an amber terminal |
| `copper` | worn metal |
| `moss` | olive to leaf green |
| `phosphor` | a green terminal |
| `lagoon` | teal to blue |
| `glacier` | cold blue |
| `aurora` | green through blue to violet |
| `dusk` | pink over violet |
| `neon` | magenta, violet and cyan |
| `sakura` | dusty pink |
| `graphite` | grey |

It fills only what the config leaves open, so any colour of your own wins over it:
`palette: "lagoon", field: { colors: ["#64748B"] }` keeps the letters of the palette over
a grey field, `tagline: { color: "#E62D42" }` puts red letters over its field. `accent` beside
a palette colours what has one colour, the cards. A scene (`blackhole`, `eye`, `tornado`,
`jellyfish`, `fire`, `solid`) takes three of the palette's colours by brightness, not the gradient. Accents, letters and fields have a contrast of at least 2.8 to 1 on white and on
GitHub dark; the colours inside letters run from dark to bright, so their ends are fainter on
one of the two. The [gallery](gallery/README.md#palettes) shows all twelve.

## Placement

Most fields fill the whole banner and go behind text in the middle, which clears
the field round its letters.

### When the text is hard to read

- `field.alpha: { lo: 0.2, hi: 0.6 }` steps the whole field back.
- `tagline.knockout: 12` clears more of it round the letters (px).
- A heavier font (`sans`, `slab`, `poster`) or bigger letters (`tagline.maxHeight: 0.6`).
- Colours apart: `tagline.color` of its own over a field in the accent, or `field.colors` in a grey.
- A slower field: `loopSeconds: 16, fps: 4` runs a pattern at half its speed in a file of the
  same size. The options that say how often something passes are whole numbers, since a part of
  a turn would jump where the loop closes.

### Scenes

`blackhole`, `eye`, `tornado`, `jellyfish`, `fire`, `solid`, `vortex`, `interference` and `halo` are drawn around one subject, and it goes where the text is not:

| layout | config |
| --- | --- |
| the scene alone, in the middle | `taglines: []` |
| text at the left, the scene at the right | `tagline: { x: 0 }`; text wider than about half the banner runs into the scene: break it with `"\n"` or lower `tagline.fill` to 0.5 |
| text at the right, the scene at the left | `tagline: { x: 1 }` |
| text along the bottom or the top, the scene above or below it | `tagline: { y: 1 }` or `{ y: 0 }`; give it room with a taller `size.height` or a smaller `tagline.maxHeight` |
| anywhere you like | `field.options.x` and `y`, the centre as fractions of the banner (`tornado` and `fire` stand on the ground, so they have only `x`) |

With the text in the middle `vortex` and `interference` stay behind it and the
rest stand at the right; `halo` is always drawn
round the text. A subject left of the text is mirrored, so the hole's bright
side, the eye's gaze and the light on the solid face the letters both ways;
options such as `spin` and `roll` mean what they say before that.
`field.flip: true` or `false` decides it by hand, and works on every field:
sharks, waves, a `sample` of your own. `tagline.margin` keeps the text off the
edge, both ways.

With [cards](card.md) a scene (`blackhole`, `eye`, `tornado`, `jellyfish`,
`fire`, `solid`) keeps to the header, beside the taglines and clear of the
cards: `x`, `y` and sizes are fractions of the header there. `vortex`,
`interference` and `halo` go on behind the cards, centred in the header.

## Half-block cells

`cells: "half"` splits every cell into a top and a bottom sample, each its
own pixel. The preset is sampled on a grid with twice the rows, every sample
is thresholded on its own (on the `dither` Bayer matrix laid over the sample
grid, else at 0.5), and the cell draws the glyph its two samples make: blank,
`▀`, `▄` or `█`. There is no ramp, so giving `ramp` is an error. Brightness
comes from the density of lit pixels and, with `bands` 2 or 3, from alpha,
which follows the mean of the cell's two samples. Twice the rows is what
keeps a [`solid`](#solid) legible at banner height.

```js
field: { preset: "solid", cells: "half", fontSize: 10, rowPitch: 12, dither: 4 }
```

- **Row pitch.** A block glyph spans the font's full ascent + descent,
  `fontSize × font.blockHeight` (13.2 px for JetBrains Mono at 10 px). Rows
  exactly a block apart ought to tile, but Firefox snaps every text row to
  whole device pixels, so the spacing alternates and hairline gaps open
  between rows (on 17–47 % of columns at device pixel ratios 1, 1.25 and 2).
  Rows that overlap by 1 px or more stay closed at any ratio, so `rowPitch`
  must lie between ¾ of a block and a block less 1 px; the build names the
  range. `fontSize: 10, rowPitch: 12` gives 147 × 20 cells of square 6 × 6 px
  pixels at the template size. Where rows overlap, a band below `alpha.hi`
  draws a faint line of double alpha; with `bands: 1` it does not show.
- **Size.** A block glyph costs 3 bytes, and a row starts at its first drawn
  cell, so a field that lights a small part of the banner stays small:
  `solid` is 530,394 bytes (374,508 with `bands: 1`) and `sharks` 557,780.
  The preset sees the sample grid, so one that counts cells gets more of
  them: `stars` doubles its stars (`bands: 1`: 762,751; 962,811
  with its 3 bands). A field that lights most cells is heavy: `waves` is
  1,541,070 bytes even at `bands: 1`.

## Shape cells

A ramp picks a glyph by how bright its cell is, so an edge crossing a cell
turns into a step. `cells: "shape"` picks it by where the brightness lies: the
preset is sampled 2 × 4 times per cell, and the cell draws the glyph whose own
ink, measured from the font in the same eight parts, comes closest. A falling
edge draws `\`, a crest low in the cell `_`, a filled corner `▙`, and thin
structures like `contour`'s lines hold together.

```js
field: { preset: "contour", cells: "shape", fontSize: 8, rowPitch: 9.5, fps: 8, loopSeconds: 8 }
```

- **Glyphs.** `ramp` is the choice of glyphs; its levels do not matter here.
  `null` takes the `shape` set: punctuation, a few digits and the blocks of
  Block Elements. It leaves out `|`, `i` and other upright strokes, which match
  a flat grey best and would stripe it like a barcode. Any set or string of the
  bundled font works: `ramp: "classic"` keeps to ASCII. Near ties are settled
  per cell, so a flat area mixes its glyphs.
- **Bands.** A cell takes the first band that holds its brightest sample, and
  its samples are read against that band's top. Blocks draw the brightest band
  only: they ink a cell up to solid, `@` 28 % of it, and at a low alpha they
  read as slabs. One or two cells that waver into another band inside a run
  stay with the run.
- **Row pitch.** With blocks in the ramp the bound of
  [half cells](#half-block-cells) applies: at `fontSize: 8`, 7.92 to 9.56.
- **Size.** Small glyphs mean many cells: 184 × 25 at 8 px against 105 × 15.
  At `fps: 8, loopSeconds: 8` the template takes 268,637 bytes with `sharks`,
  581,579 with `vortex` and 676,505 with `caustics`; at the default 200 frames
  they come to about three times that. `dither` has nothing to act on and is an error.

The ink of every glyph is in `src/glyphshapes.mjs`, which
`tools/mkshapes.mjs` measures with a headless Chrome. A `font.file` of your
own is matched as if it were JetBrains Mono.

## Presets

### waves (default)
A few travelling plane waves interfere into one or two giant soft lobes: a
slow liquid gradient.
- `waves`: `[{ fx: 0.75, fy: 0.55, k: 1 }, { fx: -0.35, fy: 0.95, k: -1 }, { fx: 0.95, fy: -0.4, k: 0 }]`.
  `fx`/`fy` are cycles per banner width on both axes, `k` is integer cycles
  per loop. Keep every `k` distinct.
- `drive`: 2.4, the wave-sum divisor; lower = more saturated.
- ramp `:. !/ \| 1? 7* 25 %0 &# 8@`, bands 3. **781,507 bytes**.

### stars
A sparse starfield, each star twinkling on its own cycle; optional sideways
parallax drift at two depths.
- `density`: 0.06, the fraction of cells holding a star.
- `twinkle`: 3; each star gets 1..twinkle (integer) twinkle cycles per loop.
- `drift`: 0 (still). Columns the near layer drifts per loop (integer); the
  far layer drifts half that, rounded. A drifting star fades in and out over
  its slide, so the loop stays exact and the sky never tiles.
- `seed`: 1.
- ramp `. : + *`, bands 3. **569,184 bytes**.

### rain
Streaks falling at three depths (speed ×1, ×2, ×3; nearer = brighter), with
a heavy head and a dashed fading tail.
- `columns`: 0.35, the fraction of columns with a streak.
- `speed`: 2, falls per loop of the slowest depth (integer).
- `tail`: 6 rows.
- `seed`: 1.
- ramp `┊ ┆ ╎ │ ┃`, bands 3. **740,082 bytes**.

### caustics
Classic plasma: sines along x, y, the diagonal and an off-centre radius, all
with integer cycles. Only the bright network where the sum crosses zero
shows, like light on a pool floor.
- `scale`: 1, the spatial frequency multiplier.
- `speed`: 1, an integer multiplier of every term's cycles per loop.
- ramp = waves', bands 3. **813,446 bytes**.

### ripples
Rings expanding from a few seeded points, fading with distance. Only the
crests are lit, and they cross where the ring sets meet.
- `centers`: 3.
- `wavelength`: 0.12 of the banner width.
- `decay`: 1.5; amplitude is `exp(-decay × distance in widths)`.
- `rings`: 3 rings per loop from the first centre; centre i emits rings + i.
- `seed`: 1.
- ramp = waves', bands 3. **843,282 bytes**.

### interference
Two ring gratings whose centres orbit the middle in mirror image. Their
product beats into moiré beads that open as the centres part and close as
they meet.
- `x`, `y`: `null`, the middle of the orbit ([Placement](#placement)).
- `spacing`: 0.08 of the width (ring spacing).
- `orbit`: 0.15 of the width (orbit radius).
- `cycles`: 1 orbit per loop.
- ramp = waves', bands 3. **873,797 bytes**.

### halo
A breathing corona: dim inside the ring (taglines sit there), brightest on
it, glowing off outward, with a fixed per-cell grain. On the 4:1 banner the
ring shows as two bright arcs at the ends.
- `x`, `y`: `null`, the centre: round the text, or the middle without any.
- `radius`: 0.42 of the width.
- `breath`: 0.12, the radius swing as a fraction of the radius.
- `cycles`: 2 breaths per loop.
- `softness`: 0.35, the outward falloff in widths.
- ramp = waves', bands 3. **791,700 bytes**.

### mesh
Soft lights on closed Lissajous paths (integer frequencies) sum into a slowly
drifting gradient, like a design-tool mesh gradient.
- `lights`: 4.
- `radius`: 0.22, the glow radius in widths.
- `seed`: 1.
- ramp = waves', bands 3. **809,164 bytes**.

### contour
Survey lines over slowly morphing terrain (three integer-cycle sines), with
every `index`-th line bright. Lines widen on steep ground so they stay
unbroken.
- `step`: 0.12, the contour interval as a fraction of the terrain's range.
- `thickness`: 0.25, the line width as a fraction of the interval.
- `index`: 5 (0 = no index lines).
- ramp `. : + #`, bands 2 (minor lines at `alpha.lo`, index lines at
  `alpha.hi`). **646,417 bytes**.

### vortex
A polar spiral, `sin(angle·arms + ln(r)·twist − 2π·cycles·t)`, turning about
the centre. Only the arms show, with a dark core and a fade towards the
banner ends.
- `x`, `y`: `null`, the centre ([Placement](#placement)).
- `arms`: 3 (integer).
- `twist`: 5, radians of winding per e-fold of radius.
- `cycles`: 1 turn per loop.
- ramp = waves', bands 3. **717,110 bytes**.

### sharks
Sharks seen from above cruise across the banner, each bending along its own
course at its own depth: farther ones are smaller, dimmer and at most as
fast. A crossing follows a meander, a sine across the width whose amplitude
is capped by the field's height and by how far a body may bend, so the
heading swings and the body curves with it; between crossings a shark turns
round off-screen and comes back the other way at another height. A tail-beat
wave runs down each body. Edge cells dim with coverage, the first dorsal
shows as a bright ridge and the fins sit a little dimmer than the back.
Outlines after [ascii-sharks](https://github.com/stackedlol/ascii-sharks)
(MIT).
- `sharks`: 3, the count (integer ≥ 1).
- `length`: 0.45, the nearest shark's length as a fraction of the width; the
  others are 0.85 down to 0.6 of it, dimming to 0.55 brightness.
- `speed`: 2, crossings per loop of the nearest shark (integer); 1 = one way
  only, wrapping off-screen. Farther sharks make at most as many, still whole.
  A fifth of every crossing is spent off-screen, so at the template's 20 s
  loop the nearest shark crosses in 8 s.
- `species`: `"classic"`, or `hammerhead`, `tiger`, `zebra`, `greathammer`,
  `mako`, `thresher`, `nurse`; `"mix"` = a different one per shark.
- `fish`: 0, the fraction of cells holding a one-cell fish; they gather in one
  school that drifts right → left, sways and wanders in place (try 0.015).
- `seed`: 1.
- ramp `: ; t % S X 8 # @`, bands 3. **409,246 bytes**.

### solid
One lit solid turning in place: a torus, a trefoil knot or a rounded cube,
ray-marched for every sample through a perspective camera and shaded by a key
light in front (Lambert plus a Blinn highlight). It turns a whole number of
times per loop about each axis, so the loop closes exactly. In ramp cells it
is about a dozen glyphs tall, the donut.c look; it is drawn for
[half-block cells](#half-block-cells), as in the gallery. A torus or a cube
reads at banner height, the knot only from some angles. Behind the taglines
a torus seen edge-on vanishes into the knockout for a moment.
- `shape`: `"torus"`, `"knot"` or `"cube"`.
- `x`, `y`: `null`, the centre ([Placement](#placement)). Keep the solid clear
  of the taglines or right behind them.
- `size`: 0.92, the diameter of the sphere the solid turns in, as a fraction
  of the height.
- `turns`: `[1, 0, 2]`, whole turns per loop about x (right), y (up) and z
  (into the banner), applied in that order (integers).
- `light`: `[-0.4, 0.5, -0.75]`, the direction towards the light, same axes.
- `ambient`: 0.15, the brightness of the side facing away from the light.
- `specular`: 0.35, the highlight's share of a fully lit sample; `shininess`:
  18, its exponent.
- ramp `. , - ~ : ; = ! * # $ @` (donut.c's), bands 3, gamma 1.
  **477,540 bytes**; 530,394 in half cells at `fontSize: 10, rowPitch: 12,
  dither: 4`.

### blackhole
A black hole and its accretion disc, seen from just above the disc. The light
is traced backwards from the eye along the paths it takes around the hole
(Schwarzschild geodesics), and the rest follows: the far side of the disc
arches over the shadow, its underside shows below it, and the side that comes
towards the eye is the brighter one. The camera stands still, so the rays are
traced once; the disc's streaks orbit, the inner ones faster. It is drawn for
[shape cells](#shape-cells); in half cells with `dither: 8` it is a clean
Bayer picture.
- `x`, `y`: `null`, the hole's centre ([Placement](#placement)). `size`: 0.5,
  the diameter of its shadow as a fraction of the height.
- `tilt`: 7, degrees the eye stands above the disc, 0 to 90 exclusive; `roll`:
  7.5, degrees the disc leans, its left end down.
- `spin`: 1, the left side comes towards the eye; -1, the right side.
- `inner`, `outer`: 3, 21, the disc's edges in Schwarzschild radii (at least
  1.5; below 24).
- `falloff`: 1.2, how fast the disc dims outwards; `beaming`: 3.2, how much
  brighter the approaching side is (0 = not at all); `contrast`: 4.8, of the
  streaks; `gain`: 1.2, the disc's brightness.
- `turns`: 1.2, orbits the inner edge makes per flow; `flows`: 1, times per
  loop the streaks are drawn out and replaced (integer).
- `stars`: 0.35, share of a 13 px lattice that holds a twinkling star; `seed`: 1.
- ramp ``.` :- ~= +* ?7 25 %0 &# 8@``, bands 3, gamma 1.15. **719,199 bytes**;
  561,760 in shape cells at `fontSize: 8, rowPitch: 9.5, fps: 8,
  loopSeconds: 8`.

The [`infall`](reveals.md#infall) reveal makes the taglines out of its disc, and the [`infall` exit](reveals.md#exits) draws them into the hole.

### eye
A reptile's eye that watches the text. Once a loop it turns to the letters and
its slit draws tight, then it turns back and blinks. Without text it looks to
one side and then to the other. Drawn for [shape cells](#shape-cells); the
`infall` [exit](reveals.md#exits) sends the letters into its pupil, and a loop
as long as a tagline's slot makes it blink as they are gone.
- `x`, `y`: `null`, the centre ([Placement](#placement)). `size`: 0.69, the
  height of the open eye as a fraction of the banner's.
- `slit`: 1; 0 = a round pupil. `pupil`: 0.17, half the pupil's width as a
  share of the iris' radius.
- `look`: 1, how far it turns to the text; 0 = it stares ahead. `blinks`: 1 a
  loop, or 0.
- `skin`: 1, the brightness of the scales around it; 0 = the eye alone.
  `seed`: 1.
- ramp = waves', bands 3, gamma 1. **933,200 bytes**; 567,279 in shape cells at
  `fontSize: 8, rowPitch: 9.5, fps: 8, loopSeconds: 8`.

### tornado
A funnel under a turning cloud, debris flying round it and dust at its foot.
Its streaks make whole turns per loop. Drawn for [shape cells](#shape-cells);
the `infall` reveal and [exit](reveals.md#exits) wind the letters round the
funnel.
- `x`: `null`, where it stands ([Placement](#placement)). `size`: 1, the
  funnel's width.
- `bend`: 1, how far it leans and sways; 0 = upright and still.
- `turns`: 4 per loop (integer). `debris`: 110 pieces.
- `cloud`: 1, the brightness of the cloud; 0 = none. `seed`: 1.
- ramp = waves', bands 3, gamma 1. **761,241 bytes**; 404,513 in shape cells at
  `fontSize: 8, rowPitch: 9.5, fps: 8, loopSeconds: 8`.

### jellyfish
A sea nettle swimming by whole pulses per loop. The bell is a thin shell in
three dimensions, as bright as it is thick to look through; the ruffled arms
and the tentacles are chains towed through the water, so they stream along the
way it came. A smaller one swims far off, specks drift past. Drawn for
[shape cells](#shape-cells); the `infall` [exit](reveals.md#exits) takes the
letters up its trail to the mouth.
- `x`, `y`: `null`, the middle of the whole animal, the bell a little ahead of
  it ([Placement](#placement)). `size`: 0.64, the bell's width as a fraction of
  the banner's height.
- `tilt`: 66, degrees its heading leans off straight up: 0 rises, 90 swims
  level; what it trails points towards the text.
- `pulses`: 3 per loop (integer).
- `tentacles`: 14. `others`: 1, the smaller ones, 0 to 2. `snow`: 120 specks.
  `seed`: 1.
- ramp = waves', bands 3, gamma 1. **792,316 bytes**; 475,668 in shape cells at
  `fontSize: 8, rowPitch: 9.5, fps: 8, loopSeconds: 8`.

### fire
Flames out of a fluid simulation: hearths flare up and die down along the
fuel, heat pulls the gas up, it curls, splits into tongues and cools, and the
sparks ride the same flow. Towards the end of the loop the fire is given the
fuel and the eddies it had before the start, so it burns back into its first
frame and nothing is faded over. Drawn for [shape cells](#shape-cells), and
livelier at `fps: 12`; the build takes two or three seconds, a long loop more. A
fire wider than six and a half banner heights goes on as its own mirror image.
- `x`: `null`, its middle ([Placement](#placement)). `width`: 0.42 of the
  banner at its foot; 1 = a wall of fire, more (up to 2) = its ends are out of sight.
- `size`: 1, how high the flames reach.
- `core`: 0, how bright the gas is behind a flame's front: 0 = dark over the fuel,
  which draws tongues, 1 = as bright as it is hot, which fills a surface, like the
  [letters](fonts.md#taglinefield).
- `sparks`: 160 per loop. `seed`: 1, another fire.
- ramp = waves', bands 3, gamma 1. **763,101 bytes**; 396,090 in shape cells at
  `fontSize: 8, rowPitch: 9.5, fps: 8, loopSeconds: 8`.

### The ten patterns
`aurora`, `ridges`, `currents`, `labyrinth`, `honeycomb`, `scales`, `mosaic`, `braid`, `strings` and
`helix` fill the whole banner behind text in the middle, and each brings the
[cells and the loop](#the-field-block) it is drawn for.

### aurora
Curtains of light in folds, bright along their lower edge, with rays rising
from it. All shades and no lines, so it is drawn for ramp cells; give it a
`gradient`.
- `curtains`: 3.
- `height`: 1, how high the rays reach.
- `speed`: 1, sways per loop (integer).
- `seed`: 6.
- ramp = waves', bands 3, gamma 1. **494,961 bytes**.

### ridges
The skylines of hills behind hills, coming closer as if one flew over them.
Each hides what is behind it.
- `lines`: 11.
- `height`: 0.42, of the highest hill, as a fraction of the banner's height.
- `speed`: 1, how often the land passes per loop (integer); below 0 = backwards.
- `seed`: 11.
- ramp `.: -~ += *o O0 #@`, bands 3, gamma 1. **585,048 bytes**.

### currents
Strokes carried along by a slow stream with eddies in it, each on a path of its
own that it runs down once a loop.
- `strokes`: 230, on a banner 880 × 240; a larger one gets more.
- `length`: 0.6, of a stroke, as a fraction of its path.
- `swirl`: 1, how much smaller the eddies are; 0.5 = twice as wide.
- `seed`: 4.
- ramp = ridges', bands 3, gamma 1. **644,258 bytes**.

### labyrinth
Winding walls that close, open and join each other while light passes over
them.
- `walls`: 34, about how many across the width (at least 2).
- `speed`: 1, how often a wave passes per loop (integer); 0 = the walls stand
  still and only the light moves.
- `light`: 1, waves of light per loop (integer); below 0 = the other way.
- `seed`: 2.
- ramp = ridges', bands 3, gamma 1. **653,408 bytes**.

### honeycomb
Hexagons. Light runs along their walls, and now and then a cell fills and
empties again.
- `size`: 0.036, half a cell's height as a fraction of the width (from 0.01).
- `light`: 1, waves of light per loop (integer); below 0 = the other way.
- `glow`: 0.3, the share of cells that fill up once a loop; 0 = none.
- `seed`: 5.
- ramp = ridges', bands 3, gamma 1. **722,609 bytes**.

### scales
Rows of overlapping arcs, the Japanese seigaiha. Rings travel outwards in every
scale, and light passes over them all.
- `size`: 0.105, how far a scale's rim is from its middle, in widths (from 0.01).
- `rings`: 3 in each scale; 0 = none.
- `speed`: 1, rings that leave a scale per loop (integer); below 0 = they come in.
- `light`: 1, waves of light per loop (integer).
- ramp = ridges', bands 3, gamma 1. **769,283 bytes**.

### mosaic
Eight-pointed stars with crosses between them, the khatam tiling of Central
Asia, with a smaller star turning in each and light passing over all of it.
- `size`: 0.165, a tile as a fraction of the width (from 0.01).
- `turns`: 1, eighths of a turn the inner stars make per loop (integer); 0 =
  they stand still.
- `light`: 1, waves of light per loop (integer); below 0 = the other way.
- ramp = ridges', bands 3, gamma 1. **670,415 bytes**.

### braid
Ropes plaited across the banner, over and under each other, with the strands of
each laid at a slant. The heaviest of the patterns; two ropes are lighter.
- `ropes`: 3 (at least 2). With 5 or more take a smaller `size`, 0.2 or less.
- `swings`: 1.5, of each rope over the width.
- `speed`: 1, swings per loop (integer); below 0 = the other way.
- `size`: 0.25, how thick a rope is, as a fraction of the height.
- ramp = ridges', bands 3, gamma 1. **828,838 bytes**.

### strings
Straight strings between turning rings. Each ring is turned against the next,
so the strings cross over to a waist halfway.
- `spans`: 4, from ring to ring over the width.
- `strings`: 12 (at least 2).
- `twist`: 0.33, turns from one ring to the next, -0.5 to 0.5: 0 = a tube,
  0.5 = the strings meet in one point.
- `speed`: 3, strings that pass per loop (integer); below 0 = the other way.
- ramp = ridges', bands 3, gamma 1. **715,277 bytes**.

### helix
A double helix turning across the whole banner, with rungs between its strands.
The strand in front is the brighter one.
- `turns`: 2, over the width.
- `speed`: 2, turns per loop (integer); below 0 = the other way.
- `size`: 0.8, as a fraction of the height.
- `rungs`: 13 to a turn; 0 = none.
- ramp = ridges', bands 3, gamma 1. **545,205 bytes**.

## Writing your own

**A `sample` function** (in your config, no code changes):

```js
field: {
  // x, y = cell centre in banner px; t = seconds into the loop.
  // Must be periodic over loopSeconds (here 20 s) or the seam warning fires.
  sample: (x, y, t) => 0.5 + 0.5 * Math.sin(x / 60 + (2 * Math.PI * t) / 20),
  // A function that lights every cell writes more bytes than the waves preset
  // (this one is about 1 MB at the template size with three bands): one band
  // or a shorter loop makes it lighter.
  bands: 1,
}
```

The value is used as is: no gamma, clamped to [0, 1] by the quantiser.

**A preset** of your own, with a name and options like the ones above, is a
[plugin](plugins.md#fields): `ascii-banner new field <name>` writes one that
works, and `ascii-banner dev` shows it while you change it.
