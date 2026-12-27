export default {
  accent: "#5B8DB8",
  taglines: ["Storm\nwarning", "Take\ncover"],
  tagline: { font: "stencil", x: 1, margin: 4, maxHeight: 0.8, knockout: 8 },
  field: {
    preset: "tornado", cells: "shape", fontSize: 8, rowPitch: 9.5, fps: 8, loopSeconds: 8, stillAt: 3,
    colors: ["#64748B", "#5B7FA6", "#5B8DB8"],
  },
  reveal: { preset: "glitch", seconds: 1.6, hold: 6.4, exit: { preset: "wind" } },
};
