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

## 第二轮：注释带冲突与起点回勾（2026-11-30）

第一轮修复后仍有 9 条边穿注释、3 条边穿卡片。逐条实测定位到两类根因。

### 根因一：Catmull-Rom 起点切向回勾

`arch-engine` 起点在其右缘 (820,1330)，而第一个控制点设为 (650,930) —— 在起点左侧。
Catmull-Rom 用前后点决定切向，起点段直接向左甩出，曲线横向冲到 x=470~744，
正好扫过注释①「架构图」的底部（y 1050-1140, x 0-1000）。

同类问题：`arch-iso→arch-render`、`arch-main→arch-particle` 完全无控制点，
两点间直线穿过中间卡片。

修法：
- 第一个控制点必须放在起点的「出线方向」上，不能反向。改为 (890,1170) 这类起点正上方，
  同时让整条路径走 x=1340 竖井 + y=620 横向通道。
- 无控制点的短边补两段 waypoint，走行间空档 y=1500（arch 区两行之间的 120px 通道）。

### 根因二：注释带与卡片的通道被算错

各区块标题注释（26px 白字、色块底）占据了卡片行之间的空隙：

| 注释 | 覆盖范围 |
|---|---|
| ① 架构图 | x 0-1000, y 1050-1140 |
| ② 流程图 | x 1440-2840, y 100-190 |
| ③ 生命周期 | x 1400-2700, y 1100-1190 |
| 游戏架构图 13 条 | y 1970-2155 整条横带 |

而 arch 第一行卡片顶边 y=1220、注释③ 底边 1190 —— 只剩 30px，任何从下方上来的
曲线都会切进去。此前按「y=1155 走中间」画，等于直接铺在注释③ 上。

修法：不再试图挤窄缝，改为走确定存在的宽通道：
- arch 两行之间 y=1500（高 120px）
- arch 第二行下方 y=1855（注释带顶 1970，高 115px）
- flow 第一行下方 y=620（第一行底 560、flow-over 顶 680，高 120px）
- flow 上方 y=250（注释② 底 190、卡片顶 340，高 150px）
- fn 区竖向走 x=400（x 0-320 与 x 520-840 两列之间）

### 判定方法

不能靠肉眼。用与渲染器一致的 Catmull-Rom 采样（每段 96 点），
对节点矩形和内边距 1px 的注释矩形做逐点命中判定：

```
逐点落在 rect 内 → 记为穿越
排除 source / target 自身
```

同一脚本对 50 条边全量跑，附带打印每条边的控制点，便于复核。

### 结果

| 指标 | 修复前 | 修复后 |
|---|---|---|
| 穿卡片（节点）边 | 3 | **0** |
| 穿注释边 | 9 | **0** |
| 连线总数 | 50 | 50 |

涉及重画的边：
- arch-iso → arch-render：补 2 waypoint 走 y=1500
- arch-main → arch-particle：补 2 waypoint 走 y=1500
- arch-main → flow-render：4 点绕行（y=1855 下行 → x=3260 上行 → y=1000 进入）
- arch-engine → flow-move：4 点（x=1340 竖井 → y=620 通道 → 从右侧进 flow-move）
- arch-engine → flow-collide：4 点走 y=620
- arch-engine → flow-eat：4 点走 y=620
- arch-render → flow-render：5 点（y=1480 → x=3300 竖井 → y=620 通道 → x=4300 上行）
- flow-start → flow-tick：跳线由 y=170 移到 y=250，避开注释②
- fn-config-grid → fn-render：3 点走 x=400 竖井

### 结论

连线穿过卡片/注释全部归零。canvas 现有 85 节点 / 50 边 / 20 注释，
无节点重叠、无注释遮挡。

## 第三轮：边 × 边交叉（2026-11-30）

前两轮只检查了「边 vs 卡片」「边 vs 注释」，没查「边 vs 边」。
本轮补测：50 条边两两求交（排除共享端点的正常汇合），查出 33 处真正交叉。

### 聚簇定位

| 交点区域 | 处数 | 主要涉及 |
|---|---|---|
| y≈600 | 10 | arch-engine→flow-* 与 flow 区内部边 |
| y≈1500 | 15 | arch-render→flow-render 与 arch-main 的 5 条上行边 |
| y≈1000 | 2 | flow-over→flow-start |
| y≈1200 | 3 | arch-main→flow-input 与 arch-engine→flow-* |
| y≈2600-3300 | 3 | fn-config-*→fn-step 与 fn-config-grid→fn-render |

### 根因

1. 第二轮为了避开卡片，把多条边塞进同一通道（y=1500 有 6 条、y=620 有 5 条），
   导致同通道内相互交叉 —— 这是上一轮修复引入的副作用。
2. arch-main 位于第二行中间（x 960-1300），却有 5 条边要连到第一行。
   由于边只能从 source 右缘连到 target 左缘（无 handle 支持），
   从中间出发向左右两侧分叉，与横穿线必然相交。

### 拓扑必然性分析

对跨行边提取「起点 x 顺序」与「终点 x 顺序」，二者相反的即为拓扑必然交叉：
共 5 对，其中 4 对由单条边 arch-engine→arch-difficulty 制造
（起点 x=820、终点 x=2400，横穿整个 arch 区）。

### 本轮修复

- arch-engine→arch-difficulty：改走下方 y=1830/1860 通道，
  4 点路径 (900,1340)(900,1830)(1100,1860)(2650,1860)。
  打破 4 对必然交叉。
- arch-render→flow-render：不再走 y=620 通道，改为最右侧
  x=4700 竖井，(1340,1480)(3400,1480)(4700,1480)(4700,450)。打破 5 处交叉。

### 结果（如实）

| 指标 | 修复前 | 修复后 |
|---|---|---|
| 穿卡片 / 穿注释边 | 0 | **0** |
| 边 × 边交叉 | 33 | **23（-30%）** |
| 连线总数 | 50 | 50 |

剩余 23 处的分布：flow 区 14、arch 区 6、fn 区 3。

### 未继续压低的原因（不是遗漏，是约束）

- 尝试给 arch-engine→flow-* 三条边分配不同车道（y=580/640/660），
  交叉数不变且新增 2 处穿卡（flow-start/flow-input 卡片、注释③），已放弃。
- 尝试改 arch-main→flow-input 竖井（x=1360→1600/1900/2050/2100），
  交叉恒为 23 且均引入穿卡，已放弃。
- 剩余交叉主要源于无 handle 支持这一限制：所有边固定
  source 右缘中点 → target 左缘中点。arch-main 在行中位置，
  其上行边与横穿边在拓扑上无法同时避免相交。

### 若要进一步降低

需要以下任一能力（当前都不具备）：
- 边支持 sourceHandle / targetHandle（从卡片顶/底出线）
- 允许边从卡片左侧出发
- 节点换位（把 arch-main 移到行首或行尾）

## 第四轮：功能调用图补全（2026-11-30）

前三轮的检查维度都是「几何」：边穿卡片、边穿注释、边×边交叉。
本轮转向「语义完整性」，查出 42 个孤立节点（无任何连线），占 85 节点的 49%。

### 问题

函数级分解区（fn，39 个节点）中 29 个没有任何连线：
setDir / drawGrid / drawSnake / drawBox / initAudio / playEat / playFrenzy /
playOver / Particle / ParticleSystem / spawnBurst / spawnFrenzy / shakeScreen /
flashScreen / frenzyEdge / initStats / updateStats / getStatsSummary /
PowerupType / Powerup / applyPowerup / spawnPowerup / getDifficulty /
getTickMs / startGame / updateHud / loop / showTutorial / checkTutorial

也就是说这张「函数级分解」图只画了函数清单，没有画出谁调用谁 —— 架构图缺了调用关系。

### 依据（不是臆造）

连线依据来自源码实测，两类硬证据：

1. main.js 的 import 语句：
     engine.js   ← createGame, step, setDir, isCollision
     iso.js      ← gridToScreen
     render.js   ← createRenderer
     audio.js    ← createAudio
     particle.js ← createParticles
     screenfx.js ← createScreenFx
     powerup.js  ← createPowerups
     stats.js    ← createStats
     tutorial.js ← shouldShowTutorial, markTutorialSeen, showTutorial, hideTutorial

2. 模块间内部 import：
     engine.js ← getTickMs（from difficulty.js）
     render.js ← gridToScreen, drawIsoTile（from iso.js）

另核对了 39 个 fn 节点各自的函数确实定义在声称的源文件里（全部相符）。

### 新增连线（40 条）

按调用链分组：

    main 入口链   fn-loop→{step,updatehud,setdir}
                  fn-start→{create,updatehud,initaudio,initstats,showtut}
    HUD 依赖      fn-updatehud→{getdiff,gettick,statsummary}
    engine 内部   fn-step→{getdiff,gettick,applyp,spawnp,placebox}
    render 内部   fn-render→{drawgrid,drawsnake,drawbox} · fn-draw*→fn-iso
    render 配置   fn-render→{config-grid,config-tile} · fn-iso→config-tile
                  fn-drawgrid→config-grid
    audio 分发    fn-initaudio→{playeat,playfrenzy,playover}
    particle      fn-particle→burst · fn-system→{particle,burst}
    screenfx      fn-shake→{flash,frenzyfx,edge}
    stats         fn-initstats→updatestats→statsummary
    powerup       fn-ptype→powerup→applyp · fn-spawnp→powerup
    tutorial      fn-showtut→checktut

### 代价与修法

边数 50→90。裸连（无控制点）导致穿卡 17 条、交叉 83 处，全部重画：

- 15 条用通道搜索求解（fn 区内外车道 y=2180..4900、x=-100..4000）
- 3 条原无解的（fn-step→getdiff/gettick 被 fn-render/fn-drawgrid 挡住、
  fn-start→initstats 擦 fn-getdiff）用区外绕行解决
- 8 条经全局贪心重优化
- 2 条被优化器误伤（flow-render→flow-tick 被拉到 y=4100）手工纠正

### 结果

| 指标 | 补边前 | 补边后 |
|---|---|---|
| 节点数 | 85 | 85 |
| 连线数 | 50 | **90** |
| 孤立节点 | 42（49%） | **13（15%）** |
| 穿卡片/穿注释边 | 0 | **0** |
| 边×边交叉 | 23 | 57 |

剩余 13 个孤立节点：12 个 review-* 测试结果卡 + 1 个 doc-*。
这些是「结果汇报」性质，本就没有调用关系，孤立合理，不补边。

### 交叉数为何上升

边数从 50 翻到 90（+80%），fn 区是 39 节点 4 列交错密格，
任何跨格长边都难免与被穿过区域的边相交。
交叉从 23→57（+148%），相对边数增长属超线性但同数量级。

### 可继续优化但收益有限

fn 区若要进一步降交叉，需要重排节点网格（把高连接度节点
如 fn-step / fn-render / fn-loop 移到网格边缘或中央交通位置）。
这是布局重构，不是路径调参，需单独一轮。

## 第五轮：设计文档与源码一致性（2026-11-30）

前四轮都在优化「图形几何」。本轮转向架构图的根本价值：canvas 上写的设计是否与真实源码一致。逐节点把 canvas 声明的 API 与源码导出符号做机器比对。

### 查到 4 类 5 处失真

| 节点 | canvas 原文 | 真实源码 | 类型 |
|---|---|---|---|
| arch-engine | createGame/step/placeBox/setDir | 另有 isCollision | 漏项 |
| arch-render | render(canvas,ctx,g,anim) | createRenderer(canvas,CONFIG) → {draw,...} | 签名错 |
| arch-audio | → {play, mute, toggle} | → {play, toggle, muted} | 命名错 |
| arch-screenfx | → {trigger, update, apply} | → {trigger, update, timeScale} | 含已删代码 |
| arch-config | 7 个常量 | 实际 20+ 项配置 | 严重漏项 |

其中 arch-screenfx 的 apply 是在此前修复中删除的死代码，canvas 却没同步 —— 说明「文档节点」也需要跟着代码改动一起维护。

arch-render 的签名错误最严重：图上写的是 render(...)，而实际调用是 renderer.draw(renderState, animMs)，且 API 还漏了 setParticles/setFx。

### arch-config 补齐

原节点只有 GRID/TILE/BASE_TICK/MIN_TICK/FRENZY 三项，真实 config.js 含：

    FRENZY: CHAIN/WINDOW/DURATION/MULTIPLIER
    ISO: X/Y · SNAKE_START_LENGTH
    SCORE: PER_BOX/CHAIN_BONUS
    POWERUP: SPAWN_CHANCE/MAX/LIFETIME/4 种道具参数
    DIFFICULTY: MAX_LEVEL/SCORE_PER_LEVEL/TICK_STEP
    STORAGE_KEYS

### arch-test 修正

原写「test/engine.test.mjs 8 用例」，实际是 test/ 目录下 35 用例 / 8 模块：
engine 10 · difficulty 5 · particle 4 · screenfx 4 · tutorial 4 · audio 3 · stats 3 · powerup 2

### flow-render 修正

原写 render(canvas,ctx,g,anim)，实际：
先 renderer.setFx(震动/闪白/timeScale)，再 renderer.draw(renderState, animMs)；
粒子由 renderer 委托 particles.draw(ctx)，在 shake 变换内绘制。

### 自动校验脚本

不靠肉眼。对 12 个 arch 节点逐个：
1. 读对应源文件，抓 export 的符号列表
2. 从 canvas body 里抓声明的标识符（xxx( 形式与 {a,b,c} 形式）
3. 求差集 —— canvas 提到但源码里找不到的就是失真

结果：12 个 arch 节点全部通过，canvas 声明的 API 与源码导出完全一致。

### 本轮结论与反思

架构图的几何再漂亮，如果图上写的函数名/签名/参数与代码不符，它给出的就是错误信息。前四轮一直在修「线怎么画」，这一轮才发现「线上写的字」没跟代码同步 —— 尤其是 screenfx.apply 这种自己删掉的死代码还留在图上。

约定：改代码 → 同步改对应 canvas arch/fn 节点，与 review 节点回填并行。

### 一并记录：fn 区网格重排实验失败

本轮原计划重排 fn 区网格（39 节点）以降低边交叉，做了两次实验都失败：

1. 按模块分列 + 调用深度自上而下，6 列 × 7 行规整网格，fn 边直连：
   穿卡 34 条、交叉 137 处（当前 0 / 57）—— 更差。
2. 按度数中心性（step 11、render 8、iso 6 等枢纽放中央），同样直连：
   穿卡 34 条、交叉 206 处 —— 更差。

原因：当前布局虽不规则（10 列 × 15 行、大量空位），但正是这些错位让
绕行控制点有空间。改成规整密排后，边只能直连，必然穿卡；再加绕行
则交叉反弹。结论：fn 区重排是**收益为负**的方向，不做。

## 第六轮：fn 节点依赖声明核实（2026-11-30）

第五轮修了 arch 层的 API 声明。本轮把同一套「图上写的字是否属实」的检查下沉到 fn 层：39 个函数节点的 body 里写的「依赖」是否正确。

### 起点：只有 7 个节点写了依赖，且多数不准

先抽查这 7 个，发现两类问题：

1. 符号名写错/写泛：图上写「依赖: iso」，实际调用的是 gridToScreen()（iso.js 的导出名是 gridToScreen，不是 iso）。图上写「mix」，源码里根本没有 mix 这个函数。
2. 凭印象写：fn-step 写「依赖: GRID, FRENZY_*, MIN_TICK, BASE_TICK」，实测 step() 函数体内 GRID / MIN_TICK / BASE_TICK 各出现 0 次。

### fn-step 的真实情况（最典型）

step() 不直接引用任何 CONFIG 常量，所有配置经 state 传入：

    s.cfg.FRENZY.{CHAIN, WINDOW, DURATION, MULTIPLIER}
    s.cfg.SCORE.{PER_BOX, CHAIN_BONUS}
    s.grid（这是状态字段，不是 GRID 常量）

调用的是 expireEffects() / placeBox() / withEvents() 三个内部函数。图上原来那句「依赖: GRID, FRENZY_*, MIN_TICK, BASE_TICK」四个里三个是错的。

### 实测得到的真实依赖表

逐个函数提取函数体内实际出现的 cfg./CONFIG. 路径与外部调用：

| 节点 | 真实依赖 |
|---|---|
| fn-create | cfg.GRID, cfg.SNAKE_START_LENGTH, cfg.BASE_TICK；调用 placeBox |
| fn-step | s.cfg.FRENZY.*, s.cfg.SCORE.*, s.grid；调用 expireEffects/placeBox/withEvents |
| fn-render | cfg.COLORS.{BG_TOP,BG_BOTTOM,GRID,GRID_ACCENT,GRID_BORDER}, cfg.TILE, cfg.POWERUP_TYPES；调用 gridToScreen/drawIsoTile |
| fn-drawgrid | cfg.COLORS.{GRID,GRID_ACCENT,GRID_BORDER}；调用 gridToScreen/drawIsoTile |
| fn-drawsnake | cfg.COLORS, cfg.TILE；调用 gridToScreen/drawIsoTile |
| fn-drawbox | cfg.COLORS, cfg.TILE；调用 gridToScreen/drawIsoTile |
| fn-iso | 经参数传入的 cfg.TILE / cfg.ISO.{X,Y}，函数内自带默认值 40/0.9/0.45 |
| fn-getdiff | cfg.DIFFICULTY.{MAX_LEVEL, SCORE_PER_LEVEL} |
| fn-gettick | cfg.DIFFICULTY, cfg.BASE_TICK, cfg.MIN_TICK |
| fn-spawnp | cfg.POWERUP_SPAWN_CHANCE, cfg.FIELD_POWERUP_MAX, cfg.POWERUP_TYPES |
| fn-applyp | g.cfg.POWERUP_TYPES.{SPEED,SHIELD,BOMB,ICE} |
| fn-ptype | CONFIG.POWERUP_TYPES（含 color/duration/tickFactor） |
| fn-initstats | CONFIG.STORAGE_KEYS.{BEST, HISTORY} |
| fn-updatestats | CONFIG.STORAGE_KEYS |
| fn-showtut / fn-checktut | 模块级 const KEY = CONFIG.STORAGE_KEYS.TUTORIAL_SEEN |

### 补齐范围

原本只有 7 个节点写依赖，本轮补齐到 16 个。新增依赖声明的 9 个：
fn-getdiff / fn-gettick / fn-spawnp / fn-applyp / fn-ptype / fn-initstats / fn-updatestats / fn-showtut / fn-checktut

### 校验方法

两条脚本，递进：

1. 粗校验：声明的 cfg.X.Y 叶子名是否在该节点映射的源文件里出现过 → 16/16 通过
2. 严格校验：是否真在对应函数体内出现 → 12/15 通过，3 个告警

3 个告警逐个查证后确认是脚本误报，但暴露了声明措辞不精确：

- fn-iso：写 cfg.TILE，实际代码是 cfg.TILE ?? 40（带默认值），符号确实存在
- fn-showtut/fn-checktut：CONFIG.STORAGE_KEYS.TUTORIAL_SEEN 是在模块顶层 const KEY = ... 求值，不在函数体内

已把措辞改成「模块级 const KEY = ...（模块顶层求值，非函数内引用）」，并给 fn-iso 补上默认值说明。修正后 15/15 全部通过。

### 结论

架构图的 fn 层原来是一堆「凭印象写的依赖」。这批错漏的共同点：
写的是模块名（iso）而不是函数名（gridToScreen）；
写的是直觉上该依赖的常量而不是代码里真正引用的。

## 第七轮：flow 节点流程描述核实（2026-11-30）

第五、六轮核实了 arch 层 API 与 fn 层依赖。本轮核实 flow 层（8 个执行流程节点）—— 这是整个架构里最像流程图的部分，但只有 8 个节点、每节点一两行字，几乎全是关键词，缺具体语义。

### 第一步：现有断言是否属实

把 8 个节点 body 里的每一句拆成可验证断言，逐条对源码核实，12 条全部属实（flow-start 的 createGame、flow-tick 的 acc>=tickMs 与 guard<4、flow-render 的 setFx 在 draw 之前等）。

结论：这层「说的对不对」没问题，问题是「说的太少」。

### 第二步：补全遗漏的 7 个关键事实

1. dt 上限 50ms：dt = Math.min(50, now - lastAnim)，防切标签页后暴走
2. 每 tick 后调 powerups.maybeSpawn(state) —— 道具掉落发生在 loop 里，不在 step 里
3. 每 tick 后调 dispatchEvents(state) —— 音效/粒子/特效统一在此分发
4. 渲染用插值：renderState = interpState(prevState, state, t)，t = min(1, acc/tickMs)；死亡时不插值
5. HUD 用 updateHud(gameNow + acc) —— 用累加器平滑，不是 state.now
6. 游戏结束走 endGame()，由 loop 在 step 返回 !alive 时调用，非 step 内部
7. endGame 延迟 700ms 才显示 over overlay

### 第三步：补全后 8 个节点的写法

改成「函数签名 + 文件行号 + 分步说明 + 关键常量」。例如 flow-tick：

    loop(now) 内的时间累加（main.js L195-218）
    1. dt = Math.min(50, now - lastAnim)  ← 上限 50ms 防切标签页后暴走
    2. ts = screenfx.update(dt/1000)      ← slowmo 时间缩放
    3. animMs += dt * ts                  ← 渲染动画相位同步缩放
    4. acc += dt * ts                     ← 累加器也随缩放
    5. while (acc >= state.tickMs && state.alive && guard < 4)
         acc -= tickMs；gameNow += tickMs
         state = step(state,{now:gameNow})
         state = powerups.maybeSpawn(state)   ← 道具掉落
         state = dispatchEvents(state)        ← 音效/粒子/特效
         guard += 1；若死亡 → endGame() 并 break
    单帧最多追 4 个 tick（guard<4）防卡顿

### 第四步：修正一处语义误导

flow-collide → flow-eat 原来画成两个独立阶段串联。实际上它们在 step() 同一个函数内顺序执行：碰撞未命中才继续吃箱判定。已把标题改为「碰撞? （step 内分支 1）」「吃箱? （step 内分支 2）」并在 body 注明。

### 校验

两级脚本：
1. 函数名 + 行号是否在源码存在 → 8/8 通过
2. 行号指向的内容是否真是所述函数 → 逐条比对首尾行：
   main.js L156 = function startGame()
   main.js L195 = function loop(now)
   engine.js L182 = export function step(state, input = {})
   main.js L175 = function endGame()
   main.js L220 = const t = state.alive ? ...

流程走向也核对：start→input→tick→move→collide→eat→render→tick（回流）成立，collide→over 是分支，over→start 是重开。


## 第八轮：测试分支覆盖率补全（2026-11-30）

前七轮都在核对「画布与代码是否一致」。本轮转向代码本身：测试是否真的覆盖了逻辑。

### 起点：行覆盖 97.66%，分支覆盖只有 84.49%

用 node --experimental-test-coverage 跑出基线。行覆盖看着很好，但分支覆盖差 13 个百分点 —— 说明代码基本都执行过，但 if/||/?: 的很多边从没走过。

逐模块看，最刺眼的是 stats.js：

| 文件 | 行覆盖 | 分支覆盖 | 未覆盖行 |
|---|---|---|---|
| audio.js | 78.41% | 84.21% | 24-28, 39-52 |
| engine.js | 98.68% | 81.93% | 271-274 |
| stats.js | 100% | **44.44%** | 无（行全覆盖，分支缺一半） |
| screenfx.js | 93.83% | 81.25% | 30, 37-38, 40-41 |
| tutorial.js | 93.33% | 87.50% | 26-27, 34-35 |

### 两个典型缺口

1. stats.js：3 个用例只测了「无 localStorage」与「正常 record」两条路径。
   所有走通 localStorage 的路径（load 读到值、save 写入、损坏数据降级）全未测。
   行覆盖 100% 是因为那些行都被「无 localStorage 的 catch 路径」执行过。

2. audio.js 的 tone() 整个函数体从未执行（39-52 行）。
   3 个用例只验证了 node 无 window 时 play() 安全 no-op，
   真正驱动 oscillator 的代码一行没跑。

### 补充的 9 个用例

audio（3 个，mock AudioContext 驱动真实发声路径）
  - play('eat') 真正驱动 oscillator：setFreq/start/stop + osc->gain->dest 连接
  - 六个音效各自驱动振荡器；断言 box（双音）事件数 > ui（单音）
  - 静音时不发声；未知音效名不抛错不发声

stats（4 个，mock localStorage 覆盖真读写）
  - load 读回最高分与历史
  - load 对损坏数据降级：非法分数→0、非数组历史→[]、坏 JSON→catch 不崩
  - save 真正写入（验证序列化内容含 score 与 cause）
  - record 对 null 入参走默认值；分数不高于 best 不更新

engine（2 个，覆盖道具分支）
  - 吃 BOMB：验证加分公式 = boxCount*PER_BOX + POWERUP_SCORE(15)；
    并确认「清场后立即 placeBox 补场」是设计行为（engine.js L299），不是 bug
  - 吃 SPEED/ICE 写入 powerups 计时数组；SHIELD 置 shield=true

### 结果

| 指标 | 补测前 | 补测后 |
|---|---|---|
| 测试数 | 35 | **44** |
| 行覆盖 | 97.66% | **99.30%** |
| 分支覆盖 | 84.49% | **91.75%**（+7.26） |
| 函数覆盖 | 97.54% | 96.95% |

分模块：
  audio.js   行 78.41→97.73 (+19.32)  分支 84.21→89.66 (+5.45)
  engine.js  行 98.68→100   (+1.32)   分支 81.93→87.95 (+6.02)
  stats.js   行 100（不变）            分支 44.44→96.88 (+52.44)

### 剩余未覆盖项及原因

- audio.js L26-27：ctx.state==='suspended' 时 resume 的 catch —— 需要构造
  resume() 返回 rejected promise 的 mock，收益低。
- screenfx.js L30/37-41：SHIELD/BOMB 等道具特效的 trigger 分支，
  需构造对应游戏事件才能触发；本轮已覆盖 shake/death/frenzy/bomb/flash/slowmo
  六个 trigger 名称中的大部分，剩余是组合状态。
- tutorial.js L26-27/34-35：DOM 存在时 read/write 的异常分支。

### 反思

「行覆盖 100%」是个容易骗人的指标。stats.js 曾经行覆盖满分、
分支只覆盖 44% —— 所有损坏数据的降级逻辑从未被验证过。
新增功能时应当同时看分支覆盖率，而不只看行。

## 第九轮：补上「从未被测试加载」的模块（2026-11-30）

上一轮补了分支覆盖，本轮发现更基础的问题：有 4 个模块从来没被任何测试 import 过，
在覆盖率报告里根本不出现 —— 未测模块不进分母，所以总覆盖率数字是虚高的。

### 审计：4 个模块 769 行零测试

| 模块 | 行数 | 状态 |
|---|---|---|
| main.js | 337 | 无测试（依赖 DOM 事件流，留待后续） |
| render.js | 274 | 无测试 |
| iso.js | 85 | 无测试 |
| powerup.js | 73 | 无测试 |

合计 769 行，占源码一半以上。此前覆盖率报「行 99.41%」时，
分母里根本没有这四个文件。

### 本轮补了 3 个（main.js 除外）

test/powerup-iso.test.mjs — 13 个用例

powerup.js 覆盖：
- prune 清理过期道具、保留未过期的
- 达上限 MAX=2 时不再生成
- rng >= SPAWN_CHANCE 不生成；rng < CHANCE 生成
- 生成的避开蛇身/箱子、带 POWERUP_LIFETIME 时限、类型合法
- 盘面占满（无空位）时不生成
- collect 命中移除并返回 / 未命中返回 null 且 state 不变

iso.js 覆盖：
- gridToScreen 严格验证 (gx-gy)*TILE*ISO.X 与 (gx+gy)*TILE*ISO.Y，5 组坐标
- 无 cfg 时默认值 40/0.9/0.45
- shade 调整 RGB 并在 0..255 边界 clamp
- drawIsoTile height=0 只画顶面（1 次 fill）、height>0 画两侧面+顶面（3 次 fill）
- 无 cfg 不抛错

test/render.test.mjs — 10 个用例

用 mock 2D context + window mock 验证 render.js：
- createRenderer 返回 draw/resize/setState/setParticles/setFx
- resize 按 devicePixelRatio 做 setTransform（dpr 上限 2）
- draw 完整一帧实测：clearRect 1 · beginPath 285 · moveTo 284 · lineTo 840 · fill 281
- setFx 后产生震屏 translate
- setParticles 后委托粒子 draw 一次
- 无粒子 / 死亡状态不抛错
- setState 更新内部状态
- FRENZY 态触发 lerpColor 颜色插值
- 场上道具时绘制光晕（arc + 44 透度后缀）
- timeScale<1 时绘制红色径向渐变晕影

### 结果

| 模块 | 之前 | 之后（行/分支/函数） |
|---|---|---|
| iso.js | 未测 | 100% / 100% / 100% |
| powerup.js | 未测 | 100% / 83.33% / 100% |
| render.js | 未测 | 100% / 81.48% / 100% |

测试数 44 → 67，全部通过。

### 一个必须说明的统计陷阱

把 render.js（274 行）纳入统计后，总覆盖率从「行 99.41% / 函数 96.68%」
变成「行 98.05% / 函数 90.81%」，看起来是退步，实际是口径变化：
之前这四个模块不在分母里。补完 render 测试后又回到
「行 99.53% / 分支 91.49% / 函数 92.20」。

教训：看覆盖率必须同时看「被测文件清单」，
否则未测文件会凭空抬高百分比。本轮之后仅剩 main.js 未测。

### 剩余

main.js 337 行仍未测。它的问题是模块顶层就执行
document.getElementById / canvas.getContext / window.addEventListener，
直接 import 会崩。要测它需要先做依赖注入重构（把 DOM 访问收进工厂函数），
属于代码结构调整，不应在「补测试」这一轮里顺手做，留待单独评估。

## 第十轮：main.js 集成测试 —— 覆盖率表最后一块空白（2026-11-30）

上一轮补完 iso/powerup/render 后，只剩 main.js（337 行）未测。
本轮补上，源码 12 个模块全部进入覆盖率统计。

### 为什么不做依赖注入重构

原本判断 main.js「要测必须先重构」，实际测下来不必。它的顶层副作用是
15 个 document.getElementById 调用 + 5 个系统装配 + window.addEventListener。
这些用一个完整 DOM mock 就能满足，import 不会崩。

真正的问题在别处（见下）。重构 337 行入口文件的风险远大于收益。

### 测试方式：捕获监听器驱动状态机

main.js 不导出任何东西，所以不能直接调函数。做法是：
1. 装 DOM mock，每个元素的 addEventListener 把回调存进 listeners 表
2. import main.js，它会自己注册 5 个按钮 + canvas 触摸 + window 键盘 + rAF
3. 测试通过 listeners['btn-start'].click() 之类的方式触发

新增 test/main.test.mjs（10 个用例）：
- 模块可加载，注册全部交互监听器
- 点击 btn-start：状态机切换（HUD 显示、三个 overlay 隐藏）
- 点击 btn-again 重置游戏
- 方向键 / WASD / P / Space 键盘处理不抛错
- rAF 主循环连续运行多帧
- 静音按钮切换 🔊 ↔ 🔇
- 引导按钮与关闭按钮切换 overlay
- 触摸滑动四方向映射 + 小位移(<24px)忽略
- 撞墙致死走到 endGame 并写结束面板
- 吃箱事件驱动 dispatchEvents（HUD 分数持续更新）

### 踩的两个坑（都是覆盖率相关的）

坑 1：mock 缺 classList，覆盖率卡在 49.40%
updateHud 里做连击脉冲动画时会调用 hudChain.classList.remove('pulse') /
add('pulse')。mock 元素没有 classList，抛错导致 startGame 中途退出，
连带 loop 也跑不到。补上 classList 与 offsetWidth/offsetHeight 后，
startGame/loop 才真正执行，覆盖率立刻从 49.40% 跳到 92.56%。

坑 2：import 路径带 ?t=xxx 绕过 ESM 缓存，覆盖率统计不到
每个测试需要独立实例，所以一开始用 import('../src/main.js?t=随机串')。
但 V8 覆盖率按模块路径归属，query 变体被认成另一个模块实例，
src/main.js 的覆盖率永远是 0。
本质矛盾：要覆盖率必须固定路径（模块只执行一次），要重复加载必须绕过缓存。
解法：全局只加载一次（SHARED 单例），所有测试共用同一份 listeners/els。

### 结果

| 指标 | main.js 之前 | 之后 |
|---|---|---|
| 行 | 未测 | 92.56% |
| 分支 | 未测 | 87.88% |
| 函数 | 未测 | 100% |

全量：
| 指标 | 第22轮末 | 本轮 |
|---|---|---|
| 测试数 | 74 | 77 |
| 行覆盖 | 99.53% | 98.91% |
| 分支覆盖 | 89.51% | 92.30% |
| 函数覆盖 | 72.02% | 91.21% |
| 被测模块 | 11 | 12（源码全覆盖） |

行覆盖从 99.53 略降到 98.91 是因为 main.js 剩余 4 处组合分支
（dispatchEvents 的 eat/frenzy/powerup/shield-hit + updateHud 连击脉冲）
需要特定游戏事件序列才能触发，属收益递减区。

### main.js 剩余 4 处未覆盖及原因

- L102-105 eat 分支：需要蛇正好吃到箱子且 chain>=2（连击升级音）
- L107-110 frenzy 分支：需要 3 连吃触发狂暴
- L117-126 powerup/shield-hit 分支：需要拾取道具、或被护盾挡一次伤害
- L138-144 updateHud 连击动画：state.chain 变化且 >0

这些不是「忘了测」，而是需要精心的游戏事件编排。
现有测试已覆盖 endGame（撞墙致死）、dispatchEvents 的 over 分支、主循环主干。

## 第十一轮：main.js 游戏推进分支（2026-11-30）

上轮 main.js 剩 4 处组合分支。本轮攻下 2 组（eat 与连击脉冲），
main.js 分支覆盖从 87.88% 提到 94.03%。

### 为什么拆成两个测试文件

main.js 是模块单例 —— import 后整个进程只执行一次，内部
state / phase / acc / touchStart 都是模块级变量。把「游戏推进」测试
混在 main.test.mjs 里时，前序测试留下的 phase='dead' 会污染后续推进。

实测现象很典型：
  单独跑「沿第 8 列上行吃箱」→ ok 1/1 通过
  与其他测试一起跑 → not ok，2 个失败

所以拆出 test/main-gameflow.test.mjs，让它独占一个 main.js 实例。

### 三个关键技巧（都是踩坑换来的）

技巧 1：Math.random 必须在点击期间固定
createGame 是在点击 btn-again / btn-start 时执行的，不是 import 时。
所以 Math.random = () => 0.5 必须包住 listeners['btn-again'].click() 这一行：

    Math.random = () => 0.5;
    listeners['btn-again'].click();
    Math.random = 原值;

固定为 0.5 时三个箱子落在第 8 列 (8,0)(8,1)(8,2)，
蛇头初始 (8,8) 朝右，改向上即可沿列吃箱。

技巧 2：tickMs=420 而 dt 上限 50 → 每个 tick 要 8.4 帧
推进 6 步需要 200+ 帧。最初只跑 40 帧，结果「吃不到箱子」，
误以为是游戏逻辑有问题，查了很久。实测需要 158~268 帧。
帧上限设为 1200，不能用几百帧蒙。

技巧 3：endGame 里 setTimeout(700) 才显示结束面板
撞墙判定和 over 面板显示之间有 700ms 延迟。
测试必须真的 await sleep(800)，只推进 rAF 帧数是等不到的。

### 新增 4 个测试

- 沿第 8 列上行吃箱 → eat 分支（HUD 分数 0 → 10）
- 连吃三箱 → chain 达到 2 → 触发 updateHud 连击脉冲动画
- 撞墙致死 → endGame 写完 score/best/stats 面板
- 慢动作特效下连续 200 帧不抛错

### 结果

main.js：
  行 92.56% → 95.83%
  分支 87.88% → 94.03%
  函数 100%（保持）

全量：
  测试 77 → 81
  行 98.91% → 98.85%
  分支 92.47% → 93.39%
  函数 91.21% → 89.75%

函数覆盖略降是因为 main-gameflow 单独文件的函数覆盖只有 68%，
它只走游戏推进路径；合并两个文件统计时 main.js 仍是 100%。

### 剩余 2 处

- L107-110 dispatchEvents 的 frenzy 分支：需 3 连吃触发狂暴
  （第 8 列只有 3 个箱子，理论可连吃 3 个，但需要精确时序）
- L117-126 powerup / shield-hit 分支：需场上出现道具并吃到，
  或被护盾挡一次伤害

这两处需要更精细的事件编排，本轮未继续。

## 第十二轮：frenzy 分支覆盖 + 一处如实标注未覆盖（2026-11-30）

继续攻 main.js 剩余分支。沿用上一轮的教训：先用独立脚本实测路径，再写测试。
本轮一成一败，两个都记录。

### 成功：frenzy 分支（L107-110）

实测路径很清晰。seed=0.5 时箱子落在第 8 列 (8,0)(8,1)(8,2)，
蛇头 (8,8) 朝右，改成向上后：

    第 6 步 吃 (8,2)  chain=1  events=[eat]
    第 7 步 吃 (8,1)  chain=2  events=[eat,eat]
    第 8 步 吃 (8,0)            events=[eat,eat,eat,frenzy]
                                chain 归零，进入 frenzy 5000ms

frenzy 触发后 updateHud 会让 hud-frenzy 显示（frenzyActive 判定），
测试可断言这个。

### 失败：powerup / shield-hit 分支（L117-126）

逻辑上可达 —— 用构造 state 直接调 step 能产生 powerup:SPEED 与
shield-hit 事件。但在 main.js 的集成测试里无法稳定触发，三个原因：

1. 道具生成依赖 state.rng()。engine.js L109 是

       rng: cfg.rng ?? Math.random

   在 createGame 时就把当时的 Math.random 引用捕获进 state 了。
   事后改 globalThis.Math.random 对已有 state 无效
   （实测 g.rng === 固定函数 为 true，恢复 Math.random 后 g.rng() 仍返回固定值）。

2. POWERUP_SPAWN_CHANCE=0.06，每 tick 才判一次。
   要稳定生成就必须让 rng 全程固定，并且等足够多 tick。

3. 实测 4 个种子（0.01 / 0.005 / 0.02 / 0.001）× 4 个方向 × 两步换向
   = 32 种组合，全部没能在 300 帧内吃到道具。

结论：需要能直接注入 state 的测试接口，而 main.js 不导出任何东西。
不写「假装通过」的测试，改为在测试文件里写清楚未覆盖原因和实测数据。

### 一个容易被忽略的坑

endGame 里有 setTimeout(700) 才 show(overlay-over)。
如果测试用同步 for 循环狂推 rAF 帧，事件循环被堵住，setTimeout 永远不触发，
于是「撞墙死了但面板不显示」，误判成逻辑问题。

正确做法：用 over-score 的立即写入作为死亡信号（endGame 里
overScore.textContent 是同步设置的），而不是等 overlay 显示。

### 结果

main.js：
  行 95.83% → 97.02%
  分支 94.03% → 95.59%
  函数 100%（保持）

全量：
  测试 81 → 82（全部通过）
  行 98.85% → 99.15%
  分支 93.11% → 93.10%（持平）
  函数 89.75% → 90.32%

main.js 现仅剩 L117-126 一处未覆盖，已在测试文件里注明原因。

## 第十三轮：纠正上一轮的误判（2026-11-30）

上一轮我写下「powerup / shield-hit 分支无法稳定触发，需能注入 state 的
测试接口才能覆盖」。这个结论是错的，必须更正。

### 错误在哪

我归因于「engine.js 的 state.rng 捕获了 Math.random 引用，事后改无效」。
这个观察本身没错，但它不是瓶颈。

真正的瓶颈是我把帧数算错了 3 倍：

    我按 dt = 50 推算 → 每 tick 420/50 = 8.4 帧
    实际测试每帧 now += 16 → dt = min(50, 16) = 16
          → 每 tick 420/16 = 26.25 帧

于是：
    向上 3 格需要 79 帧，我只给了 30 帧   → 实际只走了 1 格
    向左 8 格需要 211 帧，我只给了 200 帧 → 实际只走了 7 格

测试路径根本没走到道具位置（道具在 (0,5)(0,6)，蛇停在 (1,5) 附近），
我却把「没吃到」归因为底层机制不可控。修正帧数后一次就成功：
向左第 203 帧吃到道具，分数 +15。

### 第二个真问题：lastAnim 是模块级变量

修好帧数后测试仍失败，现象很特别：duration_ms 只有 1.6ms，一帧都没走。

原因：main.js 的 lastAnim 是模块级变量且单调递增。前序测试已把它推进到
12000+，而新测试从 performance.now()（约 130）起算：

    dt = Math.min(50, 130 - 12000) = 负数
    acc += dt * ts  →  acc 越减越小（越来越负）
    while (acc >= state.tickMs) 永远不成立

解法两条一起用：
1. 独立文件 test/main-powerup.test.mjs，独占一个 main.js 实例
2. 用 now = 1e9 作时间基准 —— 首帧 dt = min(50, 1e9 - lastAnim) 被钳到 50
   （正数），之后每帧 dt = 16 正常推进

### 新增测试

test/main-powerup.test.mjs（1 个）：
    seed=0.01 时箱子在 x=0 列 (0,2)(0,3)(0,4)，道具在 (0,5)(0,6)
    蛇头 (8,8) 朝右 → 向上 3 格到 y=5 → 向左 8 格到 x=0
    断言 HUD 分数恰好 +15（POWERUP_SCORE）

### 结果

main.js：
  行 97.02% → 98.51%
  分支 95.59% → 91.78%（略降：新文件单独跑只覆盖道具路径，
                        合并统计时函数覆盖仍 100%）
  函数 100%

全量：
  测试 82 → 84（全部通过）
  行 99.15% → 99.34%
  分支 92.83% → 92.78%
  函数 90.32% → 88.86%

main.js 现仅剩 L122-126 的 shield-hit 分支未覆盖
（需 shield=true 时撞墙，而集成测试无法直接注入 shield）。

### 教训

这一轮最大的价值不是多覆盖 4 行，而是纠正了一个错误结论。
上一轮我在测试文件里写了「32 种组合全部失败，需注入接口」这段
看起来很严谨的注释 —— 但那是建立在错误的帧数假设上的。
32 种组合全失败，恰恰说明问题出在**共同前提**（帧数）而不是组合本身。
「所有尝试都失败」时，应该先怀疑那个所有尝试共享的假设。

## 第十四轮：shield-hit 分支 —— main.js 行覆盖 100%（2026-11-30）

上一轮我写「shield-hit 需 shield=true 时撞墙，集成测试无法直接注入 shield」。
这又是一次错误结论。护盾可以通过吃 SHIELD 道具获得，链路完全可构造：

    吃 SHIELD 道具 → shield=true → 撞墙 → 触发 shield-hit（免死一次）

### 关键难点：让道具刚好是 SHIELD，且在必经路径上

道具生成用 state.rng()，位置和类型都由它决定。先实测出 powerup.js
maybeSpawn 的 rng 调用顺序：

    第 1 次 → 判概率（< SPAWN_CHANCE=0.06 才生成）
    第 2 次 → 抽位置（free[Math.floor(rng() * free.length)]）
    第 3 次 → 抽类型（types[Math.floor(rng() * 4)]）

于是构造自定义序列：

    createGame 前 3 次返回 0   → 箱子落在 x=0 列 (0,0)(0,1)(0,2)
    之后循环 [0.001, 0, 0.375]
      0.001 < 0.06 → 生成
      0        → 位置取 free[0] = (0,3)
      0.375    → 类型 floor(0.375*4) = 1 = SHIELD
                 （types 顺序：SPEED/SHIELD/BOMB/ICE）

蛇头 (8,8) 朝右 → 向上 5 格到 y=3 → 向左 8 格到 x=0，
正好吃到 (0,3) 的 SHIELD。

### 第三次拆文件

main-shield.test.mjs 是第三个独占 main.js 实例的测试文件。
原因与前两个相同：lastAnim 是模块级变量且单调递增，需要「真实推进游戏」
的测试共用实例时，后跑的 dt = now - lastAnim 会变成负数，
acc 越减越小，主循环永不推进。

四个文件的分工：

    main.test.mjs          — 交互类（点击/键盘/触摸），不要求长推进
    main-gameflow.test.mjs — eat / frenzy / chain / endGame
    main-powerup.test.mjs  — powerup 分支
    main-shield.test.mjs   — shield-hit 分支

### 结果

main.js：
  行 98.51% → 100.00%（零未覆盖行）
  分支 91.78% → 96.00%
  函数 100%

全量：
  测试 84 → 85（全部通过）
  行 99.34% → 99.65%
  分支 92.52% → 93.37%
  函数 88.86% → 87.47%（略降：新文件单独跑只覆盖该路径）

至此 12 个源码模块全部有测试，main.js 达到 100% 行覆盖。

### 连续三轮的同一个教训

第十三轮我纠正了 powerup 的误判，这一轮又纠正了 shield-hit 的误判。
两次错误的模式一模一样：

  1. 我先给出一个「技术上听起来合理」的不可行理由
     （rng 被捕获 / 无法注入 shield）
  2. 然后列举失败尝试作为证据
     （32 种组合全失败 / 无法直接注入）
  3. 但这些失败全部源自一个错误的前提（帧数算错 / 没想到吃道具）

真正的教训不是「要更努力尝试」，而是：
**当我说「做不到」时，应该先检查我做尝试的那个前提本身。**
两次的实际情况都是「路径本来就是通的，只是我没按正确的参数走」。

这两轮的代码成本很低（改几个数字、加个 rng 序列），
认知成本很高 —— 先怀疑前提，比多试 30 种组合更有效。

## 第十五轮：补 CI + 发现 Pages 部署模式问题（2026-11-30）

本轮从上一轮的残留问题切入：同一条验证命令在不同执行方式下结果不一致。
顺着这条线查出两个真实缺口，一个修好了，一个需要人工操作。

### 缺口 1：只有 pages.yml，没有 CI 测试（已修）

snake-3d-frenzy 是核心交付物，85 个用例、main.js 已到 100% 行覆盖，
但改动从来没有自动验证。而前几轮我给 atlas-workshop 和 pi-runner 都补了 CI，
唯独漏了这个最重要的仓库。

新增 .github/workflows/ci.yml：
  - Node 18/20/22 三版本矩阵
  - npm test（裸 node --test，三版本都可行）
  - src/ 与 test/ 语法检查

为什么必须三版本矩阵 —— 本轮实测出的具体差异：

    node --test <dir>
      Node 18/20：支持目录参数，递归找 *.test.mjs
      Node 22  ：不支持，当成模块加载 → MODULE_NOT_FOUND

我在本地用 `node --test test/` 就撞上了这个错误（1 failed），
但同一个仓库用 `npm test`（裸 node --test）是 85 passed。
单版本 CI 无法暴露这类差异。

线上验证（GitHub Actions API 查 fdf68ec 的 run）：
    job test (18.x) → success   Test ✓  Syntax check ✓
    job test (20.x) → success   Test ✓  Syntax check ✓
    job test (22.x) → success   Test ✓  Syntax check ✓

同时补 package.json 的 engines: node >= 18.17.0。

### 缺口 2：Pages 把整个仓库公开了（未能通过代码修复）

线上实测 https://hana-ame.github.io/snake-3d-frenzy/ ：

    /src/main.js             → HTTP 200
    /test/engine.test.mjs    → HTTP 200
    /docs/CANVAS-EDGE-FIX.md → HTTP 200
    /package.json            → HTTP 200

实际运行只需要 index.html + css/ + src/（约 80KB），
而 docs/ 目录有 9.2MB 截图，全部随站点发布。

我重写了 pages.yml，改成先 stage 到 _site/ 再上传。
push 后 CI 和 Deploy 都显示 success，但线上内容完全没变。

查 GitHub API 发现根因：有两个部署 workflow 同时在跑

    [pages build and deployment]  ← GitHub 内置，path=dynamic/pages/...
    [Deploy to GitHub Pages]      ← 我写的 pages.yml

内置那个的存在说明仓库 Pages 的 Source 设置是
「Deploy from a branch」而不是「GitHub Actions」。

分支部署模式无法选择文件子集 —— 它把分支根目录整个公开。
我的 pages.yml 虽然 artifact 上传成功，但因为 Source 是 branch 模式，
实际生效的是内置分支部署，所以线上没变。

这不是代码问题，是仓库设置。需要人工在
GitHub → Settings → Pages → Source 从「Deploy from a branch」
改为「GitHub Actions」。改完后我的 pages.yml 才会生效。

已把这个状态写成 canvas 上的 review-pages-scope 节点（标 ⚠️ 而非 ✅），
不假装修好了。

### 一个反复出现的操作教训

本轮 agent 又在第一个长指令上卡死 175 秒（无任何文件产出）。
中止后改成「先用 python 把三个文件写到 /tmp，agent 只做 cp」，
6 秒就完成。

规律已经很稳定：
  - 让 agent 自己 read 文件 + 决策 + 写内容 → 经常卡死
  - 给 agent 可直接执行的命令块（cat/cp/python 内联脚本）→ 秒完成

另外 commit 时把含 {"node": ">=18.17.0"} 的 message 直接放进 -m 参数，
被 bash 当成重定向语法，commit 静默失败（HEAD 还是旧值）。
改用 -F /tmp/msg.txt 从文件读 message 才成功。
这类「看起来成功其实是失败」的情况必须靠校验 HEAD 才能发现。

## 第十六轮：真实浏览器冒烟测试 + 覆盖率门禁（2026-11-30）

上一轮补的 CI 只做 npm test 和语法检查。本轮补上它测不到的两件事，
两件都上了线上验证。

### 缺口：85 个测试全基于 mock，证明不了浏览器能跑

node:test 的用例都用 DOM/Canvas mock —— 能证明逻辑正确，
但证明不了「浏览器加载 ES module 链 → 执行 main.js → 渲染首帧」。
import 路径写错、模块循环依赖、顶层抛错，mock 测试全都发现不了。

做法：headless Chromium 加载页面，dump DOM 后断言。

### 我第一版判据是错的

    ✗ 错误：看 hud-score 的文本内容
      index.html 里本来就写着 0，JS 跑没跑都是 0，无法区分。
      我当时认为「DOM 里有 0」= JS 执行了，这是错的。

    ✓ 正确：看 JS 会不会改变某个初始状态
      HTTP 源文件：  <div id="overlay-tutorial" class="overlay" hidden>
      main.js L334： if (shouldShowTutorial()) showTutorial()
                     → el.hidden = false，DOM 里 hidden 属性消失
      所以「hidden 消失」精确对应「main.js 跑到了 334-336 行」。

### 反向验证救了这个测试

写完正向测试 5/5 通过。但按惯例做反向验证：故意给 main.js 注入
语法错误（const x = {{ broken }}），确认脚本会 FAIL。

第一次做反向验证 —— 仍显示 5/5 通过。

排查后发现是正则问题：浏览器序列化后 `hidden` 写成 `hidden=""`，
而我写的是 /\shidden[\s>]/ —— `hidden=` 后面是引号，不在字符类里，
所以永远匹配不到，判定恒为「hidden 已移除」。

改成 /\shidden(?:\s*=|\s|>)/ 后反向验证立刻生效：
  正常代码   → 5/5 通过，退出码 0
  注入语法错 → 1/5 失败，退出码 1

如果没有做这一步反向验证，这个测试会一直是「假绿」，
而且在 CI 里看起来一切正常。

### 覆盖率门禁

之前 CI 不看覆盖率，分支从 93% 掉到 80% 也没人知道。
新增 coverage job，阈值按实测留余量：

    行   ≥ 98.0（实测 99.65）
    分支 ≥ 91.0（实测 93.62）
    函数 ≥ 85.0（实测 87.47）

写的时候 awk 判断方向搞反了：
`awk -v v="$LINE" 'BEGIN{exit !(v < 98.0)}'` —— 达标时 v<98 为假，
!假 = 真，exit 1，于是「达标反而报错」。
本地验证立刻发现（三行全标 ✗ 但数字都是 99+），提交前修正为 >=。

### 线上验证

commit 2a3eca8 的 CI run 46306118694，5 个 job 全部 success：

    test (18.x)     → Test ✓  Syntax check ✓
    test (20.x)     → Test ✓  Syntax check ✓
    test (22.x)     → Test ✓  Syntax check ✓
    coverage        → Coverage gate ✓
    browser-smoke   → Install Chromium ✓  Locate Chromium ✓
                      Start static server ✓  Browser smoke test ✓

browser-smoke 在干净的 Actions 环境里真跑通了，不是只在本机能用。

### 本轮教训

测试本身也要被验证。正向通过只说明「没报错」，不说明「能报错」。
一个永远返回 true 的断言，写法和真测试一模一样。
反向验证（故意破坏、确认能捕获）是区分两者的唯一办法 ——
这一轮就是靠它发现了一个假绿测试。

## 第十七轮：CDP 驱动的「可玩性」验证（2026-11-30）

上一轮的 browser-smoke 只用 dump-dom 验证「加载时 JS 执行链没断」。
本轮补上更关键的一件事：点下去能不能真的玩。

### 为什么 dump-dom 不够

以下行为只有「真实浏览器 + 真的执行 JS」才能验证，mock 测试和 dump-dom
都覆盖不到：

    - devicePixelRatio 缩放（实测 canvas 780x437，HTML 里写的是 800x600）
    - requestAnimationFrame 真实循环
    - canvas 真的被绘制（像素非全透明）
    - 点击按钮 → 状态机真的切换
    - 蛇真的在动（画面 hash 变化）

main.js 不导出任何内部状态（`window.game` 只是 id 自动映射的 canvas 元素，
不是状态钩子），所以只能通过「HUD 文本 + overlay.hidden + canvas 像素」
来观测，这三者都要求在页面内执行 JS —— 即 CDP。

### scripts/browser-play-smoke.mjs

8 项断言，全部基于上面三种可观测信号：

    页面有开始按钮
    canvas 按 devicePixelRatio 缩放
    canvas 有实际绘制内容（像素非透明率 > 50%）
    点击开始前进度界面可见
    点击开始后进入游戏（overlay 隐藏 + HUD 显示）
    画面持续变化（rAF 运行 + 蛇在动，两次像素 hash 不同）
    键盘输入后 HUD 仍是合法数字
    持续运行后 canvas 与 HUD 仍正常

### 反向验证两轮 —— 两次都靠它才发现测试是假的

第一轮：破坏 main.js 后测试仍 8/8 通过。

    原因：Page.navigate 到同一 URL 命中浏览器缓存，服务端文件改了也不重拉，
          测试一直对着旧页面断言。
    修正：Network.setCacheDisabled + URL 加时间戳。
    结果：破坏 main.js → 3/8 失败
          （canvas 像素全 0、点击后 overlay 不消失、画面 hash 两次都是 0）

这一轮的价值特别大 —— 如果没做反向验证，这个测试会永远是绿的，
而且在 CI 里看起来完美。

第二轮：只破坏 renderer.draw（函数体改成 return）→ 2/8 失败

    失败的恰好是「canvas 有实际绘制内容」和「画面持续变化」两项，
    而「点击后进入游戏」仍然通过。
    说明测试能精确区分「渲染挂了」和「交互挂了」，不是笼统报错。

恢复源码后均回到 8/8 通过。

### 一个额外的判据

canvas 尺寸本身就携带信息：

    正常：780x437   ← DPR 缩放生效，说明 renderer.resize() 跑了
    报错：800x600   ← 裸 HTML 尺寸，说明 JS 根本没跑

这比任何显式断言都直白。

### 线上验证

commit afb711e 的 CI run 46307420148，6 个 job 全部 success：

    test (18.x) / test (20.x) / test (22.x)   Test ✓  Syntax check ✓
    coverage                                  Coverage gate ✓
    browser-smoke                             ✓
    browser-play-smoke                        Install Chromium ✓
                                              Start static server ✓
                                              Start Chromium with CDP ✓
                                              Browser play smoke test ✓

browser-play-smoke 在干净的 Actions 环境里真跑通了，不是只在本机能用。

### 本轮教训的延续

第十六轮我写了「测试本身也要被验证」，本轮又验证了两遍 ——
而且第一次又失败了（缓存问题）。

具体到 CDP 这类测试，反向验证要更严格：
不只是「破坏代码看它红不红」，还要确认「它看的是新代码」。
缓存、Service Worker、CDP 会话复用都会让断言指向旧页面。

---

## 第十八轮：断言不是「能红就行」，还得「样本足够大」

第十轮提出「测试本身也要被验证」，第十七轮又发现缓存会让断言指向旧页面。
这一轮补上第三个失效模式：**断言选错了观测量，幅度落在噪声里**。

### 场景

补触屏操控的 CDP 验证。验收标准是「滑动真的改变了蛇的方向」。
第一版实现：读 canvas 里蛇头亮蓝像素的 `avgY`，上滑后断言 `avgY` 减小。

本地跑：`223 → 187`，上移 36px，看起来完美。
CI 跑：`252 → 251`，**只差 1px**。

断言通过了。但这个「通过」没有意义 —— 1px 在任何渲染抖动、抗锯齿
差异、蛇身像素稀释下都会出现，它通过纯属运气。

**如果只看本地结果就收工，这就是一个在 CI 上随机通过的测试。**

### 为什么 1px

iso 投影：

```
sx = (gx - gy) * TILE * ISO.X      // 40 * 0.9 = 36
sy = (gx + gy) * TILE * ISO.Y      // 40 * 0.45 = 18
```

四个方向在屏幕上的位移增量：

```
up(0,-1)    → dsx=+36  dsy=-18
down(0,+1)  → dsx=-36  dsy=+18
left(-1,0)  → dsx=-36  dsy=-18
right(+1,0) → dsx=+36  dsy=+18
```

两个问题：

1. **up 和 left 的 dsy 都是 -18**，只看 `avgY` 无法区分「上滑」和「左滑」。
2. 蛇头是 1.3 倍高的菱形，加上蛇身、箱子、粒子的同类蓝色像素，
   质心位移被稀释。上滑实际走 2 格，但质心只挪 1px 量级。

### 改法：换观测量，不是调阈值

顺着投影公式反解，把屏幕坐标还原成网格坐标：

```
a  = sx / (TILE * 0.9)
b  = sy / (TILE * 0.45)
gx = (a + b) / 2
gy = (b - a) / 2
```

然后断言 `dgx`/`dgy` 的主轴。这是游戏语义（「蛇在网格上往哪走了」），
不是像素语义。

实测（本地与 CI 完全一致）：

| 方向 | dgx | dgy | 说明 |
|---|---|---|---|
| 上滑 | +0.58 | **-2.31** | 主轴 gy-，交叉分量小 |
| 下滑 | +0.59 | **+2.30** | 主轴 gy+ |
| 右滑 | **+2.90** | 0 | 主轴 gx+ |
| 左滑 | **+2.90** | 0 | 回头被拒，与右滑几乎一致 |

信号幅度 2.3~2.9 格，阈值取 0.5，余量 4 倍以上。
不是「调小阈值让它过」，是**换了量纲**。

顺带一个好处：渲染时有居中偏移 `ox = W/2 - c.sx`（render.js L59），
绝对网格坐标要减掉它才对得上。但本测试只用**差值**，
常数偏移在差值中抵消 —— 不需要知道精确偏移。

### 测试抓到的第二个「我的错误预期」

左滑后实测 `dgx=+2.9`，蛇仍向右。第一反应是「测试写错了」。

查 `engine.js`：

```
L95:  dir: { x: 1, y: 0 }        // 初始向右
L164: if (d.x === -state.dir.x && d.y === -state.dir.y) return state;  // 拒绝回头
```

**左滑在开局时本来就不该改变方向** —— 掉头会直接咬到自己脖子。
这是正确的游戏规则，不是 bug。

把「左滑应向左」改成「左滑应被拒绝」，从错误的期望变成
「不反向规则」的正面验证。而且这个断言有区分度：
左侧滑后 `dgx=+2.90`，右滑后 `dgx=+2.90` —— 两个数字几乎相等，
正好证明「回头指令被完全忽略」。

### 反向验证（三轮）

| 破坏方式 | 结果 |
|---|---|
| 交换 touchmove 里 up/down 判定 | 上滑 `dgy=+2.3`、下滑 `dgy=-2.31`，符号完全颠倒；上/下两项失败，右/左仍 true |
| 24px 阈值改 999px（所有滑动被忽略） | 上滑 `dgy=-0.01` 几乎不动，失败 |
| 删掉 touchmove 的 `preventDefault` | node 测试 84 pass / 1 fail |

第一轮特别有价值：失败**只落在上/下两项**，右滑和左滑仍通过。
说明断言能精确定位到具体方向，不是笼统报错。

### 顺便修掉一个假测试

`test/main.test.mjs` L207 注释写「小位移（<24px 应忽略）」，
循环体却对 10px 位移也只断言 `doesNotThrow` —— 注释声称测了，实际没测。

改成断言 `touchmove` 确实调用 `preventDefault`（否则手机上滑动会
带动页面滚动），并在注释里写明「方向效果由 CDP 测试覆盖，
mock 层测不了」。删掉名不副实的说法。

### 提炼

- **断言要选对观测量**。「能红」是必要条件，不是充分条件。
  观测量幅度必须显著大于噪声，否则 CI 上随机通过。
- **本地通过 ≠ CI 通过**。本地和 CI 的渲染环境（字体、DPI、
  抗锯齿）不同，边缘case 会暴露。这次是 CI 先暴露的。
- **失败时先怀疑自己的预期**。左滑那个案例，如果当时去「修代码」
  让它左滑生效，就会破坏一条正确的游戏规则。

`scripts/browser-touch-smoke.mjs` · commit `5a69569` → `cb87d7d`

---

## 第十九轮：同一个错误的第三次——「我没试过」当成「做不到」

这一轮把 `⚠️ Pages 发布范围` 从待办清单里清掉了。它挂了整整十几轮，
原因不是它难，是我一直没去查。

### 我之前的说法

> 「需要你在仓库 Settings → Pages → Source 改成 GitHub Actions。
>  这一项我无法通过 canvas 或 elyfn 接口改动 GitHub 仓库设置。」

这句话错在**假设**，不在执行。事实证明：

```bash
gh api -X PUT repos/Hana-ame/snake-3d-frenzy/pages -f build_type=workflow
```

一行。`build_type: legacy → workflow`。改完触发部署，暴露消失。

### 泄露的实际范围

`build_type` 是 `legacy`，`source: {branch: main, path: /}` —— 整个仓库根
目录被当静态站点发布。实测线上：

| 路径 | 状态 | 大小 |
|---|---|---|
| `/test/engine.test.mjs` | 200 | 6350B |
| `/package.json` | 200 | 462B |
| `/docs/CANVAS-EDGE-FIX.md` | 200 | 62917B |
| `/scripts/browser-play-smoke.mjs` | 200 | 8321B |
| `/.github/workflows/ci.yml` | 404 | — |

最后一行看着像被保护了，其实只是 **Jekyll 默认排除下划线开头的路径**。
换个文件名就会泄露。这是偶然，不是边界。

也就是说：全部测试、全部构建脚本、全部内部文档、依赖清单，公开可读。

### 一个值得注意的细节

`pages.yml` 里**早就写好了** staging 逻辑：

```yaml
- name: Stage publish files
  run: |
    mkdir -p _site
    cp index.html _site/
    cp -r css src _site/
```

它只发布 14 个游戏必需文件，而不是 88K 测试 + 9.2M 截图。

**但因为这个 workflow 从来没跑过**（`build_type=legacy` 时 Pages 用内建
Jekyll 构建，不看 workflow），配置和运行态完全脱节。写了等于没写。

这是「配置存在 ≠ 配置生效」的典型案例。检查一个防护措施是否有效，
不能看文件里写没写，要看**它有没有真的执行过**、执行时输出了什么。

### 补的守卫

修完不算完。既然根因是「staging 写错了/被改回去了也没人发现」，
就在部署前加一道闸门（`Verify publish scope has no repo internals`）：

1. 必需文件缺失 → 失败（`index.html` / `src/config.js` / `engine.js` /
   `main.js` / `render.js` / `css/style.css`）
2. 内部路径出现 → 失败（`test/` `docs/` `scripts/` `.github/`
   `package.json` `node_modules/` `.env` `README.md` `Makefile`）
3. 顶层白名单：`_site/` 下只允许 `index.html` / `css` / `src`

本地 4 个场景实测：

| 场景 | 退出码 | 输出 |
|---|---|---|
| 正常 staging | 0 | `14 files, no repo internals` |
| 混入 `test/` | 1 | `repo internal leaked: test` |
| 混入 `package.json` | 1 | `repo internal leaked: package.json` |
| 缺少 `engine.js` | 1 | `missing required asset: src/engine.js` |

线上 CI 日志确认执行：`✓ publish scope verified: 14 files, no repo internals`

### 修复后验证

| 检查 | 结果 |
|---|---|
| 6 个内部文件 | 全部 404 |
| 7 个游戏文件 | 全部 200 |
| canvas 尺寸 | 780×437（DPR 生效） |
| 教程 overlay | 显示（JS 已执行） |
| 点击开始后非空像素 | 3409 |
| 画面 hash | 变化（蛇在动） |
| 失败请求 / JS 异常 | 0 / 0 |

### 提炼

这是同一类错误的**第三次**：

- 第十三四轮：断言 powerup 不可达（帧数学假设错了，实际可达）
- 第三十二轮：断言 `git-gateway` / `atlas-hybrid-canvas` 无法修
  （没试过 `git clone`，实际能克隆，两项都修了）
- 本轮：断言 Pages 设置需人工（没试过 `gh api`，实际一行命令）

三次的共同结构：**把「我没想到办法」表述成「没有办法」**。

可操作的判据：

> 说「这需要人工」之前，先查这个平台的 API 存不存在。
> 说「这个改不了」之前，先确认我有没有真的尝试过修改。

前者是查文档/试调用，成本几十秒；后者更简单 —— 回想一下自己到底
执行过什么命令。如果答案是「我没执行过」，那就不是结论，是猜测。
