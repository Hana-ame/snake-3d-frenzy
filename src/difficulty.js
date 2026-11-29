// difficulty.js - 难度曲线（非线性：score^1.2）
// 分数越高，难度等级越高、移动越快、障碍物越容易生成

const MAX_DIFFICULTY = 10;
const OBSTACLE_MIN_SCORE = 20;

// 非线性难度等级：score^1.2 映射到 1-10
function getDifficulty(score) {
  const level = Math.floor(Math.pow(Math.max(score, 0), 1.2) / 8) + 1;
  return Math.min(MAX_DIFFICULTY, Math.max(1, level));
}

// 移动间隔：分数越高越快，下限 60ms
function getTickMs(score) {
  const base = 220 - getDifficulty(score) * 16;
  return Math.max(60, Math.round(base));
}

// 是否生成障碍物：达到阈值后按难度提升概率
function shouldSpawnObstacle(score) {
  if (score < OBSTACLE_MIN_SCORE) return false;
  const chance = (getDifficulty(score) - 1) * 0.06;
  return Math.random() < chance;
}

module.exports = { getDifficulty, getTickMs, shouldSpawnObstacle };
