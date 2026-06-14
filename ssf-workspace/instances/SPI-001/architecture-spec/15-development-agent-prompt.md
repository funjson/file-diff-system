# 15 Development Agent Prompt

## 0. Purpose

Use this prompt when opening a new development AI window or starting backend/frontend/test implementation for SPI-001.

You are implementing a local, offline, single-user file-diff workbench that runs with Docker and is accessed in a browser. The product has no login, no cloud sync, no external API dependency, no team collaboration and no automatic merge workflow.

## 1. Target Paths

| Item | Path |
|---|---|
| ssf_workspace_path | C:\Users\funjson\Documents\file-diff-system\ssf-workspace |
| target_instance | C:\Users\funjson\Documents\file-diff-system\ssf-workspace\instances\SPI-001 |
| architecture_spec_dir | C:\Users\funjson\Documents\file-diff-system\ssf-workspace\instances\SPI-001\architecture-spec |
| product_spec_dir | C:\Users\funjson\Documents\file-diff-system\ssf-workspace\instances\SPI-001\product-spec |
| prototype_input_dir | C:\Users\funjson\Documents\file-diff-system\ssf-workspace\instances\SPI-001\prototype-input |

## 2. Required Read Order

Read these files before writing implementation code:

| Priority | File | Why |
|---|---|---|
| P0 | C:\Users\funjson\Documents\file-diff-system\ssf-workspace\instances\SPI-001\manifest.md | Current phase, gates, blockers and allowed actions |
| P0 | C:\Users\funjson\Documents\file-diff-system\ssf-workspace\instances\SPI-001\architecture-spec\00-architecture-brief.md | Scope, assumptions, stack recommendation and open questions |
| P0 | C:\Users\funjson\Documents\file-diff-system\ssf-workspace\instances\SPI-001\architecture-spec\14-architecture-review-checklist.md | Current review result and required human confirmations |
| P0 | C:\Users\funjson\Documents\file-diff-system\ssf-workspace\instances\SPI-001\architecture-spec\09-implementation-slices.md | Build order by user-value slice |
| P0 | C:\Users\funjson\Documents\file-diff-system\ssf-workspace\instances\SPI-001\architecture-spec\05-api-contracts.md | API request/response/error contracts |
| P0 | C:\Users\funjson\Documents\file-diff-system\ssf-workspace\instances\SPI-001\architecture-spec\04-data-model.md | SQLite entities, fields, indexes and lifecycle |
| P0 | C:\Users\funjson\Documents\file-diff-system\ssf-workspace\instances\SPI-001\architecture-spec\10-backend-task-handoff.md | Backend task sequence and acceptance |
| P0 | C:\Users\funjson\Documents\file-diff-system\ssf-workspace\instances\SPI-001\architecture-spec\11-frontend-task-handoff.md | Frontend task sequence and acceptance |
| P0 | C:\Users\funjson\Documents\file-diff-system\ssf-workspace\instances\SPI-001\architecture-spec\12-test-and-acceptance-map.md | Required unit, API, E2E, visual and Docker checks |
| P0 | C:\Users\funjson\Documents\file-diff-system\ssf-workspace\instances\SPI-001\architecture-spec\13-traceability-matrix.md | Traceability from product requirement to code/test |
| P0 | C:\Users\funjson\Documents\file-diff-system\ssf-workspace\instances\SPI-001\prototype-input\02-screen-contracts.md | Formal screen and component execution contract |
| P0 | C:\Users\funjson\Documents\file-diff-system\ssf-workspace\instances\SPI-001\prototype-input\03-flow-contracts.md | Formal flow contract |
| P0 | C:\Users\funjson\Documents\file-diff-system\ssf-workspace\instances\SPI-001\prototype-input\06-ui-annotation-handoff.md | Formal UI annotation handoff |

## 3. Current Gate

Do not mark the architecture as approved. The architecture package is repaired and ready for implementation planning, but `architecture-human-review` remains pending.

Before implementation, either get explicit user confirmation or clearly state that you are proceeding with these defaults:

| Decision | Default |
|---|---|
| Frontend stack | React + TypeScript + Vite |
| Backend stack | Node.js + TypeScript + Express or NestJS |
| Diff engine | jsdiff or diff-match-patch behind `DiffEnginePort` |
| Storage | SQLite in a Docker-mounted local volume |
| Raw text retention | Persist locally for task history, with delete support |
| Initial payload limits | 5MB per file and 50 batch tasks, configurable |
| Report scope | TXT and Markdown required; HTML supported if schedule allows |

## 4. Implementation Sequence

1. Create or inspect the actual app repository under `C:\Users\funjson\Documents\file-diff-system`.
2. Set up Docker Compose for local browser access and a persistent local data volume.
3. Implement backend slice SLC-001 first: task creation, text/file input, compare rules and validation.
4. Implement backend slice SLC-002: diff calculation, diff block storage and diff view API.
5. Implement frontend SCR-001 and SCR-002 from prototype-input/02/03/06 and API contracts.
6. Add report generation/export for SCR-003.
7. Add task list and batch summary for SCR-004.
8. Add tests from `12-test-and-acceptance-map.md`, including Docker smoke and Playwright E2E.
9. Update manifest/run records only through the appropriate SSF workflow after implementation validation.

## 5. Hard Constraints

- Do not add login, registration, user roles, teams or permissions.
- Do not call cloud services, analytics, AI providers or external APIs.
- Do not add a marketing landing page as the first screen.
- Do not invent pages beyond SCR-001 to SCR-004 without change-run.
- Do not implement automatic merge, online sharing or real-time collaboration.
- Do not ignore API contracts in `05-api-contracts.md` or UI contracts in `prototype-input/02/03/06`.
- Do not store data outside the local Docker/app data boundary unless the user explicitly approves.

## 6. Expected Development Output

When coding is complete, report:

| Output | Required |
|---|---|
| Changed files | yes |
| How to run locally | yes, include Docker and browser URL |
| Tests run | yes, include command results |
| Known gaps | yes, especially human-review assumptions not confirmed |
| Traceability notes | yes, map major changes to SLC / FEAT / SCR / AC IDs |
