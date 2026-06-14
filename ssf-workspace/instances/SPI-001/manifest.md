# 实例 Manifest

> 本文件记录单个产品设计实例的身份、状态、文档树和最近变更。Agent 进入实例后必须先读取本文件。

## 1. 实例身份

| 字段 | 内容 |
|---|---|
| instance_id | SPI-001 |
| instance_name | 本地文件差异工作台产品设计 |
| product_name | 本地文件差异工作台 |
| task_type | 新系统 |
| workflow_type | full-run |
| current_phase | architecture |
| active_gate | architecture-human-review |
| blocked | yes |
| current_blocker | 等待用户确认技术栈、SQLite 本地存储、原始文本持久化策略和文件大小限制；prototype-input 已补齐 |
| next_allowed_actions | architecture-human-review / backend-run / frontend-run / test-run / architecture-change-run / architecture-repair-run / discuss-only |
| status | architecture_needs_human_review |
| created_at | 2026-06-13 |
| updated_at | 2026-06-14 |
| root_path | ssf-workspace/instances/SPI-001 |

## 2. 实例摘要

| 项目 | 内容 |
|---|---|
| 产品形态 | Web，本地 Docker 部署，浏览器访问，前后端一体 |
| 业务领域 | 文件比对、文本差异分析、办公效率工具 |
| 目标用户 | ROLE-001 本地使用者 |
| 核心目标 | 快速完成文本差异识别、定位、复制和报告输出 |
| 当前焦点 | v0.1 架构交付包已生成到 architecture-spec/，prototype-input/ 已补齐；当前等待架构假设确认 |
| 已有材料 | 用户对核心诉求、边界、文件类型、离线、无登录、多窗口取舍的确认 |
| 关键约束 | 无登录、单人使用、完全离线、TXT 优先、默认双栏、支持差异复制与报告导出 |

## 3. 文档状态

| 文档 | 路径 | 状态 | 最近更新时间 | review_gate / 说明 |
|---|---|---|---|---|
| Intake 信息收集 | intake.md | completed | 2026-06-13 | 公共入口能力，不计入产品版本 |
| 01 分析输入与信息收集 | product-spec/01-analysis-input.md | approved | 2026-06-13 | analysis-human-review / APR-001 |
| 02 产品调研与洞察报告 | product-spec/02-research-insight.md | approved | 2026-06-13 | analysis-human-review / APR-001 |
| 03 需求分析说明 | product-spec/03-requirement-analysis.md | approved | 2026-06-13 | analysis-human-review / APR-001 |
| 04 产品架构设计 | product-spec/04-product-architecture.md | approved | 2026-06-13 | product-architecture-human-review / APR-002 |
| 05 PRD 产品需求文档 | product-spec/05-prd.md | ready_for_review | 2026-06-13 | prd-auto-review / pass |
| 06 功能任务规格文档 | product-spec/06-feature-task-spec.md | ready_for_review | 2026-06-13 | feature-spec-auto-review / pass |
| 07 UI 信息架构与页面清单 | product-spec/07-ui-ia-screen-inventory.md | ready_for_review | 2026-06-13 | ui-ia-auto-review / pass |
| 08 结构化 UI/交互规格 | product-spec/08-structured-ui-interaction-spec.md | ready_for_review | 2026-06-13 | ui-spec-auto-review / pass |
| 09 原型生成 Prompt 与 UI 标注说明 | product-spec/09-prototype-prompt-ui-annotation.md | ready_for_review | 2026-06-13 | prototype-auto-review / pass |
| 10 产品基线与变更说明 | product-spec/10-product-baseline-change.md | ready_for_review | 2026-06-13 | baseline-auto-review / pass |
| Prototype Input 原型输入包 | prototype-input/ | auto_checked | 2026-06-14 | prototype-input-auto-review / pass |
| Architecture Spec 架构交付包 | architecture-spec/ | needs_human_review | 2026-06-14 | architecture-auto-review / ACR-ARCH-002；等待 architecture-human-review |

## 4. Review Gate 状态

| gate_id | gate_type | status | must_stop | blocked | evidence_id | updated_at | blocking_issues |
|---|---|---|---|---|---|---|---|
| analysis-human-review | human_review | approved | yes | no | APR-001 | 2026-06-13 | 无 |
| product-architecture-human-review | human_review | approved | yes | no | APR-002 | 2026-06-13 | 无 |
| product-architecture-delta-review | auto_review | pending | no | no | 无 | 2026-06-13 | 尚无架构局部变更 |
| prd-auto-review | auto_review | pass | no | no | CHECK-PRD-001~CHECK-PRD-004 | 2026-06-13 | 无 |
| feature-spec-auto-review | auto_review | pass | no | no | CHECK-FEAT-001~CHECK-FEAT-004 | 2026-06-13 | 无 |
| ui-ia-auto-review | auto_review | pass | no | no | CHECK-UIIA-001~CHECK-UIIA-003 | 2026-06-13 | 无 |
| ui-spec-auto-review | auto_review | pass | no | no | CHECK-UISPEC-001~CHECK-UISPEC-004 | 2026-06-13 | 无 |
| prototype-auto-review | auto_review | pass | no | no | CHECK-PROT-001~CHECK-PROT-005 | 2026-06-13 | 无 |
| baseline-auto-review | auto_review | pass | no | no | CHECK-BASE-001~CHECK-BASE-006 | 2026-06-13 | 无 |
| change-run-local-review | auto_review | pending | no | no | 无 | 2026-06-13 | 尚无变更 |
| prototype-input-auto-review | auto_review | pass | no | no | CHECK-PINPUT-001~CHECK-PINPUT-006 | 2026-06-14 | 输入包已通过；真实原型生成后检查保持 pending |
| architecture-auto-review | auto_review | needs_human_review | no | no | ACR-ARCH-002 | 2026-06-14 | 无硬失败；升级到 architecture-human-review |
| architecture-human-review | human_review | pending | yes | yes | 无 | 2026-06-14 | 等待确认技术栈、存储、隐私和文件大小限制 |

## 5. 人工确认记录

| approval_id | gate_id | user_words | approved_scope | approval_result | approved_at | notes |
|---|---|---|---|---|---|---|
| APR-001 | analysis-human-review | 好的 你的整体内容我都接受 请继续吧 | 01-analysis-input.md / 02-research-insight.md / 03-requirement-analysis.md | approved | 2026-06-13 | 用户接受分析阶段需求收敛与边界判断。 |
| APR-002 | product-architecture-human-review | 接受 | 04-product-architecture.md | approved | 2026-06-13 | 用户接受产品架构、模块边界和多窗口取舍。 |

## 6. 自动检查记录

| check_run_id | gate_id | checked_documents | result | failed_checks | repair_action |
|---|---|---|---|---|---|
| ACR-001 | prd-auto-review | product-spec/05-prd.md | pass | 无 | 无 |
| ACR-002 | feature-spec-auto-review | product-spec/06-feature-task-spec.md | pass | 无 | 无 |
| ACR-003 | ui-ia-auto-review | product-spec/07-ui-ia-screen-inventory.md | pass | 无 | 无 |
| ACR-004 | ui-spec-auto-review | product-spec/08-structured-ui-interaction-spec.md | pass | 无 | 无 |
| ACR-005 | prototype-auto-review | product-spec/09-prototype-prompt-ui-annotation.md | pass | 无 | 无 |
| ACR-006 | baseline-auto-review | product-spec/10-product-baseline-change.md | pass | 无 | 无 |
| ACR-007 | prototype-input-auto-review | prototype-input/00-07 | pass | 无 | 无 |
| ACR-ARCH-001 | architecture-auto-review | architecture-spec/00-14 | needs_human_review | 无硬失败；CHECK-ARCH-001 / CHECK-ARCH-007 / CHECK-ARCH-015 warning | architecture-repair-run 已修复真实路径、manifest 同步和前端原型输入门禁 |
| ACR-ARCH-002 | architecture-auto-review | architecture-spec/00-15 | needs_human_review | 无硬失败；需人工确认技术栈、SQLite、原始文本持久化和文件大小限制 | architecture-repair-run 已补齐 15、prototype_input_ready 状态和 handoff |

## 7. 产品架构 Delta 记录

| architecture_delta_id | change_id | changed_items | boundary_changed | review_gate | result | notes |
|---|---|---|---|---|---|---|
| 无 | 无 | 无 | no | 无 | pending | 当前为初始 v0.1 基线，尚无架构局部变更。 |

## 8. 运行记录

| time | execution_mode | user_intent | result | affected_documents |
|---|---|---|---|---|
| 2026-06-13 | full-run | 生成本地文件差异工作台的产品设计文档 | completed | product-spec/01-10 |
| 2026-06-13 | repair-run | 用户反馈文件未落盘，补齐工作区文件 | completed | index.md / manifest.md / intake.md / product-spec/01-10 |
| 2026-06-14 | architecture-run | 读取 file-diff-system 工作目录并生成架构交付包 | completed_with_human_review_needed | architecture-spec/00-14 |
| 2026-06-14 | architecture-repair-run | 修复架构产物中的真实工作目录地址并依照 ssf-project-arch 执行后续检查 | completed_with_human_review_needed | architecture-spec/00 / 08 / 10 / 11 / 14 / manifest.md |
| 2026-06-14 | prototype-run | 基于当前产品规格生成原型输入包 | completed | prototype-input/00-07 / manifest.md / index.md |
| 2026-06-14 | architecture-repair-run | 根据已补齐的 prototype-input 修复架构包输入门禁、前端 handoff、开发代理提示词和状态资产 | completed_with_human_review_needed | architecture-spec/00 / 08 / 11 / 12 / 13 / 14 / 15 / manifest.md / index.md |

## 9. 下一步建议动作

| action_id | 建议动作 | 触发条件 | 是否允许自动执行 |
|---|---|---|---|
| NEXT-001 | 执行 architecture-human-review | 用户确认或调整技术栈、SQLite、本地文本持久化和文件大小限制 | 否，需要用户确认 |
| NEXT-002 | 生成真实原型并执行 CHECK-PROTOTYPE | 用户要求接入 Figma / Motiff / Uizard 或验证真实原型 | 是 |
| NEXT-003 | 执行 backend-run | 用户确认后端技术栈、存储与隐私默认值后开始后端实现 | 是 |
| NEXT-004 | 执行 frontend-run | prototype-input 已补齐，且用户确认或接受架构评审中的剩余假设后触发 | 需先满足架构评审要求 |
| NEXT-005 | 执行 test-run | 后端/前端实现后生成或运行验收测试 | 是 |
| NEXT-006 | 执行 architecture-change-run | 用户更改存储、技术栈、导出范围或文件大小限制 | 需先判断影响范围 |
| NEXT-007 | 执行 doc-run | 用户只要求修改某一份产品或架构文档 | 是 |

## 10. 待确认问题

| question_id | 问题 | 影响范围 | 建议处理 |
|---|---|---|---|
| Q-001 | 非 TXT 文本格式的优先级是否需要进一步排序 | FEAT-001 / BR-002 | 研发实现前可按 TXT、MD、CSV、JSON、LOG 作为默认建议。 |
| Q-002 | 报告导出格式首批是否需要同时支持 HTML / Markdown / TXT | FEAT-005 / SCR-003 | 若研发排期紧，可先 TXT + Markdown，HTML 作为后续增强。 |
| Q-003 | 是否接受 React / TypeScript / Vite 与 Node.js / TypeScript 作为研发技术栈 | architecture-spec/00 / 10 / 11 | 架构评审时确认或改写。 |
| Q-004 | 是否接受 SQLite 本地文件数据库与 Docker volume 作为 v0.1 存储方案 | architecture-spec/04 | 架构评审时确认；若改 PostgreSQL 需 architecture-change-run。 |
| Q-005 | 原始文本是否默认持久化在本地任务历史中 | architecture-spec/04 / 06 | 架构评审时确认隐私策略。 |
