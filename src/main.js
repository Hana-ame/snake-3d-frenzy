import { createGame, step, placeBox, setDir } from "./engine.js";
import { initAudio, playEat, playFrenzy, playOver } from "./audio.js";
import { render } from "./render.js";

const canvas = document.getElementById("game");
const ctx = canvas.getContext("2d");

const overlayStart = document.getElementById("overlay-start");
const overlayOver = document.getElementById("overlay-over");
const overlayFrenzy = document.getElementById("overlay-frenzy");
const scoreEl = document.getElementById("score");
const bestEl = document.getElementById("best");

const HS_KEY = "snakeHighScore";
const SWIPE_MIN = 24; // minimum px of travel to count as a swipe

let game = createGame();
let best = Number(localStorage.getItem(HS_KEY) || 0);
let running = false; // false -> waiting for input (start or restart)
let audioStarted = false;

if (bestEl) bestEl.textContent = best;
if (scoreEl) scoreEl.textContent = game.score;

// ---------------------------------------------------------------- overlays
function hideOverlays() {
  overlayStart.classList.add("hidden");
  overlayOver.classList.add("hidden");
}

// Begin a fresh game (first start or restart after game over).
function begin() {
  // Ignore if a game is already running and not over.
  if (running && !game.over) return;

  game = createGame();
  placeBox(game);
  running = true;

  if (!audioStarted) {
    initAudio();
    audioStarted = true;
  }

  hideOverlays();
  if (scoreEl) scoreEl.textContent = game.score;
}

function endGame() {
  running = false;
  if (game.score > best) {
    best = game.score;
    localStorage.setItem(HS_KEY, String(best));
    if (bestEl) bestEl.textContent = best;
  }
  overlayOver.classList.remove("hidden");
}

// ---------------------------------------------------------------- keyboard
const KEYS = {
  ArrowUp: { x: 0, y: -1 },
  ArrowDown: { x: 0, y: 1 },
  ArrowLeft: { x: -1, y: 0 },
  ArrowRight: { x: 1, y: 0 },
  w: { x: 0, y: -1 },
  s: { x: 0, y: 1 },
  a: { x: -1, y: 0 },
  d: { x: 1, y: 0 },
};

window.addEventListener("keydown", (e) => {
  const d = KEYS[e.key] || KEYS[e.key.toLowerCase()];
  if (d) {
    e.preventDefault();
    setDir(game, d);
    begin();
  } else if (e.key === " " || e.key === "Enter") {
    e.preventDefault();
    begin();
  }
});

// ---------------------------------------------------------------- touch
let touchStart = null;

canvas.addEventListener(
  "touchstart",
  (e) => {
    e.preventDefault();
    const t = e.changedTouches[0];
    touchStart = { x: t.clientX, y: t.clientY };
  },
  { passive: false }
);

canvas.addEventListener(
  "touchend",
  (e) => {
    e.preventDefault();
    if (!touchStart) return;
    const t = e.changedTouches[0];
    const dx = t.clientX - touchStart.x;
    const dy = t.clientY - touchStart.y;
    touchStart = null;

    // Short tap -> start / restart.
    if (Math.max(Math.abs(dx), Math.abs(dy)) < SWIPE_MIN) {
      begin();
      return;
    }

    // Swipe -> pick the axis with the larger displacement.
    let d;
    if (Math.abs(dx) > Math.abs(dy)) {
      d = { x: dx > 0 ? 1 : -1, y: 0 };
    } else {
      d = { x: 0, y: dy > 0 ? 1 : -1 };
    }
    setDir(game, d);
    begin();
  },
  { passive: false }
);

// Tapping an overlay also starts / restarts.
overlayStart.addEventListener("click", begin);
overlayOver.addEventListener("click", begin);

// ---------------------------------------------------------------- loop
let last = performance.now();
let acc = 0;

function loop(now) {
  const dt = Math.min(now - last, 100);
  last = now;

  if (running && !game.over) {
    acc += dt;
    while (acc >= game.tickMs) {
      acc -= game.tickMs;
      const prevScore = game.score;
      const prevFrenzy = game.frenzy;

      step(game);

      if (game.over) {
        playOver();
        endGame();
        break;
      }
      if (game.score > prevScore) playEat();
      if (game.frenzy && !prevFrenzy) playFrenzy();
    }
  }

  // Frenzy overlay is only visible while a frenzy is active.
  overlayFrenzy.classList.toggle("hidden", !(game.frenzy && !game.over));

  if (scoreEl) scoreEl.textContent = game.score;

  render(canvas, ctx, game, now);
  requestAnimationFrame(loop);
}

// ---------------------------------------------------------------- boot
hideOverlays();
overlayFrenzy.classList.add("hidden");
requestAnimationFrame(loop);
