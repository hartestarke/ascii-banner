export default {
  accent: "#DB2777",
  taglines: ["Neon rain", "After dark"],
  tagline: { font: "neon", gradient: ["#DB2777", "#8A5CF6"], maxHeight: 0.6 },
  field: { preset: "rain", loopSeconds: 12, options: { columns: 0.6 }, colors: ["#8A5CF6", "#A855F7", "#DB2777"] },
  reveal: { preset: "scramble", seconds: 2, hold: 5, pool: "classic", exit: { preset: "encrypt" } },
};
