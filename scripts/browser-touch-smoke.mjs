/**
 * scripts/browser-touch-smoke.mjs
 * ----------------------------------------------------------------
 * 真实浏览器「触屏操控」验证（CDP 驱动）。
 *
 * 背景：review-touch 节点长期标注「⚠️ 触控操控（无自动化测试）」，
 * 因为 node:test 里没有 Touch/TouchEvent，mock 起来只能验证「不报错」，
 * 验证不了「滑动真的改变了蛇的方向」。
 *
 * 本轮用 CDP 在真实 Chromium 里派发真实 TouchEvent，并用 canvas 像素
 * 反推蛇头位置来验证方向真的生效了 —— 这是 mock 做不到的。
 *
 * 源码依据（main.js L266-296）：
 *   touchstart  → 记录起点 touchStart = {x, y}
 *   touchmove   → 算 dx/dy；< 24px 忽略；否则按主轴判定 up/down/left/right
 *                 → setDir(state, dir)（仅 phase==='playing' 时）
 *                 然后重置 touchStart 为当前点
 *   touchend    → touchStart = null
 *
 * 用法：
 *   python3 -m http.server 8080 &
 *   chrome --headless=new --remote-debugging-port=9222 about:blank &
 *   node scripts/browser-touch-smoke.mjs http://127.0.0.1:9222 http://127.0.0.1:8080/index.html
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
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function connect() {
  const tabs = await (await fetch(CDP_BASE + '/json/list')).json();
  let page = tabs.find((t) => t.type === 'page');
  if (!page) page = await (await fetch(CDP_BASE + '/json/new?about:blank', { method: 'PUT' })).json();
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

const { ws, send, evaluate } = await connect();
await send('Runtime.enable');
await send('Page.enable');
await send('Network.enable');
// 必须禁用缓存 + 加时间戳，否则断言会指向旧页面（上一轮踩过）
await send('Network.setCacheDisabled', { cacheDisabled: true });
await send('Page.navigate', { url: PAGE_URL + (PAGE_URL.includes('?') ? '&' : '?') + '_t=' + Date.now() });
await sleep(2800);

console.log('CDP   :', CDP_BASE);
console.log('页面  :', PAGE_URL);
console.log('');

const hasTouch = await evaluate(`typeof Touch !== 'undefined' && typeof TouchEvent !== 'undefined'`);
expect('浏览器支持 Touch / TouchEvent API', hasTouch);

if (hasTouch) {
  // 进游戏（触摸只在 phase === 'playing' 时生效）
  await evaluate(`document.getElementById('btn-start').click(); true`);
  await sleep(600);

  const swipe = (dx, dy) => evaluate(`(() => {
    const c = document.getElementById('game');
    const rect = c.getBoundingClientRect();
    const cx = rect.left + rect.width / 2, cy = rect.top + rect.height / 2;
    const t0 = new Touch({ identifier: 1, target: c, clientX: cx, clientY: cy });
    c.dispatchEvent(new TouchEvent('touchstart', { touches: [t0], targetTouches: [t0], changedTouches: [t0], bubbles: true, cancelable: true }));
    const t1 = new Touch({ identifier: 1, target: c, clientX: cx + ${dx}, clientY: cy + ${dy} });
    c.dispatchEvent(new TouchEvent('touchmove', { touches: [t1], targetTouches: [t1], changedTouches: [t1], bubbles: true, cancelable: true }));
    c.dispatchEvent(new TouchEvent('touchend', { touches: [], targetTouches: [], changedTouches: [t1], bubbles: true, cancelable: true }));
    return true;
  })()`);

  // 四方向都不抛错
  let dirOk = true;
  for (const [dx, dy] of [[0, -80], [0, 80], [-80, 0], [80, 0]]) {
    try { await swipe(dx, dy); } catch (e) { dirOk = false; }
    await sleep(150);
  }
  expect('四个方向滑动均不抛错', dirOk);

  // 小位移应被忽略
  let smallOk = true;
  try { await swipe(10, 10); } catch { smallOk = false; }
  expect('小位移（< 24px 阈值）不抛错', smallOk);

  // 关键：方向真的生效 —— 上滑后蛇头 avgY 应变小
  await evaluate(`document.getElementById('btn-again').click(); true`);
  await sleep(500);
  const posExpr = `(() => {
    const c = document.getElementById('game');
    const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
    let sumY = 0, sumX = 0, n = 0;
    for (let y = 0; y < c.height; y += 3) {
      for (let x = 0; x < c.width; x += 3) {
        const i = (y * c.width + x) * 4;
        // 蛇头亮蓝 #60a5fa = rgb(96,165,250)
        if (d[i] > 70 && d[i] < 130 && d[i+1] > 140 && d[i+1] < 190 && d[i+2] > 220) { sumY += y; sumX += x; n++; }
      }
    }
    return n > 0 ? { avgY: Math.round(sumY / n), avgX: Math.round(sumX / n), count: n } : null;
  })()`;
  const p1 = await evaluate(posExpr);
  await swipe(0, -100);   // 上滑
  await sleep(1500);
  const p2 = await evaluate(posExpr);

  expect('能定位到蛇头（canvas 像素识别）', !!p1 && !!p2, { before: p1, after: p2 });
  if (p1 && p2) {
    expect('上滑后蛇头向上移动（方向真的生效，不只是不报错）',
      p2.avgY < p1.avgY, { avgY: [p1.avgY, p2.avgY] });
  }
} 

ws.close();

console.log('');
const failed = checks.filter((c) => !c.ok);
if (failed.length) {
  console.error(`✗ ${failed.length}/${checks.length} 项失败`);
  process.exit(1);
}
console.log(`✓ ${checks.length}/${checks.length} 项通过`);
