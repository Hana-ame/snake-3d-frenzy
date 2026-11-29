/**
 * scripts/browser-touch-smoke.mjs
 * ----------------------------------------------------------------
 * 真实浏览器「触屏操控」验证（CDP 驱动）。
 *
 * 背景：review-touch 节点长期标注「⚠️ 触控操控（无自动化测试）」。
 * test/main.test.mjs 里虽有 22 处 touch 字样，但全部是 doesNotThrow，
 * 验证不了「滑动真的改变了蛇的方向」——main.js 不导出 state，
 * node 环境也没有 Touch/TouchEvent。
 *
 * 源码依据（main.js L266-296）：
 *   touchstart  → 记录起点 touchStart = {x, y}
 *   touchmove   → 算 dx/dy；< 24px 忽略；否则按主轴判定 up/down/left/right
 *                 → setDir(state, dir)（仅 phase==='playing' 时）
 *                 然后重置 touchStart 为当前点
 *   touchend    → touchStart = null
 *
 * 本文件在真实 Chromium 里派发真实 TouchEvent，然后用 canvas 像素
 * 定位蛇头，再经 iso 逆投影还原成网格坐标，断言「网格坐标沿期望轴移动」。
 *
 * 为什么必须逆投影（本轮踩坑记录）：
 *   第一版只断言「上滑后 avgY 减小」。本地 223→187 看着没问题，
 *   但 CI 上实测 252→251 —— 只差 1px，是噪声不是信号。
 *   原因是 iso 投影 sx=(gx-gy)*TILE*0.9, sy=(gx+gy)*TILE*0.45，
 *   四个方向在屏幕上都会同时改变 sx 和 sy：
 *     up    : dsx=+36  dsy=-18
 *     down  : dsx=-36  dsy=+18
 *     left  : dsx=-36  dsy=-18
 *     right : dsx=+36  dsy=+18
 *   只看 avgY，up 和 left 都会让它变小，无法区分。逆投影还原成
 *   网格坐标再判主轴，才是游戏语义上的「方向生效」。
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

const hasTouch = await evaluate('typeof Touch !== "undefined" && typeof TouchEvent !== "undefined"');
expect('浏览器支持 Touch / TouchEvent API', hasTouch);

if (hasTouch) {
  // 进游戏（触摸只在 phase === 'playing' 时生效）
  await evaluate('document.getElementById("btn-start").click(); true');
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

  // ---------------------------------------------------------------
  // 关键：方向真的生效（iso 逆投影判定，不是像素噪声）
  //
  // 踩坑记录：第一版只断言「上滑后 avgY 减小」。本地 223→187
  // 看着没问题，CI 上实测 252→251 —— 只差 1px，是噪声不是信号。
  //
  // 原因：iso 投影 sx=(gx-gy)*TILE*0.9, sy=(gx+gy)*TILE*0.45，
  // 四方向在屏幕上都会同时改变 sx/sy：
  //   up(+36,-18)  down(-36,+18)  left(-36,-18)  right(+36,+18)
  // 只看 avgY，up 和 left 都会让它变小，无法区分。
  //
  // 做法：把蛇头屏幕坐标经 iso 逆投影还原成「网格·TILE」单位，
  // 用网格坐标的差值 dgx/dgy 判主轴方向。这是游戏语义。
  //
  // 注意：渲染时还有居中偏移 o.ox/o.oy（render.js L59
  // ox = W/2 - c.sx），绝对网格坐标需要减掉它才能对齐。
  // 但本测试只用差值（dgx/dgy），常数偏移在差值中抵消，
  // 故不影响判定，也不需要知道精确偏移。
  // ---------------------------------------------------------------
  const TILE = 40, IX = 0.9, IY = 0.45;
  const toGrid = (sx, sy) => {
    const a = sx / (TILE * IX), b = sy / (TILE * IY);
    return { gx: (a + b) / 2, gy: (b - a) / 2 };
  };

  // 只匹配蛇头亮蓝 #60a5fa = rgb(96,165,250)，容差 ±18。
  // 蛇身 #2563eb = rgb(37,99,235)，绿通道差 66，不会混入。
  const HEAD_EXPR = `(() => {
    const c = document.getElementById('game');
    const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
    const W = c.width, H = c.height;
    let sumX = 0, sumY = 0, n = 0;
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        const i = (y * W + x) * 4;
        if (d[i + 3] < 200) continue;
        if (Math.abs(d[i] - 96) < 18 && Math.abs(d[i + 1] - 165) < 18 && Math.abs(d[i + 2] - 250) < 18) {
          sumX += x; sumY += y; n++;
        }
      }
    }
    return n > 0 ? { cx: sumX / n, cy: sumY / n, count: n } : null;
  })()`;

  /**
   * 重置到开局 → 记录蛇头 → 滑动 → 再记录 → 返回网格差值。
   * 每个方向都从「刚开局」开始，保证起点一致、可复现。
   */
  async function measureSwipe(dx, dy) {
    await evaluate('document.getElementById("btn-again").click(); true');
    await sleep(600);
    const h0 = await evaluate(HEAD_EXPR);
    if (!h0) return null;
    const g0 = toGrid(h0.cx, h0.cy);
    await swipe(dx, dy);
    await sleep(1200);
    const h1 = await evaluate(HEAD_EXPR);
    if (!h1) return null;
    const g1 = toGrid(h1.cx, h1.cy);
    return {
      dgx: g1.gx - g0.gx,
      dgy: g1.gy - g0.gy,
      pixels: h0.count,
    };
  }

  // 四个方向各测一次。
  //
  // 重要：蛇初始 dir = {x:1, y:0}（向右，engine.js L95）。
  // setDir 明确拒绝 180° 回头（engine.js L164），因为那会让蛇
  // 直接咬到自己脖子。所以「左滑」在刚开局时**本来就不该改变方向** ——
  // 这是正确的游戏规则，不是 bug。
  //
  // 因此分两类断言：
  //   · 上/下/右：应使蛇头沿期望轴移动
  //   · 左：应被拒绝（方向保持不变，是「不反向」规则的正面验证）
  //
  // 主轴判据：期望轴上的位移 > 0.5 格，且其绝对值 > 另一轴。
  const CASES = [
    { name: '上滑', sx: 0, sy: -100, axis: 'gy', sign: -1, shouldMove: true },
    { name: '下滑', sx: 0, sy: 100, axis: 'gy', sign: 1, shouldMove: true },
    { name: '右滑', sx: 100, sy: 0, axis: 'gx', sign: 1, shouldMove: true },
    // 左滑 = 180° 回头，setDir 拒绝 → 方向不变，蛇仍向右
    { name: '左滑（180°回头应被拒绝）', sx: -100, sy: 0, axis: 'gx', sign: 1, shouldMove: true, note: '预期仍是向右' },
  ];

  const detail = {};
  let allOk = true;
  let measuredAny = false;

  for (const c of CASES) {
    const m = await measureSwipe(c.sx, c.sy);
    if (!m) { allOk = false; detail[c.name] = '未定位到蛇头'; continue; }
    measuredAny = true;
    const mainVal = m['d' + c.axis] * c.sign;   // 期望为正
    const crossVal = Math.abs(m[c.axis === 'gx' ? 'dgy' : 'dgx']);
    const ok = mainVal > 0.5 && mainVal > crossVal;
    if (!ok) allOk = false;
    detail[c.name] = {
      dgx: +m.dgx.toFixed(2),
      dgy: +m.dgy.toFixed(2),
      期望轴: c.axis + (c.sign > 0 ? '+' : '-'),
      主轴分量: +mainVal.toFixed(2),
      交叉分量: +crossVal.toFixed(2),
      ok,
    };
  }

  expect('能定位到蛇头（canvas 像素识别）', measuredAny);
  expect('触摸滑动按 setDir 规则生效（上/下/右移动，左=180°回头被拒绝）', allOk, detail);
}

ws.close();

console.log('');
const failed = checks.filter((c) => !c.ok);
if (failed.length) {
  console.error(`✗ ${failed.length}/${checks.length} 项失败`);
  process.exit(1);
}
console.log(`✓ ${checks.length}/${checks.length} 项通过`);
