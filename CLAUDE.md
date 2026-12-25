# ascii-banner

## Check and run
- `bash .claude/hooks/stop-check.sh` (~4 s in WSL, ~5 s from Windows over `\\wsl.localhost`): `node --check` on bin/, src/, tools/ plus a smoke build of `banner.config.mjs` and of each `docs/examples/card*.config.mjs` banner (its cards offline, from the snapshot it names); it is also the project Stop hook. `npm test` (~6 s, `node --test`) covers shape cells, `blackhole`, `infall`, exits, placement, the scenes and multi-line taglines; the hook does not run it. No linter, zero dependencies (nothing to install), Node >= 20.
- `node bin/ascii-banner.mjs build --out "$(mktemp --suffix=.svg)"` (~0.3 s) renders `banner.config.mjs`; without `--out` it overwrites `banner.svg`. `node bin/ascii-banner.mjs presets` and `node bin/ascii-banner.mjs fonts --sample "Hello"` (~0.1 s) list the presets and fonts.
- `npm run gallery` (~1 s), `npm run examples` (~1 s) and `node tools/mkfont.mjs --all` (~0.2 s) regenerate `docs/gallery/`, `docs/examples/` and `fonts/block/*.flf`. Output is deterministic: a rerun on an unchanged tree leaves `git status` clean. The card examples build offline from one committed snapshot, `docs/examples/cards.json` (their `data`); `GITHUB_TOKEN=$(gh auth token) node bin/ascii-banner.mjs fetch --config docs/examples/cards-pair.config.mjs` refreshes it (network, a token with no scopes). A fetch writes only its own config's cards, so refresh from `cards-pair`, the example that holds both the `user` and the `repo` card.

## Gotchas
- Look at a banner through `<img>` or at an SVG with `text-rendering: geometricPrecision`: inlined or opened on its own in Chromium on Linux, text advances round to whole px (8.4 → 8) and the grid comes out short. In a README it does not happen.
- Generated, never hand-edited: `banner.svg` (CI rebuilds and commits it on push to `main`), `docs/gallery/`, `docs/examples/*.svg`, `fonts/block/*.flf` (source `fonts/block/src/hairline.txt`).
- The build fails over `budget.maxBytes` (`null` = automatic: 3 MiB raw per 240 px of canvas height, at least 3 MiB, with a warning from 1 MiB on: 2 to 3 MiB is fine, closer to 1 is better; the default 240 px banner is ~763 KB); gallery entries are capped at 200 KB. A field preset must be exactly periodic over the loop: the build only warns on a seam above 0.02.
- Every glyph a font or ramp draws must be in the embedded JetBrains Mono subset (`fonts/glyphs.txt`, ranges in `fonts/NOTICE.md`), or the build errors; a new subset keeps `--layout-features=''` so `//` and `||` never ligate, and needs `CHROME=<binary> node tools/mkshapes.mjs`: `src/glyphshapes.mjs` holds the ink of every glyph for `cells: "shape"`.
- Before 1.0 a minor may break configs: mark it **Breaking** under `[Unreleased]` in CHANGELOG.md.
- README and docs state counts (seventeen fields, eight reveals, nineteen fonts, nine glyph sets): update them with every preset or font change.
- Firefox draws glyphs in a child (`<tspan>`, or the shorter `<a>` that `src/rows.mjs` uses) 1 px lower than bare text in the same `<text>` (never mix them in one row) and ignores CSS transforms on `<clipPath>` children (move the clipped group, counter-shift its content).
- A change to the snapshot's shape bumps `SNAPSHOT_VERSION` (src/card/fetch.mjs); older snapshots, the example fixture `docs/examples/cards.json` included, then fail with "fetch again": refetch them. The snapshot keeps only what the cards draw, since users commit it next to the banner.
- Release X.Y.Z from `main`: bump package.json, turn `[Unreleased]` into `[X.Y.Z] - date` with its compare link, move the `#vX.Y.Z` pins (README, docs/card.md), push a signed tag `vX.Y.Z`, publish a GitHub release whose notes are that CHANGELOG section. Users pin tags: never move one.

## Decisions (do not re-open)
- Fonts: fully free licences only (BSD-3 FIGlet, OFL, the project's own MIT block faces); no TheDraw fonts. `ansi-shadow` (no licence found) stays with its provenance notice, swappable via `tagline.font`. No licence-clean isometric FIGlet exists; the 3D face is the voxel `blocks-3d`.
- Transparent background, theme-neutral palette from one `accent`: GitHub's `<picture>`/`prefers-color-scheme` follows the OS, not the GitHub theme, so per-theme SVGs break.
- Zero runtime dependencies; neutral default taglines. Firefox's sub-pixel shift of the field with this subset was bisected without finding a cause and is accepted.
