export default {
  accent: "#D97706",
  taglines: ["Beyond\nthe edge", "Counting\nstars", "Let it\nexist"],
  tagline: { font: "poster", gradient: ["#F59E0B", "#C2410C"], x: 0, margin: 5, maxHeight: 0.8, knockout: 8 },
  field: {
    preset: "blackhole", cells: "shape", fontSize: 8, rowPitch: 9.5, fps: 8, loopSeconds: 8, stillAt: 3,
    colors: ["#9A3412", "#C2570C", "#E08A00"],
  },
  reveal: { preset: "infall", seconds: 1.8, hold: 5.2, fps: 10, exit: { preset: "infall" } },
};
