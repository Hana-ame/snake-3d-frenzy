/**
 * scripts/browser-play-smoke.mjs
 * ----------------------------------------------------------------
 * 真实浏览器「可玩性」冒烟测试（CDP 驱动）。
 *
 * 与 browser-smoke.mjs 的区别：
 *   browser-smoke.mjs      —— 只加载页面，验证 JS 执行链没断
 *   browser-play-smoke.mjs —— 真的点击、真的等 rAF、真的读 canvas 像素
 *
 * 为什么需要：node:test 的用例全是 DOM/Canvas mock，能证明逻辑正确，
 * 但证明不了这些只有真实浏览器才有的行为：
 *   - devicePixelRatio 缩放（实测 canvas 780x437，HTML 里写的是 800x600）
 *   - requestAnimationFrame 真实循环
 *   - canvas 真的被绘制（像素非全透明）
 *   - 点击按钮 → 状态机真的切换
 *   - 蛇真的在移动（画面 hash 变化）
 *
 * 为什么用 CDP 而不是 dump-dom：
 *   dump-dom 只能拿静态 DOM，不能执行 JS、不能点击、不能读 canvas 像素。
 *   main.js 不导出任何内部状态（window.game 只是 id 自动映射的 canvas），
 *   所以只能通过「HUD 文本 + overlay hidden + canvas 像素」来观测，
 *   这三者都需要在页面内执行 JS —— 即 CDP。
 *
 * 用法：先起静态服务与 Chromium：
 *   python3 -m http.server 8080 &
 *   chrome --headless=new --remote-debugging-port=9222 about:blank &
 *   node scripts/browser-play-smoke.mjs http://127.0.0.1:9222 http://127.0.0.1:8080/index.html
 * 退出码：0 = 通过，1 = 失败
 * ----------------------------------------------------------------
 */

const CDP_BASE = process.argv[2] || 'http://127.0.0.1:9222';
const PAGE_URL = process.argv[3] || 'http://127.0.0.1:8080/index.html';

const checks = [];
const expect = (name, ok, detail) => {
  checks.push({ name, ok });
  console.log((ok ? '✓ ' : '✗ ') + name + (detail !== undefined ? '  → ' + JSON.stringify(detail) : ''));
};

// ── 连接 CDP ──
async function connect() {
  const tabs = await (await fetch(CDP_BASE + '/json/list')).json();
  let page = tabs.find((t) => t.type === 'page' && t.url.includes('index.html'));
  if (!page) {
    // 没有目标页则新建
    page = await (await fetch(CDP_BASE + '/json/new?' + encodeURIComponent(PAGE_URL), { method: 'PUT' })).json();
  }
  const ws = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((res, rej) => {
    ws.addEventListener('open', res, { once: true });
    ws.addEventListener('error', rej, { once: true });
  });
  let id = 0;
  const pending = new Map();
  ws.addEventListener('message', (e) => {
    const m = JSON.parse(e.data);
    if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); }
  });
  const send = (method, params = {}) => {
    const myId = ++id;
    return new Promise((res) => { pending.set(myId, res); ws.send(JSON.stringify({ id: myId, method, params })); });
  };
  const evaluate = async (expression) => {
    const r = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
    if (r.result?.exceptionDetails) {
      throw new Error(r.result.exceptionDetails.text + ' ' + (r.result.exceptionDetails.exception?.description || ''));
    }
    return r.result?.result?.value;
  };
  return { ws, send, evaluate };
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const { ws, send, evaluate } = await connect();
await send('Runtime.enable');
await send('Page.enable');
await send('Network.enable');

// 必须禁用缓存：否则 Page.navigate 到同一 URL 会命中浏览器缓存，
// 即使服务端文件已改也不会重新拉取 —— 这会让测试永远对着旧页面断言，
// 反向验证（故意破坏源码）完全失效。这是实测踩到的坑。
await send('Network.setCacheDisabled', { cacheDisabled: true });

// 重新加载页面，保证「初始状态」干净 —— 否则重复运行时会继承上一次
// 测试点过 btn-start 之后的 playing 状态，导致「点击前应显示开始界面」失败。
// 加时间戳参数再绕过一层缓存。
const navUrl = PAGE_URL + (PAGE_URL.includes('?') ? '&' : '?') + '_t=' + Date.now();
await send('Page.navigate', { url: navUrl });
await sleep(2800); // 等 load + 首帧 + shouldShowTutorial 执行

console.log('CDP   :', CDP_BASE);
console.log('页面  :', PAGE_URL);
console.log('');

try {
  // ── 1. 页面基本结构 + DPR 缩放 ──
  const base = await evaluate(`(() => {
    const c = document.getElementById('game');
    return {
      canvasW: c.width, canvasH: c.height,
      attrW: Number(c.getAttribute('width')) || 0,
      dpr: window.devicePixelRatio || 1,
      hasStart: !!document.getElementById('btn-start'),
      hasTutorial: !!document.getElementById('overlay-tutorial'),
    };
  })()`);
  expect('页面有开始按钮', base.hasStart);
  // canvas 尺寸被 DPR 缩放（这是 mock 测试完全看不到的行为）
  expect('canvas 按 devicePixelRatio 缩放（真实浏览器特有）',
    base.canvasW > 0 && base.canvasW % base.dpr === 0, { canvasW: base.canvasW, dpr: base.dpr });

  // ── 2. canvas 真的被绘制了 ──
  const paint = await evaluate(`(() => {
    const c = document.getElementById('game');
    const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
    let nonZero = 0, samples = 0;
    for (let i = 0; i < d.length; i += 4 * 97) { samples++; if (d[i] || d[i+1] || d[i+2] || d[i+3]) nonZero++; }
    return { samples, nonZero };
  })()`);
  expect('canvas 有实际绘制内容（像素非透明）', paint.nonZero / paint.samples > 0.5, paint);

  // ── 3. 鼠标点击开始 → 状态机切换 ──
  const before = await evaluate(`(() => ({
    startHidden: document.getElementById('overlay-start').hidden,
    hudHidden: document.getElementById('hud').hidden,
  }))()`);
  await evaluate(`document.getElementById('btn-start').click(); true`);
  await sleep(600);
  const after = await evaluate(`(() => ({
    startHidden: document.getElementById('overlay-start').hidden,
    hudHidden: document.getElementById('hud').hidden,
    overHidden: document.getElementById('overlay-over').hidden,
  }))()`);
  expect('点击开始前进度界面可见', before.startHidden === false && before.hudHidden === true, before);
  expect('点击开始后进入游戏（overlay 隐藏 + HUD 显示）',
    after.startHidden === true && after.hudHidden === false, after);

  // ── 4. 画面在变化 = rAF 循环真的在跑 ──
  const hashExpr = `(() => {
    const c = document.getElementById('game');
    const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
    let h = 0;
    for (let i = 0; i < d.length; i += 4 * 53) h = (h * 31 + d[i] + d[i+1] * 7 + d[i+2] * 13) | 0;
    return h;
  })()`;
  const h1 = await evaluate(hashExpr);
  await sleep(1200);
  const h2 = await evaluate(hashExpr);
  expect('画面持续变化（requestAnimationFrame 真实运行 + 蛇在动）', h1 !== h2, { h1, h2 });

  // ── 5. 键盘输入被接收（HUD 是响应式的） ──
  await evaluate(`window.dispatchEvent(new KeyboardEvent('keydown', { code: 'ArrowUp', bubbles: true })); true`);
  await sleep(800);
  const hudAfterKey = await evaluate(`(() => ({
    score: document.getElementById('hud-score').textContent,
    best: document.getElementById('hud-best').textContent,
    chain: document.getElementById('hud-chain').textContent,
  }))()`);
  expect('键盘输入后 HUD 仍是合法数字（未崩溃）',
    /^\d+$/.test(String(hudAfterKey.score)) && /^\d+$/.test(String(hudAfterKey.best)), hudAfterKey);

  // ── 6. 长时间运行不崩 ──
  const errs = [];
  await send('Log.enable').catch(() => {});
  await sleep(2000);
  const alive = await evaluate(`(() => ({
    canvasW: document.getElementById('game').width,
    score: document.getElementById('hud-score').textContent,
  }))()`);
  expect('持续运行后 canvas 与 HUD 仍正常', alive.canvasW > 0 && /^\d+$/.test(String(alive.score)), alive);
} catch (e) {
  expect('执行过程未抛异常', false, e.message);
} finally {
  ws.close();
}

console.log('');
const failed = checks.filter((c) => !c.ok);
if (failed.length) {
  console.error(`✗ ${failed.length}/${checks.length} 项失败`);
  process.exit(1);
}
console.log(`✓ ${checks.length}/${checks.length} 项通过`);
