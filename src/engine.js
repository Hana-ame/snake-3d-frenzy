import { GRID, BASE_TICK, MIN_TICK, FRENZY_CHAIN, FRENZY_WINDOW, FRENZY_DURATION } from "./config.js";

// 网格尺寸：兼容 GRID 为对象 {width,height} 或纯数字（正方形）
const GW = typeof GRID === "number" ? GRID : GRID.width;
const GH = typeof GRID === "number" ? GRID : GRID.height;

const DIRS = {
  up: { x: 0, y: -1 },
  down: { x: 0, y: 1 },
  left: { x: -1, y: 0 },
  right: { x: 1, y: 0 },
};

// 随机放箱，避开蛇身；网格被占满时 box 置 null
export function placeBox(g) {
  const occupied = new Set(g.snake.map((s) => s.x + "," + s.y));
  const free = [];
  for (let x = 0; x < GW; x++) {
    for (let y = 0; y < GH; y++) {
      if (!occupied.has(x + "," + y)) free.push({ x, y });
    }
  }
  g.box = free.length ? free[Math.floor(Math.random() * free.length)] : null;
}

// 新建一局：3 节蛇居中朝右
export function createGame() {
  const cx = Math.floor(GW / 2);
  const cy = Math.floor(GH / 2);
  const g = {
    snake: [
      { x: cx, y: cy },
      { x: cx - 1, y: cy },
      { x: cx - 2, y: cy },
    ],
    dir: { x: 1, y: 0 }, // 朝右
    box: null,
    score: 0,
    tickMs: BASE_TICK,
    over: false,
    frenzy: false,
    frenzyUntil: 0,
    chain: 0, // 狂暴连击计数
    lastEat: 0,
  };
  placeBox(g);
  return g;
}

// 推进一帧：移动 + 撞墙/撞己判负 + 吃箱得分狂暴提速 + 未吃箱pop尾 + 狂暴超时退出
export function step(g, now) {
  if (g.over) return;

  const head = g.snake[0];
  const nx = head.x + g.dir.x;
  const ny = head.y + g.dir.y;

  // 撞墙
  if (nx < 0 || nx >= GW || ny < 0 || ny >= GH) {
    g.over = true;
    return;
  }

  const eating = !!g.box && nx === g.box.x && ny === g.box.y;
  const body = g.snake;

  // 撞己：吃箱时尾巴不动需检测全部，否则尾巴让位只检测除尾之外
  const checkLen = eating ? body.length : body.length - 1;
  for (let i = 0; i < checkLen; i++) {
    if (body[i].x === nx && body[i].y === ny) {
      g.over = true;
      return;
    }
  }

  // 移动
  body.unshift({ x: nx, y: ny });

  if (eating) {
    g.score += 1;

    // 狂暴连击：FRENZY_WINDOW 内吃够 FRENZY_CHAIN 个进入狂暴
    if (now - g.lastEat <= FRENZY_WINDOW) g.chain += 1;
    else g.chain = 1;
    g.lastEat = now;

    if (g.chain >= FRENZY_CHAIN) {
      g.frenzy = true;
      g.frenzyUntil = now + FRENZY_DURATION;
      g.chain = 0;
      g.tickMs = MIN_TICK; // 狂暴提速
    }
    placeBox(g);
  } else {
    body.pop();
  }

  // 狂暴超时退出
  if (g.frenzy && now >= g.frenzyUntil) {
    g.frenzy = false;
    g.tickMs = BASE_TICK;
  }
}

// 设置方向，禁止 180 度回头
export function setDir(g, d) {
  if (g.over) return;
  const nd = typeof d === "string" ? DIRS[d] : d;
  if (!nd) return;
  if (g.dir.x + nd.x === 0 && g.dir.y + nd.y === 0) return; // 反向，忽略
  g.dir = { x: nd.x, y: nd.y };
}
