# 10 Backend Task Handoff

## 0. Role

你是后端 AI。目标是实现本地文件差异工作台的 API、数据模型、diff 计算、报告生成和批量任务能力。不得新增登录、云同步、外部 API、多人协作或自动合并功能。

## 1. Must Read

| Priority | File |
|---|---|
| P0 | architecture-spec/00-architecture-brief.md |
| P0 | architecture-spec/01-domain-model.md |
| P0 | architecture-spec/03-service-module-design.md |
| P0 | architecture-spec/04-data-model.md |
| P0 | architecture-spec/05-api-contracts.md |
| P0 | architecture-spec/06-auth-permission-policy.md |
| P0 | architecture-spec/07-event-job-and-integration.md |
| P0 | architecture-spec/09-implementation-slices.md |
| P0 | architecture-spec/12-test-and-acceptance-map.md |
| P0 | architecture-spec/13-traceability-matrix.md |

## 2. Suggested Backend Structure

```text
server/
  src/
    app.ts
    modules/
      input-task/
      compare-rule/
      diff-compute/
      diff-read/
      report/
      batch-task/
      local-runtime/
    ports/
      DiffEnginePort.ts
      ReportFormatterPort.ts
      TaskRepositoryPort.ts
    adapters/
      diff/JsDiffAdapter.ts
      persistence/sqlite/
      report/
    common/
      errors.ts
      validation.ts
  migrations/
  tests/
```

## 3. Task List

| backend_task_id | Task | Output Files | Acceptance |
|---|---|---|---|
| BE-001 | Bootstrap local API and health endpoint | app server, health route | GET /api/health returns offline mode |
| BE-002 | Implement SQLite migrations and repositories | migration files, repository adapters | Tables match 04-data-model |
| BE-003 | Implement task create/read/delete and input validation | InputTaskModule | POST /api/tasks handles pasted text and file metadata |
| BE-004 | Implement rule update and stale/recompute behavior | CompareRuleModule | AC-002 passes |
| BE-005 | Implement DiffEnginePort and diff result persistence | DiffComputeModule, JsDiffAdapter | AC-003 passes |
| BE-006 | Implement diff read models and block navigation | DiffReadModule | AC-004 backend contract passes |
| BE-007 | Implement report preview/download | ReportModule, formatters | AC-005 backend contract passes |
| BE-008 | Implement batch group, list, retry and delete | BatchTaskModule | AC-006 backend contract passes |
| BE-009 | Implement error model, payload limits, no raw text logs | common errors/config | Security requirements SEC-001~SEC-006 pass |

## 4. API Implementation Order

1. GET /api/health
2. POST /api/tasks
3. GET /api/tasks/{id}
4. POST /api/tasks/{id}/compare
5. GET /api/tasks/{id}/diff
6. PATCH /api/tasks/{id}/rules
7. POST /api/reports and GET /api/reports/{id}/download
8. GET /api/tasks and batch APIs
9. DELETE /api/tasks/{id} and retry APIs

## 5. Migration Order

1. compare_rule_sets
2. input_contents
3. diff_tasks
4. diff_results
5. diff_blocks
6. diff_reports
7. batch_groups

## 6. Mock / Stub Strategy

| Area | Allowed Stub | Must Replace Before Done |
|---|---|---|
| Diff engine | Simple line diff for first API smoke | Replace with chosen mature diff library adapter |
| Report export | Markdown formatter only | Add TXT and HTML if FEAT-005 full scope remains required |
| Batch queue | Synchronous loop | Keep if local performance is acceptable; persist statuses |

## 7. Backend Acceptance

| AC | Backend Evidence |
|---|---|
| AC-001 | POST /api/tasks rejects incomplete input and creates complete task |
| AC-002 | PATCH rules recomputes or marks stale and ignore whitespace works |
| AC-003 | Compare returns added/removed/modified statistics and blocks |
| AC-004 | Diff block navigation returns previous/next metadata |
| AC-005 | Report includes file name, rules, stats and details |
| AC-006 | Batch summary distinguishes success/no-diff/failure and retry affects one task |

## 8. Forbidden

- Do not add login, user, organization or tenant tables.
- Do not call remote APIs, analytics, cloud storage or AI providers.
- Do not log raw left/right text content.
- Do not implement automatic merge or source file repair.
- Do not create APIs that cannot be traced to FEAT/SCR/CMP/AC in 13-traceability-matrix.md.
