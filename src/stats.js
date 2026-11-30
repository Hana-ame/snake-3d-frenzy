/**
 * src/stats.js
 * ----------------------------------------------------------------
 * 统计与持久化（localStorage）。
 *
 * 导出符号：
 *   createStats() → { record(state), save(), load(), best, history }
 *
 * 键名取自 CONFIG.STORAGE_KEYS（BEST / HISTORY）。
 * 环境无 localStorage（如 node 测试）时静默降级，不抛错。
 * ----------------------------------------------------------------
 */

import CONFIG from './config.js';

const MAX_HISTORY = 10;

export function createStats() {
  const keys = CONFIG.STORAGE_KEYS;
  let best = 0;
  let history = [];

  /** 从 localStorage 恢复 */
  function load() {
    try {
      const b = localStorage.getItem(keys.BEST);
      best = b ? parseInt(b, 10) || 0 : 0;
      const h = localStorage.getItem(keys.HISTORY);
      history = h ? JSON.parse(h) : [];
      if (!Array.isArray(history)) history = [];
    } catch {
      /* localStorage 不可用 */
    }
    return { best, history };
  }

  /**
   * 记录一局结果：更新最高分、推入历史（最多 MAX_HISTORY 条）。
   * 纯内存操作，需显式 save() 落盘。
   */
  function record(state) {
    const score = state?.score ?? 0;
    if (score > best) best = score;
    const entry = {
      score,
      eaten: state?.stats?.eaten ?? 0,
      maxChain: state?.stats?.maxChain ?? 0,
      frenzyCount: state?.stats?.frenzyCount ?? 0,
      survivalMs: state?.stats?.survivalTime ?? 0,
      cause: state?.deathCause ?? null,
      at: Date.now(),
    };
    history = [entry, ...history].slice(0, MAX_HISTORY);
    return { best, history };
  }

  /** 写入 localStorage */
  function save() {
    try {
      localStorage.setItem(keys.BEST, String(best));
      localStorage.setItem(keys.HISTORY, JSON.stringify(history));
    } catch {
      /* localStorage 不可用 */
    }
    return { best, history };
  }

  return {
    record,
    save,
    load,
    get best() {
      return best;
    },
    get history() {
      return history;
    },
  };
}
