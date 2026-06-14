# 00 Architecture Brief

## 0. Document Metadata

| Field | Value |
|---|---|
| document_id | ARCH-BRIEF-001 |
| instance_id | SPI-001 |
| product_name | 本地文件差异工作台 |
| generated_at | 2026-06-14 |
| ssf_workspace_path | C:\Users\funjson\Documents\file-diff-system\ssf-workspace |
| spi_id | SPI-001 |
| target_instance | C:\Users\funjson\Documents\file-diff-system\ssf-workspace\instances\SPI-001 |
| output_dir | C:\Users\funjson\Documents\file-diff-system\ssf-workspace\instances\SPI-001\architecture-spec |
| readiness_status | ready_for_architecture |
| frontend_input_mode | prototype_input_ready |
| status | ready_for_review |
| review_gate | architecture-human-review |
| review_status | needs_human_review |

## 1. Architecture Goal And Scope

本架构包把 PM 阶段的产品事实转换为后端 AI、前端 AI、测试 AI 可执行的研发 handoff。范围限定为 v0.1：本地 Docker 部署、浏览器访问、完全离线、单人使用的文本文件差异工作台。

架构覆盖：

| Scope | Included |
|---|---|
| Input | TXT 优先的文件上传、左右文本粘贴、文本内容读取 |
| Compare | 规则配置、行级/词级/字符级差异计算、差异统计 |
| Review | 双栏视图、统一视图、只看差异、差异跳转和高亮 |
| Report | 复制差异块、复制摘要、导出 TXT / Markdown / HTML |
| Batch | 多任务列表、批量汇总、失败重试和删除 |
| Local boundary | 无登录、无云、无外部 API、单人本地运行 |

非目标范围保持 PM 事实：登录、云同步、团队协作、在线分享、自动合并、图片/PDF/Office 视觉对比、默认多窗口并排。

## 2. Input Gate And Files

| Gate Item | Value |
|---|---|
| user_provided_ssf_workspace_path | C:\Users\funjson\Documents\file-diff-system\ssf-workspace |
| user_provided_spi_id | SPI-001 |
| resolved_target_instance | C:\Users\funjson\Documents\file-diff-system\ssf-workspace\instances\SPI-001 |
| resolved_output_dir | C:\Users\funjson\Documents\file-diff-system\ssf-workspace\instances\SPI-001\architecture-spec |
| readiness_status | ready_for_architecture |
| frontend_input_mode | prototype_input_ready |

核心 PM 输入完整，`product-spec/04-product-architecture.md` 已通过人工评审，`prototype-input/02/03/06` 已由 prototype-run 补齐。本架构包可作为后端、前端和测试 handoff 输入；但技术栈、SQLite 本地存储、原始文本持久化策略和文件大小限制仍需 architecture-human-review 确认。

| Source | Status | Usage |
|---|---|---|
| ssf-workspace/index.md | present | 识别 SPI-001 和当前阶段 |
| instances/SPI-001/manifest.md | present | 读取实例状态、约束、review gate |
| product-spec/03-requirement-analysis.md | present | 提取 REQ / NEED / 边界 |
| product-spec/04-product-architecture.md | approved | 提取 MOD / OBJ / 架构决策 |
| product-spec/05-prd.md | present | 提取目标、范围、成功标准 |
| product-spec/06-feature-task-spec.md | present | 提取 FEAT / BR / AC |
| product-spec/07-ui-ia-screen-inventory.md | present | 提取 SCR / 导航 / 页面边界 |
| product-spec/08-structured-ui-interaction-spec.md | present | 提取 CMP / UI 状态 / 交互 |
| product-spec/09-prototype-prompt-ui-annotation.md | present | 提取原始流程和 UI 标注，作为 prototype-input 的上游产品依据 |
| product-spec/10-product-baseline-change.md | present | 提取基线、决策和回归关注点 |
| prototype-input/02-screen-contracts.md | present | 正式 screen contract；用于 SCR、region、component 和 state 映射 |
| prototype-input/03-flow-contracts.md | present | 正式 flow contract；用于 PFLOW、trigger、validation 和 recovery 映射 |
| prototype-input/06-ui-annotation-handoff.md | present | 正式 UI annotation handoff；用于布局、交互和验收标注 |

## 3. Architecture Assumptions

| assumption_id | Decision | Type | Reason | Needs Human Review |
|---|---|---|---|---|
| ARCH-ASM-001 | 前端使用 React / TypeScript / Vite | architecture_assumption | 与本地 Web 工作台、组件化差异视图匹配 | yes |
| ARCH-ASM-002 | 后端使用 Node.js / TypeScript / Express 或 NestJS 轻量模块化实现 | architecture_assumption | 便于复用 JS diff 库并在 Docker 内本地运行 | yes |
| ARCH-ASM-003 | v0.1 使用 SQLite 文件数据库挂载 Docker volume | architecture_assumption | 单人离线场景更轻，避免本地部署 PostgreSQL 成本 | yes |
| ARCH-ASM-004 | 文本差异计算封装成熟库，例如 jsdiff/diff-match-patch | architecture_assumption | 避免手写复杂 diff 算法，降低正确性风险 | yes |
| ARCH-ASM-005 | 不接入 AI provider、云存储、通知服务和外部内容源 | product_aligned_assumption | PM 已明确完全离线、无外部 API | no |
| ARCH-ASM-006 | 原始文本默认本地持久化到 SQLite 或本地文件存储，由用户部署环境承担本机隐私边界 | architecture_assumption | 支持任务历史和报告导出 | yes |
| ARCH-ASM-007 | 批量任务 v0.1 使用进程内任务队列，失败可重试，不引入 Redis | architecture_assumption | 单机本地运行，复杂队列收益低 | yes |

## 4. Open Questions

| question_id | Question | Impact | Suggested Default |
|---|---|---|---|
| ARCH-Q-001 | 最大文件大小和最大批量任务数是否需要硬指标 | Diff engine / API / UI performance | 先以 5MB 单文件、50 个批量任务作为软限制并可配置 |
| ARCH-Q-002 | 报告导出 v0.1 是否必须同时支持 HTML | FEAT-005 / SCR-003 | 保留 API 和 UI 入口，若排期紧先 TXT + Markdown |
| ARCH-Q-003 | 原始文本是否需要任务关闭后自动清理 | 隐私 / 生命周期 | 默认保留本地任务历史，提供手动删除 |
| ARCH-Q-004 | 是否接受 SQLite 作为 v0.1 持久化方案 | 部署 / 备份 / 数据迁移 | 本地单人默认 SQLite，后续可迁移 PostgreSQL |
| ARCH-Q-005 | 真实可视化原型生成后是否需要追加像素级一致性检查 | 前端 polish / UI 对齐 | 当前可按 prototype-input/02/03/06 启动功能研发；若后续生成真实原型，再执行 prototype-alignment-check |

## 5. Recommended Stack

| Layer | Recommendation | Trace |
|---|---|---|
| Frontend | React + TypeScript + Vite | SCR-001~SCR-004 / CMP-001~CMP-027 |
| UI state | TanStack Query for server state, Zustand or local reducer for compare workspace state | FEAT-001~FEAT-006 |
| Backend | Node.js + TypeScript + Express/Nest modular service | MOD-001~MOD-006 |
| Diff library | jsdiff or diff-match-patch behind DiffEnginePort | FEAT-003 / BR-005 / AC-003 |
| Persistence | SQLite with migration files and Docker volume | OBJ-001~OBJ-006 / FEAT-006 |
| File handling | Multer or Web File API upload to local backend; plain text decoding with UTF-8 first | FEAT-001 / BR-002 |
| Report rendering | Server-side formatter for TXT / Markdown / HTML | FEAT-005 / BR-009 |
| Tests | Vitest, Playwright, API contract tests | AC-001~AC-006 |
| Deployment | Docker Compose with app container and mounted data volume | REQ-007 / MOD-007 |

## 6. Architecture Principles

1. Keep the app offline by default: no remote API, no analytics, no login, no cloud sync.
2. Treat diff calculation as a domain service with replaceable engine implementation.
3. Keep raw inputs, normalized inputs, diff blocks and reports traceable to one task.
4. Implement slices by user value loops: input to compare, compare to review, review to report, multi-task to detail.
5. Do not let UI routes invent product scope beyond SCR-001~SCR-004.
6. Make batch operations non-blocking per task: one failed task must not hide successful results.
7. Make exported reports readable outside the system and include rules, file names, statistics and details.

## 7. Downstream AI Entry Points

| Consumer | Read First |
|---|---|
| Backend AI | 00, 01, 03, 04, 05, 06, 07, 09, 10, 12, 13 |
| Frontend AI | 00, 05, 08, 09, 11, 12, 13, prototype-input/02, prototype-input/03, prototype-input/06 |
| Test AI | 05, 09, 12, 13, product-spec/06, product-spec/08 |

Because prototype-input contracts are now present, frontend AI may use this package for functional frontend implementation after the architecture human-review gate is handled. Product-spec/07-09 remain upstream product references; prototype-input/02/03/06 are the formal UI execution inputs.
