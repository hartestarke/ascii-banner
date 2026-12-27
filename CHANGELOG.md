# Changelog

Notable changes per version, newest first. Versions are git tags `vX.Y.Z` and follow [Semantic Versioning](https://semver.org/); before 1.0 a minor version may still break a config, and such changes are marked **Breaking**. The layout follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/).

## [Unreleased]

## [0.6.0] - 2026-12-27

- **The sandbox**, [hartestarke.github.io/ascii-banner](https://hartestarke.github.io/ascii-banner/): the whole tool in a browser, with nothing to install. The config is the panel: type into any value, turn the wheel over it or drag it, and see beside it what else it could be, drawn on your own text. Take away the SVG, the config or a link to it. Info cards and plugins are for the command line.
- With `reveal: { preset: "none" }` letters with depth stand there in 3D from the start; before, their sides grew out anew at every line. Together with `depth: { size: 3, sway: 0 }` nothing about the text moves.
- The same config gives the same bytes in every browser and version of Node. Until now the last bit of a sine could decide between two blocks that fit a cell equally well, so banners with `infall`, `burn`, `wind` or a scene in shape cells change by a few characters.
- `ascii-banner presets --json` says what each option takes: whole numbers, ranges and lists of names. A plugin's `validate` has a check for ranges, `v.within("tilt", { above: 0, below: 90 })`.
- Fixed: in Safari the live preview drew letters with a gradient in one flat colour. The banner itself was right all along.
- Two errors say what is wrong: a `depth` out of its range names the number it got, and a `field.fontSize` too small for `cells: "half"` or `"shape"` no longer asks for a `rowPitch` that does not exist.

## [0.5.0] - 2026-12-27

- **Live preview**: `ascii-banner dev` shows the banner in the browser and follows every save of the config, of a plugin, a font or the cards' snapshot. On GitHub's light and dark page side by side, at README, phone and double size, with full and reduced motion. The strip under it shows how much of a line is there from second to second: drag it to any moment, or play it slowly. A broken save shows its error over the last banner that built.
- **Plugins**: fields, reveals, exits, glyph sets, fonts and palettes of your own, `plugins: [mine]`, used by name like the bundled ones. One file without imports: the helpers the bundled presets are written with come along. An error in it names the plugin, the preset and the line, markup that a browser could not read among them. The guide is `docs/plugins.md`.
- **`ascii-banner new field|reveal|exit <name>`** writes a plugin that builds as it is, to start from.
- **Ten backgrounds** that fill the whole banner, for text in the middle or none: `aurora`, `ridges` (hills one flies over), `currents`, `labyrinth`, `honeycomb`, `scales` (seigaiha), `mosaic` (the star tiling of Central Asia), `braid`, `strings` and `helix`. Twenty-seven field presets.
- A field preset can bring its `look`: the `cells`, `fontSize`, `rowPitch`, `fps` and `loopSeconds` it is drawn for, so that `field: { preset: "honeycomb" }` is all it needs. In the config these default to `null`, the preset's; the seventeen presets there were look as before. A config made by `init` in 0.4 pins them: delete its `fontSize`, `rowPitch`, `fps`, `loopSeconds`, `stillAt` and `cells` before you switch it to one of the ten.
- An error in the config's code names the file and the line, and shows the line where it is a slip in the syntax.
- `field.stillAt` and `field.fps` follow a loop by themselves: `loopSeconds: 6` or `loopSeconds: 2.25` alone was an error about a key nobody wrote.
- An unknown key is answered with the keys there are, a slip in a name with the name (`honeycom`: did you mean "honeycomb"?), and a value given in short with how to write it (`field: "honeycomb"`, `taglines: "Hello"`).
- The build warns when a pattern made of thin lines is drawn in cells too large for it, as a config of 0.4 has them.
- `ascii-banner build --json` prints the file, its stats and the warnings for scripts. `fonts` and `presets` take `--config` and list what its plugins add. `presets` says how each field is drawn.
- The field `fire` builds twice as fast, the exit `burn` nearly so, to the same bytes.
- The package exports `PluginError`, a `ConfigError` with `plugin`, `kind`, `preset` and `cause`.
- `CONTRIBUTING.md` and `AGENTS.md`. The tests run on GitHub for every pull request and every push to `main` and `dev`, on Node 20 to 26, Linux, macOS and Windows.

## [0.4.3] - 2026-12-27

- **Letters in 3D**: `tagline.depth: { size: 3 }`, for any font drawn in blocks, your own `.ttf` included (`depth: 3` for short). Once a line has settled its sides and undersides grow out behind the faces, sway as if one walked past, and fold up before an exit. `turn`, `tilt` and `perspective` set the view, `sway` and `seconds` the motion.
- **Lines that differ**: a tagline can be a list of `{ text, font, rows, ink, layout, shadow, shadowGlyphs, depth, color, gradient }`, so a name in big letters can have a small line in other colours under it. Every reveal and exit takes them as they are.
- **`plain`**, a font that is no font: one row of text as you type it. Thirty-two bundled fonts.
- **Twelve palettes**: `palette: "aurora"` colours the field, the letters, a field inside them and the cards; any colour you give wins. `ember`, `amber`, `copper`, `moss`, `phosphor`, `lagoon`, `glacier`, `aurora`, `dusk`, `neon`, `sakura`, `graphite`. `ascii-banner presets` lists them.
- Text drawn as text, a `plain` line or a card, can be in Latin with its accents, Cyrillic or Greek, with typographic marks, arrows and other signs: each script is a subset of the embedded font that goes in only when it is used (3 to 20 KB). A card used to show `?` for such a letter in a name from GitHub and to refuse it in a row of your own.
- README: the `stars` example shows letters with depth over a plain line, in a palette. The gallery shows the palettes, `plain`, depth and lines that differ.

## [0.4.2] - 2026-12-27

- **A field inside the letters**: `tagline.field: { preset: "fire" }`. Fire, rain, water or any other field preset moves inside them, in 2–8 `colors` or in shades of the letters' own, dithered into one another. It works with every reveal, exit, font and shadow; see `docs/fonts.md`.
- **Six exits** besides `infall`, for `reveal.exit.preset` after any reveal: `encrypt` (the line turns back into noise), `erase` (a cursor deletes it, as if somebody held backspace), `dissolve` (cell by cell in a wave), `crumble` (the letters crack, fall and pile up), `burn` (they burn down from their tops, with the flames of the `fire` field) and `wind` (they blow away as dust).
- Fixed: Safari drew next to nothing of a dense field under `field.gradient`, and no letter shadows under `tagline.gradient`. The jellyfish example is 13 % larger for it; a banner without gradients is as it was.
- Fixed: in Chrome the hole a tagline makes in the field opened only at the end of `wipe` and `dissolve`, not along with the letters. A mask inside a mask was not repainted while only the inner one moved.
- `fire`: new option `core`, how bright the gas is behind a flame's front, and `width` goes up to 2, for a fire whose ends are out of sight.
- README: a ninth example, fire inside the letters, and an exit of its own for each of seven. The gallery shows the exits and four fields inside letters.

## [0.4.1] - 2026-12-27

- **Any TrueType font as a tagline font**: `tagline.font: "./Lobster.ttf"`. Its letters are drawn into text cells at build time, each cell in the glyph whose ink lies most like the letter there; `tagline.rows` sets how many rows a capital takes, `tagline.ink` what it is drawn with (`"blocks"`, `"solid"`, `"ascii"`). Letters beyond ASCII work if the font has them, Cyrillic included. The font file does not go into the SVG.
- **Twelve bundled outline fonts** (SIL OFL 1.1): `sans`, `poster`, `slab`, `marquee`, `stencil`, `techno`, `speed`, `neon`, `gothic`, `brush`, `swash`, `horror`. Thirty-one bundled fonts.
- `tagline.shadow`: `"line"` as ANSI Shadow has it, `"shade"` or `"none"`, on any font and in place of the shadow it has drawn in. `marquee` with its `"line"` is the ANSI Shadow look under a clear licence.
- `tagline.gradient`: 2–8 colours from the top of the letters to the bottom.
- `ansi-shadow` draws `+ = | { } \ ~`, quotes and `` ` ``, which it used to leave out.
- `tagline.maxHeight` defaults to `null`: 0.34 as before, 0.55 for an outline font.
- `typewriter` over several lines gives each line its cursor, as tall as its letters.
- `ascii-banner fonts --font <name or path>` sets a sample in one font, yours included.
- README and gallery: no longer all red with one ending. Eight examples, one for each reveal, each in its own colours; every field, reveal, font and glyph set of the gallery in its own hue, scenes beside their text. Example files renamed after their new reveals: `eye-typewriter`, `tornado-glitch`, `rain-scramble`; `vortex-glitch` is gone (the gallery keeps the field).

## [0.4.0] - 2026-12-26

Upgrading from 0.3: a config made by `init` pins `size.height: 240` and `budget.maxBytes: 1048576`. To add a card, or a scene that needs more room, set them to `"auto"` and `null` (or delete the lines).

- **Breaking:** `blocks-3d` is redrawn. The letters recede one column right and one row up as solid blocks, the top of every stroke in `▇` and its right side in `▉`: 8 rows (was 9), `shadowGlyphs` default `"▇▉"` (was `"▓▒"`), 13 columns per 5-pixel letter (was 16). A config that pinned `shadowGlyphs: "▓▒"` for it now draws the depth solid; drop the key. `tools/mkfont.mjs` gains the voxel renderer behind it.
- **Breaking:** `blocks-iso` is removed; a config naming it fails. Nineteen bundled fonts, five block faces.
- New field preset `blackhole`: a black hole and its accretion disc, ray-traced along the paths light takes around it, so the disc's far side arches over the shadow (`x`, `y`, `size`, `tilt`, `roll`, `spin`, `inner`, `outer`, `falloff`, `beaming`, `contrast`, `gain`, `turns`, `flows`, `stars`, `seed`).
- New field presets `eye`, a reptile's eye that turns to the text, narrows its pupil and blinks (`size`, `slit`, `pupil`, `look`, `blinks`, `skin`), and `tornado`, a funnel under a turning cloud with debris round it (`size`, `bend`, `turns`, `debris`, `cloud`).
- New field presets `jellyfish`, a sea nettle swimming in whole pulses, its arms and tentacles towed through the water behind it (`size`, `tilt`, `pulses`, `tentacles`, `others`, `snow`), and `fire`, flames and sparks out of a fluid simulation that burns back into its own first frame (`width`, `size`, `sparks`). Seventeen field presets.
- Placement: a field with one subject (`blackhole`, `eye`, `tornado`, `jellyfish`, `fire`, `solid`, `vortex`, `interference`) stands where the text is not: in the middle without taglines, on the other side of text moved aside with `tagline.x`, above or below text moved with the new `tagline.y`. `halo` follows the text. Their `x` and `y` options default to `null`, that place; `vortex`, `interference` and `halo` gain them. `field.flip` mirrors any field left to right, and by default (`null`) a subject left of the text, so that it still faces it. Next to cards a scene keeps to the header, as if that were the whole banner.
- `reveal.exit`: how a settled line leaves over the last seconds of its hold, after any reveal (`preset`, `seconds`, `fps`, `options`). `"infall"` draws it into the field's focus; `"none"`, the default, cuts to the next line as before. An exit too short for one frame is left out with a warning.
- New reveal `infall`: a tagline streams out of the field's focus and settles (`turns`, `stagger`, `pull`). A field preset can name that point with `focus()`; reveals get it as `ctx.focus`. `solid`, `vortex` and `interference` name theirs too.
- `field.cells: "shape"` draws the ramp glyph whose ink lies most like what the cell shows, from 2 × 4 samples: contours come out as strokes instead of steps, in every preset. New glyph set `shape`, its default ramp. `src/glyphshapes.mjs` holds the glyphs' ink, measured by `tools/mkshapes.mjs`.
- Info cards inside the banner, laid out like neofetch (`cards: [...]`, any number), each of a GitHub user (`user`) or repository (`repo`): a portrait (the avatar in four tones on a dark screen, a frozen `solid` torus, or none), a header, your own rows (`rows`) and GitHub's (`show`), and for a person a year of contributions (`activity`: `sparkline`, `calendar` in GitHub's shades, or `none`). Cards flow after the taglines in rows on the field's grid, a whole row wide or two side by side (`width`: `full`, `half` or px), or sit where `at` puts them; the field under a card is cleared (`backdrop: "window"`), faint (`dim`) or cleared around its glyphs (`cut`). `ascii-banner fetch` snapshots every card into one file (`data`, `banner.data.json` by default; one GraphQL query per card; public, non-fork repositories only, a private repository is refused; only what the cards draw is kept) and `build` draws them from it offline and byte-identically (`--data <path>` reads another snapshot). Cards and nothing else (`taglines: []`, `field.preset: "none"`) make a plain card image. See `docs/card.md` and its three examples; `cardKey`, `fetchCards` and `readCards` are exported next to `buildBanner`.
- How a card comes in: out of the field as a whole (`reveal`: `wave`, a front bent by the field's brightness; `drops`, rings; `crystal`, scattered cells) or line by line (`type` behind a cursor, `decode` out of noise, `slide`, `glitch`); then its numbers count up and a band of light crosses the activity. `intro` plays it `once`, in a `loop` (back into the field and out again every `period` s, `field.loopSeconds` by default) or not at all (`none`), and `delay` staggers the cards (1.2 s, then 0.8 s more per card); under `prefers-reduced-motion` every card is still. Its looks: the values, the handle and the description in `ink` (a grey, `#7d8590`, by default; `null` = the accent), rows as `key ··· value` or neofetch's `key: value` (`layout`: `dots`, `colon`), a row of colour blocks (`swatches`), the avatar in its own colours or in greys (`avatarColors`: `accent`, `natural` with a 16-colour palette, `gray`).
- `size.height` defaults to `"auto"`: as tall as the taglines (240 px, as before) and the cards need; a number fixes the canvas. `tagline.width` (`full`, `half` or px) and `tagline.height` (`null` = 240, or the whole canvas when there are no cards and `size.height` is px) make the taglines a block that cards can sit beside. `budget.maxBytes` defaults to `null`, automatic: 3 MiB per 240 px of canvas height, never less than 3 MiB, with a warning from a third of that on.
- Nine worked examples at the top of the README, each with its config under `docs/examples/`; `npm run examples` rebuilds them.
- New reveal `decrypt`: from the first tick the whole line is cycling noise, and the cells lock into their glyphs in a left-to-right sweep that is ragged cell by cell (`lanes`, `spread`, `wander`, `burst`, `noiseFrames`, `noiseAlpha`).
- `typewriter` types letter by letter: each tagline character is one keystroke showing its whole figlet glyph, keystrokes land at uneven intervals (new option `jitter`) and the cursor sits after the last typed letter; a tagline of several lines is typed one line after another. `figletLaid()` in `src/figlet.mjs` reports every character's column span, and reveal presets get it as `ctx.lines`.
- New field preset `sharks`: sharks seen from above cruise across the banner, each bending along its own meandering course at its own depth and turning round off-screen between crossings, eight species or `mix`, an optional school of one-cell fish. Outlines after [ascii-sharks](https://github.com/stackedlol/ascii-sharks) by drewdi, MIT (`THIRD-PARTY.md`).
- New field preset `solid`: a lit torus, trefoil knot or rounded cube, ray-marched per sample through a perspective camera and turning whole turns per loop about x, y and z (`shape`, `x`, `y`, `size`, `turns`, `light`, `ambient`, `specular`, `shininess`).
- `field.cells: "half"` draws every field cell as a top and a bottom pixel (`▀ ▄ █`), each thresholded on its own (Bayer with `dither`): twice the resolution, square pixels at `fontSize: 10, rowPitch: 12`. Block rows must overlap by 1 px or more, since Firefox snaps text rows to whole device pixels and rows exactly a block apart show hairline gaps; `font.blockHeight` (1.32 em for JetBrains Mono) sets the bound. A block row starts at its first drawn cell, so a solid off to one side stays small.
- `field.gamma` defaults to `null`, the preset's own: 1.35 for every preset of 0.3, as before. A preset may set `gamma` next to `ramp` and `bands`.
- `tagline.x` places the taglines across the width: each line centres on that fraction (0.5, centred, as before), and a line that would cross an edge stops a column short of it. With a lower `tagline.fill` it leaves room beside the text, e.g. for a `solid`.
- A tagline may hold several lines (`"beyond\nthe edge"`), aligned by `tagline.x`; `tagline.margin` is how many columns a tagline moved aside keeps clear of the edge (1, as before).
- Smaller files, 8 to 18 % on the examples: runs inside a row are `<a>` elements without a link, which draw like `<tspan>` in half the bytes. The pixels stay: identical in Firefox, up to 20 of them off by 1/255 in Chromium.
- A tagline character the font has no shape for (`+`, `=`, quotes and a few more in `ansi-shadow`) is named in a warning; it used to vanish without a word. An output that cannot be written is a one-line error, exit code 1, and an option left over from another preset is named as such.
- The warning about letters too small to read says what holds them down: `tagline.maxHeight` when it is the height, not always the width.
- Tests: `npm test` (`node --test`, no dependencies).
- Docs: the byte figures in `docs/reveals.md` and `docs/fields.md` are re-measured on the current build (each was 1,332 bytes low).

## [0.3.0] - 2026-10-24

- **Breaking:** the `static` field, the `fade` reveal and the `digital` and `bubble` fonts are removed; a config naming them fails. Ten field presets, six reveals plus `none`, twenty bundled fonts.
- Colours: `field.colors` (1–3 per band, dim to bright) or `field.gradient` (2–8 stops, left → right), `tagline.color` (letters, scramble noise, glitch flashes, typewriter cursor) and `tagline.shadowColor`. Each defaults to `accent`.
- Glyph sets: `field.ramp` takes `classic`, `digits`, `dots`, `squares`, `shapes`, `shade`, `binary` or `lines`. A glyph beyond ASCII costs 3 bytes, so a dense field in `dots`, `squares`, `shapes`, `shade` or `lines` needs `field.bands: 1` to stay under 1 MiB. The embedded font subset grows to 303 glyphs.
- `reveal.pool`: the glyphs of scramble's noise and glitch's flashes, a set name or a string; `null` = the field's ramp.
- `field.preset: "none"` draws no field, `field.fps: 0` one still frame (the one at `stillAt`), `reveal.preset: "none"` shows each line for its slot without animation. One line over no field or a still one is a static SVG.
- Two extruded block faces, `blocks-3d` and `blocks-iso` (default layout `fit`). Block faces draw their gaps as hardblanks, so `tagline.layout: "fit"` keeps letters and words apart.
- An unknown `tagline.font` name fails with the list of bundled names.

## [0.2.0] - 2026-10-24

- Twenty bundled tagline fonts: `ansi-shadow`, 15 BSD-3 FIGlet fonts and 4 original block faces (`ascii-banner fonts` lists them).
- Eleven field presets (`field.preset`, `field.options`) and seven reveal presets (`reveal.preset`, `reveal.options`); `ascii-banner presets` lists them.
- `reveal` replaces `decode`, and `field.preset` / `field.options` replace `field.waves` / `field.drive`. The old keys are still accepted.
- Each field row is now written as per-band texts or tspan runs, whichever is shorter: the default banner went from 951,285 to 877,686 bytes with pixel-identical output.
- **Breaking:** a `tagline.font` given as a path now defaults to `layout: "header"` and no dimmed shadow glyphs. Set `layout: "full", shadowGlyphs: "═║╔╗╚╝"` to get the 0.1 look.

## [0.1.0] - 2026-10-12

- First release: a config-driven generator of animated ASCII-field SVG banners for GitHub READMEs. A travelling wave field precomputed into a CSS frame-flip loop, `ansi-shadow` taglines with a `decode` reveal, one config file, zero dependencies, Node ≥ 20.

[Unreleased]: https://github.com/hartestarke/ascii-banner/compare/v0.6.0...HEAD
[0.6.0]: https://github.com/hartestarke/ascii-banner/compare/v0.5.0...v0.6.0
[0.5.0]: https://github.com/hartestarke/ascii-banner/compare/v0.4.3...v0.5.0
[0.4.3]: https://github.com/hartestarke/ascii-banner/compare/v0.4.2...v0.4.3
[0.4.2]: https://github.com/hartestarke/ascii-banner/compare/v0.4.1...v0.4.2
[0.4.1]: https://github.com/hartestarke/ascii-banner/compare/v0.4.0...v0.4.1
[0.4.0]: https://github.com/hartestarke/ascii-banner/compare/v0.3.0...v0.4.0
[0.3.0]: https://github.com/hartestarke/ascii-banner/compare/v0.2.0...v0.3.0
[0.2.0]: https://github.com/hartestarke/ascii-banner/compare/v0.1.0...v0.2.0
[0.1.0]: https://github.com/hartestarke/ascii-banner/releases/tag/v0.1.0
