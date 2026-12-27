<img src="banner.svg" width="880" alt="ascii-banner demo: a drifting ASCII wave field with decoding block-letter taglines">

# ascii-banner

Your project's name over a moving pattern of characters, or beside a black hole: an animated ASCII banner for your GitHub README, baked into one self-contained SVG. README images allow no JavaScript, so every frame is computed when you build it and CSS plays them.

One config file says how it looks. Twenty-seven field presets move behind the text, or inside the letters; eight reveals bring it in and seven exits take it away; thirty-two fonts are bundled and any TrueType font works, flat, in a gradient or in 3D; nine glyph sets, twelve palettes. [Info cards](#info-cards) of you or your repositories come out of the field with live numbers from GitHub. Zero dependencies, Node ≥ 20.

[Make one in the browser](https://hartestarke.github.io/ascii-banner/) · [Quick start](#quick-start-a-template-repo) · [Pick a look](#pick-a-look) · [Make your own](#make-your-own) · [Config reference](#config-reference) · [Docs](#docs)

## Examples

Thirteen looks from [`docs/examples/`](docs/examples), each in colours of its own; open a line for its config, `npm run examples` rebuilds them.

### A pattern behind the text

These fill the whole banner, with the text in the middle or without any (`taglines: []`). A name over a pattern takes this much, and [this](docs/fields.md#when-the-text-is-hard-to-read) helps where the two get in each other's way:

```js
// banner.config.mjs, all of it
export default {
  taglines: ["your project"],
  palette: "lagoon",
  tagline: { font: "sans" },
  field: { preset: "honeycomb" }, // or labyrinth, ridges, helix, ...
  reveal: { preset: "none" }, // the name simply stays; without this line it comes out of noise every 8 s
};
```

<img src="docs/examples/helix-decrypt.svg" width="880" alt="a dusty pink double helix turns across the whole banner behind “Life is code”, whose letters lock in out of noise and are deleted by a cursor">

<details>
<summary><code>helix</code> field, <code>decrypt</code> reveal, <code>erase</code> exit</summary>

```js
export default {
  palette: "sakura",
  taglines: ["Life is code", "Four letters", "Read, copy"],
  tagline: { font: "sans", maxHeight: 0.5, knockout: 10 },
  field: { preset: "helix", loopSeconds: 10, alpha: { lo: 0.3, hi: 0.75 } },
  reveal: { preset: "decrypt", seconds: 1.8, hold: 4.2, exit: { preset: "erase" } },
};
```

</details>

<img src="docs/examples/honeycomb-fall.svg" width="880" alt="honey-yellow hexagons, light running along their walls and single cells filling up, behind “Busy as a bee” in slab letters that rise into place one by one">

<details>
<summary><code>honeycomb</code> field, <code>fall</code> reveal from below, <code>encrypt</code> exit</summary>

```js
export default {
  accent: "#CA8A04",
  taglines: ["Busy as a bee", "Six walls each"],
  tagline: { font: "slab", maxHeight: 0.55, knockout: 8 },
  field: { preset: "honeycomb" },
  reveal: { preset: "fall", seconds: 1.6, hold: 4.4, options: { from: "bottom" }, exit: { preset: "encrypt" } },
};
```

</details>

<img src="docs/examples/labyrinth-dissolve.svg" width="880" alt="grey winding walls that close and open again behind “No way out” in square letters, which appear and vanish cell by cell">

<details>
<summary><code>labyrinth</code> field, <code>dissolve</code> reveal, <code>dissolve</code> exit</summary>

```js
export default {
  palette: "graphite",
  taglines: ["No way out", "Except one"],
  tagline: { font: "techno", maxHeight: 0.5, knockout: 8 },
  field: { preset: "labyrinth", alpha: { lo: 0.3, hi: 0.75 } },
  reveal: { preset: "dissolve", seconds: 1.6, hold: 4.4, exit: { preset: "dissolve" } },
};
```

</details>

<img src="docs/examples/mosaic-wipe.svg" width="880" alt="a tiling of eight-pointed stars from teal to blue, a smaller star turning in each, behind “Samarkand” in fat italic letters that open from the centre and blow away">

<details>
<summary><code>mosaic</code> field, <code>wipe</code> reveal, <code>wind</code> exit</summary>

```js
export default {
  palette: "lagoon",
  taglines: ["Samarkand", "Blue tiles"],
  tagline: { font: "swash", maxHeight: 0.6, knockout: 10 },
  field: { preset: "mosaic" },
  reveal: { preset: "wipe", seconds: 1.4, hold: 4.6, options: { direction: "center" }, exit: { preset: "wind" } },
};
```

</details>

<img src="docs/examples/caustics-wipe.svg" width="880" alt="cyan caustics in shape cells, like light on the floor of a pool; handwritten taglines wiped in from the centre">

<details>
<summary><code>caustics</code> field, <code>wipe</code> reveal</summary>

```js
export default {
  accent: "#0891B2",
  taglines: ["Shallow water", "Deep breath"],
  tagline: { font: "brush", maxHeight: 0.6, knockout: 8 },
  field: {
    preset: "caustics", cells: "shape", fontSize: 8, rowPitch: 9.5, fps: 8, loopSeconds: 8, stillAt: 3,
    colors: ["#0E7490", "#0891B2", "#06B6D4"],
  },
  reveal: { preset: "wipe", seconds: 1.4, hold: 4.6, options: { direction: "center" } },
};
```

</details>

<img src="docs/examples/rain-scramble.svg" width="880" alt="violet and magenta rain; “Neon rain” in letters bent out of four neon tubes settles left to right out of classic ASCII noise and turns back into it">

<details>
<summary><code>rain</code> field, <code>scramble</code> reveal, <code>encrypt</code> exit</summary>

```js
export default {
  accent: "#DB2777",
  taglines: ["Neon rain", "After dark"],
  tagline: { font: "neon", gradient: ["#DB2777", "#8A5CF6"], maxHeight: 0.6 },
  field: { preset: "rain", loopSeconds: 12, options: { columns: 0.6 }, colors: ["#8A5CF6", "#A855F7", "#DB2777"] },
  reveal: { preset: "scramble", seconds: 2, hold: 5, pool: "classic", exit: { preset: "encrypt" } },
};
```

</details>

<img src="docs/examples/stars-3d.svg" width="880" alt="stars drawn in dots from green to violet; big letters with depth over a line of plain text fall in letter by letter, grow their sides, sway as if one walked past them, then crack and crumble to a heap">

<details>
<summary>letters with depth (<code>tagline.depth</code>) over a line of plain text, <code>stars</code> field, <code>fall</code> reveal, <code>crumble</code> exit</summary>

```js
export default {
  palette: "aurora",
  taglines: [
    [{ text: "Walk past", font: "sans" }, { text: "and the letters turn after you", font: "plain", color: "#7d8590" }],
    [{ text: "Third axis", font: "sans" }, { text: "for any font drawn in blocks", font: "plain", color: "#7d8590" }],
  ],
  tagline: { depth: 3.5, knockout: 8 },
  field: { preset: "stars", loopSeconds: 12, ramp: "dots", bands: 1, options: { density: 0.08, drift: 2 } },
  reveal: { preset: "fall", seconds: 1.8, hold: 6.2, exit: { preset: "crumble" } },
};
```

</details>

<img src="docs/examples/letters-fire.svg" width="880" alt="“Pilot light” in tall condensed letters with a blue gas flame burning inside them, white at the foot, dark blue above">

<details>
<summary><code>fire</code> inside the letters (<code>tagline.field</code>), no reveal</summary>

```js
export default {
  accent: "#2D8CE6",
  taglines: ["Pilot light", "Blue flame"],
  tagline: {
    font: "poster", maxHeight: 0.8, knockout: 8,
    field: { preset: "fire", colors: ["#1E3A8A", "#1D4ED8", "#2D8CE6", "#22D3EE", "#CFFAFE"] },
  },
  field: { preset: "stars", fps: 6, loopSeconds: 8, stillAt: 3 },
  reveal: { preset: "none", seconds: 0.5, hold: 5.5 },
};
```

</details>

### A scene beside the text

These make room for the text themselves: `tagline.x: 0` or `1` puts it at either edge and the scene on the other side, `taglines: []` leaves the scene alone in the middle ([docs/fields.md](docs/fields.md#placement)).

<img src="docs/examples/blackhole-infall.svg" width="880" alt="a black hole with its accretion disc in amber ASCII; condensed two-line taglines, amber above and rust below, stream out of the disc, settle, and are drawn back into the hole">

<details>
<summary><code>blackhole</code> field, <code>infall</code> reveal, <code>infall</code> exit</summary>

```js
export default {
  accent: "#D97706",
  taglines: ["Beyond\nthe edge", "Counting\nstars", "Let it\nexist"],
  tagline: { font: "poster", gradient: ["#F59E0B", "#C2410C"], x: 0, margin: 5, maxHeight: 0.8, knockout: 8 },
  field: {
    preset: "blackhole", cells: "shape", fontSize: 8, rowPitch: 9.5, fps: 8, loopSeconds: 8, stillAt: 3,
    colors: ["#9A3412", "#C2570C", "#E08A00"],
  },
  reveal: { preset: "infall", seconds: 1.8, hold: 5.2, fps: 10, exit: { preset: "infall" } },
};
```

</details>

<img src="docs/examples/eye-typewriter.svg" width="880" alt="a reptile's eye in green ASCII that turns to the text beside it and blinks while a cursor types “I see you” in dripping letters and then deletes it again">

<details>
<summary><code>eye</code> field, <code>typewriter</code> reveal, <code>erase</code> exit</summary>

```js
export default {
  accent: "#65A30D",
  taglines: ["I see\nyou", "Do not\nblink"],
  tagline: { font: "horror", x: 0, margin: 5, maxHeight: 0.8, knockout: 8 },
  field: {
    preset: "eye", cells: "shape", fontSize: 8, rowPitch: 9.5, fps: 8, loopSeconds: 8, stillAt: 3,
    colors: ["#3F6212", "#65A30D", "#A3A30D"],
  },
  reveal: { preset: "typewriter", seconds: 1.6, hold: 6.4, exit: { preset: "erase" } },
};
```

</details>

<img src="docs/examples/tornado-glitch.svg" width="880" alt="a slate-blue tornado in ASCII at the left; at the right “Storm warning” in stencil letters jumps in slices like a bad signal, holds still, and is torn off by the wind into the tornado">

<details>
<summary><code>tornado</code> field, <code>glitch</code> reveal, <code>wind</code> exit</summary>

```js
export default {
  accent: "#5B8DB8",
  taglines: ["Storm\nwarning", "Take\ncover"],
  tagline: { font: "stencil", x: 1, margin: 4, maxHeight: 0.8, knockout: 8 },
  field: {
    preset: "tornado", cells: "shape", fontSize: 8, rowPitch: 9.5, fps: 8, loopSeconds: 8, stillAt: 3,
    colors: ["#64748B", "#5B7FA6", "#5B8DB8"],
  },
  reveal: { preset: "glitch", seconds: 1.6, hold: 6.4, exit: { preset: "wind" } },
};
```

</details>

<img src="docs/examples/fire-dissolve.svg" width="880" alt="orange flames with crimson edges and sparks in ASCII out of a fluid simulation; slab letters shaded from yellow to dark red appear cell by cell and burn down from their tops">

<details>
<summary><code>fire</code> field, <code>dissolve</code> reveal, <code>burn</code> exit</summary>

```js
export default {
  accent: "#E62D42",
  taglines: ["Burn\nafter", "Make it\nwork"],
  tagline: { font: "slab", gradient: ["#F59E0B", "#E62D42", "#B91C1C"], x: 0, margin: 5, maxHeight: 0.8, knockout: 8 },
  field: {
    preset: "fire", cells: "shape", fontSize: 8, rowPitch: 9.5, fps: 12, loopSeconds: 8, stillAt: 3,
    colors: ["#B91C1C", "#E62D42", "#F97316"],
  },
  reveal: { preset: "dissolve", seconds: 1.4, hold: 6.6, options: { matrix: 8, order: "random" }, exit: { preset: "burn" } },
};
```

</details>

<img src="docs/examples/jellyfish-decrypt.svg" width="880" alt="a jellyfish in ASCII, blue at the tentacles and pink at the bell, swims off by pulses; fat italic letters from violet to pink lock in out of noise and dissolve in a wave">

<details>
<summary><code>jellyfish</code> field, <code>decrypt</code> reveal, <code>dissolve</code> exit</summary>

```js
export default {
  accent: "#8A5CF6",
  taglines: ["Go with\nthe flow", "Deep\nbreath"],
  tagline: { font: "swash", gradient: ["#8A5CF6", "#DB2777"], x: 0, margin: 4, maxHeight: 0.8, knockout: 8 },
  field: {
    preset: "jellyfish", cells: "shape", fontSize: 8, rowPitch: 9.5, fps: 10, loopSeconds: 8, stillAt: 3,
    gradient: ["#2D8CE6", "#2D8CE6", "#8A5CF6", "#DB2777"],
  },
  reveal: { preset: "decrypt", seconds: 1.8, hold: 6.2, pool: "classic", exit: { preset: "dissolve" } },
};
```

</details>

## Without installing anything

[**The sandbox**](https://hartestarke.github.io/ascii-banner/) runs the whole tool in your browser. Type your text, click any value of the config to see what else it can be, drag the numbers, and download the SVG: put it into your repo next to the README with `<img src="banner.svg" width="880" alt="your project">`. **copy config** takes the same banner to the command line, for [live cards](#info-cards), [plugins](docs/plugins.md) and a rebuild on every push.

## Quick start A: template repo

1. Click **Use this template** on this repo.
2. Edit `banner.config.mjs` (taglines, accent, size; every knob is listed there with its default). In a clone, `node bin/ascii-banner.mjs dev` [shows it while you do](#see-it-while-you-edit).
3. Push. The `banner` workflow rebuilds `banner.svg` and commits it back.

## Quick start B: an existing repo

```sh
npx --yes github:hartestarke/ascii-banner init     # writes banner.config.mjs
npx --yes github:hartestarke/ascii-banner dev      # shows it in the browser while you edit it
npx --yes github:hartestarke/ascii-banner build    # writes banner.svg
```

Then put `<img src="banner.svg" width="880" alt="your project">` in your README. To rebuild on push, add `.github/workflows/banner.yml`:

```yaml
name: banner
on:
  push:
    branches: [main]
    paths: [banner.config.mjs]
  workflow_dispatch:
permissions:
  contents: write
concurrency:
  group: banner
  cancel-in-progress: true
jobs:
  build:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v7
      - uses: actions/setup-node@v7
        with:
          node-version: 22
      - run: npx --yes github:hartestarke/ascii-banner#v0.5.0 build
      - run: |
          git add banner.svg
          git diff --cached --quiet -- banner.svg && exit 0
          git config user.name "github-actions[bot]"
          git config user.email "41898282+github-actions[bot]@users.noreply.github.com"
          git commit -m "Rebuild banner" && git push
```

## See it while you edit

`ascii-banner dev` shows the banner of your config on a page of its own, `http://127.0.0.1:4880/`. Edit the file in your editor: every save shows at once, on GitHub's light and dark page side by side. The strip shows how much of a line is there from second to second; drag it to look at one moment, or play it slowly. A slip shows as an error over the last banner that worked, with the line if it is one in the code.

<img src="docs/dev.webp" width="880" alt="the live preview: a slate-blue tornado banner on a white and on a dark page, and under them a film strip of ░▒▓█ that shows two lines coming, staying and blowing away, with buttons to pause, slow down and change the page, the size and the motion">

## Make your own

A field, a reveal or an exit of your own is a plugin, one file without dependencies. `new` writes one that works; change it with `dev` open. This banner is made of three, just as `new` wrote them:

<img src="docs/examples/three-plugins.svg" width="880" alt="a copper heartbeat runs across the banner behind the lines “Your own field”, “Your own reveal” and “Your own exit”, whose rows rise into place one after another and which close from the sides like curtains">

```sh
npx --yes github:hartestarke/ascii-banner new field pulse --dir plugins       # writes plugins/pulse.mjs
npx --yes github:hartestarke/ascii-banner new reveal cascade --dir plugins
npx --yes github:hartestarke/ascii-banner new exit curtains --dir plugins
```

<details><summary>config</summary>

```js
// Three plugins as `ascii-banner new` writes them: a field, a reveal and an exit.
import pulse from "./plugins/pulse.mjs";
import cascade from "./plugins/cascade.mjs";
import curtains from "./plugins/curtains.mjs";

export default {
  plugins: [pulse, cascade, curtains],
  palette: "copper",
  taglines: ["Your own field", "Your own reveal", "Your own exit"],
  tagline: { font: "swash", maxHeight: 0.6, knockout: 10 },
  field: { preset: "pulse", loopSeconds: 5 },
  reveal: { preset: "cascade", seconds: 1.4, hold: 3.6, options: { first: "bottom", drop: -1 }, exit: { preset: "curtains" } },
};
```
</details>

Glyph sets, fonts and palettes go into a plugin the same way. [docs/plugins.md](docs/plugins.md) has all of it, with examples to copy.

## Info cards

neofetch inside the banner: cards of you or your repositories below the taglines, each with a portrait (your avatar in tones of the accent, its own colours or greys), your own rows and GitHub's live numbers. A card comes out of the field as a whole (a wave front, rings of drops or scattered crystals clear the field and leave it behind) or line by line (typed at a cursor, decoded out of noise, slid or glitched in); then its numbers count up and a band of light runs over a year of contributions. It plays once, again every few seconds, or not at all.

<img src="docs/examples/card-person.svg" width="880" alt="banner with an info card of hartestarke: a wave front clears the field and leaves the card behind, an avatar in four green tones, two custom rows, a contribution calendar">

```js
export default {
  accent: "#16A34A",
  taglines: ["info card", "out of the field"],
  cards: [
    {
      user: "hartestarke",
      title: "[HARTE]",
      rows: [["role", "software engineer"], ["focus", "backend · distributed systems · AI agents"]],
      activity: "calendar", // or "sparkline" (the default), "none"
      reveal: "wave", // the default; or "drops", "crystal", or line by line "type", "decode", "slide", "glitch"
      intro: "once", // the default; or "loop", "none"
    },
  ],
};
```

`ascii-banner fetch` snapshots GitHub for every card into `banner.data.json` (one GraphQL query per card; public, non-fork repositories only) and `build` draws the cards from it, offline; commit both. Cards are a whole row wide or two side by side, or placed with `at`, and `size.height: "auto"` grows the banner to hold them. A config with cards and nothing else (`taglines: []`, `field.preset: "none"`) is a plain card image, for under a banner of its own ([example](docs/examples/card-solo.config.mjs)). The layout, the reveals and backdrops, a project card, two cards side by side and a workflow that fetches and builds daily (in place of the one above) are in [docs/card.md](docs/card.md).

## Pick a look

The previews are animated SVGs with a 6 s field loop: 440 × 120, default options, the `ansi-shadow` font unless it says another; [the ten patterns](docs/fields.md#the-ten-patterns), which come first, are 660 × 180, shown smaller. The colours are only there to tell them apart: every preset draws in your `accent`, or in the hues you give it. `npm run gallery` rebuilds them; the [gallery page](docs/gallery/README.md) lists their sizes and shows all thirty-two fonts.

**Fields that fill the banner**, for text in the middle or none (`field.preset`; tune with `field.options`, see [docs/fields.md](docs/fields.md)):

<table>
<tr>
<td align="center"><img src="docs/gallery/field-helix.svg" width="440" alt="helix field"><br><code>helix</code></td>
<td align="center"><img src="docs/gallery/field-honeycomb.svg" width="440" alt="honeycomb field"><br><code>honeycomb</code></td>
</tr>
<tr>
<td align="center"><img src="docs/gallery/field-labyrinth.svg" width="440" alt="labyrinth field"><br><code>labyrinth</code></td>
<td align="center"><img src="docs/gallery/field-mosaic.svg" width="440" alt="mosaic field"><br><code>mosaic</code></td>
</tr>
<tr>
<td align="center"><img src="docs/gallery/field-ridges.svg" width="440" alt="ridges field"><br><code>ridges</code></td>
<td align="center"><img src="docs/gallery/field-aurora.svg" width="440" alt="aurora field"><br><code>aurora</code></td>
</tr>
<tr>
<td align="center"><img src="docs/gallery/field-braid.svg" width="440" alt="braid field"><br><code>braid</code></td>
<td align="center"><img src="docs/gallery/field-scales.svg" width="440" alt="scales field"><br><code>scales</code></td>
</tr>
<tr>
<td align="center"><img src="docs/gallery/field-strings.svg" width="440" alt="strings field"><br><code>strings</code></td>
<td align="center"><img src="docs/gallery/field-currents.svg" width="440" alt="currents field"><br><code>currents</code></td>
</tr>
<tr>
<td align="center"><img src="docs/gallery/field-waves.svg" width="440" alt="waves field"><br><code>waves</code></td>
<td align="center"><img src="docs/gallery/field-stars.svg" width="440" alt="stars field"><br><code>stars</code></td>
</tr>
<tr>
<td align="center"><img src="docs/gallery/field-rain.svg" width="440" alt="rain field"><br><code>rain</code></td>
<td align="center"><img src="docs/gallery/field-caustics.svg" width="440" alt="caustics field"><br><code>caustics</code></td>
</tr>
<tr>
<td align="center"><img src="docs/gallery/field-ripples.svg" width="440" alt="ripples field"><br><code>ripples</code></td>
<td align="center"><img src="docs/gallery/field-interference.svg" width="440" alt="interference field"><br><code>interference</code></td>
</tr>
<tr>
<td align="center"><img src="docs/gallery/field-halo.svg" width="440" alt="halo field"><br><code>halo</code></td>
<td align="center"><img src="docs/gallery/field-mesh.svg" width="440" alt="mesh field"><br><code>mesh</code></td>
</tr>
<tr>
<td align="center"><img src="docs/gallery/field-contour.svg" width="440" alt="contour field"><br><code>contour</code></td>
<td align="center"><img src="docs/gallery/field-vortex.svg" width="440" alt="vortex field"><br><code>vortex</code></td>
</tr>
<tr>
<td align="center" colspan="2"><img src="docs/gallery/field-sharks.svg" width="440" alt="sharks field"><br><code>sharks</code></td>
</tr>
</table>

**Scenes**, which stand beside the text or alone (`field.cells: "shape"`, but `solid` in `"half"`):

<table>
<tr>
<td align="center"><img src="docs/gallery/field-blackhole.svg" width="440" alt="blackhole field"><br><code>blackhole</code></td>
<td align="center"><img src="docs/gallery/field-eye.svg" width="440" alt="eye field"><br><code>eye</code></td>
</tr>
<tr>
<td align="center"><img src="docs/gallery/field-tornado.svg" width="440" alt="tornado field"><br><code>tornado</code></td>
<td align="center"><img src="docs/gallery/field-jellyfish.svg" width="440" alt="jellyfish field"><br><code>jellyfish</code></td>
</tr>
<tr>
<td align="center"><img src="docs/gallery/field-fire.svg" width="440" alt="fire field"><br><code>fire</code></td>
<td align="center"><img src="docs/gallery/field-solid.svg" width="440" alt="solid field"><br><code>solid</code></td>
</tr>
</table>

**Shape cells** (`field.cells: "shape"`): the same presets with each glyph picked by where its ink lies, not only by how much of it there is ([docs/fields.md](docs/fields.md#shape-cells)):

<table>
<tr>
<td align="center"><img src="docs/gallery/shape-contour.svg" width="440" alt="contour field in shape cells"><br><code>contour</code></td>
<td align="center"><img src="docs/gallery/shape-caustics.svg" width="440" alt="caustics field in shape cells"><br><code>caustics</code></td>
</tr>
<tr>
<td align="center"><img src="docs/gallery/shape-vortex.svg" width="440" alt="vortex field in shape cells"><br><code>vortex</code></td>
<td align="center"><img src="docs/gallery/shape-sharks.svg" width="440" alt="sharks field in shape cells"><br><code>sharks</code></td>
</tr>
</table>

**Reveals** (`reveal.preset`; tune with `reveal.options`, see [docs/reveals.md](docs/reveals.md)):

<table>
<tr>
<td align="center"><img src="docs/gallery/reveal-scramble.svg" width="440" alt="scramble reveal"><br><code>scramble</code></td>
<td align="center"><img src="docs/gallery/reveal-decrypt.svg" width="440" alt="decrypt reveal"><br><code>decrypt</code></td>
</tr>
<tr>
<td align="center"><img src="docs/gallery/reveal-typewriter.svg" width="440" alt="typewriter reveal"><br><code>typewriter</code></td>
<td align="center"><img src="docs/gallery/reveal-wipe.svg" width="440" alt="wipe reveal"><br><code>wipe</code></td>
</tr>
<tr>
<td align="center"><img src="docs/gallery/reveal-dissolve.svg" width="440" alt="dissolve reveal"><br><code>dissolve</code></td>
<td align="center"><img src="docs/gallery/reveal-fall.svg" width="440" alt="fall reveal"><br><code>fall</code></td>
</tr>
<tr>
<td align="center"><img src="docs/gallery/reveal-glitch.svg" width="440" alt="glitch reveal"><br><code>glitch</code></td>
<td align="center"><img src="docs/gallery/reveal-infall.svg" width="440" alt="infall reveal"><br><code>infall</code></td>
</tr>
<tr>
<td align="center" colspan="2"><img src="docs/gallery/reveal-none.svg" width="440" alt="no reveal"><br><code>none</code></td>
</tr>
</table>

**Exits** (`reveal.exit.preset`: how a line leaves, after any reveal; see [docs/reveals.md](docs/reveals.md#exits)):

<table>
<tr>
<td align="center"><img src="docs/gallery/exit-burn.svg" width="440" alt="letters that burn down from their tops, flames and sparks over them"><br><code>burn</code></td>
<td align="center"><img src="docs/gallery/exit-crumble.svg" width="440" alt="letters that crack, fall down in pieces and pile up"><br><code>crumble</code></td>
</tr>
<tr>
<td align="center"><img src="docs/gallery/exit-wind.svg" width="440" alt="letters blown away to the right as dust"><br><code>wind</code></td>
<td align="center"><img src="docs/gallery/exit-encrypt.svg" width="440" alt="letters that turn into noise from the end of the line, then fade"><br><code>encrypt</code></td>
</tr>
<tr>
<td align="center"><img src="docs/gallery/exit-erase.svg" width="440" alt="a cursor that deletes the line letter by letter"><br><code>erase</code></td>
<td align="center"><img src="docs/gallery/exit-dissolve.svg" width="440" alt="letters that go out cell by cell in a wave"><br><code>dissolve</code></td>
</tr>
<tr>
<td align="center" colspan="2"><img src="docs/gallery/exit-infall.svg" width="440" alt="letters drawn into a black hole"><br><code>infall</code></td>
</tr>
</table>

**Fonts** (`tagline.font`, see [docs/fonts.md](docs/fonts.md)): twelve outline fonts with it, and any TrueType file of yours, drawn into text cells at the size you ask for (`tagline.font: "./Lobster.ttf"`, `tagline.rows`); nineteen figlet and block fonts and `plain`, the text as it is, are on the [gallery page](docs/gallery/README.md#fonts), and any `.flf` works too:

<table>
<tr>
<td align="center"><img src="docs/gallery/font-sans.svg" width="290" alt="sans font"><br><code>sans</code></td>
<td align="center"><img src="docs/gallery/font-poster.svg" width="290" alt="poster font"><br><code>poster</code></td>
<td align="center"><img src="docs/gallery/font-slab.svg" width="290" alt="slab font"><br><code>slab</code></td>
</tr>
<tr>
<td align="center"><img src="docs/gallery/font-marquee.svg" width="290" alt="marquee font"><br><code>marquee</code></td>
<td align="center"><img src="docs/gallery/font-stencil.svg" width="290" alt="stencil font"><br><code>stencil</code></td>
<td align="center"><img src="docs/gallery/font-techno.svg" width="290" alt="techno font"><br><code>techno</code></td>
</tr>
<tr>
<td align="center"><img src="docs/gallery/font-speed.svg" width="290" alt="speed font"><br><code>speed</code></td>
<td align="center"><img src="docs/gallery/font-neon.svg" width="290" alt="neon font"><br><code>neon</code></td>
<td align="center"><img src="docs/gallery/font-gothic.svg" width="290" alt="gothic font"><br><code>gothic</code></td>
</tr>
<tr>
<td align="center"><img src="docs/gallery/font-brush.svg" width="290" alt="brush font"><br><code>brush</code></td>
<td align="center"><img src="docs/gallery/font-swash.svg" width="290" alt="swash font"><br><code>swash</code></td>
<td align="center"><img src="docs/gallery/font-horror.svg" width="290" alt="horror font"><br><code>horror</code></td>
</tr>
</table>

**Letters** (`tagline.depth`, `tagline.field`, `tagline.gradient`, `tagline.shadow`, `tagline.ink`, and lines that differ, see [docs/fonts.md](docs/fonts.md#lines-that-differ)):

<table>
<tr>
<td align="center"><img src="docs/gallery/letters-depth.svg" width="440" alt="letters with depth that sway"><br><code>depth: { size: 3 }</code></td>
<td align="center"><img src="docs/gallery/letters-depth-turned.svg" width="440" alt="letters with a deep right side and underside"><br><code>depth: { size: 4, turn: 1, perspective: 0, sway: 0 }</code></td>
</tr>
<tr>
<td align="center"><img src="docs/gallery/letters-field-fire.svg" width="440" alt="letters with fire inside them"><br><code>field: { preset: "fire" }</code></td>
<td align="center"><img src="docs/gallery/letters-field-mesh.svg" width="440" alt="letters with the mesh field from teal to pink inside them"><br><code>field: { preset: "mesh" }</code></td>
</tr>
<tr>
<td align="center"><img src="docs/gallery/letters-field-rain.svg" width="440" alt="letters with green rain running down inside them"><br><code>field: { preset: "rain" }</code></td>
<td align="center"><img src="docs/gallery/letters-field-caustics.svg" width="440" alt="letters with light on water inside them"><br><code>field: { preset: "caustics" }</code></td>
</tr>
<tr>
<td align="center"><img src="docs/gallery/letters-gradient.svg" width="440" alt="letters under a gradient"><br><code>gradient</code></td>
<td align="center"><img src="docs/gallery/letters-shadow-line.svg" width="440" alt="letters with a line shadow"><br><code>shadow: "line"</code></td>
</tr>
<tr>
<td align="center"><img src="docs/gallery/letters-shadow-shade.svg" width="440" alt="letters with a shade shadow"><br><code>shadow: "shade"</code></td>
<td align="center"><img src="docs/gallery/letters-ink-ascii.svg" width="440" alt="letters drawn in ASCII characters"><br><code>ink: "ascii"</code></td>
</tr>
<tr>
<td align="center" colspan="2"><img src="docs/gallery/letters-lines.svg" width="440" alt="a big word over a small line of plain grey text"><br><code>taglines: [[{ text, font: "swash" }, { text, font: "plain", color }]]</code></td>
</tr>
</table>

**Glyph sets** (`field.ramp`, `reveal.pool`; the sets beyond ASCII with `field.bands: 1`, see [docs/fields.md](docs/fields.md#the-field-block)):

<table>
<tr>
<td align="center"><img src="docs/gallery/set-classic.svg" width="440" alt="classic glyph set"><br><code>classic</code></td>
<td align="center"><img src="docs/gallery/set-digits.svg" width="440" alt="digits glyph set"><br><code>digits</code></td>
</tr>
<tr>
<td align="center"><img src="docs/gallery/set-dots.svg" width="440" alt="dots glyph set"><br><code>dots</code></td>
<td align="center"><img src="docs/gallery/set-squares.svg" width="440" alt="squares glyph set"><br><code>squares</code></td>
</tr>
<tr>
<td align="center"><img src="docs/gallery/set-shapes.svg" width="440" alt="shapes glyph set"><br><code>shapes</code></td>
<td align="center"><img src="docs/gallery/set-shade.svg" width="440" alt="shade glyph set"><br><code>shade</code></td>
</tr>
<tr>
<td align="center"><img src="docs/gallery/set-binary.svg" width="440" alt="binary glyph set"><br><code>binary</code></td>
<td align="center"><img src="docs/gallery/set-lines.svg" width="440" alt="lines glyph set"><br><code>lines</code></td>
</tr>
<tr>
<td align="center" colspan="2"><img src="docs/gallery/set-shape.svg" width="440" alt="shape glyph set"><br><code>shape</code> (<code>cells: "shape"</code>)</td>
</tr>
</table>

**Palettes** (`palette`: the field, the letters and the cards in colours that go together, see [docs/fields.md](docs/fields.md#palettes)):

<table>
<tr>
<td align="center"><img src="docs/gallery/palette-ember.svg" width="290" alt="ember palette"><br><code>ember</code></td>
<td align="center"><img src="docs/gallery/palette-amber.svg" width="290" alt="amber palette"><br><code>amber</code></td>
<td align="center"><img src="docs/gallery/palette-copper.svg" width="290" alt="copper palette"><br><code>copper</code></td>
</tr>
<tr>
<td align="center"><img src="docs/gallery/palette-moss.svg" width="290" alt="moss palette"><br><code>moss</code></td>
<td align="center"><img src="docs/gallery/palette-phosphor.svg" width="290" alt="phosphor palette"><br><code>phosphor</code></td>
<td align="center"><img src="docs/gallery/palette-lagoon.svg" width="290" alt="lagoon palette"><br><code>lagoon</code></td>
</tr>
<tr>
<td align="center"><img src="docs/gallery/palette-glacier.svg" width="290" alt="glacier palette"><br><code>glacier</code></td>
<td align="center"><img src="docs/gallery/palette-aurora.svg" width="290" alt="aurora palette"><br><code>aurora</code></td>
<td align="center"><img src="docs/gallery/palette-dusk.svg" width="290" alt="dusk palette"><br><code>dusk</code></td>
</tr>
<tr>
<td align="center"><img src="docs/gallery/palette-neon.svg" width="290" alt="neon palette"><br><code>neon</code></td>
<td align="center"><img src="docs/gallery/palette-sakura.svg" width="290" alt="sakura palette"><br><code>sakura</code></td>
<td align="center"><img src="docs/gallery/palette-graphite.svg" width="290" alt="graphite palette"><br><code>graphite</code></td>
</tr>
</table>

**Colours** (`field.colors`, `field.gradient`, `tagline.color`, `tagline.shadowColor`, see [docs/fields.md](docs/fields.md#colours); the gallery page lists the hues):

<table>
<tr>
<td align="center"><img src="docs/gallery/color-bands.svg" width="290" alt="per-band field colours"><br><code>field.colors</code></td>
<td align="center"><img src="docs/gallery/color-gradient.svg" width="290" alt="field gradient"><br><code>field.gradient</code></td>
<td align="center"><img src="docs/gallery/color-two-tone.svg" width="290" alt="two-tone tagline"><br><code>tagline.color</code> + <code>shadowColor</code></td>
</tr>
</table>

To use one:

```js
export default {
  palette: "phosphor",
  field: { preset: "rain", loopSeconds: 12, options: { tail: 8 } },
  reveal: { preset: "wipe", options: { direction: "center" } },
  tagline: { font: "blocks", depth: { size: 3 } },
};
```

## Config reference

`banner.config.mjs` lists every key with its default and a comment; this is the same list in tables. Leave a key out to keep its default. Unknown keys and wrong types fail the build with the key's name.

### Size, accent, taglines

| Key | Default | Meaning |
| --- | --- | --- |
| `size.width`, `size.height` | `880`, `"auto"` | viewBox in px; the `<img>` scales it. `"auto"` = as tall as the taglines and the cards need (240 without cards); px = a fixed canvas they must fit into. Raw file size grows with width × height |
| `accent` | `"#E62D42"` | the base hue: field, taglines and shadows default to this colour at different alphas, so the banner reads on every theme. `tagline.color` / `gradient` / `shadowColor` and `field.colors` / `gradient` override it per part |
| `palette` | `null` | one name for all the colours left open (`accent` beside it colours the cards alone): `"ember"`, `"amber"`, `"copper"`, `"moss"`, `"phosphor"`, `"lagoon"`, `"glacier"`, `"aurora"`, `"dusk"`, `"neon"`, `"sakura"`, `"graphite"` ([docs/fields.md](docs/fields.md#palettes)) |
| `taglines` | `["hello world", "ascii banner", "make it yours"]` | lines revealed one after another; `[]` = pure field. `"\n"` breaks one into lines; a list of `{ text, font, rows, ink, layout, shadow, shadowGlyphs, depth, color, gradient }` gives each line a look of its own ([docs/fonts.md](docs/fonts.md#lines-that-differ)). A character the font lacks renders as its `?`, one it has an empty shape for as nothing, and the build warns of both |

### `tagline`

| Key | Default | Meaning |
| --- | --- | --- |
| `tagline.fill` | `0.92` | the widest tagline spans at most this fraction of the width... |
| `tagline.maxHeight` | `null` | ...and the letters at most this fraction of the height; `null` = 0.34, or 0.55 for an outline font, or 0.75 for lines that differ |
| `tagline.x` | `0.5` | centre of each tagline as a fraction of the width; a line that would cross an edge stops `margin` columns short of it. Also where the narrower lines of a tagline sit in it: `0` = left, `1` = right. A scene with one subject moves to the side the text leaves free ([docs/fields.md](docs/fields.md#placement)) |
| `tagline.y` | `0.5` | where the taglines sit in the height: `0` = top, `1` = bottom |
| `tagline.margin` | `1` | columns a tagline moved aside with `x` or `y` keeps clear of the edge |
| `tagline.lineHeight` | `1.2` | row pitch in em; block glyphs span -0.3..1.02 em, so ≤ 1.32 stays seamless |
| `tagline.shadowAlpha` | `0.5` | alpha of the shadow glyphs vs the solid ones |
| `tagline.color` | `null` | `#rrggbb` of the letters and of what a reveal draws in letter colour (scramble and decrypt noise, glitch flashes, typewriter cursor); `null` = `accent` |
| `tagline.gradient` | `null` | 2–8 `#rrggbb` stops spread top → bottom over the letters, and what a reveal draws in their colour; not with `color` |
| `tagline.shadowColor` | `null` | `#rrggbb` of the shadow glyphs, still at `shadowAlpha`; `null` = as the letters |
| `tagline.field.preset` | `"none"` | a field that moves inside the letters, any of `field.preset`'s: `"fire"`, `"rain"`, `"waves"`, `"mesh"`, ... Works with every reveal, exit and font; in place of `gradient` and `shadowColor` ([docs/fonts.md](docs/fonts.md#taglinefield)) |
| `tagline.field.options` | the preset's | its own knobs, as in `field.options`; a few start out denser inside letters |
| `tagline.field.colors` | `null` | 2–8 `#rrggbb`, dark → bright; `null` = `tagline.color`, faint to full |
| `tagline.field.fps`, `tagline.field.loopSeconds` | `10`, `4` | its flipbook; the file grows with `fps × loopSeconds`; `fps: 0` = a still picture |
| `tagline.field.gamma` | `null` | > 1 = darker; `null` = the preset's |
| `tagline.field.dot`, `tagline.field.dither` | `5`, `4` | px, about the side of its square dots; the Bayer matrix that mixes one colour into the next (`2`, `4`, `8`, or `0` = plain steps) |
| `tagline.depth.size` | `0` | columns the letters are deep, 1 to 8; `0` = flat. `depth: 3` is short for it. For fonts drawn in blocks, in place of a shadow ([docs/fonts.md](docs/fonts.md#taglinedepth)) |
| `tagline.depth.turn`, `tagline.depth.tilt` | `0`, `0.7` | the side seen, -1 = left to 1 = right, and what is seen above or below, -1 = the tops to 1 = the undersides |
| `tagline.depth.perspective` | `0.8` | how far the far edges run together in the middle of the line, 0 to 1; `0` = all letters alike |
| `tagline.depth.sway`, `tagline.depth.seconds` | `0.6`, `5` | how far the view goes to either side of `turn` and back, 0 to 1, and about how long that takes; `sway: 0` = still |
| `tagline.knockout` | `6` | px of field cleared around the letters; `0` = off |
| `tagline.font` | `"ansi-shadow"` | a bundled font (`ascii-banner fonts` lists them) or a path to any `.flf` or `.ttf`, relative to the config file; an unknown name fails with the list. `ansi-shadow`, the block faces, `marquee`, `speed`, `neon` and `horror` are caps only |
| `tagline.shadow` | `null` | the letters' shadow, down and to the right, in place of the font's own: `"line"` (`═║╔╗╚╝`, as ANSI Shadow has it), `"shade"` (`░`) or `"none"`; `null` = the font's own (`ansi-shadow`, `blocks-shadow`, `blocks-3d` and `marquee` have one) |
| `tagline.rows` | `null` | outline fonts: text rows of a capital, 3 to 24; more = finer letters in smaller type; `null` = the font's default, 6 to 9 |
| `tagline.ink` | `null` | outline fonts: what the letters are drawn with: `"blocks"` (quarter blocks), `"solid"` (whole `█` cells) or `"ascii"`; `null` = `"blocks"` |
| `tagline.layout` | `null` | figlet fonts: glyph spacing: `"full"` (butted), `"fit"` (moved until they touch), `"smush"` (merged where they touch), `"header"` (as the `.flf` says); `null` = the font's default: `"full"` for `ansi-shadow` and the block faces, `"header"` for the FIGlet fonts and paths |
| `tagline.shadowGlyphs` | `null` | figlet fonts: glyphs drawn at `shadowAlpha`; `null` = the font's set (`"═║╔╗╚╝"` for `ansi-shadow`, `"░"` for `blocks-shadow`, `"▇▉"` for `blocks-3d`, `""` = single tone otherwise) |
| `tagline.width` | `"full"` | the taglines' block at the top left, whose width and height `fill`, `maxHeight` and `x` are fractions of: `"full"`, `"half"` (cards fill the rest of its row) or px |
| `tagline.height` | `null` | px; `null` = 240, or the whole canvas when there are no cards and `size.height` is px |

### `reveal`

| Key | Default | Meaning |
| --- | --- | --- |
| `reveal.preset` | `"scramble"` | `"scramble"`, `"decrypt"`, `"typewriter"`, `"wipe"`, `"dissolve"`, `"fall"`, `"glitch"`, `"infall"`, or `"none"`: each line shown settled for its slot, no animation; a single line then simply stays |
| `reveal.seconds` | `2.2` | seconds a line spends revealing |
| `reveal.hold` | `5.8` | seconds a settled line holds before the next one starts |
| `reveal.fps` | `20` | step rate of stepped reveals; scramble reads as noise below ~15 |
| `reveal.pool` | `null` | glyphs of scramble's and decrypt's noise and glitch's flashes: a glyph set name (see `field.ramp`) or your own string, spaces ignored; `null` = the field's ramp (over `rain` that is all bars; `"classic"` mixes the noise up) |
| `reveal.options` | the preset's | the preset's own knobs, merged over its defaults; unknown ones are an error, so replace them when you switch preset. `ascii-banner presets` lists them, [docs/reveals.md](docs/reveals.md) explains them |
| `reveal.exit.preset` | `"none"` | how a settled line leaves, whichever reveal brought it: `"encrypt"` (back into noise), `"erase"` (a cursor deletes it), `"dissolve"`, `"crumble"` (falls apart), `"burn"`, `"wind"` (blows away as dust), `"infall"` (drawn into the field's focus, the hole of `blackhole`), or `"none"`: it stays to the end and cuts to the next |
| `reveal.exit.seconds` | `1.8` | seconds it takes, from the end of `hold` and at most that; 0 = no exit |
| `reveal.exit.fps` | `10` | its frames per second; the file grows with `seconds × fps` |
| `reveal.exit.options` | the exit's | its own knobs, merged over its defaults ([docs/reveals.md](docs/reveals.md#exits)) |

### `field`

| Key | Default | Meaning |
| --- | --- | --- |
| `field.fontSize` | `null` | field glyph size, px; bigger = fewer cells = smaller file. `null` here and in the next three and `cells` = as the preset asks: `14`, `16`, `10`, `20` and `"ramp"`, or for [the ten patterns](docs/fields.md#the-ten-patterns) small `"shape"` cells and a loop of 8 s ([docs/fields.md](docs/fields.md#the-field-block)) |
| `field.rowPitch` | `null` | px between field rows |
| `field.fps` | `null` | flipbook rate; about half a column of motion per flip, the finest the grid shows. `0` = a still field: one frame, the one at `stillAt` |
| `field.loopSeconds` | `null` | loop length; `fps × loopSeconds` frames, and file size scales with it. For a slower field raise it and lower `fps` |
| `field.stillAt` | `null` | second of the loop shown under `prefers-reduced-motion` and by `fps: 0`; must be below `loopSeconds`. `null` = 7, or 0.7 of a loop that ends before |
| `field.alpha.lo`, `field.alpha.hi` | `0.3`, `0.95` | field alpha from the dimmest to the brightest band |
| `field.colors` | `null` | 1–3 `#rrggbb`, dimmest band first, the last filling the bands past it; `null` = `[accent]` ([docs/fields.md](docs/fields.md#colours)) |
| `field.gradient` | `null` | 2–8 `#rrggbb` stops spread left → right across the width, every band at its own alpha; not with `colors`. The file grows by 10 to 20 % |
| `field.bands` | `null` | alpha bands the ramp levels fold into: `3` = lo / mid / hi, `2` = lo / hi, `1` = all at hi (smallest file); `null` = the preset's |
| `field.ramp` | `null` | glyph ramp, dim → bright, levels separated by spaces, the characters of one level interchangeable variants. Or a glyph set: `classic`, `digits`, `dots`, `squares`, `shapes`, `shade`, `binary`, `lines`, `shape` (a single lowercase word is read as a set name). A glyph beyond ASCII costs 3 bytes: on a dense field pair those sets with `bands: 1`. `null` = the preset's (waves: `classic`, `":. !/ \\\| 1? 7* 25 %0 &# 8@"`) |
| `field.gamma` | `null` | > 1 deepens the dark side of the gradient (not applied to `sample`); `null` = the preset's: 1.35, `blackhole` 1.15, the other scenes and the ten patterns 1 |
| `field.dither` | `0` | `0` = plain quantising with a little per-cell jitter; `2`, `4` or `8` = ordered (Bayer) dither of that size |
| `field.cells` | `null` | `"ramp"` = one ramp glyph per cell; `"half"` = each cell split into a top and a bottom pixel drawn with `▀ ▄ █`, twice the resolution and no ramp (pair it with `dither`). Rows must overlap: `rowPitch` from ¾ of `fontSize × font.blockHeight` up to 1 px less than it, e.g. `fontSize: 10, rowPitch: 12` (square 6 px pixels). `"shape"` = the ramp glyph whose ink lies most like what the cell shows, for contours instead of steps; a `null` ramp is the `shape` set, whose blocks need the same overlap: `fontSize: 8, rowPitch: 9.5`. Block glyphs cost 3 bytes: `solid` and `sharks` stay under 1 MiB, `waves` does not ([docs/fields.md](docs/fields.md#half-block-cells)) |
| `field.flip` | `null` | `true` = the field mirrored left to right; `null` = only a scene that stands left of the text, so that it still faces it |
| `field.preset` | `"waves"` | `waves`, `stars`, `rain`, `caustics`, `ripples`, `interference`, `halo`, `mesh`, `contour`, `vortex`, `sharks`, `aurora`, `ridges`, `currents`, `labyrinth`, `honeycomb`, `scales`, `mosaic`, `braid`, `strings` or `helix`, which fill the banner; `solid`, `blackhole`, `eye`, `tornado`, `jellyfish` or `fire`, which stand beside the text; `"none"` = no field and no knockout mask, taglines only |
| `field.options` | the preset's | the preset's own knobs, merged over its defaults; unknown keys are an error. `ascii-banner presets` lists them, [docs/fields.md](docs/fields.md) explains them |
| `field.sample` | `null` | `(x, y, t) => [0, 1]` replacing the preset; x, y = cell centre in px, t = seconds into the loop. Keep it periodic over `loopSeconds` or the build warns |

### `font` and `budget`

| Key | Default | Meaning |
| --- | --- | --- |
| `font.file` | `null` | `null` = the bundled JetBrains Mono subset; or a path to your own `.woff2` |
| `font.advance` | `0.6` | that font's glyph advance in em |
| `font.blockHeight` | `1.32` | that font's full block `█` height in em; bounds `field.rowPitch` under `cells: "half"` and `"shape"` |
| `budget.maxBytes` | `null` | the build fails above this many raw bytes; `null` = 3 MiB per 240 px of canvas height, never less than 3 MiB, with a warning from a third of that on; `0` = no limit |

### `cards` and `data`

| Key | Default | Meaning |
| --- | --- | --- |
| `cards` | `[]` | info cards inside the banner, each `{ user }` or `{ repo }` plus its own keys (`width`, `at`, `backdrop`, `reveal`, `intro`, ...), listed in [docs/card.md](docs/card.md#config) |
| `data` | `"banner.data.json"` | the snapshot of every card that `fetch` writes and `build` reads, relative to the config file |

### `plugins`

A list of [plugins](docs/plugins.md), `[]` by default. Whatever they hold is used by name in the keys above: `field.preset`, `reveal.preset`, `reveal.exit.preset`, `field.ramp`, `reveal.pool`, `tagline.font`, `palette`.

**Legacy keys.** Configs from before the presets still build: a top-level `decode: { seconds, hold, fps, ...options }` means `reveal: { preset: "scramble", ... }` (giving both is an error), and `field.waves` / `field.drive` are aliases of the waves preset's options.

## CLI

```sh
ascii-banner init [dir] [--force]                    # write the commented banner.config.mjs into dir (default .)
ascii-banner dev [--config <path>] [--data <path>] [--port <n>] [--host <name>]  # show it in the browser, new with every save; writes nothing
ascii-banner build [--config <path>] [--out <path>] [--data <path>] [--json]  # render it, cards from the snapshot (default ./banner.config.mjs → ./banner.svg)
ascii-banner new <field|reveal|exit> <name> [--dir <path>] [--force]  # write a plugin with a working preset to start from
ascii-banner fetch [--config <path>] [--out <path>]  # snapshot GitHub for every card (default → data); needs GITHUB_TOKEN
ascii-banner fonts [--sample <text>] [--font <name or path>] [--rows <n>] [--config <path>]  # list the fonts; --sample sets <text> in each, or in --font alone: one of the list, a .ttf or a .flf
ascii-banner presets [--json] [--config <path>]      # list the field, reveal and exit presets with their option defaults, the glyph sets and the palettes
```

Run it as `npx --yes github:hartestarke/ascii-banner <command>`, or `node bin/ascii-banner.mjs <command>` in a clone. With `--config`, `fonts` and `presets` list what the plugins of that config add as well. `--config`, `--out`, `--data`, `--dir` and `--font` are relative to the current directory, paths inside the config (`tagline.font`, `font.file`, `data`) to the config file. Exit codes: 0 ok, 1 config/user error, 2 bug.

## Docs

- [docs/fields.md](docs/fields.md): every field preset, its options and bytes; glyph sets, colours, no field and a still field; writing a `sample` function.
- [docs/reveals.md](docs/reveals.md): the reveal contract, every preset's options and bytes, `tagline.color`, `reveal.pool`, the exits.
- [docs/plugins.md](docs/plugins.md): fields, reveals, exits, glyph sets, fonts and palettes of your own.
- [docs/fonts.md](docs/fonts.md): the bundled fonts, a font of your own, lines that differ, `tagline.depth`, `field`, `gradient`, `rows`, `ink`, `shadow`, `layout` and `shadowGlyphs`.
- [docs/block-fonts.md](docs/block-fonts.md): the five original block faces, their bitmap format and generator.
- [docs/card.md](docs/card.md): info cards in the banner: layout, reveals, intro and backdrops, rows, activity, portrait and looks, the daily workflow, what the snapshot keeps, size.
- [docs/gallery/README.md](docs/gallery/README.md): every field, reveal, font and glyph set rendered small, and samples of what letters and colours can do.
- [CONTRIBUTING.md](CONTRIBUTING.md): working on the tool itself.
- [CHANGELOG.md](CHANGELOG.md): what changed in each version and what breaks a config on upgrade.

## Hacking

**Your own field.** `field.sample` gets the cell centre in px and the time in seconds and returns brightness in [0, 1]; the ramp, dither, bands and animation stay the same. Keep it periodic over `loopSeconds`:

```js
const LOOP = 12; // busy patterns cost more bytes per frame: a shorter loop keeps it under budget
export default {
  field: {
    loopSeconds: LOOP,
    // concentric ripples drifting out from the left third
    sample: (x, y, t) => {
      const r = Math.hypot(x - 300, (y - 120) * 2);
      return 0.5 + 0.5 * Math.sin(r / 40 - (2 * Math.PI * t) / LOOP);
    },
  },
};
```

A field with a name and options, a reveal or an exit is a [plugin](#make-your-own).

**Another tagline font.** `tagline.font: "./fonts/Lobster.ttf"` (relative to the config file); see it first with `ascii-banner fonts --font ./fonts/Lobster.ttf --sample "Hello"`. Letters beyond ASCII work if the font has them. A figlet font goes the same way, `"./fonts/doom.flf"`: glyphs not in the font render as its `?`; set `tagline.shadowGlyphs` to whatever that font uses for its shadow, or leave it `null` for a single tone.

**Another embedded font.** The bundled JetBrains Mono covers printable ASCII, Box Drawing, Block Elements and its Geometric Shapes in every banner, and Latin with its accents, Cyrillic, Greek, typographic marks, arrows and other signs in subsets of their own, 3 to 20 KB each, that go in only when something is drawn in them (`fonts/NOTICE.md` lists the ranges). For anything else, subset your own monospace font and point `font.file` at it (set `font.advance` if it isn't 0.6 em, and `font.blockHeight` for `cells: "half"` if its `█` isn't 1.32 em tall):

```sh
pyftsubset YourMono.ttf --text-file=glyphs.txt --flavor=woff2 \
  --no-hinting --layout-features='' --output-file=my-font.woff2
```

`--layout-features=''` matters: it strips ligatures and contextual alternates, so runs like `//`, `||` and `??` in the field never fuse into one glyph and break the grid. With a custom font the glyph-coverage check is skipped (the build prints what it must contain).

## How it works

- **No background.** GitHub's `<picture>`/`prefers-color-scheme` follows the OS, not the GitHub theme setting, so a per-theme image is unreliable. A transparent banner blends with every theme (including dark dimmed); the default palette is theme-neutral: accent hue only, glyph weight plus alpha carry the gradient, no lift towards white. Extra hues (`field.colors`, `tagline.color`, ...) keep that only if each reads on both white and near-black.
- **Embedded font.** A JetBrains Mono subset is inlined as base64: identical rendering everywhere and an exact column pitch, so no overscan columns. Its layout tables are stripped (and `font-variant-ligatures:none` is set), so `//` `||` `??` never ligate.
- **Field.** The preset (or `field.sample`) gives a brightness in [0, 1] for every cell of every frame. Presets use whole cycles and whole drifts per loop, so the seam is exact; the build checks it. Each value lands on a ramp level, and the levels fold into one to three alpha bands. Every frame row is written in whichever of two encodings is shorter: one `<text>` per band, or one `<text>` with an element per glyph run (an `<a>` without a link, which draws like a `<tspan>` in half the bytes; under a gradient a real `<tspan>`, since Safari draws none of it inside an `<a>`). Dense, banded fields favour the first, sparse ones the second. A CSS animation flips the frames. Each band fills with its `field.colors` entry, or with one horizontal `<linearGradient>` across the width at the band's alpha when `field.gradient` is set.
- **No field, a still field.** `field.preset: "none"` writes no frames and no knockout mask; `field.fps: 0` writes the one frame at `stillAt` and no flipbook animation, so with a single tagline and `reveal.preset: "none"` the SVG has no `@keyframes` at all.
- **Taglines.** Rows of glyphs, two-tone: the shadow's at `shadowAlpha` in `tagline.shadowColor`, the rest solid in `tagline.color` (both the accent by default) or under a `<linearGradient>`. A figlet font has its rows ready; an outline font's letters are cut into cells at build time, and each cell takes the glyph whose ink lies most like the letter there, the way shape cells draw a field. The font file itself does not go into the SVG. Each line owns a slot in the tagline loop, is hidden outside it, reveals over `seconds` and then holds settled; the settled line is identical whichever reveal drew it.
- **A field inside the letters.** `tagline.field` turns the picture round: the whole tagline layer, with whatever the reveal and the exit are doing in it, becomes a white mask, and what shows through is a flipbook of a second field. That one is paint, not text: square dots, one `<path>` per colour and frame, each brighter colour over the last, stored only where a letter can show them.
- **Reveals.** Each preset hides and shows with CSS-animated clips, masks and transforms. `scramble` gives every figlet row its own clip window, stepping in whole columns along a shared uneven pace plus a bounded per-row wander, with a band of cycling ramp glyphs running ahead. `decrypt` shows the whole line as cycling noise from the first tick and locks cells in a left-to-right sweep that is ragged cell by cell: every cell belongs to one of a few interleaved lanes whose fronts trail each other. `typewriter` types the line letter by letter behind a cursor. `wipe` scales one mask rect from the edge it starts at. `dissolve` fills the mask with a dither `<pattern>` whose cells switch on at their threshold tick, so it costs matrix² animations however long the line is. `fall` drops glyph groups into place, and `glitch` jumps rows sideways and flashes noise.
- **Firefox.** Firefox ignores CSS transforms on a `clipPath`'s children, so the clipped group moves and an inner group counter-moves the glyphs.
- **Knockout.** A mask clears the field around the letters (stroke dilation), which keeps the tagline legible on any page colour and over the field's hot zones. It opens only where text is visible: with the scramble front, under the wipe window, with each falling group. Opened up front, the letter-shaped hole would give the line away before it appears.
- **Budget.** The build fails over `budget.maxBytes`: by default 3 MiB raw per 240 px of canvas height, never less than 3 MiB, so cards that make the banner taller raise it; from a third of that on it warns, since lighter loads faster. The default banner is 763 KB raw, 84 KB gzipped; with one full-width card (880 × 560) it is 1.4 MB raw, 124 KB gzipped. Raw size ∝ frames × rows × columns; gzip barely grows with frames. What visitors actually pay is DOM (about 3.9k text nodes by default, 12k with that card) and repaint: headless Chrome with software rendering keeps about 0.9 of a CPU core busy on the default banner and about 2.5 on the card one, as much as the banner plus a separate card image used to cost. Keep `fps × loopSeconds` modest and the canvas no bigger than it needs to be.
- **Reduced motion.** Under `prefers-reduced-motion` the field freezes at `stillAt`, the first tagline is shown settled with its knockout, and every card whole on its backdrop.

## Fonts & licences

- `fonts/jetbrains-mono.woff2`: subset of JetBrains Mono, SIL Open Font License 1.1 (`fonts/OFL.txt`, details in `fonts/NOTICE.md`).
- `fonts/figlet/*.flf`: thirteen fonts verbatim from the official FIGlet distribution, BSD-3-Clause (`fonts/figlet/LICENSE`); `fonts/figlet/NOTICE.md` records the source commit and every author named in the headers.
- `fonts/block/*.flf`: `blocks`, `blocks-shadow`, `blocks-thin`, `pixel` and `blocks-3d`, drawn for this project and generated from `fonts/block/src/hairline.txt` by `tools/mkfont.mjs`; MIT like the rest of the repo (`fonts/block/NOTICE.md`).
- `fonts/ansi-shadow.flf`: figlet "ANSI Shadow", author unknown, no explicit licence found; see `fonts/ANSI-SHADOW-NOTICE.md`. Swap it via `tagline.font`.
- `fonts/outline/*.ttf`: twelve fonts cut out of open ones of Google Fonts and renamed, SIL Open Font License 1.1 (`fonts/outline/OFL.txt`); `fonts/outline/NOTICE.md` names the originals and their authors.
- `src/fields/sharks.mjs`: shark outlines after [ascii-sharks](https://github.com/stackedlol/ascii-sharks) by drewdi, MIT (`THIRD-PARTY.md`).

## License

MIT, see [LICENSE](LICENSE).
