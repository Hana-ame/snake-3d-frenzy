/**
 * test/powerup-iso.test.mjs
 * ----------------------------------------------------------------
 * powerup.js 与 iso.js 的单元测试。
 * 这两个模块此前完全没有测试（769 行源码中的 158 行）。
 * 运行：npm test
 * ----------------------------------------------------------------
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';

import CONFIG from '../src/config.js';
import { createPowerups } from '../src/powerup.js';
import { createGame } from '../src/engine.js';
import { gridToScreen, shade, drawIsoTile } from '../src/iso.js';

// ───────────── powerup.js ─────────────

test('powerup：prune 清理过期道具，保留未过期的', () => {
  const pw = createPowerups(CONFIG);
  const g = createGame(CONFIG);
  const state = {
    ...g,
    fieldPowerups: [
      { x: 1, y: 1, type: 'SPEED', until: g.now + 1000 },
      { x: 2, y: 2, type: 'ICE', until: g.now - 500 },
    ],
    rng: () => 1, // 保证不触发新生成
  };
  const out = pw.maybeSpawn(state);
  assert.equal(out.fieldPowerups.length, 1, '过期道具应被清理');
  assert.equal(out.fieldPowerups[0].type, 'SPEED');
});

test('powerup：已达上限 MAX=2 时不再生成', () => {
  const pw = createPowerups(CONFIG);
  const g = createGame(CONFIG);
  const state = {
    ...g,
    fieldPowerups: [
      { x: 1, y: 1, type: 'SPEED', until: g.now + 9999 },
      { x: 2, y: 2, type: 'ICE', until: g.now + 9999 },
    ],
    rng: () => 0, // 低于 CHANCE，本该生成
  };
  const out = pw.maybeSpawn(state);
  assert.equal(out.fieldPowerups.length, 2, '达上限不应再生成');
});

test('powerup：rng >= SPAWN_CHANCE 时不生成', () => {
  const pw = createPowerups(CONFIG);
  const g = createGame(CONFIG);
  const out = pw.maybeSpawn({ ...g, rng: () => 0.99 });
  assert.equal(out.fieldPowerups.length, 0);
});

test('powerup：rng < SPAWN_CHANCE 时生成，且避开蛇/箱、带存活时限', () => {
  const pw = createPowerups(CONFIG);
  const g = createGame(CONFIG);
  const out = pw.maybeSpawn({ ...g, rng: () => 0.001 });
  assert.equal(out.fieldPowerups.length, 1, '应生成 1 个道具');
  const p = out.fieldPowerups[0];
  // 不压蛇身
  assert.ok(!g.snake.some((c) => c.x === p.x && c.y === p.y), '不应压在蛇身上');
  // 不压箱子
  assert.ok(!g.boxes.some((c) => c.x === p.x && c.y === p.y), '不应压在箱子上');
  // 存活时限 = POWERUP_LIFETIME
  assert.equal(p.until - g.now, CONFIG.POWERUP_LIFETIME, '存活时限应为 POWERUP_LIFETIME');
  // 类型必须是四种之一
  assert.ok(Object.keys(CONFIG.POWERUP_TYPES).includes(p.type), '类型应合法');
});

test('powerup：盘面被占满（无空位）时不生成', () => {
  const pw = createPowerups(CONFIG);
  const g = createGame(CONFIG);
  const full = [];
  for (let x = 0; x < g.grid; x++) for (let y = 0; y < g.grid; y++) full.push({ x, y });
  const out = pw.maybeSpawn({ ...g, snake: full, boxes: [], fieldPowerups: [], rng: () => 0.001 });
  assert.equal(out.fieldPowerups.length, 0, '无空位不应生成');
});

test('powerup：collect 命中时移除并返回道具', () => {
  const pw = createPowerups(CONFIG);
  const g = createGame(CONFIG);
  const state = { ...g, fieldPowerups: [{ x: 5, y: 5, type: 'SHIELD', until: 9999 }] };
  const r = pw.collect(state, { x: 5, y: 5 });
  assert.equal(r.powerup.type, 'SHIELD');
  assert.equal(r.state.fieldPowerups.length, 0, '命中后应移除');
});

test('powerup：collect 未命中时返回 null 且 state 不变', () => {
  const pw = createPowerups(CONFIG);
  const g = createGame(CONFIG);
  const state = { ...g, fieldPowerups: [{ x: 5, y: 5, type: 'SHIELD', until: 9999 }] };
  const r = pw.collect(state, { x: 9, y: 9 });
  assert.equal(r.powerup, null);
  assert.equal(r.state.fieldPowerups.length, 1, '未命中不应移除');
});

// ───────────── iso.js ─────────────

test('iso：gridToScreen 按 (gx-gy)*TILE*ISO.X 与 (gx+gy)*TILE*ISO.Y 投影', () => {
  const cases = [[0, 0], [1, 0], [0, 1], [1, 1], [8, 8]];
  for (const [gx, gy] of cases) {
    const r = gridToScreen(gx, gy, CONFIG);
    assert.equal(r.sx, (gx - gy) * CONFIG.TILE * CONFIG.ISO.X, `(${gx},${gy}) sx`);
    assert.equal(r.sy, (gx + gy) * CONFIG.TILE * CONFIG.ISO.Y, `(${gx},${gy}) sy`);
  }
});

test('iso：gridToScreen 无 cfg 时用默认值 TILE=40 / ISO=0.9,0.45', () => {
  const r = gridToScreen(1, 0);
  assert.equal(r.sx, 36);
  assert.equal(r.sy, 18);
});

test('iso：shade 按偏移量调整 RGB 并 clamp 到 0..255', () => {
  assert.equal(shade('#ff0000', 0), 'rgb(255,0,0)');
  assert.equal(shade('#ff0000', -42), 'rgb(213,0,0)');
  assert.equal(shade('#000000', -100), 'rgb(0,0,0)', '下界应 clamp 到 0');
  assert.equal(shade('#ffffff', 100), 'rgb(255,255,255)', '上界应 clamp 到 255');
});

function makeCtx() {
  const ops = [];
  return {
    ops,
    set fillStyle(v) { ops.push({ op: 'fillStyle', v }); },
    get fillStyle() { return ''; },
    beginPath() { ops.push({ op: 'beginPath' }); },
    moveTo(x, y) { ops.push({ op: 'moveTo', x, y }); },
    lineTo(x, y) { ops.push({ op: 'lineTo', x, y }); },
    closePath() { ops.push({ op: 'closePath' }); },
    fill() { ops.push({ op: 'fill' }); },
  };
}

test('iso：drawIsoTile height=0 只画顶面（1 次 fill）', () => {
  const ctx = makeCtx();
  drawIsoTile(ctx, 100, 100, '#3b82f6', 0, CONFIG);
  assert.equal(ctx.ops.filter((o) => o.op === 'fill').length, 1);
});

test('iso：drawIsoTile height>0 画两侧面+顶面（3 次 fill）', () => {
  const ctx = makeCtx();
  drawIsoTile(ctx, 100, 100, '#3b82f6', 20, CONFIG);
  assert.equal(ctx.ops.filter((o) => o.op === 'fill').length, 3, '两侧面 + 顶面');
  // 两个侧面颜色应是 shade 出来的暗色，顶面是原色
  const fills = ctx.ops.filter((o) => o.op === 'fillStyle').map((o) => o.v);
  assert.equal(fills[fills.length - 1], '#3b82f6', '最后画的应是顶面原色');
});

test('iso：drawIsoTile 无 cfg 时用默认值不抛错', () => {
  const ctx = makeCtx();
  assert.doesNotThrow(() => drawIsoTile(ctx, 50, 50, '#fff'));
  assert.ok(ctx.ops.some((o) => o.op === 'fill'));
});
