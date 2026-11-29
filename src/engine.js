/**
 * src/engine.js
 * ----------------------------------------------------------------
 * 游戏核心引擎（纯函数，无 DOM 依赖，可在 node 下 import 测试）。
 *
 * 导出符号：
 *   createGame(cfg)      → 初始 state（蛇长 4，朝 +x，放置箱子/道具）
 *   step(state, input)   → 推进一个 tick，返回新 state（不修改入参）
 *   placeBox(state)      → 补满至多 3 个箱子（避开蛇身），返回新 state
 *   setDir(state, dir)   → 设定下一方向（禁 180 回头），返回新 state
 *   isCollision(state, cell) → cell 是否撞墙/撞自身
 *
 * 规则：
 *   - 网格 16x16，蛇初始长度 4，初始朝 +x
 *   - 每 tick 移动一格；吃箱 → 身体+1、分数+10；未吃 → 尾部不保留
 *   - 撞墙或撞自己 = 死亡（alive=false, deathCause='wall'|'self'）
 *   - 同时最多 3 个箱子在场，箱子不生成在蛇身上
 *   - powerup：SPEED(临时加速) / SHIELD(免死一次) / BOMB(清场+加分) / ICE(临时减速)
 * ----------------------------------------------------------------
 */

import CONFIG from './config.js';
import { getTickMs } from './difficulty.js';

/** 蛇初始长度（默认 4，可经 cfg.SNAKE_START_LENGTH 覆盖） */
const SNAKE_LEN = 4;
/** 拾取任意道具的固定加分 */
const POWERUP_SCORE = 15;

const DIRS = {
  up: { x: 0, y: -1 },
  down: { x: 0, y: 1 },
  left: { x: -1, y: 0 },
  right: { x: 1, y: 0 },
};

/* ----------------------------------------------------------------
 * 内部工具（纯函数）
 * ---------------------------------------------------------------- */

function withEvents(s, ...evts) {
  return { ...s, events: [...s.events, ...evts] };
}

function computeTickMs(s) {
  const cfg = s.cfg;
  // 基础间隔由 difficulty.js 依分数算出（等级越高越快）
  let base = getTickMs(s.score, cfg);
  // 道具速度修正（SPEED 加速 / ICE 减速）
  let factor = 1;
  for (const p of s.powerups) {
    if (p.type === 'SPEED') factor *= cfg.POWERUP_TYPES.SPEED.tickFactor;
    else if (p.type === 'ICE') factor *= cfg.POWERUP_TYPES.ICE.tickFactor;
  }
  return Math.max(cfg.MIN_TICK, Math.round(base * factor));
}

function expireEffects(s, now) {
  const powerups = s.powerups.filter((p) => p.until > now);
  const frenzyUntil = s.frenzyUntil > now ? s.frenzyUntil : 0;
  return { ...s, powerups, frenzyUntil };
}

function die(s, cause, now) {
  return withEvents(
    {
      ...s,
      alive: false,
      deathCause: cause,
      now,
      stats: { ...s.stats, survivalTime: now - s.stats.startTime },
    },
    'over',
  );
}

/* ----------------------------------------------------------------
 * 导出：createGame
 * ---------------------------------------------------------------- */

export function createGame(cfg = CONFIG) {
  const grid = cfg.GRID;
  const cx = Math.floor(grid / 2);
  const cy = Math.floor(grid / 2);
  const len = cfg.SNAKE_START_LENGTH ?? SNAKE_LEN;

  const snake = [];
  for (let i = 0; i < len; i++) snake.push({ x: cx - i, y: cy });

  const state = {
    cfg,
    grid,
    snake,
    dir: { x: 1, y: 0 },
    pendingDir: null,
    boxes: [],
    fieldPowerups: [],
    powerups: [],
    shield: false,
    score: 0,
    chain: 0,
    chainUntil: 0,
    frenzyUntil: 0,
    tickMs: cfg.BASE_TICK,
    alive: true,
    deathCause: null,
    now: 0,
    rng: cfg.rng ?? Math.random,
    stats: { eaten: 0, maxChain: 0, frenzyCount: 0, survivalTime: 0, startTime: 0 },
    events: [],
  };

  return placeBox(state);
}

/* ----------------------------------------------------------------
 * 导出：placeBox（补箱子 + 概率生成道具）
 * ---------------------------------------------------------------- */

export function placeBox(state) {
  const cfg = state.cfg;
  const rng = state.rng ?? Math.random;
  const maxBoxes = cfg.MAX_BOXES ?? 3;
  const pwMax = cfg.FIELD_POWERUP_MAX ?? 1;
  const pwChance = cfg.POWERUP_SPAWN_CHANCE ?? 0.18;

  const occupied = new Set();
  const mark = (arr) => arr.forEach((c) => occupied.add(c.x + ',' + c.y));
  mark(state.snake);
  mark(state.boxes);
  mark(state.fieldPowerups);

  const freeCells = () => {
    const free = [];
    for (let x = 0; x < state.grid; x++) {
      for (let y = 0; y < state.grid; y++) {
        if (!occupied.has(x + ',' + y)) free.push({ x, y });
      }
    }
    return free;
  };

  const boxes = [...state.boxes];
  while (boxes.length < maxBoxes) {
    const free = freeCells();
    if (free.length === 0) break;
    const cell = free[Math.floor(rng() * free.length)];
    boxes.push(cell);
    occupied.add(cell.x + ',' + cell.y);
  }

  const fieldPowerups = [...state.fieldPowerups];
  if (fieldPowerups.length < pwMax && rng() < pwChance) {
    const free = freeCells();
    if (free.length > 0) {
      const cell = free[Math.floor(rng() * free.length)];
      const types = Object.keys(cfg.POWERUP_TYPES);
      const type = types[Math.floor(rng() * types.length)];
      fieldPowerups.push({ ...cell, type });
      occupied.add(cell.x + ',' + cell.y);
    }
  }

  return { ...state, boxes, fieldPowerups };
}

/* ----------------------------------------------------------------
 * 导出：setDir（禁 180 回头，排队到下一 tick 应用）
 * ---------------------------------------------------------------- */

export function setDir(state, dir) {
  if (!state.alive || !dir) return state;
  const d = typeof dir === 'string' ? DIRS[dir] : { x: dir.x, y: dir.y };
  // 必须为轴对齐单位向量（恰好一个分量非 0）
  if ((d.x === 0) === (d.y === 0)) return state;
  if (d.x === state.dir.x && d.y === state.dir.y) return state; // 同向
  if (d.x === -state.dir.x && d.y === -state.dir.y) return state; // 180 回头
  return { ...state, pendingDir: d };
}

/* ----------------------------------------------------------------
 * 导出：isCollision
 * ---------------------------------------------------------------- */

export function isCollision(state, cell) {
  const { x, y } = cell;
  if (x < 0 || y < 0 || x >= state.grid || y >= state.grid) return true;
  return state.snake.some((seg) => seg.x === x && seg.y === y);
}

/* ----------------------------------------------------------------
 * 导出：step（推进一个 tick）
 * ---------------------------------------------------------------- */

export function step(state, input = {}) {
  if (!state.alive) return state;

  const now =
    typeof input === 'number' ? input : (input?.now ?? state.now + state.tickMs);
  let s = { ...state, now };

  // 1) 应用排队方向
  if (s.pendingDir) {
    const d = s.pendingDir;
    if (!(d.x === -s.dir.x && d.y === -s.dir.y)) s = { ...s, dir: d };
    s = { ...s, pendingDir: null };
  }

  // 2) 过期效果（道具计时 / FRENZY）
  s = expireEffects(s, now);

  const head = s.snake[0];
  const nx = head.x + s.dir.x;
  const ny = head.y + s.dir.y;

  const wallHit = nx < 0 || ny < 0 || nx >= s.grid || ny >= s.grid;
  const boxIdx = s.boxes.findIndex((b) => b.x === nx && b.y === ny);
  const pwIdx = s.fieldPowerups.findIndex((p) => p.x === nx && p.y === ny);
  const willEatBox = boxIdx >= 0;
  const willEatPw = pwIdx >= 0;

  // 只有吃箱才长身体；未长身体时尾部会腾空，可移入原尾格
  const tailPop = !willEatBox;
  const body = tailPop ? s.snake.slice(0, -1) : s.snake;
  const selfHit = !wallHit && body.some((seg) => seg.x === nx && seg.y === ny);

  // 3) 碰撞 → 护盾免死一次 / 否则死亡
  if (wallHit || selfHit) {
    if (s.shield) {
      return withEvents(
        {
          ...s,
          shield: false,
          stats: { ...s.stats, survivalTime: now - s.stats.startTime },
        },
        'shield-hit',
      );
    }
    return die(s, wallHit ? 'wall' : 'self', now);
  }

  // 4) 移动
  const moved = [{ x: nx, y: ny }, ...s.snake];
  const events = [];
  let { boxes, fieldPowerups, powerups } = s;
  let score = s.score;
  let chain = s.chain;
  let chainUntil = s.chainUntil;
  let frenzyUntil = s.frenzyUntil;
  const stats = { ...s.stats };

  // 5) 吃箱 → 连击 / FRENZY 判定 / 计分
  if (willEatBox) {
    boxes = boxes.filter((_, i) => i !== boxIdx);
    chain = chain > 0 && now <= chainUntil ? chain + 1 : 1;
    chainUntil = now + s.cfg.FRENZY.WINDOW;
    let gain = s.cfg.SCORE.PER_BOX + (chain - 1) * s.cfg.SCORE.CHAIN_BONUS;
    const frenzyActive = now < frenzyUntil;
    if (frenzyActive) gain *= s.cfg.FRENZY.MULTIPLIER;
    score += gain;
    stats.eaten += 1;
    stats.maxChain = Math.max(stats.maxChain, chain);
    events.push('eat');
    if (!frenzyActive && chain >= s.cfg.FRENZY.CHAIN) {
      frenzyUntil = now + s.cfg.FRENZY.DURATION;
      stats.frenzyCount += 1;
      chain = 0;
      events.push('frenzy');
    }
  }

  // 6) 拾取道具
  if (willEatPw) {
    const pw = s.fieldPowerups[pwIdx];
    const type = pw.type;
    fieldPowerups = fieldPowerups.filter((_, i) => i !== pwIdx);
    events.push('powerup:' + type);
    if (type === 'BOMB') {
      const cleared = boxes.length;
      score += cleared * s.cfg.SCORE.PER_BOX;
      boxes = [];
      events.push('bomb');
    } else if (type === 'SPEED' || type === 'ICE') {
      const def = s.cfg.POWERUP_TYPES[type];
      const until = now + def.duration;
      powerups = [...powerups.filter((q) => q.type !== type), { type, until }];
    }
    score += POWERUP_SCORE;
  }

  const grew = willEatBox;
  const snake = grew ? moved : moved.slice(0, -1);
  const shield =
    willEatPw && s.fieldPowerups[pwIdx].type === 'SHIELD' ? true : s.shield;

  let next = {
    ...s,
    snake,
    boxes,
    fieldPowerups,
    powerups,
    shield,
    score,
    chain,
    chainUntil,
    frenzyUntil,
    stats: { ...stats, survivalTime: now - stats.startTime },
    events: [...s.events, ...events],
  };

  // 7) 消费后补场（保持至多 3 箱 + 道具）
  if (willEatBox || willEatPw) next = placeBox(next);

  // 8) 重新计算速度
  next = { ...next, tickMs: computeTickMs(next) };
  return next;
}
