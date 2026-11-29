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
