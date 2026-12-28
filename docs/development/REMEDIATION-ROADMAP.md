# CodeReview Studio — Architecture Recovery & Remediation Roadmap

**Document Owner:** AGENT-01 (Principal Software Architect & Lead Developer)  
**Review Gate Owner:** AGENT-02 (Independent Architecture & Security Reviewer)  
**Status:** Proposed Plan — Execution blocked until AGENT-02 review approval and authorized local Windows/.NET/Rust build environment.

---

## Epic Overview & Sequencing

```text
[Gate 0: AGENT-02 Sign-Off on R0–R2 Audits & Designs]
        │
        ▼
[Epic 1: Clean .NET 10 Foundation & Canonical SQLite/FTS5]  (Resolves F-001, F-018, F-019, F-020)
        │
        ├──────────────────────────────────────────────────────────┐
        ▼                                                          ▼
[Epic 2: Tauri 2 IPC Multiplexer & Security Hardening]    [Epic 3: OS CredMan & Consent-Gated Providers]
  (Resolves F-003, F-004, F-013)                            (Resolves F-005, F-006, F-014, F-015)
        │                                                          │
        └──────────────────────────┬───────────────────────────────┘
                                   ▼
[Epic 4: Commit-Anchored Intelligence, Tree-sitter, FTS5 & Job Worker] (Resolves F-007, F-010, F-011, F-012)
                                   │
                                   ▼
[Epic 5: Evidence-Validated AI Review Engine & Remote GitHub/GitLab]   (Resolves F-002, F-008)
                                   │
                                   ▼
[Epic 6: Frontend State Split, Lazy Demo Mode & Bundle Optimization]   (Resolves F-009, F-017)
                                   │
                                   ▼
[Epic 7: Full Verification Pyramid, Node Retirement & Windows Packaging] (Resolves F-016, F-013)
```

---

## Epic 1 — Clean .NET 10 Foundation, Git Baseline & Canonical SQLite/FTS5

- **Resolves:** `F-001`, `F-018` (Git baseline), `F-019` (UUIDv7 & metadata), `F-020`
- **Dependencies:** Gate 0 (AGENT-02 approval), Windows/local `.NET 10 SDK`
- **Estimated Complexity:** Medium (3–4 engineering days)

### Stories & Implementation Tasks
1. **Story 1.1 — Repository & Solution Initialization**
   - Initialize workspace Git repository (`main` branch) with `.gitignore` covering `.codereview-data/`, `bin/`, `obj/`, `target/`, `dist/`, `node_modules/`.
   - Create `backend/CodeReviewStudio.sln`, `Directory.Build.props` (`net10.0`, `Nullable=enable`, `TreatWarningsAsErrors=true`), and 4 projects (`ReviewStudio.Domain`, `ReviewStudio.Application`, `ReviewStudio.Infrastructure`, `ReviewStudio.Host`) + 5 test projects.
   - Update `Microsoft.Data.Sqlite` to `10.x` and rename `package.json` metadata from `react-example` to `codereview-studio`.
2. **Story 1.2 — Domain Core & Canonical SQLite + FTS5 Migrations**
   - Implement pure domain entities, `Result<T>`, `DomainError`, `Guid.CreateVersion7()` IDs, `GitRef`, and `BackgroundJob` state machine in `ReviewStudio.Domain`.
   - Implement `SqliteConnectionFactory` (WAL, `busy_timeout=5000`, `foreign_keys=ON`), `SqliteUnitOfWork`, and embedded numbered migrations `001_canonical_core_schema.sql` (including `transmission_consents`, excluding `encrypted_secrets`) and `002_fts5_search_indexes.sql` (`knowledge_fts`, `symbols_fts`).
3. **Story 1.3 — Architecture Fitness Tests**
   - Add `ReviewStudio.Architecture.Tests` using `NetArchTest.Rules` verifying inward dependency direction and forbidding Infrastructure/SQL inside Domain, Application, and Host.

### Acceptance Criteria & Tests
- `dotnet build` and `dotnet test` pass with zero warnings.
- `SqliteMigrationTests` verify idempotent startup, foreign key cascade deletes, FTS5 MATCH queries, and restart durability.
- **Independent Review Gate (G1):** AGENT-02 verifies Clean Architecture boundaries and canonical SQLite/FTS5 DDL.

---

## Epic 2 — Tauri 2 IPC Multiplexer, Sidecar Lifecycle & Express Hardening

- **Resolves:** `F-003`, `F-004`, `F-013` (runtime/lifecycle parts)
- **Dependencies:** Epic 1 (`ReviewStudio.Host` stdio loop), Rust + Tauri 2 CLI
- **Estimated Complexity:** Medium–High (3–5 engineering days)

### Stories & Implementation Tasks
1. **Story 2.1 — Reconciled Typed Stdio JSON-RPC Server (`ReviewStudio.Host`)**
   - Implement NDJSON stdio reader + serialized `SemaphoreSlim` stdout writer + System.Text.Json source-generated DTO registry + `system.health` + `system.shutdown` (`PRAGMA wal_checkpoint(TRUNCATE)`).
   - Route all diagnostics strictly to `stderr`.
2. **Story 2.2 — Rust Async Sidecar Multiplexer & Tauri Capabilities (`src-tauri/`)**
   - Refactor `src-tauri/src/lib.rs`: fix `rpc_call(method, params: Value)` returning structured result/error, add pending `HashMap<u64, oneshot::Sender>` request-ID correlation, push notification event forwarding (`crs://rpc-notification`), per-request timeout, graceful `system.shutdown` on exit (3s timeout), and executable-adjacent sidecar resolution.
   - Gate `CODEREVIEW_BACKEND_BIN` strictly behind `#[cfg(debug_assertions)]`. Remove orphaned Rust keyring commands (`store_secret`/`has_secret`/`delete_secret`).
   - Add `src-tauri/capabilities/default.json`, valid app icons under `src-tauri/icons/`, bundle local fonts, disable `withGlobalTauri`, and tighten CSP (`connect-src 'self'`).
3. **Story 2.3 — Client Transport Alignment & Transitional Dev Server Hardening**
   - Update `src/services/rpcClient.ts` to match `IPC-CONTRACT.md` (pass `params` object directly, remove double-`JSON.parse`, add `onRpcNotification` subscription).
   - While Node reference server remains active during migration, bind `server.ts` strictly to `127.0.0.1` with `Host`/`Origin` check and random `X-CRS-Session-Token`.

### Acceptance Criteria & Tests
- `cargo test` passes multiplexer ID-correlation, timeout, notification, and crash-handling tests.
- `ReviewStudio.Host.ContractTests` verify golden JSON-RPC envelopes across TS/Rust/C#.
- Transitional Express HTTP security test asserts `403` on missing token or invalid `Origin`.
- **Independent Review Gate (G2):** AGENT-02 audits Tauri CSP, capabilities ACL, sidecar shutdown, and IPC contract parity.

---

## Epic 3 — OS Credential Storage, Consent Gate & SSRF-Hardened Provider Gateway

- **Resolves:** `F-005`, `F-006`, `F-014`, `F-015`
- **Dependencies:** Epic 1, Epic 2
- **Estimated Complexity:** High (4–5 engineering days)

### Stories & Implementation Tasks
1. **Story 3.1 — Native OS Credential Store (`ICredentialStore`)**
   - Implement `WindowsCredentialStore` (`CredWriteW`/`CredReadW`/`CredDeleteW` via P/Invoke on `advapi32.dll`, target prefix `CodeReviewStudio:`) plus macOS Keychain & Linux Secret Service adapters.
   - Implement `providers.setSecret` (write-only, returns masked hint), `providers.deleteSecret`, and ensure zero secrets cross IPC on read or appear in SQLite/logs.
2. **Story 3.2 — Backend-Enforced Source Transmission Consent & Privacy Policies**
   - Implement `SourceTransmissionPolicy` in `ReviewStudio.Domain` and `privacy.setConsent` handler.
   - Enforce cloud egress consent before any OpenAI/Anthropic/Gemini request (return `-32010 CONSENT_REQUIRED` with zero outbound HTTP if unapproved).
   - Enforce `localOnlyMemory` (exclude project memory from cloud prompts), `tokenBudget` truncation, and real `zeroDataRetentionHeader` where supported.
3. **Story 3.3 — SSRF-Hardened Multi-Provider Gateway & Dynamic Model Discovery**
   - Implement `SafeHttpEndpointValidator` + `SocketsHttpHandler` (`AllowAutoRedirect = false`, DNS IP filtering blocking `169.254.0.0/16`, `fe80::/10`, multicast, and metadata endpoints, strict timeouts, response size limits).
   - Implement all 5 `IAiProviderAdapter` strategies (OpenAI, Anthropic, Gemini using user-supplied key + `CodeReviewStudio` User-Agent, Ollama, OpenAI-compatible) plus `providers.testConnection` (accepting `{ providerId }` only) and `providers.listModels`.
   - Fix `SettingsView.tsx` so Gemini credential & consent controls are always visible in Live Mode.

### Acceptance Criteria & Tests
- `OsCredentialStoreTests` pass write/read/delete/restart on Windows Credential Manager.
- `SourceTransmissionPolicyTests` prove zero outbound HTTP without consent and memory stripping when `localOnlyMemory = true`.
- `EndpointSecurityValidatorTests` block IPv4/IPv6 metadata, hex/decimal IPs, and 302 redirects across ALL providers (including Ollama & OpenAI-compatible).
- **Independent Review Gate (G3 — Security Mandatory):** AGENT-02 performs line-by-line security audit of CredMan P/Invoke, SSRF handler, and consent policy.

---

## Epic 4 — Commit-Anchored Indexing, Tree-sitter Intelligence, FTS5 Retrieval & Job Recovery

- **Resolves:** `F-007`, `F-010`, `F-011`, `F-012`, `F-018` (symlink & ref validation), `F-019` (delta persistence)
- **Dependencies:** Epic 1, Epic 2
- **Estimated Complexity:** High (5–7 engineering days)

### Stories & Implementation Tasks
1. **Story 4.1 — Commit-Anchored Git Adapter & Symlink-Safe Path Guards**
   - Implement `GitCliAdapter` using `ProcessStartInfo.ArgumentList`: `git ls-tree -r <commitSha>`, `git cat-file --batch`, `git diff`, unified diff parser, and `GitRef` validation on `projects.updateBranch`.
   - Enforce canonical symlink containment for any working-tree diff overlay.
2. **Story 4.2 — Tree-sitter AST Code Intelligence & Delta Persistence**
   - Implement `TreeSitterCodeParser` for TS/JS, C#, Go, Python, and Rust (+ `FallbackStructuralParser`).
   - Persist extracted symbols, imports, call edges, and invariants per file blob; skip unchanged blobs completely (0 re-parses); apply file-scoped SQLite delta updates without destructive full-table wipes or 80-item truncation.
   - Implement commit-anchored `RepositoryRuleDiscoverer` (`rules.discover`, `rules.upsert`, `rules.toggle`, `rules.delete`).
3. **Story 4.3 — Hybrid FTS5 + Dependency Graph Context Retriever**
   - Implement `Fts5HybridContextRetriever` combining BM25 ranking over `knowledge_fts` & `symbols_fts` with 1–2 hop `dependency_edges` expansion, packed to `settings.tokenBudget`.
4. **Story 4.4 — Hosted Background Job Worker & Startup Crash Recovery**
   - Implement `HostedJobWorker` (`Channel<Guid>`, bounded concurrency, `jobs.cancel`, `jobs.progress` push notifications) and `RecoverOrphanedJobsCommand` on startup (`Running → Interrupted`).

### Acceptance Criteria & Tests
- `CommitAnchoredIndexingTests` prove uncommitted/untracked working-tree files do NOT contaminate project memory.
- `TreeSitterCodeParserTests` verify AST extraction across 5 languages and 0 parses on unchanged files.
- `HybridContextRetrieverTests` prove diff-relevant invariants/neighbors outrank 100 unrelated entries.
- `BackgroundJobRecoveryTests` verify crash recovery (`running → interrupted`) and mid-job cancellation.
- **Independent Review Gate (G4):** AGENT-02 verifies indexing integrity, FTS5 query safety, and job concurrency/recovery.

---

## Epic 5 — Evidence-Validated AI Review Engine & Remote GitHub/GitLab Sync

- **Resolves:** `F-002` (complete parity), `F-008`
- **Dependencies:** Epic 3, Epic 4
- **Estimated Complexity:** High (4–5 engineering days)

### Stories & Implementation Tasks
1. **Story 5.1 — Static Security Analyzer & Expanded Prompt Secret Redactor**
   - Port and expand deterministic SAST checks (CWE-89, CWE-78, CWE-208, CWE-798, CWE-79, CWE-327, monetary float checks) and `PromptSecretRedactor` (PEM, Bearer, OpenAI/Anthropic/Google/AWS/GitHub/GitLab/Slack tokens, JWTs, DB connection strings).
2. **Story 5.2 — Immutable Snapshot Evidence Validator & Review Pipeline**
   - Implement `EvidenceVerificationPolicy` validating every static & AI candidate strictly against immutable `ReviewSnapshot` (diff hunks + committed blob at `commitSha`), rejecting empty `sourceEvidence` and out-of-range lines.
   - Complete `ReviewPipeline`, `findings.updateStatus`, `comments.add`, and `workspace.bootstrap`.
3. **Story 5.3 — Hardened GitHub & GitLab Remote PR/MR Sync**
   - Implement `GitHubRestAdapter` and `GitLabRestAdapter` using OS-stored PATs (`github-token`, `gitlab-token`), host allowlists, timeouts, and unified diff parsing.

### Acceptance Criteria & Tests
- `EvidenceValidatorTests` verify rejection of empty evidence, hallucinated files/lines, and immunity to working-tree mutations.
- Full 18-step vertical slice (`ReviewPipelineEndToEndTests`) passes against `.NET 10` stdio sidecar + real Git fixture repo + local HTTP test provider + 2 full process restarts.
- **Independent Review Gate (G5):** AGENT-02 verifies 100% completion of `BACKEND-PARITY-MATRIX.md`.

---

## Epic 6 — Frontend State Decomposition, Lazy Demo Mode & Build Hygiene

- **Resolves:** `F-009`, `F-017`
- **Dependencies:** Epic 2 (reconciled IPC), Epic 5 (`workspace.bootstrap` & consent error UX)
- **Estimated Complexity:** Medium (3 engineering days)

### Stories & Implementation Tasks
1. **Story 6.1 — Split `AppContext.tsx` & Wire Live `jobs.progress` Events**
   - Split 1,245-line `AppContext.tsx` into `RuntimeStore`, `WorkspaceDataStore`, `ReviewWorkspaceStore`, `PreferencesNavigationStore`, and `ToastStore` with memoized selectors while preserving 100% of existing visual layouts and components.
   - Add explicit Cloud Source Transmission Consent dialog triggered on `-32010 CONSENT_REQUIRED`.
2. **Story 6.2 — Lazy-Load Demo Mode, Route Code-Splitting & Vite 8 Cleanup**
   - Dynamically import `mockData.ts` and `mockServices.ts` only when Demo Mode is explicitly toggled.
   - Code-split secondary views via `React.lazy`.
   - Fix `vite.config.ts` (`import.meta.dirname` instead of `__dirname`).

### Acceptance Criteria & Tests
- `vite build` emits zero warnings, initial JS chunk `< 350 kB`, and separate lazy chunk for `mockData`.
- Frontend Vitest + Playwright tests confirm zero visual regressions and zero console errors across all 9 screens.
- **Independent Review Gate (G6):** AGENT-02 verifies visual preservation and clean state boundaries.

---

## Epic 7 — Node Backend Retirement, Full Test Pyramid & Windows Desktop Packaging

- **Resolves:** `F-016`, `F-013` (packaging & installer verification)
- **Dependencies:** Epics 1–6 all green
- **Estimated Complexity:** Medium (2–3 engineering days)

### Stories & Implementation Tasks
1. **Story 7.1 — Retire Transitional Node Backend**
   - Remove `server.ts`, `server/*.ts`, Express/Node-SQLite runtime dependencies, and `projects.createFixtureRepo` from production after confirming 100% `.NET 10` parity.
2. **Story 7.2 — Windows 11 CI Build, Installer Packaging & Lifecycle Smoke Verification**
   - Publish self-contained `win-x64` `codereview-backend-x86_64-pc-windows-msvc.exe` into `src-tauri/binaries/`.
   - Build Windows NSIS (`.exe`) and WiX (`.msi`) installers via `tauri build --bundles nsis,msi`.
   - Execute full native Windows smoke checklist: install → launch → OS CredMan key save → Git import → SQLite+FTS5 index → close & restart → incremental index → consent-gated review → clean uninstall.

### Acceptance Criteria & Tests
- All 4 test tiers green (`dotnet test` including `NetArchTest`, `cargo test`, frontend unit tests, Playwright/native desktop smoke suite).
- Signed/verified Windows NSIS & MSI installers pass clean install/launch/restart/uninstall on Windows 11.
- **Final Release Gate (G7):** AGENT-02 signs off on production readiness.
