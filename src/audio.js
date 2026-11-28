// 音效系统：Web Audio API 合成，无外部文件
let ctx = null;

export function initAudio() {
  if (!ctx) ctx = new (window.AudioContext || window.webkitAudioContext)();
  if (ctx.state === 'suspended') ctx.resume();
  return ctx;
}

const tone = (freq, endFreq, dur, type, vol, start = 0) => {
  const t0 = ctx.currentTime + start, o = ctx.createOscillator(), g = ctx.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t0);
  if (endFreq) o.frequency.exponentialRampToValueAtTime(endFreq, t0 + dur);
  g.gain.setValueAtTime(vol, t0);
  g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
  o.connect(g).connect(ctx.destination);
  o.start(t0); o.stop(t0 + dur);
};

export const playEat = () => { if (!ctx) return; tone(660, 990, 0.08, 'square', 0.15); tone(880, 1320, 0.06, 'square', 0.1, 0.05); };
export const playFrenzy = () => { if (!ctx) return; tone(220, 880, 0.5, 'sawtooth', 0.12); tone(440, 1760, 0.4, 'sawtooth', 0.1, 0.1); };
export const playOver = () => { if (!ctx) return; tone(220, 55, 0.6, 'triangle', 0.2); tone(110, 27, 0.7, 'sine', 0.15, 0.15); };
