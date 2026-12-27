// ascii-banner config. Every knob is listed with its default; delete any line
// to fall back to the default, or change it and rebuild:
//   npx --yes github:hartestarke/ascii-banner build
// To see it in the browser while you change it:
//   npx --yes github:hartestarke/ascii-banner dev
// Unknown keys are an error, so a typo can't silently do nothing.
export default {
  // px, the viewBox; the README <img> scales it down responsively. File size
  // grows with width × height, and so does the budget below. height: "auto" =
  // as tall as the taglines' block and the cards need, or px: a fixed canvas
  // they must fit into.
  size: { width: 880, height: "auto" },

  // The base hue: field, taglines and shadows are this colour at different
  // alphas, so the banner reads on light, dark and dimmed themes alike.
  // tagline.color / gradient / shadowColor and field.colors / gradient override it per part.
  accent: "#E62D42",

  // Or colours that go together, for the field, the letters and the cards: ember,
  // amber, copper, moss, phosphor, lagoon, glacier, aurora, dusk, neon, sakura or
  // graphite. Any colour given below wins over it; an accent of your own colours the cards.
  palette: null,

  // Lines revealed one after another, in this order; [] = field only. "\n"
  // breaks one into lines ("two\nlines"; raise tagline.maxHeight for them). The
  // default font, ANSI Shadow, is caps only (lowercase renders as caps); most
  // others have lowercase. A character the font lacks renders as
  // its "?" glyph, one it has no shape for as
  // nothing, both with a build warning.
  // A line can have a font, a size (rows) and colours of its own, e.g. a name with
  // a line of plain text under it:
  //   [{ text: "Ada", font: "poster" }, { text: "builds engines", font: "plain", color: "#7d8590" }],
  taglines: ["hello world", "ascii banner", "make it yours"],

  tagline: {
    fill: 0.92, // fraction of the width the widest tagline spans at most...
    // ...and fraction of the height the letters span at most; null = 0.34, or
    // 0.55 for an outline font, or 0.75 for lines that differ.
    maxHeight: null,
    // Centre of each tagline as a fraction of the width: 0.5 = centred, lower
    // = further left. A line that would cross an edge stops `margin` columns
    // short of it. Also where a tagline's narrower lines sit in it. A field with one subject
    // (blackhole, eye, tornado, jellyfish, fire, solid, vortex) moves to the side the text leaves free.
    x: 0.5,
    y: 0.5, // where the taglines sit in the height: 0 = top, 1 = bottom
    margin: 1, // columns a tagline moved aside with x or y keeps clear of the edge
    lineHeight: 1.2, // em, row pitch; block glyphs span -0.3..1.02em, so ≤ 1.32 stays seamless
    shadowAlpha: 0.5, // alpha of the shadow strokes vs the solid blocks
    color: null, // #rrggbb of the letters and the reveal's noise and cursor; null = accent
    gradient: null, // 2–8 #rrggbb stops, top → bottom over the letters, in place of color
    shadowColor: null, // #rrggbb of the shadow strokes, drawn at shadowAlpha; null = as the letters
    // A field that moves inside the letters, whatever reveal brings them:
    // field: { preset: "fire", colors: ["#7F1D1D", "#B91C1C", "#EA580C", "#F59E0B", "#FCD34D"] }
    // sets them on fire. In place of color, gradient and shadowColor; "none" = without.
    field: {
      preset: "none", // any field preset; the ones that fill the width suit best
      options: {}, // the preset's own
      colors: null, // 2–8 #rrggbb, dark to bright; null = color, faint to full
      fps: 10, // 0 = a still field
      loopSeconds: 4, // the file grows with fps × loopSeconds
      gamma: null, // > 1 = darker; null = the preset's
      dot: 5, // px, about the side of its square dots
      dither: 4, // 2, 4 or 8: a Bayer pattern mixes one colour into the next; 0 = plain steps
    },
    // Letters in 3D, in any font drawn in blocks and in place of a shadow: the
    // sides grow once the line has settled, sway, and fold up before an exit.
    depth: {
      size: 0, // columns the letters are deep, 1 to 8 (3 is a good start); 0 = flat; depth: 3 is short for { size: 3 }
      turn: 0, // the side seen: -1 = the left one, 1 = the right one, 0 = neither
      tilt: 0.7, // 1 = the undersides, -1 = the tops
      perspective: 0.8, // how far the far edges run together in the middle; 0 = all letters alike
      sway: 0.6, // how far the view goes to either side of `turn` and back; 0 = still
      seconds: 5, // about one sway there and back
    },
    knockout: 6, // px the field is cleared around the letters; 0 = off
    // A bundled font (`ascii-banner fonts` lists them: sans, poster, gothic,
    // brush, neon, standard, slant, ... or plain, the text itself) or a path to any .ttf or .flf,
    // relative to this file.
    font: "ansi-shadow",
    // The letters' shadow, in place of the font's own: "line" (box-drawing
    // strokes), "shade" (░) or "none"; null = the font's own, if it has one.
    shadow: null,
    // Outline fonts only (.ttf: sans, poster, slab, marquee, stencil, techno,
    // speed, neon, gothic, brush, swash, horror): text rows of a capital, 3 to
    // 24, and what the letters are drawn with, "blocks", "solid" or "ascii".
    // null = the font's default.
    rows: null,
    ink: null,
    // Figlet fonts only (.flf): glyph spacing, "full" (butted together), "fit" (moved together until they
    // touch), "smush" (merged where they touch) or "header" (as the .flf says).
    // null = the font's default: "full" for ansi-shadow and the block faces,
    // whose spacing is drawn in; "header" for the FIGlet fonts and paths.
    layout: null,
    // Figlet fonts only: glyphs drawn at shadowAlpha; all others are solid. null = the
    // font's default: "═║╔╗╚╝" for ansi-shadow, "░" for blocks-shadow, "▇▉"
    // for blocks-3d, "" (single tone) for every
    // other font and for paths.
    shadowGlyphs: null,
    // The taglines' block, at the top left: "full" (the whole width), "half"
    // (cards fill the rest of its row) or px.
    width: "full",
    // px; null = 240, or the whole canvas when there are no cards and size.height
    // is px, or 0 (no header) when there are cards and no taglines.
    height: null,
  },

  // How each line appears. Every preset hides the line outside its slot, holds
  // it settled for `hold` and opens the knockout with the letters. A top-level
  // `decode: {...}` block is an alias of preset "scramble" with those knobs.
  reveal: {
    // "scramble" | "decrypt" | "typewriter" | "wipe" | "dissolve" | "fall" | "glitch" |
    // "infall", or
    // "none": each line just shows for its slot, no animation
    preset: "scramble",
    seconds: 2.2, // s a line spends revealing
    hold: 5.8, // s a settled line holds before the next one starts
    fps: 20, // steps per second of stepped reveals; scramble reads as noise below ~15
    // Glyphs of the scramble / decrypt / glitch noise: a glyph set (see field.ramp) or
    // your own string, spaces ignored. null = the field's ramp glyphs; for the
    // rain field those are all bars, and pool: "classic" mixes the noise up.
    pool: null,
    // The preset's own knobs: omitted ones keep its defaults, unknown ones are an
    // error. All of them, with their defaults:
    //   scramble:   noiseFrames (6 noise frames to cycle through), lead (16 columns of
    //               noise ahead of the settled text), leadVar (0.35 = how much that
    //               differs by row), rag (3 columns a row's front strays from the mean),
    //               ragTicks (3 ticks between its turns; lower = twitchier), burst (0.85 =
    //               its pace: 0 even, 1 from a stall to a double step), noiseAlpha (0.65)
    //   decrypt:    lanes (3 interleaved lanes a cell can belong to), spread (10 columns
    //               from the first lane's front to the last's), wander (2), burst (0.5),
    //               noiseFrames (6), noiseAlpha (0.65)
    //   typewriter: cursor ("█"; "" = none), blink (0 = the cursor leaves at
    //               settle; > 0 = blink period in s during the hold), jitter (0.5 =
    //               spread of the keystroke intervals: 0 even, 1 wildly uneven)
    //   wipe:       direction ("right" | "left" | "down" | "up" | "center" | "edges"),
    //               steps (0 = smooth; n > 0 = n discrete steps)
    //   dissolve:   matrix (4; 2 | 4 | 8 dither tile), order ("bayer" | "random")
    //   fall:       from ("top" | "bottom" | "scatter"), group ("letter" | "column"),
    //               stagger (0.6 = fraction of seconds the start times spread over)
    //   glitch:     slices (3 rows jumped per tick), shift (2 = max jump, columns),
    //               flashes (4 noise flashes), noiseAlpha (0.65)
    //   infall:     turns (0.9 orbits on the way), stagger (0.5), pull (2.4 = slow
    //               start, fast end). Made for the blackhole field; at fps 8 to 12
    //   none:       no options
    options: {},
    // How the settled line leaves, over the last `seconds` of its hold, after any
    // reveal. "none" = it stays to the end and cuts to the next line. The others,
    // with their options:
    //   encrypt:  spread (14), noiseAlpha (0.65); back into the noise of `pool`
    //   erase:    cursor ("█"), pause (0.3); as if somebody held backspace
    //   dissolve: matrix (4), order ("bayer"), stagger (0.65); a wave of cells
    //   crumble:  gravity (1), chunk (2.6 rows), bounce (0.5); falls to pieces
    //   burn:     from ("top" | "left" | "right"), flames (1), sparks (90)
    //   wind:     direction ("auto" | "right" | "left"), speed (1), turbulence (1)
    //   infall:   turns, stagger, pull, as for the reveal; into the black hole
    exit: {
      preset: "none",
      seconds: 1.8, // s, at most `hold`
      fps: 10, // the file grows with seconds × fps
      options: {},
    },
  },

  field: {
    // null here and for cells below = as the preset asks: 14, 16, 10, 20 and "ramp"
    // for most; the ten patterns, aurora to helix, bring small cells and a short loop.
    fontSize: null, // px, field glyph size; bigger = fewer cells = smaller file
    rowPitch: null, // px between field rows
    // Flipbook rate; ~half a column of motion per flip, the finest the grid
    // shows. 0 = a still field: one frame, the one at stillAt.
    fps: null,
    loopSeconds: null, // s, loop length; the file holds fps × loopSeconds frames
    stillAt: null, // s into the loop, the frame prefers-reduced-motion visitors see (and fps 0 shows); null = 7, or 0.7 of a shorter loop
    alpha: { lo: 0.3, hi: 0.95 }, // field alpha of the dimmest and the brightest band
    colors: null, // 1–3 #rrggbb, dimmest band first, the last filling the rest; null = [accent]
    gradient: null, // 2–8 #rrggbb stops, left → right across the width, at the band alphas; not with colors
    // Alpha bands the ramp levels fold into: 3 = lo / mid / hi, 2 = lo / hi,
    // 1 = all at hi (smallest file). null = the preset's default. Capped at the
    // ramp's level count ("binary" has 2), so every band, and its colour, draws.
    bands: null,
    // Brightness ramp, dim → bright: levels separated by spaces, the characters
    // of a level interchangeable; level 0 (empty) is implicit. Or a glyph set:
    // "classic", "digits", "dots", "squares", "shapes", "shade", "binary",
    // "lines" or "shape". null = the preset's ramp (waves: "classic"). Non-ASCII glyphs
    // cost 3 bytes each, so on a dense field like waves pair them with bands: 1.
    ramp: null,
    // > 1 deepens the dark side of the gradient (not applied to `sample`);
    // null = the preset's (1.35, blackhole: 1.15, the other scenes and the ten patterns: 1).
    gamma: null,
    // 0 = plain quantising with a little per-cell jitter; 2, 4 or 8 = ordered
    // (Bayer) dither of that size, which turns gradients into regular patterns.
    dither: 0,
    // "ramp" = one ramp glyph per cell. "half" = each cell split into a top and
    // a bottom pixel drawn with ▀ ▄ █: twice the resolution, no ramp (pair with
    // dither). Block rows must overlap: rowPitch ≤ fontSize × font.blockHeight
    // − 1, so fontSize 10 with rowPitch 12 (square 6 px pixels). Block glyphs
    // cost 3 bytes each: solid, sharks and stars stay under 1 MiB, a dense
    // field like waves does not. "shape" = the ramp glyph whose ink
    // lies most like what the cell shows, so contours stay contours; a null ramp
    // is the "shape" set. Pair with fontSize 8, rowPitch 9.5 and a short loop.
    cells: null,
    // true = the field mirrored left to right; null = only a scene that stands
    // left of the text, so that it still faces it.
    flip: null,
    // The brightness field: waves, stars, rain, caustics, ripples, interference,
    // halo, mesh, contour, vortex, sharks, aurora, ridges, currents, labyrinth, honeycomb,
    // scales, mosaic, braid, strings or helix fill the banner behind text in the middle;
    // solid, blackhole, eye, tornado, jellyfish and fire stand beside it (see
    // docs/fields.md); "none" = taglines without a field (no options). `options` tunes
    // the chosen preset: omitted keys keep its defaults, unknown keys are an
    // error; `ascii-banner presets` lists them all. Those of waves, with their defaults:
    //   options: {
    //     // Plane waves summed into the field. fx, fy = cycles per banner WIDTH (on
    //     // both axes, so lobes stay round); k = whole cycles per loop, which keeps
    //     // the seam exact. Keep every k distinct; k = 0 is a standing component.
    //     waves: [
    //       { fx: 0.75, fy: 0.55, k: 1 },
    //       { fx: -0.35, fy: 0.95, k: -1 },
    //       { fx: 0.95, fy: -0.4, k: 0 },
    //     ],
    //     drive: 2.4, // wave-sum divisor; lower = more saturated highlights and deeper troughs
    //   },
    preset: "waves",
    options: {},
    // Your own brightness function in place of the preset:
    //   (x, y, t) => number in [0, 1]; x, y = cell centre in px, t = s into the loop.
    // Make it periodic in t over loopSeconds, or the loop seam jumps (the build
    // warns). Example:
    //   sample: (x, y, t) => 0.5 + 0.5 * Math.sin(x / 60 + (2 * Math.PI * t) / 20),
    // Lighting every cell costs more bytes than the waves preset: pair it with
    // bands: 1 or a shorter loopSeconds to stay under 1 MiB.
    sample: null,
  },

  font: {
    file: null, // a .woff2 path, relative to this file; null = the bundled JetBrains Mono subset
    advance: 0.6, // em, that font's glyph advance (JetBrains Mono: 0.6)
    blockHeight: 1.32, // em, that font's full block █ height (JetBrains Mono: 1.32); field.cells "half" and "shape" use it
  },

  budget: {
    // Raw bytes above which the build fails; null = 3 MiB per 240 px of canvas
    // height (3 MiB for a 240 px banner, more as cards make it taller), with a
    // warning from a third of that on; 0 = no limit.
    maxBytes: null,
  },

  // The snapshot of GitHub the cards are drawn from, relative to this file:
  // `ascii-banner fetch` writes it (needs GITHUB_TOKEN; public, non-fork repos
  // only) and `build` reads it, offline. Commit it next to the banner.
  data: "banner.data.json",

  // Info cards inside the banner, laid out like neofetch, each of a GitHub
  // user or repository. They flow after the taglines in rows, left to right,
  // and an "auto" size.height grows to hold them. [] = none. Every key of a
  // card with its default; only user or repo is required. See docs/card.md.
  //   cards: [{
  //     user: "octocat", // a GitHub login: a person's card; or
  //     repo: null, // "owner/name": a repository's card (give one of the two)
  //     title: null, // the header's leading name; null = the name on GitHub, else the login / repo
  //     // Your own [key, value] rows, shown before GitHub's, e.g.
  //     //   [["role", "backend engineer"], ["stack", "Go · Postgres · k8s"]]
  //     rows: [],
  //     // GitHub's rows in order; null = all of them:
  //     //   person: "uptime", "repos", "languages", "contributions"
  //     //   project: "release", "license", "stats", "commits", "languages"
  //     show: null,
  //     // A person's last year: "sparkline" (per week), "calendar" (per day,
  //     // in GitHub's shades) or "none"; null = sparkline (a project has none).
  //     activity: null,
  //     // Rows as "key ···· value", the value right-aligned ("dots"), or as
  //     // neofetch's "key: value" ("colon").
  //     layout: "dots",
  //     // #rrggbb of the values, the handle and the description: a grey that
  //     // reads on light and dark pages alike; null = the accent, like the keys.
  //     ink: "#7d8590",
  //     swatches: false, // a row of colour blocks under the rows, as neofetch ends: the accent's shades, or the avatar's palette
  //     // "avatar" (the GitHub avatar), "solid" (a turning torus, frozen) or
  //     // "none"; null = avatar for a person, solid for a project.
  //     portrait: null,
  //     // The avatar in four tones of the accent ("accent"), in its own colours
  //     // ("natural", a 16-colour palette, about twice the bytes) or in 8 greys ("gray").
  //     avatarColors: "accent",
  //     screen: "#0d1117", // #rrggbb behind the avatar, so it reads on light pages too; null = none
  //     textSize: 13, // px
  //     width: "full", // "full" (a whole row), "half" (two side by side) or px, at least 360
  //     at: null, // { x, y } px: placed there, out of the rows; null = in the rows
  //     // What the field does under the card: "window" (cleared), "dim"
  //     // (faint) or "cut" (cleared around its glyphs, by tagline.knockout px).
  //     backdrop: "window",
  //     // How the card comes in: out of the field as a whole, "wave" (a front
  //     // left to right), "drops" (rings) or "crystal" (scattered cells), which
  //     // need a field; or line by line, "type" (typed at a cursor), "decode"
  //     // (noise locking into the words), "slide" (in from the right) or
  //     // "glitch" (flickers in, jumping sideways). null = "wave", or "type"
  //     // with no field.
  //     reveal: null,
  //     // "once", "loop" (back into the field and out again every `period` s)
  //     // or "none" (still). Under prefers-reduced-motion a card is always still.
  //     intro: "once",
  //     period: null, // s, one cycle of intro "loop"; null = field.loopSeconds, or enough of a pattern's short ones to make 20 s
  //     delay: null, // s, when the intro starts; null = 1.2 s, then 0.8 s later for each card after it
  //   }],
  cards: [],

  // Fields, reveals, exits, glyph sets, fonts and palettes of your own or somebody
  // else's, to be named above like the bundled ones. `ascii-banner new field pulse`
  // writes one to start from. See docs/plugins.md.
  //   import pulse from "./pulse.mjs"; // at the top of this file
  //   plugins: [pulse],
  plugins: [],
};
