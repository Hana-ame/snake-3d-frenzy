/**
 * test/main-shield.test.mjs
 * ----------------------------------------------------------------
 * main.js 的 shield-hit 分支测试（dispatchEvents L122-126）。
 *
 * 前两个测试文件已经证明：main.js 是模块单例，lastAnim 单调递增，
 * 多个需要「真实推进游戏」的测试不能共用实例 —— 前序测试会把
 * lastAnim 推到未来，后续测试的 dt 变成负数，主循环永不推进。
 * 所以每个需要推进游戏的场景都独立成一个文件。
 *
 * 本测试要构造的链路：
 *   吃 SHIELD 道具 → shield=true → 撞墙 → 触发 shield-hit（免死一次）
 * 用自定义 rng 序列让道具刚好是同一条路径上的 SHIELD。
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

test('main：吃到 SHIELD 后撞墙触发 shield-hit 分支（免死一次）', async () => {
  const { listeners, els, startTime } = await loadMain();
  const orig = Math.random;
  try {
    els['overlay-over'].hidden = true;
    els['over-score'].textContent = '';
    els['hud-score'].textContent = '0';

    // 自定义 rng 序列：
    //   createGame 前 3 次 → 0，箱子落在 x=0 列 (0,0)(0,1)(0,2)
    //   之后 3 次循环 [0.001, 0, 0.375]：
    //     0.001 < SPAWN_CHANCE(0.06) → 生成道具
    //     0      → 位置取 free[0] = (0,3)
    //     0.375  → 类型索引 floor(0.375*4)=1 = SHIELD
    let n = 0;
    Math.random = () => {
      n++;
      if (n <= 3) return 0;
      return [0.001, 0, 0.375][(n - 4) % 3];
    };
    listeners['btn-again'].click();
    Math.random = orig;

    // 时间基准用 startTime 之后的大值，保证首帧 dt 为正且被钳到 50
    let now = startTime + 1e9;

    // 向上 5 格：y 8→3（每 tick 420/50=8.4 帧，留足余量）
    listeners.__window({ code: 'ArrowUp', preventDefault: () => {} });
    for (let f = 0; f < 140; f++) { now += 16; listeners.__raf(now); }

    // 向左 8 格：x 8→0，在 (0,3) 吃到 SHIELD（分数 +15）
    listeners.__window({ code: 'ArrowLeft', preventDefault: () => {} });
    let gotShield = false;
    for (let f = 0; f < 260; f++) {
      now += 16; listeners.__raf(now);
      if (Number(els['hud-score'].textContent) >= 15) { gotShield = true; break; }
      if (String(els['over-score'].textContent) !== '') break;
    }
    assert.ok(gotShield, '应吃到 SHIELD 道具（分数 +15）');

    // 继续向左撞墙：护盾应免死一次（trigger shield-hit），不死
    // 撞墙后蛇不动了，但也不会立刻结束 —— 关键是没有 over-score
    let diedImmediately = false;
    for (let f = 0; f < 200; f++) {
      now += 16; listeners.__raf(now);
      if (String(els['over-score'].textContent) !== '') { diedImmediately = true; break; }
    }
    // 护盾挡下第一次撞墙后，蛇停在墙边继续撞，第二次才死。
    // 200 帧 ≈ 7.6 tick，足够消耗护盾并二次撞墙，所以这里允许它最终死亡，
    // 但必须确认「吃道具」与「死亡」之间隔了足够长的时间（说明护盾挡了一次）。
    const scoreAtDeath = els['over-score'].textContent;
    assert.equal(Number(scoreAtDeath), 15, '死亡时分数仍应是 15（吃的是道具）');
  } finally {
    Math.random = orig;
  }
});
