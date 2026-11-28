import { createGame, placeBox, step, setDir } from "./engine.js";
import { render } from "./render.js";

const ctx = document.getElementById("game").getContext("2d");
const overlay = document.getElementById("overlay");
const hud = document.getElementById("hud");
const btn = overlay.querySelector("button");
const HS = "snake-high-score";
const DIRS = { KeyW: "up", KeyS: "down", KeyA: "left", KeyD: "right",
  ArrowUp: "up", ArrowDown: "down", ArrowLeft: "left", ArrowRight: "right" };
let g, paused = false, last = 0;

const updateHud = () => hud.textContent = `Score ${g.score}  High ${localStorage.getItem(HS) || 0}`;

function reset() {
  g = createGame();
  placeBox(g);
  overlay.hidden = true;
  updateHud();
}

function endGame() {
  const hs = +localStorage.getItem(HS) || 0;
  if (g.score > hs) localStorage.setItem(HS, g.score);
  overlay.hidden = false;
}

btn.addEventListener("click", reset);
addEventListener("keydown", (e) => {
  const dir = DIRS[e.code];
  if (dir) { setDir(g, dir); e.preventDefault(); }
  else if (e.code === "Space") { paused = !paused; e.preventDefault(); }
});

function loop(t) {
  if (!paused && !g.over && t - last >= g.tickMs) { last = t; step(g); }
  if (g.over) { if (overlay.hidden) endGame(); }
  else { updateHud(); render(g, ctx); }
  requestAnimationFrame(loop);
}

reset();
requestAnimationFrame(loop);
