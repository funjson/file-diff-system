# 10 产品基线与变更说明

## 0. 文档元信息

| 字段 | 内容 |
|---|---|
| document_id | BASELINE-CHANGE-001 |
| instance_id | SPI-001 |
| current_version | v0.1 |
| previous_version | 无 |
| related_documents | REQ-ANALYSIS-001 / PRD-001 / PRODUCT-ARCH-001 / FEATURE-SPEC-001 / UI-IA-001 / UI-SPEC-001 / PROTOTYPE-ANNOTATION-001 |
| generated_at | 2026-06-13 |
| review_gate | baseline-auto-review |
| review_status | ready_for_review |

## 1. 当前产品基线摘要

| 项目 | 当前基线 |
|---|---|
| 产品定位 | 本地离线、Docker 部署、浏览器访问的单人文件差异工作台 |
| 目标用户 | ROLE-001 本地使用者 |
| 核心目标 | 快速完成文本差异识别、定位、复制与报告输出 |
| 核心能力 | 文件/文本输入、规则配置、差异计算、差异查看、复制导出、多任务汇总、本地离线运行 |
| 产品模块 | MOD-001 至 MOD-007 |
| 核心页面 | SCR-001 对比工作台、SCR-002 差异查看页、SCR-003 报告面板、SCR-004 任务列表与批量汇总 |
| 核心流程 | 单次文本对比流程、报告输出流程、多任务查看流程 |
| 关键业务规则 | 无登录、完全离线、TXT 优先、默认双栏、支持复制差异块、支持导出报告 |

## 2. 版本历史

| version | change_id | change_type | 摘要 | 状态 |
|---|---|---|---|---|
| v0.1 | CHG-001 | 新增 | 初始产品基线，覆盖本地离线文件比对核心闭环 | ready_for_review |

## 3. 产品架构基线

| module_id | 模块名称 | 当前状态 | 关联需求 | 关联功能任务 |
|---|---|---|---|---|
| MOD-001 | 输入与任务模块 | ready_for_review | REQ-001 / REQ-002 | FEAT-001 |
| MOD-002 | 对比规则模块 | ready_for_review | REQ-004 | FEAT-002 |
| MOD-003 | 差异计算模块 | ready_for_review | REQ-001 / REQ-003 | FEAT-003 |
| MOD-004 | 差异查看模块 | ready_for_review | REQ-003 | FEAT-004 |
| MOD-005 | 复制与报告模块 | ready_for_review | REQ-005 | FEAT-005 |
| MOD-006 | 任务历史模块 | ready_for_review | REQ-006 | FEAT-006 |
| MOD-007 | 本地运行边界模块 | ready_for_review | REQ-007 | FEAT-001 至 FEAT-006 |

## 4. 功能基线

| feature_id | 功能名称 | 当前状态 | 关联页面 | 关键规则 | 关键验收 |
|---|---|---|---|---|---|
| FEAT-001 | 创建对比任务 | ready_for_review | SCR-001 | BR-001 / BR-002 | AC-001 |
| FEAT-002 | 配置对比规则 | ready_for_review | SCR-001 | BR-003 / BR-004 | AC-002 |
| FEAT-003 | 生成文本差异 | ready_for_review | SCR-002 | BR-005 | AC-003 |
| FEAT-004 | 查看与定位差异 | ready_for_review | SCR-002 | BR-006 / BR-007 | AC-004 |
| FEAT-005 | 复制与导出报告 | ready_for_review | SCR-003 | BR-009 / BR-010 | AC-005 |
| FEAT-006 | 多任务与批量汇总 | ready_for_review | SCR-004 | BR-011 / BR-012 | AC-006 |

## 5. 页面基线

| screen_id | 页面名称 | 页面职责 | 关联功能 | 当前状态 |
|---|---|---|---|---|
| SCR-001 | 对比工作台 | 输入左右文本/文件并创建对比任务 | FEAT-001 / FEAT-002 | ready_for_review |
| SCR-002 | 差异查看页 | 展示、筛选、定位、复制差异 | FEAT-003 / FEAT-004 | ready_for_review |
| SCR-003 | 报告面板 | 复制摘要、复制差异、导出报告 | FEAT-005 | ready_for_review |
| SCR-004 | 任务列表与批量汇总 | 管理多组任务与查看汇总 | FEAT-006 | ready_for_review |

## 6. 业务规则基线

| rule_id | 规则名称 | 规则内容 | 关联功能 | 当前状态 |
|---|---|---|---|---|
| BR-001 | 输入完整规则 | 左右内容均存在才允许开始对比 | FEAT-001 | ready_for_review |
| BR-002 | 文件类型规则 | TXT 优先，兼容其他文本类格式 | FEAT-001 | ready_for_review |
| BR-003 | 规则刷新规则 | 对比规则变更后差异结果需要刷新 | FEAT-002 | ready_for_review |
| BR-004 | 默认大小写规则 | 默认不忽略大小写 | FEAT-002 | ready_for_review |
| BR-005 | 差异类型规则 | 至少区分新增、删除、修改 | FEAT-003 | ready_for_review |
| BR-006 | 差异块操作规则 | 差异块可定位、选中、复制 | FEAT-004 / FEAT-005 | ready_for_review |
| BR-007 | 默认视图规则 | 默认使用左右双栏视图 | FEAT-004 | ready_for_review |
| BR-008 | 多窗口边界规则 | v0.1 不默认做多窗口并排 | FEAT-004 / FEAT-006 | ready_for_review |
| BR-009 | 报告内容规则 | 报告包含文件名、规则、统计、差异明细 | FEAT-005 | ready_for_review |
| BR-010 | 复制可读规则 | 复制内容可脱离系统阅读 | FEAT-005 | ready_for_review |
| BR-011 | 多任务详情规则 | 多任务详情仍采用双栏差异查看 | FEAT-006 | ready_for_review |
| BR-012 | 汇总统计规则 | 批量汇总展示任务级统计，不强制多窗口并排 | FEAT-006 | ready_for_review |

## 7. 关键决策日志

| decision_id | 决策问题 | 最终决策 | 选择原因 | 影响范围 | 关联文档 |
|---|---|---|---|---|---|
| DEC-001 | 是否需要登录权限 | v0.1 不做登录、权限、角色 | 本地单人使用，权限体系增加负担 | MOD-007 / SCR 全部 | PRD-001 |
| DEC-002 | 是否联网 | 完全离线运行 | 用户明确要求离线，不依赖云服务 | MOD-007 | PRD-001 |
| DEC-003 | 是否做多窗口对比 | 默认双栏，不做默认多窗口并排 | 多窗口复杂度高，v0.1 用多任务承载大量场景 | MOD-004 / MOD-006 | PRODUCT-ARCH-001 |
| DEC-004 | 主要支持文件类型 | TXT 优先，兼容其他文本格式 | 贴近日常主要场景，同时保留扩展空间 | MOD-001 | FEATURE-SPEC-001 |
| DEC-005 | 是否需要报告 | 必须支持复制与导出差异报告 | 用户需要沉淀和转交差异结果 | MOD-005 / SCR-003 | FEATURE-SPEC-001 |
| DEC-006 | 大量比对如何承载 | 通过任务列表与批量汇总承载 | 避免把主界面做成复杂多窗口 | MOD-006 / SCR-004 | UI-IA-001 |

## 8. 废弃设计清单

| deprecated_id | 废弃内容 | 原 ID | 废弃原因 | 替代方案 |
|---|---|---|---|---|
| DEP-001 | 登录、注册、账号权限体系 | SCOPE-OUT-001 | 用户明确不需要 | 本地单人无登录使用 |
| DEP-002 | 多人协作、评论、审批 | SCOPE-OUT-002 | 无协作流程 | 报告复制与导出 |
| DEP-003 | 云端存储、云同步、外部 API | SCOPE-OUT-003 | 完全离线约束 | 本地运行与本地结果 |
| DEP-004 | 默认三栏/多窗口并排 | SCOPE-OUT-005 | v0.1 复杂度过高 | 双栏视图 + 任务切换 |
| DEP-005 | 自动合并或自动修复原文件 | SCOPE-OUT-004 | 当前只做差异报告 | 差异查看与复制 |

## 9. 变更记录

### CHG-001 初始产品基线

## 9.1 变更元信息

| 字段 | 内容 |
|---|---|
| change_id | CHG-001 |
| base_version | 无 |
| target_version | v0.1 |
| change_type | 新增 |
| change_reason | 建立本地离线文件差异工作台的首版产品事实基线 |
| requester | 用户 |

## 9.2 变更前

无既有产品基线。

## 9.3 变更后

- 新增产品定位：本地离线单人文件差异工作台。
- 新增模块：MOD-001 至 MOD-007。
- 新增功能：FEAT-001 至 FEAT-006。
- 新增页面：SCR-001 至 SCR-004。
- 新增规则：BR-001 至 BR-012。
- 新增关键决策：DEC-001 至 DEC-006。
- 新增废弃设计：DEP-001 至 DEP-005。

## 9.4 影响范围分析

| affected_type | affected_id | 影响说明 | 是否改变边界 | 需要修改的内容 |
|---|---|---|---|---|
| PRODUCT_ARCH | PRODUCT-ARCH-001 | 建立初始模块边界 | 不适用 | 无 |
| FEATURE | FEAT-001 至 FEAT-006 | 建立首版功能闭环 | 不适用 | 无 |
| SCREEN | SCR-001 至 SCR-004 | 建立首版页面结构 | 不适用 | 无 |
| RULE | BR-001 至 BR-012 | 建立首版业务规则 | 不适用 | 无 |
| AC | AC-001 至 AC-006 | 建立首版验收标准 | 不适用 | 无 |

## 9.5 回归关注点

| regression_id | 回归对象 | 回归原因 | 关联验收 |
|---|---|---|---|
| REG-001 | FEAT-001 / SCR-001 | 输入完整性决定能否开始对比 | AC-001 |
| REG-002 | FEAT-002 / BR-003 | 规则变化必须影响差异结果 | AC-002 |
| REG-003 | FEAT-004 / SCR-002 | 差异定位和复制是核心体验 | AC-004 / AC-005 |
| REG-004 | FEAT-005 / SCR-003 | 报告必须可脱离系统阅读 | AC-005 |
| REG-005 | FEAT-006 / SCR-004 | 多任务失败不应影响成功任务查看 | AC-006 |

## 9.6 待确认问题

| question_id | 问题 | 影响范围 | 建议处理 |
|---|---|---|---|
| Q-001 | 是否要在 v0.1 首发 HTML 报告导出 | FEAT-005 / SCR-003 | 研发阶段按排期确认 |

## 10. baseline-auto-review

| check_id | 检查项 | 结果 | 问题 | 修复动作 |
|---|---|---|---|---|
| CHECK-BASE-001 | 是否包含 current_version / previous_version | pass | 无 | 无 |
| CHECK-BASE-002 | 是否包含版本历史 | pass | 无 | 无 |
| CHECK-BASE-003 | 是否包含模块、功能、页面、规则基线 | pass | 无 | 无 |
| CHECK-BASE-004 | 是否记录关键决策和废弃设计 | pass | 无 | 无 |
| CHECK-BASE-005 | 是否包含 CHG-001 变更前后和影响范围 | pass | 无 | 无 |
| CHECK-BASE-006 | 是否避免技术实现越界 | pass | 无 | 无 |
