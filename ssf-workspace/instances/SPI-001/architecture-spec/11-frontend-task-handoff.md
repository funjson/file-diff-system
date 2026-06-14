# 11 Frontend Task Handoff

## 0. Role

你是前端 AI。目标是实现本地文件差异工作台的 Web UI：对比工作台、差异查看页、报告面板、任务列表与批量汇总。不得新增营销首页、登录、云同步、团队协作或默认多窗口并排。

## 1. Must Read

| Priority | File |
|---|---|
| P0 | architecture-spec/00-architecture-brief.md |
| P0 | architecture-spec/05-api-contracts.md |
| P0 | architecture-spec/08-frontend-architecture.md |
| P0 | architecture-spec/09-implementation-slices.md |
| P0 | architecture-spec/11-frontend-task-handoff.md |
| P0 | architecture-spec/12-test-and-acceptance-map.md |
| P0 | architecture-spec/13-traceability-matrix.md |
| P0 | ssf-workspace/instances/SPI-001/prototype-input/02-screen-contracts.md |
| P0 | ssf-workspace/instances/SPI-001/prototype-input/03-flow-contracts.md |
| P0 | ssf-workspace/instances/SPI-001/prototype-input/06-ui-annotation-handoff.md |
| P0 | ssf-workspace/instances/SPI-001/product-spec/07-ui-ia-screen-inventory.md |
| P0 | ssf-workspace/instances/SPI-001/product-spec/08-structured-ui-interaction-spec.md |
| P0 | ssf-workspace/instances/SPI-001/product-spec/09-prototype-prompt-ui-annotation.md |

## 2. Frontend Prototype Input Gate

| Gate Item | Value |
|---|---|
| prototype-input/02-screen-contracts.md | present |
| prototype-input/03-flow-contracts.md | present |
| prototype-input/06-ui-annotation-handoff.md | present |
| user_decision | not_required_for_prototype_input |
| frontend_input_mode | prototype_input_ready |
| allowed_frontend_action | functional_frontend_development_after_architecture_review |

The page and component plan below can be used for frontend implementation once the architecture-human-review gate is handled. Prototype-input is ready; remaining human-review items are implementation stack, SQLite/local persistence, raw text retention and file-size/batch limits.

## 3. Page Implementation Order

| frontend_task_id | Page | Components | API | Acceptance |
|---|---|---|---|---|
| FE-001 | SCR-001 WorkbenchPage | CMP-001~CMP-008 | POST /api/tasks | AC-001 / AC-002 |
| FE-002 | SCR-002 DiffViewerPage | CMP-009~CMP-015 | GET /api/tasks/{id}/diff | AC-003 / AC-004 |
| FE-003 | SCR-003 ReportPanelPage | CMP-016~CMP-021 | POST /api/reports | AC-005 |
| FE-004 | SCR-004 TaskListPage | CMP-022~CMP-027 | GET /api/tasks, batch APIs | AC-006 |
| FE-005 | Global states | layout, feedback, responsive, offline | all APIs | UIA-001~UIA-008 |

## 4. API Client Usage

| Client | UI Usage |
|---|---|
| taskApi.createTask | Start compare from SCR-001 |
| taskApi.updateRules | Apply rule changes and optionally recompute |
| diffApi.getDiffView | Render side-by-side/unified/only-diff blocks |
| diffApi.getDiffBlock | Support next/previous navigation |
| reportApi.createReport | Generate preview and copy/export content |
| batchApi.createBatchGroup | Add many tasks from SCR-004 |
| taskApi.listTasks | Render task cards and summary |
| taskApi.retryTask | Retry failed task |
| taskApi.deleteTask | Delete task card |

## 5. Mock Data Strategy

Until backend is available, use mock responses that exactly follow `05-api-contracts.md`.

| Mock | Must Include |
|---|---|
| mockTaskCreated | task id, status, rules, statistics |
| mockDiffView | added, removed, modified and context blocks |
| mockNoDiffView | no-diff statistics and empty blocks |
| mockReport | markdown preview and download_url |
| mockBatch | mixed success/no-diff/failed task states |

Delete or gate mocks before production Docker smoke. Do not let mock-only fields leak into API contracts.

## 6. Prototype And Annotation Usage

Use prototype-input as the formal UI execution source, with product-spec files as upstream product context:

| Source | Use |
|---|---|
| prototype-input/02 | Screens, regions, component mapping, page states |
| prototype-input/03 | PFLOW triggers, validations, recovery and route sequences |
| prototype-input/06 | UI annotation handoff for layout, copy, interaction and QA notes |
| product-spec/07 | Product-level routes, page goals, navigation |
| product-spec/08 | Product-level components, regions, UI assertions |
| product-spec/09 | Prompt-level layout and original annotation source |

If a later visual prototype is generated, compare it against `prototype-input/02/03/06` and this implementation before UI polish.

## 7. UI Acceptance

| AC | UI Evidence |
|---|---|
| AC-001 | Left/right text complete enables start; empty side disables start |
| AC-002 | Rule toggle changes request and visible result after recompute |
| AC-003 | Diff statistics and blocks render for different text |
| AC-004 | Next diff scrolls and highlights the target block |
| AC-005 | Copy current diff uses clipboard and shows feedback; report export starts download |
| AC-006 | Task list shows mixed status and opens selected task detail |

## 8. Forbidden

- Do not create a landing page as the first screen.
- Do not add login/register/team/cloud UI.
- Do not hide required error/empty/loading states.
- Do not hardcode fake data once API is available.
- Do not invent pages outside SCR-001~SCR-004 without change-run.
- Do not ignore `prototype-input/02/03/06` when implementing screen structure, flows and annotated interactions.
