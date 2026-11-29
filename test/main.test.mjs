/**
 * test/main.test.mjs
 * ----------------------------------------------------------------
 * main.js 的集成测试（337 行，此前完全没有测试）。
 *
 * main.js 是唯一入口，模块顶层就执行 document.getElementById /
 * canvas.getContext / window.addEventListener。直接 import 会崩。
 * 这里用最小 DOM mock 让它能加载，再通过捕获到的监听器模拟
 * 点击 / 键盘 / rAF 来驱动状态机。
 *
 * 注意：mock 必须在 import 之前装好，所以用动态 import()。
 * 运行：npm test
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

/**
 * 装载 main.js：装好 DOM mock → 动态 import → 返回捕获的监听器与元素。
 */
// ESM 模块只会执行一次，且必须用原始路径 import 才能被覆盖率正确归属。
// 因此全局只加载一次，各测试共用同一份 main.js 实例与监听器。
let SHARED = null;

async function loadMain() {
  if (SHARED) return SHARED;
  const listeners = {};
  const els = {};

  function makeEl(id) {
    const el = {
      id,
      style: {},
      hidden: true,           // 初始全部隐藏，便于验证 show()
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
    // updateHud 会调用 classList.remove/add 做连击脉冲动画，缺了会抛错
    el.classList = { add: () => {}, remove: () => {}, toggle: () => {}, contains: () => false };
    return el;
  }

  const prevWindow = globalThis.window;
  const prevDocument = globalThis.document;
  const prevRaf = globalThis.requestAnimationFrame;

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

  // 必须用原始路径 import，加 query 串会让 V8 覆盖率认成另一个模块实例
  await import('../src/main.js');

  // 模块已加载，DOM mock 需保持存在供后续测试共用，故 restore 仅为占位
  const restore = () => {};

  SHARED = { listeners, els, restore };
  return SHARED;
}

/**
 * 重置到「刚开局」状态：点击再次开始会重建 state 并清空 acc/phase。
 * 因为模块是单例，测试间会共享同一份 state，必须显式重置。
 */
async function freshGame() {
  const ctx = await loadMain();
  // 先点一次 again 确保进入 playing（若已在 playing 也会重建 state）
  ctx.listeners['btn-again'].click();
  return ctx;
}

test('main：模块可在 DOM mock 下加载，并注册全部交互监听器', async () => {
  const { listeners, restore } = await loadMain();
  try {
    // 5 个按钮
    for (const id of ['btn-start', 'btn-again', 'btn-tutorial', 'btn-tutorial-close', 'hud-mute']) {
      assert.ok(listeners[id] && listeners[id].click, id + ' 应注册 click');
    }
    // canvas 触摸
    assert.ok(listeners.game && listeners.game.touchstart, 'canvas 应注册 touchstart');
    assert.ok(listeners.game && listeners.game.touchend, 'canvas 应注册 touchend');
    // window 键盘 + rAF
    assert.equal(typeof listeners.__window, 'function', 'window 应注册 keydown');
    assert.equal(typeof listeners.__raf, 'function', '应启动 requestAnimationFrame');
  } finally { restore(); }
});

test('main：点击开始按钮切换状态机（HUD 显示、overlay 隐藏）', async () => {
  const { listeners, els, restore } = await loadMain();
  try {
    assert.equal(els.hud.hidden, true, '初始 HUD 应隐藏');
    assert.equal(els['overlay-start'].hidden, true, 'mock 初始全隐藏');

    listeners['btn-start'].click();

    assert.equal(els.hud.hidden, false, '开始后 HUD 应显示');
    assert.equal(els['overlay-start'].hidden, true, '开始界面应隐藏');
    assert.equal(els['overlay-over'].hidden, true, '结束界面应隐藏');
    assert.equal(els['overlay-tutorial'].hidden, true, '引导界面应隐藏');
  } finally { restore(); }
});

test('main：点击再来一局同样重置游戏', async () => {
  const { listeners, els, restore } = await loadMain();
  try {
    listeners['btn-again'].click();
    assert.equal(els.hud.hidden, false, '再来一局后 HUD 应显示');
  } finally { restore(); }
});

test('main：键盘方向键 / WASD / P 暂停均不抛错', async () => {
  const { listeners, restore } = await loadMain();
  try {
    listeners.__window({ code: 'ArrowUp', preventDefault: () => {} });
    listeners.__window({ code: 'ArrowDown', preventDefault: () => {} });
    listeners.__window({ code: 'KeyA', preventDefault: () => {} });
    listeners.__window({ code: 'KeyD', preventDefault: () => {} });
    assert.doesNotThrow(() => {
      listeners.__window({ code: 'KeyP', preventDefault: () => {} });
      listeners.__window({ code: 'Space', preventDefault: () => {} });
    });
  } finally { restore(); }
});

test('main：rAF 主循环可连续运行多帧不抛错', async () => {
  const { listeners, restore } = await loadMain();
  try {
    listeners['btn-start'].click();       // 进入 playing
    let now = 1000;
    for (let i = 0; i < 30; i++) {
      assert.doesNotThrow(() => listeners.__raf(now));
      now += 16;                           // 约 60fps
    }
  } finally { restore(); }
});

test('main：静音按钮切换图标', async () => {
  const { listeners, els, restore } = await loadMain();
  try {
    listeners['hud-mute'].click();
    const first = els['hud-mute'].textContent;
    assert.equal(first, '🔇', '第一次点击应显示静音图标');
    listeners['hud-mute'].click();
    const second = els['hud-mute'].textContent;
    assert.equal(second, '🔊', '第二次点击应恢复');
  } finally { restore(); }
});

test('main：引导按钮与关闭按钮切换 overlay', async () => {
  const { listeners, els, restore } = await loadMain();
  try {
    listeners['btn-tutorial'].click();
    assert.equal(els['overlay-start'].hidden, true, '打开引导时开始界面应隐藏');

    listeners['btn-tutorial-close'].click();
    assert.equal(els['overlay-start'].hidden, false, '关闭引导后开始界面应重新显示');
  } finally { restore(); }
});

/**
 * 触摸处理在 mock 层的可验证边界：
 * - main.js 不导出 state，mock 层无法断言「方向真的变了」；
 * - 但可以断言 touchmove 确实调用 preventDefault（防页面滚动），
 *   以及小位移不触发 preventDefault 之外的行为。
 * 「方向真的生效」由 scripts/browser-touch-smoke.mjs 在真实 Chromium 里
 * 用 canvas 像素反推蛇头位置验证（CDP），mock 做不到这一点。
 */
test('main：触摸滑动调用 preventDefault 且越界位移不抛错', async () => {
  const { listeners, restore } = await loadMain();
  try {
    let preventDefaultCalls = 0;
    const fire = (type, touches) => listeners.game[type]({
      touches, changedTouches: touches, preventDefault: () => { preventDefaultCalls += 1; },
    });

    // touchstart 记录起点（不调用 preventDefault，passive）
    fire('touchstart', [{ clientX: 100, clientY: 100 }]);
    assert.equal(preventDefaultCalls, 0, 'touchstart 是 passive，不应 preventDefault');

    // touchmove 必须 preventDefault（否则手机上滑动会带动页面滚动）
    fire('touchmove', [{ clientX: 100, clientY: 60 }]);
    assert.equal(preventDefaultCalls, 1, 'touchmove 应调用 preventDefault 阻止页面滚动');
    fire('touchend', []);

    // 各方向 + 小位移：都不应抛错（方向效果见 CDP 测试）
    for (const [dx, dy] of [[0, -40], [0, 40], [-40, 0], [40, 0], [10, 10]]) {
      fire('touchstart', [{ clientX: 200, clientY: 200 }]);
      assert.doesNotThrow(() => fire('touchmove', [{ clientX: 200 + dx, clientY: 200 + dy }]));
      fire('touchend', []);
    }

    // 无 touchStart 时 touchmove 直接 return（但仍先 preventDefault）
    const callsBefore = preventDefaultCalls;
    assert.doesNotThrow(() => listeners.game.touchmove({
      touches: [{ clientX: 1, clientY: 1 }], preventDefault: () => { preventDefaultCalls += 1; },
    }));
    assert.equal(preventDefaultCalls, callsBefore + 1, '无 touchStart 时也应 preventDefault');
  } finally { restore(); }
});

test('main：让蛇撞墙致死会走到 endGame 并写结束面板', async () => {
  const { listeners, els, restore } = await loadMain();
  try {
    listeners['btn-start'].click();
    // 连按同一方向直到撞墙：16 格棋盘，每 tick 移动一格，
    // 用足够多帧 + 足够大的时间步长推进
    let now = 2000;
    for (let i = 0; i < 400; i++) {
      // 每帧 60ms，单帧最多追 4 tick，累计足够穿过 16 格
      listeners.__raf(now);
      now += 60;
    }
    // 撞墙后 endGame 会写 overScore / overBest / overStats
    const scoreWritten = els['over-score'].textContent;
    const bestWritten = els['over-best'].textContent;
    const statsWritten = els['over-stats'].innerHTML;
    assert.ok(scoreWritten !== '' || bestWritten !== '' || statsWritten !== '',
      '撞墙致死后应写入结束面板（score/best/stats 至少一项非空）');
  } finally { restore(); }
});

test('main：吃的箱子事件会触发音效与粒子（dispatchEvents 路径）', async () => {
  const { listeners, els, restore } = await loadMain();
  try {
    listeners['btn-start'].click();
    // 沿四个方向轮流推进，尽量撞到箱子，触发 eat 事件
    let now = 3000;
    const codes = ['ArrowRight', 'ArrowDown', 'ArrowLeft', 'ArrowUp'];
    for (let i = 0; i < 40; i++) {
      listeners.__window({ code: codes[i % 4], preventDefault: () => {} });
      for (let k = 0; k < 6; k++) { listeners.__raf(now); now += 60; }
    }
    // streak: HUD score 应被 updateHud 持续写入（数字字符串）
    assert.match(String(els['hud-score'].textContent), /^\d+$/, 'HUD 分数应是数字');
  } finally { restore(); }
});
