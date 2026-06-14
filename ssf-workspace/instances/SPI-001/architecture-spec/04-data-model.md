# 04 Data Model

## 0. Document Metadata

| Field | Value |
|---|---|
| document_id | DATA-MODEL-001 |
| instance_id | SPI-001 |
| storage_assumption | SQLite local file in Docker volume |
| status | draft |

## 1. Design Rules

| rule_id | Rule | Trace |
|---|---|---|
| DATA-RULE-001 | Every persisted row has id, created_at, updated_at. | FEAT-006 |
| DATA-RULE-002 | Soft delete tasks and related data with deleted_at where user-facing recovery or audit helps. | FEAT-006 |
| DATA-RULE-003 | Diff blocks must keep ordering and line references. | FEAT-004 / AC-004 |
| DATA-RULE-004 | Reports store format and generated content checksum; download content can be regenerated or persisted. | FEAT-005 |
| DATA-RULE-005 | No user_id or tenant_id is required in v0.1 because no login and single local user. | REQ-007 / MOD-007 |

## 2. Tables

### diff_tasks

| Field | Type | Required | Default | Meaning |
|---|---|---|---|---|
| id | text uuid | yes | generated | Task id |
| title | text | no | derived from filenames | User-readable task name |
| status | text enum | yes | draft_input | draft_input / ready / comparing / compared_no_diff / compared_has_diff / failed / deleted |
| left_input_id | text fk | no | null | Left InputContent |
| right_input_id | text fk | no | null | Right InputContent |
| rule_set_id | text fk | yes | default rules | Current CompareRuleSet |
| latest_result_id | text fk | no | null | Latest DiffResult |
| batch_group_id | text fk | no | null | Parent BatchTaskGroup |
| error_code | text | no | null | Last failure code |
| error_message | text | no | null | Localized/display-safe failure message |
| compared_at | datetime | no | null | Last compare time |
| deleted_at | datetime | no | null | Soft delete |

Constraints and indexes:

| Type | Fields | Reason |
|---|---|---|
| pk | id | Stable task lookup |
| index | status, updated_at | Task list filtering and sorting |
| index | batch_group_id | Batch group detail |
| fk | left_input_id / right_input_id / rule_set_id / latest_result_id | Task aggregate integrity |

Trace: FEAT-001 / FEAT-003 / FEAT-006 / AC-001 / AC-006.

### input_contents

| Field | Type | Required | Default | Meaning |
|---|---|---|---|---|
| id | text uuid | yes | generated | Input id |
| side | text enum | yes | none | left / right |
| source_type | text enum | yes | pasted | upload / pasted |
| file_name | text | no | null | Original file name |
| mime_type | text | no | text/plain | Detected MIME |
| encoding | text | no | utf-8 | Text decoding |
| size_bytes | integer | yes | 0 | Raw size |
| content_text | text | yes | none | Plain text content |
| content_hash | text | yes | sha256 | Duplicate and integrity support |

Constraints and indexes:

| Type | Fields | Reason |
|---|---|---|
| pk | id | Stable input lookup |
| index | content_hash | Optional duplicate detection |

Trace: FEAT-001 / BR-002.

### compare_rule_sets

| Field | Type | Required | Default | Meaning |
|---|---|---|---|---|
| id | text uuid | yes | generated | Rule set id |
| ignore_whitespace | boolean | yes | false | Ignore whitespace-only differences |
| ignore_blank_lines | boolean | yes | false | Ignore blank line differences |
| ignore_case | boolean | yes | false | Default remains case-sensitive |
| normalize_line_endings | boolean | yes | true | Treat CRLF/LF differences consistently |
| raw_options_json | text json | no | {} | Future extension |

Trace: FEAT-002 / BR-003 / BR-004 / AC-002.

### diff_results

| Field | Type | Required | Default | Meaning |
|---|---|---|---|---|
| id | text uuid | yes | generated | Result id |
| task_id | text fk | yes | none | Parent task |
| rule_set_snapshot_json | text json | yes | none | Rules used for this result |
| added_count | integer | yes | 0 | Added block/line count depending implementation |
| removed_count | integer | yes | 0 | Removed count |
| modified_count | integer | yes | 0 | Modified count |
| unchanged_count | integer | yes | 0 | Context count |
| has_diff | boolean | yes | false | Summary flag |
| stale | boolean | yes | false | True if current rule differs |
| computed_at | datetime | yes | now | Compute time |

Indexes:

| Type | Fields | Reason |
|---|---|---|
| unique | task_id, computed_at | History ordering |
| index | task_id, stale | Latest result selection |

Trace: FEAT-003 / FEAT-004 / AC-003.

### diff_blocks

| Field | Type | Required | Default | Meaning |
|---|---|---|---|---|
| id | text uuid | yes | generated | Diff block id |
| result_id | text fk | yes | none | Parent result |
| block_index | integer | yes | none | Stable navigation order |
| type | text enum | yes | none | added / removed / modified / context |
| left_start_line | integer | no | null | Left location |
| left_end_line | integer | no | null | Left location |
| right_start_line | integer | no | null | Right location |
| right_end_line | integer | no | null | Right location |
| left_text | text | no | null | Left block text |
| right_text | text | no | null | Right block text |
| display_text | text | no | null | Unified display helper |

Indexes:

| Type | Fields | Reason |
|---|---|---|
| unique | result_id, block_index | Previous/next navigation |
| index | result_id, type | Only-diff filter |

Trace: FEAT-004 / FEAT-005 / BR-006 / AC-004 / AC-005.

### diff_reports

| Field | Type | Required | Default | Meaning |
|---|---|---|---|---|
| id | text uuid | yes | generated | Report id |
| task_id | text fk | yes | none | Parent task |
| result_id | text fk | yes | none | Source result |
| format | text enum | yes | markdown | txt / markdown / html |
| selected_block_id | text fk | no | null | Optional current diff block |
| summary_text | text | yes | none | Copy summary |
| content_text | text | yes | none | Generated report body |
| content_hash | text | yes | sha256 | Integrity |
| generated_at | datetime | yes | now | Generation time |

Trace: FEAT-005 / BR-009 / BR-010 / AC-005.

### batch_groups

| Field | Type | Required | Default | Meaning |
|---|---|---|---|---|
| id | text uuid | yes | generated | Batch group id |
| name | text | no | generated | User-readable name |
| status | text enum | yes | empty | empty / partial / running / completed / completed_with_failures / deleted |
| total_count | integer | yes | 0 | Task count |
| has_diff_count | integer | yes | 0 | Task count |
| no_diff_count | integer | yes | 0 | Task count |
| failed_count | integer | yes | 0 | Task count |
| deleted_at | datetime | no | null | Soft delete |

Trace: FEAT-006 / BR-012 / AC-006.

## 3. Privacy And Audit

| Area | Decision | Human Review |
|---|---|---|
| Raw text persistence | Store locally by default to support task history; provide delete task. | yes |
| Export files | Prefer browser download generated on demand; do not upload anywhere. | no |
| Audit logs | Minimal local app events only for debugging, no analytics. | yes |
| Data deletion | Deleting task soft-deletes metadata and can hard-delete raw text in cleanup job. | yes |

## 4. FEAT / BR / AC Mapping

| Data Object | FEAT | BR | AC |
|---|---|---|---|
| diff_tasks | FEAT-001 / FEAT-006 | BR-001 / BR-008 / BR-011 / BR-012 | AC-001 / AC-006 |
| input_contents | FEAT-001 | BR-002 | AC-001 |
| compare_rule_sets | FEAT-002 | BR-003 / BR-004 | AC-002 |
| diff_results | FEAT-003 / FEAT-004 | BR-005 / BR-007 | AC-003 / AC-004 |
| diff_blocks | FEAT-004 / FEAT-005 | BR-006 | AC-004 / AC-005 |
| diff_reports | FEAT-005 | BR-009 / BR-010 | AC-005 |
| batch_groups | FEAT-006 | BR-012 | AC-006 |
