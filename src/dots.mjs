// Pictures made of square dots, as path data: what is painted under the letters
// (inside.mjs) and beside them (depth.mjs) is a horizontal stroke per run of dots.

/**
 * The runs of dots a path has to cover: [from, to) spans of a row where `lit`,
 * stretched over dots no letter shows (`seen` false) if that joins two of them.
 */
export function spans(cols, lit, seen = () => true) {
  const out = [];
  let from = -1, to = -1;
  for (let c = 0; c < cols; c++) {
    if (!seen(c)) continue;
    if (!lit(c)) {
      if (from >= 0) out.push([from, to]);
      from = -1;
    } else {
      if (from < 0) from = c;
      to = c + 1;
    }
  }
  if (from >= 0) out.push([from, to]);
  return out;
}

/** Spans per row as path data: a horizontal stroke each, its row's middle at y + 0.5 (the group is moved by it). */
export function pathData(rows) {
  let d = "";
  rows.forEach((list, y) => {
    let at = 0;
    list.forEach(([a, b], i) => {
      d += i ? `m${a - at} 0h${b - a}` : `M${a} ${y}h${b - a}`;
      at = b;
    });
  });
  return d;
}
