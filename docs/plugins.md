# Plugins

A plugin adds fields, reveals, exits, glyph sets, fonts and palettes of your own. They are used by name, like the bundled ones, and one file is enough to share them.

- [Start from a working one](#start-from-a-working-one)
- [What a plugin is](#what-a-plugin-is)
- [Fields](#fields), [reveals](#reveals), [exits](#exits)
- [Glyph sets, fonts, palettes](#glyph-sets-fonts-palettes)
- [Options](#options)
- [When something is wrong](#when-something-is-wrong)
- [Sharing one](#sharing-one)

## Start from a working one

```sh
npx --yes github:hartestarke/ascii-banner new field pulse    # or: new reveal <name>, new exit <name>
npx --yes github:hartestarke/ascii-banner dev                # the banner in the browser, new with every save
```

`new` writes `pulse.mjs`, a plugin that builds as it is, and prints the two lines your `banner.config.mjs` needs for it. Change numbers, watch what they do. [This example](examples/three-plugins.config.mjs) is made of the three files `new` writes.

The strip at the foot of the preview shows how much of a line is there from second to second. Drag it to look at one moment, or play it slowly; the row below does the same for the loop of the field.

## What a plugin is

A plain object with a name and any of six kinds of things, each by name:

```js
// banner.config.mjs
const mine = {
  name: "mine", // small letters, digits and hyphens
  fields: {
    // The smallest there is: stripes going to the right.
    stripes: {
      defaults: {},
      ramp: "beads",
      bands: 1,
      make: (g, o, cfg, { TAU }) => (col, row, f) => 0.5 + 0.5 * Math.sin(TAU * (col / 12 - f / g.NF)),
    },
  },
  glyphSets: { beads: ". o O @" },
};

export default {
  plugins: [mine],
  taglines: ["hello"],
  field: { preset: "stripes" },
};
```

It can stand in the config, as here, or in a file the config imports. It needs no imports of its own: the helpers the bundled presets are written with come as `lib`. So it works wherever the file lies, with nothing installed.

A name has to be new: neither a bundled entry of that kind nor another plugin may have it.

## Fields

A field is a brightness, 0 to 1, for every cell of every frame. Glyphs, colours, dither, half blocks and [shape cells](fields.md#shape-cells) are taken care of.

| key | | |
| --- | --- | --- |
| `defaults` | required | its [options](#options) |
| `ramp` | required | glyphs from dark to bright, a space between the levels; or the name of a glyph set |
| `bands` | required | steps of opacity the ramp is drawn in: 1, 2 or 3 |
| `make(g, o, cfg, lib)` | required | runs once, returns `(col, row, f) => brightness` |
| `gamma` | 1.35 | above 1 darkens the dark side |
| `look` | | `{ cells, fontSize, rowPitch, fps, loopSeconds }`, any of them, for those the config leaves out. Lines a few px wide need `{ cells: "shape", fontSize: 8, rowPitch: 9.5, fps: 8, loopSeconds: 8 }`, or they fall between large cells; soft shades need none. Without a `rowPitch` the rows go with the `fontSize` |
| `validate(o, v)` | | checks the options |
| `inside` | | defaults that differ [inside letters](fonts.md#taglinefield), where a pattern has to be denser |
| `place(text, lib)` | | for a field with one subject: where that goes beside the text |
| `scene` | `false` | `true` if it is nothing but its subject, so next to cards it stays in the header |
| `focus(g, o, lib)` | | the point it is drawn around, for the reveal and the exit `infall` |

`g` is the grid: `COLS` × `ROWS` cells of `PX` × `PY` px, the first row `y0` px from the top, on a banner of `W` × `H` px; `NF` is the number of frames in the loop. With `cells: "half"` or `"shape"` the grid is finer: do not count on a number of columns, ask `g`.

**The loop has to close.** Frame `NF` must look like frame 0, so everything makes a whole number of turns in `t = f / g.NF`. If it does not, the build warns that the brightness jumps where the loop wraps. With `field.fps: 0` there is one still frame, and `f / g.NF` is still its place in the loop.

**The same config has to give the same banner.** No `Math.random()`, no clock: `rnd()` and `jitter()` are what chance is made of here.

What moves by itself is easier to draw frame by frame:

```js
// comet.mjs
export default {
  name: "comet",
  fields: {
    comet: {
      defaults: { x: null, y: null, size: 1, tail: 40 },
      ramp: ". : * o O @",
      bands: 3,
      gamma: 1,
      validate(o, v) {
        v.spot(); // x and y: from 0 to 1, or null
        v.positive("size");
        v.posInt("tail");
      },
      // Text at the left leaves the right to it, and the other way round.
      place: (text, lib) => lib.beside(0.75)(text),
      focus: (g, o) => ({ x: o.x * g.W, y: o.y * g.H, radius: 20 * o.size }),
      make(g, o, cfg, { TAU, dot, perFrame }) {
        const reach = 0.36 * g.H;
        // perFrame() asks once a frame, t from 0 to 1, for the brightness of all cells, row by row.
        return perFrame(g, (t) => {
          const cells = new Float32Array(g.COLS * g.ROWS);
          for (let k = o.tail; k >= 0; k--) {
            const a = TAU * (t - (0.6 * k) / o.tail);
            const light = (1 - k / (o.tail + 1)) ** 2;
            dot(cells, g, o.x * g.W + 2 * reach * Math.cos(a), o.y * g.H + reach * Math.sin(a), 16 * o.size * (0.3 + 0.7 * light), light);
          }
          return cells;
        });
      },
    },
  },
};
```

```js
// banner.config.mjs
import comet from "./comet.mjs";

export default {
  plugins: [comet],
  palette: "glacier",
  taglines: ["Halley"],
  tagline: { x: 0 },
  field: { preset: "comet", cells: "shape", loopSeconds: 6, stillAt: 2 },
};
```

With `place`, `x` and `y` are `null` in `defaults` and are filled in before `make` runs. It gets the middle of the text as `{ x, y }` in fractions of the banner, or `null` if there is none, and returns `{ x, y }`, both of them, in the same measure. Draw for text at the left: when it is at the right, the field is mirrored.

`focus` returns `{ x, y, radius }` in px of the banner. A disc that lies at a slant around the point has `squash` (how flat, 1 = round), `cos` and `sin` of its angle, and `spin`, 1 or -1.

`lib` for fields:

| | |
| --- | --- |
| `TAU` | a whole turn, 2π |
| `space(g)` | `x(col)`, `y(row)`: cells in widths of the banner on both axes, so circles are round; `cx`, `cy` the middle; `at(o)` = `{ cx, cy }` of the options `x` and `y` |
| `perFrame(g, build)` | a sampler over `build(t, f)`, a list of `COLS * ROWS` numbers for each frame |
| `dot(cells, g, x, y, r, light)` | a soft round dot into such a list, everything in px; the brighter wins |
| `stroke(cells, g, x0, y0, x1, y1, width, light, light1)` | a straight line into such a list, everything in px, its light going from `light` to `light1` if that is given |
| `pen(g, width)` | `(far) => light`: how much of a line `width` px wide is in a cell whose middle is `far` px from the line's, for lines you have a distance to |
| `rnd(...ints)`, `jitter(i)` | chance from 0 to 1 that is the same every time for the same whole numbers |
| `noise(x, y, seed, periodX, periodY)` | smooth noise from 0 to 1; a period in whole cells makes it close |
| `smooth(a, b, v)` | 0 at `a`, 1 at `b`, eased between them; `a` may be the larger |
| `clamp(v, lo, hi)`, `mix(a, b, t)`, `frac(v)` | the usual |
| `beside(x, behind)` | a `place`: at `x` beside text at the left, mirrored at the right, at `behind` under text in the middle |

A function in the config itself, [`field.sample`](fields.md#writing-your-own), is enough for a field you need once.

## Reveals

A README runs no scripts, so a reveal is markup and CSS keyframes. `render(ctx)` returns the pieces, and `new reveal <name>` writes one with every part of it explained.

| key | |
| --- | --- |
| `defaults`, `validate(o, v)` | its [options](#options), and their checks |
| `render(ctx)` | returns `{ defs, css, overlay, knockout, reducedMotionCss: { stop, settle }, extraGlyphs }` |

- `overlay` is the letters, `knockout` the same shapes for the hole they make in the field: whatever moves the one has to move the other. `css` is for both, `defs` for clips and masks.
- `reducedMotionCss` is for who asks for less motion: `stop` lists the selectors that stand still, `settle` has the rules that show the first line in its place.
- `extraGlyphs` are characters drawn besides the letters' own. The build checks that the font has them.
- `{ ...lib.EMPTY, css, overlay }` leaves the rest empty. With no taglines, return `lib.EMPTY`.

Tagline `p` has the slot from `p * SLOT_T` to `(p + 1) * SLOT_T`: hidden, then coming for `cfg.reveal.seconds`, then as it is until the slot ends. An exit and the [depth](fonts.md#taglinedepth) of the letters are put on top for you.

`ctx` has, among other things (all of it is written down at `renderReveal` in [`src/svg.mjs`](../src/svg.mjs)):

| | |
| --- | --- |
| `o`, `cfg` | the options; the whole config, defaults filled in |
| `figs[p]` | the rows of text that are tagline `p` |
| `lines[p]` | its lines: the row each starts `from`, its `height`, and `spans`, the columns `[a, b)` of each character. The height is that of the font, so the last line may end under the last row of `figs[p]`; a row that is not there is `""` as markup |
| `layout` | `TROWS` rows of `TPY` px, columns of `TPX` px, `rowY(i)` = the middle of row `i`; `SLOT_T`, `TDUR` = all slots together, s; `NT` ticks of the reveal, `tickT(k)` = when tick `k` is |
| `H`, `W`, `CUT` | the header in px, and how wide the hole is cut around the letters, 0 = no hole |
| `rowText(p, i)`, `textRows(p)` | a settled row as markup, all of them |
| `rowKnock(p, i)`, `knockRows(p)` | the same for the hole; [in `knockout` alone](#the-hole) |
| `wrap(p, body)` | `body` moved to where tagline `p` is |
| `runs(text, p, i)` | text of row `i` in the tones of its letters and shadow |
| `fill(alpha)` | the CSS that paints as the letters are painted |
| `pool` | the glyphs of `reveal.pool`, for noise |
| `pct(s)` | seconds as a percentage of `TDUR`, for keyframes |
| `delays(cls)` | rules that delay `.cls1`, `.cls2` … to their slots, `.cls0` needs none; they go after the `animation` rules |
| `jitter(i)`, `num(v)`, `num2(v)`, `esc(text)` | chance from 0 to 1; numbers with one and two decimals; text for XML |

Rules that keep it whole:

- Start every class, keyframe and id with a name of your own, `x-<name>`.
- Hide by moving out of sight, `lib.offCanvas(H)`. What is inside a hidden parent can show through `visibility`.
- Paint with `ctx.fill()`, `ctx.runs()` and the class `tx` alone. Under [`tagline.field`](fonts.md#taglinefield) the letters are a mask, and a colour of its own is lost.

`lib` for reveals:

| | |
| --- | --- |
| `EMPTY` | a result with nothing in it |
| `keyframes(name, stops)` | `@keyframes` from `[percent, declarations]` pairs in order of time |
| `animate(name, TDUR)` | `.name{animation: …}` over the whole loop; every stop holds until the next |
| `slideKeyframes(ctx, name, at, tail)` | keyframes of `at(k)`, a declaration for each tick, then `tail` from the end of the slot |
| `offCanvas(H)` | the declaration that hides |
| `swapCss(ctx, prefix)` | swaps a masked layer, `<prefix>l`, for a plain one, `<prefix>s`, once the line has settled |
| `margins(layout, CUT)`, `rowsBox(layout, MY)` | `{ MX, MY }`, the room to leave beside and above the letters for a clip or a mask, and `{ top, bottom, height }` of the rows with it, px inside `wrap` |
| `shuffle(n, rand)`, `noiseRow(row, pool, rand)` | an order of 0 to n - 1; a row with noise in place of its letters |
| `checkCursor(o, v)` | the check of an option `cursor`: one character or `""` |
| `KNOCKED` | the selector of the hole while an exit runs |

### The hole

The hole is a mask over the field, and text in a mask is black with a stroke `CUT` wide: a rule of the banner paints it so. That rule has two sides:

- What `rowKnock` and `knockRows` return cuts where it stands itself in `knockout`. Put it in `defs`, and a `<use>` of it cuts nothing.
- In a mask of your own, draw shapes: text in it would be black as well.

To move single letters, repeat the rows for each, in a window of its own: a `<g>` that moves, in it one with a `clip-path` over the columns `spans` gives, `CUT` wider all round for the hole.

## Exits

An exit takes the settled line away over the last `reveal.exit.seconds` of its slot. The line itself goes without your help: you draw what takes its place, tick by tick.

`render(ctx)` returns:

| | |
| --- | --- |
| `frames(p)` | the markup of tagline `p` for the exit |
| `css`, `stop`, `extraGlyphs` | as for a reveal; `stop` is the list of selectors itself |
| `knockOut` | for how many seconds more the field stays off the place of the letters |

`ctx` is that of a reveal, with `o` = the options of the exit, `exitSeconds`, `exitTicks` and `leaves`, the second of the slot it starts at. `lib` has all a reveal's has, and:

| | |
| --- | --- |
| `inked(ctx, p)` | the cells of tagline `p`: `{ i, c, glyph }`, row, column and glyph |
| `cellFrames(ctx, pieces, cls)` | `{ frames, css }` from what each cell shows when: `pieces[p]` is a list of `{ i, c, glyph, from, to, look }`, in ticks; `look` is a class of yours, and without it the piece looks like the letters |
| `closeHole(ctx, cls, at)` | lets the field back in piece by piece instead of at once. `at(p, k)` says what is left of the hole at tick `k`: `{ alpha }` of all of it, or `{ open: [[x0, y0, x1, y1], …] }`, the boxes it is still open in, px inside `wrap`, `open: null` = everywhere. It returns `{ defs(p), css, stop }`: put `defs(p)` before the markup of `frames(p)`, and the others to your own |
| `flipbook(ctx, frames, p, start, tick, cls)`, `flipCss(ctx, tick, cls)` | markup of your own as frames, and the CSS they need |

A whole one:

```js
// melt.mjs
const CLS = "x-melt"; // every class starts with a name of its own

export default {
  name: "melt",
  exits: {
    melt: {
      defaults: { rows: 3 },
      validate: (o, v) => v.posInt("rows"),
      render(ctx) {
        const { o, figs, exitTicks: N, exitSeconds, jitter, lib } = ctx;
        // Each column runs down at a pace of its own.
        const pieces = figs.map((_, p) => lib.inked(ctx, p).flatMap(({ i, c, glyph }) => {
          const pace = (o.rows * (0.4 + 0.6 * jitter(c))) / N;
          const steps = [];
          for (let k = 0; k < N; k++) {
            const row = i + Math.floor(k * pace * (k / N) * 2);
            if (steps.at(-1)?.i === row) steps.at(-1).to = k + 1;
            else steps.push({ i: row, c, glyph, from: k, to: k + 1 });
          }
          steps.at(-1).to = Math.max(steps.at(-1).from + 1, N - Math.floor(4 * jitter(c + 31)));
          return steps;
        }));
        const { frames, css } = lib.cellFrames(ctx, pieces, `${CLS}-f`);
        return { frames, css: `\n${css}`, stop: [`[class^=${CLS}]`], extraGlyphs: "", knockOut: exitSeconds };
      },
    },
  },
};
```

```js
// banner.config.mjs
import melt from "./melt.mjs";

export default {
  plugins: [melt],
  taglines: ["ice cream", "in the sun"],
  tagline: { font: "sans" },
  field: { preset: "caustics" },
  reveal: { hold: 4, exit: { preset: "melt", seconds: 1.5 } },
};
```

## Glyph sets, fonts, palettes

These are data, and need no code:

```js
// house.mjs
export default {
  name: "house",
  // For field.ramp and reveal.pool. A name is two small letters or more.
  glyphSets: { tally: "' | ‖ #" },
  // For tagline.font. A path here is relative to the config; this one, to the plugin.
  fonts: {
    logo: { file: new URL("./logo.ttf", import.meta.url), rows: 9, ink: "blocks", shadow: "line" },
  },
  // For `palette`: every list has 2 to 8 colours.
  palettes: {
    brand: {
      accent: "#7A5C1E", // what has one colour: the cards
      letters: ["#B08A2E", "#7A5C1E"], // from the top of a line to its bottom
      field: ["#8C8C4A", "#B08A2E", "#A0522D"], // across the width
      inside: ["#4A3810", "#7A5C1E", "#B08A2E", "#D9B65C"], // tagline.field, and scenes: dark to bright
    },
  },
};
```

```js
// banner.config.mjs
import house from "./house.mjs";

export default {
  plugins: [house],
  palette: "brand",
  taglines: ["Our house"],
  tagline: { font: "logo" },
  field: { ramp: "tally" },
};
```

- A font takes `file`, `shadow` and, for a `.ttf`, `rows` and `ink`; for a `.flf`, `layout` and `shadowGlyphs`. They are the defaults of the [keys of the same name](fonts.md).
- Every glyph has to be in the banner's embedded font: ASCII, box drawing, blocks, geometric shapes, and [further letters and signs](../fonts/NOTICE.md). The build names one that is not.
- A banner stands on white and on near-black alike: look at a palette on both, `dev` shows them side by side.

`ascii-banner fonts --config banner.config.mjs --sample "Hello"` sets a sample in your fonts too, and `ascii-banner presets --config banner.config.mjs` lists everything the config can name.

## Options

`defaults` are the options of a preset and their types: a config that gives another type, or a key that is not there, is stopped with an error. A default of `null` stands for "work it out": it takes any value, and `validate` has to look at it.

`validate(o, v)` says the rest. The checks of `v` take the name of an option and word the error themselves:

| | |
| --- | --- |
| `positive`, `nonNeg` | > 0, ≥ 0 |
| `unit`, `fraction` | from 0 to 1; the same without 0 |
| `int(key, min, hint)`, `posInt` | a whole number, at least `min`; at least 1 |
| `within(key, { min, max, above, below, integer }, hint)` | from `min` to `max`, beyond `above`, short of `below`: whichever you give |
| `oneOf(key, values)` | one of a list |
| `spot()` | the `x` and `y` of a field with a place |
| `check(ok, key, message)` | anything else |

A field also has `v.field`, the `field` block of the config.

## When something is wrong

- A plugin of the wrong shape is an error with the path: `plugins[0].fields.pulse.make: must be a function, got undefined`.
- When its code throws, or returns something else than it should, the error names the plugin and the preset, and under it is the stack down to your own line. `dev` shows it over the last banner that built.
- Markup has to be well-formed XML, CSS too: write `&amp;` for `&`, `&lt;` for `<`, close every tag. A browser shows nothing at all of an SVG with one slip in it, so the build stops at it and says where.
- `field preset "pulse" is not periodic over the loop` is a warning: something in it does not make whole turns.
- A banner over 1 MiB gets a warning, over 3 MiB it fails. What costs is cells that are drawn times frames: a darker field, fewer `bands`, a shorter loop.

## Sharing one

A plugin is one file: send it, or put it in a repository, and whoever wants it copies it next to their config. As an npm package it is `import pulse from "the-package"` and has to be installed where the config is, in the workflow that rebuilds the banner too.

Before you do:

- look at it on both pages, and at phone size;
- play the end of the loop: does it jump?
- turn on `motion reduced` in the preview: is the first line there, and still?
- give each option a value that makes no sense, and read the error;
- try it with another font, two lines, an exit, and `tagline: { field: { preset: "fire" } }`.

Good enough for everyone? [CONTRIBUTING.md](../CONTRIBUTING.md) says how a preset gets into the tool. Before 1.0 a minor version may change `lib` and `ctx`; the [changelog](../CHANGELOG.md) will say so under **Breaking**, and a config that pins `#vX.Y.Z` stays as it is.
