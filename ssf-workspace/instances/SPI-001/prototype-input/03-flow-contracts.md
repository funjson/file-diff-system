# 03 流程合同

> 本文档定义可点击原型必须保留的页面流转和关键交互。流程只能来自 UI IA、功能任务规格或原型标注文档。

## 0. 文档元信息

| 字段 | 内容 |
|---|---|
| document_id | PROTO-FLOW-CONTRACTS-001 |
| instance_id | SPI-001 |
| version | v0.1 |
| base_ui_ia | UI-IA-001 |
| base_feature_spec | FEATURE-SPEC-001 |
| base_prototype_annotation | PROTOTYPE-ANNOTATION-001 |
| generated_at | 2026-06-14 |
| review_gate | prototype-input-auto-review |
| review_status | auto_checked |

## 1. 流程总表

| flow_id | 流程名称 | 起点 | 终点 | 关联功能 | 优先级 |
|---|---|---|---|---|---|
| PFLOW-001 | 单次文本对比流程 | SCR-001 | SCR-003 | FEAT-001 / FEAT-002 / FEAT-003 / FEAT-004 / FEAT-005 | high |
| PFLOW-002 | 多任务查看流程 | SCR-001 / SCR-002 | SCR-002 | FEAT-006 / FEAT-004 | high |
| PFLOW-003 | 无差异结果流程 | SCR-001 | SCR-002 | FEAT-003 / FEAT-004 | medium |
| PFLOW-004 | 失败任务恢复流程 | SCR-004 | SCR-004 | FEAT-006 | medium |

## 2. PFLOW-001 单次文本对比流程

### 2.1 页面顺序

```text
SCR-001 -> SCR-002 -> SCR-003
```

### 2.2 关键交互

| step | source_screen | component_id | 用户动作 | target_screen / state | 关联功能 |
|---|---|---|---|---|---|
| 1 | SCR-001 | CMP-001 / CMP-003 | 上传或粘贴左侧文本 | SCR-001 / STATE-003 或 STATE-002 | FEAT-001 |
| 2 | SCR-001 | CMP-002 / CMP-004 | 上传或粘贴右侧文本 | SCR-001 / STATE-002 | FEAT-001 |
| 3 | SCR-001 | CMP-005 | 切换对比规则 | SCR-001 / STATE-002 | FEAT-002 |
| 4 | SCR-001 | CMP-006 | 点击开始对比 | SCR-002 / STATE-005 -> STATE-006 | FEAT-003 |
| 5 | SCR-002 | CMP-012 | 点击下一个差异 | SCR-002 / 高亮 CMP-015 | FEAT-004 |
| 6 | SCR-002 | CMP-015 | 选中差异块并复制 | SCR-002 / 成功反馈 | FEAT-004 / FEAT-005 |
| 7 | SCR-002 | 报告入口 | 打开报告 | SCR-003 / STATE-009 | FEAT-005 |
| 8 | SCR-003 | CMP-017 | 选择报告格式 | SCR-003 / CMP-021 刷新 | FEAT-005 |
| 9 | SCR-003 | CMP-020 | 点击导出报告 | SCR-003 / STATE-012 | FEAT-005 |

### 2.3 异常路径

| condition | 表现 | 恢复路径 | 关联验收 |
|---|---|---|---|
| 左右任意一侧为空 | CMP-006 禁用，提示补齐内容 | 补齐缺失输入 | AC-001 |
| 对比后无差异 | SCR-002 展示无差异摘要 | 返回 SCR-001 或打开任务列表 | AC-003 |
| 导出失败 | SCR-003 保留预览并显示重试提示 | 再次点击 CMP-020 | AC-005 |

### 2.4 原型工具提示

```text
请连接以下页面流转：
SCR-001 对比工作台 -> SCR-002 差异查看页 -> SCR-003 报告面板

关键点击：
- SCR-001 的 CMP-006 点击后进入 SCR-002。
- SCR-002 的报告入口点击后进入 SCR-003。
- SCR-003 的返回查看差异动作回到 SCR-002。
```

## 3. PFLOW-002 多任务查看流程

### 3.1 页面顺序

```text
SCR-001 或 SCR-002 -> SCR-004 -> SCR-002
```

### 3.2 关键交互

| step | source_screen | component_id | 用户动作 | target_screen / state | 关联功能 |
|---|---|---|---|---|---|
| 1 | SCR-001 | CMP-008 | 打开任务列表 | SCR-004 / STATE-014 | FEAT-006 |
| 2 | SCR-002 | 任务列表入口 | 打开任务列表 | SCR-004 / STATE-014 | FEAT-006 |
| 3 | SCR-004 | CMP-025 | 查看任务汇总 | SCR-004 / STATE-014 | FEAT-006 |
| 4 | SCR-004 | CMP-024 | 点击任务卡片 | SCR-002 / STATE-006 或 STATE-007 | FEAT-006 / FEAT-004 |
| 5 | SCR-004 | CMP-022 | 添加任务 | SCR-001 / STATE-001 | FEAT-006 |

### 3.3 异常路径

| condition | 表现 | 恢复路径 | 关联验收 |
|---|---|---|---|
| 任务列表为空 | SCR-004 展示空态和添加任务入口 | 点击 CMP-022 进入 SCR-001 | AC-006 |
| 部分任务失败 | 失败卡片展示原因和重试按钮 | 点击 CMP-026 重试 | AC-006 |

### 3.4 原型工具提示

```text
请连接以下页面流转：
SCR-001/SCR-002 -> SCR-004 -> SCR-002

关键点击：
- CMP-008 打开 SCR-004。
- CMP-024 任务卡片打开 SCR-002。
- CMP-022 添加任务打开 SCR-001。
```

## 4. PFLOW-003 无差异结果流程

### 4.1 页面顺序

```text
SCR-001 -> SCR-002
```

### 4.2 关键交互

| step | source_screen | component_id | 用户动作 | target_screen / state | 关联功能 |
|---|---|---|---|---|---|
| 1 | SCR-001 | CMP-006 | 点击开始对比 | SCR-002 / STATE-005 | FEAT-003 |
| 2 | SCR-002 | CMP-009 | 查看统计 | SCR-002 / STATE-007 | FEAT-004 |

### 4.3 异常路径

| condition | 表现 | 恢复路径 | 关联验收 |
|---|---|---|---|
| 无差异 | 显示“未发现差异”的摘要 | 返回 SCR-001 或进入 SCR-004 | AC-003 |

### 4.4 原型工具提示

```text
请为 SCR-002 生成无差异状态，统计为 0，保留返回工作台和任务列表入口。
```

## 5. PFLOW-004 失败任务恢复流程

### 5.1 页面顺序

```text
SCR-004 -> SCR-004
```

### 5.2 关键交互

| step | source_screen | component_id | 用户动作 | target_screen / state | 关联功能 |
|---|---|---|---|---|---|
| 1 | SCR-004 | CMP-026 | 点击重试 | SCR-004 / 任务从失败变为处理中或成功 | FEAT-006 |
| 2 | SCR-004 | CMP-027 | 点击删除 | SCR-004 / 任务列表减少一项 | FEAT-006 |

### 5.3 异常路径

| condition | 表现 | 恢复路径 | 关联验收 |
|---|---|---|---|
| 重试仍失败 | 保留失败原因和重试入口 | 用户可删除或再次重试 | AC-006 |

### 5.4 原型工具提示

```text
请在 SCR-004 中展示至少一个失败任务，保留 CMP-026 和 CMP-027。
```

