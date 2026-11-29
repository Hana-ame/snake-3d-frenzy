# Canvas 连线修复记录

## 修复前的问题（实测数据）

`snake-3d-frenzy`（34 节点 / 21 边）：
- 9/21 条连线穿过第三方卡片（43%）
- 2 处卡片重叠（`phase-coding∩op-build`, `phase-review∩op-build`）
- 两条边绕到画布外：`flow-over→flow-start` 走 y=-420，`arch-main→flow-input` 走 x=-200

函数级分解视图（现已并入 `snake-3d-frenzy`，39 节点 / 10 边）：
- 106 处卡片重叠（节点几乎全叠在一起）
- 8/10 条连线穿过卡片

## 修复后

| Room | 节点 | 边 | 卡片重叠 | 严格入卡 | 出界 |
|---|---|---|---|---|---|
| snake-3d-frenzy | 31 | 28 | 0 | 0 | 0 |
| 函数级分解（已并入主 room） | 39 | 10 | 0 | 0 | 0 |

## 做法

1. **分区隔离布局**：FLOW（流程图）/ ARCH（架构图）/ 生命周期链 / REVIEW 清单 各占独立区域，区与区之间留空带作为连线通道。
2. **连线加控制点**：`controlPoints` 最多 12 个，画布绝对坐标。每条需绕行的边按空带手算折线，避免穿卡。
3. **严格校验**：用 Catmull-Rom 采样（渲染器同款插值）逐点验证，零容差——任何一点进入非端点卡片即判失败。
4. **大弧修正**：把绕到画布外的两条边改成贴区边的 L 形路线。

## 可执行组件

合并掉空壳重复项后保留 2 个真正可执行的组件：

| 组件 | 类型 | 配置 |
|---|---|---|
| `tool-pi-agent` | `pi_agent` | baseUrl `127.0.0.1:8099`, provider `sensenova`, model `sensenova-6.8-flash-lite`, toolProfile `full` |
| `tool-elyfn-test` | `elyfn_runner` | baseUrl `127.0.0.1:8099`, fn `game/test` |

删除了 `op-test` / `op-build`（baseUrl 为空的同功能空壳）和 `op-design-link`（并入 `phase-design`）。

## 重要修正：一个 repo = 一个 room

此前错误地把项目拆成 `snake-3d-frenzy` 和 `snake-3d-frenzy-fn` 两个 room，违反了「一个 repo 对应一个 room」的硬约束。

已合并为单一 room `snake-3d-frenzy`：

| 内容 | 节点 | 边 | 注释 |
|---|---|---|---|
| 架构图 + 流程图 + 生命周期 + 审查清单 | 31 | 28 | 7 |
| 函数级分解（y > 5200 区域） | 39 | 10 | 13 |
| **合计** | **70** | **38** | **20** |

同时清理了 `/data/atlas/rooms/` 下 14 个废弃 room 文件（早期设计稿与测试残留），
现在磁盘上只剩 `snake-3d-frenzy` 一个 room。

校验：卡片重叠 0 / 注释遮挡 0 / 连线穿卡 0 / 出界 0。

## 单 room 最终布局（rev 273）

一个 repo = 一个 room `snake-3d-frenzy`，70 节点 / 38 边 / 20 注释。

| 区块 | 节点 | 位置 |
|---|---|---|
| ② 流程图（单行） | 8 | x 1440..4660, y 340..900 |
| ① 架构图（2 行） | 6 | x 0..1300, y 1220..1780 |
| 函数级分解（6 行） | 39 | x 0..3640, y 2200..4780 |
| 🔍 审查清单 | 9 | x 1400..2860, y 5800..6740 |
| ③ 生命周期（竖列）+ 执行组件 | 7 | x 4000..4900, y 5800..8220 |

校验（零容差 Catmull-Rom 采样）：卡片重叠 0 / 注释遮挡 0 / 连线穿卡 0 / 出界 0。

说明：曾尝试用 13 条虚线把架构模块卡连到对应的函数级节点，但 arch 区（2 行）
与 fn 区（6 行）之间任何长连线都必然穿卡（实测 29 处穿卡），故移除。
函数级区块通过注释标题（① config.js 常量模块 … ⑫ tutorial.js 引导）与上方模块卡对应。

## 可执行组件的端到端验证

两个真正可执行的组件（不是打标控件）已实测通过：

### `tool-elyfn-test`（`type: 'elyfn_runner'`）

```
POST http://127.0.0.1:8099/game/test  {"content-type":"application/json"}  body={}
→ {"pass":14,"fail":0,"tests":14}
```

执行结果已回填到卡片 `defaultVars`：
```
fnLastStatus: "pass=14 fail=0"
fnLastResult: {"pass":14,"fail":0,"tests":14}
```

### `tool-pi-agent`（`type: 'pi_agent'`）

```
POST /pi/admin/:room/:node/prompt    → {"ok":true,"status":"running"}
轮询 /pi/admin/:room/:node/state     → status: idle, outputText: "OK"
```

baseUrl 校验：`http://127.0.0.1:8099` 对 `/game/test`（两段路径 POST）和 `/pi/admin/*`
都能正确路由 —— nginx 的 `map $request_method` 规则把 POST 的两段路径转给 elyfn
upstream，`/pi/*` 也已有独立 location。无需 `Host: fn.localhost`。

### 清理

删除 pi-runner 下 46 个测试残留 workspace（`impl-*` / `fix-*` / `debug-*` / `agent-*`）。
游戏仓库 `/mnt/e/snake-game/repo` 不受影响，`npm test` 仍 14/14。

## 设计图与代码一致性核对（第 9 轮）

按「canvas 是设计蓝图」逐项核对，发现并修复两个真实缺陷：

### 缺陷 1：tutorial.js 未被 import（第 8 轮已修）

`main.js` 调用 `shouldShowTutorial()` 但未 import，浏览器报
`Uncaught ReferenceError`，首次加载模块执行中断，新手引导完全失效。

### 缺陷 2：道具双重生成（第 9 轮修复）

| 位置 | 生成实现 |
|---|---|
| `engine.js placeBox()` | 内联生成（默认 1 / 0.18） |
| `powerup.js maybeSpawn()` | 独立实现（默认 2 / 0.18） |

`main.js` 每 tick 调 `maybeSpawn`，两处叠加后实测生成率 **12.6%/tick**，是设计值的近 2 倍。

修复：
- `config.js` 补 `POWERUP_SPAWN_CHANCE=0.06` / `FIELD_POWERUP_MAX=2` / `POWERUP_LIFETIME=8000` 作为单一真源
- `engine.js` 删除 `placeBox` 内联道具生成（`placeBox` 只补箱子）
- 实测：`placeBox` 生成道具 **0 次**；`maybeSpawn` 生成率 **5.88%**（期望 6%）

### 同步修正的过期描述

| 节点 | 原描述 | 修正为 |
|---|---|---|
| `phase-coding` | test 8 用例 | 14 用例 / 16 文件 2300 行 |
| `phase-review` | pass=8 fail=0 | pass=14 fail=0 |
| `phase-iterate` | [ ]音效 [ ]移动端 [ ]难度曲线 | 全部 [✓] |
| `flow-tick` | ts-lastTick >= tickMs | acc >= tickMs（累加器 + 慢动作时间缩放） |

### 架构图补全

游戏有 12 个模块，架构图原本只画了 6 张卡。已补 7 张
（audio / particle / screenfx / powerup / stats / difficulty / tutorial）
和 7 条依赖连线，现在 13 张架构卡与代码一一对应。

## 当前状态（rev 281）

| 项 | 值 |
|---|---|
| 游戏代码 | 16 文件 / 2295 行，`npm test` 14/14 |
| 线上 | Pages HTTP 200，0 运行时错误 |
| Canvas | 77 节点 / 45 边 / 20 注释，单 room |
| 布局校验 | 卡片重叠 0 / 连线穿卡 0 / 出界 0 |
| elyfn CI | pass=14 fail=0 |
