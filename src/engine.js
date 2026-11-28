/* ============================================================
   游戏引擎：纯逻辑，无 DOM（可单测）
   - 蛇移动/吃箱/碰撞/FRENZY 狂暴/计分
   ============================================================ */
import { GRID, FRENZY_CHAIN, FRENZY_WINDOW, FRENZY_DURATION, BASE_TICK, MIN_TICK } from './config.js';

export function createGame() {
  const cx = Math.floor(GRID / 2);
  return {
    snake: [{ x: cx, y: cx }, { x: cx - 1, y: cx }, { x: cx - 2, y: cx }],
    dir: { x: 1, y: 0 },
    nextDir: { x: 1, y: 0 },
    box: null,
    score: 0,
    frenzy: false,
    frenzyEndsAt: 0,
    chain: 0,
    lastEatAt: 0,
    tickMs: BASE_TICK,
    over: false,
  };
}

export function placeBox(g) {
  while (true) {
    const b = { x: Math.floor(Math.random() * GRID), y: Math.floor(Math.random() * GRID) };
    if (!g.snake.some((s) => s.x === b.x && s.y === b.y)) { g.box = b; return; }
  }
}

/* 单步推进。now 传入当前时间戳（便于测试注入固定时间）。 */
export function step(g, now = Date.now()) {
  if (g.over) return g;
  g.dir = g.nextDir;
  const head = { x: g.snake[0].x + g.dir.x, y: g.snake[0].y + g.dir.y };

  // 撞墙 / 撞自己
  if (head.x < 0 || head.y < 0 || head.x >= GRID || head.y >= GRID) { g.over = true; return g; }
  if (g.snake.some((s) => s.x === head.x && s.y === head.y)) { g.over = true; return g; }

  g.snake.unshift(head);

  if (g.box && head.x === g.box.x && head.y === g.box.y) {
    // 吃到箱子：FRENZY 连吃判定
    const inWindow = g.lastEatAt && now - g.lastEatAt <= FRENZY_WINDOW;
    g.chain = inWindow ? g.chain + 1 : 1;
    g.lastEatAt = now;
    g.score += g.frenzy ? 2 : 1;      // 狂暴时分数×2
    placeBox(g);
    g.tickMs = Math.max(MIN_TICK, BASE_TICK - Math.floor(g.score * 2));
    if (!g.frenzy && g.chain >= FRENZY_CHAIN) {
      g.frenzy = true;
      g.frenzyEndsAt = now + FRENZY_DURATION;
    }
  } else {
    g.snake.pop();
  }

  // 狂暴到期
  if (g.frenzy && now > g.frenzyEndsAt) { g.frenzy = false; g.chain = 0; }
  return g;
}

/* 设置方向（禁止 180° 掉头） */
export function setDir(g, d) {
  if (d.x === -g.dir.x && d.y === -g.dir.y) return;
  g.nextDir = d;
}
