# 01 Domain Model

## 0. Document Metadata

| Field | Value |
|---|---|
| document_id | DOMAIN-MODEL-001 |
| instance_id | SPI-001 |
| status | draft |
| review_status | needs_human_review |

## 1. Domain Objects

| OBJ | Entity | Aggregate | Owner Module | Related FEAT | Description |
|---|---|---|---|---|---|
| OBJ-001 | DiffTask | DiffTaskAggregate | MOD-001 / MOD-003 / MOD-006 | FEAT-001 / FEAT-003 / FEAT-006 | 一次左右内容比对的工作单元，持有输入、规则、状态、结果和报告引用 |
| OBJ-002 | InputContent | DiffTaskAggregate | MOD-001 | FEAT-001 | 左侧或右侧文件/文本内容，包含名称、来源、文本、大小和编码信息 |
| OBJ-003 | CompareRuleSet | DiffTaskAggregate | MOD-002 | FEAT-002 | 一组对比规则：忽略空格、空行、大小写、换行处理 |
| OBJ-004 | DiffBlock | DiffResultAggregate | MOD-003 / MOD-004 | FEAT-003 / FEAT-004 / FEAT-005 | 连续的新增、删除或修改差异片段，可定位、复制和导出 |
| OBJ-005 | DiffReport | ReportAggregate | MOD-005 | FEAT-005 | 可复制或导出的报告，包含摘要、规则、统计、明细和格式 |
| OBJ-006 | BatchTaskGroup | BatchAggregate | MOD-006 | FEAT-006 | 多个 DiffTask 的集合，提供任务级状态汇总、失败重试和进入详情 |
| ARCH-OBJ-001 | DiffResult | DiffResultAggregate | MOD-003 / MOD-004 | FEAT-003 / FEAT-004 | architecture_assumption：PM 未单独列 OBJ，但实现上需要承载统计和 diff blocks |
| ARCH-OBJ-002 | ExportArtifact | ReportAggregate | MOD-005 | FEAT-005 | architecture_assumption：报告下载文件的服务端输出对象 |

## 2. Core Terms

| Term | Meaning | Trace |
|---|---|---|
| 左右内容 | 用户上传或粘贴的两侧文本输入 | FEAT-001 / SCR-001 / CMP-001~CMP-004 |
| 对比规则 | 影响差异计算的规则集合，不修改原文件 | FEAT-002 / BR-003 / CMP-005 |
| 差异块 | 一组连续新增、删除或修改内容 | FEAT-003 / FEAT-004 / CMP-015 |
| 双栏视图 | 默认差异阅读形态，左右文本并排展示 | BR-007 / SCR-002 / CMP-013 |
| 统一视图 | 将新增、删除、修改合并到单列展示的辅助阅读形态 | SCR-002 / CMP-014 |
| 报告 | 包含文件名、规则、统计、明细的离线可读文本或 HTML | FEAT-005 / BR-009 / SCR-003 |
| 批量任务 | 多个 DiffTask 的集合，不等同于目录级递归 diff | FEAT-006 / BR-012 / SCR-004 |

## 3. Lifecycle

### DiffTask

```text
DRAFT_INPUT
  -> READY_TO_COMPARE
  -> COMPARING
  -> COMPARED_NO_DIFF | COMPARED_HAS_DIFF | FAILED
  -> REPORT_GENERATED
  -> DELETED
```

| State | Entry Condition | Exit |
|---|---|---|
| DRAFT_INPUT | 创建任务但左右内容不完整 | 左右内容完整进入 READY_TO_COMPARE |
| READY_TO_COMPARE | 满足 BR-001 | 用户开始对比进入 COMPARING |
| COMPARING | Diff engine 正在计算 | 成功进入 COMPARED_*，失败进入 FAILED |
| COMPARED_NO_DIFF | 有统计但无 DiffBlock | 可生成无差异报告 |
| COMPARED_HAS_DIFF | 至少一个 DiffBlock | 可查看、复制、导出 |
| FAILED | 文件不可读、内容过大、算法异常 | 可重试或删除 |
| REPORT_GENERATED | 已生成一个或多个 DiffReport | 可继续查看或删除 |

### DiffReport

```text
DRAFT_PREVIEW -> GENERATED -> DOWNLOADED | COPIED -> DELETED
```

### BatchTaskGroup

```text
EMPTY -> PARTIAL -> RUNNING -> COMPLETED | COMPLETED_WITH_FAILURES -> DELETED
```

## 4. Business Invariants

| invariant_id | Rule | Trace |
|---|---|---|
| INV-001 | DiffTask 必须同时拥有 left 和 right 两个 InputContent 后才允许 compare | BR-001 / AC-001 |
| INV-002 | CompareRuleSet 变化后，已有 DiffResult 必须标记 stale 或重新计算 | BR-003 / AC-002 |
| INV-003 | DiffBlock.type 只能是 added / removed / modified / unchanged-context 中的实现枚举，UI 至少展示 added / removed / modified | BR-005 / AC-003 |
| INV-004 | DiffBlock 必须保留定位信息，支持上一个/下一个跳转 | BR-006 / AC-004 |
| INV-005 | Report 必须包含文件名、规则、统计和明细 | BR-009 / UIA-005 |
| INV-006 | BatchTaskGroup 中单个任务失败不得阻塞其他成功任务查看 | FEAT-006 / UIA-008 |
| INV-007 | 系统不得创建登录、组织、云同步、外部 API 相关领域对象 | REQ-007 / MOD-007 |

## 5. MOD Mapping

| MOD | Domain Ownership | Entities |
|---|---|---|
| MOD-001 输入与任务模块 | 创建任务、读取上传/粘贴输入 | DiffTask / InputContent |
| MOD-002 对比规则模块 | 管理规则、触发结果刷新 | CompareRuleSet |
| MOD-003 差异计算模块 | 生成统计和差异块 | DiffResult / DiffBlock |
| MOD-004 差异查看模块 | 暴露可读视图和定位数据 | DiffResult / DiffBlock |
| MOD-005 复制与报告模块 | 报告生成、预览、导出 | DiffReport / ExportArtifact |
| MOD-006 任务历史模块 | 批量任务集合和状态汇总 | BatchTaskGroup / DiffTask |
| MOD-007 本地运行边界模块 | 全局约束和安全边界 | No separate entity; constrains all modules |
