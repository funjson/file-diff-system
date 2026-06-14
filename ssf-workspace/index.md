# ssf-workspace 实例索引

> 本文件登记当前工作区中所有由 `ssf-product-pm` 管理的产品设计实例。Agent 每次生成或修改文件前必须先读取本索引，并基于本索引判断目标实例。

## 1. 索引元信息

| 字段 | 内容 |
|---|---|
| workspace_id | SSW-001 |
| created_at | 2026-06-13 |
| updated_at | 2026-06-14 |
| index_version | v0.4 |

## 2. 实例列表

| instance_id | 实例名称 | 产品 / 项目名称 | 任务类型 | 当前阶段 | 当前状态 | 阻塞 Review Gate | 最近运行模式 | 下一步建议动作 | 最近更新时间 | 摘要 | 路径 |
|---|---|---|---|---|---|---|---|---|---|---|---|
| SPI-001 | 本地文件差异工作台产品设计 | 本地文件差异工作台 | 新系统 | architecture | blocked | architecture-human-review | architecture-repair-run | architecture-human-review / backend-run / frontend-run / architecture-change-run / doc-run | 2026-06-14 | prototype-input 已补齐；架构交付包 00-15 已修复并等待技术栈、存储、隐私和文件大小限制确认。 | ssf-workspace/instances/SPI-001 |

## 3. 判断规则

- 若用户提出“继续实现、进入研发、生成技术方案”，优先读取 `instances/SPI-001/manifest.md` 和 `product-spec/10-product-baseline-change.md`。
- 若用户提出“生成原型输入包、Figma Make prompt、原型验收清单”，执行 `prototype-run`，输出到 `instances/SPI-001/prototype-input/`，不得修改 `product-spec/` 产品事实。
- 若用户提出“新增需求、调整功能、改变页面”，执行 `change-run`，先判断影响范围，再局部更新受影响文档。
- 若发现状态资产与正文文档冲突，执行 `repair-run`，不直接猜测。

## 4. 最近活动

| time | action | instance_id | 说明 |
|---|---|---|---|
| 2026-06-13 | repair-run | SPI-001 | 将此前聊天中完成的 01-10 产品设计产物补齐落盘，并创建 index / manifest 状态资产。 |
| 2026-06-14 | prototype-run | SPI-001 | 基于 product-spec/04-10 生成 prototype-input/00-07，并通过 prototype-input-auto-review。 |
| 2026-06-14 | architecture-repair-run | SPI-001 | 修复架构包 prototype-input 门禁、前端 handoff、开发代理提示词和状态资产，当前仍等待 architecture-human-review。 |
