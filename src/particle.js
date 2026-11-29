// 粒子系统：Particle + ParticleSystem，支持爆炸/狂暴火焰/死亡特效（对象池复用）
export class Particle {
  constructor(x, y, vx, vy, life, color, size) {
    this.x = x; this.y = y; this.vx = vx; this.vy = vy; this.life = life; this.maxLife = life; this.color = color; this.size = size;
  }
}

export class ParticleSystem {
  constructor() {
    this.particles = []; this.pool = []; this.fx = 0; this.fy = 0; // fx/fy = 特效锚点（蛇头/中心）
  }
  spawn(o) {
    const p = this.pool.pop() || new Particle(0, 0, 0, 0, 0, '#fff', 0);
    Object.assign(p, o, { maxLife: o.life }); this.particles.push(p);
  }
  update(dt) {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life -= dt;
      if (p.life <= 0) { this.pool.push(p); this.particles.splice(i, 1); continue; }
      p.x += p.vx * dt; p.y += p.vy * dt; p.vx *= 0.96; p.vy *= 0.96;
    }
  }
  draw(ctx) {
    for (const p of this.particles) {
      const t = p.life / p.maxLife;
      ctx.globalAlpha = t; ctx.fillStyle = p.color; ctx.beginPath();
      ctx.arc(p.x, p.y, Math.max(0.1, p.size * t), 0, Math.PI * 2); ctx.fill();
    }
    ctx.globalAlpha = 1;
  }
  spawnBurst(x, y, color, count) {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2, s = 80 + Math.random() * 180;
      this.spawn({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: 0.4 + Math.random() * 0.6, color, size: 2 + Math.random() * 5 });
    }
  }
  spawnFrenzy() {
    for (let i = 0; i < 14; i++) {
      const a = Math.random() * Math.PI * 2, r = Math.random() * 8;
      this.spawn({ x: this.fx + Math.cos(a) * r, y: this.fy + Math.sin(a) * r, vx: (Math.random() - 0.5) * 40, vy: -60 - Math.random() * 120, life: 0.3 + Math.random() * 0.4, color: Math.random() < 0.5 ? '#ff6a00' : '#ffd23f', size: 3 + Math.random() * 4 });
    }
  }
  spawnDeath() {
    for (let i = 0; i < 40; i++) {
      const a = Math.random() * Math.PI * 2, s = 100 + Math.random() * 260;
      this.spawn({ x: this.fx, y: this.fy, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: 0.6 + Math.random() * 0.8, color: i % 3 === 0 ? '#ffffff' : '#ff3b30', size: 2 + Math.random() * 6 });
    }
  }
}
