/**
 * src/main.js
 * ----------------------------------------------------------------
 * 唯一入口：组装 config/engine/iso/render/audio/particle/screenfx/powerup/stats。
 *
 * 职责：
 *   - canvas 尺寸自适应（DPR 处理，由 renderer 完成）
 *   - requestAnimationFrame 主循环（固定 tick + 蛇头插值）
 *   - 键盘（方向键 + WASD）与触摸滑动控制、暂停（P/Space）
 *   - 状态机：start → playing → dead（对应 overlay-start/overlay-tutorial/overlay-over）
 *   - HUD 更新（hud-score/hud-best/hud-chain/hud-frenzy/hud-frenzy-bar，scaleX 倒计时）
 *   - 音效/粒子/屏幕特效/道具/统计接线
 * ----------------------------------------------------------------
 */

import CONFIG from './config.js';
import { createGame, step, setDir, isCollision } from './engine.js';
import { gridToScreen } from './iso.js';
import { createRenderer } from './render.js';
import { createAudio } from './audio.js';
import { createParticles } from './particle.js';
import { createScreenFx } from './screenfx.js';
import { createPowerups } from './powerup.js';
import { createStats } from './stats.js';
import { shouldShowTutorial, markTutorialSeen, showTutorial, hideTutorial } from './tutorial.js';

/* ---------------- DOM 引用（id 与 index.html 严格一致） ---------------- */
const $ = (id) => document.getElementById(id);

const canvas = $('game');
const hud = $('hud');
const hudScore = $('hud-score');
const hudBest = $('hud-best');
const hudChain = $('hud-chain');
const hudFrenzy = $('hud-frenzy');
const hudFrenzyBar = $('hud-frenzy-bar');
const overlayStart = $('overlay-start');
const overlayTutorial = $('overlay-tutorial');
const overlayOver = $('overlay-over');
const overScore = $('over-score');
const overBest = $('over-best');
const overStats = $('over-stats');

/* ---------------- 系统装配 ---------------- */
const renderer = createRenderer(canvas, CONFIG);
const audio = createAudio();
const particles = createParticles();
// 粒子系统交给渲染器，使其在 shake 的 ctx.save/restore 范围内绘制（方案 B）
renderer.setParticles(particles);
const screenfx = createScreenFx();
const powerups = createPowerups(CONFIG);
const stats = createStats();
stats.load();

/* ---------------- 运行时状态 ---------------- */
let state = null;      // 当前游戏状态（引擎）
let prevState = null;  // 上一 tick 状态（用于插值）
let renderState = null; // 插值后交给渲染器的状态
let phase = 'start';   // start | playing | dead
let paused = false;
let gameNow = 0;       // 游戏内时钟（ms，驱动 FRENZY/道具时限）
let acc = 0;           // tick 累加器
let lastChain = 0;
let lastAnim = 0;
let animMs = 0;
let raf = 0;

/* ---------------- 工具 ---------------- */
const show = (el) => {
  el.hidden = false;
};
const hide = (el) => {
  el.hidden = true;
};

/** 网格坐标 → 屏幕像素（与 renderer 的 origin 计算保持一致） */
function cellToScreen(cell) {
  const W = canvas.clientWidth || window.innerWidth;
  const H = canvas.clientHeight || window.innerHeight;
  const c = gridToScreen(CONFIG.GRID / 2, CONFIG.GRID / 2, CONFIG);
  const ox = W / 2 - c.sx;
  const oy = H / 2 - c.sy;
  const p = gridToScreen(cell.x + 0.5, cell.y + 0.5, CONFIG);
  return { x: ox + p.sx, y: oy + p.sy };
}

/** 线性插值蛇身，制造平滑移动 */
function interpState(prev, cur, t) {
  if (!prev || prev === cur || !cur.alive) return cur;
  const snake = cur.snake.map((seg, i) => {
    const p = prev.snake[i] || seg;
    return { x: p.x + (seg.x - p.x) * t, y: p.y + (seg.y - p.y) * t };
  });
  return { ...cur, snake };
}

/* ---------------- 事件分发（音效/粒子/屏幕特效） ---------------- */
function dispatchEvents(s) {
  const head = s.snake[0];
  for (const ev of s.events) {
    if (ev === 'eat') {
      const p = cellToScreen(head);
      audio.play('box');
      particles.spawn(p.x, p.y, 'eat');
      if (s.chain >= 2) audio.play('eat'); // 连击升级音
    } else if (ev === 'frenzy') {
      const p = cellToScreen(head);
      audio.play('frenzy');
      screenfx.trigger('flash');
      particles.spawn(p.x, p.y, 'frenzy');
    } else if (ev === 'over') {
      const p = cellToScreen(head);
      audio.play('death');
      screenfx.trigger('death');
      particles.spawn(p.x, p.y, 'dust');
    } else if (ev === 'powerup:BOMB' || ev === 'powerup:SPEED' || ev === 'powerup:SHIELD' || ev === 'powerup:ICE') {
      const p = cellToScreen(head);
      audio.play('powerup');
      particles.spawn(p.x, p.y, 'eat');
      if (ev === 'powerup:BOMB') screenfx.trigger('bomb');
    } else if (ev === 'shield-hit') {
      const p = cellToScreen(head);
      audio.play('ui');
      screenfx.trigger('shake');
      particles.spawn(p.x, p.y, 'dust');
    }
  }
  return { ...s, events: [] };
}

/* ---------------- HUD ---------------- */
function updateHud(nowMs = state.now) {
  hudScore.textContent = String(state.score);
  hudBest.textContent = String(stats.best);
  hudChain.textContent = String(state.chain);

  if (state.chain !== lastChain) {
    if (state.chain > 0) {
      hudChain.classList.remove('pulse');
      void hudChain.offsetWidth; // 重启动画
      hudChain.classList.add('pulse');
    }
    lastChain = state.chain;
  }

  const frenzyActive = state.frenzyUntil > nowMs;
  hudFrenzy.hidden = !frenzyActive;
  if (frenzyActive) {
    const remain = Math.max(0, state.frenzyUntil - nowMs);
    const frac = Math.min(1, remain / CONFIG.FRENZY.DURATION);
    hudFrenzyBar.style.transform = `scaleX(${frac})`;
  }
}

/* ---------------- 状态机：start → playing → dead ---------------- */
function startGame() {
  state = createGame(CONFIG);
  prevState = state;
  renderState = state;
  gameNow = 0;
  acc = 0;
  lastChain = 0;
  paused = false;
  phase = 'playing';
  hide(overlayStart);
  hide(overlayOver);
  hide(overlayTutorial);
  hud.hidden = false;
  stats.load();
  renderer.resize();
  updateHud();
  audio.play('ui');
}

function endGame() {
  phase = 'dead';
  stats.record(state);
  stats.save();
  overScore.textContent = String(state.score);
  overBest.textContent = `最高分：${stats.best}`;
  overStats.innerHTML = [
    `吃箱 ${state.stats.eaten}`,
    `最大连击 ${state.stats.maxChain}`,
    `狂暴次数 ${state.stats.frenzyCount}`,
    `存活 ${(state.stats.survivalTime / 1000).toFixed(1)}s`,
  ]
    .map((v) => `<span>${v}</span>`)
    .join('');
  setTimeout(() => {
    if (phase === 'dead') show(overlayOver);
  }, 700);
}

/* ---------------- 主循环（固定 tick + 插值 + 慢动作） ---------------- */
function loop(now) {
  raf = requestAnimationFrame(loop);
  const dt = Math.min(50, now - lastAnim);
  lastAnim = now;

  const ts = screenfx.update(dt / 1000);
  animMs += dt * ts; // 渲染动画相位也随 slowmo 缩放

  if (phase === 'playing' && !paused) {
    acc += dt * ts; // slowmo 时间缩放
    let guard = 0;
    while (acc >= state.tickMs && state.alive && guard < 4) {
      acc -= state.tickMs;
      prevState = state;
      gameNow += state.tickMs;
      state = step(state, { now: gameNow });
      state = powerups.maybeSpawn(state); // 道具掉落
      state = dispatchEvents(state);
      guard += 1;
      if (!state.alive) {
        endGame();
        break;
      }
    }

    const t = state.alive ? Math.min(1, acc / state.tickMs) : 0;
    renderState = state.alive ? interpState(prevState, state, t) : state;
  } else {
    renderState = state;
  }

  // 同步屏幕特效到渲染器（震动/闪白由 renderer 绘制）
  renderer.setFx({
    shake: screenfx.shake,
    flash: screenfx.flash,
    flashColor: screenfx.color,
    timeScale: ts,
  });

  renderer.draw(renderState, animMs);
  particles.update((dt * ts) / 1000); // 粒子也随 slowmo 缩放（绘制由 renderer 内部完成）
  if (phase === 'playing') updateHud(gameNow + acc);
}

/* ---------------- 键盘（方向键 + WASD，P/Space 暂停） ---------------- */
const KEYMAP = {
  ArrowUp: 'up',
  KeyW: 'up',
  ArrowDown: 'down',
  KeyS: 'down',
  ArrowLeft: 'left',
  KeyA: 'left',
  ArrowRight: 'right',
  KeyD: 'right',
};

window.addEventListener('keydown', (e) => {
  if (KEYMAP[e.code]) {
    e.preventDefault();
    if (phase === 'playing' && !paused) state = setDir(state, KEYMAP[e.code]);
  } else if (e.code === 'Space' || e.code === 'KeyP') {
    e.preventDefault();
    if (phase === 'playing') {
      paused = !paused;
      audio.play('ui');
    }
  }
});

/* ---------------- 触摸滑动控制 ---------------- */
let touchStart = null;
canvas.addEventListener(
  'touchstart',
  (e) => {
    touchStart = { x: e.touches[0].clientX, y: e.touches[0].clientY };
  },
  { passive: true },
);
canvas.addEventListener(
  'touchmove',
  (e) => {
    e.preventDefault();
    if (!touchStart) return;
    const dx = e.touches[0].clientX - touchStart.x;
    const dy = e.touches[0].clientY - touchStart.y;
    if (Math.abs(dx) < 24 && Math.abs(dy) < 24) return;
    const dir =
      Math.abs(dx) > Math.abs(dy)
        ? dx > 0
          ? 'right'
          : 'left'
        : dy > 0
          ? 'down'
          : 'up';
    if (phase === 'playing' && !paused) state = setDir(state, dir);
    touchStart = { x: e.touches[0].clientX, y: e.touches[0].clientY };
  },
  { passive: false },
);
canvas.addEventListener('touchend', () => {
  touchStart = null;
});

/* ---------------- 按钮绑定 ---------------- */
$('btn-start').addEventListener('click', () => {
  startGame();
});
$('btn-again').addEventListener('click', () => {
  startGame();
});
$('btn-tutorial').addEventListener('click', () => {
  audio.play('ui');
  hide(overlayStart);
  showTutorial();
});
$('btn-tutorial-close').addEventListener('click', () => {
  audio.play('ui');
  hideTutorial();
  markTutorialSeen();
  show(overlayStart);
});

/* 静音开关（HUD 右上角） */
$('hud-mute').addEventListener('click', () => {
  const m = audio.toggle();
  $('hud-mute').textContent = m ? '🔇' : '🔊';
});

/* ---------------- 启动（开始界面背后展示棋盘） ---------------- */
state = createGame(CONFIG);
prevState = state;
renderState = state;
renderer.setFx({ shake: 0, flash: 0, flashColor: '#ffffff' });
renderer.resize();
updateHud();
lastAnim = performance.now();
raf = requestAnimationFrame(loop);

/* 首次进入自动展示操作说明（设计模块 ⑫ tutorial.js） */
if (shouldShowTutorial()) {
  showTutorial();
}
