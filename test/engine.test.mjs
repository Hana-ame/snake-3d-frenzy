/**
 * test/engine.test.mjs
 * ----------------------------------------------------------------
 * 引擎纯函数测试（node:test）。运行：npm test
 * 覆盖：初始状态 / 移动 / 吃箱加分加长 / 撞墙死亡 / 撞自己死亡 /
 *       FRENZY 触发 / SHIELD 免死 / 纯函数不修改入参 / isCollision / 道具速度
 * ----------------------------------------------------------------
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';

import CONFIG from '../src/config.js';
import {
  createGame,
  step,
  setDir,
  placeBox,
  isCollision,
} from '../src/engine.js';

/** 确定性 rng（避免测试随机性）。0.5 < POWERUP_SPAWN_CHANCE(0.18) 为 false，不生成道具 */
function cfg(seed = 0.5) {
  let s = Math.floor(seed * 4294967296) || 12345;
  return {
    ...CONFIG,
    rng: () => {
      s = (s * 1664525 + 1013904223) >>> 0;
      return s / 4294967296;
    },
  };
}

/** 把蛇放到指定位置（构造测试场景） */
function at(snake, dir, extra = {}) {
  const g = createGame(cfg());
  return {
    ...g,
    snake,
    dir,
    boxes: [],
    fieldPowerups: [],
    ...extra,
  };
}

test('初始状态：蛇长 4、朝 +x、3 箱、箱子不压蛇身', () => {
  const g = createGame(cfg());
  assert.equal(g.snake.length, 4);
  assert.deepEqual(g.dir, { x: 1, y: 0 });
  assert.equal(g.boxes.length, 3);
  assert.ok(g.alive);
  assert.equal(g.score, 0);
  const occ = new Set(g.snake.map((s) => s.x + ',' + s.y));
  for (const b of g.boxes) assert.ok(!occ.has(b.x + ',' + b.y), '箱子不能在蛇身上');
  // 箱子互不重叠
  const keys = g.boxes.map((b) => b.x + ',' + b.y);
  assert.equal(new Set(keys).size, keys.length);
});

test('移动：未吃箱时尾部弹出，长度不变', () => {
  const g = createGame(cfg());
  const before = g.snake[0];
  const s = step(g, { now: 500 });
  assert.equal(s.snake.length, 4);
  assert.equal(s.snake[0].x, before.x + 1);
  assert.equal(s.snake[0].y, before.y);
  assert.equal(s.alive, true);
});

test('吃箱：加分 +10、长度 +1、eat 事件、补场保持 3 箱', () => {
  let g = createGame(cfg());
  const head = g.snake[0];
  g = { ...g, boxes: [{ x: head.x + 1, y: head.y }], rng: () => 0.99 };
  const s = step(g, { now: 500 });
  assert.ok(s.score >= 10, `score=${s.score}`);
  assert.equal(s.snake.length, 5);
  assert.ok(s.events.includes('eat'));
  assert.equal(s.stats.eaten, 1);
  assert.equal(s.boxes.length, 3, '补场后回到 3 箱');
});

test('撞墙死亡：alive=false、deathCause=wall', () => {
  const g = at(
    [
      { x: 15, y: 8 },
      { x: 14, y: 8 },
      { x: 13, y: 8 },
      { x: 12, y: 8 },
    ],
    { x: 1, y: 0 },
  );
  const s = step(g, { now: 500 });
  assert.equal(s.alive, false);
  assert.equal(s.deathCause, 'wall');
  assert.ok(s.events.includes('over'));
});

test('撞自己死亡：逆向绕回身体、deathCause=self', () => {
  const g = at(
    [
      { x: 8, y: 8 },
      { x: 7, y: 8 },
      { x: 7, y: 9 },
      { x: 8, y: 9 },
    ],
    { x: -1, y: 0 },
  );
  const s = step(g, { now: 500 });
  assert.equal(s.alive, false);
  assert.equal(s.deathCause, 'self');
});

test('FRENZY：3 连吃触发，frenzyCount=1、maxChain>=3', () => {
  let g = createGame(cfg());
  g = { ...g, rng: () => 0.99 };
  for (let k = 0; k < 3; k++) {
    const h = g.snake[0];
    g = { ...g, boxes: [{ x: h.x + 1, y: h.y }] };
    g = step(g, { now: 2000 + k * 500 });
  }
  assert.ok(g.frenzyUntil > 0, 'frenzyUntil 应 > 0');
  assert.equal(g.stats.frenzyCount, 1);
  assert.ok(g.stats.maxChain >= 3);
  assert.ok(g.score >= 30);
});

test('SHIELD：免死一次，护盾被消耗且不移动', () => {
  const g = at(
    [
      { x: 15, y: 8 },
      { x: 14, y: 8 },
      { x: 13, y: 8 },
      { x: 12, y: 8 },
    ],
    { x: 1, y: 0 },
    { shield: true },
  );
  const s = step(g, { now: 500 });
  assert.equal(s.alive, true, '护盾救活');
  assert.equal(s.shield, false, '护盾消耗');
  assert.equal(s.snake[0].x, 15, '本 tick 不移动');
  assert.ok(s.events.includes('shield-hit'));
});

test('纯函数：createGame/setDir/step 不修改入参', () => {
  const g = createGame(cfg());
  const snap = JSON.stringify(g);
  const g1 = setDir(g, { x: 0, y: 1 });
  assert.equal(JSON.stringify(g), snap, 'setDir 未改入参');
  assert.notEqual(g1, g, 'setDir 返回新对象');
  const g2 = step(g, { now: 300 });
  assert.equal(JSON.stringify(g), snap, 'step 未改入参');
  assert.notEqual(g2, g, 'step 返回新对象');
  assert.notEqual(g2.snake, g.snake, '新 snake 数组');
});

test('isCollision：墙/自身/空位', () => {
  const g = createGame(cfg());
  // 蛇头位于网格中心 (8,8)，身体延伸至 (7,8),(6,8),(5,8)
  assert.equal(isCollision(g, { x: -1, y: 8 }), true, '左墙');
  assert.equal(isCollision(g, { x: 8, y: 16 }), true, '下墙');
  assert.equal(isCollision(g, { x: 8, y: 8 }), true, '自身（蛇头格）');
  assert.equal(isCollision(g, { x: 7, y: 8 }), true, '自身（蛇身格）');
  assert.equal(isCollision(g, { x: 0, y: 0 }), false, '空位');
});

test('setDir：禁 180 回头、同向 no-op、直角入队', () => {
  const g = createGame(cfg());
  assert.equal(setDir(g, { x: -1, y: 0 }).pendingDir, null, '180 回头被忽略');
  assert.equal(setDir(g, { x: 1, y: 0 }).pendingDir, null, '同向被忽略');
  const g1 = setDir(g, { x: 0, y: 1 });
  assert.deepEqual(g1.pendingDir, { x: 0, y: 1 }, '直角入队');
  // 排队方向下一 tick 生效
  const s = step(g1, { now: 300 });
  assert.deepEqual(s.dir, { x: 0, y: 1 });
});

test('道具：SPEED 加速、ICE 减速、BOMB 清场加分', () => {
  const base = createGame(cfg());
  const speed = step({ ...base, powerups: [{ type: 'SPEED', until: 99999 }] }, { now: 300 });
  assert.ok(speed.tickMs < base.tickMs, 'SPEED 应更快');
  const ice = step({ ...base, powerups: [{ type: 'ICE', until: 99999 }] }, { now: 300 });
  assert.ok(ice.tickMs > base.tickMs, 'ICE 应更慢');
  const g = createGame(cfg());
  const head = g.snake[0];
  const bomb = step(
    { ...g, fieldPowerups: [{ x: head.x + 1, y: head.y, type: 'BOMB' }], rng: () => 0.99 },
    { now: 300 },
  );
  assert.ok(bomb.events.includes('powerup:BOMB'));
  assert.ok(bomb.score >= 45, `BOMB 清 3 箱 +15 拾取分，score=${bomb.score}`);
});
