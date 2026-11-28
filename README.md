# 愤怒的贪吃蛇吃箱子 3D 版

伪 3D 等距(isometric)视角的贪吃蛇，纯 Canvas 2D 渲染，**纯静态自包含、零外部依赖**。

> 由 canvas-based harness 生产：人画架构图/流程图（原理图），pi agent 读图协作施工，elyfn 跑 CI，git-gateway 管理。

![游戏截图](screenshot-live2.png)

## 玩法

- 控制蛇在等距网格上移动，吃掉橙色箱子后变长并加速
- **FRENZY 狂暴**：2 秒内连吃 3 个箱子触发，蛇身变红脉动、速度×2、**分数×2**
- 撞墙或撞自己则游戏结束，最高分 localStorage 持久化

## 操作

| 按键 | 功能 |
|------|------|
| `W` `A` `S` `D` / 方向键 | 移动（禁止 180° 掉头） |
| `空格` | 暂停 / 继续 |

## 运行

ES Module 需通过 HTTP 服务：

```bash
python3 -m http.server 8000
# 浏览器打开 http://localhost:8000
```

## 项目结构

```
index.html              页面结构
css/style.css           样式
src/config.js           配置常量（网格/速度/FRENZY参数）— pi agent 产出
src/iso.js              等距投影（网格→屏幕坐标）— pi agent 产出
src/engine.js           游戏引擎：纯逻辑，无 DOM（可单测）
src/render.js           渲染：伪 3D 等距绘制
src/main.js             入口：DOM 绑定 + 游戏循环 + 输入
test/engine.test.mjs    引擎单测（node --test，8 用例）
```

## 测试

```bash
node --test test/engine.test.mjs
# 或用 harness CI
../harness/ci.sh test
```

## 设计图（canvas 原理图）

人在 Atlas canvas 上画的两份设计图，pi agent 读图施工：

| 图 | 房间 | 内容 |
|---|---|---|
| **架构图** | `snake-arch-diagram` | 模块划分、接口契约、依赖关系（config→engine→render→main） |
| **流程图** | `snake-flow-diagram` | 游戏主循环、碰撞/FRENZY 状态转换 |

## harness 工作流

```
人画图(canvas) ──► pi agent 读图施工 ──► elyfn 跑 CI ──► git-gateway 管理
     │                    │                    │              │
  原理图/方案        atlas_inspect_room      POST /game/ci    PR/CI/TODO 看板
                     atlas_apply_ops         (pass=8 fail=0)  (github 部署)
                     反身更新进度卡
```

### harness 组件

| 组件 | 用途 |
|------|------|
| **canvas**（Atlas） | 承载架构图/流程图（原理图），pi agent 反身写进度 |
| **pi-runner + pi agent** | 读图施工、反身更新 canvas（atlas_apply_ops） |
| **elyfn** | `game/ci.js` 函数跑测试（`POST /game/ci`） |
| **git-gateway** | github 部署、PR/CI/TODO 看板 |

### harness 脚本（`../harness/`）

| 文件 | 用途 |
|------|------|
| `canvas-api.mjs` | Atlas canvas API 封装（inspect/applyOps/setProgress） |
| `pi-agent.mjs` | pi agent 调用封装（piPrompt/runPi/reflexUpdate） |
| `atlas-canvas-extension.mjs` | pi 扩展：让 pi agent 反身控制 canvas |
| `atlas-mcp-bridge.mjs` | 宿主↔容器 atlas MCP 桥接 |
| `elyfn-ci.js` | elyfn CI 函数源码 |
| `ci.sh` | 一键测试/验证/部署 |

## 技术要点

- **伪 3D 等距投影**：`iso(x,y)` 把网格坐标映射到屏幕菱形，蛇/箱子用立体方块（顶面+左右面+阴影）
- **FRENZY 狂暴**：`FRENZY_WINDOW`(2000ms) 内连吃 `FRENZY_CHAIN`(3) 个触发，持续 `FRENZY_DURATION`(5000ms) 后退出，期间分数×2
- **逻辑/渲染分离**：`engine.js` 纯函数（注入时间戳便于测试），`render.js` 只读 game 状态绘制

## License

MIT
