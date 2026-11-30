/**
 * src/screenfx.js
 * ----------------------------------------------------------------
 * 屏幕特效（震动 / 闪白 / 慢动作）。
 *
 * 导出符号：
 *   createScreenFx() → { trigger(name), update(dt) }
 *
 * trigger(name)：
 *   'shake'   → 撞击震动
 *   'death'   → 死亡（强震 + 闪红 + 短慢动作）
 *   'frenzy'  → FRENZY 开始闪红
 *   'bomb'    → 炸弹闪橙
 *   'flash'   → 通用闪白
 *
 * 渲染器通过 getter（shake/flash/color/timeScale）读取特效状态；
 * 震动偏移与闪白覆盖层由 renderer 负责绘制。
 * ----------------------------------------------------------------
 */

export function createScreenFx() {
  let shake = 0;
  let flash = 0;
  let flashColor = '#ffffff';
  let slowMs = 0;
  let timeScale = 1;

  function trigger(name) {
    if (name === 'shake') {
      shake = Math.max(shake, 12);
    } else if (name === 'death') {
      shake = Math.max(shake, 18);
      flash = Math.max(flash, 0.35);
      flashColor = '#ef4444';
      slowMs = 300;
    } else if (name === 'frenzy') {
      flash = Math.max(flash, 0.7);
      flashColor = '#ef4444';
    } else if (name === 'bomb') {
      flash = Math.max(flash, 0.5);
      flashColor = '#fbbf24';
    } else if (name === 'flash') {
      flash = Math.max(flash, 0.6);
      flashColor = '#ffffff';
    } else if (name === 'slowmo') {
      slowMs = 300;
    }
  }

  function update(dt) {
    const dtms = dt * 1000;
    shake = Math.max(0, shake - dtms * 0.05);
    flash = Math.max(0, flash - dtms * 0.0025);
    if (slowMs > 0) {
      slowMs -= dtms;
      timeScale = 0.35;
      if (slowMs <= 0) {
        slowMs = 0;
        timeScale = 1;
      }
    }
    return timeScale;
  }

  return {
    trigger,
    update,
    get timeScale() {
      return timeScale;
    },
    get shake() {
      return shake;
    },
    get flash() {
      return flash;
    },
    get color() {
      return flashColor;
    },
  };
}
