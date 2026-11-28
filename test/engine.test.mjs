import { test } from "node:test";
import assert from "node:assert/strict";
import { createGame, step, setDir } from "../src/engine.js";

test("初始蛇3节", () => {
  const g = createGame();
  assert.equal(g.snake.length, 3);
});

test("移动不变", () => {
  const g = createGame();
  const head = g.snake[0];
  // 把箱子移开，避免蛇头吃到箱子导致变长
  g.box = { x: 1000, y: 1000 };
  const lenBefore = g.snake.length;
  step(g, 0);
  assert.equal(g.snake.length, lenBefore);
});

test("吃箱加分", () => {
  const g = createGame();
  const head = g.snake[0];
  // 把箱子放到蛇头正前方
  g.box = { x: head.x + g.dir.x, y: head.y + g.dir.y };
  const scoreBefore = g.score;
  step(g, 0);
  assert.equal(g.score, scoreBefore + 1);
  assert.equal(g.snake.length, 4); // 吃箱后变长
});

test("撞墙over", () => {
  const g = createGame();
  // 把蛇移到墙边，方向朝墙外
  g.snake = [
    { x: 0, y: 0 },
    { x: 1, y: 0 },
    { x: 2, y: 0 },
  ];
  g.dir = { x: -1, y: 0 };
  step(g, 0);
  assert.equal(g.over, true);
});

test("setDir禁回头", () => {
  const g = createGame();
  const dir = { ...g.dir };
  const reverse = { x: -dir.x, y: -dir.y };
  setDir(g, reverse);
  assert.deepEqual(g.dir, dir);
});
