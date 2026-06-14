# 05 API Contracts

## 0. Document Metadata

| Field | Value |
|---|---|
| document_id | API-CONTRACTS-001 |
| instance_id | SPI-001 |
| base_path | /api |
| status | draft |

## 1. Global Contract

| Item | Decision |
|---|---|
| Protocol | HTTP JSON plus multipart upload where needed |
| Auth | none for v0.1 local single-user app |
| Permission model | local_user can access all local resources |
| Error format | `{ "error": { "code": "...", "message": "...", "details": {} } }` |
| Pagination | `page`, `page_size`, response includes `total`, `items` |
| Sorting | `sort=updated_at_desc` default for task list |
| Idempotency | optional `Idempotency-Key` for create task/report; server may de-duplicate by hash |
| Rate limiting | none by default; reject overly large payloads with `PAYLOAD_TOO_LARGE` |

## 2. Common Types

```ts
type CompareRules = {
  ignore_whitespace: boolean;
  ignore_blank_lines: boolean;
  ignore_case: boolean;
  normalize_line_endings: boolean;
};

type DiffStatistics = {
  added_count: number;
  removed_count: number;
  modified_count: number;
  unchanged_count: number;
  has_diff: boolean;
};

type DiffBlock = {
  id: string;
  block_index: number;
  type: "added" | "removed" | "modified" | "context";
  left_start_line?: number;
  left_end_line?: number;
  right_start_line?: number;
  right_end_line?: number;
  left_text?: string;
  right_text?: string;
  display_text?: string;
};
```

## 3. Health

### GET /api/health

| Field | Value |
|---|---|
| Permission | local_user |
| Trace | REQ-007 / MOD-007 |

Response:

```json
{
  "status": "ok",
  "offline_mode": true,
  "storage": "sqlite",
  "version": "0.1.0"
}
```

## 4. Task APIs

### POST /api/tasks

Creates a task from uploaded files or pasted text. If both sides exist, backend may compare immediately when `auto_compare=true`.

| Field | Value |
|---|---|
| Permission | local_user |
| Trace | FEAT-001 / FEAT-002 / AC-001 / SCR-001 / CMP-001~CMP-006 |
| Idempotency | Support `Idempotency-Key`; fallback hash left/right/rules |

Request JSON:

```json
{
  "title": "contract-v1-v2",
  "left": { "source_type": "pasted", "file_name": "old.txt", "content_text": "hello" },
  "right": { "source_type": "pasted", "file_name": "new.txt", "content_text": "hello world" },
  "rules": {
    "ignore_whitespace": false,
    "ignore_blank_lines": false,
    "ignore_case": false,
    "normalize_line_endings": true
  },
  "auto_compare": true,
  "batch_group_id": null
}
```

Response:

```json
{
  "task": {
    "id": "task_001",
    "title": "contract-v1-v2",
    "status": "compared_has_diff",
    "rules": {
      "ignore_whitespace": false,
      "ignore_blank_lines": false,
      "ignore_case": false,
      "normalize_line_endings": true
    },
    "statistics": {
      "added_count": 1,
      "removed_count": 0,
      "modified_count": 0,
      "unchanged_count": 1,
      "has_diff": true
    }
  }
}
```

Errors: `INPUT_INCOMPLETE`, `FILE_UNREADABLE`, `PAYLOAD_TOO_LARGE`, `RULE_INVALID`.

### GET /api/tasks

| Field | Value |
|---|---|
| Permission | local_user |
| Trace | FEAT-006 / SCR-004 / CMP-024 / CMP-025 |

Query:

| Param | Meaning |
|---|---|
| page | Default 1 |
| page_size | Default 20 |
| status | Optional task status |
| has_diff | true / false |
| batch_group_id | Optional |
| sort | updated_at_desc default |

Response:

```json
{
  "page": 1,
  "page_size": 20,
  "total": 2,
  "items": [
    {
      "id": "task_001",
      "title": "old.txt vs new.txt",
      "status": "compared_has_diff",
      "statistics": { "added_count": 1, "removed_count": 0, "modified_count": 0, "unchanged_count": 1, "has_diff": true },
      "updated_at": "2026-06-14T00:00:00Z"
    }
  ]
}
```

### GET /api/tasks/{task_id}

| Field | Value |
|---|---|
| Permission | local_user |
| Trace | FEAT-001 / FEAT-003 / FEAT-006 |

Response includes task metadata, input metadata, current rules, latest statistics and available report ids. Raw text may be omitted by default and requested with `include_content=true`.

Errors: `TASK_NOT_FOUND`.

### PATCH /api/tasks/{task_id}/rules

Updates rules and marks latest result stale. Use `recompute=true` to refresh immediately.

| Field | Value |
|---|---|
| Permission | local_user |
| Trace | FEAT-002 / BR-003 / AC-002 / CMP-005 |

Request:

```json
{
  "rules": {
    "ignore_whitespace": true,
    "ignore_blank_lines": false,
    "ignore_case": false,
    "normalize_line_endings": true
  },
  "recompute": true
}
```

Response:

```json
{
  "task_id": "task_001",
  "status": "compared_no_diff",
  "result_stale": false,
  "statistics": { "added_count": 0, "removed_count": 0, "modified_count": 0, "unchanged_count": 10, "has_diff": false }
}
```

Errors: `TASK_NOT_FOUND`, `RULE_INVALID`, `DIFF_FAILED`.

### POST /api/tasks/{task_id}/compare

Runs or re-runs diff calculation.

| Field | Value |
|---|---|
| Permission | local_user |
| Trace | FEAT-003 / AC-003 |

Request:

```json
{ "force": true }
```

Response:

```json
{
  "result_id": "result_001",
  "task_id": "task_001",
  "status": "compared_has_diff",
  "statistics": { "added_count": 3, "removed_count": 1, "modified_count": 2, "unchanged_count": 30, "has_diff": true }
}
```

Errors: `INPUT_INCOMPLETE`, `DIFF_FAILED`, `TASK_NOT_FOUND`.

### DELETE /api/tasks/{task_id}

Soft deletes task and related user-facing data.

| Field | Value |
|---|---|
| Permission | local_user |
| Trace | FEAT-006 / CMP-027 |

Response:

```json
{ "deleted": true, "task_id": "task_001" }
```

## 5. Diff View APIs

### GET /api/tasks/{task_id}/diff

| Field | Value |
|---|---|
| Permission | local_user |
| Trace | FEAT-004 / AC-004 / SCR-002 / CMP-009~CMP-015 |

Query:

| Param | Meaning |
|---|---|
| view | side_by_side or unified |
| only_diffs | true / false |
| cursor | Optional block cursor |
| limit | Default 100 blocks |

Response:

```json
{
  "task_id": "task_001",
  "result_id": "result_001",
  "view": "side_by_side",
  "statistics": { "added_count": 1, "removed_count": 0, "modified_count": 1, "unchanged_count": 4, "has_diff": true },
  "blocks": [
    {
      "id": "block_001",
      "block_index": 1,
      "type": "modified",
      "left_start_line": 3,
      "left_end_line": 3,
      "right_start_line": 3,
      "right_end_line": 3,
      "left_text": "old line",
      "right_text": "new line"
    }
  ],
  "next_cursor": null
}
```

Errors: `TASK_NOT_FOUND`, `RESULT_NOT_FOUND`, `RESULT_STALE`.

### GET /api/tasks/{task_id}/diff/blocks/{block_id}

Returns one block and neighbor ids for previous/next navigation.

| Field | Value |
|---|---|
| Permission | local_user |
| Trace | FEAT-004 / CMP-012 / CMP-015 / AC-004 |

Response:

```json
{
  "block": { "id": "block_001", "block_index": 1, "type": "modified", "left_text": "old", "right_text": "new" },
  "previous_block_id": null,
  "next_block_id": "block_002"
}
```

## 6. Report APIs

### POST /api/reports

Generates preview/export content.

| Field | Value |
|---|---|
| Permission | local_user |
| Trace | FEAT-005 / BR-009 / BR-010 / AC-005 / SCR-003 / CMP-016~CMP-021 |
| Idempotency | Support `Idempotency-Key` using task_id/result_id/format/selected_block_id |

Request:

```json
{
  "task_id": "task_001",
  "format": "markdown",
  "selected_block_id": null
}
```

Response:

```json
{
  "report_id": "report_001",
  "task_id": "task_001",
  "format": "markdown",
  "summary": "old.txt vs new.txt: 1 added, 0 removed, 1 modified",
  "preview": "# Diff Report\n\n...",
  "download_url": "/api/reports/report_001/download"
}
```

Errors: `TASK_NOT_FOUND`, `RESULT_NOT_FOUND`, `RESULT_STALE`, `REPORT_FORMAT_UNSUPPORTED`.

### GET /api/reports/{report_id}/download

| Field | Value |
|---|---|
| Permission | local_user |
| Trace | FEAT-005 / CMP-020 |

Response:

Returns file stream with content type:

| Format | Content-Type | Extension |
|---|---|---|
| txt | text/plain | .txt |
| markdown | text/markdown | .md |
| html | text/html | .html |

Errors: `REPORT_NOT_FOUND`.

## 7. Batch APIs

### POST /api/batch-groups

| Field | Value |
|---|---|
| Permission | local_user |
| Trace | FEAT-006 / SCR-004 / CMP-022 / CMP-023 |

Request:

```json
{
  "name": "2026-06-14 批量对比",
  "tasks": [
    {
      "title": "a-v1-v2",
      "left": { "source_type": "pasted", "file_name": "a-old.txt", "content_text": "old" },
      "right": { "source_type": "pasted", "file_name": "a-new.txt", "content_text": "new" },
      "rules": { "ignore_whitespace": false, "ignore_blank_lines": false, "ignore_case": false, "normalize_line_endings": true }
    }
  ],
  "auto_compare": true
}
```

Response:

```json
{
  "batch_group_id": "batch_001",
  "status": "running",
  "summary": { "total_count": 1, "has_diff_count": 0, "no_diff_count": 0, "failed_count": 0 },
  "task_ids": ["task_001"]
}
```

Errors: `BATCH_EMPTY`, `PAYLOAD_TOO_LARGE`, `FILE_UNREADABLE`.

### GET /api/batch-groups/{batch_group_id}

| Field | Value |
|---|---|
| Permission | local_user |
| Trace | FEAT-006 / AC-006 / CMP-024 / CMP-025 |

Response:

```json
{
  "id": "batch_001",
  "name": "2026-06-14 批量对比",
  "status": "completed_with_failures",
  "summary": { "total_count": 3, "has_diff_count": 1, "no_diff_count": 1, "failed_count": 1 },
  "tasks": [
    { "id": "task_001", "status": "compared_has_diff", "title": "a-v1-v2" },
    { "id": "task_002", "status": "failed", "title": "b-v1-v2", "error_code": "FILE_UNREADABLE" }
  ]
}
```

### POST /api/tasks/{task_id}/retry

Retries failed task without affecting other batch tasks.

| Field | Value |
|---|---|
| Permission | local_user |
| Trace | FEAT-006 / CMP-026 / UIA-008 |

Response:

```json
{
  "task_id": "task_002",
  "status": "comparing"
}
```

Errors: `TASK_NOT_FOUND`, `TASK_NOT_RETRYABLE`.

## 8. API To UI Traceability

| API | FEAT | SCR | CMP | AC |
|---|---|---|---|---|
| POST /api/tasks | FEAT-001 / FEAT-002 | SCR-001 | CMP-001~CMP-006 | AC-001 / AC-002 |
| PATCH /api/tasks/{id}/rules | FEAT-002 | SCR-001 / SCR-002 | CMP-005 | AC-002 |
| POST /api/tasks/{id}/compare | FEAT-003 | SCR-002 | CMP-009 / CMP-015 | AC-003 |
| GET /api/tasks/{id}/diff | FEAT-004 | SCR-002 | CMP-010~CMP-015 | AC-004 |
| POST /api/reports | FEAT-005 | SCR-003 | CMP-016~CMP-021 | AC-005 |
| GET /api/tasks | FEAT-006 | SCR-004 | CMP-024 / CMP-025 | AC-006 |
| POST /api/batch-groups | FEAT-006 | SCR-004 | CMP-022 / CMP-023 | AC-006 |
| POST /api/tasks/{id}/retry | FEAT-006 | SCR-004 | CMP-026 | AC-006 |
