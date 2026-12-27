export default {
  accent: "#0891B2",
  taglines: ["shallow water", "wipe center"],
  tagline: { font: "blocks-thin", maxHeight: 0.4, knockout: 8 },
  field: {
    preset: "caustics", cells: "shape", fontSize: 8, rowPitch: 9.5, fps: 8, loopSeconds: 8, stillAt: 3,
    colors: ["#0E7490", "#0891B2", "#06B6D4"],
  },
  reveal: { preset: "wipe", seconds: 1.4, hold: 4.6, options: { direction: "center" } },
};
