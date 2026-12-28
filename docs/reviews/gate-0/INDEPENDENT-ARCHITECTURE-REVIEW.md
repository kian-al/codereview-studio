# Gate 0 — Independent Architecture, Pattern, Memory & IPC Review

**Reviewer:** AGENT-02 (Independent Principal Software Architect, Senior .NET Reviewer, Desktop & AI Systems Reviewer)  
**Review Date:** 2026-12-28  
**Git Commit Binding:** **UNAVAILABLE** (no `.git` directory at workspace root; `git status` exit `128`).  
**Scope:** Independent evaluation of AGENT-01's `HLD.md`, `LLD.md`, `IPC-CONTRACT.md`, `BACKEND-PARITY-MATRIX.md`, `AGENTS.md`, and all production code layers.

---

## 1. Evaluation of Target Architecture (`HLD.md` & `LLD.md`)

### 1.1 Architectural Verdict on Stack & Project Boundaries: **SOUND (with Required Refinements)**
AGENT-01's core architectural choice—**React 19/TS (preserved UI) + Tauri 2 (Rust/WebView2) + Single Authoritative `.NET 10 LTS` Lightweight Modular Monolith (`ReviewStudio.Domain`, `ReviewStudio.Application`, `ReviewStudio.Infrastructure`, `ReviewStudio.Host`) + SQLite/FTS5 + OS Credential Manager + NDJSON JSON-RPC 2.0 over stdio**—is technically sound, appropriately lightweight for a local-first Windows desktop app, and directly solves the split-brain Node/.NET problem without introducing microservices, event sourcing, or web-only workarounds.

**Verified Strengths:**
- **Dependency Direction:** `Host → Application → Domain ← Infrastructure` keeps `ReviewStudio.Domain` 100% pure (zero NuGet dependencies) and testable without SQLite, Git, or HTTP.
- **Desktop Distribution Practicality:** A self-contained `win-x64` `.NET 10` sidecar bundled inside a Tauri 2 NSIS/MSI installer requires **zero developer toolchains** (`.NET SDK`, `Node.js`, `Rust`) on the end user's machine—only WebView2 (preinstalled on Windows 10/11) and `git` (which should be detected gracefully with a clear onboarding check if absent on user PATH!).
- **Vertical Slice Organization:** Feature folders inside `ReviewStudio.Application/Features/` (`Projects`, `Indexing`, `Rules`, `Reviews`, `Findings`, `Providers`, `Settings`, `Jobs`, `Workspace`) keep cohesion high and prevent a repeat of the 1,069-line `server/rpcHandler.ts` God module.

### 1.2 Architectural Deficiencies Requiring Correction Before Epic 1
1. **Unaddressed End-User `git.exe` Prerequisite:** Neither `HLD.md` nor `LLD.md` specifies startup detection and UX guidance when `git` is missing from Windows `PATH` (or supports user-configured `gitExecutablePath`). Add `gitVersion` / `gitAvailable` to `system.health` and `system.initialize`.
2. **Eager `workspace.bootstrap` Scalability Flaw (`F-028`):** Loading every PR's full diff hunks (`files_json`) and full knowledge details inside a single `workspace.bootstrap` JSON-RPC frame will exceed the proposed `16 MiB` frame limit and freeze WebView2 on multi-repo workspaces. Must split into slim `workspace.bootstrap` + on-demand `prs.getDiff` and `intelligence.getProjectGraph`.
3. **Migration Version `1` Collision (`F-025`):** `LLD.md` §3 reuses `version = 1` for `001_canonical_core_schema.sql`, which collides with existing Node (`server/db.ts:37`) and C# (`SqliteStore.cs:32`) databases and will silently skip creating `transmission_consents` and new columns.
4. **Atomic Snapshot Staging Missing (`F-023`):** Direct delta upserts without an `index_snapshots` + `projects.active_snapshot_id` atomic flip (or single-transaction commit of all parsed files + graph + FTS5) risk partial state on failure.
5. **Untrusted Repository Content Mixing Into System Prompts (`F-021`):** `LLD.md` lacks explicit trust tiers separating user-approved rules / AST-verified facts from untrusted repo markdown rules / comment-extracted heuristics.

---

## 2. Rigorous Design Pattern Critique (SOLID, DRY, KISS, YAGNI)

Every pattern proposed in `LLD.md` §2 was evaluated against its complexity cost and simpler alternatives:

| Pattern | Concrete Problem Solved | Intended Boundary | Benefit vs. Complexity Cost | AGENT-02 Decision |
| --- | --- | --- | --- | --- |
| **Adapter** | Decouples Git CLI, GitHub/GitLab REST, OS CredMan, SQLite, Tree-sitter | `ReviewStudio.Infrastructure` | High benefit / Low cost. Essential for deterministic unit & fixture testing. | **APPROVE** |
| **Strategy** | Eliminates switch-statement sprawl across 5 AI providers, 2 remote Git hosts, and multi-language parsers | `IAiProviderAdapter`, `IRemoteGitAdapter`, `ICodeParser` | High benefit / Low cost. Clean OCP compliance. | **APPROVE** |
| **Pipeline** | Sequences multi-stage deterministic workflows (`ReviewPipeline`, `IndexingPipeline`) with clear abort/consent gates | `Application/Features/Reviews` & `Indexing` | High benefit / Low cost. Keep as explicit linear async methods—do NOT build a generic `IPipelineBehavior<TReq,TRes>` framework! | **APPROVE (Keep Simple)** |
| **State Machine** | Enforces valid transitions for `BackgroundJob` (`Queued→Running→Completed/Failed/Cancelled/Interrupted`) and `ReviewFinding` triage | `ReviewStudio.Domain` | High benefit / Very low cost (simple `switch` guard methods on domain entities). | **APPROVE** |
| **Result Pattern** | Avoids exception-driven flow for expected failures (`CONSENT_REQUIRED`, `NOT_FOUND`, `INVALID_PARAMS`) | `ReviewStudio.Domain/Common/Result.cs` | High benefit / Low cost; maps deterministically to JSON-RPC error codes. | **APPROVE** |
| **Lightweight CQRS (No MediatR)** | Separates write commands (domain invariants + transaction) from lean read queries (`workspace.bootstrap`, FTS5 search) | `ReviewStudio.Application/Features/*` | High benefit / Low cost when wired via direct constructor injection into `RpcMethodRegistry`. | **APPROVE** |
| **Vertical Slice Architecture** | Keeps each feature's command, DTO, validator, and query co-located | `ReviewStudio.Application/Features/` | High benefit / Low cost; prevents God handlers. | **APPROVE** |
| **Aggregate Repositories** | Persists meaningful aggregates (`IProjectRepository`, `IPullRequestRepository`, `IJobRepository`) | `Application/Abstractions/Persistence` | Moderate benefit; keep strictly limited to these 3 aggregates—do NOT add repositories for `Rules`, `Comments`, `Settings`, or `Consents` (keep them as aggregate children or lightweight stores). | **CONDITIONAL APPROVE** |
| **Query Objects** | Executes read-only SQL/FTS5 projections without loading full aggregates | `Infrastructure/Persistence/Queries` | High benefit / Low cost for `WorkspaceBootstrapQuery` and `Fts5HybridContextRetriever`. | **APPROVE** |
| **Unit of Work (`IUnitOfWork`)** | Coordinates atomic multi-table SQLite + FTS5 commits | `Infrastructure/Persistence` | **CHALLENGE:** Classic `IUnitOfWork` + separate Repositories in raw `Microsoft.Data.Sqlite` forces fragile ambient transaction sharing (`AsyncLocal` or shared mutable connection state). **Simpler Alternative:** Replace ambient `IUnitOfWork` with an explicit `ISqliteTransactionScope` / `ExecuteInTransactionAsync(Func<SqliteTransaction, CancellationToken, Task<T>>)` delegate (or pass a scoped `SqliteWriteContext` per command), keeping SQLite's single-writer `SemaphoreSlim` crystal clear and deadlock-free. | **SIMPLIFY (Replace Ambient UoW)** |
| **Dependency Injection** | Wires ports to adapters in `ReviewStudio.Host` | `ReviewStudio.Host/Program.cs` | Standard `.NET` practice; enables test doubles cleanly. | **APPROVE** |
| **Observer / Push Events** | Streams `jobs.progress` notifications from `HostedJobWorker` → `RpcNotificationEmitter` → Tauri events | `IRpcNotificationSink` in `Application` → `Host` | Necessary for non-blocking desktop UX; keep to ONE lean interface (`Task PublishJobProgressAsync(...)`), not a generic pub/sub event bus. | **APPROVE (Single Concrete Sink)** |

**Explicitly Rejected Patterns (Verified Good Exclusions in AGENT-01's LLD):** Generic `IRepository<T>` per table, MediatR, Event Sourcing, Microservices.

---

## 3. Desktop & IPC Architecture Critique (`IPC-CONTRACT.md`)

### Verified Improvements Over Current Broken Code
- Resolves `F-003` (`paramsJson` vs `params` and double `JSON.parse` crash).
- Replaces coarse blocking `Mutex` with Rust `SidecarManager` multiplexer (`HashMap<u64, oneshot::Sender>` + dedicated stdout reader + stdin channel + push event forwarding).
- Eliminates Express / listening TCP sockets in production desktop builds (`F-004`).
- Moves OS credentials cleanly into `.NET 10` (`ICredentialStore`), removing orphaned Rust keyring commands (`F-005`).

### Required Corrections to `IPC-CONTRACT.md` (Blocking Gate 0)
1. **Add `system.initialize` Protocol Handshake (`F-028`):** Sidecar startup must exchange `{ protocolVersion: "1.0", clientVersion, maxFrameBytes }` and return `{ protocolVersion: "1.0", backendVersion, gitAvailable, gitVersion, osCredentialBackend, capabilities[] }`. Fail fast on incompatible protocol versions.
2. **Add Runtime Schema Validation & Allocation Guards (`F-028`):** Both Rust stdout reader and `.NET 10` stdin reader must enforce a hard byte ceiling *while reading* (bounded `take(max_bytes + 1)`, NOT `read_line()` which allocates unbounded memory on a malicious/corrupt gigabyte line without `\n`!), plus `JsonSerializerOptions.MaxDepth = 32` and strict unknown-property rejection on security-sensitive commands.
3. **Add `jobs.get`, `prs.getDiff`, `intelligence.getProjectGraph` (`F-028`):** Required to keep frames compact and support deterministic UI reconciliation after async `{ jobId }` submission and reconnects.
4. **Fix Tokio Thread Starvation (`F-033`):** `pick_repository_folder` must use async `pick_folder` callback + `oneshot`, NOT `blocking_pick_folder()` on a Tokio worker.
5. **Explicit Non-Blocking Concurrency Guarantee:** Confirm that `.NET 10` `StdioJsonRpcServer` dispatches incoming requests onto `Task.Run` (with bounded concurrency) rather than awaiting each request sequentially on the `Console.In.ReadLineAsync()` loop (look at current `Program.cs:29-35`—it awaits `router.HandleLineAsync(line)` synchronously in the read loop, which STILL blocks all other RPC calls even if Rust is multiplexed!). **CRITICAL CATCH:** Both Rust AND `.NET 10` must be concurrent; `IPC-CONTRACT.md` must explicitly mandate concurrent request dispatch in `.NET 10`'s stdin loop!

---

## 4. Backend Migration Strategy & Parity Critique (`BACKEND-PARITY-MATRIX.md`)

- **Coverage Check:** All 23 existing Node RPC methods are listed (`#1`–`#28`), plus 5 new required operations (`system.shutdown`, `providers.listModels`, `privacy.setConsent`, `jobs.cancel`, plus `projects.list`/`git.inspect`).
- **Missing Operations Identified by AGENT-02:**
  1. `system.initialize` (handshake & Git prerequisite check)
  2. `prs.getDiff` (lazy diff retrieval to keep `workspace.bootstrap` bounded)
  3. `intelligence.getProjectGraph` (lazy dependency graph & paginated knowledge query)
  4. `jobs.get` (single-job status/result fetch after async enqueue)
  5. `integrations.setToken` / `integrations.deleteToken` (or explicit `github-token` / `gitlab-token` UI support — currently unreachable in `SettingsView.tsx`, `F-027`!)
- **Missing Live Contract Corrections:** Must document exact fixes for `AppContext.tsx:671` (`totalSymbols` → `symbolsCount`, `removedFiles` → `deletedFiles`), `AppContext.tsx:864` (`aiError` → `aiProviderUsed` / `aiProviderNote`), and broken live `addProject` (`AppContext.tsx:556`).
- **Database Migration & Rollback Gap (`F-025`):** Parity matrix lacks pre-migration `.sqlite.bak` backup, version `1` collision resolution, and credential cutover guidance (how legacy `.vault.key` + `encrypted_secrets` are safely cleaned up without silent data loss or secret exposure).
- **Early Vertical Slice Requirement (`F-034`):** Node retirement gates are solid, but an **early native Windows Walking Skeleton Gate (G2.5)** is missing before large-scale migration of Epics 3–5.

---

## 5. Project Intelligence & AI Memory Critique

### Is the Proposed Architecture Sufficient for MVP Project-Aware Code Review?
**YES, with 4 mandatory refinements (no vector database required for MVP).**

SQLite FTS5 (BM25) + 1–2 hop AST dependency-graph traversal + commit-anchored Git snapshots is the right local-first MVP design. A vector database / local embedding model would add heavy binary bloat, nondeterministic retrieval, and unnecessary complexity without demonstrated need.

### 4 Mandatory Memory Refinements
1. **Atomic Snapshot Versioning (`F-023`):** Introduce `index_snapshots(id, project_id, commit_sha, tree_oid, status, created_at, activated_at)` and `projects.active_snapshot_id`. Failed/cancelled indexing runs never corrupt or partially overwrite the active snapshot.
2. **Provenance & Trust Separation (`F-021`):** Every `knowledge_items` row must record `provenance` (`ast-verified` vs `comment-extracted` vs `ai-inferred`) and `evidence_commit_sha` + `evidence_blob_oid`. Only `ast-verified` symbols/imports/call-edges and user-approved rules are treated as authoritative facts; comment-extracted or AI-inferred notes are explicitly labeled as untrusted/advisory hints in review prompts.
3. **FTS5 Query Sanitization & Cross-Project Isolation (`F-010`):** Every FTS5 query must strictly filter `WHERE project_id = $projectId` (verified by cross-project isolation tests!) and sanitize code tokens before building `MATCH` expressions so identifiers containing `:`, `-`, `.`, `"`, `OR`, `NOT`, or `*` never trigger FTS5 syntax errors.
4. **Phased Native Tree-sitter Delivery (`F-032`):** Ship native Tree-sitter grammars adjacent to the sidecar binary (NOT `IncludeNativeLibrariesForSelfExtract=true`), targeting Tier-1 **TypeScript/JavaScript + C#** first for MVP parity, followed immediately by **Go, Python, Rust**, backed by a well-tested `FallbackStructuralParser` for SQL/YAML/Markdown.
