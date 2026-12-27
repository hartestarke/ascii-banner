// Ready colours, the names `palette` takes: `letters` from the top of a tagline to
// its bottom, `field` across the width, `inside` for tagline.field, dark to bright,
// and `accent` for what has one colour, the cards. A banner stands on a page whose
// colour it cannot know, so letters and field read on white and on GitHub dark alike.
export const PALETTES = {
  ember: {
    accent: "#DC2626", letters: ["#EA6A0C", "#D9281E"], field: ["#B91C1C", "#DD4814", "#C97706"],
    inside: ["#7F1D1D", "#B91C1C", "#EA580C", "#F0900C", "#F7BA2C"],
  },
  amber: {
    accent: "#C97706", letters: ["#D08700", "#B4530A"], field: ["#A85A08", "#C97706"],
    inside: ["#78350F", "#A35308", "#C97706", "#E69A0C", "#F5BD33"],
  },
  copper: {
    accent: "#B8633A", letters: ["#C9763F", "#98472F"], field: ["#8F4A34", "#B8633A", "#A67C52"],
    inside: ["#713826", "#94503A", "#B8633A", "#D08A58", "#E8B48C"],
  },
  moss: {
    accent: "#5E8C1A", letters: ["#7A9A12", "#3F7D2A"], field: ["#3F7D2A", "#6B9414", "#94880F"],
    inside: ["#315A1A", "#3F7D2A", "#65A30D", "#8FBA12", "#BFD435"],
  },
  phosphor: {
    accent: "#16993F", letters: ["#1BA548", "#127A38"], field: ["#127A38", "#1BA548"],
    inside: ["#14532D", "#15803D", "#1FA050", "#3CC873", "#7BE0A0"],
  },
  lagoon: {
    accent: "#0E8FA8", letters: ["#0E9AA0", "#2563D8"], field: ["#0F9182", "#0E8FB5", "#2F7FE0"],
    inside: ["#134E5E", "#0E7490", "#0E9DBB", "#35BED2", "#80DCE6"],
  },
  glacier: {
    accent: "#4A86C5", letters: ["#4C97C2", "#4D6BC6"], field: ["#5B7FA6", "#4A90C5", "#6E7FD6"],
    inside: ["#27507F", "#356CA3", "#4A90C5", "#74B0DC", "#A3CFEC"],
  },
  aurora: {
    accent: "#14967F", letters: ["#16A06A", "#5B62E0"], field: ["#16994F", "#14967F", "#5B62E0", "#A04FE0"],
    inside: ["#155E4B", "#127A68", "#3F86D8", "#8A7CF0", "#BBA6FA"],
  },
  dusk: {
    accent: "#A04FE0", letters: ["#D9468F", "#6D52DE"], field: ["#5B62E0", "#A04FE0", "#D43D85"],
    inside: ["#4F3399", "#7A48D0", "#B14FD8", "#E868AE", "#FA9CCB"],
  },
  neon: {
    accent: "#DE3AA2", letters: ["#E03C9E", "#8B52F0"], field: ["#0C97B0", "#8B52F0", "#E03C9E"],
    inside: ["#5B2BB5", "#9A35D6", "#E03C9E", "#F97F58", "#FBB84A"],
  },
  sakura: {
    accent: "#CC5A84", letters: ["#D9668F", "#A8466F"], field: ["#A8567C", "#D26A8C", "#B9705F"],
    inside: ["#6B2A47", "#A8466F", "#D4648C", "#E98FAE", "#F5B5CB"],
  },
  graphite: {
    accent: "#6E7884", letters: ["#87919D", "#5A636E"], field: ["#5F6B7A", "#87919D"],
    inside: ["#454E59", "#5F6974", "#818B97", "#A0AAB5", "#BFC8D1"],
  },
};
