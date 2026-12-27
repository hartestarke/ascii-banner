# Reveals

How each tagline appears is a pluggable **reveal preset**; the [gallery](gallery/README.md#reveals) renders each one small. Every preset obeys the same contract:

- tagline *p* owns the slot `[p × (seconds + hold), (p + 1) × (seconds + hold))` of the tagline loop and is fully hidden outside it;
- it reveals over `seconds`, then holds **settled** for `hold` (less the [exit](#exits), if there is one), and the settled line is pixel-identical whichever preset drew it;
- the knockout (the field cleared around the letters, `tagline.knockout`) opens only where text is visible;
- under `prefers-reduced-motion` the first tagline shows settled, with its knockout, and the others stay hidden;
- CSS animations only, deterministic output (the same config always gives the same bytes).

## Config

```js
reveal: {
  preset: "scramble", // "scramble" | "decrypt" | "typewriter" | "wipe" | "dissolve" | "fall" | "glitch" | "infall" | "none"
  seconds: 2.2,       // seconds a line spends revealing
  hold: 5.8,          // seconds a settled line holds before the next one starts
  fps: 20,            // step rate of stepped reveals (round(seconds × fps) ticks)
  pool: null,         // noise glyphs of scramble, decrypt and glitch; null = the field's ramp
  options: {},        // the preset's own knobs, merged over its defaults
  exit: { preset: "none", seconds: 1.8, fps: 10, options: {} }, // how the line leaves: see Exits
},
```

`options` takes only the chosen preset's keys: an unknown key is an error that names the preset, and each value must have the default's type. Leave a key out to keep its default.

**Colour.** `tagline.color` (`#rrggbb`, `null` = `accent`) or `tagline.gradient` (2–8 stops, top → bottom) paints the letters and everything a preset draws in letter colour: the scramble and decrypt noise, glitch's noise flashes and the typewriter cursor. `tagline.shadowColor` (`null` = as the letters) paints the shadow strokes (`tagline.shadowGlyphs`), still at `tagline.shadowAlpha`. Left at `null`, the whole banner stays in the one `accent` hue, which is what keeps it theme-neutral on GitHub ([Fields → Colours](fields.md#colours)). The [gallery](gallery/README.md#colours) has a two-tone sample.

**Noise glyphs.** `pool` is what scramble's noise band, decrypt's noise and glitch's flashes draw from: a glyph set name (`classic`, `digits`, `dots`, `squares`, `shapes`, `shade`, `binary`, `lines`, `shape`; see [fields.md](fields.md#the-field-block)) or a string of your own glyphs, spaces ignored, each one in the font. `null` takes the field's ramp, so the noise matches the field: over `field.preset: "rain"` that is vertical bars only, and `pool: "classic"` gives the line the mixed ASCII noise of the default banner instead. The other presets draw no noise and ignore it. The [gallery](gallery/README.md#glyph-sets) shows each set as field and noise.

**Legacy `decode`.** Configs written before presets existed used a top-level `decode: { seconds, hold, fps, noiseFrames, lead, leadVar, rag, ragTicks, burst, noiseAlpha }`. It still works and means `preset: "scramble"`: `seconds`/`hold`/`fps` go to `reveal`, the rest to `options`. Giving both `decode` and `reveal` is an error.

Sizes below are for the template config (3 taglines, 880 × 240, default options). "Reveal" counts what the preset adds on top of the same banner with no taglines (728,020 bytes). Keyframe counts leave out the field's one. Past 1,048,576 bytes a banner of that height builds with a warning, past three times that it fails (`budget.maxBytes: null`).

| preset | file bytes | reveal bytes | reveal @keyframes |
| --- | ---: | ---: | ---: |
| scramble | 781,507 | 53.5 KB | 13 |
| decrypt | 818,290 | 90.3 KB | 9 |
| typewriter | 748,395 | 20.4 KB | 9 |
| wipe | 756,974 | 29.0 KB | 3 |
| dissolve | 762,281 | 34.3 KB | 18 |
| fall | 786,075 | 58.1 KB | 26 |
| glitch | 760,745 | 32.7 KB | 12 |
| infall | 1,022,319 | 294.3 KB | 3 |

## scramble (default)

The line decodes left to right behind a torn front. Each figlet row steps in whole columns along a shared, uneven pace with its own bounded wander. A band of cycling noise glyphs (`pool`) runs ahead of the settled text.

| option | default | meaning |
| --- | --- | --- |
| `noiseFrames` | `6` | distinct scramble frames cycled during the reveal |
| `lead` | `16` | columns of scramble running ahead of the settled text |
| `leadVar` | `0.35` | per-row spread of `lead`, as a fraction of it, in [0, 1) |
| `rag` | `3` | columns a row's front may stray either side of the mean front |
| `ragTicks` | `3` | ticks between a row's wander knots; lower = twitchier |
| `burst` | `0.85` | pace jitter: 0 = even, 1 = from a stall to a double step |
| `noiseAlpha` | `0.65` | alpha of the not-yet-decoded glyphs |

781,507 bytes, 13 keyframes.

## decrypt

From its first tick the whole line is noise (`pool` glyphs cycling every tick), and the cells lock into their glyphs in a left-to-right sweep that is ragged cell by cell: every inked cell belongs to one of `lanes` interleaved lanes, each lane's front sweeps the line at an uneven pace, and the fronts trail one another by `spread` columns, so inside that zone locked and still-cycling cells mix. Each lane is a copy of the rows holding only its cells (blank elsewhere), clipped on either side of its front. The fronts are shared by every tagline (one set of keyframes), so a shorter line finishes locking earlier in its `seconds`, as under scramble. The knockout is open for the whole slot, since the noise shows the line's shape from the start.

| option | default | meaning |
| --- | --- | --- |
| `lanes` | `3` | interleaved lanes a cell can belong to, 1 to 6; more lanes = finer grain and more bytes, since each is a copy of the line |
| `spread` | `10` | columns between the first lane's front and the last's: the width of the zone where locked and noise cells mix |
| `wander` | `2` | columns a lane's front may stray from its mean |
| `burst` | `0.5` | pace jitter: 0 = even, 1 = from a stall to a double step |
| `noiseFrames` | `6` | distinct noise frames cycled during the reveal |
| `noiseAlpha` | `0.65` | alpha of the not-yet-locked glyphs |

818,290 bytes, 9 keyframes. The lane copies cost bytes: `lanes: 2` is 796,375 bytes, `noiseFrames: 4` 804,060, both together 786,611, `lanes: 4` 839,696. With `pool: "shade"` the noise is solid blocks (831,790 bytes).

## typewriter

The line is typed letter by letter. Each character of the tagline, space included, is one keystroke that shows its whole figlet glyph, every row at once, and a cursor block sits right after the last typed letter. Keystrokes land on reveal ticks at uneven intervals over `seconds`, the same ones on every build, and the last lands as the line settles; with fewer ticks (`seconds × fps`) than characters, several share a tick. Where `tagline.layout` fits or smushes two letters together, the columns they share show with the first. A tagline of several lines is typed one line after another. The knockout follows the typed text and the cursor.

| option | default | meaning |
| --- | --- | --- |
| `cursor` | `"█"` | one character drawn down every row after the last typed letter; `""` = no cursor. It must exist in the font (the bundled one has the box and block glyphs) |
| `blink` | `0` | 0 = the cursor leaves when the line settles; > 0 = it stays and blinks with this period (seconds) during the hold |
| `jitter` | `0.5` | spread of the keystroke intervals, in [0, 1]: 0 = even, 1 = from almost nothing to twice the mean |

748,395 bytes, 9 keyframes (3 per tagline).

## wipe

One window per tagline sweeps over the line, and the knockout shares the window. The window is a mask rect that scales from zero about the edge the wipe starts from, so one keyframes set serves every line.

| option | default | meaning |
| --- | --- | --- |
| `direction` | `"right"` | way the edge travels: `"right"`, `"left"`, `"down"`, `"up"`, `"center"` (opens outwards), `"edges"` (closes inwards) |
| `steps` | `0` | 0 = smooth linear sweep; *n* > 0 = *n* discrete steps |

756,974 bytes, 3 keyframes.

## dissolve

Glyph cells switch on in ordered-dither order until the line is whole. Each tagline's mask is filled with a `<pattern>` of matrix × matrix cells, one glyph cell each, aligned to the tagline grid. Every pattern cell is a white rect that turns opaque at its threshold tick, so there are matrix² animations however long the text is. Firefox does repaint animated pattern children. The knockout uses the same mask.

| option | default | meaning |
| --- | --- | --- |
| `matrix` | `4` | dither tile in cells: `2`, `4` or `8` (4, 16 or 64 switch-on steps) |
| `order` | `"bayer"` | `"bayer"` = ordered dither; `"random"` = shuffled thresholds |

762,281 bytes, 18 keyframes (matrix 8: 775,991 bytes, 45 keyframes).

## fall

Glyph groups drop into place with an ease-out, their start times staggered left to right, and the knockout copies drop with them.

| option | default | meaning |
| --- | --- | --- |
| `from` | `"top"` | `"top"`, `"bottom"`, or `"scatter"` (each group picks top or bottom and a drop distance) |
| `group` | `"letter"` | `"letter"` = runs of inked columns between blank ones. Fonts that butt letters together (like the bundled ANSI Shadow) leave fewer runs than letters, so those runs are cut into 6-column chunks. `"column"` = every inked column falls on its own |
| `stagger` | `0.6` | fraction of `seconds` the start times spread over, in [0, 1] |

786,075 bytes, 26 keyframes. `group: "column"` is the heaviest option: 882,319 bytes at the template size.

## glitch

The line appears at once. Then, for `seconds`, a few rows per tick jump sideways by whole columns, the jumps dying out, while short flashes swap the line for scramble noise. It settles exactly on the grid. The knockout follows the row jumps and stays open through the flashes.

| option | default | meaning |
| --- | --- | --- |
| `slices` | `3` | rows displaced per tick |
| `shift` | `2` | largest jump in columns, decaying to 0 over `seconds` |
| `flashes` | `4` | one-tick noise flashes during the reveal; 0 = none |
| `noiseAlpha` | `0.65` | alpha of the noise glyphs |

760,745 bytes, 12 keyframes.

## infall

The letters are matter in orbit around the point the field is drawn around: the hole of [`blackhole`](fields.md#blackhole), the pupil of `eye`, the funnel of `tornado`, the mouth of `jellyfish`, the foot of `fire`, the middle of `vortex`, `interference` and `solid`, or a spot beside the text for a field that has none. A line streams out of the disc over `seconds` and settles left to right, circling with the disc. The [`infall` exit](#exits) is the way back.

| option | default | meaning |
| --- | --- | --- |
| `turns` | `0.9` | orbits a letter makes on its way |
| `stagger` | `0.5` | share of the time between the first letter's start and the last one's, in [0, 1) |
| `pull` | `2.4` | how slowly a letter gets going and how fast it ends; 1 = steady |

Unlike the others it is a baked flipbook, one frame per tick of `fps`, drawn in the glyphs of [shape cells](fields.md#shape-cells). That makes it light to play and heavy to store, about 3 KB a frame: 1,022,319 bytes on the template. Give it `fps: 8` to `12` and a short field loop, as in [the example](examples/blackhole-infall.config.mjs) (3 two-line taglines, with the exit, 943,779 bytes).

## none

No reveal: each line shows settled for its whole slot (`seconds + hold`, the same rhythm as the other presets) and cuts straight to the next, its knockout open with it. A single tagline never animates, so over no field or a still one the banner is a static image ([Text only, field only, a still field](fields.md#text-only-field-only-a-still-field)). No options; `pool` is unused.

On the template (three taglines) it adds 14 KB and one @keyframes to the bare field; a single tagline adds neither keyframes nor animation.

## Exits

By default a settled line stays to the end of its slot and cuts to the next. `reveal.exit` takes it away over the last `seconds` of its `hold` instead, whichever reveal brought it:

```js
reveal: { preset: "scramble", exit: { preset: "infall" } }, // decodes, holds, falls into the hole
```

| key | default | meaning |
| --- | --- | --- |
| `preset` | `"none"` | `"infall"` or `"none"` |
| `seconds` | `1.8` | how long it takes, at most `hold`; 0 = no exit |
| `fps` | `10` | its own frame rate, since every frame is stored (about 3 KB each) |
| `options` | the preset's | merged over its defaults |

**infall** draws the line into the same point the reveal of that name takes it from. The side nearest the hole comes loose first; the letters break up into filaments and dust, swing round in front of the hole and are gone. Options: `turns`, `stagger` and `pull`, as [above](#infall). On the template it adds 123.3 KB to the default scramble (904,818 bytes).

An exit is a module in `src/exits/`, registered in `src/exits/index.mjs`, where its contract is written down. It draws only what the line turns into: the renderer takes the settled line and its knockout away around any reveal, so a reveal preset knows nothing of exits.

## Writing a preset

A preset is a module in `src/reveals/` registered in `src/reveals/index.mjs`. It exports `{ defaults, validate(options, v), render(ctx) }`. Field presets validate the same way: `v` comes from `optionChecks` in `src/config.mjs` (`check`, `positive`, `nonNeg`, `unit`, `fraction`, `posInt`, `int`, `oneOf`), and every error names the option's full path.

- `render` returns `{ defs, css, overlay, knockout, reducedMotionCss: { stop, settle }, extraGlyphs }`.
- `ctx` is documented at `renderReveal` in `src/svg.mjs`. A preset that works letter by letter takes the columns from `ctx.lines` (each line's rows, and each of its characters' column span), since fitted, smushed and butted figlet letters leave no blank column between them.
- Prefix every class and id with the preset's own letters so it can't collide with another preset or the field.
- Hide with transforms, clips or masks, never with visibility on nested groups.
- Put the per-slot delay rules after the `animation` shorthands, because the shorthand resets the delay.
