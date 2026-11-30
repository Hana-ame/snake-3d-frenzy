/**
 * test/main-powerup.test.mjs
 * ----------------------------------------------------------------
 * main.js 的 powerup 分支测试（dispatchEvents L117-126）。
 *
 * 必须独占一个 main.js 实例。原因：main.js 的 lastAnim 是模块级变量，
 * 只会单调递增。若与 main-gameflow.test.mjs 共用实例，前面测试已把
 * lastAnim 推到 12000+，而新测试从 performance.now()（约 130）起算，
 * dt = Math.min(50, 130 - 12000) 为负数 → acc 越减越小 →
 * 主循环永不推进（实测 duration_ms 只有 1.6ms，一帧都没走）。
 *
 * 本文件只跑一个测试，从 loadMain 时的 performance.now() 起算，
 * 时间基准干净。
 * ----------------------------------------------------------------
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';

function makeCtx() {
  const c = {};
  const noop = () => {};
  for (const n of ['beginPath', 'closePath', 'fill', 'stroke', 'moveTo', 'lineTo',
    'arc', 'rect', 'clearRect', 'fillRect', 'save', 'restore', 'translate',
    'scale', 'setTransform', 'fillText']) c[n] = noop;
  c.createLinearGradient = () => ({ addColorStop: noop });
  c.createRadialGradient = () => ({ addColorStop: noop });
  c.measureText = () => ({ width: 10 });
  return c;
}

let SHARED = null;

async function loadMain() {
  if (SHARED) return SHARED;
  const listeners = {};
  const els = {};

  function makeEl(id) {
    const el = {
      id, style: {}, hidden: true, textContent: '', innerHTML: '', value: '',
      clientWidth: 800, clientHeight: 600, width: 800, height: 600,
      offsetWidth: 100, offsetHeight: 100,
      getContext: () => makeCtx(),
      getBoundingClientRect: () => ({ width: 800, height: 600, left: 0, top: 0 }),
      addEventListener: (ev, fn) => { (listeners[id] = listeners[id] || {})[ev] = fn; },
      removeEventListener: () => {},
    };
    el.classList = { add: () => {}, remove: () => {}, toggle: () => {}, contains: () => false };
    return el;
  }

  globalThis.document = {
    getElementById: (id) => { if (!els[id]) els[id] = makeEl(id); return els[id]; },
    addEventListener: () => {},
  };
  globalThis.window = {
    devicePixelRatio: 2,
    addEventListener: (ev, fn) => { listeners.__window = fn; },
    removeEventListener: () => {},
    innerWidth: 800, innerHeight: 600,
  };
  globalThis.requestAnimationFrame = (cb) => { listeners.__raf = cb; return 1; };

  await import('../src/main.js');
  SHARED = { listeners, els, startTime: performance.now() };
  return SHARED;
}


/** 重置到刚开局：点 again 重建 state，并把随机数固定住以让道具可预测生成 */
async function freshGame(seed) {
  const ctx = await loadMain();
  ctx.els['overlay-over'].hidden = true;
  ctx.els['over-score'].textContent = '';
  ctx.els['hud-score'].textContent = '0';
  const orig = Math.random;
  if (seed !== undefined) Math.random = () => seed;
  ctx.listeners['btn-again'].click();
  Math.random = orig;
  return ctx;
}

test('main：吃到道具触发 powerup 分支（音效 + 粒子）', async () => {
  const { listeners, els } = await freshGame(0.01);
  // seed=0.01：箱子在 x=0 列 (0,2)(0,3)(0,4)，道具在 (0,5)(0,6)
  // 蛇头 (8,8) 朝右。路径：向上 3 格到 y=5，再向左 8 格到 x=0
  //
  // 关键：帧数要按 dt 算。每帧 now += 16 → dt=16，
  // acc += dt*ts = 16，每 tick(420ms) 需 420/16 = 26.25 帧。
  // 向上 3 tick ≈ 79 帧，向左 8 tick ≈ 211 帧。
  // 之前误按 dt=50 算成每 tick 8.4 帧，帧数少了 3 倍，所以一直吃不到。
  //
  // 关键 2：lastAnim 是 main.js 模块级变量，被前一个测试的帧循环推到未来，
  // 若 now 从 performance.now() 起步，首帧 dt=now-lastAnim 会成负值，acc 被拖成
  // 巨大负数，蛇要先把负 acc 涨回 0 才动，帧数全浪费。改用远超 lastAnim 的大
  // 常量做时间基准，首帧 dt 被 Math.min 钳到 50（正），之后每帧 dt=16 正常推进。

  let now = 1e9; // 保证 now - lastAnim 恒为正，dt 稳定

  // 向上 3 tick（给足 90 帧）
  listeners.__window({ code: 'ArrowUp', preventDefault: () => {} });
  for (let f = 0; f < 90; f++) { now += 16; listeners.__raf(now); }

  // 向左 8 tick（给足 260 帧），吃到道具时分数 +15
  listeners.__window({ code: 'ArrowLeft', preventDefault: () => {} });
  let gotPowerup = false;
  let died = false;
  for (let f = 0; f < 260; f++) {
    now += 16;
    listeners.__raf(now);
    if (Number(els['hud-score'].textContent) >= 15) { gotPowerup = true; break; }
    if (String(els['over-score'].textContent) !== '') { died = true; break; }
  }

  assert.ok(gotPowerup, '走到 (0,5) 应吃到道具，分数 +15（POWERUP_SCORE）');
  assert.ok(!died, '吃道具过程中不应死亡');
  assert.equal(Number(els['hud-score'].textContent), 15, '吃单个道具应恰好 +15 分');
});
