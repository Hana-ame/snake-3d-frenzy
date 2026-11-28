import { GRID, TILE } from "./config.js";
import { iso } from "./iso.js";

export function render(canvas, ctx, g, anim) {
  ctx.fillStyle = "#0f172a";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.strokeStyle = "#1e293b";
  for (let i = 0; i <= GRID.w; i++) {
    const a = iso(i, 0), b = iso(i, GRID.h);
    ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
  }
  for (let i = 0; i <= GRID.h; i++) {
    const a = iso(0, i), b = iso(GRID.w, i);
    ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
  }
  const col = g.frenzy ? "#ef4444" : "#3b82f6";
  for (const p of g.snake) {
    const s = iso(p.x, p.y);
    ctx.fillStyle = col;
    ctx.fillRect(s.x - TILE / 2, s.y - TILE / 2, TILE, TILE);
  }
  if (g.box) {
    const s = iso(g.box.x, g.box.y);
    ctx.fillStyle = "#f97316";
    ctx.fillRect(s.x - TILE / 2, s.y - TILE / 2, TILE, TILE);
  }
}
