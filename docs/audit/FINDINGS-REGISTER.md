# CodeReview Studio — Consolidated Findings Register (Phase R1)

> [F-025 and workspace checkpoint](../development/WORKSPACE-SERVICES.md) supersedes earlier progress counts. Eight of 33 production routes respond at 1ae606e. Native acceptance and production parity remain open.

## Current review priority

The historical observations below are retained for audit traceability. The independent Gate 0 verdict escalates F-015 to critical and F-018 and F-019 to high. The original missing Git metadata observation is obsolete. The remaining risks are open. See [the review](../reviews/gate-0/GATE-0-VERDICT.md) and [remediation plan](../development/REMEDIATION-ROADMAP.md).

**Document Owner:** AGENT-01 (Principal Software Architect & Lead Developer)  
**Audit Date:** 2026-12-28  
**Total Verified Findings:** 20 (`6 Critical`, `10 High`, `4 Medium`)  
**Status Policy:** All findings below are **OPEN**. No finding has been fixed during this audit phase. Every entry has been independently verified against actual repository source files and line ranges.

---

## Summary Index

| ID | Severity | Category | Title | Primary Location(s) | Status |
| --- | --- | --- | --- | --- | --- |
| F-001 | **CRITICAL** | Architecture | Duplicate Node.js and .NET 10 backends with incompatible SQLite v1 schemas | `server/db.ts:39-266`, `backend/.../SqliteStore.cs:32-145` | OPEN |
| F-002 | **CRITICAL** | Backend Parity | Incomplete .NET 10 RPC surface (only 6 of 23 methods; missing `workspace.bootstrap`) | `backend/.../JsonRpcRouter.cs:53-68`, `server/rpcHandler.ts:117-217` | OPEN |
| F-003 | **CRITICAL** | IPC Contract | React / Tauri Rust / C# IPC contract mismatches guarantee Tauri runtime crash | `src/services/rpcClient.ts:31-41`, `src-tauri/src/lib.rs:93-146` | OPEN |
| F-004 | **CRITICAL** | Security | Unauthenticated Express JSON-RPC exposed on `0.0.0.0` with no Origin/CSRF/token checks | `server.ts:12-33, 50-54` | OPEN |
| F-005 | **CRITICAL** | Security | Insecure `.vault.key` co-located with DB & disconnected Rust OS keyring / C# plaintext key param | `server/vault.ts:22-40`, `src-tauri/src/lib.rs:148-175`, `backend/.../JsonRpcRouter.cs:114` | OPEN |
| F-006 | **CRITICAL** | Security / Privacy | Missing backend-enforced source transmission consent & dead `zeroDataRetentionHeader` / `localOnlyMemory` toggles | `server/reviewOrchestrator.ts:119-134, 220-270`, `server/providerGateway.ts:186-345` | OPEN |
| F-007 | **HIGH** | Memory Integrity | Working-tree & untracked files contaminate committed `HEAD` project memory | `server/gitService.ts:177-204`, `server/indexer.ts:277-390, 585-597` | OPEN |
| F-008 | **HIGH** | Review Correctness | Evidence validation reads mutable working-tree files & auto-passes empty evidence | `server/reviewOrchestrator.ts:41-89`, `server/gitService.ts:417-425` | OPEN |
| F-009 | **HIGH** | Maintainability | Oversized God modules (`server/rpcHandler.ts` 1,069 LOC; `src/state/AppContext.tsx` 1,245 LOC) | `server/rpcHandler.ts:1-1069`, `src/state/AppContext.tsx:1-1245` | OPEN |
| F-010 | **HIGH** | Context Retrieval | Arbitrary unranked `LIMIT 30`/`.slice(0,12)` retrieval & missing SQLite FTS5 tables | `server/reviewOrchestrator.ts:171-185, 220-223`, `server/db.ts:75-88` | OPEN |
| F-011 | **HIGH** | Code Intelligence | Regex-based parsing misses modern syntax/languages & re-parses unchanged files | `server/indexer.ts:108-186, 360-372, 441-466` | OPEN |
| F-012 | **HIGH** | Jobs & Lifecycle | Synchronous blocking jobs & zero crash recovery for orphaned `'running'` jobs | `server/indexer.ts:291-651`, `server/reviewOrchestrator.ts:143-514` | OPEN |
| F-013 | **HIGH** | Desktop Packaging | Broken Tauri sidecar path, missing capabilities/icons, weak CSP, abrupt `start_kill()` | `src-tauri/tauri.conf.json:1-43`, `src-tauri/src/lib.rs:48-91, 236-246` | OPEN |
| F-014 | **HIGH** | Provider Config | Hardcoded provider models/endpoints, `aistudio-build` User-Agent, env-only Gemini & broken UI guard | `server/db.ts:302-368`, `server/providerGateway.ts:80-115, 187-199`, `src/features/settings/SettingsView.tsx:247-270` | OPEN |
| F-015 | **HIGH** | Security (SSRF) | SSRF bypasses on C# & Node local/compatible providers, redirect following, missing timeouts | `backend/.../ProviderGateway.cs:29-33`, `server/providerGateway.ts:47-70, 253-330` | OPEN |
| F-016 | **HIGH** | Testing & QA | Zero C#/Rust/IPC/Arch/Auth tests & masked `removedFiles` vs `deletedFiles` test bug | `package.json:13`, `server/e2e.test.ts:359-368`, `backend/`, `src-tauri/` | OPEN |
| F-017 | **MEDIUM** | Frontend & Build | 801 kB unsplit bundle includes 1,445-line `mockData.ts`, production fixture RPC, Vite 8 `__dirname` warning | `src/state/AppContext.tsx:2-22`, `server/rpcHandler.ts:595-737`, `vite.config.ts:22, 39` | OPEN |
| F-018 | **MEDIUM** | Security & Git | Symlink escape in `resolveSafeRepoFile`, unvalidated branch update, no workspace `.git` repo | `server/gitService.ts:40-47`, `server/rpcHandler.ts:885-888`, workspace root | OPEN |
| F-019 | **MEDIUM** | Data Integrity | Destructive full-table re-index deletes, silent truncation (6 nodes/layer, 80 items), `Date.now()` IDs | `server/indexer.ts:421, 544-583`, `server/reviewOrchestrator.ts:351, 438, 486` | OPEN |
| F-020 | **MEDIUM** | .NET Architecture | Flat C# console project with untyped `Dictionary` DTOs, no DI/ports, no `CancellationToken` | `backend/.../Program.cs:15-35`, `backend/.../SqliteStore.cs:200-247` | OPEN |

---

## Detailed Findings

### F-001 — Duplicate Node.js and .NET 10 Backends with Divergent SQLite Schemas
- **Severity:** CRITICAL
- **File & Line Range:** `server/db.ts:39-266` vs `backend/CodeReviewStudio.Backend/Storage/SqliteStore.cs:32-145`; `server.ts:1-70` vs `backend/CodeReviewStudio.Backend/Program.cs:1-48`.
- **Evidence:** Both runtimes register `schema_migrations` version `1` named `initial_core_schema`, but Node creates 16 tables while C# creates only 7 tables (omitting `dependency_nodes`, `dependency_edges`, `pull_requests`, `inline_comments`, `security_scans`, `provider_configs`, `app_settings`, `encrypted_secrets`, `activity_events`) and omits multiple columns on shared tables.
- **Root Cause:** Iterative web prototyping in a restricted container without `.NET 10 SDK` led to building the real feature set in Node/TS while leaving a skeleton C# sidecar behind.
- **Impact:** Split-brain maintenance, impossible parity guarantees, and database schema incompatibility if both runtimes touch the same SQLite file.
- **Proposed Remediation:** Establish `.NET 10` (`ReviewStudio.Domain`, `ReviewStudio.Application`, `ReviewStudio.Infrastructure`, `ReviewStudio.Host`) as the single authoritative backend with canonical versioned migrations (`001_initial_schema.sql` + `002_fts5_and_snapshots.sql`). Preserve `server/*.ts` strictly as a read-only migration reference until every operation in `BACKEND-PARITY-MATRIX.md` is verified in `.NET 10`, then retire `server/*.ts`.
- **Regression Test:** `SqliteMigrationTests.AllMigrationsApplyCleanlyAndMatchCanonicalSchema` verifying exact tables, columns, FTS5 virtual tables, foreign keys, and idempotent re-application on restart.
- **Acceptance Criteria:** Single canonical SQLite migration set owned by `ReviewStudio.Infrastructure`; all 23+ operations execute against `.NET 10` backend; Node backend deleted only after parity sign-off.

### F-002 — Incomplete .NET 10 RPC Surface
- **Severity:** CRITICAL
- **File & Line Range:** `backend/CodeReviewStudio.Backend/Protocol/JsonRpcRouter.cs:53-68` vs `server/rpcHandler.ts:117-217`.
- **Evidence:** C# router handles only 6 methods (`system.health`, `projects.list`, `projects.importLocal`, `git.inspect`, `providers.testConnection`, `jobs.list`). Critical methods including `workspace.bootstrap`, `projects.reindex`, `projects.refreshDiff`, `projects.detectStale`, `projects.syncRemote`, `rules.*`, `reviews.run`, `findings.updateStatus`, `comments.add`, `providers.update/setSecret/deleteSecret`, and `settings.update` return `-32601 Unknown RPC method`.
- **Root Cause:** Core indexing, rule discovery, review orchestration, and security scanning were never implemented in C#.
- **Impact:** The React frontend cannot boot or perform any code review workflow against the `.NET 10` desktop sidecar.
- **Proposed Remediation:** Implement every operation in `docs/architecture/BACKEND-PARITY-MATRIX.md` as feature-sliced Application handlers in `ReviewStudio.Application` registered via `ReviewStudio.Host` JSON-RPC dispatcher.
- **Regression Test:** `RpcParityIntegrationTests` invoking every canonical JSON-RPC method over stdio pipe against an isolated SQLite DB and fixture Git repository.
- **Acceptance Criteria:** 100% of methods in `BACKEND-PARITY-MATRIX.md` implemented, typed, and verified via automated `.NET` stdio tests.

### F-003 — React / Tauri Rust / C# IPC Contract Mismatches
- **Severity:** CRITICAL
- **File & Line Range:** `src/services/rpcClient.ts:31-41`; `src-tauri/src/lib.rs:36-40, 93-146`; `backend/CodeReviewStudio.Backend/Protocol/JsonRpcRouter.cs:110-116`; `src/state/AppContext.tsx:1084-1087`.
- **Evidence:** (1) `rpcClient.ts:34` sends `{ method, paramsJson: JSON.stringify(params) }` while `lib.rs:97` expects `params: Option<Value>`. (2) `rpcClient.ts:36` calls `JSON.parse(raw)` expecting a JSON-RPC wrapper string while `lib.rs:145` returns unwrapped `Value`. (3) `AppContext.tsx:1086` calls `providers.testConnection` with `{ providerId }` while C# `JsonRpcRouter.cs:112-115` requires `{ providerId, endpointUrl, apiKey }`. (4) `lib.rs:36-40` drops response `id` verification and blocks all calls behind a single `Mutex`.
- **Root Cause:** Rust, C#, and TS transport layers were written independently without shared contract schemas or executable Tauri/C# integration tests.
- **Impact:** Every RPC call inside the native Tauri desktop app fails immediately at runtime.
- **Proposed Remediation:** Adopt the canonical protocol in `docs/architecture/IPC-CONTRACT.md`: pass typed JSON `params` directly from TS to Rust `rpc_call(method, params)`, return structured `{ result }` / typed error, enforce request `id` correlation with concurrent pending-request map + timeout/cancellation in Rust, and align all method DTOs across TS and C#.
- **Regression Test:** Automated contract tests in Rust (`cargo test`) + C# (`xUnit`) + TS (`vitest`/`node:test`) validating identical golden JSON fixtures for all request/response envelopes and error codes.
- **Acceptance Criteria:** All 23+ RPC methods round-trip cleanly from React → Tauri Rust → `.NET 10` stdio sidecar → SQLite and back with zero serialization errors.

### F-004 — Unauthenticated Express JSON-RPC Exposure on `0.0.0.0`
- **Severity:** CRITICAL
- **File & Line Range:** `server.ts:12-33, 50-54`; `server/rpcHandler.ts:117-217`.
- **Evidence:** Express binds `app.listen(PORT, '0.0.0.0')` and exposes `POST /api/rpc` and `GET /api/health` without authentication, CSRF token, or `Host`/`Origin` verification.
- **Root Cause:** Prototype web-server template carried over into local backend server without desktop threat modeling.
- **Impact:** Any peer on the local network or malicious webpage via DNS rebinding can read local repositories, overwrite provider endpoints/secrets, and exfiltrate source code.
- **Proposed Remediation:** In native desktop production builds, eliminate Express completely (all traffic flows through private Tauri ↔ `.NET 10` stdio pipes). For the transitional dev/reference server, bind exclusively to `127.0.0.1`, enforce strict `Host`/`Origin` allowlist, and require a random startup session token header (`X-CRS-Session-Token`).
- **Regression Test:** HTTP security tests asserting `403` on missing/invalid session token, invalid `Origin`, and non-loopback `Host` header, plus verification that production desktop binary opens zero listening TCP ports.
- **Acceptance Criteria:** Zero unauthenticated TCP RPC endpoints in desktop production; transitional dev server rejects unauthenticated or cross-origin requests.

### F-005 — Insecure & Duplicated Credential Storage
- **Severity:** CRITICAL
- **File & Line Range:** `server/vault.ts:22-40, 55-74`; `src-tauri/src/lib.rs:148-175`; `backend/CodeReviewStudio.Backend/Protocol/JsonRpcRouter.cs:110-116`; `src/state/AppContext.tsx:1050-1069`.
- **Evidence:** Node writes a raw hex master key to `.codereview-data/.vault.key` beside `codereview.sqlite` (`mode: 0o600` ineffective on Windows NTFS). Rust implements OS keyring commands that are never invoked by the frontend, and C# expects plaintext `apiKey` over JSON-RPC.
- **Root Cause:** Lack of a unified `ICredentialStore` port in the `.NET 10` backend and split ownership between Rust and Node.
- **Impact:** Credentials at rest are trivially recoverable from the app data folder on Windows, and secrets cross IPC boundaries in C#.
- **Proposed Remediation:** Implement `ICredentialStore` in `ReviewStudio.Infrastructure` backed natively by Windows Credential Manager (`CredWriteW`/`CredReadW`/`CredDeleteW`, with DPAPI fallback only if explicitly tested, and macOS Keychain / Linux Secret Service adapters). Remove unused Rust keyring commands and Node `.vault.key` upon cutover. Never return plaintext secrets over IPC or accept plaintext keys on `testConnection` (read from `ICredentialStore` by `providerId` inside backend).
- **Regression Test:** `OsCredentialStoreTests` verifying write, masked hint retrieval, delete, process-restart persistence, and assertion that JSON-RPC responses and log sinks never contain secret substrings.
- **Acceptance Criteria:** All provider & Git tokens live exclusively in OS-backed secure credential storage owned by the `.NET 10` backend; zero `.vault.key` files or `encrypted_secrets` tables in production.

### F-006 — Missing Backend-Enforced Source Transmission Consent & Unenforced Privacy Settings
- **Severity:** CRITICAL
- **File & Line Range:** `server/reviewOrchestrator.ts:119-134, 220-270`; `server/providerGateway.ts:186-345`; `src/features/settings/SettingsView.tsx:539-577`.
- **Evidence:** `reviews.run` transmits diff hunks and project memory to external cloud providers without checking any persisted user consent record. `settings.zeroDataRetentionHeader` is never read anywhere in `server/`. `settings.localOnlyMemory` is ignored (`reviewOrchestrator.ts:220-242` sends `## Project Memory` to cloud providers unconditionally). `tokenBudget` and `maxConcurrency` are also never enforced.
- **Root Cause:** Privacy toggles were added to the frontend Settings screen and SQLite defaults without implementing backend policy enforcement.
- **Impact:** Proprietary source code and internal architectural memory can be transmitted to third-party cloud APIs without explicit authorization, contradicting user privacy settings.
- **Proposed Remediation:** Introduce `SourceTransmissionPolicy` and `TransmissionConsent` records in `ReviewStudio.Domain` / `ReviewStudio.Application`. Block any cloud provider egress (`openai`, `anthropic`, `gemini`) unless explicit project-scoped or global cloud transmission consent is recorded in SQLite (local loopback Ollama bypasses cloud gate). Enforce `localOnlyMemory` (omit memory from cloud prompts or require local model), enforce `tokenBudget` truncation, and send real provider ZDR headers where supported.
- **Regression Test:** `SourceTransmissionPolicyTests` asserting that calling `reviews.run` against a cloud provider without recorded consent fails with `-32010 CONSENT_REQUIRED` and makes **zero** outbound HTTP requests; asserting `localOnlyMemory = true` strips project memory from outbound cloud payloads.
- **Acceptance Criteria:** Backend enforces consent gate, secret redaction, `localOnlyMemory`, and `tokenBudget` on every AI invocation; verified by automated policy tests.

### F-007 — Working-Tree Contamination of Trusted Project Memory
- **Severity:** HIGH
- **File & Line Range:** `server/gitService.ts:177-204`; `server/indexer.ts:277-390, 585-597, 654-693`.
- **Evidence:** `listRepositorySourceFiles` includes untracked files (`git ls-files --others`), `runIncrementalProjectIndex` reads live working-tree files via `fs.readFileSync`, and updates `projects.last_indexed_commit` to `HEAD`.
- **Root Cause:** Indexing did not distinguish between the immutable committed Git tree (`targetBranch` / commit SHA) and transient working-tree edits.
- **Impact:** Uncommitted experiments, broken drafts, or untracked temporary files pollute long-lived architectural memory and symbol graphs while claiming to represent committed `HEAD`.
- **Proposed Remediation:** Anchor trusted project memory exclusively to committed Git trees via `git ls-tree -r <commitSha>` and `git cat-file --batch` / `git show <commitSha>:<path>` (Commit-Anchored Snapshots). Track working-tree modifications strictly as ephemeral review-overlay deltas, never overwriting baseline committed memory.
- **Regression Test:** `CommitAnchoredIndexingTests` modifying and creating untracked files in a fixture repo without committing, running baseline indexing, and asserting that uncommitted/untracked content does NOT appear in `knowledge_items` or `indexed_files`.
- **Acceptance Criteria:** Baseline memory strictly reflects the committed target branch SHA; working-tree diffs are overlaid only during local diff review.

### F-008 — Evidence Validation Against Mutable Working-Tree Files & Empty-Evidence Bypass
- **Severity:** HIGH
- **File & Line Range:** `server/reviewOrchestrator.ts:41-89`; `server/gitService.ts:417-425`.
- **Evidence:** `validateFindingAgainstSource` reads mutable disk files via `readRepoFileLines(repoRoot, candidate.filePath)` (`line 47`) instead of the reviewed diff/commit snapshot, and lines 60 & 80 pass validation whenever `evidenceNeedle` is empty (`!evidenceNeedle || ...`).
- **Root Cause:** Validator prioritized working-tree reads over commit-pinned diff hunks and lacked a non-empty evidence requirement.
- **Impact:** Findings on remote PRs or older commits can be falsely validated or falsely rejected if local checkout diverges; hallucinated findings with blank `sourceEvidence` bypass validation.
- **Proposed Remediation:** Validate findings strictly against an immutable `ReviewSnapshot` (the exact diff hunks + target commit blob read via Git object store). Require non-empty `sourceEvidence` (>= 4 non-whitespace chars), exact file membership in diff or directly referenced context files, bounded line numbers, and normalized token/line match within ±2 lines.
- **Regression Test:** `EvidenceValidatorTests` verifying: (1) empty `sourceEvidence` is rejected; (2) mutating the working tree on disk does not alter validation against commit SHA `A`; (3) out-of-range lines and hallucinated files are rejected.
- **Acceptance Criteria:** 100% of persisted findings are verified against the immutable target commit/diff snapshot with non-empty verified evidence.

### F-009 — Oversized God Modules (`rpcHandler.ts` & `AppContext.tsx`)
- **Severity:** HIGH
- **File & Line Range:** `server/rpcHandler.ts:1-1069`; `src/state/AppContext.tsx:1-1245`.
- **Evidence:** `RpcHandler` combines transport, SQL across 15 tables, fixture repo creation, and domain workflows in 1,069 lines. `AppContext` holds 54+ state/action fields in one unmemoized context object (`lines 1167-1237`) spanning 1,245 lines.
- **Root Cause:** Rapid feature accumulation without vertical-slice decomposition on backend or domain-store splitting on frontend.
- **Impact:** High regression risk, difficult unit testing, severe coupling, and full-tree React re-renders on minor UI changes (e.g., toasts or line selection).
- **Proposed Remediation:** On backend, decompose into feature vertical slices in `ReviewStudio.Application` (`Projects/`, `Indexing/`, `Rules/`, `Reviews/`, `Findings/`, `Providers/`, `Settings/`, `Jobs/`). On frontend, split `AppContext` into focused stores/contexts (`RuntimeContext`, `NavigationPreferencesContext`, `WorkspaceDataContext`, `ReviewSelectionContext`, `ToastContext`) while preserving all existing UI components and visual design.
- **Regression Test:** Frontend render-count & state unit tests + C# NetArchTest enforcing maximum handler dependencies and zero SQL in Host layer.
- **Acceptance Criteria:** No handler or UI context exceeds 250–300 LOC; Host layer contains zero SQL; UI state updates do not re-render unrelated views.

### F-010 — Arbitrary Context Retrieval & Missing SQLite FTS5
- **Severity:** HIGH
- **File & Line Range:** `server/reviewOrchestrator.ts:171-185, 220-223`; `server/db.ts:75-88`; `backend/CodeReviewStudio.Backend/Storage/SqliteStore.cs:65-78`.
- **Evidence:** `SELECT * FROM knowledge_items WHERE project_id = ? LIMIT 30` has no filter or ranking and is further truncated via `.slice(0, 12)`. Zero FTS5 virtual tables exist in either SQLite schema.
- **Root Cause:** Placeholder query never upgraded to relevance-ranked context retrieval.
- **Impact:** On real repositories, the AI reviewer receives arbitrary unrelated memory items while missing invariants, symbols, and call-graph neighbors directly impacted by the PR diff.
- **Proposed Remediation:** Add SQLite FTS5 virtual tables (`knowledge_fts`, `symbols_fts`) with BM25 ranking + deterministic 1–2 hop dependency-graph neighbor expansion seeded from changed diff paths and identifiers, bounded cleanly by `settings.tokenBudget`.
- **Regression Test:** `HybridContextRetrieverTests` verifying that a diff touching `src/api/routes.ts` ranks directly imported `settlement.ts` and `webhook.ts` invariants/symbols above 100 unrelated memory entries.
- **Acceptance Criteria:** FTS5 tables created in canonical migration; context retrieval is deterministic, diff-anchored, BM25 + graph-ranked, and token-budgeted.

### F-011 — Regex-Based Code Intelligence & Unchanged-File Re-Parsing
- **Severity:** HIGH
- **File & Line Range:** `server/indexer.ts:108-186, 360-372, 441-466`.
- **Evidence:** `parseSourceContent` uses 6 single-line regexes; misses arrow functions, multi-line imports, C# `using`/methods, Rust `fn`/`struct`/`impl`/`use`, and call edges. Line 369 calls `parseSourceContent(relPath, content).invariants` even on SHA-256-unchanged files.
- **Root Cause:** Quick regex parser substituted for AST/Tree-sitter code intelligence.
- **Impact:** Inaccurate symbol counts, incomplete dependency graphs, false negatives on cross-module impact, and wasted CPU on unchanged files.
- **Proposed Remediation:** Implement `ICodeParser` strategy port in `ReviewStudio.Infrastructure` backed by Tree-sitter native grammars (TypeScript/JS, C#, Go, Python, Rust) with fallback structural parser for unsupported extensions, and persist extracted invariants per file in SQLite so unchanged blobs require zero re-parsing.
- **Regression Test:** `TreeSitterCodeParserTests` asserting accurate AST extraction of classes, arrow functions, methods, multi-line imports, and call edges across TS, C#, Go, Python, and Rust fixtures, plus zero-reparse verification on unchanged files.
- **Acceptance Criteria:** Tree-sitter AST extraction operational for Tier-1 languages; incremental index performs 0 parses on unchanged file hashes.

### F-012 — Incomplete Background Job Execution & Zero Crash Recovery
- **Severity:** HIGH
- **File & Line Range:** `server/indexer.ts:291-651`; `server/reviewOrchestrator.ts:143-514`; `server/db.ts:244-255`; `backend/CodeReviewStudio.Backend/Storage/SqliteStore.cs:134-144`.
- **Evidence:** Indexing and review jobs execute synchronously inside RPC handlers with no queue, no cancellation, and no startup reconciliation of orphaned `'running'` rows.
- **Root Cause:** `background_jobs` table was used only as an audit log rather than a managed job state machine.
- **Impact:** UI RPC channel stalls during long operations; crashes leave jobs permanently stuck in `'running'` state; users cannot cancel long reviews or indexing runs.
- **Proposed Remediation:** Implement a persisted `JobStateMachine` (`Queued → Running → Completed | Failed | Cancelled | Interrupted`) with a hosted `BackgroundJobWorker` (`Channel<Guid>` + bounded concurrency + `CancellationTokenSource` per job), startup recovery transitioning orphaned `Running` jobs to `Interrupted` (resumable), and JSON-RPC `jobs.progress` push notifications over stdio.
- **Regression Test:** `BackgroundJobRecoveryTests` seeding a `'running'` job before sidecar boot and verifying startup marks it `'interrupted'`, plus cancellation test verifying prompt abort and `'cancelled'` persistence.
- **Acceptance Criteria:** Long-running indexing/review jobs return `jobId` immediately, stream progress, support `jobs.cancel`, and recover cleanly after process kill/restart.

### F-013 — Unverified & Misconfigured Tauri 2 Native Desktop Packaging & Lifecycle
- **Severity:** HIGH
- **File & Line Range:** `src-tauri/tauri.conf.json:1-43`; `src-tauri/src/lib.rs:48-91, 236-246`; `backend/CodeReviewStudio.Backend/CodeReviewStudio.Backend.csproj:7-15`.
- **Evidence:** Missing `src-tauri/capabilities/` ACL files, missing `src-tauri/icons/`, hardcoded relative sidecar path `"binaries/codereview-backend.exe"`, `withGlobalTauri: true`, external Google Fonts + wildcard localhost in CSP, release-mode `CODEREVIEW_BACKEND_BIN` override, abrupt `start_kill()` on exit, `Microsoft.Data.Sqlite 9.0.4` on `net10.0`, and wrong binary rename in prior docs (`CodeReviewStudio.Backend.exe` vs `AssemblyName` `codereview-backend`).
- **Root Cause:** Tauri shell and C# project were authored without an executable Rust/.NET/Windows build pipeline to validate them.
- **Impact:** Tauri 2 build/bundle fails on Windows; plugins fail capability checks; sidecar fails to launch from installed Program Files / AppData directory; abrupt kill risks SQLite WAL corruption.
- **Proposed Remediation:** Add `src-tauri/capabilities/default.json` and valid icon assets, resolve bundled sidecar cleanly via executable-adjacent path / Tauri sidecar API, gate env override to debug builds, tighten CSP and bundle fonts locally, implement graceful `system.shutdown` RPC with 3s timeout before kill, and update `Microsoft.Data.Sqlite` to `10.x`.
- **Regression Test:** Windows CI workflow executing `dotnet publish`, `cargo test`, `tauri build --bundles nsis,msi`, smoke-launching the installed binary, verifying sidecar handshake + graceful exit code `0`.
- **Acceptance Criteria:** Clean Windows 11 `tauri build` producing verified NSIS & MSI installers and passing native lifecycle smoke suite.

### F-014 — Hardcoded Provider Configuration, AI Studio Identity Leakage & Broken Gemini UI Guard
- **Severity:** HIGH
- **File & Line Range:** `server/db.ts:302-368`; `server/providerGateway.ts:80-115, 187-199`; `src/features/settings/SettingsView.tsx:247-270`.
- **Evidence:** Provider model catalogs and endpoints are hardcoded in `server/db.ts`. `providerGateway.ts:93, 194` sends `User-Agent: 'aistudio-build'` and binds Gemini strictly to `process.env.GEMINI_API_KEY` (ignoring user credentials). `SettingsView.tsx:247` hides the Gemini status panel behind `selectedProvider.requiresKey`, which is seeded as `0` (`db.ts:314`).
- **Root Cause:** Container AI Studio patterns leaked into desktop provider implementation.
- **Impact:** Users cannot enter their own Gemini API key in the desktop app, cannot use newly released or custom models, and outbound requests leak internal platform User-Agent strings.
- **Proposed Remediation:** Support user-supplied credentials in OS credential storage for ALL cloud providers (OpenAI, Anthropic, Gemini), remove `aistudio-build` User-Agent (use `CodeReviewStudio/<version>`), support dynamic model listing (`providers.listModels`) plus custom model ID input, and fix the Settings UI credential panel visibility.
- **Regression Test:** `ProviderGatewayTests` verifying custom model IDs, dynamic `/models` & `/api/tags` parsing, OS keyring key usage for Gemini/OpenAI/Anthropic, and absence of `aistudio-build` headers.
- **Acceptance Criteria:** All 4 real providers + OpenAI-compatible gateways use user-supplied credentials, configurable endpoints/models, and clean product User-Agent.

### F-015 — SSRF Bypass Gaps & Missing HTTP Timeouts
- **Severity:** HIGH
- **File & Line Range:** `backend/CodeReviewStudio.Backend/Services/ProviderGateway.cs:21-56`; `server/providerGateway.ts:47-70, 248-331`; `server/remoteGitService.ts:60, 77, 149, 167`; `server/rpcHandler.ts:1015-1019`.
- **Evidence:** C# `ProviderGateway.cs:29-33` performs zero host/IP validation when `providerId` is `ollama` or `openai-compatible` (permitting `169.254.169.254`). Node only checks two string literals, follows 3xx redirects automatically, saves unvalidated `endpointUrl` in `providers.update`, and lacks timeouts on review & GitHub/GitLab HTTP calls.
- **Root Cause:** String-based hostname checks without IP-resolution validation, redirect suppression, or centralized HTTP client policies.
- **Impact:** Potential SSRF to cloud metadata or internal services via misconfigured/malicious provider endpoints, and indefinitely hung RPC workers.
- **Proposed Remediation:** Centralize outbound HTTP in `ReviewStudio.Infrastructure` with `SocketsHttpHandler` (`AllowAutoRedirect = false`), DNS-resolved IP filtering (blocking link-local `169.254.0.0/16`, `fe80::/10`, multicast, and cloud metadata IPs), HTTPS enforcement for cloud providers, endpoint validation on save, and explicit request timeouts + response size caps.
- **Regression Test:** `EndpointSecurityValidatorTests` covering IPv4/IPv6 metadata addresses, hex/decimal IP encodings, 302 redirect rejection, and timeout abort behavior.
- **Acceptance Criteria:** All outbound provider and Git HTTP requests pass through `SafeHttpEndpointValidator` with zero bypasses and bounded timeouts.

### F-016 — Insufficient Security, Architecture, Contract, .NET, and Rust Test Coverage
- **Severity:** HIGH
- **File & Line Range:** `package.json:13`; `server/e2e.test.ts:359-368`; `backend/` (0 tests); `src-tauri/` (0 tests).
- **Evidence:** Only 8 tests exist (all Node/TS). Zero `.NET` unit/integration/architecture tests, zero Rust tests, zero cross-layer IPC contract tests, zero consent/SSRF/symlink/job-recovery tests. `server/e2e.test.ts:363` has a silent property name typo (`removedFiles` vs `deletedFiles`).
- **Root Cause:** Rapid prototype delivery prioritized happy-path UI/Node checks over multi-layer automated test gates.
- **Impact:** Breaking bugs (like `F-003` Tauri IPC crash and `F-006` unenforced privacy toggles) reached the repository undetected.
- **Proposed Remediation:** Establish a 4-tier automated test pyramid: (1) `.NET` xUnit Domain/Application unit tests + `NetArchTest` layer boundary tests; (2) `.NET` SQLite + real Git + local HTTP provider integration tests; (3) Rust `cargo test` IPC framing & lifecycle tests; (4) Frontend Vitest + Playwright E2E tests.
- **Regression Test:** CI test suite enforcing all 4 tiers plus architecture boundary rules.
- **Acceptance Criteria:** >= 85% coverage on Domain/Application logic, 100% IPC methods covered by contract tests, architecture boundary tests green in CI.

### F-017 — 801 kB Unsplit Frontend Bundle, Bundled Mock Data, Production Fixture RPC & Vite 8 Warning
- **Severity:** MEDIUM
- **File & Line Range:** `src/state/AppContext.tsx:2-22`; `src/services/mockData.ts:1-1445`; `src/App.tsx:14-22`; `server/rpcHandler.ts:133-135, 595-737`; `vite.config.ts:22, 23, 39`.
- **Evidence:** Static import of 1,445-line `mockData.ts` + eager import of all 9 views yields an 801.25 kB single JS chunk. `projects.createFixtureRepo` ships test fixture generation in production RPC. `vite.config.ts` triggers Vite 8 `__dirname` deprecation warning.
- **Root Cause:** Prototype Demo Mode and E2E convenience shortcuts remained statically wired into production entrypoints.
- **Impact:** Slower desktop WebView cold start, inflated memory footprint, test code exposed in production RPC surface, and build warnings.
- **Proposed Remediation:** Lazy-load Demo Mode (`import('../services/mockData')`) only when toggled, code-split secondary views via `React.lazy`, gate fixture creation strictly to test/dev builds (never production `.NET 10` Host), and replace `__dirname` with `import.meta.dirname` in `vite.config.ts`.
- **Regression Test:** Build budget check verifying initial JS chunk < 350 kB and asserting `mockData` is emitted as an async lazy chunk, plus RPC test confirming `projects.createFixtureRepo` is disabled in Release Host.
- **Acceptance Criteria:** Clean `vite build` with zero warnings, initial bundle < 350 kB, zero test fixture generators in Release backend.

### F-018 — Symlink Traversal Escape, Unvalidated Branch Update & Missing Workspace Git Repo
- **Severity:** MEDIUM
- **File & Line Range:** `server/gitService.ts:40-47`; `server/rpcHandler.ts:885-888`; workspace root (`.git` absent).
- **Evidence:** `resolveSafeRepoFile` uses lexical `path.resolve` without `realpathSync`, allowing symlinked files inside a Git repo to read arbitrary host files. `projects.updateBranch` skips `assertSafeGitRef`. Workspace root lacks `.git` (`git status` exit `128`).
- **Root Cause:** Lexical path check omitted canonical symlink resolution; branch mutation missed input validation; container export stripped `.git`.
- **Impact:** Malicious cloned repo can exfiltrate host files outside repo root via symlink; invalid refs stored in DB; no local Git baseline history.
- **Proposed Remediation:** Resolve canonical target paths (`FileInfo.ResolveLinkTarget(returnFinalTarget: true)` in C#) and verify containment inside canonical repo root; ignore symlinks pointing outside repo root (or read strictly from Git object blobs which never dereference host symlinks); validate all Git refs; initialize clean Git repo baseline on local engineering workstation.
- **Regression Test:** `GitSecurityTests.SymlinkOutsideRepoRootIsRejected` creating a symlink to a temp file outside the fixture repo and verifying indexer/reader refuses to read its contents.
- **Acceptance Criteria:** Symlink traversal blocked; all Git refs validated; Git repository initialized with clean branch discipline.

### F-019 — Destructive Full-Table Re-Index, Silent Truncation & Collision-Prone `Date.now()` IDs
- **Severity:** MEDIUM
- **File & Line Range:** `server/indexer.ts:421, 544-583`; `server/reviewOrchestrator.ts:351, 438, 486`; `package.json:2, 4`.
- **Evidence:** Re-index deletes all `dependency_nodes`, `dependency_edges`, and `knowledge_items` per project and caps persistence at 6 nodes/layer and 80 knowledge items. Primary keys use `Date.now()` (`run-${Date.now()}`). `package.json` still has `"name": "react-example"`, `"version": "0.0.0"`.
- **Root Cause:** Simplifying shortcuts during Node reference implementation.
- **Impact:** Loss of repository knowledge on medium/large repos, unnecessary write amplification, and primary key `UNIQUE constraint failed` errors under concurrent/fast execution.
- **Proposed Remediation:** Perform file-scoped delta upserts/deletes in SQLite without arbitrary 80-item truncation (apply paging/filtering at query time instead), use `Guid.CreateVersion7()` for all entity IDs in `.NET 10`, and update package metadata to `codereview-studio`.
- **Regression Test:** `IncrementalIndexerTests` indexing a 150-file repo without truncating knowledge records and running 10 rapid back-to-back review runs with zero ID collisions.
- **Acceptance Criteria:** Delta-only index persistence, unbounded indexed memory with paged/ranked queries, and collision-free UUIDv7 identifiers.

### F-020 — Flat C# Project Structure, Untyped Dictionary DTOs & Missing DI/Cancellation
- **Severity:** MEDIUM
- **File & Line Range:** `backend/CodeReviewStudio.Backend/Program.cs:15-35`; `backend/CodeReviewStudio.Backend/Storage/SqliteStore.cs:200-247`; `backend/CodeReviewStudio.Backend/Protocol/JsonRpcRouter.cs:53-116`.
- **Evidence:** Single console project with concrete `new` instantiation, untyped `Dictionary<string, object?>` query returns, anonymous RPC result objects, shared unguarded `SqliteConnection`, and zero `CancellationToken` plumbing.
- **Root Cause:** Minimal bootstrap skeleton created without Clean Architecture solution structure.
- **Impact:** Prevents unit testing, encourages tight coupling, and breaks compile-time IPC contract verification.
- **Proposed Remediation:** Restructure `backend/` into `CodeReviewStudio.sln` with 4 projects (`ReviewStudio.Domain`, `ReviewStudio.Application`, `ReviewStudio.Infrastructure`, `ReviewStudio.Host`) + test projects, strongly typed `sealed record` DTOs with System.Text.Json source generation, `Microsoft.Extensions.DependencyInjection`, `ISqliteConnectionFactory` / `IUnitOfWork`, and `CancellationToken` throughout.
- **Regression Test:** `ArchitectureDependencyTests` (`NetArchTest.Rules`) enforcing Domain has zero Infrastructure/Host references and Application has zero Infrastructure/Host references.
- **Acceptance Criteria:** Clean 4-project solution compiles with warnings-as-errors, zero `Dictionary<string, object?>` DTOs, and architecture tests passing.
