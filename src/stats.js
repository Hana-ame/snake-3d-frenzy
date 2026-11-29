// 结算统计：吃箱数 / 最大连吃 / FRENZY次数 / 存活时间
const stats = { eaten: 0, maxChain: 0, frenzyCount: 0, survivalTime: 0 };

// 初始化统计对象
export function initStats() {
  stats.eaten = 0;
  stats.maxChain = 0;
  stats.frenzyCount = 0;
  stats.survivalTime = 0;
  return stats;
}

// 每步更新（g 为游戏状态对象）
export function updateStats(g) {
  if (g.eaten !== undefined) stats.eaten = Math.max(stats.eaten, g.eaten);
  if (g.chain !== undefined) stats.maxChain = Math.max(stats.maxChain, g.chain);
  if (g.frenzyCount !== undefined) stats.frenzyCount = Math.max(stats.frenzyCount, g.frenzyCount);
  // 存活时间：优先取 g.tick（帧数），否则每步累加
  if (g.tick !== undefined) stats.survivalTime = g.tick;
  else stats.survivalTime += 1;
}

// 返回统计摘要字符串
export function getStatsSummary() {
  return `吃箱数:${stats.eaten} 最大连吃:${stats.maxChain} FRENZY次数:${stats.frenzyCount} 存活时间:${stats.survivalTime}`;
}
