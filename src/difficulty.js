/**
 * src/difficulty.js
 * ----------------------------------------------------------------
 * 难度曲线（设计模块 ⑩ difficulty.js）
 *
 * 纯函数，无 DOM 依赖，可在 node 下 import 测试。
 * 全部参数取自 CONFIG.DIFFICULTY（单一真源）：
 *   MAX_LEVEL · SCORE_PER_LEVEL · TICK_STEP
 * 以及 CONFIG.BASE_TICK / MIN_TICK。
 *
 * 导出符号：
 *   getDifficulty(score, cfg)  → 难度等级 1-10（分数越高越高）
 *   getTickMs(score, cfg)      → 当前移动间隔（ms，分数越高越快，下限 MIN_TICK）
 *   shouldSpawnObstacle(score, cfg) → 是否达到障碍生成概率（供后续动态障碍使用）
 * ----------------------------------------------------------------
 */

import CONFIG from './config.js';

/** 障碍生成起始分数阈值（与 DIFFICULTY 联动） */
const OBSTACLE_MIN_SCORE = 20;

/**
 * 难度等级：每 SCORE_PER_LEVEL 分升一级，封顶 MAX_LEVEL。
 * @param {number} score
 * @param {object} [cfg]
 * @returns {number} 1..MAX_LEVEL
 */
export function getDifficulty(score, cfg = CONFIG) {
  const d = cfg.DIFFICULTY;
  const level = Math.floor(Math.max(score, 0) / d.SCORE_PER_LEVEL) + 1;
  return Math.min(d.MAX_LEVEL, Math.max(1, level));
}

/**
 * 移动间隔：等级越高越快，下限 MIN_TICK。
 * @param {number} score
 * @param {object} [cfg]
 * @returns {number} ms
 */
export function getTickMs(score, cfg = CONFIG) {
  const d = cfg.DIFFICULTY;
  const base = cfg.BASE_TICK - (getDifficulty(score, cfg) - 1) * d.TICK_STEP;
  return Math.max(cfg.MIN_TICK, Math.round(base));
}

/**
 * 是否生成障碍物：达到阈值后按难度提升概率（后续轮动态障碍用）。
 * @param {number} score
 * @param {object} [cfg]
 * @returns {boolean}
 */
export function shouldSpawnObstacle(score, cfg = CONFIG) {
  if (score < OBSTACLE_MIN_SCORE) return false;
  const chance = (getDifficulty(score, cfg) - 1) * 0.06;
  return Math.random() < chance;
}

export default { getDifficulty, getTickMs, shouldSpawnObstacle };
