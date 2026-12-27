// SVG assembly: embedded font, band fills, field frames, knockout mask, the
// reveal's markup and every keyframe. All number formatting lives here and the
// output is byte-stable for a given config, so keep the formats as they are.
import { NO_EXIT } from "./exits/index.mjs";
import { NO_FIELD } from "./fields/index.mjs";
import { jitter } from "./jitter.mjs";
import { textOf } from "./lines.mjs";
import { colourAt } from "./paint.mjs";
import { byteLength } from "./platform.mjs";
import { renderDepth } from "./depth.mjs";
import { KNOCKED, animate, keyframes, offCanvas } from "./reveals/common.mjs";
import { registryOf } from "./registry.mjs";
import { bandedRow, esc, runIn } from "./rows.mjs";

const escAttr = (s) => esc(s).replace(/"/g, "&quot;");
/** One decimal: what the SVG carries for coordinates and font sizes. */
export const num = (v) => (Math.round(v * 10) / 10).toString();
/** Two decimals: tagline offsets are whole columns, and the column pitch needs two. */
export const num2 = (v) => +v.toFixed(2);
/** Fewest decimals that carry 1/fps exactly, else 3, which keeps frame delays distinct below 1000 fps. */
const delayDecimals = (fps) => [1, 2].find((d) => Number.isInteger(10 ** d / fps)) ?? 3;

const rgbOf = (hex) => {
  const n = parseInt(hex.slice(1), 16);
  const c = `${(n >> 16) & 255} ${(n >> 8) & 255} ${n & 255}`;
  return (a) => `rgb(${c} / ${a.toFixed(2)})`;
};

/** One linear gradient over the banner, not one per <text> box; `line` = its x1…y2 in user space. */
const linearGradient = (id, line, stops) => `<linearGradient id="${id}" gradientUnits="userSpaceOnUse" ${line}>${stops.map(
  (c, i) => `<stop offset="${+(i / (stops.length - 1)).toFixed(3)}" stop-color="${c}"/>`).join("")}</linearGradient>`;

/** (alpha) → the CSS declarations that fill with what the letters are drawn in; `paint` = linePaint(), whose fill the tagline's group has. */
const letterFill = ({ color, gradient, field }, paint) => (a) => paint && field.preset === NO_FIELD ? `fill-opacity:${a.toFixed(2)}` : gradient
  ? `fill:url(#${LETTERS});fill-opacity:${a.toFixed(2)}`
  : `fill:${rgbOf(field.preset === NO_FIELD ? color : MASK)(a)}`;
const LETTERS = "tf"; // the gradient's id
const MASK = "#ffffff"; // letters drawn as the mask of the field inside them

/** What ctx.tint holds: the letters' colour, or the flat one a gradient has at the middle of a row. */
function rowTint(tagline, rows, paint) {
  const { gradient, field } = tagline;
  if (field.preset !== NO_FIELD || (!paint && !gradient)) return { css: letterFill(tagline), attr: () => "" };
  const at = (p, i) => (paint ? paint.of[p].at(i) : colourAt(gradient, (i + 0.5) / rows));
  return { css: (a) => `fill-opacity:${a.toFixed(2)}`, attr: (p, i) => ` fill="${at(p, i)}"` };
}

/**
 * Figlet row → runs: solid blocks as bare text, shadow strokes in a dim
 * run. Spaces attach to the current run so they never open one of their own.
 */
function runs(row, isShadow, run) {
  let out = "", plain = "", cur = "", shadow = null;
  const flush = () => {
    if (cur) out += shadow ? `<${run} class="s">${esc(cur)}</${run}>` : esc(cur);
    plain += cur;
    cur = "";
  };
  for (const c of row) {
    const sh = c === " " ? shadow : isShadow(c);
    if (sh !== shadow) {
      if (cur.trim()) flush(); // a spaces-only cur stays as the new run's prefix
      shadow = sh;
    }
    cur += c;
  }
  flush();
  // The mask and the noise use the plain row; the settled line must land on
  // the same cells or the knockout drifts off the letters.
  if (plain !== row) throw new Error(`run split changed row: ${JSON.stringify(row)}`);
  return out;
}

/**
 * Renders the reveal preset of the config and its exit. The ctx of both:
 *   cfg, o          resolved config; o = cfg.reveal.options over the preset's defaults
 *   layout          layoutTaglines(): TROWS, maxCols, TFONT, TPX, TPY, rowY(i),
 *                   SLOT_T, TDUR, NT (= round(seconds × fps) ticks), tickT(k)
 *   figs, pool      figlet rows per tagline, padded to TROWS; noise glyphs (reveal.pool, flattened)
 *   focus           the point the field is drawn around (a preset's focus(), fields/index.mjs), or null
 *   canvas          { width, height } of the whole banner, cards included
 *   lines           lines[p][l] = { from, height, spans }: tagline p's line l, its rows, and spans[i], the
 *                   column span [a, b) of the line's i-th character (stackLines())
 *   W, H, CUT       viewBox size; knockout stroke px, 0 = no knockout (always 0 with no field)
 *   esc, num, num2  XML text escape; 1 and 2 decimal numbers
 *   fill(a), jitter CSS that fills with the letters' colour or gradient at alpha a (white where the letters
 *                   are the mask of tagline.field, so nothing may bring a colour of its own); jitter(i) in [0, 1), the only RNG
 *   tint            { css(a), attr(p, i) } for what is drawn away from its own row i of tagline p, where a gradient would
 *                   give it another row's colour: css(a) for its class, attr for a group around it, "" without a gradient
 *   pct(s)          seconds → keyframe percent of TDUR (3 decimals, no "%")
 *   isShadow(p, i, c)               whether glyph c in row i of tagline p is a shadow's, drawn at shadowAlpha
 *   runs(row, p, i) two-tone markup of (a part of) that row (bare text + runs of class "s")
 *   run             the element of those runs, for bandedRow()
 *   left(p), wrap(p, body)          tagline p's left edge; body in a <g> moved there, so text starts at x=0
 *   loose(p, body)  what has left the letters of tagline p, inside wrap(): in the colours of its biggest line, whichever it crosses
 *   rowText(p, i), rowKnock(p, i)   settled row as <text class="tg tx"> / its mask copy, "" if blank; a whole strip under plain text
 *   textRows(p), knockRows(p)       every row of tagline p
 *   delays(cls)     `.${cls}${p}{animation-delay:…}` for p ≥ 1; goes after the
 *                   `animation` shorthands, which reset the delay
 * The preset returns { defs, css, overlay, knockout, reducedMotionCss: { stop,
 * settle }, extraGlyphs }. css follows the shared `.tx`/`.s` rules (start it with
 * "\n" for a new line); stop = selectors whose animation reduced motion turns off,
 * settle = rules that show tagline 0 settled; extraGlyphs = characters the
 * reveal draws beyond the taglines, pool noise included, which the build
 * checks against the embedded font.
 * A plugin's preset has its helpers besides, ctx.lib (registry.mjs pluginLibs).
 */
export function renderReveal(cfg, layout, figs, pool, lines, { focus = null, canvas = cfg.size, dim = [], paint = null, deep = figs.map(() => []), text = [] } = {}) {
  const { width: W, height: H } = cfg.size;
  const { TDUR, SLOT_T, rowY } = layout;
  const isShadow = (p, i, c) => dim[p][i]?.has(c) ?? false;
  const run = runIn(cfg.tagline.gradient || paint?.gradients);
  const twoTone = (row, p, i) => runs(row, (c) => isShadow(p, i, c), run);
  const own = paint && cfg.tagline.field.preset === NO_FIELD ? paint.of.map(({ fill }) => ` fill="${fill}"`) : [];
  const left = (p) => layout.left(figs[p][0].length);
  const rowText = (p, i) => {
    const row = figs[p][i]?.trimEnd(); // none: a line is as high as its font, and may end under the last row
    return row ? `<text class="tg tx" y="${num(rowY(i))}">${twoTone(row, p, i)}</text>` : "";
  };
  const rowKnock = (p, i) => {
    const row = text[p]?.[i] ? strip(figs[p][i]) : figs[p][i]?.trimEnd();
    return row ? `<text class="tg" y="${num(rowY(i))}">${esc(row)}</text>` : "";
  };
  const ctx = {
    cfg, o: cfg.reveal.options, layout, figs, lines, pool, focus, canvas, W, H,
    CUT: cfg.field.preset === NO_FIELD ? 0 : cfg.tagline.knockout, // nothing to cut without a field
    esc, num, num2, fill: letterFill(cfg.tagline, paint), tint: rowTint(cfg.tagline, layout.TROWS, paint), jitter,
    pct: (s) => ((s / TDUR) * 100).toFixed(3),
    isShadow, runs: twoTone, run,
    left,
    loose: (p, body) => (own[p] && paint.of[p].loose !== paint.of[p].fill && body ? `<g fill="${paint.of[p].loose}">${body}</g>` : body),
    wrap: (p, body) => `<g transform="translate(${left(p)})"${own[p] ?? ""}>${body}</g>`,
    rowText, rowKnock,
    textRows: (p) => figs[p].map((_, i) => rowText(p, i)).join(""),
    knockRows: (p) => figs[p].map((_, i) => rowKnock(p, i)).join(""),
    delays: (cls) => figs.slice(1).map((_, i) => `.${cls}${i + 1}{animation-delay:${num2((i + 1) * SLOT_T)}s}`).join(""),
  };
  const { reveals, exits: leaving } = registryOf(cfg);
  const { render } = reveals[cfg.reveal.preset];
  const { preset: exit, options } = cfg.reveal.exit;
  const { exitSeconds, exitTicks } = exitTime(cfg.reveal);
  const exits = exit !== NO_EXIT && figs.length > 0 && exitTicks > 0, leaves = SLOT_T - exitSeconds;
  const reveal = exits ? withExit(ctx, render, leaving[exit], { o: options, exitSeconds, exitTicks, leaves }) : render(ctx);
  const depth = renderDepth({ ...ctx, deep, sideFill: sides(cfg.tagline, paint) }, exits ? leaves : null);
  if (!depth) return reveal;
  const rm = reveal.reducedMotionCss;
  return {
    ...reveal,
    defs: depth.defs + reveal.defs,
    css: reveal.css + depth.css,
    overlay: `${depth.overlay}\n${reveal.overlay}`,
    knockout: reveal.knockout && depth.knockout + reveal.knockout,
    depthBytes: byteLength(depth.css + depth.overlay + depth.knockout),
    reducedMotionCss: { stop: [...rm.stop, ...depth.stop], settle: rm.settle + depth.settle },
  };
}

/** The strip a row of plain text is read on: whole cells from its first letter to its last. */
const strip = (row) => row.trimEnd().replace(/\S.*/u, (words) => "█".repeat([...words].length));

/** What the sides of letters with depth are painted in: tone(alpha) = the CSS of a tone, line(p, l) = the fill of a line whose colours are its own. */
function sides(tagline, paint) {
  const { shadowColor, color, field } = tagline, painted = paint && field.preset === NO_FIELD;
  if (shadowColor && shadowColor !== color) return { tone: (a) => `fill:${rgbOf(shadowColor)(a)}`, line: () => null };
  return { tone: letterFill(tagline, paint), line: (p, l) => (painted ? paint.of[p].line(l) : null) };
}

/** How long the exit takes, at most the whole hold, and its frames; none if that is too short for one. */
export function exitTime({ hold, exit: { seconds, fps } }) {
  const exitSeconds = Math.min(seconds, hold);
  return { exitSeconds, exitTicks: Math.round(exitSeconds * fps) };
}

/**
 * The reveal with an exit after it. A group around each tagline (.xs), which
 * knows nothing of how the reveal works inside it, takes the settled line and
 * its knockout away; the exit's frames take over outside that group.
 */
function withExit(ctx, render, exit, timing) {
  const { layout: { TDUR }, H, pct, wrap, delays, figs } = ctx;
  const { leaves } = timing;
  const out = exit.render({ ...ctx, ...timing });
  const reveal = render({ ...ctx, wrap: (p, body) => wrap(p, `<g class="xs xd${p}">${body}</g>`) });
  const until = (name, at) => keyframes(name, [["0", "transform:none"], [pct(at), offCanvas(H)], ["100", offCanvas(H)]]);
  const rm = reveal.reducedMotionCss;
  return {
    ...reveal,
    css: `${reveal.css}${out.css}\n${animate("xs", TDUR)}${until("xs", leaves)}` +
      `${reveal.knockout ? `${KNOCKED}{animation-name:xk}${until("xk", leaves + out.knockOut)}` : ""}\n${delays("xd")}`,
    overlay: [reveal.overlay, ...figs.map((_, p) => wrap(p, out.frames(p)))].join("\n"),
    reducedMotionCss: { stop: [...rm.stop, ".xs", KNOCKED, ...out.stop], settle: rm.settle },
    extraGlyphs: reveal.extraGlyphs + out.extraGlyphs,
  };
}

/**
 * The banner document: field frames under the knockout mask, the reveal's
 * overlay on top. NO_FIELD leaves out the field and its mask; fps 0 leaves out
 * the flipbook animation, so with a static reveal no CSS animation is left.
 * `extra` adds layers, each a string ("" = none): defs at the end of <defs>,
 * css after the reveal's, reducedMotion inside the reduced-motion block,
 * fieldMask in the field's mask after the taglines' knockout, overlay on top
 * of the reveal's, inside = renderInside()'s paint, which makes the reveal's
 * overlay its mask, paint = linePaint()'s, and letters = further subsets of the font, base64. Without them the
 * output is what it was before they existed.
 */
export function renderSvg(cfg, grid, field, layout, reveal, fontB64, extra = {}) {
  const { defs = "", css = "", reducedMotion = "", fieldMask = "", overlay = "", inside = null, paint = null, letters: subsets = [] } = extra;
  const { width: W, height: H } = cfg.size;
  const { fontSize: FONT, fps: FPS, loopSeconds: DUR, alpha: ALPHA, colors: COLORS, gradient: GRADIENT } = cfg.field;
  const { shadowAlpha: SHADOW_A, knockout: CUT, color: TCOLOR, shadowColor: SCOLOR } = cfg.tagline;
  const { PX, PY, NF, STILL, y0 } = grid;
  const { TFONT } = layout;
  const hasField = cfg.field.preset !== NO_FIELD;
  const flips = hasField && FPS > 0;

  // Attributes repeat on thousands of text nodes, so each is trimmed: x
  // defaults to 0, xml:space comes from the root, y drops its decimal on whole pixels.
  const DELAY_DP = delayDecimals(FPS);
  const fieldRow = ({ row, start, chars, bands }) =>
    bandedRow(`${start ? ` x="${num2(start * PX)}"` : ""} y="${num(y0 + row * PY + PY / 2)}"`, chars, bands, "b", runIn(GRADIENT));
  const frames = field.frames.map((rows, f) => {
    const body = rows.map(fieldRow).join("");
    return flips
      ? `<g class="f${f === STILL ? " f-still" : ""}" style="animation-delay:${(f / FPS).toFixed(DELAY_DP)}s">${body}</g>`
      : `<g class="f">${body}</g>`;
  });
  const bandAlpha = (b) => ALPHA.lo + (ALPHA.hi - ALPHA.lo) * b.a;
  const { gradient: STOPS } = cfg.tagline;
  const [top, bottom] = [layout.rowY(0) - layout.TPY / 2, layout.rowY(layout.TROWS - 1) + layout.TPY / 2];
  const gradient = (hasField && GRADIENT ? linearGradient("fg", `x1="0" x2="${W}"`, GRADIENT) : "") +
    (paint?.defs ?? "") +
    (STOPS && !paint ? linearGradient(LETTERS, `x1="0" x2="0" y1="${num(top)}" y2="${num(bottom)}"`, STOPS) : "");
  const bandFills = field.bands.map((b, i) => GRADIENT
    ? `.b${i}{fill:url(#fg);fill-opacity:${bandAlpha(b).toFixed(2)}}`
    : `.b${i}{fill:${rgbOf(COLORS[Math.min(i, COLORS.length - 1)])(bandAlpha(b))}}`).join("");

  const LABEL = escAttr((cfg.taglines.length ? textOf(cfg.taglines[0]) : "ASCII field").replaceAll("\n", " "));
  // Knockout: the mask clears the field around the letters (CUT px of stroke),
  // which keeps the tagline legible on any page colour and over the field's hot
  // zones. The preset draws it so the hole follows the reveal: opened up front,
  // the letter-shaped hole would give the line away.
  const knockout = reveal.knockout + fieldMask;
  const whole = `maskUnits="userSpaceOnUse" x="0" y="0" width="${W}" height="${H}"`;
  const mask = knockout
    ? `<mask id="cut" ${whole}><rect width="${W}" height="${H}" fill="#fff"/>${knockout}</mask>`
    : "";
  const rm = reveal.reducedMotionCss;
  const stop = [...(flips ? [".f"] : []), ...rm.stop, ...(inside?.stop ?? [])];
  const reduced = (stop.length ? `${stop.join(",")}{animation:none}` : "") +
    (flips ? ".f-still{visibility:visible}" : "") + rm.settle + (inside?.settle ?? "") + reducedMotion;
  const style = [
    `@font-face{font-family:B;src:url(data:font/woff2;base64,${fontB64}) format('woff2')}`,
    ...subsets.map((b64, i) => `@font-face{font-family:B${i};src:url(data:font/woff2;base64,${b64}) format('woff2')}`),
    `text{font-family:B,${subsets.map((_, i) => `B${i},`).join("")}monospace;text-rendering:optimizeSpeed;font-variant-ligatures:none;white-space:pre;dominant-baseline:central}`,
    ...(hasField ? [`.f text{font-size:${FONT}px}`, bandFills] : []),
    ...(flips ? [
      `.f{visibility:hidden;animation:k ${DUR}s step-end infinite}`,
      `@keyframes k{0%{visibility:visible}${(100 / NF).toFixed(3)}%{visibility:hidden}100%{visibility:hidden}}`,
    ] : []),
    `.tg{font-size:${TFONT}px}`,
    `${paint && !inside ? "" : `.tx{fill:${inside ? MASK : STOPS ? `url(#${LETTERS})` : TCOLOR}}`}.s{${SCOLOR && !(paint && SCOLOR === TCOLOR) ? `fill:${rgbOf(SCOLOR)(SHADOW_A)}` : letterFill(cfg.tagline, paint)(SHADOW_A)}}${reveal.css}${inside?.css ?? ""}${css}`,
    ...(hasField ? [`${inside ? "#cut" : "mask"} text{fill:#000;stroke:#000;stroke-width:${CUT};stroke-linejoin:round}`] : []),
    ...(reduced ? [`@media (prefers-reduced-motion:reduce){${reduced}}`] : []),
  ];
  const fieldGroup = hasField ? `<g${mask ? ' mask="url(#cut)"' : ""}>\n${frames.join("\n")}\n</g>\n` : "";
  // No background: GitHub's <picture>/prefers-color-scheme follows the OS, not
  // the GitHub theme, so a transparent banner in theme-neutral accent alphas
  // blends with every theme instead. The embedded font has its layout tables
  // stripped and ligatures are off, so `//` `||` `??` runs never ligate.
  const letters = inside ? `<g mask="url(#ink)">${inside.markup}</g>` : reveal.overlay;
  const ink = inside ? `<mask id="ink" ${whole}>${reveal.overlay}</mask>` : "";
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" xml:space="preserve" role="img" aria-label="${LABEL}">
<title>${LABEL}</title>
<style>
${style.join("\n")}
</style>
<defs>${gradient}${reveal.defs}${mask}${ink}${defs}</defs>
${fieldGroup}${letters}${overlay}
</svg>
`;
}
