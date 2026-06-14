# 02 System Boundary And Context

## 0. Document Metadata

| Field | Value |
|---|---|
| document_id | SYSTEM-CONTEXT-001 |
| instance_id | SPI-001 |
| status | draft |

## 1. System Context

```mermaid
flowchart LR
  U["ROLE-001 本地使用者"] --> B["Browser Web App\nReact/Vite"]
  B --> API["Local App API\nNode/TypeScript"]
  API --> DIFF["Diff Engine Port\njsdiff/diff-match-patch adapter"]
  API --> DB["Local SQLite DB\nDocker volume"]
  API --> FS["Local export files\nbrowser download / temp files"]
  B --> CLIP["Browser Clipboard API"]
  API -. no network .-> EXT["External services\nnot in v0.1"]
  API -. no AI .-> AI["AI Provider\nnot in v0.1"]
```

## 2. Boundary Table

| Boundary | Inside | Outside | Trace |
|---|---|---|---|
| Browser Web App | SCR-001~SCR-004, CMP-001~CMP-027, client-side state, data fetching | Login pages, cloud drive pages, collaboration UI | FEAT-001~FEAT-006 |
| Local App API | Task, input, rule, diff, report and batch APIs | External API proxy, user account service | MOD-001~MOD-006 |
| Diff Engine | Normalization, line/word/char diff, block generation | Semantic AI diff, auto merge, code-aware AST diff | FEAT-003 / SCOPE-OUT-004 |
| Local Persistence | Task metadata, inputs, rules, results, reports | Cloud database, multi-user tenant storage | REQ-007 |
| Export Surface | Browser download and clipboard copy | Online share link, approval workflow | FEAT-005 |
| Deployment | Local Docker container and mounted volume | Hosted SaaS, multi-tenant cloud | MOD-007 |

## 3. Internal Responsibilities

| Component | Responsibility | Does Not Do |
|---|---|---|
| Frontend App | Render workbench, diff views, report panel, task list; call local API; manage loading/error/empty states | Persist canonical data directly; invent business rules |
| API Layer | Validate requests, orchestrate modules, return stable contracts | Perform UI-only formatting decisions |
| Input Service | Decode uploads and pasted text, create InputContent | Read cloud files or URLs |
| Rule Service | Validate and persist CompareRuleSet | Modify source text permanently |
| Diff Service | Normalize according to rules, calculate diff, produce blocks and statistics | Auto merge or repair files |
| Report Service | Produce preview and export content in TXT / Markdown / HTML | Online sharing |
| Batch Service | Manage BatchTaskGroup and per-task status | Directory tree diff as a product feature |
| Persistence Adapter | SQLite migrations, repositories, transaction boundaries | Multi-tenant authorization |

## 4. External Systems

| External System | v0.1 Decision | Reason |
|---|---|---|
| AI provider | Out of scope | PM requires offline and no external API |
| Cloud storage | Out of scope | PM requires local-only |
| Notification service | Out of scope | Single-user local tool |
| Authentication provider | Out of scope | No login and no role permission |
| Analytics | Out of scope | Offline and privacy boundary |

## 5. Data Flow

```mermaid
sequenceDiagram
  actor User as ROLE-001
  participant UI as Browser Web App
  participant API as Local API
  participant Diff as Diff Engine
  participant DB as SQLite

  User->>UI: Upload or paste left/right text
  UI->>API: POST /api/tasks
  API->>DB: Store task, input, rules
  API->>Diff: compare(left, right, rules)
  Diff-->>API: statistics and diff blocks
  API->>DB: Store result and blocks
  API-->>UI: DiffTaskDetail
  UI-->>User: Render SCR-002
  User->>UI: Open report / copy / export
  UI->>API: POST /api/reports
  API->>DB: Store report metadata
  API-->>UI: report preview / download URL
```

## 6. Non-Goals

| non_goal_id | Description | Source |
|---|---|---|
| NOGOAL-001 | No login, no role, no organization permission | SCOPE-OUT-001 / DEC-001 |
| NOGOAL-002 | No collaboration, comments or approval workflow | SCOPE-OUT-002 |
| NOGOAL-003 | No cloud sync and no remote file import | SCOPE-OUT-003 / DEC-002 |
| NOGOAL-004 | No automatic merge or source file repair | SCOPE-OUT-004 |
| NOGOAL-005 | No visual PDF/image/Office diff | SCOPE-OUT-006 |
| NOGOAL-006 | No default multi-window parallel comparison | BR-008 / DEC-003 |
