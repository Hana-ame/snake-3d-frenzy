/**
 * src/screenfx.js
 * ----------------------------------------------------------------
 * 屏幕特效（震动 / 闪白 / 慢动作）。
 *
 * 导出符号：
 *   createScreenFx() → { trigger(name), update(dt), apply(ctx, w, h) }
 *
 * trigger(name)：
 *   'shake'   → 撞击震动
 *   'death'   → 死亡（强震 + 短慢动作）
 *   'frenzy'  → FRENZY 开始闪红
 *   'bomb'    → 炸弹闪橙
 *   'flash'   → 通用闪白
 *
 * apply(ctx, w, h) 在场景之上绘制闪白覆盖层；震动偏移经 getShakeOffset()
 * 供调用方在绘制场景前对 ctx 平移；时间缩放经 getTimeScale() 供主循环取用。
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

  function getShakeOffset() {
    if (shake <= 0) return { x: 0, y: 0 };
    return {
      x: (Math.random() - 0.5) * shake,
      y: (Math.random() - 0.5) * shake,
    };
  }

  function apply(ctx, w, h) {
    if (flash > 0) {
      ctx.save();
      ctx.fillStyle = flashColor;
      ctx.globalAlpha = Math.min(1, flash);
      ctx.fillRect(-shake, -shake, w + shake * 2, h + shake * 2);
      ctx.restore();
    }
  }

  return {
    trigger,
    update,
    apply,
    getShakeOffset,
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
