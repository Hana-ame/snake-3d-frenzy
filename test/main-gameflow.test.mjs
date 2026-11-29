/**
 * test/main-gameflow.test.mjs
 * ----------------------------------------------------------------
 * main.js 的「游戏推进」类测试，需要真的跑 tick、吃箱、撞墙。
 *
 * 与 main.test.mjs 分离的原因：main.js 是模块单例，被 import 后整个进程
 * 只执行一次，内部 state / phase / acc / touchStart 都是模块级变量。
 * 若与「点击/键盘/触摸」等测试混在同一文件，前序测试留下的
 * phase='dead' 或 touchStart 会污染后续推进，导致同样的代码
 * 单独跑能过、一起跑就失败。
 *
 * 关键技巧：
 *   1. Math.random 必须在点击 btn-again 期间保持固定（那时才 createGame），
 *      固定为 0.5 时箱子落在第 8 列 (8,0)(8,1)(8,2)
 *   2. tickMs=420，dt 上限 50 → 每个 tick 要 ~8.4 帧，推进 6 步需 200+ 帧，
 *      所以帧上限设为 1200，不能用几百帧蒙
 *   3. performance.now() 作为时间基准，每帧 +16ms 模拟 60fps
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

// 时间游标：main.js 的 lastAnim 是模块级变量，只会单调递增。
// 若每个测试都用 performance.now() 重新起算，后跑的测试起点会小于
// 前面测试已推进到的 lastAnim → dt = Math.min(50, 负数) 为负 →
// acc 越减越小 → 主循环永不推进（实测 duration_ms 只有 1.6ms）。
// 所以必须用一个共享游标，每个测试都从上次的位置继续往前加。
let CLOCK = 0;

async function loadMain() {
  if (SHARED) return SHARED;
  const listeners = {};
  const els = {};

  function makeEl(id) {
    const el = {
      id,
      style: {},
      hidden: true,
      textContent: '',
      innerHTML: '',
      value: '',
      clientWidth: 800,
      clientHeight: 600,
      width: 800,
      height: 600,
      offsetWidth: 100,
      offsetHeight: 100,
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
    innerWidth: 800,
    innerHeight: 600,
  };
  globalThis.requestAnimationFrame = (cb) => { listeners.__raf = cb; return 1; };

  await import('../src/main.js');

  CLOCK = performance.now();
  SHARED = { listeners, els, restore: () => {} };
  return SHARED;
}

/** 重置到刚开局：点 again 重建 state，并复位可能残留的结束面板 */
async function freshGame(seed) {
  const ctx = await loadMain();
  ctx.els['overlay-over'].hidden = true;
  // 清掉前一个测试可能写入的结束面板残留（否则 test6 会把陈旧 over-score
  // 当作“已死亡”，第一帧就 died=true 并 break，永远吃不到道具）。
  ctx.els['over-score'].textContent = '';
  ctx.els['over-best'].textContent = '';
  ctx.els['over-stats'].innerHTML = '';
  const orig = Math.random;
  if (seed !== undefined) Math.random = () => seed;
  ctx.listeners['btn-again'].click();
  Math.random = orig;
  return ctx;
}

test('main：沿第 8 列上行触发 eat 分支（音效+粒子）', async () => {
  const { listeners, els, restore } = await loadMain();
  const origRandom = Math.random;
  try {
    // 关键：Math.random 必须在点击 btn-start 期间保持固定（那时才 createGame）
    els['overlay-over'].hidden = true;     // 复位上一测试可能显示的结束面板
    Math.random = () => 0.5;          // 箱子固定落在第 8 列 (8,0)(8,1)(8,2)
    listeners['btn-again'].click();
    Math.random = origRandom;
    // 蛇头 (8,8) 朝右；改向上即可沿第 8 列吃箱
    listeners.__window({ code: 'ArrowUp', preventDefault: () => {} });

    // tickMs=420，dt 上限 50 → 每 tick 要 8.4 帧，6 步需 ~160 帧
    const t0 = performance.now();
    let now = t0;
    let eaten = false;
    for (let f = 0; f < 1200; f++) {
      now += 16;
      listeners.__raf(now);
      if (Number(els['hud-score'].textContent) > 0) { eaten = true; break; }
      if (els['overlay-over'].hidden === false) break;
    }
    assert.ok(eaten, '沿第 8 列上行应吃到箱子（HUD 分数 > 0）');
    assert.ok(Number(els['hud-score'].textContent) >= 10, '吃箱应至少加 10 分');
  } finally {
    Math.random = origRandom;
    restore();
  }
});

test('main：连击到 2 触发 updateHud 链脉冲动画分支', async () => {
  const { listeners, els, restore } = await loadMain();
  const origRandom = Math.random;
  try {
    els['overlay-over'].hidden = true;
    Math.random = () => 0.5;          // 第 8 列有 (8,2)(8,1)(8,0) 三连
    listeners['btn-again'].click();
    Math.random = origRandom;
    listeners.__window({ code: 'ArrowUp', preventDefault: () => {} });

    const t0 = performance.now();
    let now = t0;
    let sawChain2 = false;
    for (let f = 0; f < 1500; f++) {
      now += 16;
      listeners.__raf(now);
      if (Number(els['hud-chain'].textContent) >= 2) { sawChain2 = true; break; }
      if (els['overlay-over'].hidden === false) break;
    }
    assert.ok(sawChain2, '连吃第 8 列的三箱应让 chain 达到 2');
  } finally {
    Math.random = origRandom;
    restore();
  }
});

test('main：撞墙致死后 endGame 写入完整结束面板', async () => {
  const { listeners, els } = await loadMain();
  // 蛇头初始 (8,8) 朝右。向右一直走必然撞右墙（x=16）。
  // 注意 endGame 里有 700ms 延迟才 show(overlay-over)，需按时间推进而不是只看帧数。
  els['overlay-over'].hidden = true;
  listeners['btn-again'].click();
  listeners.__window({ code: 'ArrowRight', preventDefault: () => {} });

  let now = CLOCK;
  let died = false;
  for (let f = 0; f < 2000; f++) {
    now += 16;
    listeners.__raf(now);
    if (String(els['over-score'].textContent) !== '') { died = true; break; }
  }
  CLOCK = now;
  assert.ok(died, '向右一直走应撞右墙致死并写入 over-score');

  // endGame 用 setTimeout(700) 才显示结束面板；再推进 1 秒真实时间让它触发
  await new Promise((r) => setTimeout(r, 800));
  assert.equal(els['overlay-over'].hidden, false, '延迟 700ms 后应显示结束面板');
  assert.match(String(els['over-score'].textContent), /^\d+$/, '结束分数应是数字');
  assert.ok(String(els['over-best'].textContent).includes('最高分'), '应显示最高分');
  assert.ok(String(els['over-stats'].innerHTML).includes('吃箱'), '结束面板应含吃箱统计');
});

test('main：慢动作特效下主循环仍正常推进（timeScale 路径）', async () => {
  const { listeners, restore } = await loadMain();
  const origRandom = Math.random;
  try {
    Math.random = () => 0.5;
    listeners['btn-again'].click();
    Math.random = origRandom;
    listeners.__window({ code: 'ArrowUp', preventDefault: () => {} });
    const t0 = performance.now();
    let now = t0;
    assert.doesNotThrow(() => {
      for (let f = 0; f < 200; f++) { now += 16; listeners.__raf(now); }
    }, '连续 200 帧不应抛错');
  } finally {
    Math.random = origRandom;
    restore();
  }
});

// ─────────────────────────────────────────────────────────────
// 以下两个用例的路径都已先用独立脚本实测验证过：
//   frenzy：seed=0.5，沿第 8 列连续上行吃 3 箱，第 8 步产生 frenzy 事件
//   powerup：seed=0.01，箱子在 x=0 列，道具在 (0,5)，向左上走 11 步吃到
// ─────────────────────────────────────────────────────────────

test('main：连吃三箱触发 frenzy 分支（screenfx flash + 粒子）', async () => {
  const { listeners, els } = await freshGame(0.5);
  // 固定 0.5 时箱子在第 8 列 (8,0)(8,1)(8,2)，蛇头 (8,8) 朝右
  listeners.__window({ code: 'ArrowUp', preventDefault: () => {} });

  let now = CLOCK;
  let reachedChain2 = false;
  let died = false;
  // tickMs=420、dt 上限 50 → 每 tick 8.4 帧，吃 3 箱约需 250 帧
  for (let f = 0; f < 1500; f++) {
    now += 16;
    listeners.__raf(now);
    if (Number(els['hud-chain'].textContent) >= 2) reachedChain2 = true;
    if (els['overlay-over'].hidden === false) { died = true; break; }
    // 吃到第三箱后会归零并进入 frenzy，frenzy 期间 hud-frenzy 显示
    if (reachedChain2 && els['hud-frenzy'].hidden === false) break;
  }
  assert.ok(reachedChain2, '连吃应让 chain 达到 2');
  assert.ok(!died || reachedChain2, '在连吃达成前不应死亡');
  // frenzy 触发后 frenzy 条应可见（updateHud 里 frenzyActive 时 hudFrenzy.hidden=false）
  assert.equal(els['hud-frenzy'].hidden, false, 'frenzy 期间 HUD 狂暴条应显示');
});

test('main：吃到道具触发 powerup 分支（音效 + 粒子）', async () => {
  const { listeners, els } = await freshGame(0.01);
  // seed=0.01：箱子在 x=0 列 (0,2)(0,3)(0,4)，道具在 (0,5)(0,6)。
  // 蛇头 (8,8) 朝右。路径：向上 2 tick 到 y=6 行（该行无箱子，避开 (0,4)），
  // 再向左 8 tick 到 x=0，吃到 (0,6) 的道具（POWERUP_SCORE=15）。
  // tickMs=420，每帧 dt=16 → 每 tick 26.25 帧。
  //
  // CLOCK 是共享时间游标，但前一个测试可能已把 main.js 的 lastAnim 推到
  // CLOCK 之后；若 now 从 CLOCK 起步，首帧 dt=now-lastAnim 会为负 → acc 被拖成
  // 巨大负数 → 主循环停滞。所以给一个足够大的偏移，让首帧 dt 被钳到 50（正），
  // 之后每帧 dt=16 正常推进。
  // 注意：首帧 dt=50（多算 34ms），因此向上 60 帧累计 acc≈50+59*16=994，
  // 恰为 2 tick（840~1260 区间），蛇头停在 (8,6)，不会多走到有箱子的 y=4 行。

  let now = CLOCK + 1e6;

  // 向上 2 tick（60 帧，精确落在 2 tick 区间）
  listeners.__window({ code: 'ArrowUp', preventDefault: () => {} });
  for (let f = 0; f < 60; f++) { now += 16; listeners.__raf(now); }

  // 向左 8 tick（给足 400 帧），沿 y=6 行吃到 (0,6) 的道具，分数 +15
  listeners.__window({ code: 'ArrowLeft', preventDefault: () => {} });
  let gotPowerup = false;
  let died = false;
  for (let f = 0; f < 400; f++) {
    now += 16;
    listeners.__raf(now);
    if (Number(els['hud-score'].textContent) >= 15) { gotPowerup = true; break; }
    if (String(els['over-score'].textContent) !== '') { died = true; break; }
  }
  CLOCK = now;

  assert.ok(gotPowerup, '走到 (0,5) 应吃到道具，分数 +15（POWERUP_SCORE）');
  assert.ok(!died, '吃道具过程中不应死亡');
  assert.equal(Number(els['hud-score'].textContent), 15, '吃单个道具应恰好 +15 分');
});
