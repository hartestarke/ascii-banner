export default {
  palette: "aurora",
  taglines: [
    [{ text: "Walk past", font: "sans" }, { text: "and the letters turn after you", font: "plain", color: "#7d8590" }],
    [{ text: "Third axis", font: "sans" }, { text: "for any font drawn in blocks", font: "plain", color: "#7d8590" }],
  ],
  tagline: { depth: 3.5, knockout: 8 },
  field: { preset: "stars", loopSeconds: 12, ramp: "dots", bands: 1, options: { density: 0.08, drift: 2 } },
  reveal: { preset: "fall", seconds: 1.8, hold: 6.2, exit: { preset: "crumble" } },
};
