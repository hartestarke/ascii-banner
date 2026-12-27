// Three plugins as `ascii-banner new` writes them: a field, a reveal and an exit.
import pulse from "./plugins/pulse.mjs";
import cascade from "./plugins/cascade.mjs";
import curtains from "./plugins/curtains.mjs";

export default {
  plugins: [pulse, cascade, curtains],
  palette: "copper",
  taglines: ["Your own field", "Your own reveal", "Your own exit"],
  tagline: { font: "swash", maxHeight: 0.6, knockout: 10 },
  field: { preset: "pulse", loopSeconds: 5 },
  reveal: { preset: "cascade", seconds: 1.4, hold: 3.6, options: { first: "bottom", drop: -1 }, exit: { preset: "curtains" } },
};
