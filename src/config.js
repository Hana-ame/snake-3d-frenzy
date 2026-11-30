/**
 * src/config.js
 * ----------------------------------------------------------------
 * 全局常量配置（单一真源）。
 * 供 engine.js / render.js / main.js / test 共同引用。
 *
 * 对应架构图常量：
 *   GRID=16 · TILE=40 · BASE_TICK=420 · MIN_TICK=80
 *   FRENZY: CHAIN=3 · WINDOW=2000ms · DURATION=5000ms
 * ----------------------------------------------------------------
 */

export const CONFIG = {
  /** 网格边长（16 x 16 格） */
  GRID: 16,

  /** 每格像素（40 x 40） */
  TILE: 40,

  /** 等距投影系数（iso: sx=(x-y)*TILE*0.9, sy=(x+y)*TILE*0.45） */
  ISO: {
    X: 0.9,
    Y: 0.45,
  },

  /** 蛇的初始长度 */
  SNAKE_START_LENGTH: 4,

  /** 移动间隔：初始（慢）与最快（ms），分数越高越快 */
  BASE_TICK: 420,
  MIN_TICK: 80,

  /** FRENZY 狂暴模式参数 */
  FRENZY: {
    /** 触发狂暴所需的连击数 */
    CHAIN: 3,
    /** 连击时间窗（ms），窗口内连吃才累加 chain */
    WINDOW: 2000,
    /** 狂暴持续时间（ms） */
    DURATION: 5000,
    /** 狂暴期间分数倍率 */
    MULTIPLIER: 2,
  },

  /** 计分规则 */
  SCORE: {
    /** 每箱基础分 */
    PER_BOX: 10,
    /** 每层连击的额外加成分 */
    CHAIN_BONUS: 5,
  },

  /** 颜色主题 */
  COLORS: {
    BG_TOP: '#14203a',
    BG_BOTTOM: '#0b1020',
    GRID: '#1e2a44',
    GRID_ACCENT: '#2c3f66',
    GRID_BORDER: '#3b82f6',
    SNAKE_HEAD: '#60a5fa',
    SNAKE_BODY: '#2563eb',
    SNAKE_FRENZY: '#ef4444',
    BOX: '#f59e0b',
    BOX_TOP: '#fbbf24',
    BOX_ACCENT: '#b45309',
    HUD_TEXT: '#e2e8f0',
  },

  /** 道具类型（PowerupType） */
  POWERUP_TYPES: {
    /** 加速：短时间内 tick 更快 */
    SPEED: { id: 'SPEED', label: '加速', color: '#22d3ee', duration: 3000, tickFactor: 0.6 },
    /** 护盾：抵挡一次碰撞 */
    SHIELD: { id: 'SHIELD', label: '护盾', color: '#a78bfa', duration: 4000 },
    /** 炸弹：立即清除一段蛇身（危险） */
    BOMB: { id: 'BOMB', label: '炸弹', color: '#ef4444', duration: 0 },
    /** 冰封：短时间内 tick 变慢 */
    ICE: { id: 'ICE', label: '冰封', color: '#93c5fd', duration: 3000, tickFactor: 1.6 },
  },

  /** 道具生成概率（每 tick） */
  POWERUP_SPAWN_CHANCE: 0.06,
  /** 场上同时存在的道具上限 */
  FIELD_POWERUP_MAX: 2,
  /** 场上道具存活时限 ms */
  POWERUP_LIFETIME: 8000,

  /** 难度曲线参数 */
  DIFFICULTY: {
    /** 最高等级 */
    MAX_LEVEL: 10,
    /** 每多少分升一级 */
    SCORE_PER_LEVEL: 50,
    /** 每级递减的移动间隔（ms） */
    TICK_STEP: 34,
  },

  /** localStorage 键名 */
  STORAGE_KEYS: {
    BEST: 'snake3d.best',
    HISTORY: 'snake3d.history',
    TUTORIAL_SEEN: 'snake3d.tutorialSeen',
  },
};

export default CONFIG;
