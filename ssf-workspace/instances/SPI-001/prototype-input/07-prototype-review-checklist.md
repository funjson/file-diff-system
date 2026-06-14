# 07 原型输入包与原型验收清单

> 本文档用于检查 prototype-input 是否可用，以及真实原型生成后是否与产品规格一致。

## 0. 文档元信息

| 字段 | 内容 |
|---|---|
| document_id | PROTO-REVIEW-CHECKLIST-001 |
| instance_id | SPI-001 |
| version | v0.1 |
| generated_at | 2026-06-14 |
| review_gate | prototype-input-auto-review |
| review_status | auto_checked |

## 1. 输入包自检查

| check_id | 检查项 | 通过标准 | 结果 | 问题 | 修复动作 |
|---|---|---|---|---|---|
| CHECK-PINPUT-001 | 页面完整性 | 所有 UI IA 中的 SCR 都进入 screen contracts | pass | SCR-001 至 SCR-004 已覆盖 | 无 |
| CHECK-PINPUT-002 | 组件追踪 | 关键可交互组件都有 CMP 并进入 handoff | pass | CMP-001 至 CMP-027 的关键组件已覆盖 | 无 |
| CHECK-PINPUT-003 | 流程完整性 | 主要导航和点击流进入 flow contracts | pass | PFLOW-001 至 PFLOW-004 已覆盖 | 无 |
| CHECK-PINPUT-004 | 样例数据 | 核心页面有样例数据，且标记为 prototype-only | pass | SCR-001 至 SCR-004 均有 mock 数据 | 无 |
| CHECK-PINPUT-005 | ID 使用 | SCR/CMP 用于 frame/layer/annotation，不作为 UI 文案 | pass | Prompt 已明确禁止 ID 作为用户文案 | 无 |
| CHECK-PINPUT-006 | 禁止扩展 | Prompt 明确禁止新增规格外页面、功能和流程 | pass | 总控和 Figma prompt 均已声明 | 无 |

## 2. 真实原型生成后检查

> 未生成真实原型前，本节必须保持 `pending`，不得提前写 pass。

| check_id | 检查项 | 通过标准 | 结果 | 问题 | 修复 Prompt |
|---|---|---|---|---|---|
| CHECK-PROTOTYPE-001 | Frame 完整 | 每个 SCR 有对应主 Frame | pending | 尚未生成真实 Figma / Motiff / Uizard 原型 | 生成后检查 |
| CHECK-PROTOTYPE-002 | 图层命名 | 关键组件图层保留 CMP | pending | 尚未生成真实 Figma / Motiff / Uizard 原型 | 生成后检查 |
| CHECK-PROTOTYPE-003 | 无规格外内容 | 未新增无关页面、按钮、业务流程 | pending | 尚未生成真实 Figma / Motiff / Uizard 原型 | 生成后检查 |
| CHECK-PROTOTYPE-004 | 状态覆盖 | 默认、加载、空态、错误、禁用按规格呈现 | pending | 尚未生成真实 Figma / Motiff / Uizard 原型 | 生成后检查 |
| CHECK-PROTOTYPE-005 | 业务规则表达 | BR / AC 相关组件表现正确 | pending | 尚未生成真实 Figma / Motiff / Uizard 原型 | 生成后检查 |
| CHECK-PROTOTYPE-006 | 可点击流程 | 核心 PFLOW 可点击通过 | pending | 尚未生成真实 Figma / Motiff / Uizard 原型 | 生成后检查 |

## 3. 待确认问题

| question_id | 问题 | 影响范围 | 建议处理 |
|---|---|---|---|
| Q-PINPUT-001 | 是否需要真实生成 Figma / Motiff / Uizard 原型 | prototype-input / CHECK-PROTOTYPE-001 至 CHECK-PROTOTYPE-006 | 当前仅生成输入包；若接入原型工具，生成后再执行真实原型检查 |
| Q-PINPUT-002 | 移动窄屏是否需要单独高保真 Frame | SCR-001 至 SCR-004 | 当前以桌面工作台为主，可在真实原型阶段补充移动检查帧 |

## 4. Review Gate 结论

| 字段 | 内容 |
|---|---|
| review_gate | prototype-input-auto-review |
| review_type | auto_review |
| review_status | auto_checked |
| must_stop | no |
| user_decision_required | no |
| continue_on_pass | yes |
| evidence_id | CHECK-PINPUT-001~CHECK-PINPUT-006 |

