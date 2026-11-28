/* ============================================================
   引擎单测：node --test test/engine.test.mjs
   - 移动 / 吃箱 / 碰撞 / FRENZY 判定 / 计分
   ============================================================ */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createGame, placeBox, step, setDir } from '../src/engine.js';

const NOW = 1000;

test('初始蛇长为 3，朝右', () => {
  const g = createGame();
  assert.equal(g.snake.length, 3);
  assert.equal(g.dir.x, 1);
  assert.equal(g.over, false);
});

test('移动：蛇头前进一格，长度不变（未吃箱）', () => {
  const g = createGame();
  placeBox(g);
  // 把箱子挪远，确保不吃
  g.box = { x: 0, y: 0 };
  const len = g.snake.length;
  const headX = g.snake[0].x;
  step(g, NOW);
  assert.equal(g.snake.length, len);
  assert.equal(g.snake[0].x, headX + 1);
});

test('吃箱：吃到箱子长度+1，分数+1', () => {
  const g = createGame();
  const head = g.snake[0];
  g.box = { x: head.x + 1, y: head.y };  // 头正前方
  step(g, NOW);
  assert.equal(g.snake.length, 4);
  assert.equal(g.score, 1);
});

test('撞墙：越界则 over', () => {
  const g = createGame();
  // 把蛇头挪到最右，朝右走
  g.snake[0] = { x: 15, y: 8 };
  g.dir = { x: 1, y: 0 };
  step(g, NOW);
  assert.equal(g.over, true);
});

test('撞自己：蛇头撞到身体则 over', () => {
  const g = createGame();
  // 构造蛇身：头(5,5)，身体在(5,6)... 让它朝下撞到(5,6)
  g.snake = [{ x: 5, y: 5 }, { x: 5, y: 6 }, { x: 5, y: 7 }, { x: 6, y: 5 }];
  g.dir = { x: 0, y: 1 };
  g.nextDir = { x: 0, y: 1 };
  step(g, NOW);
  assert.equal(g.over, true);
});

test('FRENZY：连吃 3 个进入狂暴，分数翻倍', () => {
  const g = createGame();
  placeBox(g);
  let now = NOW;
  // 连续快速吃 2 个（chain=2，未触发）
  for (let i = 0; i < 2; i++) {
    const h = g.snake[0];
    g.box = { x: h.x + 1, y: h.y };
    g.snake.pop();  // 防止撞身（蛇在移动中会增长）
    step(g, now);
    now += 500;     // 间隔 < FRENZY_WINDOW(2200)
  }
  assert.equal(g.chain, 2);
  assert.equal(g.frenzy, false);
  // 第 3 个：chain=3 触发 FRENZY
  const h = g.snake[0];
  g.box = { x: h.x + 1, y: h.y };
  g.snake.pop();
  step(g, now);
  assert.equal(g.chain, 3);
  assert.equal(g.frenzy, true);
});

test('FRENZY 到期：超过 DURATION 后退出狂暴', () => {
  const g = createGame();
  g.frenzy = true;
  g.frenzyEndsAt = NOW + 100;
  g.box = { x: 0, y: 0 };  // 不吃
  step(g, NOW + 200);      // 超过到期时间
  assert.equal(g.frenzy, false);
});

test('setDir：禁止 180° 掉头', () => {
  const g = createGame();
  g.dir = { x: 1, y: 0 };  // 朝右
  setDir(g, { x: -1, y: 0 });  // 试图朝左
  assert.equal(g.nextDir.x, 1);  // 应被忽略
  setDir(g, { x: 0, y: -1 });  // 朝上可以
  assert.equal(g.nextDir.y, -1);
});
