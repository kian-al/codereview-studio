# CodeReview Studio — Independent Architecture Audit (Phase R1)

**Document Owner:** AGENT-01 (Principal Software Architect & Lead Developer)  
**Audit Date:** 2026-12-28  
**Methodology:** Direct line-by-line inspection of all production source files across `server/`, `backend/CodeReviewStudio.Backend/`, `src-tauri/`, and `src/`. Previous engineering reports (`docs/development/PROJECT-STATUS.md`) were treated as untrusted claims and independently verified against actual code.

---

## 1. Architectural Health Assessment Matrix

| Architectural Dimension | Rating | Summary Assessment |
| --- | --- | --- |
| Clean Architecture & Dependency Direction | **CRITICAL** | No domain/application/infrastructure separation in either Node or C#. Transport handlers directly execute SQL and filesystem I/O. |
| Single Authoritative Backend | **CRITICAL** | Two divergent backends (`server/*.ts` 4,544 LOC vs `backend/*.cs` 557 LOC) with incompatible SQLite v1 schemas and 17 missing C# RPC operations. |
| IPC Contract Integrity (React ↔ Rust ↔ C#) | **CRITICAL** | Guaranteed runtime crash in Tauri 2 due to `paramsJson` vs `params` and double-`JSON.parse` mismatch plus missing C# `workspace.bootstrap`. |
| SOLID Principles | **POOR** | Severe SRP violations (`RpcHandler` 1,069 LOC, `AppContext` 1,245 LOC), DIP violations (direct `new` concrete wiring in `Program.cs` & `server.ts`), OCP violations (provider switch-statements). |
| Domain Modeling | **POOR** | Anemic data bags (`Dictionary<string, object?>` in C#; raw `Record<string, unknown>` row maps in Node); no domain invariants or aggregates. |
| Persistent Memory & Indexing | **HIGH RISK** | Working-tree files contaminate committed `HEAD` memory; destructive full-table delete/reinsert on every index; arbitrary `LIMIT 30` retrieval; zero FTS5 tables. |
| Code Intelligence | **HIGH RISK** | Line-by-line regex extraction misses modern syntax, call graphs, C#/Rust constructs; unchanged files are still re-parsed for invariants. |
| Review Correctness & Evidence Validation | **HIGH RISK** | Evidence validation reads mutable disk working tree instead of target commit/diff snapshot; empty `sourceEvidence` auto-passes. |
| Background Jobs & Desktop Lifecycle | **HIGH RISK** | Synchronous in-request execution blocks RPC loop; zero startup recovery for orphaned `'running'` jobs; abrupt `start_kill()` on exit. |
| Frontend Architecture & Performance | **MEDIUM** | Clean visual design and screen modularity, but `AppContext` causes global re-renders, all 9 views + 1,445-line `mockData.ts` are eagerly bundled into one 801 kB chunk. |
| Test Architecture | **HIGH RISK** | 8 tests total (Node/TS only). Zero C# tests, zero Rust tests, zero IPC contract tests, zero architecture boundary tests. |

---

## 2. Detailed Layer-by-Layer Audit

### 2.1 Duplicate Backends & Schema Divergence (`F-001`, `F-002`)
- **Node Backend (`server/db.ts:39-266`)** defines migration `v1` (`initial_core_schema`) with **16 tables**: `projects`, `indexed_files`, `knowledge_items`, `dependency_nodes`, `dependency_edges`, `project_rules`, `pull_requests`, `inline_comments`, `review_runs`, `findings`, `security_scans`, `provider_configs`, `app_settings`, `encrypted_secrets`, `background_jobs`, `activity_events`.
- **C# Backend (`backend/CodeReviewStudio.Backend/Storage/SqliteStore.cs:32-145`)** ALSO defines migration `v1` (`initial_core_schema`), but creates only **7 tables** and omits columns required by the frontend (`projects.available_branches_json`, `indexed_files.symbols_json`, `indexed_files.imports_json`, `findings.end_line_number`, `findings.evidence_verified`, `background_jobs.result_json`).
- **RPC Parity Gap**: `server/rpcHandler.ts:117-217` implements **23 methods**, whereas `backend/CodeReviewStudio.Backend/Protocol/JsonRpcRouter.cs:53-68` implements only **6 methods** (`system.health`, `projects.list`, `projects.importLocal`, `git.inspect`, `providers.testConnection`, `jobs.list`). Because `workspace.bootstrap` does not exist in C#, the React frontend cannot even complete initial load against the `.NET 10` sidecar.

### 2.2 React ↔ Tauri Rust ↔ .NET C# IPC Contract Breakdown (`F-003`)
Independent verification disproved the prior status report's claim (`docs/development/PROJECT-STATUS.md:92`) that "IPC contract matches `src/services/rpcClient.ts`":
1. **Parameter Key Mismatch**: `src/services/rpcClient.ts:32-35` calls `invoke('rpc_call', { method, paramsJson: JSON.stringify(params) })`. However, `src-tauri/src/lib.rs:94-98` declares `async fn rpc_call(state: State<'_, BackendState>, method: String, params: Option<Value>)`. Tauri deserializes arguments by exact key (`params`), silently discarding `paramsJson` so every call arrives at C# with `params: {}`.
2. **Response Envelope Mismatch**: `src-tauri/src/lib.rs:145` returns `Ok(parsed.result.unwrap_or(Value::Null))` (unwrapped JSON `Value`). Yet `src/services/rpcClient.ts:36-40` treats the return value as a raw JSON string, executes `JSON.parse(raw)`, and accesses `parsed.result`—guaranteed `SyntaxError` at runtime in Tauri.
3. **Method Signature Drift**: `src/state/AppContext.tsx:1084-1087` invokes `providers.testConnection` with `{ providerId }`, while C# `JsonRpcRouter.cs:110-116` expects `{ providerId, endpointUrl, apiKey }`.
4. **Protocol Robustness**: `src-tauri/src/lib.rs:36-40` omits `id` from `JsonRpcResponse` (no request/response correlation check), holds a single coarse `Mutex<Option<SidecarHandle>>` across the entire stdin-write + stdout-read cycle (serializing all UI requests behind a slow AI review or indexing call), and has no per-request timeout or cancellation.

### 2.3 Clean Architecture, SOLID & Domain Modeling (`F-009`, `F-020`)
- **Node `server/rpcHandler.ts` (1,069 lines)**: Violates SRP, OCP, and Clean Architecture. A single class directly parses JSON-RPC envelopes, runs SQL queries across 15 tables, maps snake_case columns manually, generates a hardcoded fixture Git repo on disk (`createAndImportFixtureRepo`, lines 595-737), runs Git diff syncing, discovers rules, and manages settings.
- **C# `backend/CodeReviewStudio.Backend/`**: Flat single-project console app with zero Clean Architecture layers (`Domain`, `Application`, `Infrastructure`, `Host`). `Program.cs:15-20` instantiates concrete services directly (no DI container, no ports/interfaces). `SqliteStore.cs:200-247` returns untyped `List<Dictionary<string, object?>>`; `JsonRpcRouter.cs:55-97` returns anonymous `object` shapes. No `CancellationToken` propagation exists anywhere.
- **Shared Frontend/Backend Coupling**: `server/reviewOrchestrator.ts:2` imports `buildSystemPromptPreview` from `../src/core/reviewLogic.ts`, and `server/*.ts` imports UI view types (`DiffFile`, `AIProviderConfig` with `mockApiKey`) from `../src/types/models.ts`, coupling backend persistence/orchestration directly to frontend UI models.

### 2.4 Persistent Project Memory & Working-Tree Contamination (`F-007`, `F-010`, `F-011`, `F-019`)
1. **Working-Tree Contamination (`F-007`)**: `server/gitService.ts:177-204` lists both tracked (`git ls-files`) AND untracked (`git ls-files --others --exclude-standard`) files, and `server/indexer.ts:354` reads live mutable disk content via `fs.readFileSync(full, 'utf8')`. Then `server/indexer.ts:585-597` stamps `last_indexed_commit = HEAD` on the project record. Dirty working-tree edits and untracked scratch files silently corrupt trusted project memory while masquerading as committed `HEAD`.
2. **Arbitrary Context Retrieval (`F-010`)**: `server/reviewOrchestrator.ts:172` queries `SELECT * FROM knowledge_items WHERE project_id = ? LIMIT 30` with no `WHERE` relevance clause, no `ORDER BY`, and no FTS5 ranking, then slices to 12 items (`line 221`). Furthermore, `server/indexer.ts:568` truncates persisted knowledge to 80 items and `line 421` truncates dependency nodes to 6 per layer. Neither backend creates any SQLite FTS5 virtual tables.
3. **Regex-Based Code Intelligence (`F-011`)**: `server/indexer.ts:108-186` relies on single-line regex matching (`^import`, `^class`, `^function`, `^def`, `^func`). It fails on TypeScript arrow exports (`export const foo =`), multi-line imports, re-exports, C# namespaces/methods/using directives, Rust `fn`/`struct`/`trait`/`use`, call graphs, and type inheritance. Additionally, `indexer.ts:369` re-parses unchanged files (`parseSourceContent(relPath, content).invariants`) on every incremental pass, negating part of SHA-256 skip efficiency.
4. **Destructive Rebuild & Collision-Prone IDs (`F-019`)**: Every incremental re-index deletes and reinserts all rows in `dependency_nodes`, `dependency_edges`, and `knowledge_items` (`indexer.ts:544-546`). Primary keys use `Date.now()` (`reviewOrchestrator.ts:351, 438, 486`; `indexer.ts:617`), which collide under rapid or concurrent execution.

### 2.5 Review Pipeline Correctness & Evidence Validation (`F-008`, `F-006`)
1. **Mutable Working-Tree Validation (`F-008`)**: `server/reviewOrchestrator.ts:47` calls `readRepoFileLines(repoRoot, candidate.filePath)` on the live filesystem rather than reading the immutable Git blob at the target review commit/diff snapshot (`git show <sha>:<path>` or diff hunk lines). If the user checks out another branch or edits files during/after PR import, valid findings are falsely rejected or invalid findings pass against wrong lines.
2. **Empty-Evidence Bypass (`F-008`)**: `server/reviewOrchestrator.ts:60, 80` evaluates `if (!evidenceNeedle || exactLine.toLowerCase().includes(evidenceNeedle))`—an AI finding with empty/whitespace `sourceEvidence` automatically passes validation as long as `lineNumber` is in bounds!
3. **Unenforced Review Settings (`F-006`)**: `settings.tokenBudget`, `settings.maxConcurrency`, `settings.autoReviewOnPush`, `settings.zeroDataRetentionHeader`, and `settings.localOnlyMemory` are stored in SQLite (`server/db.ts:389-398`) and shown in `SettingsView.tsx`, but none of them alter execution in `reviewOrchestrator.ts` or `providerGateway.ts` (only `redactSecretsBeforePrompt` is partially honored).

### 2.6 Background Jobs & Desktop Process Lifecycle (`F-012`, `F-013`)
1. **Synchronous Blocking Jobs (`F-012`)**: Both `runIncrementalProjectIndex` (`server/indexer.ts:291-651`) and `executeReviewPipeline` (`server/reviewOrchestrator.ts:143-514`) run synchronously inside the RPC handler. There is no persistent queue worker, no concurrency gate, no cancellation token, and no progress streaming notification.
2. **Zero Crash Recovery (`F-012`)**: Neither `server/db.ts` nor `backend/.../SqliteStore.cs` reconciles orphaned `'running'` rows in `background_jobs` on startup. If the sidecar crashes or is killed, jobs remain permanently `'running'`.
3. **Broken Tauri Sidecar Resolution & Abrupt Exit (`F-013`)**:
   - `src-tauri/src/lib.rs:56-62` spawns relative `"binaries/codereview-backend.exe"` via `tokio::process::Command` instead of resolving the bundled sidecar next to `std::env::current_exe()` (or via `tauri-plugin-shell` sidecar API).
   - `src-tauri/capabilities/` is missing (required in Tauri 2 for plugin permissions).
   - `src-tauri/icons/` is missing (blocks Windows bundle creation).
   - `src-tauri/src/lib.rs:241` calls `handle.child.start_kill()` directly on `RunEvent::Exit` without graceful `system.shutdown` handshake or WAL flush wait.

### 2.7 Frontend State, Bundling & UX Preservation (`F-009`, `F-017`)
- **Visual Design Strength**: All 9 desktop views (`src/features/*`) and shell chrome (`TitleBar`, `Sidebar`, `StatusBar`, `CommandPalette`) are cleanly structured and must be preserved visually during backend migration.
- **State Bottleneck (`F-009`)**: `src/state/AppContext.tsx` (1,245 lines) combines 11 domain collections, UI preferences, navigation, toasts, live RPC calls, and Demo Mode mocks into one unmemoized context value (`lines 1167-1237`). Any toast or hover/selection change re-renders all consumers of `useApp()`.
- **Bundle Bloat (`F-017`)**: `AppContext.tsx:2-22` statically imports `mockData.ts` (1,445 lines) and `mockServices.ts` (209 lines), and `App.tsx:14-22` eagerly imports all 9 feature views. Production `vite build` emits an 801.25 kB monolithic JS bundle and warns on `__dirname` at `vite.config.ts:22, 39`.
- **UI Bug in Provider Settings (`F-014`)**: `SettingsView.tsx:247-270` guards the Gemini credential status card inside `{selectedProvider.requiresKey && ...}`, yet `server/db.ts:314` seeds Gemini with `requiresKey: 0`—rendering the Gemini status panel completely unreachable in Live Mode.

### 2.8 Testing & Governance Gaps (`F-016`)
- Zero `.NET 10` unit, integration, or architecture tests (`NetArchTest` / `ArchUnitNET`).
- Zero Rust `cargo test` tests for stdio framing, sidecar lifecycle, or keyring wrappers.
- Zero cross-language IPC contract tests validating TS ↔ Rust ↔ C# serialization schemas.
- `server/e2e.test.ts:363` declares `removedFiles: number` on the reindex response type while `server/indexer.ts:42` returns `deletedFiles: number` (undetected because `removedFiles` is never asserted).
- Workspace root is not initialized as a Git repository (`git status` exits `128`).
