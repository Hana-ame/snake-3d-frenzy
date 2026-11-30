/**
 * test/difficulty.test.mjs
 * ----------------------------------------------------------------
 * 难度曲线纯函数测试（设计模块 ⑩ difficulty.js）。运行：npm test
 * ----------------------------------------------------------------
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';

import CONFIG from '../src/config.js';
import { getDifficulty, getTickMs, shouldSpawnObstacle } from '../src/difficulty.js';

test('难度等级：0 分为 1 级，封顶 MAX_LEVEL', () => {
  assert.equal(getDifficulty(0), 1);
  assert.equal(getDifficulty(-5), 1);
  assert.equal(getDifficulty(CONFIG.DIFFICULTY.SCORE_PER_LEVEL - 1), 1);
  assert.equal(getDifficulty(CONFIG.DIFFICULTY.SCORE_PER_LEVEL), 2);
  // 极高分数封顶
  const max = CONFIG.DIFFICULTY.MAX_LEVEL;
  assert.equal(getDifficulty(1e9), max);
  assert.ok(getDifficulty(1000) <= max);
});

test('移动间隔：随分数单调不增，下限 MIN_TICK', () => {
  assert.equal(getTickMs(0), CONFIG.BASE_TICK, '0 分 = BASE_TICK');
  let prev = Infinity;
  for (const score of [0, 50, 100, 200, 500, 1000, 5000]) {
    const t = getTickMs(score);
    assert.ok(t <= prev, `score=${score} tick 应不增`);
    assert.ok(t >= CONFIG.MIN_TICK, `score=${score} 不低于 MIN_TICK`);
    prev = t;
  }
  // 极高分数 → MAX_LEVEL 封顶；tick = BASE_TICK - (MAX_LEVEL-1)*TICK_STEP（受 MIN_TICK 下限约束）
  const max = CONFIG.DIFFICULTY.MAX_LEVEL;
  const capped = Math.max(
    CONFIG.MIN_TICK,
    CONFIG.BASE_TICK - (max - 1) * CONFIG.DIFFICULTY.TICK_STEP,
  );
  assert.equal(getTickMs(1e9), capped, '极高分封顶到 MAX_LEVEL 对应间隔');
});

test('shouldSpawnObstacle：低于阈值恒 false，高分数返回布尔', () => {
  assert.equal(shouldSpawnObstacle(0), false);
  assert.equal(shouldSpawnObstacle(19), false);
  assert.equal(typeof shouldSpawnObstacle(10000), 'boolean');
});
