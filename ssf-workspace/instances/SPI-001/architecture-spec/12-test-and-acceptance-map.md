# 12 Test And Acceptance Map

## 0. Document Metadata

| Field | Value |
|---|---|
| document_id | TEST-ACCEPTANCE-MAP-001 |
| instance_id | SPI-001 |
| status | draft |

## 1. Test Layers

| Layer | Tool Suggestion | Scope |
|---|---|---|
| Unit | Vitest | Diff normalization, report formatting, rule validation |
| Integration | Vitest/Supertest | API route + service + repository |
| Contract | JSON schema or typed contract tests | Request/response in 05-api-contracts |
| E2E | Playwright | PFLOW-001 and PFLOW-002 browser flows |
| Visual smoke | Playwright screenshots | SCR-001~SCR-004 core states |
| Docker smoke | docker compose + health check | Local offline deployment |

## 2. AC To Test Case Mapping

| AC | Test ID | Type | Scenario | Expected |
|---|---|---|---|---|
| AC-001 | T-AC-001 | E2E + API | Fill left/right TXT text and start compare | Navigates to SCR-002 and task is created |
| AC-001 | T-AC-002 | UI unit | One side empty | Start button disabled |
| AC-002 | T-AC-003 | API + E2E | Toggle ignore whitespace and recompute | Whitespace-only difference disappears |
| AC-003 | T-AC-004 | Unit + API | Different text with added/removed/modified cases | Statistics and DiffBlock types returned |
| AC-004 | T-AC-005 | E2E | Click next diff | Target block scrolls into view and highlights |
| AC-005 | T-AC-006 | E2E | Copy current diff | Clipboard contains diff context and feedback appears |
| AC-005 | T-AC-007 | API + E2E | Generate Markdown report | Report includes file names, rules, stats, details |
| AC-006 | T-AC-008 | API + E2E | Create mixed batch | Task list shows success/no-diff/failed and detail opens |

## 3. API Contract Tests

| API | Contract Test | Trace |
|---|---|---|
| POST /api/tasks | accepts complete left/right payload, rejects incomplete | FEAT-001 / BR-001 |
| PATCH /api/tasks/{id}/rules | validates rule booleans, returns recomputed stats when requested | FEAT-002 |
| POST /api/tasks/{id}/compare | returns result_id and statistics | FEAT-003 |
| GET /api/tasks/{id}/diff | supports view and only_diffs params | FEAT-004 |
| POST /api/reports | supports txt/markdown/html and rejects unsupported format | FEAT-005 |
| GET /api/tasks | paginates and filters by status/has_diff | FEAT-006 |
| POST /api/batch-groups | creates tasks and summary | FEAT-006 |
| POST /api/tasks/{id}/retry | retries only failed retryable task | FEAT-006 |

## 4. UI Flow Tests

| Flow | Steps | Expected |
|---|---|---|
| PFLOW-001 | SCR-001 input -> start compare -> SCR-002 view -> SCR-003 report | AC-001~AC-005 pass |
| PFLOW-002 | Open task list -> inspect summary -> open task detail -> retry failed item | AC-006 and AC-004 pass |

## 5. Error And Degradation Tests

| test_id | Scenario | Expected |
|---|---|---|
| T-ERR-001 | Upload binary-like file | FILE_UNREADABLE and SCR-001 error |
| T-ERR-002 | Payload exceeds limit | PAYLOAD_TOO_LARGE and no task persisted |
| T-ERR-003 | Rule change after result | stale result or recompute behavior visible |
| T-ERR-004 | Diff engine exception | task becomes failed and retry is available |
| T-ERR-005 | Report HTML contains user text with script tag | escaped HTML, no script execution |
| T-ERR-006 | API unreachable | offline/local API error state appears |

## 6. Prototype Consistency Tests

| check_id | Check | Current Status |
|---|---|---|
| PROTO-TEST-001 | SCR-001~SCR-004 are implemented and no extra product pages are added | ready |
| PROTO-TEST-002 | CMP-001~CMP-027 appear or have explicit implementation equivalents | ready |
| PROTO-TEST-003 | prototype-input/02/03/06 alignment | ready |

## 7. Regression Focus

| regression_id | Related PM Regression | Test IDs |
|---|---|---|
| REG-001 | FEAT-001 / SCR-001 input completeness | T-AC-001 / T-AC-002 |
| REG-002 | FEAT-002 / BR-003 rule changes affect result | T-AC-003 |
| REG-003 | FEAT-004 / SCR-002 diff navigation and copy | T-AC-005 / T-AC-006 |
| REG-004 | FEAT-005 report readable outside system | T-AC-007 |
| REG-005 | FEAT-006 failed task does not block success | T-AC-008 / T-ERR-004 |
