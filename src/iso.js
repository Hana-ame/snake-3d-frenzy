export function iso(x, y) {
  const w = 36;
  const h = 18;
  return { sx: (x - y) * w, sy: (x + y) * h };
}
