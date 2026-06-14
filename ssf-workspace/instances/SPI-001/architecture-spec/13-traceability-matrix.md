# 13 Traceability Matrix

## 0. Document Metadata

| Field | Value |
|---|---|
| document_id | TRACEABILITY-MATRIX-001 |
| instance_id | SPI-001 |
| status | draft |

## 1. Matrix

| REQ | MOD | FEAT | SCR | CMP | API | DATA | TEST | SLICE |
|---|---|---|---|---|---|---|---|---|
| REQ-001 / REQ-002 | MOD-001 | FEAT-001 | SCR-001 | CMP-001 / CMP-002 / CMP-003 / CMP-004 / CMP-006 / CMP-007 | POST /api/tasks, GET /api/tasks/{id} | diff_tasks, input_contents | T-AC-001 / T-AC-002 / T-ERR-001 / T-ERR-002 | SLC-001 |
| REQ-004 | MOD-002 | FEAT-002 | SCR-001 | CMP-005 | PATCH /api/tasks/{id}/rules | compare_rule_sets, diff_results | T-AC-003 / T-ERR-003 | SLC-001 / SLC-002 |
| REQ-001 / REQ-003 | MOD-003 | FEAT-003 | SCR-002 | CMP-009 / CMP-015 | POST /api/tasks/{id}/compare, GET /api/tasks/{id}/diff | diff_results, diff_blocks | T-AC-004 / T-ERR-004 | SLC-002 |
| REQ-003 | MOD-004 | FEAT-004 | SCR-002 | CMP-010 / CMP-011 / CMP-012 / CMP-013 / CMP-014 / CMP-015 | GET /api/tasks/{id}/diff, GET /api/tasks/{id}/diff/blocks/{block_id} | diff_results, diff_blocks | T-AC-005 | SLC-002 |
| REQ-005 | MOD-005 | FEAT-005 | SCR-003 | CMP-016 / CMP-017 / CMP-018 / CMP-019 / CMP-020 / CMP-021 | POST /api/reports, GET /api/reports/{id}/download | diff_reports, diff_blocks | T-AC-006 / T-AC-007 / T-ERR-005 | SLC-003 |
| REQ-006 | MOD-006 | FEAT-006 | SCR-004 | CMP-022 / CMP-023 / CMP-024 / CMP-025 / CMP-026 / CMP-027 | GET /api/tasks, POST /api/batch-groups, GET /api/batch-groups/{id}, POST /api/tasks/{id}/retry, DELETE /api/tasks/{id} | batch_groups, diff_tasks | T-AC-008 | SLC-004 |
| REQ-007 | MOD-007 | FEAT-001~FEAT-006 | SCR-001~SCR-004 | all CMP | GET /api/health and all local APIs | all local tables, no user/tenant tables | Docker smoke, SEC-001~SEC-006 | SLC-005 |

## 2. API Trace Completeness

| API | Trace Status |
|---|---|
| GET /api/health | REQ-007 / MOD-007 / SLC-005 |
| POST /api/tasks | REQ-001 / REQ-002 / FEAT-001 / SCR-001 / AC-001 / SLC-001 |
| GET /api/tasks | REQ-006 / FEAT-006 / SCR-004 / AC-006 / SLC-004 |
| GET /api/tasks/{id} | FEAT-001 / FEAT-003 / FEAT-006 |
| PATCH /api/tasks/{id}/rules | REQ-004 / FEAT-002 / AC-002 |
| POST /api/tasks/{id}/compare | REQ-001 / FEAT-003 / AC-003 |
| DELETE /api/tasks/{id} | FEAT-006 / CMP-027 |
| GET /api/tasks/{id}/diff | REQ-003 / FEAT-004 / AC-004 |
| GET /api/tasks/{id}/diff/blocks/{block_id} | FEAT-004 / CMP-012 |
| POST /api/reports | REQ-005 / FEAT-005 / AC-005 |
| GET /api/reports/{id}/download | FEAT-005 / CMP-020 |
| POST /api/batch-groups | REQ-006 / FEAT-006 / AC-006 |
| GET /api/batch-groups/{id} | FEAT-006 / CMP-025 |
| POST /api/tasks/{id}/retry | FEAT-006 / CMP-026 |

## 3. Data Trace Completeness

| Data Object | Trace Status |
|---|---|
| diff_tasks | REQ-001 / REQ-006 / FEAT-001 / FEAT-006 |
| input_contents | REQ-001 / REQ-002 / FEAT-001 |
| compare_rule_sets | REQ-004 / FEAT-002 |
| diff_results | REQ-001 / REQ-003 / FEAT-003 / FEAT-004 |
| diff_blocks | REQ-003 / REQ-005 / FEAT-004 / FEAT-005 |
| diff_reports | REQ-005 / FEAT-005 |
| batch_groups | REQ-006 / FEAT-006 |

## 4. Gap Notes

| gap_id | Gap | Impact |
|---|---|---|
| TRACE-GAP-001 | Maximum file size is not specified in PM docs | Backend payload limits need human confirmation |
| TRACE-GAP-002 | Persistence of raw text is an architecture assumption | Privacy/lifecycle decision needs human confirmation |
| TRACE-GAP-003 | Technology stack and SQLite storage are architecture assumptions | Architecture-human-review confirmation remains pending |
