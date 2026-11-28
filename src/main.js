import { createGame, placeBox, step, setDir } from "./engine.js";
import { render } from "./render.js";
import { initAudio, playEat, playFrenzy, playOver } from "./audio.js";

const canvas = document.getElementById("game");
const ctx = canvas.getContext("2d");

const startEl = document.getElementById("start");
const pauseEl = document.getElementById("pause");
const overEl = document.getElementById("over");
const startBtn = document.getElementById("startBtn");
const restartBtn = document.getElementById("restartBtn");

const scoreEl = document.getElementById("score");
const frenzyEl = document.getElementById("frenzy");

const finalScoreEl = document.getElementById("finalScore");
const highScoreEl = document.getElementById("highScore");

const HIGH_SCORE_KEY = "snake-high-score";

let g = null;
let running = false;
let paused = false;
let lastTime = 0;
let acc = 0;

function getHighScore() {
  return Number(localStorage.getItem(HIGH_SCORE_KEY) || 0);
}

function saveHighScore(score) {
  const best = getHighScore();
  if (score > best) {
    localStorage.setItem(HIGH_SCORE_KEY, String(score));
    return score;
  }
  return best;
}

function show(el) {
  if (el) el.classList.remove("hidden");
}

function hide(el) {
  if (el) el.classList.add("hidden");
}

function updateHud() {
  if (!g) return;
  scoreEl.textContent = String(g.score);
  frenzyEl.textContent = g.frenzy ? "ON" : String(g.chain);
}

function startGame() {
  g = createGame();
  placeBox(g);
  running = true;
  paused = false;
  lastTime = performance.now();
  acc = 0;
  hide(startEl);
  hide(overEl);
  hide(pauseEl);
  updateHud();
}

function begin() {
  initAudio();
  startGame();
}

function gameOver() {
  running = false;
  paused = false;
  const best = saveHighScore(g.score);
  if (finalScoreEl) finalScoreEl.textContent = String(g.score);
  if (highScoreEl) highScoreEl.textContent = String(best);
  hide(startEl);
  hide(pauseEl);
  show(overEl);
  playOver();
}

function togglePause() {
  if (!running || !g || g.over) return;
  paused = !paused;
  if (paused) {
    show(pauseEl);
  } else {
    hide(pauseEl);
    lastTime = performance.now();
    acc = 0;
  }
}

const DIRS = {
  ArrowUp: { x: 0, y: -1 },
  ArrowDown: { x: 0, y: 1 },
  ArrowLeft: { x: -1, y: 0 },
  ArrowRight: { x: 1, y: 0 },
  w: { x: 0, y: -1 },
  s: { x: 0, y: 1 },
  a: { x: -1, y: 0 },
  d: { x: 1, y: 0 },
};

function loop(now) {
  requestAnimationFrame(loop);
  if (!running || !g) return;

  const dt = now - lastTime;
  lastTime = now;

  if (!paused) {
    acc += dt;
    let stepped = false;
    while (acc >= g.tickMs) {
      const prevChain = g.chain;
      const prevFrenzy = g.frenzy;

      step(g, now);
      acc -= g.tickMs;
      stepped = true;

      if (g.chain > prevChain) playEat();
      if (g.frenzy && !prevFrenzy) playFrenzy();

      if (g.over) {
        gameOver();
        return;
      }
    }
    if (stepped) updateHud();
  }

  render(ctx, g);
}

startBtn.addEventListener("click", begin);
restartBtn.addEventListener("click", begin);

document.addEventListener("keydown", (e) => {
  if (!running || !g || g.over) return;

  const dir = DIRS[e.key] || DIRS[e.key.toLowerCase()];
  if (dir) {
    e.preventDefault();
    if (!paused) setDir(g, dir);
    return;
  }

  if (e.key === " " || e.key.toLowerCase() === "p") {
    e.preventDefault();
    togglePause();
  }
});

requestAnimationFrame(loop);
