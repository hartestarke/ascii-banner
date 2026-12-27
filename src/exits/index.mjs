// Exit presets: how a settled tagline leaves at the end of its slot, whichever
// reveal brought it. Each is { defaults, validate(o, v), render(ctx) }, options
// merged and checked like a reveal's. render(ctx), ctx.o being the exit's own
// options, returns { frames(p), css, stop, extraGlyphs, knockOut }: what
// tagline p turns into from ctx.leaves (s into its slot) on, in its own space
// (ctx.wrap); its css; the classes reduced motion stops; the glyphs it draws;
// and for how many seconds more the field stays cleared around the letters.
// The settled line itself is taken away by svg.mjs renderReveal. Classes carry
// the prefix x.
import burn from "./burn.mjs";
import crumble from "./crumble.mjs";
import dissolve from "./dissolve.mjs";
import encrypt from "./encrypt.mjs";
import erase from "./erase.mjs";
import infall from "./infall.mjs";
import wind from "./wind.mjs";

/** reveal.exit.preset value for a line that stays to the end and cuts to the next. */
export const NO_EXIT = "none";
export const EXIT_PRESETS = { infall, encrypt, erase, dissolve, crumble, burn, wind, [NO_EXIT]: { defaults: {} } };
