# 愤怒的贪吃蛇吃箱子 3D 版

伪 3D 等距(isometric)视角的贪吃蛇，纯 Canvas 2D 渲染，**纯静态自包含、零外部依赖**。

## 玩法

- 控制蛇在网格上移动，吃掉箱子(方块)后变长并加速
- **FRENZY 狂暴**：连续快速吃箱(2.2s 内连吃 3 个)触发，蛇身变红脉动、速度×2、分数×2
- 撞墙或撞自己则游戏结束，显示本局分数与最高分(localStorage 持久化)

## 操作

| 按键 | 功能 |
|------|------|
| `W` `A` `S` `D` / 方向键 | 移动（禁止 180° 掉头） |
| `空格` | 暂停 / 继续 |

## 运行

直接双击 `index.html` 即可玩（ES Module 需通过 HTTP 服务，推荐）：

```bash
python3 -m http.server 8000
# 浏览器打开 http://localhost:8000
```

## 项目结构

```
index.html          # 页面结构
css/style.css       # 样式
src/config.js       # 配置常量（网格/速度/FRENZY参数）
src/iso.js          # 等距投影（网格坐标 -> 屏幕坐标）
src/engine.js       # 游戏引擎：纯逻辑，无 DOM（可单测）
src/render.js       # 渲染：伪 3D 等距绘制
src/main.js         # 入口：DOM 绑定 + 游戏循环 + 输入
test/engine.test.mjs # 引擎单测（node --test，8 个用例）
```

## 测试

```bash
node --test test/engine.test.mjs
```

覆盖：移动、吃箱、撞墙、撞自己、FRENZY 触发、FRENZY 到期、方向禁止掉头。

## 技术要点

- **伪 3D 等距投影**：`iso(x,y)` 把网格坐标映射到屏幕菱形，蛇/箱子用立体方块（顶面 + 左右侧面 + 阴影）渲染
- **FRENZY 狂暴**：连吃窗口 `FRENZY_WINDOW` 内连吃 `FRENZY_CHAIN` 个触发，持续 `FRENZY_DURATION` 后退出
- **逻辑/渲染分离**：`engine.js` 纯函数（注入时间戳便于测试），`render.js` 只读 game 状态绘制
