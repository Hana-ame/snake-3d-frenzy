// 道具系统：定义道具类型、效果与随机生成

/** 道具类型枚举 */
export const PowerupType = {
  SPEED: 'SPEED',   // 速度：临时加速，移动间隔缩短
  SHIELD: 'SHIELD', // 护盾：抵挡一次撞墙/撞身
  BOMB: 'BOMB',     // 炸弹：清除场上食物
  ICE: 'ICE',       // 冰冻：冻结敌人短暂时间
};

/** 道具效果与持续时间配置（对象定义） */
const EFFECTS = {
  [PowerupType.SPEED]: {
    duration: 5000,
    apply: (g) => { g.speedBoost = true; },
  },
  [PowerupType.SHIELD]: {
    duration: 8000,
    apply: (g) => { g.shield = true; },
  },
  [PowerupType.BOMB]: {
    duration: 0,
    apply: (g) => { g.foods = []; },
  },
  [PowerupType.ICE]: {
    duration: 3000,
    apply: (g) => { g.frozen = true; },
  },
};

/** 道具类 */
export class Powerup {
  constructor(type, x, y, duration = EFFECTS[type]?.duration ?? 3000) {
    this.type = type;
    this.x = x;
    this.y = y;
    this.duration = duration;
    this.expiresAt = Date.now() + duration;
  }
}

/** 应用道具效果 */
export function applyPowerup(g, type) {
  const cfg = EFFECTS[type];
  if (!cfg) return false;
  cfg.apply(g);
  if (cfg.duration > 0) {
    g.activePowerup = { type, expiresAt: Date.now() + cfg.duration };
  }
  return true;
}

/** 随机生成一个道具（放在与蛇身不重叠的空白格） */
export function spawnPowerup(g, cols, rows) {
  const types = Object.values(PowerupType);
  const type = types[Math.floor(Math.random() * types.length)];
  let x, y, tries = 0;
  do {
    x = Math.floor(Math.random() * cols);
    y = Math.floor(Math.random() * rows);
    tries++;
  } while (g.snake.some(s => s.x === x && s.y === y) && tries < 50);
  return new Powerup(type, x, y);
}
