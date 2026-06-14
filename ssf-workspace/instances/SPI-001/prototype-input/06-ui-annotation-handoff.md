# 06 UI 标注交付

> 本文档面向前端 AI、测试 AI 和设计交付。它把关键组件与功能、规则、验收、测试断言连接起来。

## 0. 文档元信息

| 字段 | 内容 |
|---|---|
| document_id | PROTO-ANNOTATION-HANDOFF-001 |
| instance_id | SPI-001 |
| version | v0.1 |
| base_ui_spec | UI-SPEC-001 |
| base_prototype_annotation | PROTOTYPE-ANNOTATION-001 |
| generated_at | 2026-06-14 |
| review_gate | prototype-input-auto-review |
| review_status | auto_checked |

## 1. 标注覆盖规则

| 组件类型 | 是否必须标注 | 说明 |
|---|---|---|
| 页面主入口 | yes | 影响导航或核心任务 |
| 可点击组件 | yes | 影响交互和测试 |
| 表单组件 | yes | 影响校验和错误状态 |
| 数据绑定组件 | yes | 影响实现理解 |
| 规则约束组件 | yes | 关联 BR / AC |
| 状态变化组件 | yes | 关联 loading / empty / error / permission |
| 纯展示组件 | optional | 只在影响理解时标注 |

## 2. 标注总表

| annotation_id | screen_id | component_id | layer_name | feature_id | rule_id | ac_id | implementation_note | test_assertion |
|---|---|---|---|---|---|---|---|---|
| PANN-001 | SCR-001 | CMP-001 | CMP-001 left file upload | FEAT-001 | BR-002 | AC-001 | 上传左侧文本类文件后填充左侧输入区 | 上传 TXT 后左侧文本区出现内容 |
| PANN-002 | SCR-001 | CMP-002 | CMP-002 right file upload | FEAT-001 | BR-002 | AC-001 | 上传右侧文本类文件后填充右侧输入区 | 上传 TXT 后右侧文本区出现内容 |
| PANN-003 | SCR-001 | CMP-003 | CMP-003 left text input | FEAT-001 | BR-001 | AC-001 | 左侧文本输入支持粘贴和编辑 | 左侧为空时开始按钮不可用 |
| PANN-004 | SCR-001 | CMP-004 | CMP-004 right text input | FEAT-001 | BR-001 | AC-001 | 右侧文本输入支持粘贴和编辑 | 右侧为空时开始按钮不可用 |
| PANN-005 | SCR-001 | CMP-005 | CMP-005 compare rules | FEAT-002 | BR-003 / BR-004 | AC-002 | 规则开关改变后应影响对比结果 | 忽略空格后仅空格差异不展示 |
| PANN-006 | SCR-001 | CMP-006 | CMP-006 start compare | FEAT-001 | BR-001 | AC-001 | 左右内容完整才可点击；点击进入 SCR-002 | 输入完整后点击进入差异查看页 |
| PANN-007 | SCR-001 | CMP-008 | CMP-008 task list entry | FEAT-006 | BR-012 | AC-006 | 打开任务列表与批量汇总页 | 点击后进入 SCR-004 |
| PANN-008 | SCR-002 | CMP-009 | CMP-009 diff summary | FEAT-003 | BR-005 | AC-003 | 展示新增、删除、修改统计 | 不同文本生成差异统计 |
| PANN-009 | SCR-002 | CMP-010 | CMP-010 view switch | FEAT-004 | BR-007 | AC-004 | 支持双栏和统一视图切换 | 切换后差异内容仍可阅读 |
| PANN-010 | SCR-002 | CMP-011 | CMP-011 diff only toggle | FEAT-004 | BR-006 | AC-004 | 开启后隐藏无差异文本行 | 只看差异时无差异行不可见 |
| PANN-011 | SCR-002 | CMP-012 | CMP-012 diff navigation | FEAT-004 | BR-006 | AC-004 | 上一个/下一个差异滚动并高亮目标块 | 点击下一个滚动到对应差异块 |
| PANN-012 | SCR-002 | CMP-015 | CMP-015 diff block | FEAT-004 / FEAT-005 | BR-005 / BR-006 | AC-003 / AC-004 / AC-005 | 差异块可定位、选中、复制；区分新增/删除/修改 | 复制内容包含差异上下文 |
| PANN-013 | SCR-003 | CMP-016 | CMP-016 report summary | FEAT-005 | BR-009 | AC-005 | 报告摘要包含文件名、规则和差异统计 | 报告可脱离系统阅读 |
| PANN-014 | SCR-003 | CMP-017 | CMP-017 report format selector | FEAT-005 | BR-009 | AC-005 | 切换 TXT / Markdown / HTML 后预览变化 | 格式切换刷新报告预览 |
| PANN-015 | SCR-003 | CMP-018 | CMP-018 copy current diff | FEAT-005 | BR-006 / BR-010 | AC-005 | 复制当前高亮差异块 | 复制后显示成功反馈 |
| PANN-016 | SCR-003 | CMP-019 | CMP-019 copy all summary | FEAT-005 | BR-010 | AC-005 | 复制全部差异摘要 | 剪贴板内容包含摘要和统计 |
| PANN-017 | SCR-003 | CMP-020 | CMP-020 export report | FEAT-005 | BR-009 / BR-010 | AC-005 | 导出所选格式报告 | 导出内容包含摘要和明细 |
| PANN-018 | SCR-003 | CMP-021 | CMP-021 report preview | FEAT-005 | BR-009 / BR-010 | AC-005 | 展示将复制或导出的报告内容 | 预览包含文件名、规则、统计、明细 |
| PANN-019 | SCR-004 | CMP-022 | CMP-022 add task | FEAT-006 | BR-012 | AC-006 | 添加任务，进入 SCR-001 | 点击后进入对比工作台 |
| PANN-020 | SCR-004 | CMP-023 | CMP-023 batch upload | FEAT-006 | BR-008 / BR-012 | AC-006 | 添加多组任务的入口 | 多组任务进入列表 |
| PANN-021 | SCR-004 | CMP-024 | CMP-024 task card | FEAT-006 | BR-011 / BR-012 | AC-006 | 展示任务状态并进入详情 | 点击任务卡进入 SCR-002 |
| PANN-022 | SCR-004 | CMP-025 | CMP-025 batch summary | FEAT-006 | BR-012 | AC-006 | 展示任务级统计 | 成功、无差异、失败可区分 |
| PANN-023 | SCR-004 | CMP-026 | CMP-026 retry task | FEAT-006 | BR-012 | AC-006 | 重试失败任务 | 失败任务可重试 |
| PANN-024 | SCR-004 | CMP-027 | CMP-027 delete task | FEAT-006 | BR-012 | AC-006 | 删除任务 | 任务从列表移除 |

## 3. 缺失标注清单

| component_id | screen_id | 缺失原因 | 建议补充 |
|---|---|---|---|
| 无 | 无 | 关键可交互、表单、数据绑定、规则约束和状态变化组件均已覆盖 | 无 |

## 4. 前端 AI 使用说明

- 以 `product-spec/08-structured-ui-interaction-spec.md` 为页面事实源。
- 以本文件理解 Figma layer 与业务规则的关系。
- 不从视觉稿反推出新业务规则。
- 发现原型与规格冲突时，以 `product-spec/` 为准，并提交待确认问题。
- `prototype-input/` 只辅助实现和验证，不得替代 `product-spec/10-product-baseline-change.md`。

