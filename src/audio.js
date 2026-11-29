/**
 * src/audio.js
 * ----------------------------------------------------------------
 * WebAudio 合成音效（无外部资源）。
 *
 * 导出符号：
 *   createAudio() → { play(name), muted, toggle() }
 *
 * 音效名：eat / box / frenzy / death / powerup / ui
 * 首次用户交互后才创建/恢复 AudioContext（懒加载 ensure()）。
 * node 环境下无 window，play() 自动 no-op，安全可 import。
 * ----------------------------------------------------------------
 */

export function createAudio() {
  let ctx = null;
  let muted = false;

  /** 懒初始化 AudioContext（需用户手势后才可发声） */
  function ensure() {
    if (typeof window === 'undefined') return null;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    if (!ctx) ctx = new AC();
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
    return ctx;
  }

  /**
   * 合成一个单音。
   * @param {number} freq 起始频率 Hz
   * @param {object} opt { type, dur, gain, slideTo, delay }
   */
  function tone(freq, opt = {}) {
    const ac = ensure();
    if (!ac) return;
    const { type = 'square', dur = 0.1, gain = 0.2, slideTo = null, delay = 0 } = opt;
    const t0 = ac.currentTime + delay;
    const osc = ac.createOscillator();
    const g = ac.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(1, freq), t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(1, slideTo), t0 + dur);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(gain, t0 + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(g);
    g.connect(ac.destination);
    osc.start(t0);
    osc.stop(t0 + dur + 0.03);
  }

  const sounds = {
    eat: () => tone(660, { type: 'square', dur: 0.08, gain: 0.14, slideTo: 990 }),
    box: () => {
      tone(330, { type: 'triangle', dur: 0.12, gain: 0.2, slideTo: 520 });
      tone(660, { type: 'square', dur: 0.06, gain: 0.1, delay: 0.05 });
    },
    frenzy: () => tone(220, { type: 'sawtooth', dur: 0.35, gain: 0.16, slideTo: 880 }),
    death: () => tone(220, { type: 'triangle', dur: 0.5, gain: 0.22, slideTo: 55 }),
    powerup: () => {
      tone(880, { type: 'sine', dur: 0.1, gain: 0.16 });
      tone(1320, { type: 'sine', dur: 0.12, gain: 0.16, delay: 0.08 });
    },
    ui: () => tone(440, { type: 'sine', dur: 0.06, gain: 0.1 }),
  };

  function play(name) {
    if (muted) return;
    const fn = sounds[name];
    if (fn) fn();
  }

  function toggle() {
    muted = !muted;
    return muted;
  }

  return {
    play,
    toggle,
    get muted() {
      return muted;
    },
  };
}
