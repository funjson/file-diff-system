# 03 Service Module Design

## 0. Document Metadata

| Field | Value |
|---|---|
| document_id | SERVICE-MODULE-DESIGN-001 |
| instance_id | SPI-001 |
| status | draft |

## 1. Module List

| module_id | Service Module | Responsibilities | Inputs | Outputs | Owns Entities | Exposed APIs | Trace |
|---|---|---|---|---|---|---|---|
| MOD-001 | InputTaskModule | Create tasks, decode uploads/pasted text, validate left/right completeness | multipart files, text payload, file metadata | DiffTask, InputContent | DiffTask / InputContent | POST /api/tasks, GET /api/tasks/{id}, DELETE /api/tasks/{id} | FEAT-001 / AC-001 |
| MOD-002 | CompareRuleModule | Validate rule toggles, persist rule set, mark stale results | rule payload | CompareRuleSet | CompareRuleSet | PATCH /api/tasks/{id}/rules | FEAT-002 / AC-002 |
| MOD-003 | DiffComputeModule | Normalize inputs, call diff engine, produce statistics and blocks | DiffTask, InputContent, CompareRuleSet | DiffResult, DiffBlock | DiffResult / DiffBlock | POST /api/tasks/{id}/compare | FEAT-003 / AC-003 |
| MOD-004 | DiffReadModule | Provide side-by-side/unified/only-diff views and block navigation metadata | task id, view params | DiffViewResponse | DiffResult / DiffBlock read model | GET /api/tasks/{id}/diff | FEAT-004 / AC-004 |
| MOD-005 | ReportModule | Generate preview, copy/export-ready text, report downloads | task id, format, selected block | DiffReport / ExportArtifact | DiffReport | POST /api/reports, GET /api/reports/{id}/download | FEAT-005 / AC-005 |
| MOD-006 | BatchTaskModule | Create batch groups, add tasks, aggregate task states, retry failures | batch payload, task ids | BatchTaskGroup summary | BatchTaskGroup | POST /api/batch-groups, GET /api/batch-groups/{id}, POST /api/tasks/{id}/retry | FEAT-006 / AC-006 |
| MOD-007 | LocalRuntimeModule | Enforce offline/no-login boundary, health, local config | env, runtime config | health/status | none | GET /api/health | REQ-007 |

## 2. Supporting Ports And Adapters

| port_id | Port | Adapter | Reason | Trace |
|---|---|---|---|---|
| PORT-001 | DiffEnginePort | JsDiffAdapter or DiffMatchPatchAdapter | Keep diff algorithm replaceable | FEAT-003 / BR-005 |
| PORT-002 | TextDecoderPort | UTF8TextDecoderAdapter | Support TXT first and common text formats | FEAT-001 / BR-002 |
| PORT-003 | TaskRepositoryPort | SQLiteTaskRepository | Local persistence | FEAT-006 / MOD-007 |
| PORT-004 | ReportFormatterPort | TxtFormatter / MarkdownFormatter / HtmlFormatter | Export formats | FEAT-005 / BR-009 |
| PORT-005 | BatchQueuePort | InMemoryBatchQueue | Simple local retry and progress | FEAT-006 |

## 3. Module Calls

```mermaid
flowchart TD
  API["API Controllers"] --> Input["InputTaskModule"]
  API --> Rules["CompareRuleModule"]
  API --> Diff["DiffComputeModule"]
  API --> Read["DiffReadModule"]
  API --> Report["ReportModule"]
  API --> Batch["BatchTaskModule"]
  Input --> Repo["Repositories"]
  Rules --> Repo
  Diff --> Engine["DiffEnginePort"]
  Diff --> Repo
  Read --> Repo
  Report --> Formatter["ReportFormatterPort"]
  Report --> Repo
  Batch --> Queue["BatchQueuePort"]
  Batch --> Repo
```

## 4. Error And Degradation Strategy

| error_id | Condition | Handling | API Error | UI State | Trace |
|---|---|---|---|---|---|
| ERR-001 | Left or right input missing | Reject compare, keep task draft | INPUT_INCOMPLETE | SCR-001 disabled / inline error | BR-001 |
| ERR-002 | File unreadable or binary-like | Reject file, show reason | FILE_UNREADABLE | SCR-001 error | FEAT-001 |
| ERR-003 | Rule payload invalid | Fall back to default only when safe; otherwise reject | RULE_INVALID | Rule field error | FEAT-002 |
| ERR-004 | Diff computation fails | Mark task FAILED, allow retry | DIFF_FAILED | SCR-004 failed task / SCR-002 error | FEAT-003 / FEAT-006 |
| ERR-005 | Diff result stale after rule change | Require recompute before report | RESULT_STALE | Refresh required state | BR-003 |
| ERR-006 | Report export fails | Keep preview, allow retry | REPORT_EXPORT_FAILED | SCR-003 error | FEAT-005 |
| ERR-007 | Batch item fails | Mark only that task failed | BATCH_ITEM_FAILED | Failed item visible, other tasks usable | FEAT-006 |

## 5. Implementation Notes

| note_id | Note | Applies To |
|---|---|---|
| NOTE-001 | Normalization must preserve original line numbers for UI navigation and report context. | DiffComputeModule / DiffReadModule |
| NOTE-002 | CompareRuleSet should be stored with each DiffResult so reports remain reproducible. | CompareRuleModule / ReportModule |
| NOTE-003 | Raw input persistence is an open privacy decision; if disabled, task history can keep metadata only. | InputTaskModule / TaskRepository |
| NOTE-004 | Batch queue may be in-memory for v0.1, but task status must be persisted so refresh does not lose final state. | BatchTaskModule |
