# For coding agents

**Making a banner for somebody.** `npx --yes github:hartestarke/ascii-banner init` writes a config with every key explained; `build --json` prints the file, its stats and its warnings, exit code 1 means the message says what to change. `presets --json` and `fonts` list every name a config can use. A banner moves: judge it at several moments, on white and on `#0d1117`, through an `<img>`.

**Making a field, a reveal or an exit.** `new field|reveal|exit <name>` writes a plugin that builds; `docs/plugins.md` is the whole contract. Do not edit `src/` for it.

**Working on the tool.** `CONTRIBUTING.md` first, then `CLAUDE.md`, which has the commands and what is easy to get wrong. `npm test` before you call it done.
