/**
 * src/tutorial.js
 * ----------------------------------------------------------------
 * 新手引导（设计模块 ⑫ tutorial.js）
 *
 * 首次进入显示操作说明浮层，localStorage 标记已看过。
 * 复用 index.html 已有的 #overlay-tutorial 覆盖层（不改 HTML）。
 *
 * 导出符号：
 *   shouldShowTutorial()  → 首次进入（未看过）返回 true
 *   markTutorialSeen()    → 标记已看过（localStorage）
 *   showTutorial()        → 显示操作说明浮层
 *   hideTutorial()        → 隐藏操作说明浮层
 * ----------------------------------------------------------------
 */

import CONFIG from './config.js';

const KEY = CONFIG.STORAGE_KEYS.TUTORIAL_SEEN;

/** localStorage 安全读写（node / 隐私模式下不抛错） */
function read(key) {
  try {
    return globalThis.localStorage?.getItem(key) ?? null;
  } catch {
    return null;
  }
}

function write(key, value) {
  try {
    globalThis.localStorage?.setItem(key, value);
  } catch {
    /* 静默降级 */
  }
}

/** 是否首次进入（尚未看过教程） */
export function shouldShowTutorial() {
  return !read(KEY);
}

/** 标记教程已看过 */
export function markTutorialSeen() {
  write(KEY, '1');
}

/** 显示操作说明浮层 */
export function showTutorial() {
  const el = globalThis.document?.getElementById('overlay-tutorial');
  if (el) el.hidden = false;
}

/** 隐藏操作说明浮层 */
export function hideTutorial() {
  const el = globalThis.document?.getElementById('overlay-tutorial');
  if (el) el.hidden = true;
}

export default { shouldShowTutorial, markTutorialSeen, showTutorial, hideTutorial };
