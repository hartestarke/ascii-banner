# 0.5.0: plugins and the live preview (branch `feat/plugins`)

The working spec of this branch. **Delete it before the branch merges.** It
replaces `WIP.md` of `feat/plugins-dx`, whose pieces are ported here by hand:
that branch is from before 0.4.0 and its tip does not build.

## What it is for

1. **Live preview.** `ascii-banner dev`: edit the config in your editor, see the
   banner in the browser at once.
2. **Plugins.** Other developers add their own fields, reveals, exits, glyph
   sets, fonts and palettes without forking, and share them as one file.

Not here: the browser sandbox, which comes next and starts from a style tile.

## Invariants

- Every config that builds on 0.4.3 builds byte for byte the same.
- Zero dependencies, Node >= 20, deterministic output.
- A bundled preset runs as fast as before: guards are for plugins alone.
- A plugin needs no imports: helpers come as `lib`, so it runs under
  `npx github:...` from a folder with nothing installed.

## Interface

`plugins: [{ name, fields?, reveals?, exits?, glyphSets?, fonts?, palettes? }]`

- Each kind is an object of entries by name, in the bundled contract
  (`src/fields/index.mjs`, `src/reveals/index.mjs`, `src/exits/index.mjs`,
  `src/glyphsets.mjs`, `src/fonts.mjs`, `src/palettes.mjs`).
- `make(g, o, cfg, lib)`, `place(text, lib)`, `focus(g, o, lib)`; `render(ctx)`
  with `ctx.lib`. `lib` is frozen.
- `fonts`: `{ file, ... }`, `file` a `.flf` or `.ttf` relative to the config.
- A name already taken, by a bundled entry or another plugin, is a config error
  naming both. A wrong shape is a config error with the exact path.
- Plugin code that throws or returns something outside the contract is a
  `PluginError` (a `ConfigError`) naming plugin, kind and preset; the CLI prints
  the author's stack under it and exits 1.
- `src/registry.mjs` `registryOf(cfg)` is the one place that knows what names a
  config can use.

CLI: `dev [--config] [--data] [--port] [--host]`, `new <field|reveal|exit> <name>
[--dir] [--force]`, `presets --config`, `fonts --config`, `build --json`.

`dev`: HTTP on 127.0.0.1; `/`, `/banner.svg`, `/events`, GET and HEAD only, the
Host header checked. A fresh process per build, stopped when a newer change
comes or it takes too long. It watches the files the config really loads.

## Acceptance

| # | check | how | state |
|---|---|---|---|
| 1 | 0.4.3 configs byte-identical | 67 configs against the tag; `npm run gallery` and `npm run examples` leave `git status` clean | |
| 2 | a plugin of every kind builds, alone and together | `test/plugins.test.mjs` | |
| 3 | wrong plugins fail with the path or the plugin's name | `test/plugins.test.mjs` | |
| 4 | a save shows in the browser in about a second, a broken save shows its error over the last good banner | `test/dev.test.mjs`, by hand in a browser | |
| 5 | a change of a plugin, a font or the snapshot rebuilds as well | `test/dev.test.mjs` | |
| 6 | the dev server answers its own page alone | `test/dev.test.mjs`, `/security-review` | |
| 7 | `new` writes presets that build as they are | `test/scaffold.test.mjs` | |
| 8 | every snippet of `docs/plugins.md` builds | `test/docs.test.mjs` | |
| 9 | CI runs the tests on every push and pull request | `.github/workflows/ci.yml` | |
| 10 | a newcomer makes a field of their own from the docs alone | a fresh critic | |
