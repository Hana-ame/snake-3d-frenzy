import { createGame, placeBox, step, setDir } from "./engine.js";
import { render } from "./render.js";

const startEl = document.getElementById("start");
const pauseEl = document.getElementById("pause");
const overEl = document.getElementById("over");
const startBtn = document.getElementById("startBtn");
const restartBtn = document.getElementById("restartBtn");
const canvas = document.getElementById("game");
const ctx = canvas.getContext("2d");

const HS_KEY = "snake-high-score";

// Initial overlay state: start visible, pause and over hidden
pauseEl.classList.add("hidden");
overEl.classList.add("hidden");

let g = null;
let paused = false;
let running = false;
let lastTime = 0;

function show(el) {
  el.classList.remove("hidden");
}

function hide(el) {
  el.classList.add("hidden");
}

function makeGame() {
  const game = createGame();
  placeBox(game);
  return game;
}

function saveHighScore() {
  const prev = Number(localStorage.getItem(HS_KEY) || "0");
  if (g.score > prev) {
    localStorage.setItem(HS_KEY, String(g.score));
  }
}

function gameOver() {
  saveHighScore();
  hide(pauseEl);
  show(overEl);
  running = false;
}

function startGame() {
  g = makeGame();
  paused = false;
  lastTime = 0;
  hide(startEl);
  hide(overEl);
  hide(pauseEl);
  render(ctx, g);
  running = true;
  requestAnimationFrame(loop);
}

function togglePause() {
  if (!running || g.over) return;
  paused = !paused;
  pauseEl.classList.toggle("hidden", !paused);
}

function loop(ts) {
  if (!running) return;
  requestAnimationFrame(loop);
  if (paused || g.over) return;
  if (ts - lastTime >= g.tickMs) {
    lastTime = ts;
    step(g);
    if (g.over) {
      gameOver();
      return;
    }
    render(ctx, g);
  }
}

startBtn.addEventListener("click", startGame);
restartBtn.addEventListener("click", startGame);

document.addEventListener("keydown", (e) => {
  if (e.code === "Space") {
    e.preventDefault();
    togglePause();
    return;
  }
  if (!running || paused || g.over) return;
  const dirs = {
    ArrowUp: "up",
    ArrowDown: "down",
    ArrowLeft: "left",
    ArrowRight: "right",
    KeyW: "up",
    KeyS: "down",
    KeyA: "left",
    KeyD: "right",
  };
  const dir = dirs[e.code];
  if (dir) {
    e.preventDefault();
    setDir(g, dir);
  }
});
