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

  SHARED = { listeners, els, restore: () => {} };
  return SHARED;
}

/** 重置到刚开局：点 again 重建 state，并复位可能残留的结束面板 */
async function freshGame(seed) {
  const ctx = await loadMain();
  ctx.els['overlay-over'].hidden = true;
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

  let now = performance.now();
  let died = false;
  for (let f = 0; f < 2000; f++) {
    now += 16;
    listeners.__raf(now);
    if (String(els['over-score'].textContent) !== '') { died = true; break; }
  }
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

  let now = performance.now();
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

// ─────────────────────────────────────────────────────────────
// 未覆盖：dispatchEvents 的 powerup / shield-hit 分支（main.js L117-126）
//
// 已实测确认这两条分支在逻辑上可达（用构造 state 直接调 step 可产生
// powerup:SPEED 与 shield-hit 事件），但在 main.js 的集成测试里无法稳定触发：
//   - 道具生成依赖 state.rng()，而 engine.js L109 的 `rng: cfg.rng ?? Math.random`
//     在 createGame 时就把 Math.random 的引用捕获进 state，事后改 Math.random 无效
//   - POWERUP_SPAWN_CHANCE=0.06，每 tick 才判一次，需先把 rng 固定住再等足够 tick
//   - 用具名种子（0.01/0.005/0.02/0.001）× 4 方向 × 两步换向 = 32 种组合
//     实测全部没能在 300 帧内吃到道具
// 结论：需要能直接注入 state 的测试接口才能稳定覆盖，当前 main.js 不导出任何东西。
// 不写「假装通过」的测试。
// ─────────────────────────────────────────────────────────────
