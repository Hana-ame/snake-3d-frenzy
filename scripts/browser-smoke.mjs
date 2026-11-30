/**
 * scripts/browser-smoke.mjs
 * ----------------------------------------------------------------
 * 真实浏览器冒烟测试：验证游戏在 headless Chromium 里能真正跑起来。
 *
 * 为什么需要它：node:test 的用例全部基于 DOM/Canvas mock，
 * 能证明逻辑正确，但不能证明「浏览器加载 ES module 链 → 执行 main.js
 * → 渲染首帧」这条路径是通的。比如 import 路径写错、模块循环依赖、
 * 顶层抛错，mock 测试全都发现不了。
 *
 * 判据选取（这是关键）：
 *   不能只看 DOM 结构 —— index.html 里 hud-score 本来就写着 0，
 *   拿它当「JS 执行了」的证据是错的（我一开始就搞错过）。
 *   可靠的判据是「JS 执行后会改变某个初始状态」：
 *     HTTP 源文件中  <div id="overlay-tutorial" class="overlay" hidden>
 *     main.js 启动时  shouldShowTutorial() 首次返回 true → showTutorial()
 *                     → el.hidden = false，DOM 中 hidden 属性被移除
 *   所以「hidden 消失」精确对应「main.js 跑到了第 334-336 行」。
 *
 * 用法：node scripts/browser-smoke.mjs [url]
 * 退出码：0 = 通过，1 = 失败
 * ----------------------------------------------------------------
 */

import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const URL_ = process.argv[2] || 'http://127.0.0.1:8080/index.html';

/** 在常见位置找 Chromium（本地开发机 / Playwright 缓存 / CI 环境变量） */
function findChrome() {
  const candidates = [
    process.env.CHROME_PATH,
    process.env.CHROMIUM_PATH,
    '/usr/bin/chromium',
    '/usr/bin/chromium-browser',
    '/usr/bin/google-chrome',
    '/usr/bin/google-chrome-stable',
  ].filter(Boolean);
  for (const p of candidates) if (existsSync(p)) return p;

  // Playwright 缓存目录
  const pwRoot = join(process.env.HOME || '', '.cache', 'ms-playwright');
  if (existsSync(pwRoot)) {
    const dirs = readdirSync(pwRoot).filter((d) => d.startsWith('chromium-')).sort().reverse();
    for (const d of dirs) {
      const p = join(pwRoot, d, 'chrome-linux64', 'chrome');
      if (existsSync(p)) return p;
      const p2 = join(pwRoot, d, 'chrome-linux', 'chrome');
      if (existsSync(p2)) return p2;
    }
  }
  return null;
}

function dumpDom(chrome, url, budgetMs) {
  return new Promise((resolve, reject) => {
    const profile = mkdtempSync(join(tmpdir(), 'smoke-'));
    const args = [
      '--headless=new', '--no-sandbox', '--disable-gpu', '--disable-dev-shm-usage',
      '--user-data-dir=' + profile,
      '--virtual-time-budget=' + budgetMs,
      '--dump-dom', url,
    ];
    const child = spawn(chrome, args, { stdio: ['ignore', 'pipe', 'ignore'] });
    let out = '';
    child.stdout.on('data', (c) => { out += c; });
    const timer = setTimeout(() => { child.kill('SIGKILL'); reject(new Error('超时')); }, 60000);
    child.on('close', (code) => {
      clearTimeout(timer);
      try { rmSync(profile, { recursive: true, force: true }); } catch {}
      if (code === 0 && out.length > 0) resolve(out);
      else reject(new Error('Chromium 退出码 ' + code + '，输出 ' + out.length + ' 字节'));
    });
    child.on('error', (e) => { clearTimeout(timer); reject(e); });
  });
}

const checks = [];
const chrome = findChrome();
if (!chrome) {
  console.error('✗ 找不到 Chromium。可设 CHROME_PATH 环境变量，或 npx playwright install chromium');
  process.exit(1);
}
console.log('浏览器:', chrome);
console.log('目标  :', URL_);

let dom;
try {
  dom = await dumpDom(chrome, URL_, 6000);
} catch (e) {
  console.error('✗ 加载失败:', e.message);
  process.exit(1);
}
console.log('DOM   :', dom.length, '字节\n');

const expect = (name, ok) => {
  checks.push({ name, ok });
  console.log((ok ? '✓ ' : '✗ ') + name);
};

// 1. 基础结构
expect('页面含 <canvas id="game">', /<canvas[^>]*id="game"/.test(dom));
expect('页面含 HUD 容器', /id="hud"/.test(dom));

// 2. 关键：JS 真的执行了（overlay-tutorial 的 hidden 被移除）
const tutTag = dom.match(/<div[^>]*id="overlay-tutorial"[^>]*>/);
expect('找到 overlay-tutorial 元素', !!tutTag);
if (tutTag) {
  // 注意：浏览器序列化后 hidden 会写成 hidden=""，所以不能只匹配 hidden 后跟空格/尖括号
  const stillHidden = /\shidden(?:\s*=|\s|>)/.test(tutTag[0]);
  expect('JS 已执行（overlay-tutorial 的 hidden 被移除 = main.js 跑到 showTutorial）', !stillHidden);
}

// 3. 未被 onerror 兜底捕获（index.html 若挂了全局错误处理，会显示提示）
expect('页面无致命脚本错误标记', !/script-error|加载失败/i.test(dom));

console.log('');
const failed = checks.filter((c) => !c.ok);
if (failed.length) {
  console.error(`✗ ${failed.length}/${checks.length} 项失败`);
  process.exit(1);
}
console.log(`✓ ${checks.length}/${checks.length} 项通过`);
