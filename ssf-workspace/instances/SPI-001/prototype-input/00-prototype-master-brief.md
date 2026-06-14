# 00 原型生成总控说明

> 本文档是原型工具的总控输入，压缩产品背景、页面范围、ID 保留策略、禁止事项和输出要求。它不替代 PRD，也不新增产品事实。

## 0. 文档元信息

| 字段 | 内容 |
|---|---|
| document_id | PROTO-MASTER-BRIEF-001 |
| instance_id | SPI-001 |
| version | v0.1 |
| base_prd | PRD-001 |
| base_ui_ia | UI-IA-001 |
| base_ui_spec | UI-SPEC-001 |
| base_prototype_annotation | PROTOTYPE-ANNOTATION-001 |
| generated_at | 2026-06-14 |
| review_gate | prototype-input-auto-review |
| review_status | auto_checked |

## 1. 产品压缩背景

| 项目 | 内容 |
|---|---|
| 产品名称 | 本地文件差异工作台 |
| 产品一句话定位 | 本地离线、单人使用、浏览器访问的文本文件差异工作台 |
| 目标用户 | ROLE-001 本地使用者 |
| 核心价值 | 帮助用户快速完成文本差异识别、定位、复制和报告输出 |
| 本次原型目标 | 生成覆盖输入、对比、差异查看、报告输出、多任务汇总的高保真可点击 Web 原型 |
| 不覆盖内容 | 登录、注册、权限、团队协作、云同步、在线分享、默认多窗口并排、自动合并、PDF/图片视觉对比 |

## 2. 原型范围

| scope_id | 范围项 | 来源 | 说明 |
|---|---|---|---|
| PSCOPE-001 | 文本/文件输入工作台 | PRD-001 / UI-IA-001 | 覆盖上传、粘贴、规则配置、开始对比 |
| PSCOPE-002 | 差异查看与定位 | PRD-001 / UI-SPEC-001 | 覆盖双栏、统一视图、只看差异、差异跳转 |
| PSCOPE-003 | 差异复制与报告输出 | PRD-001 / UI-SPEC-001 | 覆盖复制当前差异、复制摘要、报告预览和导出 |
| PSCOPE-004 | 多任务与批量汇总 | PRD-001 / UI-IA-001 | 覆盖任务列表、汇总统计、失败重试和任务详情入口 |

## 3. 必须生成的页面

| screen_id | frame_name | 页面名称 | 页面目标 | 关联功能 |
|---|---|---|---|---|
| SCR-001 | SCR-001 对比工作台 | 对比工作台 | 输入左右文本/文件并创建任务 | FEAT-001 / FEAT-002 |
| SCR-002 | SCR-002 差异查看页 | 差异查看页 | 查看、筛选、定位、复制差异 | FEAT-003 / FEAT-004 |
| SCR-003 | SCR-003 报告面板 | 报告面板 | 复制差异、复制摘要、导出报告 | FEAT-005 |
| SCR-004 | SCR-004 任务列表与批量汇总 | 任务列表与批量汇总 | 管理多组任务和查看批量摘要 | FEAT-006 |

## 4. 必须保留的流程

| flow_id | 流程名称 | 页面顺序 | 关键交互 | 关联功能 |
|---|---|---|---|---|
| PFLOW-001 | 单次文本对比流程 | SCR-001 -> SCR-002 -> SCR-003 | CMP-006 开始对比；CMP-012 定位差异；CMP-020 导出报告 | FEAT-001 / FEAT-002 / FEAT-003 / FEAT-004 / FEAT-005 |
| PFLOW-002 | 多任务查看流程 | SCR-001 或 SCR-002 -> SCR-004 -> SCR-002 | CMP-008 打开任务列表；CMP-024 进入任务详情；CMP-026 重试失败任务 | FEAT-006 |

## 5. ID 保留策略

| ID 类型 | 保留位置 | 用户可见性 |
|---|---|---|
| SCR | Frame 名称 / 页面标注 | 不作为 UI 文案显示 |
| CMP | 关键 layer 名称 / 组件名 / annotation | 不作为 UI 文案显示 |
| FEAT | annotation / handoff table | 不作为 UI 文案显示 |
| BR | annotation / test note | 不作为 UI 文案显示 |
| AC | annotation / test note | 不作为 UI 文案显示 |

## 6. 原型工具禁止事项

| 禁止项 | 原因 | 来源 |
|---|---|---|
| 不新增规格外页面 | 防止原型漂移 | UI-IA-001 |
| 不新增规格外按钮或业务流程 | 防止实现和测试误解 | UI-SPEC-001 |
| 不把 ID 展示给终端用户 | ID 是交付标注，不是产品文案 | prototype-run |
| 不生成登录、团队、云同步入口 | 违背本地单人离线约束 | PRD-001 / BASELINE-CHANGE-001 |
| 不默认生成多窗口并排主界面 | v0.1 决策为双栏 + 多任务汇总 | PRODUCT-ARCH-001 / BASELINE-CHANGE-001 |

## 7. 总控 Prompt

```text
请基于本 prototype-input 包生成一个高保真可点击 Web 原型。

产品：本地文件差异工作台
端类型：Web desktop，支持响应式收缩到窄屏，但主设计以桌面工作台为准。
目标用户：单人本地使用者。

必须生成页面：
- SCR-001 对比工作台
- SCR-002 差异查看页
- SCR-003 报告面板
- SCR-004 任务列表与批量汇总

必须保留流程：
- PFLOW-001 单次文本对比流程
- PFLOW-002 多任务查看流程

Frame 和 layer 命名：
- 主 Frame 必须使用 screen_id + screen_name 命名。
- 关键组件 layer 必须使用 component_id + component_purpose 命名。
- 不得把 SCR / CMP / FEAT / BR / AC 显示为用户可见文案。

视觉方向：
- 工具型、克制、清晰、信息密度适中。
- 首屏就是可操作工作台，不做营销首页。
- 差异内容优先，新增、删除、修改用稳定语义色区分。

不得新增：
- 未在 screen contracts 中定义的页面。
- 未在 component contracts 中定义的核心按钮。
- 未在 flow contracts 中定义的业务流程。
- 登录、注册、团队、云同步、在线分享、评论审批、默认多窗口并排。
```

