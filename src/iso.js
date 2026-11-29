/**
 * src/iso.js
 * ----------------------------------------------------------------
 * 等距投影（2:1 菱形）。
 *
 * 导出符号：
 *   gridToScreen(gx, gy, cfg) → { sx, sy }
 *     sx = (gx - gy) * TILE * ISO.X
 *     sy = (gx + gy) * TILE * ISO.Y
 *   drawIsoTile(ctx, x, y, color, height, cfg)
 *     在屏幕 (x,y) 画一个菱形贴片（顶面），可选向下挤出 height 像素的
 *     立方体侧面。y 为底面中心，顶面抬升 height。
 *   shade(hex, amt) → 'rgb(r,g,b)'  颜色明暗工具
 * ----------------------------------------------------------------
 */

export function gridToScreen(gx, gy, cfg = {}) {
  const T = cfg.TILE ?? 40;
  const isoX = cfg.ISO?.X ?? 0.9;
  const isoY = cfg.ISO?.Y ?? 0.45;
  return { sx: (gx - gy) * T * isoX, sy: (gx + gy) * T * isoY };
}

function clamp(v) {
  return Math.max(0, Math.min(255, v));
}

/** hex('#rrggbb') + amt(-255..255) → 'rgb(r,g,b)' */
export function shade(hex, amt) {
  const n = parseInt(hex.slice(1), 16);
  const r = clamp((n >> 16) + amt);
  const g = clamp(((n >> 8) & 0xff) + amt);
  const b = clamp((n & 0xff) + amt);
  return `rgb(${r},${g},${b})`;
}

/**
 * 画一个等距贴片/立方体。
 * @param {CanvasRenderingContext2D} ctx
 * @param {number} x 底/顶面中心屏幕 x
 * @param {number} y 底面中心屏幕 y
 * @param {string} color 顶面颜色
 * @param {number} height 立方体高度（px），0 表示纯平面
 * @param {object} cfg 配置（提供 TILE/ISO）
 */
export function drawIsoTile(ctx, x, y, color, height = 0, cfg = {}) {
  const T = cfg.TILE ?? 40;
  const isoX = cfg.ISO?.X ?? 0.9;
  const isoY = cfg.ISO?.Y ?? 0.45;
  const hw = T * isoX; // 菱形半宽
  const hh = T * isoY; // 菱形半高
  const top = y - height;

  if (height > 0) {
    // 右前面
    ctx.fillStyle = shade(color, -42);
    ctx.beginPath();
    ctx.moveTo(x + hw, y);
    ctx.lineTo(x, y + hh);
    ctx.lineTo(x, top + hh);
    ctx.lineTo(x + hw, top);
    ctx.closePath();
    ctx.fill();
    // 左前面
    ctx.fillStyle = shade(color, -20);
    ctx.beginPath();
    ctx.moveTo(x - hw, y);
    ctx.lineTo(x, y + hh);
    ctx.lineTo(x, top + hh);
    ctx.lineTo(x - hw, top);
    ctx.closePath();
    ctx.fill();
  }

  // 顶面菱形
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(x, top - hh);
  ctx.lineTo(x + hw, top);
  ctx.lineTo(x, top + hh);
  ctx.lineTo(x - hw, top);
  ctx.closePath();
  ctx.fill();
}
