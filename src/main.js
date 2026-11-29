// main.js — Snake game entry point
// Orchestrates DOM, input (keyboard + touch + virtual buttons), rendering,
// the requestAnimationFrame loop, three overlays, localStorage high score,
// and audio. Game logic lives in engine.js, sound in audio.js.

import { setDir } from './engine.js';
import { initAudio, playEat, playFrenzy, playOver } from './audio.js';

// ---------------------------------------------------------------------------
// DOM refs
// ---------------------------------------------------------------------------
const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const overlayStart = document.getElementById('overlay-start');
const overlayPause = document.getElementById('overlay-pause');
const overlayOver = document.getElementById('overlay-over');
const scoreEl = document.getElementById('score');
const bestEl = document.getElementById('best');
const finalScoreEl = document.getElementById('final-score');

// ---------------------------------------------------------------------------
// Constants / config
// ---------------------------------------------------------------------------
const COLS = 20;
const ROWS = 20;
const CELL = canvas.width / COLS;
const STEP_MS = 120; // base tick per move

// ---------------------------------------------------------------------------
// High score (localStorage)
// ---------------------------------------------------------------------------
const BEST_KEY = 'snake-best';
function loadBest() {
  try {
    return parseInt(localStorage.getItem(BEST_KEY), 10) || 0;
  } catch (e) {
    return 0;
  }
}
function saveBest(score) {
  try {
    localStorage.setItem(BEST_KEY, String(score));
  } catch (e) {
    /* storage unavailable */
  }
}

// ---------------------------------------------------------------------------
// Game state object (passed to engine's setDir)
// ---------------------------------------------------------------------------
const g = {
  cols: COLS,
  rows: ROWS,
  snake: [],
  dir: { x: 1, y: 0 },
  nextDir: { x: 1, y: 0 },
  food: { x: 0, y: 0 },
  score: 0,
  best: loadBest(),
  running: false,
  paused: false,
  over: false,
  frenzy: false,
  started: false,
};

// ---------------------------------------------------------------------------
// Audio helpers
// ---------------------------------------------------------------------------
let audioReady = false;
function ensureAudio() {
  if (audioReady) return;
  initAudio();
  audioReady = true;
}

// ---------------------------------------------------------------------------
// Rendering
// ---------------------------------------------------------------------------
function draw() {
  ctx.clearRect(0, 0, canvas.width, canvas.height);

  // board
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // food
  ctx.fillStyle = g.frenzy ? '#f43f5e' : '#22c55e';
  ctx.fillRect(
    g.food.x * CELL + 2,
    g.food.y * CELL + 2,
    CELL - 4,
    CELL - 4
  );

  // snake
  g.snake.forEach((seg, i) => {
    const head = i === 0;
    ctx.fillStyle = head ? '#38bdf8' : '#0284c7';
    ctx.fillRect(seg.x * CELL + 1, seg.y * CELL + 1, CELL - 2, CELL - 2);
  });
}

// ---------------------------------------------------------------------------
// Game flow (uses engine module + audio module)
// ---------------------------------------------------------------------------
function resetGame() {
  g.snake = [
    { x: Math.floor(COLS / 2), y: Math.floor(ROWS / 2) },
    { x: Math.floor(COLS / 2) - 1, y: Math.floor(ROWS / 2) },
    { x: Math.floor(COLS / 2) - 2, y: Math.floor(ROWS / 2) },
  ];
  g.dir = { x: 1, y: 0 };
  g.nextDir = { x: 1, y: 0 };
  g.score = 0;
  g.frenzy = false;
  g.over = false;
  g.paused = false;
  placeFood();
  updateHud();
}

function placeFood() {
  let fx, fy;
  do {
    fx = Math.floor(Math.random() * COLS);
    fy = Math.floor(Math.random() * ROWS);
  } while (g.snake.some((s) => s.x === fx && s.y === fy));
  g.food = { x: fx, y: fy };
}

function updateHud() {
  if (scoreEl) scoreEl.textContent = String(g.score);
  if (bestEl) bestEl.textContent = String(g.best);
}

function setDirSafe(d) {
  // ignore reverse / same direction
  if (d.x === -g.dir.x && d.y === -g.dir.y) return;
  if (d.x === g.dir.x && d.y === g.dir.y) return;
  setDir(g, d); // engine applies the pending direction
}

// one engine tick: called on a fixed schedule inside the rAF loop
let lastStep = 0;
function tick(now) {
  if (now - lastStep < STEP_MS) return;
  lastStep = now;

  // advance direction
  g.dir = g.nextDir;

  // compute new head
  const head = g.snake[0];
  const nx = head.x + g.dir.x;
  const ny = head.y + g.dir.y;

  // wall / self collision
  const hitWall = nx < 0 || ny < 0 || nx >= COLS || ny >= ROWS;
  const hitSelf = g.snake.some((s, i) => {
    if (i === 0) return false; // tail will move unless growing
    return s.x === nx && s.y === ny;
  });

  if (hitWall || hitSelf) {
    g.over = true;
    g.running = false;
    if (g.score > g.best) {
      g.best = g.score;
      saveBest(g.best);
    }
    if (finalScoreEl) finalScoreEl.textContent = String(g.score);
    playOver();
    showOverlay(overlayOver);
    return;
  }

  // move
  const ate = nx === g.food.x && ny === g.food.y;
  g.snake.unshift({ x: nx, y: ny });
  if (ate) {
    g.score += 10;
    playEat();
    if (g.score >= 50 && !g.frenzy) {
      g.frenzy = true;
      playFrenzy();
    }
    placeFood();
  } else {
    g.snake.pop();
  }

  updateHud();
}

// ---------------------------------------------------------------------------
// rAF loop
// ---------------------------------------------------------------------------
function loop(now) {
  if (g.running && !g.paused) tick(now);
  draw();
  requestAnimationFrame(loop);
}

// ---------------------------------------------------------------------------
// Overlays
// ---------------------------------------------------------------------------
function showOverlay(el) {
  [overlayStart, overlayPause, overlayOver].forEach((o) => {
    if (o) o.classList.add('hidden');
  });
  if (el) el.classList.remove('hidden');
}

function startGame() {
  ensureAudio();
  resetGame();
  g.running = true;
  g.started = true;
  lastStep = performance.now();
  showOverlay(null);
}

function togglePause() {
  if (!g.running) return;
  g.paused = !g.paused;
  showOverlay(g.paused ? overlayPause : null);
}

// ---------------------------------------------------------------------------
// Keyboard input
// ---------------------------------------------------------------------------
const KEY_DIRS = {
  ArrowUp: { x: 0, y: -1 },
  ArrowDown: { x: 0, y: 1 },
  ArrowLeft: { x: -1, y: 0 },
  ArrowRight: { x: 1, y: 0 },
  w: { x: 0, y: -1 },
  s: { x: 0, y: 1 },
  a: { x: -1, y: 0 },
  d: { x: 1, y: 0 },
};

document.addEventListener('keydown', (e) => {
  if (e.key === 'Enter') {
    if (!g.running) startGame();
    else togglePause();
    return;
  }
  if (e.key === ' ' || e.key === 'Escape') {
    togglePause();
    return;
  }
  const d = KEY_DIRS[e.key] || KEY_DIRS[e.key.toLowerCase()];
  if (d) {
    e.preventDefault();
    setDirSafe(d);
  }
});

// ---------------------------------------------------------------------------
// Touch controls (NEW) — swipe on the board
// ---------------------------------------------------------------------------
let touchStartX = 0;
let touchStartY = 0;
const SWIPE_THRESHOLD = 24; // px before a swipe is registered

canvas.addEventListener('touchstart', (e) => {
  e.preventDefault();
  const t = e.changedTouches[0];
  touchStartX = t.clientX;
  touchStartY = t.clientY;
}, { passive: false });

canvas.addEventListener('touchend', (e) => {
  e.preventDefault();
  const t = e.changedTouches[0];
  const dx = t.clientX - touchStartX;
  const dy = t.clientY - touchStartY;

  if (Math.abs(dx) < SWIPE_THRESHOLD && Math.abs(dy) < SWIPE_THRESHOLD) {
    return; // tap, not a swipe
  }

  // dominant axis decides the direction
  let d;
  if (Math.abs(dx) >= Math.abs(dy)) {
    d = { x: dx > 0 ? 1 : -1, y: 0 };
  } else {
    d = { x: 0, y: dy > 0 ? 1 : -1 };
  }
  setDirSafe(d);
}, { passive: false });

// ---------------------------------------------------------------------------
// Virtual direction buttons (NEW) — 4 buttons, up/down/left/right
// ---------------------------------------------------------------------------
const dPad = document.createElement('div');
dPad.className = 'dpad';

function makeBtn(label, dir, aria) {
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.textContent = label;
  btn.setAttribute('aria-label', aria);
  btn.addEventListener('click', () => {
    ensureAudio();
    if (!g.running) startGame();
    setDirSafe(dir);
  });
  return btn;
}

const btnUp = makeBtn('↑', { x: 0, y: -1 }, 'Up');
const btnDown = makeBtn('↓', { x: 0, y: 1 }, 'Down');
const btnLeft = makeBtn('←', { x: -1, y: 0 }, 'Left');
const btnRight = makeBtn('→', { x: 1, y: 0 }, 'Right');

const rowTop = document.createElement('div');
rowTop.className = 'dpad-row';
rowTop.appendChild(btnUp);

const rowMid = document.createElement('div');
rowMid.className = 'dpad-row';
rowMid.appendChild(btnLeft);
rowMid.appendChild(btnRight);

const rowBottom = document.createElement('div');
rowBottom.className = 'dpad-row';
rowBottom.appendChild(btnDown);

dPad.appendChild(rowTop);
dPad.appendChild(rowMid);
dPad.appendChild(rowBottom);

document.body.appendChild(dPad);

// ---------------------------------------------------------------------------
// Wire overlay buttons
// ---------------------------------------------------------------------------
document.querySelectorAll('[data-action]').forEach((btn) => {
  btn.addEventListener('click', () => {
    ensureAudio();
    const action = btn.getAttribute('data-action');
    if (action === 'start') startGame();
    else if (action === 'pause') togglePause();
    else if (action === 'restart') startGame();
  });
});

// ---------------------------------------------------------------------------
// Boot
// ---------------------------------------------------------------------------
updateHud();
showOverlay(overlayStart);
requestAnimationFrame(loop);
