import { TILE } from "./config.js";

export function iso(x, y) {
  const w = TILE * 0.9;
  const h = TILE * 0.45;
  return { sx: (x - y) * w, sy: (x + y) * h };
}
