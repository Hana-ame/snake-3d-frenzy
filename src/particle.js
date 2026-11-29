/**
 * src/particle.js
 * ----------------------------------------------------------------
 * 粒子系统（纯 canvas 2D 绘制）。
 *
 * 导出符号：
 *   createParticles() → { spawn(x, y, type), update(dt), draw(ctx) }
 *
 * type：
 *   'eat'    → 吃箱子爆散（橙黄）
 *   'dust'   → 撞击/死亡尘土（灰）
 *   'frenzy' → FRENZY 火花（红橙上飘）
 *
 * dt 单位为秒。
 * ----------------------------------------------------------------
 */

const TYPES = {
  eat: {
    count: 16,
    colors: ['#f59e0b', '#fbbf24', '#f97316', '#fff7ed'],
    speed: [40, 170],
    life: [0.4, 0.8],
    size: [2, 5],
    gravity: 90,
  },
  dust: {
    count: 10,
    colors: ['#94a3b8', '#64748b', '#cbd5e1'],
    speed: [20, 90],
    life: [0.3, 0.6],
    size: [2, 4],
    gravity: 30,
  },
  frenzy: {
    count: 22,
    colors: ['#ef4444', '#f97316', '#fbbf24', '#fecaca'],
    speed: [80, 260],
    life: [0.3, 0.7],
    size: [1.5, 3.5],
    gravity: -30,
  },
};

export function createParticles() {
  let particles = [];

  function spawn(x, y, type = 'eat') {
    const cfg = TYPES[type] || TYPES.eat;
    const n = cfg.count;
    for (let i = 0; i < n; i++) {
      const ang = Math.random() * Math.PI * 2;
      const sp = cfg.speed[0] + Math.random() * (cfg.speed[1] - cfg.speed[0]);
      const life = cfg.life[0] + Math.random() * (cfg.life[1] - cfg.life[0]);
      particles.push({
        x,
        y,
        vx: Math.cos(ang) * sp,
        vy: Math.sin(ang) * sp - cfg.gravity * 0.08,
        life,
        maxLife: life,
        size: cfg.size[0] + Math.random() * (cfg.size[1] - cfg.size[0]),
        color: cfg.colors[Math.floor(Math.random() * cfg.colors.length)],
        gravity: cfg.gravity,
      });
    }
  }

  function update(dt) {
    for (const p of particles) {
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += p.gravity * dt;
      p.life -= dt;
    }
    particles = particles.filter((p) => p.life > 0);
  }

  function draw(ctx) {
    for (const p of particles) {
      ctx.globalAlpha = Math.max(0, Math.min(1, p.life / p.maxLife));
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  return {
    spawn,
    update,
    draw,
    get count() {
      return particles.length;
    },
  };
}
