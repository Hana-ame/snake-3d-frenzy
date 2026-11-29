/**
 * 新手引导模块
 * showTutorial(): 首次显示操作说明浮层
 * checkTutorial(): localStorage 标记已看过
 */

const TUTORIAL_KEY = 'snake_tutorial_seen';

function showTutorial() {
  // 已看过则不显示
  if (localStorage.getItem(TUTORIAL_KEY)) return;

  // 创建遮罩浮层
  const overlay = document.createElement('div');
  overlay.className = 'tutorial-overlay';
  overlay.style.cssText = [
    'position:fixed', 'inset:0', 'background:rgba(0,0,0,.7)',
    'display:flex', 'align-items:center', 'justify-content:center',
    'z-index:9999', 'font-family:sans-serif'
  ].join(';');

  // 操作说明卡片
  const card = document.createElement('div');
  card.style.cssText = [
    'background:#fff', 'border-radius:12px', 'padding:24px 32px',
    'max-width:420px', 'text-align:center', 'box-shadow:0 8px 24px rgba(0,0,0,.3)'
  ].join(';');
  card.innerHTML = '<h2 style="margin-top:0">🐍 贪吃蛇操作说明</h2>' +
    '<p>方向键 / WASD：控制蛇移动</p>' +
    '<p>空格 / P：暂停或继续</p>' +
    '<p>吃食物加分，撞墙或撞自己则结束</p>';

  // 关闭按钮
  const closeBtn = document.createElement('button');
  closeBtn.textContent = '开始游戏';
  closeBtn.style.cssText = 'margin-top:12px;padding:8px 20px;' +
    'font-size:16px;border:none;border-radius:6px;' +
    'background:#22c55e;color:#fff;cursor:pointer';
  closeBtn.addEventListener('click', () => {
    checkTutorial();
    overlay.remove();
  });

  card.appendChild(closeBtn);
  overlay.appendChild(card);
  document.body.appendChild(overlay);
}

function checkTutorial() {
  localStorage.setItem(TUTORIAL_KEY, '1');
}

export { showTutorial, checkTutorial };
