# Angry Snake 3D · 狂暴贪吃蛇

> 3D 等距视角的贪吃蛇吃箱子小游戏，连吃触发 **FRENZY 狂暴模式**。
> 纯前端、零依赖、静态可部署 —— 依据 Atlas 架构蓝图 `snake-3d-frenzy` 实现（架构图 / 流程图 / 生命周期 / 审查清单 / 函数级分解，全部在同一 room 内）。

**在线可玩（GitHub Pages）**：<https://hana-ame.github.io/snake-3d-frenzy/>

---

## ✨ 功能特性

- **16×16 等距网格**（2:1 菱形投影），深色霓虹主题
- **蛇**：初始长度 4，朝 +x；每 tick 移动一格；吃箱身体 +1、分数 +10；未吃则尾部弹出
- **FRENZY 狂暴**：连击窗口内 3 连吃触发，持续 5s，分数 ×2、蛇身发红、屏幕泛红 + 闪白 + 震动
- **道具**（4 种，场上最多 2 个，带存活时限）：
  - 🌀 **SPEED 加速** — 移动间隔 ×0.6，持续 3s
  - 🛡 **SHIELD 护盾** — 免死一次
  - 💣 **BOMB 炸弹** — 清空全场箱子 + 加分
  - ❄ **ICE 冰封** — 移动间隔 ×1.6，持续 3s
- **难度曲线**：分数越高等级越高、移动越快（`difficulty.js`）
- **音效 / 粒子 / 屏幕特效**：WebAudio 合成音效、吃箱爆散 / 尘土 / FRENZY 火花粒子、震动 / 闪白 / 慢动作
- **统计持久化**：localStorage 保存最高分与历史
- **新手引导**：首次进入自动展示操作说明
- **输入**：方向键 + WASD、移动端滑动、P / 空格暂停
- **响应式**：DPR 处理、全屏自适应

---

## 🕹 操作说明

| 操作 | 键位 |
|---|---|
| 移动 | 方向键 `↑↓←→` 或 `W A S D` |
| 暂停 / 继续 | `P` 或 `Space` |
| 移动端 | 在画面上**滑动**控制方向 |

> 撞墙或撞到自己 = 游戏结束；护盾可挡一次。

---

## 📦 安装与运行

零依赖，克隆后任选一种方式：

```bash
npm start                 # 方式一：python3 -m http.server 8080
npx serve .               # 方式二：静态服务器
# 然后浏览器打开 http://localhost:8080
```

运行测试：

```bash
npm test                  # node --test（引擎纯函数 11 用例）
```

---

## 🧩 架构

模块依赖链（与 Atlas 蓝图一致：`config → engine → iso → render → main`）：

```
config.js ──常量──► engine.js ──状态──► render.js ──render()──► main.js
   │                  │                     ▲                        ▲
   │                  └──纯函数──► test/    │ iso(x,y)                │
   └──► difficulty.js ◄──────────────────┘   iso.js                  │
                                                                    │
   audio.js · particle.js · screenfx.js · powerup.js · stats.js      │
   tutorial.js · difficulty.js ──────────────────────────────────────┘
```

### 模块一览

| 模块 | 导出符号 | 职责 |
|---|---|---|
| `config.js` | `CONFIG` | 全局常量单一真源（网格 / 速度 / FRENZY / 计分 / 颜色 / 道具 / 难度 / 存储键） |
| `engine.js` | `createGame` `step` `placeBox` `setDir` `isCollision` | 纯函数引擎：移动 / 碰撞 / 吃箱 / FRENZY / 道具效果 |
| `difficulty.js` | `getDifficulty` `getTickMs` `shouldSpawnObstacle` | 难度曲线（纯函数，可单测） |
| `iso.js` | `gridToScreen` `drawIsoTile` `shade` | 等距投影（2:1 菱形）与方块绘制原语 |
| `render.js` | `createRenderer` | Canvas 渲染：网格 / 蛇 / 箱子 / 道具 / 粒子 / FRENZY 特效挂载 |
| `audio.js` | `createAudio` | WebAudio 合成音效（eat/box/frenzy/death/powerup/ui） |
| `particle.js` | `createParticles` | 粒子系统（eat 爆散 / dust 尘土 / frenzy 火花） |
| `screenfx.js` | `createScreenFx` | 屏幕特效（shake / flash / slowmo / bomb） |
| `powerup.js` | `createPowerups` | 道具掉落与拾取（4 种，上限 2，存活时限） |
| `stats.js` | `createStats` | 统计与持久化（localStorage 最高分 / 历史） |
| `tutorial.js` | `shouldShowTutorial` `markTutorialSeen` `showTutorial` `hideTutorial` | 新手引导（首次进入 + localStorage 标记） |
| `main.js` | —（入口） | DOM / 主循环 / 输入 / 状态机 / HUD / 组装全部模块 |

### 关键常量

| 常量 | 值 |
|---|---|
| `GRID` | 16 |
| `TILE` | 40 |
| `BASE_TICK` / `MIN_TICK` | 420ms / 80ms |
| `FRENZY.CHAIN / WINDOW / DURATION` | 3 / 2000ms / 5000ms |
| 道具 | SPEED / SHIELD / BOMB / ICE |

---

## 🎯 设计目标对齐

本项目按 Atlas 蓝图 `snake-3d-frenzy` 实现 —— 一个 repo 对应一个 room，模块视图与函数级分解都在该 room 内：

- **①–④** `config.js` `engine.js` `render.js` `iso.js` ✅
- **⑤** `audio.js`（`initAudio` / `playEat` / `playFrenzy` / `playOver`）✅
- **⑥** `particle.js`（`Particle` / `ParticleSystem` / `spawnBurst` / `spawnFrenzy`）✅
- **⑦** `screenfx.js`（`shakeScreen` / `flashScreen` / `frenzyEdge`）✅
- **⑧** `stats.js`（`initStats` / `updateStats` / `getStatsSummary`）✅
- **⑨** `powerup.js`（`PowerupType` / `Powerup` / `applyPowerup` / `spawnPowerup`）✅
- **⑩** `difficulty.js`（`getDifficulty` / `getTickMs`）✅
- **⑪** `main.js`（`startGame` / `updateHud` / `loop`）✅
- **⑫** `tutorial.js`（`showTutorial` / `checkTutorial`）✅

### 测试覆盖

`test/engine.test.mjs`（`node --test`）11 用例：初始状态 / 移动 / 吃箱加分加长 / 撞墙 / 撞自己 /
FRENZY 触发 / SHIELD 免死 / 纯函数不修改入参 / `isCollision` / `setDir` 禁回头 / 道具速度。

---

## 💾 持久化（localStorage）

| 键 | 含义 |
|---|---|
| `snake3d.best` | 最高分 |
| `snake3d.history` | 历史对局记录 |
| `snake3d.tutorialSeen` | 新手引导是否已看 |

---

## 🚀 部署（GitHub Pages）

仓库内已含 `.github/workflows/pages.yml`，推送 `main` 分支自动构建并发布到：

```
https://hana-ame.github.io/snake-3d-frenzy/
```

零依赖纯静态，无需构建步骤。本地预览可用 `npm start`。

---

## 📁 目录结构

```
snake-3d-frenzy/
├── index.html              # 入口（canvas + HUD + 三层覆盖）
├── css/style.css           # 全屏深色主题 + HUD + 移动端媒体查询
├── src/
│   ├── config.js           # 全局常量
│   ├── engine.js           # 纯函数游戏引擎
│   ├── difficulty.js       # 难度曲线
│   ├── iso.js              # 等距投影
│   ├── render.js           # Canvas 渲染
│   ├── audio.js            # WebAudio 音效
│   ├── particle.js         # 粒子系统
│   ├── screenfx.js         # 屏幕特效
│   ├── powerup.js          # 道具系统
│   ├── stats.js            # 统计持久化
│   ├── tutorial.js         # 新手引导
│   └── main.js             # 入口组装
├── test/engine.test.mjs    # 引擎纯函数测试（11 用例）
├── .github/workflows/pages.yml  # GitHub Pages 发布
└── package.json
```

---

## 📄 License

MIT
