# 06 Auth Permission Policy

## 0. Document Metadata

| Field | Value |
|---|---|
| document_id | AUTH-PERMISSION-POLICY-001 |
| instance_id | SPI-001 |
| status | draft |

## 1. Identity Model

| Item | v0.1 Decision | Source |
|---|---|---|
| User identity | No account, no login, no user profile | REQ-007 / DEC-001 |
| Role | Single implicit role: `local_user` | ROLE-001 |
| Organization | Not supported | SCOPE-OUT-001 |
| Admin | Not supported | PM boundary |
| Guest | The browser visitor on the local machine is the only user | MOD-007 |

## 2. Login / Session / Token

| Area | Decision |
|---|---|
| Login | No login page or API |
| Registration | No registration |
| Password | None |
| OAuth | None |
| Session | None required for v0.1 |
| Token | None required for v0.1 |
| CSRF | If API is same-origin only, use default browser same-origin. If cross-origin local dev is enabled, restrict CORS to localhost dev origins. |
| CORS | Production Docker should serve frontend and API from same origin. |

## 3. Resource Permission Matrix

| Resource | local_user Permission | Restrictions | Trace |
|---|---|---|---|
| DiffTask | create, read, update rules, compare, delete | Local machine only | FEAT-001 / FEAT-006 |
| InputContent | create through task, read through task | No remote import | FEAT-001 / BR-002 |
| CompareRuleSet | create/update through task | No global account preference needed | FEAT-002 |
| DiffResult | read through task, recompute through task | Cannot exist without task | FEAT-003 / FEAT-004 |
| DiffBlock | read/copy/export through task | Cannot modify source text | FEAT-004 / FEAT-005 |
| DiffReport | create, preview, download, delete with task | No online sharing URL | FEAT-005 |
| BatchTaskGroup | create, read, retry, delete tasks | No team assignment | FEAT-006 |

## 4. Local Data Isolation

Because the product is local and single-user, isolation is based on the deployment boundary rather than an account model.

| Boundary | Policy |
|---|---|
| Network | Bind service to localhost by default when possible. If Docker exposes a LAN port, warn user in deployment docs. |
| Storage | Store data under a mounted local volume. No data leaves the machine. |
| Clipboard | Clipboard copy is initiated only by user action in browser. |
| Downloads | Exported reports are browser downloads controlled by the user. |
| Logs | Do not log raw text contents by default. Log task ids, status and error codes only. |

## 5. Security Requirements

| sec_id | Requirement | Trace |
|---|---|---|
| SEC-001 | Reject binary-like or unsupported files with clear local error. | FEAT-001 / BR-002 |
| SEC-002 | Enforce max upload size and max text length to avoid local memory exhaustion. | FEAT-001 / FEAT-003 |
| SEC-003 | Escape HTML in report preview and exported HTML. | FEAT-005 |
| SEC-004 | Do not include external script/css/CDN in exported HTML report. | REQ-007 |
| SEC-005 | Do not send telemetry or analytics. | MOD-007 |
| SEC-006 | Do not introduce login, team, cloud or external API routes. | REQ-007 / SCOPE-OUT-001~003 |

## 6. Human Review Items

| question_id | Question | Why |
|---|---|---|
| AUTH-Q-001 | Should Docker bind only to 127.0.0.1 by default? | A LAN-exposed local tool changes privacy expectations. |
| AUTH-Q-002 | Should raw input text be persisted or kept only in current session? | Persistence affects convenience and privacy. |
| AUTH-Q-003 | Should there be a local wipe-all-data action? | Useful for privacy in local tools. |
