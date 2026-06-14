# 07 Event Job And Integration

## 0. Document Metadata

| Field | Value |
|---|---|
| document_id | EVENT-JOB-INTEGRATION-001 |
| instance_id | SPI-001 |
| status | draft |

## 1. Integration Summary

| Integration | Decision | Trace |
|---|---|---|
| AI provider | Not integrated in v0.1 | REQ-007 / SCOPE-OUT-003 |
| Content source connector | Local upload and paste only | FEAT-001 / BR-002 |
| Notification service | Not integrated | Single-user local tool |
| Cloud storage | Not integrated | DEC-002 |
| Analytics | Not integrated | MOD-007 |

## 2. Domain Events

| event_id | Event | Producer | Consumers | Payload | Trace |
|---|---|---|---|---|---|
| EVT-001 | TaskCreated | InputTaskModule | BatchTaskModule, UI read model | task_id, batch_group_id, input metadata | FEAT-001 |
| EVT-002 | RulesChanged | CompareRuleModule | DiffComputeModule, DiffReadModule | task_id, rule_set_id, recompute flag | FEAT-002 / BR-003 |
| EVT-003 | CompareStarted | DiffComputeModule | TaskRepository, UI polling/query invalidation | task_id | FEAT-003 |
| EVT-004 | CompareCompleted | DiffComputeModule | DiffReadModule, BatchTaskModule, ReportModule | task_id, result_id, statistics | FEAT-003 / FEAT-004 |
| EVT-005 | CompareFailed | DiffComputeModule | BatchTaskModule, UI error state | task_id, error_code, error_message | FEAT-006 |
| EVT-006 | ReportGenerated | ReportModule | UI report panel | report_id, task_id, format | FEAT-005 |
| EVT-007 | TaskDeleted | InputTaskModule | ReportModule, BatchTaskModule | task_id | FEAT-006 |

## 3. Jobs

| job_id | Job | Trigger | Sync/Async | Retry | Idempotency | Trace |
|---|---|---|---|---|---|---|
| JOB-001 | SingleTaskCompareJob | POST /api/tasks auto_compare or POST /api/tasks/{id}/compare | Sync for small text, async if large | Manual retry | task_id + rule_set_id + input hashes | FEAT-003 |
| JOB-002 | BatchCompareJob | POST /api/batch-groups | Async in-memory queue | Per failed task | batch_group_id + task ids | FEAT-006 |
| JOB-003 | ReportGenerationJob | POST /api/reports | Sync | User retry | task_id + result_id + format + selected_block_id | FEAT-005 |
| JOB-004 | CleanupDeletedDataJob | Manual or app startup | Async | Safe to rerun | deleted_at before timestamp | privacy assumption |

## 4. Scheduling

v0.1 does not need external schedulers. Cleanup can run on app startup or through a manual API/maintenance command.

| schedule_id | Schedule | Default |
|---|---|---|
| SCHED-001 | Cleanup soft-deleted task raw text | Disabled until privacy decision is confirmed |
| SCHED-002 | Rebuild stale result after rules change | Immediate when user requests recompute |

## 5. Retry And Compensation

| scenario_id | Scenario | Strategy | Trace |
|---|---|---|---|
| RETRY-001 | File unreadable | Do not retry automatically; user must replace file | FEAT-001 |
| RETRY-002 | Diff engine throws | Mark task failed, allow retry | FEAT-003 / FEAT-006 |
| RETRY-003 | Batch item failed | Retry one task; do not rerun all successful tasks | FEAT-006 / UIA-008 |
| RETRY-004 | Report export failed | Rebuild report from stored result | FEAT-005 |
| RETRY-005 | App restarts during in-memory batch | Persist task statuses; mark running tasks as failed_retryable on startup | FEAT-006 |

## 6. Offline Boundary Enforcement

| boundary_id | Rule | Implementation Hint |
|---|---|---|
| OFF-001 | No remote fetch from backend | Avoid HTTP clients except internal health calls |
| OFF-002 | No CDN requirement in frontend build | Bundle assets locally |
| OFF-003 | No external scripts in exported HTML | Inline safe CSS or local static CSS |
| OFF-004 | No telemetry | Do not add analytics SDK |

## 7. AI Provider Abstraction

AI provider is intentionally not implemented. If a future version adds AI summary or semantic diff, introduce an `AiSummaryPort` only behind explicit user-confirmed change-run.

| future_port | Status | Reason |
|---|---|---|
| AiSummaryPort | future_only | Would violate current no external API constraint unless local model is confirmed |
| SemanticDiffPort | future_only | Changes product behavior and test expectations |
