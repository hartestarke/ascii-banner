/** Deterministic integer hash → [0, 1) in 1/1024 steps. Every "random" choice uses it. */
export const jitter = (i) => {
  let x = (i + 1) * 2654435761;
  x = (x ^ (x >>> 13)) * 1274126177;
  return (((x ^ (x >>> 16)) >>> 0) % 1024) / 1024;
};
