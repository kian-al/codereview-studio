# CodeReview Studio — High-Level Architecture Design (HLD)

**Document Owner:** AGENT-01 (Principal Software Architect & Lead Developer)  
**Phase:** R2 — Architecture Recovery Design  
**Status:** Proposed for AGENT-02 Independent Review  

---

## 1. Architectural Vision & Core Principles

CodeReview Studio is a **Windows-first, local-first native desktop application** for architectural, domain-aware, and security-focused AI code review.

### Non-Negotiable Architecture Constraints
1. **Single Authoritative Production Backend:** `.NET 10 LTS` C# Lightweight Modular Monolith (`ReviewStudio.*`) packaged as a self-contained sidecar binary. Zero duplicate runtime backends in production.
2. **Native Desktop Runtime:** Tauri 2 (`Rust` + `WebView2` on Windows) providing native window lifecycle, OS dialogs, and private stdio sidecar supervision—zero open TCP ports in production.
3. **Preserved Frontend Design:** Existing React 19 + TypeScript + Tailwind desktop UI (`src/`) is preserved visually and refactored internally only to decouple state contexts, lazy-load Demo Mode, and enforce the canonical typed IPC contract.
4. **Local-First & Zero Unauthorized Egress:** SQLite + FTS5 stores all workspace state, commit-anchored project memory, rules, findings, and job history locally. User-supplied AI credentials live exclusively in OS-backed secure credential storage (Windows Credential Manager). Outbound cloud AI calls require explicit, backend-enforced source transmission consent.
5. **Migration Safety:** The existing Node.js + SQLite backend (`server.ts`, `server/*.ts`) is preserved strictly as a **read-only migration reference** during `.NET 10` build-out and deleted only after 100% feature parity and regression tests pass.

---

## 2. System Context & Runtime Topology

```text
+---------------------------------------------------------------------------------+
|                         Windows 11 Desktop Process Boundary                     |
|                                                                                 |
|  +---------------------------------------------------------------------------+  |
|  |  Tauri 2 Native Desktop Host (src-tauri/, Rust)                           |  |
|  |                                                                           |  |
|  |  +---------------------------------+    +------------------------------+  |  |
|  |  | WebView2 Renderer               |    | Tauri Native Bridges         |  |  |
|  |  | React 19 + TypeScript UI (src/) |<-->| - rpc_call (JSON-RPC 2.0)    |  |  |
|  |  | (Preserved visual design,       |IPC | - pick_repository_folder     |  |  |
|  |  |  split contexts, lazy Demo)     |    | - runtime_info / events      |  |  |
|  |  +---------------------------------+    | - Sidecar Supervisor         |  |  |
|  |                                         +--------------+---------------+  |  |
|  +--------------------------------------------------------|------------------+  |
|                                                           | Private Stdin/Stdout|
|                                                           | (NDJSON JSON-RPC 2.0|
|                                                           |  + Push Notifications)|
|                                                           v                     |
|  +---------------------------------------------------------------------------+  |
|  |  Authoritative .NET 10 LTS Backend Sidecar (codereview-backend.exe)       |  |
|  |  Lightweight Modular Monolith (Clean Architecture + Vertical Slices)      |  |
|  |                                                                           |  |
|  |  [ReviewStudio.Host]         -> Composition Root, Stdio RPC, Lifecycle    |  |
|  |          |                                                                |  |
|  |          v                                                                |  |
|  |  [ReviewStudio.Application]  -> Feature Slices (CQRS, Pipelines, Jobs)    |  |
|  |          |                                                                |  |
|  |          v                                                                |  |
|  |  [ReviewStudio.Domain]       -> Pure Entities, Value Objects, Policies    |  |
|  |          ^                                                                |  |
|  |  [ReviewStudio.Infrastructure] -> Ports & Adapters                        |  |
|  |    |-- SQLite + FTS5 (WAL, Versioned Migrations, Unit of Work)            |  |
|  |    |-- OS Credential Store (Windows CredMan / macOS Keychain / SecretSvc) |  |
|  |    |-- Git Object & CLI Adapter (Commit-Anchored Blobs, Diff, Ref Guards) |  |
|  |    |-- Tree-sitter Code Intelligence (TS/JS, C#, Go, Python, Rust)        |  |
|  |    |-- Outbound HTTP Adapters (OpenAI, Anthropic, Gemini, Ollama, GH/GL)  |  |
|  +------+-----------------------+-----------------------+--------------------+  |
|         |                       |                       |                       |
+---------|-----------------------|-----------------------|-----------------------+
          v                       v                       v
  [Local Filesystem]    [OS Credential Vault]     [External / Local Providers]
  - SQLite + FTS5 DB    - Windows Credential Mgr  - Ollama (127.0.0.1:11434)
  - Local Git Repos     - User-supplied API keys  - OpenAI / Anthropic / Gemini
    (read-only blobs)   - GitHub / GitLab PATs      (ONLY with backend consent)
                                                  - GitHub v3 / GitLab v4 APIs
```

---

## 3. Clean Architecture Dependency Direction

Dependencies point strictly **inward** toward `ReviewStudio.Domain`. Architecture fitness tests (`NetArchTest.Rules`) will enforce these boundaries in CI:

```text
ReviewStudio.Host  ──────────────────┐
        │                            │ (Composition Root only:
        ▼                            │  wires Infrastructure adapters
ReviewStudio.Application             │  to Application ports)
        │                            │
        ▼                            ▼
ReviewStudio.Domain  ◄── ReviewStudio.Infrastructure
```

- **`ReviewStudio.Domain`**: Zero NuGet dependencies (pure BCL only). Owns aggregates, value objects, domain invariants, state machines, `Result<T>`, and policy rules (`SourceTransmissionPolicy`, `EvidenceVerificationPolicy`).
- **`ReviewStudio.Application`**: Depends ONLY on `ReviewStudio.Domain`. Organized by feature vertical slices (`Projects`, `Indexing`, `Rules`, `Reviews`, `Findings`, `Providers`, `Settings`, `Jobs`, `Workspace`). Declares explicit infrastructure ports (`IGitRepositoryAdapter`, `ICredentialStore`, `IAiProviderGateway`, `ICodeParser`, `IProjectRepository`, `IPullRequestRepository`, `IJobRepository`).
- **`ReviewStudio.Infrastructure`**: Depends on `ReviewStudio.Application` and `ReviewStudio.Domain`. Implements ports using `Microsoft.Data.Sqlite` (WAL + FTS5), native OS credential APIs, Git CLI/object access, Tree-sitter grammars, and `SocketsHttpHandler` SSRF-hardened HTTP clients.
- **`ReviewStudio.Host`**: Composition root (`Microsoft.Extensions.DependencyInjection`), NDJSON stdio JSON-RPC 2.0 framing & routing, push notifications (`jobs.progress`), startup orphan-job recovery, and graceful `system.shutdown` lifecycle.

---

## 4. Key Cross-Cutting Flows

The Host negotiates `system.initialize` before application requests. Both initialization and health expose `gitAvailable` and `gitVersion`. Missing Git disables repository operations with setup guidance. Use bounded concurrent request handling and private stdio only. The Windows reference topology extends to Linux and macOS with platform-specific webviews, application data paths, credential stores and self-contained sidecars. Each platform has its own verification gate.

Infrastructure uses `ISqliteTransactionScope` for explicit isolated writes. Each reader pins the active immutable snapshot. The application orchestrates atomic operations through typed ports. Separate the native grammar libraries from the sidecar executable and load approved resources from the install directory. No temporary extraction or silent updates.

### 4.1 Commit-Anchored Project Memory & Incremental Indexing
1. Indexing reads **committed Git tree objects** (`git ls-tree -r <targetCommitSha>` + `git cat-file --batch`) rather than mutable working-tree files—eliminating working-tree contamination (`F-007`) and symlink escapes (`F-018`).
2. Each blob's Git OID / SHA-256 is compared against `indexed_files`; unchanged blobs are skipped completely (zero re-parsing, fixing `F-011`).
3. Changed blobs are parsed via Tree-sitter (`ICodeParser`), extracting symbols, imports, call edges, and invariants, persisted via delta upserts into SQLite relational tables + synchronized FTS5 virtual tables (`knowledge_fts`, `symbols_fts`).
4. Activate staged index snapshots atomically after validation. Keep repository-derived rules disabled until approved. Treat repository text and inferred notes as untrusted data.
5. Local uncommitted diffs are computed separately as ephemeral review overlays and never overwrite baseline committed memory.

### 4.2 Consent-Gated, Evidence-Validated AI Review Pipeline
1. **Policy Gate (`SourceTransmissionPolicy`):** Before any source-bearing outbound cloud request, the pipeline validates explicit persisted `TransmissionConsent` for `(projectId, providerId, endpoint)`. If missing, fails fast with `-32010 CONSENT_REQUIRED` and zero network traffic (`F-006`).
2. **Hybrid Context Retrieval:** Queries `knowledge_fts` + `symbols_fts` (BM25) combined with 1–2 hop `dependency_edges` neighbors of changed diff files, ranked and truncated strictly within `settings.tokenBudget` (`F-010`). If `settings.localOnlyMemory` is true and the provider is external cloud, project memory is omitted from the outbound prompt (or blocked per policy).
3. **Secret Redaction:** Runs expanded `PromptSecretRedactor` (PEM keys, Bearer, OpenAI/Anthropic/Google/AWS/GitHub/GitLab/Slack tokens, JWTs, DB URLs) prior to provider dispatch.
4. **Parallel Analysis:** Executes deterministic static security + rule analyzers AND configured AI provider adapter (`IAiProviderAdapter` strategy) with strict timeouts and `AllowAutoRedirect = false`.
5. Recheck consent immediately before dispatch, including all non-loopback custom providers. Enclose untrusted inputs in structured user-message data.
6. **Immutable Evidence Validation:** Every candidate finding must contain non-empty `sourceEvidence` verified against the immutable `ReviewSnapshot` (diff hunks + committed Git blob at `commitSha`), rejecting hallucinations before persistence (`F-008`).

### 4.3 Background Job Execution & Crash Recovery
1. Indexing and review RPC calls enqueue a persisted `BackgroundJob` (`Queued`), return `{ jobId }` immediately (non-blocking stdio loop), and run on a bounded `Channel<Guid>` worker pool with per-job `CancellationTokenSource`.
2. Progress transitions emit JSON-RPC notifications (`jobs.progress`) from `.NET 10` → Rust → React Tauri event listener.
3. On sidecar startup, any job left in `Running` from an abrupt crash is atomically transitioned to `Interrupted` with a recovery timestamp, allowing clean user retry (`F-012`).
4. On desktop window close, Rust sends `system.shutdown` over stdio, awaits graceful worker drain + SQLite `PRAGMA wal_checkpoint(TRUNCATE)` up to 3 seconds, and only force-terminates if unresponsive (`F-013`).

---

## 5. Migration & Deprecation Strategy (Node Reference → .NET 10)

| Stage | Runtime Authority | Node Backend Status | Cutover Gate |
| --- | --- | --- | --- |
| **M0 (Current Audit)** | Node migration reference; .NET skeleton incomplete | Preserved read-only reference | AGENT-02 approval of R0–R2 deliverables |
| **M1 (Foundation)** | .NET 10 solution + canonical SQLite/FTS5 + OS CredMan + fixed Tauri IPC | Preserved reference | `.NET` build + migration + IPC contract tests pass |
| **M2 (Core Intelligence)** | .NET 10 Git commit-anchored indexer + Tree-sitter + Rule discovery + Job queue | Preserved reference | G2.5 native startup and restart verified before feature work. Indexing and recovery tests pass |
| **M3 (Review & Security)** | .NET 10 Consent gate + Multi-provider gateway + SAST + Evidence validator + Remote GH/GL | Preserved reference | Full 18-step vertical slice passes on `.NET 10` |
| **M4 (Desktop Cutover)** | Tauri 2 + `.NET 10` authoritative in dev & Windows installers | Deprecated & removed | 100% parity matrix green + Windows NSIS/MSI verified + AGENT-02 sign-off |
