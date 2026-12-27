export default {
  accent: "#E62D42",
  taglines: ["Burn\nafter", "Make it\nwork"],
  tagline: { font: "slab", gradient: ["#F59E0B", "#E62D42", "#B91C1C"], x: 0, margin: 5, maxHeight: 0.8, knockout: 8 },
  field: {
    preset: "fire", cells: "shape", fontSize: 8, rowPitch: 9.5, fps: 12, loopSeconds: 8, stillAt: 3,
    colors: ["#B91C1C", "#E62D42", "#F97316"],
  },
  reveal: { preset: "dissolve", seconds: 1.4, hold: 6.6, options: { matrix: 8, order: "random" }, exit: { preset: "burn" } },
};
