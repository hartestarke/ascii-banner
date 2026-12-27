# Contributing

You do not have to: a field, a reveal, an exit, a font or a palette of your own is a [plugin](docs/plugins.md), and works without a change here. This page is for what should come with the tool, and for the tool itself.

## Set up

A clone and Node 20 or later. There is nothing to install.

```sh
node bin/ascii-banner.mjs dev --config docs/examples/tornado-glitch.config.mjs   # follows changes in src/ too
npm test
npm run examples      # docs/examples/*.svg
npm run gallery       # docs/gallery/
```

Following `src/`, and a package linked into `node_modules`, takes Node 22.15; before that, save the config to see a change.

## Four rules

1. **No dependencies**, neither to run nor to build.
2. **The same config gives the same bytes**, whenever and wherever it is built: no clock, no `Math.random()`, nothing read but what the config names.
3. **An old config gives the same bytes in a new version**, unless the changelog says otherwise. After your change `npm run examples` and `npm run gallery` leave `git status` clean, or change only what you meant to change.
4. **The banner has no background.** It stands on GitHub's light, dark and dimmed pages alike.

## A new preset

Start with a plugin and get it right there: `ascii-banner new field <name>`. To bring it in:

1. Move the preset to `src/fields/<name>.mjs` (`src/reveals/`, `src/exits/`) and add its line to the `index.mjs` beside it. There it imports its helpers instead of taking `lib`.
2. Give it a hue nobody has in `tools/gallery.mjs` and run `npm run gallery`.
3. Write it up in `docs/fields.md` or `docs/reveals.md`: what it shows, each option, its size. The counts in `README.md` go up by one.
4. Add a test for what is special about it. The tests that go through every preset find it by themselves.

What makes one belong here is that it is a thing of its own, not another setting of what is there, and that somebody who sees it wants it. Look at it on both pages, at phone size, behind text at the left, in the middle and at the right.

## A new font or palette

Only fonts under a licence that lets anyone use them for anything, with the licence in the repository (`fonts/*/NOTICE.md` shows how). A palette reads on white and on `#0d1117`; `test/lines.test.mjs` measures it.

## Code

What a build runs through takes files, paths and the like from `src/platform.mjs`, never from Node itself: the page on the web runs the same modules. Comments say why, not what. An error names the key at fault and how to put it right. A commit does one thing and says so in its first line.
