# 05 Figma Make / 原型工具 Prompt

> 本文档把原型输入包重组为可直接投喂 prompt-to-prototype 工具的提示词。它优先服务 Figma Make，也可适配 Motiff / Uizard / UX Pilot。

## 0. 文档元信息

| 字段 | 内容 |
|---|---|
| document_id | PROTO-FIGMA-MAKE-PROMPTS-001 |
| instance_id | SPI-001 |
| version | v0.1 |
| base_master_brief | PROTO-MASTER-BRIEF-001 |
| base_screen_contracts | PROTO-SCREEN-CONTRACTS-001 |
| base_flow_contracts | PROTO-FLOW-CONTRACTS-001 |
| base_sample_data | PROTO-SAMPLE-DATA-001 |
| generated_at | 2026-06-14 |
| review_gate | prototype-input-auto-review |
| review_status | auto_checked |

## 1. 第一段：总控 Prompt

```text
你是资深产品设计师。请基于以下约束生成一个高保真、可点击的 Web 原型。

产品名称：本地文件差异工作台
原型类型：高保真可点击原型
端类型：Web desktop，工作台型应用
目标用户：单人本地使用者

必须生成以下主 Frame：
- SCR-001 对比工作台
- SCR-002 差异查看页
- SCR-003 报告面板
- SCR-004 任务列表与批量汇总

命名规则：
- 主 Frame 使用 "SCR-xxx screen_name"。
- 关键图层使用 "CMP-xxx component purpose"。
- 不要把 SCR / CMP / FEAT / BR / AC 显示成用户可见文案。

视觉方向：
- 工具型、克制、清晰、信息密度适中。
- 以文本内容和差异结果为视觉中心。
- 使用顶部工具栏、左右双栏、差异块、任务卡片、报告面板。
- 新增、删除、修改使用稳定语义色；不要只靠颜色表达差异。

禁止：
- 不新增未定义页面。
- 不新增未定义功能。
- 不新增未定义业务流程。
- 不加入登录、注册、账号、团队、云同步、在线分享、评论审批、营销页。
- 不把默认主界面做成多窗口并排。
```

## 2. 第二段：页面与流程合同 Prompt

```text
请按以下页面合同生成：

SCR-001 对比工作台：
- 顶部工具栏：产品名、任务列表入口、清空入口。
- 左右输入区：左文件上传、右文件上传、左文本输入、右文本输入。
- 规则区：忽略空格、忽略空行、忽略大小写、统一换行。
- 主操作：开始对比。
- 状态：空态、默认、禁用、错误。

SCR-002 差异查看页：
- 顶部摘要栏：文件名、规则摘要、差异统计。
- 差异导航栏：双栏/统一视图切换、只看差异、上一个/下一个。
- 主差异视图：默认左右双栏；支持统一视图状态。
- 差异块：可展示新增、删除、修改，可高亮当前差异。
- 状态：加载、有差异、无差异、错误。

SCR-003 报告面板：
- 报告摘要区：文件名、规则、统计。
- 格式选择：TXT / Markdown / HTML。
- 明细预览：展示报告文本。
- 操作区：复制当前差异、复制全部摘要、导出报告。
- 状态：默认、空态、错误、成功反馈。

SCR-004 任务列表与批量汇总：
- 批量入口区：添加任务、批量上传。
- 汇总统计区：总任务、有差异、无差异、失败。
- 任务列表区：任务卡片，展示文件名、状态、差异统计。
- 失败任务区：失败原因、重试、删除。
- 状态：空态、正常、错误。

请按以下流程连接可点击原型：
- PFLOW-001：SCR-001 -> SCR-002 -> SCR-003。
- PFLOW-002：SCR-001 或 SCR-002 -> SCR-004 -> SCR-002。
- PFLOW-003：SCR-001 -> SCR-002 无差异状态。
- PFLOW-004：SCR-004 内失败任务重试或删除。
```

## 3. 第三段：样例数据 Prompt

```text
请使用以下 mock 数据增强真实感，但不要把它当成产品功能或真实业务数据：

文件：
- 左侧：policy-v1.txt，12.4 KB
- 右侧：policy-v2.txt，13.1 KB

规则：
- 忽略空行：开启
- 忽略空格：关闭
- 忽略大小写：关闭
- 统一换行：开启

差异统计：
- 新增 3
- 删除 2
- 修改 4
- 共 9 处差异

差异块示例：
- 左：本制度适用于内部项目交付。
- 右：本制度适用于内部与外部项目交付。

任务汇总：
- 总任务 12
- 有差异 7
- 无差异 3
- 失败 2
```

## 4. 第四段：逐页修正 Prompt 模板

```text
请修正页面 <SCR-xxx screen_name>。

保留：
- 当前 screen_id。
- 当前 component_id。
- 当前主流程。
- 当前业务规则含义。

需要修正：
- <问题>

不得改变：
- 不新增规格外页面。
- 不新增规格外按钮。
- 不改变 FEAT / BR / AC 含义。
- 不把 ID 展示成用户可见文案。
```

## 5. Figma MCP 执行 Prompt

```text
使用 Figma MCP 创建原生 Figma 原型。

读取本 prototype-input 包：
- 00-prototype-master-brief.md
- 01-design-system-constraints.md
- 02-screen-contracts.md
- 03-flow-contracts.md
- 04-sample-data.md
- 05-figma-make-prompts.md
- 06-ui-annotation-handoff.md
- 07-prototype-review-checklist.md

创建主 Frame：
- SCR-001 对比工作台
- SCR-002 差异查看页
- SCR-003 报告面板
- SCR-004 任务列表与批量汇总

规则：
1. 使用 screen_id 命名 Frame。
2. 使用 component_id 命名关键 layer。
3. 不把 ID 显示为用户文案。
4. 使用一致的 spacing、typography、cards、tags、buttons。
5. 为 PFLOW-001 和 PFLOW-002 创建 prototype connections。
6. 为关键组件添加 annotation，包含 feature_id、rule_id、ac_id、implementation note、test assertion。
7. 不创建登录、团队、云同步、在线分享、评论审批、默认多窗口并排。

完成后执行一致性检查。真实原型没有生成前，CHECK-PROTOTYPE-001 至 CHECK-PROTOTYPE-006 保持 pending。
```

