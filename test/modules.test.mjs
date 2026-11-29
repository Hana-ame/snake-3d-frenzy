/**
 * test/modules.test.mjs
 * ----------------------------------------------------------------
 * 6 个模块补充单元测试（node:test，与现有 test/*.mjs 风格一致）。
 * 覆盖：audio / particle / screenfx / stats / tutorial / difficulty
 * 不依赖浏览器 API：需要 DOM 或 localStorage 的用例用 mock 或降级路径。
 * 运行：npm test
 * ----------------------------------------------------------------
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';

import CONFIG from '../src/config.js';

import { createAudio } from '../src/audio.js';
import { createParticles } from '../src/particle.js';
import { createScreenFx } from '../src/screenfx.js';
import { createStats } from '../src/stats.js';
import { shouldShowTutorial, markTutorialSeen, showTutorial, hideTutorial } from '../src/tutorial.js';
import { getDifficulty, getTickMs } from '../src/difficulty.js';

/* ============================ audio ============================ */

test('audio：node 无 AudioContext 时 play 静默降级不抛错', () => {
  const a = createAudio();
  assert.doesNotThrow(() => a.play('eat'));
  assert.doesNotThrow(() => a.play('box'));
  assert.equal(a.muted, false, '初始未静音');
});

test('audio：各种音效名都能调用且不抛错', () => {
  const a = createAudio();
  for (const name of ['eat', 'box', 'frenzy', 'death', 'powerup', 'ui']) {
    assert.doesNotThrow(() => a.play(name), `play('${name}') 不应抛错`);
  }
  // 未知音效名也应安全
  assert.doesNotThrow(() => a.play('unknown'));
});

test('audio：toggle 切换 muted，静音时 play 不抛错', () => {
  const a = createAudio();
  assert.equal(a.muted, false);
  const after = a.toggle();
  assert.equal(after, true, 'toggle 返回新状态');
  assert.equal(a.muted, true, 'toggle 后 muted=true');
  assert.doesNotThrow(() => a.play('eat'), '静音时 play 仍安全');
  a.toggle();
  assert.equal(a.muted, false, '再次 toggle 恢复');
});

/* =========================== particle =========================== */

test('particle：spawn 后粒子数增加（eat=16）', () => {
  const p = createParticles();
  assert.equal(p.count, 0);
  p.spawn(10, 10, 'eat');
  assert.equal(p.count, 16, 'eat 爆散 16 粒');
  p.spawn(0, 0, 'dust');
  assert.equal(p.count, 16 + 10, 'dust 再加 10 粒');
});

test('particle：update 推进后 life 减少，足够多次后被清理', () => {
  const p = createParticles();
  p.spawn(10, 10, 'eat');
  // eat 粒子最长寿命 0.8s；推进 1s 足以全部消亡
  p.update(1.0);
  assert.equal(p.count, 0, '1s 后粒子应全部清理');
});

test('particle：update 中途粒子寿命递减（未全部消亡前 count>0）', () => {
  const p = createParticles();
  p.spawn(10, 10, 'eat');
  p.update(0.05);
  assert.ok(p.count > 0, '短推进后仍有存活粒子');
});

test('particle：draw 使用 mock ctx 不抛错', () => {
  const p = createParticles();
  p.spawn(10, 10, 'eat');
  const calls = { arc: 0 };
  const ctx = {
    globalAlpha: 1,
    fillStyle: '',
    beginPath() {},
    arc() { calls.arc++; },
    fill() {},
  };
  assert.doesNotThrow(() => p.draw(ctx));
  assert.equal(calls.arc, p.count, '每个粒子绘制一个 arc');
});

/* =========================== screenfx =========================== */

test('screenfx：trigger slowmo 后（经 update）timeScale 变 0.35', () => {
  const fx = createScreenFx();
  assert.equal(fx.timeScale, 1);
  fx.trigger('slowmo');
  // trigger 仅设置 slowMs，timeScale 在下一次 update 时生效
  fx.update(0.01);
  assert.equal(fx.timeScale, 0.35, 'slowmo 触发后时间缩放 0.35');
});

test('screenfx：update 300ms 后 slowmo 恢复 1', () => {
  const fx = createScreenFx();
  fx.trigger('slowmo');
  fx.update(0.1);
  assert.equal(fx.timeScale, 0.35, '100ms 时仍在慢动作');
  const ts = fx.update(0.3);
  assert.equal(ts, 1, 'update 返回恢复后的 timeScale');
  assert.equal(fx.timeScale, 1, '300ms 后恢复 1');
});

test('screenfx：trigger flash 设置 flash 值与闪白颜色', () => {
  const fx = createScreenFx();
  assert.equal(fx.flash, 0);
  fx.trigger('flash');
  assert.ok(fx.flash > 0, 'flash 值应大于 0');
  assert.equal(fx.color, '#ffffff', '通用闪白');
});

test('screenfx：trigger death 产生震动与闪红，getShakeOffset 可用', () => {
  const fx = createScreenFx();
  fx.trigger('death');
  assert.ok(fx.shake > 0, '死亡触发震动');
  assert.equal(fx.color, '#ef4444', '死亡闪红');
  const off = fx.getShakeOffset();
  assert.ok(typeof off.x === 'number' && typeof off.y === 'number', '震动偏移为数值');
  // 震动随时间衰减
  fx.update(10);
  assert.equal(fx.shake, 0, '长时间后震动归零');
  assert.deepEqual(fx.getShakeOffset(), { x: 0, y: 0 }, '无震动时偏移为 0');
});

test('screenfx：apply 用 mock ctx 不抛错', () => {
  const fx = createScreenFx();
  fx.trigger('flash');
  const ctx = {
    save() {},
    restore() {},
    fillStyle: '',
    globalAlpha: 1,
    fillRect() {},
  };
  assert.doesNotThrow(() => fx.apply(ctx, 640, 480));
});

/* ============================ stats ============================ */

test('stats：record 更新 best，取最高分', () => {
  const s = createStats();
  assert.equal(s.best, 0);
  s.record({ score: 50 });
  assert.equal(s.best, 50, '50 分成为最高');
  s.record({ score: 30 });
  assert.equal(s.best, 50, '较低分不覆盖最高');
  s.record({ score: 80 });
  assert.equal(s.best, 80, '更高分更新最高');
});

test('stats：无 localStorage 时 save/load/record 不抛错', () => {
  const s = createStats();
  assert.doesNotThrow(() => s.record({ score: 10 }));
  assert.doesNotThrow(() => s.save());
  const r = s.load();
  assert.ok(r && typeof r.best === 'number' && Array.isArray(r.history), 'load 返回结构完整');
});

test('stats：record 推入历史且最多 10 条、含计分字段', () => {
  const s = createStats();
  for (let i = 1; i <= 15; i++) s.record({ score: i });
  assert.equal(s.history.length, 10, '历史上限 10 条');
  assert.equal(s.history[0].score, 15, '最新记录在首位');
  assert.equal(s.best, 15);
  assert.equal(typeof s.history[0].at, 'number', '记录含时间戳');
});

/* =========================== tutorial =========================== */

test('tutorial：无 localStorage 时 shouldShowTutorial 返回 true', () => {
  // node 环境 globalThis.localStorage 未定义 → 应安全返回 true
  assert.equal(shouldShowTutorial(), true);
  assert.doesNotThrow(() => markTutorialSeen(), '无 localStorage 时标记不抛错');
});

test('tutorial：mock localStorage 时 markTutorialSeen 后不再显示', () => {
  const store = new Map();
  const mockStorage = {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, String(v)),
    removeItem: (k) => store.delete(k),
  };
  const had = Object.prototype.hasOwnProperty.call(globalThis, 'localStorage');
  const orig = globalThis.localStorage;
  globalThis.localStorage = mockStorage;
  try {
    assert.equal(shouldShowTutorial(), true, '初始未看过 → true');
    markTutorialSeen();
    assert.equal(shouldShowTutorial(), false, '标记后不再显示');
    assert.equal(store.get(CONFIG.STORAGE_KEYS.TUTORIAL_SEEN), '1', '写入存储键');
  } finally {
    if (had) globalThis.localStorage = orig;
    else delete globalThis.localStorage;
  }
});

test('tutorial：showTutorial/hideTutorial 用 mock DOM 切换 hidden', () => {
  const el = { hidden: true };
  const doc = { getElementById: (id) => (id === 'overlay-tutorial' ? el : null) };
  const had = Object.prototype.hasOwnProperty.call(globalThis, 'document');
  const orig = globalThis.document;
  globalThis.document = doc;
  try {
    showTutorial();
    assert.equal(el.hidden, false, 'show 显示浮层');
    hideTutorial();
    assert.equal(el.hidden, true, 'hide 隐藏浮层');
  } finally {
    if (had) globalThis.document = orig;
    else delete globalThis.document;
  }
});

test('tutorial：无 DOM 时 showTutorial/hideTutorial 静默不抛错', () => {
  // node 无 document → 应安全 no-op
  assert.doesNotThrow(() => showTutorial());
  assert.doesNotThrow(() => hideTutorial());
});

/* ========================== difficulty ========================== */

test('difficulty：getDifficulty 边界值（0/负分/临界/封顶）', () => {
  const d = CONFIG.DIFFICULTY;
  assert.equal(getDifficulty(0), 1, '0 分为 1 级');
  assert.equal(getDifficulty(-100), 1, '负分钳制为 1 级');
  assert.equal(getDifficulty(d.SCORE_PER_LEVEL - 1), 1, '临界下界仍为 1 级');
  assert.equal(getDifficulty(d.SCORE_PER_LEVEL), 2, '达到每级分数升 1 级');
  assert.equal(getDifficulty(d.SCORE_PER_LEVEL * 2 - 1), 2, '2 级区间下界');
  assert.equal(getDifficulty(d.SCORE_PER_LEVEL * 2), 3, '2 倍分数为 3 级');
  assert.equal(getDifficulty(d.SCORE_PER_LEVEL * (d.MAX_LEVEL - 1)), d.MAX_LEVEL, '最高级边界');
  assert.equal(getDifficulty(1e9), d.MAX_LEVEL, '极高分数封顶 MAX_LEVEL');
});

test('difficulty：getDifficulty 单调不降且上限封顶', () => {
  const d = CONFIG.DIFFICULTY;
  let prev = 0;
  for (let score = 0; score <= 2000; score += 10) {
    const lv = getDifficulty(score);
    assert.ok(lv >= prev, `score=${score} 难度不应下降`);
    assert.ok(lv >= 1 && lv <= d.MAX_LEVEL, '难度在 1..MAX_LEVEL');
    prev = lv;
  }
});

test('difficulty：getTickMs 与 getDifficulty 联动、下限 MIN_TICK', () => {
  const d = CONFIG.DIFFICULTY;
  // 等级 1 对应 BASE_TICK
  assert.equal(getTickMs(0), CONFIG.BASE_TICK);
  // 每级递减 TICK_STEP（受 MIN_TICK 下限约束）
  const expected = Math.max(
    CONFIG.MIN_TICK,
    CONFIG.BASE_TICK - (getDifficulty(500) - 1) * d.TICK_STEP,
  );
  assert.equal(getTickMs(500), expected);
  // 极高分数封顶到 MAX_LEVEL 对应间隔（受 MIN_TICK 下限钳制）
  const capped = Math.max(
    CONFIG.MIN_TICK,
    CONFIG.BASE_TICK - (CONFIG.DIFFICULTY.MAX_LEVEL - 1) * d.TICK_STEP,
  );
  assert.equal(getTickMs(1e9), capped);
});
