/* ============================================================
   入口：绑定 DOM、游戏循环、输入处理
   ============================================================ */
import { createGame, placeBox, step, setDir } from './engine.js';
import { render } from './render.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const $ = (id) => document.getElementById(id);
const el = {
  score: $('score'), frenzy: $('frenzy'), best: $('best'),
  start: $('startOverlay'), pause: $('pauseOverlay'), over: $('overOverlay'),
  finalScore: $('finalScore'), finalBest: $('finalBest'), newBest: $('newBest'),
};

let g = createGame();
let running = false, paused = false, lastTick = 0, anim = 0;
let best = Number(localStorage.getItem('snake3d-best') || 0);
el.best.textContent = best;

function updateHud() {
  el.score.textContent = g.score;
  el.frenzy.textContent = g.frenzy ? 'ON' : '—';
  el.best.textContent = best;
}

function reset() {
  g = createGame();
  placeBox(g);
  updateHud();
}

const KEYMAP = {
  ArrowUp: { x: 0, y: -1 }, KeyW: { x: 0, y: -1 },
  ArrowDown: { x: 0, y: 1 }, KeyS: { x: 0, y: 1 },
  ArrowLeft: { x: -1, y: 0 }, KeyA: { x: -1, y: 0 },
  ArrowRight: { x: 1, y: 0 }, KeyD: { x: 1, y: 0 },
};

window.addEventListener('keydown', (e) => {
  if (e.code === 'Space') { e.preventDefault(); togglePause(); return; }
  if (!running || paused) return;
  const d = KEYMAP[e.code];
  if (d) setDir(g, d);
});

function togglePause() {
  if (!running) return;
  paused = !paused;
  el.pause.classList.toggle('hidden', !paused);
}

function gameOver() {
  running = false;
  const isBest = g.score > best;
  if (isBest) { best = g.score; localStorage.setItem('snake3d-best', String(best)); }
  el.finalScore.textContent = g.score;
  el.finalBest.textContent = best;
  el.newBest.style.display = isBest ? 'block' : 'none';
  el.over.classList.remove('hidden');
  updateHud();
}

function start() {
  reset();
  running = true; paused = false;
  el.start.classList.add('hidden');
  el.over.classList.add('hidden');
  el.pause.classList.add('hidden');
  lastTick = performance.now();
  requestAnimationFrame(loop);
}

function loop(ts) {
  if (!running) return;
  anim = ts;
  if (!paused && ts - lastTick >= g.tickMs) {
    lastTick = ts;
    step(g, Date.now());
    if (g.over) { draw(); return gameOver(); }
    updateHud();
  }
  draw();
  requestAnimationFrame(loop);
}

function draw() { render(canvas, ctx, g, anim); }

$('startBtn').addEventListener('click', start);
$('restartBtn').addEventListener('click', start);

/* 初始化：静态预览一帧 */
reset();
draw();
