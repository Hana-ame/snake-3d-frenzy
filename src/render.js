/* ============================================================
   渲染：伪 3D 等距(isometric)绘制，纯 Canvas 2D
   - 网格地板 / 立体方块(顶+左右面+阴影) / 蛇 / 箱子
   ============================================================ */
import { GRID, TILE } from './config.js';
import { iso } from './iso.js';

/* 颜色工具 */
function hex(c) { const n = parseInt(c.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; }
function toHex(r, g, b) {
  return '#' + [r, g, b].map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('');
}
export function mix(a, b, t) {
  const A = hex(a), B = hex(b);
  return toHex(A[0] + (B[0] - A[0]) * t, A[1] + (B[1] - A[1]) * t, A[2] + (B[2] - A[2]) * t);
}
function shade(c, amt) { const C = hex(c); return toHex(C[0] + amt, C[1] + amt, C[2] + amt); }

function resize(canvas, ctx) {
  const dpr = window.devicePixelRatio || 1;
  const rect = canvas.getBoundingClientRect();
  const w = Math.floor(rect.width * dpr), h = Math.floor(rect.height * dpr);
  if (canvas.width !== w || canvas.height !== h) {
    canvas.width = w; canvas.height = h;
  }
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}

function line(ctx, x1, y1, x2, y2) {
  ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
}

/* 网格地板：先填充地板菱形，再画等距网格线 */
function drawGrid(ctx, ox, oy) {
  ctx.save();
  // 地板填充（让棋盘从暗背景中显出来）
  const corners = [iso(0, 0), iso(GRID, 0), iso(GRID, GRID), iso(0, GRID)];
  ctx.beginPath();
  corners.forEach((c, i) => { const X = ox + c.sx, Y = oy + c.sy; i === 0 ? ctx.moveTo(X, Y) : ctx.lineTo(X, Y); });
  ctx.closePath();
  ctx.fillStyle = 'rgba(70,100,210,0.85)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(160,190,255,0.45)';
  ctx.lineWidth = 1;
  for (let i = 0; i <= GRID; i++) {
    const a = iso(i, 0), b = iso(i, GRID);
    line(ctx, ox + a.sx, oy + a.sy, ox + b.sx, oy + b.sy);
    const c = iso(0, i), d = iso(GRID, i);
    line(ctx, ox + c.sx, oy + c.sy, ox + d.sx, oy + d.sy);
  }
  ctx.strokeStyle = 'rgba(200,220,255,0.80)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  corners.forEach((c, i) => { const X = ox + c.sx, Y = oy + c.sy; i === 0 ? ctx.moveTo(X, Y) : ctx.lineTo(X, Y); });
  ctx.closePath(); ctx.stroke();
  ctx.restore();
}

/* 立体方块：阴影 + 左右侧面 + 顶面 + 高光 */
function drawCube(ctx, ox, oy, gx, gy, top, side, depth) {
  const { sx, sy } = iso(gx, gy);
  const X = ox + sx, Y = oy + sy;
  const w = TILE * 0.9, h = TILE * 0.45;

  ctx.save();
  ctx.fillStyle = 'rgba(0,0,0,0.28)';
  ctx.beginPath(); ctx.ellipse(X, Y, w * 0.9, h * 0.9, 0, 0, Math.PI * 2); ctx.fill();
  ctx.restore();

  ctx.fillStyle = side;
  ctx.beginPath();
  ctx.moveTo(X - w, Y); ctx.lineTo(X, Y + h); ctx.lineTo(X, Y + h + depth); ctx.lineTo(X - w, Y + depth);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = shade(side, -14);
  ctx.beginPath();
  ctx.moveTo(X + w, Y); ctx.lineTo(X, Y + h); ctx.lineTo(X, Y + h + depth); ctx.lineTo(X + w, Y + depth);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = top;
  ctx.beginPath();
  ctx.moveTo(X, Y - h); ctx.lineTo(X + w, Y); ctx.lineTo(X, Y + h); ctx.lineTo(X - w, Y);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.22)'; ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(X, Y - h); ctx.lineTo(X + w, Y); ctx.lineTo(X, Y + h); ctx.lineTo(X - w, Y);
  ctx.closePath(); ctx.stroke();
}

function drawSnake(ctx, ox, oy, snake, frenzy, anim) {
  const n = snake.length;
  for (let i = n - 1; i >= 0; i--) {
    const s = snake[i];
    const t = i / Math.max(n - 1, 1);
    let top, side;
    if (frenzy) {
      const pulse = 0.5 + 0.5 * Math.sin(anim / 90);
      top = mix('#ff6b6b', '#ef4444', t);
      side = mix('#c0392b', '#8e1b1b', t);
      if (i === 0) top = mix(top, '#fff', pulse * 0.3);
    } else {
      top = mix('#7dd3fc', '#2563eb', t);
      side = mix('#1d4ed8', '#1e3a8a', t);
    }
    drawCube(ctx, ox, oy, s.x, s.y, top, side, TILE * (i === 0 ? 0.8 : 0.62 - t * 0.15));
  }
  // 蛇头眼睛
  const head = snake[0];
  const { sx, sy } = iso(head.x, head.y);
  const X = ox + sx, Y = oy + sy;
  ctx.fillStyle = '#fff';
  ctx.beginPath(); ctx.arc(X - 7, Y - 3, 3.4, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(X + 7, Y - 3, 3.4, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#0b1020';
  ctx.beginPath(); ctx.arc(X - 7, Y - 3, 1.6, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(X + 7, Y - 3, 1.6, 0, Math.PI * 2); ctx.fill();
}

function drawBox(ctx, ox, oy, box, anim) {
  if (!box) return;
  const bob = Math.sin(anim / 300) * 3;
  const { sx, sy } = iso(box.x, box.y);
  const X = ox + sx, Y = oy + sy - TILE * 0.5 + bob;
  const w = TILE * 0.85, h = TILE * 0.42, depth = TILE * 0.5;
  ctx.save();
  ctx.fillStyle = 'rgba(0,0,0,0.25)';
  ctx.beginPath(); ctx.ellipse(X, Y + h + depth * 0.2, w * 0.8, h * 0.8, 0, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
  ctx.fillStyle = '#d97706';
  ctx.beginPath();
  ctx.moveTo(X - w, Y); ctx.lineTo(X, Y + h); ctx.lineTo(X, Y + h + depth); ctx.lineTo(X - w, Y + depth);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#b45309';
  ctx.beginPath();
  ctx.moveTo(X + w, Y); ctx.lineTo(X, Y + h); ctx.lineTo(X, Y + h + depth); ctx.lineTo(X + w, Y + depth);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#fbbf24';
  ctx.beginPath();
  ctx.moveTo(X, Y - h); ctx.lineTo(X + w, Y); ctx.lineTo(X, Y + h); ctx.lineTo(X - w, Y);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(120,53,15,0.7)'; ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(X - w * 0.5, Y - h * 0.5); ctx.lineTo(X, Y); ctx.lineTo(X + w * 0.5, Y - h * 0.5);
  ctx.moveTo(X, Y); ctx.lineTo(X, Y + h + depth);
  ctx.stroke();
}

/* 主绘制入口 */
export function render(canvas, ctx, g, anim) {
  resize(canvas, ctx);
  const W = canvas.clientWidth, H = canvas.clientHeight;
  ctx.clearRect(0, 0, W, H);
  const ox = W / 2, oy = H * 0.28;
  drawGrid(ctx, ox, oy);
  drawBox(ctx, ox, oy, g.box, anim);
  drawSnake(ctx, ox, oy, g.snake, g.frenzy, anim);
}
