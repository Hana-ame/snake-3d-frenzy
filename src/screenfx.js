// src/screenfx.js — 屏幕特效（DOM 实现）

function ensure(id, styleText) {
  let el = document.getElementById(id);
  if (!el) {
    el = document.createElement('div');
    el.id = id;
    el.style.cssText = styleText;
    document.body.appendChild(el);
  }
  return el;
}

export function shakeScreen(intensity = 10) {
  const body = document.body;
  body.style.transition = 'transform 60ms';
  body.style.transform = `translate(${(Math.random() - 0.5) * intensity}px, ${(Math.random() - 0.5) * intensity}px)`;
  clearTimeout(shakeScreen._t);
  shakeScreen._t = setTimeout(() => {
    body.style.transition = 'transform 200ms';
    body.style.transform = '';
  }, 120);
}

export function flashScreen(color = 'white') {
  const el = ensure('screenfx-flash', 'position:fixed;inset:0;pointer-events:none;z-index:9999;opacity:0;transition:opacity 90ms;');
  el.style.background = color;
  el.style.opacity = '0.85';
  clearTimeout(flashScreen._t);
  flashScreen._t = setTimeout(() => { el.style.opacity = '0'; }, 90);
}

export function frenzyEdge() {
  const el = ensure('screenfx-frenzy', 'position:fixed;inset:0;pointer-events:none;z-index:9998;box-shadow:inset 0 0 0 9999px rgba(255,0,0,0.35);transition:opacity 500ms;opacity:0;');
  el.style.opacity = '1';
  clearTimeout(frenzyEdge._t);
  frenzyEdge._t = setTimeout(() => { el.style.opacity = '0'; }, 700);
}
