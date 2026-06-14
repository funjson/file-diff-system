# 08 Frontend Architecture

## 0. Document Metadata

| Field | Value |
|---|---|
| document_id | FRONTEND-ARCHITECTURE-001 |
| instance_id | SPI-001 |
| status | ready_for_review |
| prototype_input_status | ready |
| frontend_input_mode | prototype_input_ready |

## 1. Frontend Prototype Input Gate

| Gate Item | Value |
|---|---|
| prototype-input/02-screen-contracts.md | present |
| prototype-input/03-flow-contracts.md | present |
| prototype-input/06-ui-annotation-handoff.md | present |
| user_decision | not_required_for_prototype_input |
| allowed_frontend_action | functional_frontend_development_after_architecture_review |
| required_follow_up | prototype-alignment-check if a visual prototype is generated later |

The route, component and PFLOW mappings below use product-spec/07-09 as product context and prototype-input/02/03/06 as formal UI execution contracts. Formal frontend-run can now rely on prototype-input readiness; it should still respect the architecture-human-review gate for stack, storage, privacy and file-size assumptions.

## 2. App Structure

```text
src/
  app/
    App.tsx
    router.tsx
    providers.tsx
  api/
    httpClient.ts
    taskApi.ts
    diffApi.ts
    reportApi.ts
    batchApi.ts
    types.ts
  features/
    workbench/
    diff-viewer/
    report-panel/
    task-list/
  components/
    layout/
    feedback/
    form/
  state/
    workspaceStore.ts
  tests/
```

## 3. Routes And SCR Mapping

| Route | Screen | Purpose | FEAT | Source |
|---|---|---|---|---|
| `/` | SCR-001 对比工作台 | Upload/paste left/right content, configure rules, start compare | FEAT-001 / FEAT-002 | prototype-input/02 + product-spec/07/08 |
| `/tasks/:taskId/diff` | SCR-002 差异查看页 | Display statistics, side-by-side/unified diff, navigation | FEAT-003 / FEAT-004 | prototype-input/02 + product-spec/07/08 |
| `/tasks/:taskId/report` | SCR-003 报告面板 | Preview, copy and export report | FEAT-005 | prototype-input/02 + product-spec/07/08 |
| `/tasks` | SCR-004 任务列表与批量汇总 | Manage many tasks and batch summary | FEAT-006 | prototype-input/02 + product-spec/07/08 |

## 4. PFLOW Mapping

Prototype-input flow contracts are present. Treat these PFLOW mappings as formal frontend flow inputs:

| PFLOW | Source Flow | Route Sequence | FEAT | AC |
|---|---|---|---|---|
| PFLOW-001 | prototype-input/03 PFLOW-001 单次对比到报告流程 | `/` -> `/tasks/:taskId/diff` -> `/tasks/:taskId/report` | FEAT-001~FEAT-005 | AC-001~AC-005 |
| PFLOW-002 | prototype-input/03 PFLOW-002 多任务管理流程 | `/` or `/tasks/:id/diff` -> `/tasks` -> `/tasks/:taskId/diff` | FEAT-006 / FEAT-004 | AC-006 / AC-004 |
| PFLOW-003 | prototype-input/03 PFLOW-003 规则调整与重新计算 | `/tasks/:taskId/diff` with rule change and recompute | FEAT-002 / FEAT-003 | AC-002 / AC-003 |
| PFLOW-004 | prototype-input/03 PFLOW-004 复制差异与导出报告 | `/tasks/:taskId/diff` -> `/tasks/:taskId/report` | FEAT-004 / FEAT-005 | AC-005 |

## 5. Page Containers And CMP Mapping

| Container | SCR | Components | API Dependencies |
|---|---|---|---|
| WorkbenchPage | SCR-001 | CMP-001~CMP-008 | POST /api/tasks, PATCH rules if task draft exists |
| DiffViewerPage | SCR-002 | CMP-009~CMP-015 | GET /api/tasks/{id}, GET /api/tasks/{id}/diff, POST compare |
| ReportPanelPage | SCR-003 | CMP-016~CMP-021 | POST /api/reports, GET report download |
| TaskListPage | SCR-004 | CMP-022~CMP-027 | GET /api/tasks, POST /api/batch-groups, POST retry, DELETE task |

## 6. Component Responsibilities

| CMP | Component Suggestion | State | Trace |
|---|---|---|---|
| CMP-001 / CMP-002 | FileUploadPane | local file selection, upload errors | FEAT-001 |
| CMP-003 / CMP-004 | TextInputPane | local text buffer, dirty state | FEAT-001 |
| CMP-005 | CompareRuleSwitches | rules in workspaceStore | FEAT-002 |
| CMP-006 | StartCompareButton | disabled until BR-001 passes | AC-001 |
| CMP-009 | DiffStatsBar | server state from diff result | AC-003 |
| CMP-010 / CMP-011 | DiffViewControls | local route/search params | FEAT-004 |
| CMP-012 | DiffNavigator | active block id, next/previous ids | AC-004 |
| CMP-013 / CMP-014 | DiffRenderer | virtualized blocks for large text | FEAT-004 |
| CMP-015 | DiffBlockView | selectable/copyable block | AC-005 |
| CMP-016~CMP-021 | ReportPanel components | report mutation state | FEAT-005 |
| CMP-022~CMP-027 | TaskList components | paginated task list | FEAT-006 |

## 7. State Management

| State Type | Tool | Examples |
|---|---|---|
| Server state | TanStack Query | task detail, diff blocks, report preview, batch summary |
| Local UI state | React state or Zustand | left/right draft text, selected view, active diff block |
| URL state | React Router search params | `view`, `only_diffs`, `block_id`, task filters |
| Mutation state | TanStack Query mutations | create task, recompute diff, generate report, retry task |

## 8. API Client

| Client | Methods | Uses |
|---|---|---|
| taskApi | createTask, listTasks, getTask, updateRules, compareTask, deleteTask, retryTask | SCR-001 / SCR-002 / SCR-004 |
| diffApi | getDiffView, getDiffBlock | SCR-002 |
| reportApi | createReport, getDownloadUrl | SCR-003 |
| batchApi | createBatchGroup, getBatchGroup | SCR-004 |

The API client must use generated or manually synchronized TypeScript types from `05-api-contracts.md`. Do not invent response fields in UI components.

## 9. Loading / Empty / Error / Offline States

| Screen | Loading | Empty | Error | Offline |
|---|---|---|---|---|
| SCR-001 | File decoding or task creation pending | Left/right empty, start disabled | file unreadable, payload too large | API unreachable banner with local troubleshooting |
| SCR-002 | diff loading or recomputing | no difference summary | result stale, diff failed, task missing | keep current page with retry |
| SCR-003 | report preview generating | no diff result or no selected task | unsupported format, export failed | disable download until API returns |
| SCR-004 | task list loading | no tasks yet | failed list request, failed task items | show local API unreachable state |

## 10. Accessibility And Responsive Boundaries

| Area | Requirement |
|---|---|
| Keyboard | Diff navigation buttons reachable by keyboard; no hidden-only mouse flow |
| Focus | After next/previous diff, focus or scroll target block visibly |
| Color | Difference colors must not be the only signal; include labels/icons/text styles |
| Responsive | Desktop-first workbench; on narrow screens stack left/right panels with clear side labels |
| Large content | Use virtualization or incremental rendering for long diff blocks |

## 11. Frontend Risks

| risk_id | Risk | Mitigation |
|---|---|---|
| FE-RISK-001 | Visual prototype may be generated after functional UI implementation | Use prototype-input/02/03/06 now; run prototype-alignment-check if a later visual prototype introduces layout deltas |
| FE-RISK-002 | Large text diff can freeze UI | Keep diff compute on backend; virtualize rendering |
| FE-RISK-003 | HTML report XSS if raw text is inserted unsafely | Escape all report preview/export content |
