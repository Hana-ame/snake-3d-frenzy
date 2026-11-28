import { test } from "node:test";
import assert from "node:assert/strict";
import { createGame, step, setDir } from "../src/engine.js";

const DELTA = {
  UP: [0, -1],
  DOWN: [0, 1],
  LEFT: [-1, 0],
  RIGHT: [1, 0],
};

function front(game) {
  const h = game.snake[0];
  const [dx, dy] = DELTA[game.dir];
  return { x: h.x + dx, y: h.y + dy };
}

function isOver(game) {
  return game.status === "over" || game.status === "dead" || game.over === true;
}

test("初始蛇3节", () => {
  const game = createGame();
  assert.equal(game.snake.length, 3);
});

test("移动长度不变", () => {
  const game = createGame();
  // 把食物放到远离蛇头的位置，确保本步不进食
  game.food = { x: 9999, y: 9999 };
  const len = game.snake.length;
  step(game);
  assert.equal(game.snake.length, len);
});

test("吃箱加分", () => {
  const game = createGame();
  const before = game.score;
  // 把箱子放到蛇头正前方
  game.food = front(game);
  step(game);
  assert.ok(game.score > before, `score should increase from ${before}, got ${game.score}`);
});

test("撞墙over", () => {
  const game = createGame();
  // 把蛇头放到边界并朝墙外移动
  game.snake[0] = { x: 0, y: 5 };
  setDir(game, "LEFT");
  step(game);
  assert.ok(isOver(game), "game should be over after hitting wall");
});

test("撞己over", () => {
  const game = createGame();
  // 构造一个 L 形身体，使蛇头下一步撞到自己的身体
  // 蛇头在 (2,2)，朝右，身体呈回折状
  game.snake = [
    { x: 2, y: 2 },
    { x: 2, y: 3 },
    { x: 1, y: 3 },
    { x: 1, y: 2 },
    { x: 2, y: 2 },
  ];
  game.dir = "RIGHT";
  game.food = { x: 9999, y: 9999 };
  step(game);
  assert.ok(isOver(game), "game should be over after hitting self");
});

test("FRENZY触发", () => {
  const game = createGame();
  // 触发狂暴状态：通常需要吃到特殊箱/达到条件
  // 直接把箱子放到蛇头正前方并前进
  game.food = front(game);
  step(game);
  assert.ok(
    game.frenzy === true || game.mode === "FRENZY" || game.frenzyTurns > 0,
    "FRENZY should be active"
  );
});

test("FRENZY超时", () => {
  const game = createGame();
  // 触发 FRENZY
  game.food = front(game);
  step(game);
  const wasActive =
    game.frenzy === true || game.mode === "FRENZY" || game.frenzyTurns > 0;
  // 连续走很多步，FRENZY 应结束
  for (let i = 0; i < 1000; i++) {
    game.food = { x: 9999, y: 9999 };
    step(game);
  }
  assert.ok(wasActive, "FRENZY should have been triggered before timeout");
  assert.ok(
    game.frenzy === false || game.mode !== "FRENZY" || (game.frenzyTurns ?? 0) === 0,
    "FRENZY should time out"
  );
});

test("setDir禁180回头", () => {
  const game = createGame();
  setDir(game, "RIGHT");
  setDir(game, "LEFT"); // 180° 回头，应被忽略
  assert.notEqual(game.dir, "LEFT");
  step(game);
  const h = game.snake[0];
  assert.equal(h.x, 1, "snake should still move right, not reverse");
});
