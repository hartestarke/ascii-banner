export default {
  accent: "#65A30D",
  taglines: ["I see\nyou", "Do not\nblink"],
  tagline: { font: "horror", x: 0, margin: 5, maxHeight: 0.8, knockout: 8 },
  field: {
    preset: "eye", cells: "shape", fontSize: 8, rowPitch: 9.5, fps: 8, loopSeconds: 8, stillAt: 3,
    colors: ["#3F6212", "#65A30D", "#A3A30D"],
  },
  reveal: { preset: "typewriter", seconds: 1.6, hold: 6.4, exit: { preset: "erase" } },
};
