# 09 Implementation Slices

## 0. Document Metadata

| Field | Value |
|---|---|
| document_id | IMPLEMENTATION-SLICES-001 |
| instance_id | SPI-001 |
| status | draft |

## 1. Recommended Order

| slice_id | Slice | Goal | Depends On |
|---|---|---|---|
| SLC-001 | Local runtime and single compare creation | User can input left/right text and create a local task | none |
| SLC-002 | Diff calculation and review loop | User can generate and read side-by-side/unified diff | SLC-001 |
| SLC-003 | Copy and report export loop | User can copy diff blocks and export reports | SLC-002 |
| SLC-004 | Task list and batch summary loop | User can manage many tasks and enter detail | SLC-002 |
| SLC-005 | Reliability, limits and acceptance hardening | Product works safely with errors, large-ish input and Docker local mode | SLC-001~SLC-004 |

## 2. SLC-001 Local Runtime And Single Compare Creation

| Item | Content |
|---|---|
| FEAT | FEAT-001 / FEAT-002 |
| SCR / CMP | SCR-001 / CMP-001~CMP-008 |
| API | GET /api/health, POST /api/tasks, PATCH /api/tasks/{id}/rules |
| DATA | diff_tasks, input_contents, compare_rule_sets |
| Backend tasks | Create app server, SQLite migrations, task repository, input validation, rules validation |
| Frontend tasks | Build WorkbenchPage, file upload controls, text areas, rule switches, disabled start button |
| Tests | AC-001, AC-002, input incomplete, file unreadable |
| Acceptance |左右文本完整后可创建任务；空输入不能开始；规则默认值符合 BR-004 |

## 3. SLC-002 Diff Calculation And Review Loop

| Item | Content |
|---|---|
| FEAT | FEAT-003 / FEAT-004 |
| SCR / CMP | SCR-002 / CMP-009~CMP-015 |
| API | POST /api/tasks/{id}/compare, GET /api/tasks/{id}/diff, GET /api/tasks/{id}/diff/blocks/{block_id} |
| DATA | diff_results, diff_blocks |
| Backend tasks | DiffEnginePort, jsdiff adapter, normalization, statistics, block ordering |
| Frontend tasks | DiffViewerPage, stats bar, view switch, only-diff toggle, next/previous navigation |
| Tests | AC-003, AC-004, no diff, added/removed/modified, stale result |
| Acceptance |两段不同文本返回统计和差异块；点击下一个差异滚动并高亮目标块 |

## 4. SLC-003 Copy And Report Export Loop

| Item | Content |
|---|---|
| FEAT | FEAT-005 |
| SCR / CMP | SCR-003 / CMP-016~CMP-021, CMP-015 |
| API | POST /api/reports, GET /api/reports/{id}/download |
| DATA | diff_reports |
| Backend tasks | ReportFormatterPort, TXT/Markdown/HTML formatters, safe HTML escaping |
| Frontend tasks | ReportPanelPage, format selector, preview, copy current diff, copy summary, download |
| Tests | AC-005, report includes file names/rules/stats/details, HTML escaping |
| Acceptance |复制差异块后剪贴板包含上下文；报告可离线阅读 |

## 5. SLC-004 Task List And Batch Summary Loop

| Item | Content |
|---|---|
| FEAT | FEAT-006 |
| SCR / CMP | SCR-004 / CMP-022~CMP-027 |
| API | GET /api/tasks, POST /api/batch-groups, GET /api/batch-groups/{id}, POST /api/tasks/{id}/retry, DELETE /api/tasks/{id} |
| DATA | batch_groups, diff_tasks |
| Backend tasks | Batch service, in-memory queue, per-task status, retry failed item, summary counts |
| Frontend tasks | TaskListPage, task cards, summary stats, failed item section, retry/delete buttons |
| Tests | AC-006, empty list, success/failure mixed batch, failed item does not block success |
| Acceptance |多组任务生成后能看到每组状态并进入详情 |

## 6. SLC-005 Reliability, Limits And Acceptance Hardening

| Item | Content |
|---|---|
| FEAT | FEAT-001~FEAT-006 |
| SCR / CMP | SCR-001~SCR-004 / all CMP |
| API | All APIs plus error responses |
| DATA | All tables |
| Backend tasks | Payload limits, no raw text logs, Docker volume, startup recovery for running tasks |
| Frontend tasks | Loading/empty/error/offline states, responsive stacking, accessibility checks |
| Tests | Contract tests, Playwright flows PFLOW-001/PFLOW-002, visual smoke, Docker local smoke |
| Acceptance |核心闭环在 Docker 本地启动后可通过浏览器完成，且不出现登录/云/外部 API 入口 |
