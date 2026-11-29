/**
 * src/render.js
 * ----------------------------------------------------------------
 * 等距渲染层（DOM/canvas 依赖，仅浏览器）。
 *
 * 导出符号：
 *   createRenderer(canvas, cfg, state) → {
 *     draw(state?, anim?),      // 主渲染：清屏 + 地面网格 + 箱子 + 蛇 + 道具 + 粒子 + 屏幕特效挂载点
 *     resize(),                 // 响应视口/DPR
 *     setState(s),              // 更新当前 state（draw 默认取此）
 *     setParticles(arr),        // 粒子挂载点
 *     setFx(obj),               // 屏幕特效挂载点 {shake, flash, flashColor, timeScale}
 *     getState(),
 *     canvas,
 *   }
 * ----------------------------------------------------------------
 */

import CONFIG from './config.js';
import { gridToScreen, drawIsoTile } from './iso.js';

function hexToRgb(hex) {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function lerpColor(a, b, t) {
  const A = hexToRgb(a);
  const B = hexToRgb(b);
  const c = A.map((v, i) => Math.round(v + (B[i] - v) * t));
  return `rgb(${c[0]},${c[1]},${c[2]})`;
}

export function createRenderer(canvas, cfg = CONFIG, stateArg = null) {
  const ctx = canvas.getContext('2d');
  let state = stateArg;
  let W = 0;
  let H = 0;
  let dpr = 1;

  /** 粒子挂载点（数组，由外部粒子模块提供 {x,y,life,color,size}） */
  let particles = [];
  /** 屏幕特效挂载点 */
  let fx = { shake: 0, flash: 0, flashColor: '#ffffff', timeScale: 1 };

  function resize() {
    const rect = canvas.getBoundingClientRect();
    W = rect.width || canvas.clientWidth || window.innerWidth;
    H = rect.height || canvas.clientHeight || window.innerHeight;
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  /** 计算网格原点的屏幕偏移，使整个菱形网格居中 */
  function origin(g) {
    const c = gridToScreen(g.grid / 2, g.grid / 2, cfg);
    return { ox: W / 2 - c.sx, oy: H / 2 - c.sy };
  }

  /* ---------------- 地面网格 ---------------- */
  function drawGrid(g, o) {
    const grid = g.grid;
    for (let y = 0; y < grid; y++) {
      for (let x = 0; x < grid; x++) {
        const p = gridToScreen(x + 0.5, y + 0.5, cfg);
        const checker = (x + y) % 2 === 0;
        drawIsoTile(
          ctx,
          o.ox + p.sx,
          o.oy + p.sy,
          checker ? cfg.COLORS.GRID : cfg.COLORS.GRID_ACCENT,
          0,
          cfg,
        );
      }
    }
    // 外框
    ctx.strokeStyle = cfg.COLORS.GRID_BORDER;
    ctx.lineWidth = 2;
    ctx.beginPath();
    const corners = [
      gridToScreen(0, 0, cfg),
      gridToScreen(grid, 0, cfg),
      gridToScreen(grid, grid, cfg),
      gridToScreen(0, grid, cfg),
    ];
    corners.forEach((c, i) => {
      const nx = o.ox + c.sx;
      const ny = o.oy + c.sy;
      if (i === 0) ctx.moveTo(nx, ny);
      else ctx.lineTo(nx, ny);
    });
    ctx.closePath();
    ctx.stroke();
  }

  /* ---------------- 箱子（悬浮立方体 + 十字纹） ---------------- */
  function drawBox(g, o, anim) {
    const col = cfg.COLORS;
    for (const b of g.boxes) {
      const p = gridToScreen(b.x + 0.5, b.y + 0.5, cfg);
      const bob = Math.sin(anim / 300 + (b.x + b.y) * 0.7) * 3;
      const cx = o.ox + p.sx;
      const cy = o.oy + p.sy + bob;
      const h = cfg.TILE * 0.55;
      drawIsoTile(ctx, cx, cy, col.BOX, h, cfg);
      // 顶面十字纹
      ctx.strokeStyle = col.BOX_TOP;
      ctx.lineWidth = 2;
      const topY = cy - h;
      ctx.beginPath();
      ctx.moveTo(cx - 8, topY);
      ctx.lineTo(cx + 8, topY);
      ctx.moveTo(cx, topY - 8);
      ctx.lineTo(cx, topY + 8);
      ctx.stroke();
    }
  }

  /* ---------------- 蛇（立方体段 + 蛇头眼睛） ---------------- */
  function drawEyes(g, cx, cy, h) {
    const d = gridToScreen(g.dir.x, g.dir.y, cfg);
    const len = Math.hypot(d.sx, d.sy) || 1;
    const fx = d.sx / len;
    const fy = d.sy / len;
    const px = -fy;
    const py = fx;
    const topY = cy - h;
    const off = cfg.TILE * 0.18;
    const eyeDist = cfg.TILE * 0.22;
    ctx.fillStyle = '#ffffff';
    for (const side of [-1, 1]) {
      const ex = cx + fx * off + px * eyeDist * side;
      const ey = topY + fy * off * 0.5 + py * eyeDist * side * 0.5 - 2;
      ctx.beginPath();
      ctx.arc(ex, ey, 3.4, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = '#0b1020';
    for (const side of [-1, 1]) {
      const ex = cx + fx * off + px * eyeDist * side;
      const ey = topY + fy * off * 0.5 + py * eyeDist * side * 0.5 - 2;
      ctx.beginPath();
      ctx.arc(ex + fx * 1.3, ey + fy * 1.3, 1.7, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawSnake(g, o, anim) {
    const col = cfg.COLORS;
    const segH = cfg.TILE * 0.5;
    const isFrenzy = g.frenzyUntil > g.now;
    for (let i = g.snake.length - 1; i >= 0; i--) {
      const seg = g.snake[i];
      const p = gridToScreen(seg.x + 0.5, seg.y + 0.5, cfg);
      const cx = o.ox + p.sx;
      const cy = o.oy + p.sy;
      const isHead = i === 0;
      let color;
      if (isFrenzy) {
        const t = 0.5 + 0.5 * Math.sin(anim / 60);
        color = lerpColor(col.SNAKE_BODY, col.SNAKE_FRENZY, t);
      } else {
        color = isHead ? col.SNAKE_HEAD : col.SNAKE_BODY;
      }
      const h = isHead ? segH * 1.3 : segH;
      drawIsoTile(ctx, cx, cy, color, h, cfg);
      if (isHead) drawEyes(g, cx, cy, h);
    }
  }

  /* ---------------- 场上道具 ---------------- */
  function drawPowerups(g, o, anim) {
    for (const p of g.fieldPowerups) {
      const def = cfg.POWERUP_TYPES[p.type] || {};
      const col = def.color || '#ffffff';
      const sp = gridToScreen(p.x + 0.5, p.y + 0.5, cfg);
      const cx = o.ox + sp.sx;
      const cy = o.oy + sp.sy;
      const bob = Math.sin(anim / 240 + p.x * 3) * 3;
      // 光晕
      ctx.fillStyle = col + '44';
      ctx.beginPath();
      ctx.arc(cx, cy - cfg.TILE * 0.4 + bob, cfg.TILE * 0.5, 0, Math.PI * 2);
      ctx.fill();
      drawIsoTile(ctx, cx, cy + bob, col, cfg.TILE * 0.35, cfg);
    }
  }

  /* ---------------- 粒子挂载点 ---------------- */
  function drawParticles() {
    for (const p of particles) {
      if (!p || p.life <= 0) continue;
      ctx.globalAlpha = Math.max(0, Math.min(1, p.life));
      ctx.fillStyle = p.color || '#ffffff';
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size || 3, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  /* ---------------- 屏幕特效挂载点（FRENZY 泛红 / 闪白 / 慢动作暗角） ---------------- */
  function drawFx(g) {
    if (g && g.frenzyUntil > g.now) {
      const grad = ctx.createRadialGradient(
        W / 2, H / 2, Math.min(W, H) * 0.35,
        W / 2, H / 2, Math.max(W, H) * 0.72,
      );
      grad.addColorStop(0, 'rgba(239,68,68,0)');
      grad.addColorStop(1, 'rgba(239,68,68,0.35)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, W, H);
    }
    // 慢动作视觉提示：淡青色暗角
    if (fx.timeScale < 1) {
      ctx.fillStyle = 'rgba(34,211,238,0.12)';
      ctx.fillRect(0, 0, W, H);
    }
    if (fx.flash > 0) {
      ctx.fillStyle = fx.flashColor || '#ffffff';
      ctx.globalAlpha = Math.max(0, Math.min(1, fx.flash));
      ctx.fillRect(0, 0, W, H);
      ctx.globalAlpha = 1;
    }
  }

  /* ---------------- 主绘制 ---------------- */
  function draw(g = state, anim = 0) {
    state = g;
    ctx.clearRect(0, 0, W, H);
    const bg = ctx.createLinearGradient(0, 0, 0, H);
    bg.addColorStop(0, cfg.COLORS.BG_TOP);
    bg.addColorStop(1, cfg.COLORS.BG_BOTTOM);
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);

    ctx.save();
    if (fx.shake > 0) {
      ctx.translate(
        (Math.random() - 0.5) * fx.shake,
        (Math.random() - 0.5) * fx.shake,
      );
    }
    const o = origin(g);
    drawGrid(g, o);
    drawPowerups(g, o, anim);
    drawBox(g, o, anim);
    drawSnake(g, o, anim);
    drawParticles();
    ctx.restore();
    drawFx(g);
  }

  resize();
  if (typeof window !== 'undefined') {
    window.addEventListener('resize', resize);
  }

  return {
    canvas,
    draw,
    resize,
    setState(s) {
      state = s;
    },
    setParticles(arr) {
      particles = arr || [];
    },
    setFx(obj) {
      if (obj) fx = { ...fx, ...obj };
    },
    getState() {
      return state;
    },
  };
}
