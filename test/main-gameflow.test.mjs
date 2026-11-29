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
