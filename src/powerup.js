/**
 * src/powerup.js
 * ----------------------------------------------------------------
 * 道具掉落与拾取管理（纯函数，操作 state.fieldPowerups）。
 *
 * 导出符号：
 *   createPowerups(cfg) → { maybeSpawn(state), collect(state, cell) }
 *
 * 4 种道具：SPEED / SHIELD / BOMB / ICE（取自 cfg.POWERUP_TYPES）
 * 场上最多 2 个，各有存活时限（超时自动消失）。
 * ----------------------------------------------------------------
 */

export function createPowerups(cfg) {
  const MAX = cfg.FIELD_POWERUP_MAX ?? 2; // 场上最多 2 个
  const CHANCE = cfg.POWERUP_SPAWN_CHANCE ?? 0.18;
  const LIFETIME = cfg.POWERUP_LIFETIME ?? 8000; // 存活时限 ms

  /** 清掉过期道具（纯函数） */
  function prune(state) {
    const alive = state.fieldPowerups.filter(
      (p) => !p.until || p.until > state.now,
    );
    return { ...state, fieldPowerups: alive };
  }

  /**
   * 概率生成一个新道具（避开蛇/箱/既有道具），返回新 state。
   */
  function maybeSpawn(state) {
    const s = prune(state);
    const rng = s.rng ?? Math.random;
    if (s.fieldPowerups.length >= MAX) return s;
    if (rng() >= CHANCE) return s;

    const occupied = new Set();
    const mark = (arr) => arr.forEach((c) => occupied.add(c.x + ',' + c.y));
    mark(s.snake);
    mark(s.boxes);
    mark(s.fieldPowerups);

    const free = [];
    for (let x = 0; x < s.grid; x++) {
      for (let y = 0; y < s.grid; y++) {
        if (!occupied.has(x + ',' + y)) free.push({ x, y });
      }
    }
    if (free.length === 0) return s;

    const cell = free[Math.floor(rng() * free.length)];
    const types = Object.keys(cfg.POWERUP_TYPES);
    const type = types[Math.floor(rng() * types.length)];
    const pw = { ...cell, type, until: s.now + LIFETIME };
    return { ...s, fieldPowerups: [...s.fieldPowerups, pw] };
  }

  /**
   * 拾取 cell 处道具：移除并返回 { state, powerup }。
   * cell 处无道具时返回 { state, powerup: null }。
   */
  function collect(state, cell) {
    const idx = state.fieldPowerups.findIndex(
      (p) => p.x === cell.x && p.y === cell.y,
    );
    if (idx < 0) return { state, powerup: null };
    const powerup = state.fieldPowerups[idx];
    const fieldPowerups = state.fieldPowerups.filter((_, i) => i !== idx);
    return { state: { ...state, fieldPowerups }, powerup };
  }

  return { maybeSpawn, collect };
}
