/**
 * test/render.test.mjs
 * ----------------------------------------------------------------
 * render.js 单元测试（274 行，此前完全没有测试）。
 * 用 mock 2D context 验证绘制调用，不需要真实 Canvas。
 * 运行：npm test
 * ----------------------------------------------------------------
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';

import CONFIG from '../src/config.js';
import { createGame } from '../src/engine.js';
import { createRenderer } from '../src/render.js';

// render.js 在模块加载/创建时会读 window.devicePixelRatio 并注册 resize 监听，
// 这里在文件顶层构造最小 window mock，测完恢复。
const prevWindow = globalThis.window;
function makeCtx() {
  const ops = [];
  const rec = (name) => (...args) => ops.push({ op: name, args });
  return {
    ops,
    canvas: { width: 800, height: 600 },
    set fillStyle(v) { ops.push({ op: 'fillStyle', v }); }, get fillStyle() { return ''; },
    set strokeStyle(v) { ops.push({ op: 'strokeStyle', v }); }, get strokeStyle() { return ''; },
    set lineWidth(v) { ops.push({ op: 'lineWidth', v }); }, get lineWidth() { return 0; },
    set globalAlpha(v) { ops.push({ op: 'globalAlpha', v }); }, get globalAlpha() { return 1; },
    set font(v) { ops.push({ op: 'font', v }); }, get font() { return ''; },
    set textAlign(v) {}, get textAlign() { return ''; },
    set textBaseline(v) {}, get textBaseline() { return ''; },
    set shadowBlur(v) {}, get shadowBlur() { return 0; },
    set shadowColor(v) {}, get shadowColor() { return ''; },
    beginPath: rec('beginPath'), closePath: rec('closePath'),
    fill: rec('fill'), stroke: rec('stroke'),
    moveTo: rec('moveTo'), lineTo: rec('lineTo'),
    arc: rec('arc'), ellipse: rec('ellipse'),
    rect: rec('rect'), clearRect: rec('clearRect'), fillRect: rec('fillRect'),
    save: rec('save'), restore: rec('restore'),
    translate: rec('translate'), scale: rec('scale'), rotate: rec('rotate'),
    setTransform: rec('setTransform'),
    createLinearGradient: () => ({ addColorStop: () => {} }),
    createRadialGradient: () => ({ addColorStop: () => {} }),
    fillText: rec('fillText'),
    measureText: () => ({ width: 10 }),
  };
}

function makeCanvas(ctx) {
  return {
    width: 800, height: 600, clientWidth: 800, clientHeight: 600,
    getContext: () => ctx,
    getBoundingClientRect: () => ({ width: 800, height: 600, left: 0, top: 0 }),
  };
}

function withWindow(fn) {
  globalThis.window = {
    devicePixelRatio: 2,
    addEventListener: () => {},
    removeEventListener: () => {},
    innerWidth: 800,
    innerHeight: 600,
  };
  try { return fn(); }
  finally { if (prevWindow === undefined) delete globalThis.window; else globalThis.window = prevWindow; }
}

test('render：createRenderer 返回 canvas/draw/resize/setState/setParticles/setFx', () => {
  withWindow(() => {
    const ctx = makeCtx();
    const r = createRenderer(makeCanvas(ctx), CONFIG);
    const keys = Object.keys(r);
    for (const k of ['draw', 'resize', 'setState', 'setParticles', 'setFx']) {
      assert.ok(keys.includes(k), '应导出 ' + k);
    }
  });
});

test('render：resize 按 devicePixelRatio 设置变换（dpr 上限 2）', () => {
  withWindow(() => {
    const ctx = makeCtx();
    const r = createRenderer(makeCanvas(ctx), CONFIG);
    const before = ctx.ops.length;
    r.resize();
    const ops = ctx.ops.slice(before);
    assert.ok(ops.some((o) => o.op === 'setTransform'), '应调用 setTransform 做 DPR 缩放');
    // devicePixelRatio 被 mock 为 2
    const st = ops.find((o) => o.op === 'setTransform');
    assert.equal(st.args[0], 2, 'scaleX 应为 dpr=2');
    assert.equal(st.args[3], 2, 'scaleY 应为 dpr=2');
  });
});

test('render：draw 绘制完整一帧（清屏 + 网格菱形 + 箱子 + 蛇）', () => {
  withWindow(() => {
    const ctx = makeCtx();
    const r = createRenderer(makeCanvas(ctx), CONFIG);
    const g = createGame(CONFIG);
    const before = ctx.ops.length;
    r.draw(g, 0);
    const ops = ctx.ops.slice(before);
    const count = (name) => ops.filter((o) => o.op === name).length;
    assert.ok(count('clearRect') >= 1, '应清屏');
    assert.ok(count('beginPath') > 100, '应有大量路径（网格+箱子+蛇）');
    assert.ok(count('moveTo') > 100 && count('lineTo') > 300, '菱形需要 moveTo/lineTo');
    assert.ok(count('fill') > 100, '应有大量填充');
    assert.ok(count('save') >= 1 && count('restore') >= 1, '应有 save/restore 配对');
  });
});

test('render：setFx 后 draw 产生震屏 translate', () => {
  withWindow(() => {
    const ctx = makeCtx();
    const r = createRenderer(makeCanvas(ctx), CONFIG);
    const g = createGame(CONFIG);
    r.setFx({ shake: 10, flash: 0.5, flashColor: '#ef4444', timeScale: 0.35 });
    const before = ctx.ops.length;
    r.draw(g, 0);
    const ops = ctx.ops.slice(before);
    assert.ok(ops.some((o) => o.op === 'translate'), '震屏应产生 translate 变换');
  });
});

test('render：setParticles 后 draw 会委托粒子 draw 一次', () => {
  withWindow(() => {
    const ctx = makeCtx();
    const r = createRenderer(makeCanvas(ctx), CONFIG);
    const g = createGame(CONFIG);
    let calls = 0;
    r.setParticles({ draw: () => { calls += 1; } });
    r.draw(g, 0);
    assert.equal(calls, 1, '粒子 draw 应被调用一次');
  });
});

test('render：未设置粒子 / 死亡状态下 draw 均不抛错', () => {
  withWindow(() => {
    const ctx = makeCtx();
    const r = createRenderer(makeCanvas(ctx), CONFIG);
    const g = createGame(CONFIG);
    assert.doesNotThrow(() => r.draw(g, 0), '无粒子时不应抛错');
    const dead = { ...g, alive: false };
    assert.doesNotThrow(() => r.draw(dead, 0), '死亡状态不应抛错');
  });
});

test('render：setState 更新内部状态后被 draw 使用', () => {
  withWindow(() => {
    const ctx = makeCtx();
    const r = createRenderer(makeCanvas(ctx), CONFIG);
    const g = createGame(CONFIG);
    const moved = { ...g, score: 999 };
    r.setState(moved);
    assert.equal(r.getState().score, 999, 'setState 应更新内部状态');
    assert.doesNotThrow(() => r.draw());
  });
});

test('render：FRENZY 状态触发颜色插值（lerpColor 路径）', () => {
  withWindow(() => {
    const ctx = makeCtx();
    const r = createRenderer(makeCanvas(ctx), CONFIG);
    const g = createGame(CONFIG);
    const frenzied = { ...g, frenzyUntil: g.now + 5000 };
    const before = ctx.ops.length;
    r.draw(frenzied, 30);
    const ops = ctx.ops.slice(before);
    const rgbFills = ops.filter((o) => o.op === 'fillStyle' && typeof o.v === 'string' && /^rgb\(/.test(o.v));
    assert.ok(rgbFills.length > 0, '狂暴态应产生 rgb() 插值颜色');
  });
});

test('render：场上有道具时绘制光晕（arc + 44 透明度）', () => {
  withWindow(() => {
    const ctx = makeCtx();
    const r = createRenderer(makeCanvas(ctx), CONFIG);
    const g = createGame(CONFIG);
    const withPw = { ...g, fieldPowerups: [{ x: 3, y: 4, type: 'SPEED', until: g.now + 5000 }] };
    const before = ctx.ops.length;
    r.draw(withPw, 0);
    const ops = ctx.ops.slice(before);
    assert.ok(ops.some((o) => o.op === 'arc'), '应画道具光晕');
    assert.ok(ops.some((o) => o.op === 'fillStyle' && typeof o.v === 'string' && /44$/.test(o.v)), '光晕应带 44 后缀');
  });
});

test('render：timeScale < 1 时绘制红色晕影（径向渐变）', () => {
  withWindow(() => {
    const ctx = makeCtx();
    const r = createRenderer(makeCanvas(ctx), CONFIG);
    const g = createGame(CONFIG);
    r.setFx({ shake: 0, flash: 0, flashColor: '#ffffff', timeScale: 0.35 });
    const before = ctx.ops.length;
    r.draw(g, 0);
    const ops = ctx.ops.slice(before);
    assert.ok(ops.some((o) => o.op === 'fillStyle' && o.v && typeof o.v === 'object'), '慢动作应有渐变晕影');
  });
});
