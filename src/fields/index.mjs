// Field preset registry. Each preset is
//   defaults  its options; field.options merges over them, and unknown keys or
//             type mismatches are config errors
//   inside    optional, defaults that differ inside letters (tagline.field): a
//             stroke is a few dots wide, so a pattern may have to be denser there
//   ramp      glyph ramp for a null field.ramp, dim → bright
//   bands     alpha band count for a null field.bands
//   gamma     optional, field.gamma for a null field.gamma (else 1.35)
//   look      optional { cells, fontSize, rowPitch, fps, loopSeconds }, any of
//             them, for those of the config that are null (else SHADES', looks.mjs)
//   validate  optional (o, v) => void, range checks through v (config.mjs
//             optionChecks; v.field is the field config)
//   make      (g, o, cfg) => (col, row, f) => brightness in [0, 1], where
//             g = fieldGrid(cfg) and f runs 0..NF. Frame NF must equal frame 0
//             (integer cycles and drifts per loop) or the loop seam jumps.
//             field.gamma is applied on top.
//   place     for a preset with one subject, its options x and y defaulting to
//             null: (text) => { x, y }, where it goes when they are left out;
//             text = { x, y }, the taglines' centre, or null without any.
//             Beside text on its right it is mirrored (field.flip), so make()
//             draws the composition for text at the left.
//   scene     true for a preset with a place that is nothing but its subject:
//             next to cards it is drawn in the header alone, as if that were
//             the whole banner (src/field.mjs placeField)
//   focus     optional (g, options) => the point the field is drawn around, in
//             banner px, for the reveals that move the letters to and from it
import waves from "./waves.mjs";
import stars from "./stars.mjs";
import rain from "./rain.mjs";
import caustics from "./caustics.mjs";
import ripples from "./ripples.mjs";
import interference from "./interference.mjs";
import halo from "./halo.mjs";
import mesh from "./mesh.mjs";
import contour from "./contour.mjs";
import vortex from "./vortex.mjs";
import sharks from "./sharks.mjs";
import solid from "./solid.mjs";
import blackhole from "./blackhole.mjs";
import eye from "./eye.mjs";
import tornado from "./tornado.mjs";
import jellyfish from "./jellyfish.mjs";
import fire from "./fire.mjs";
import aurora from "./aurora.mjs";
import ridges from "./ridges.mjs";
import currents from "./currents.mjs";
import labyrinth from "./labyrinth.mjs";
import honeycomb from "./honeycomb.mjs";
import scales from "./scales.mjs";
import mosaic from "./mosaic.mjs";
import braid from "./braid.mjs";
import strings from "./strings.mjs";
import helix from "./helix.mjs";

/** field.preset value that draws no field: taglines only, no knockout. */
export const NO_FIELD = "none";

export const FIELD_PRESETS = {
  waves,
  stars,
  rain,
  caustics,
  ripples,
  interference,
  halo,
  mesh,
  contour,
  vortex,
  sharks,
  solid,
  blackhole,
  eye,
  tornado,
  jellyfish,
  fire,
  aurora,
  ridges,
  currents,
  labyrinth,
  honeycomb,
  scales,
  mosaic,
  braid,
  strings,
  helix,
};
