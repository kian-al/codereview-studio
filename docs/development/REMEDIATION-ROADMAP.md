# CodeReview Studio — Architecture Recovery & Remediation Roadmap

> [Current integration evidence](../development/IMPORT-GATE.md) for fac003089755358ca3b84b155c969892a830dc8d supersedes prior queue and import status. All four platforms passed on e2c93fc. Nine of 33 production RPC routes respond. Windows 11 owner QA remains open.


**Document Owner:** AGENT-01 (Principal Software Architect & Lead Developer)  
**Review Gate Owner:** AGENT-02 (Independent Architecture & Security Reviewer)  
**Status:** Proposed Plan — Execution blocked until AGENT-02 review approval and authorized local Windows/.NET/Rust build environment.

---

## Epic Overview & Sequencing

```text
[Gate 0: AGENT-02 Sign-Off on R0–R2 Audits & Designs]
        │
        ▼
[Epic 1: Clean .NET 10 Foundation & Canonical SQLite/FTS5]  (Resolves F-001, F-019, F-020, F-025)
        │
        ▼
[Epic 2: Tauri 2 IPC Multiplexer & Security Hardening]
        │
        ▼
[Epic 2.5: Native Desktop Walking Skeleton Gate]
        │
        ▼
[Epic 3: OS Credential Storage & Consent-Gated Providers]
        │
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

- **Resolves:** `F-001`, `F-019` (UUIDv7 & metadata), `F-020`
- **Dependencies:** Gate 0 (AGENT-02 approval), authorized Windows or Windows CI with .NET 10 SDK, Rust, Cargo, MSVC, Tauri 2 CLI and WebView2. Packaging additionally requires NSIS and WiX.
- **Estimated Complexity:** Medium (3–4 engineering days)

### Stories & Implementation Tasks
1. **Story 1.1 — Repository & Solution Initialization**
   - Verify the existing public develop baseline and `.gitignore` covering `.codereview-data/`, `bin/`, `obj/`, `target/`, `dist/`, `node_modules/`.
   - Create `backend/CodeReviewStudio.sln`, `Directory.Build.props` (`net10.0`, `Nullable=enable`, `TreatWarningsAsErrors=true`), and 4 projects (`ReviewStudio.Domain`, `ReviewStudio.Application`, `ReviewStudio.Infrastructure`, `ReviewStudio.Host`) + 5 test projects.
   - Update `Microsoft.Data.Sqlite` to `10.x` and rename `package.json` metadata from `react-example` to `codereview-studio`.
2. **Story 1.2 — Domain Core & Canonical SQLite + FTS5 Migrations**
   - Implement pure domain entities, `Result<T>`, `DomainError`, `Guid.CreateVersion7()` IDs, `GitRef`, and `BackgroundJob` state machine in `ReviewStudio.Domain`.
   - Implement `SqliteConnectionFactory` (WAL, `busy_timeout=5000`, `foreign_keys=ON`), `SqliteTransactionScope`, and embedded numbered migrations `001_canonical_core_schema.sql` (including `transmission_consents`, excluding `encrypted_secrets`) and `002_fts5_search_indexes.sql` (`knowledge_fts`, `symbols_fts`).
3. **Story 1.3 — Architecture Fitness Tests**
   - Add `ReviewStudio.Architecture.Tests` using `NetArchTest.Rules` verifying inward dependency direction and forbidding Infrastructure/SQL inside Domain, Application, and Host.

4. **Story 1.4 — Legacy SQLite upgrade (F-025)**
   - Fingerprint both v1 schemas, verify a WAL-consistent `.sqlite.bak`, stage `codereview-v2.sqlite`, validate SHA-256 migration checksums and reject unknown schemas. Preserve prior data on failure. Require credential re-entry.
   - Use `ISqliteTransactionScope.ExecuteAsync` with fresh connections and `PRAGMA secure_delete = ON`. Test concurrent readers, serialized writers, rollback and restart.
5. **Story 1.5 — Reproducible foundation (F-032)**
   - Commit `packages.lock.json`, `Cargo.lock` and the npm lockfile. Enforce locked restores. Record TypeScript strict-mode gaps. Probe Git availability and version at startup.

### Acceptance Criteria & Tests
- SqliteLegacyUpgradeTests and SqliteConcurrencyTests cover both legacy formats, failed upgrades, duplicate grants and interrupted writes.
- `dotnet build` and `dotnet test` pass with zero warnings.
- `SqliteMigrationTests` verify idempotent startup, foreign key cascade deletes, FTS5 MATCH queries, and restart durability.
- **Independent Review Gate (G1):** AGENT-02 verifies Clean Architecture boundaries and canonical SQLite/FTS5 DDL.

---

## Epic 2 — Tauri 2 IPC Multiplexer, Sidecar Lifecycle & Express Hardening

- **Resolves:** `F-003`, `F-004`, `F-013` (runtime/lifecycle parts)
- **Dependencies:** Epic 1 (`ReviewStudio.Host` composition root), Rust + Tauri 2 CLI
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
   - Keep the Node reference read-only. Retire the exposed development entry point. Any authorized transitional harness must bind to loopback with Host and Origin checks and a per-boot session token.

4. **Story 2.4 — Bounded RPC and live contracts (F-027, F-028, F-033)**
   - Require `system.initialize` and health with Git status. Bound NDJSON during reads in both languages, cap depth at 32 and reject malformed IDs and unknown sensitive fields. Dispatch concurrently with reserved control capacity. Redact errors.
   - Keep bootstrap below 2 MiB. Add `jobs.get`, `prs.getDiff` and `intelligence.getProjectGraph`. Validate index counts, partial AI results and import identifiers against typed fixtures. Offload native dialogs through asynchronous callbacks.

### Acceptance Criteria & Tests
- StdioConcurrencyTests, FrameLimitTests, RustDialogNonBlockingTests, golden TS/Rust/C# fixtures and frontend contract tests pass.
- `cargo test` passes multiplexer ID-correlation, timeout, notification, and crash-handling tests.
- `ReviewStudio.Host.ContractTests` verify golden JSON-RPC envelopes across TS/Rust/C#.
- Transitional Express HTTP security test asserts `403` on missing token or invalid `Origin`.
- **Independent Review Gate (G2):** AGENT-02 audits Tauri CSP, capabilities ACL, sidecar shutdown, and IPC contract parity.

---

## Epic 2.5 — Native Desktop Walking Skeleton Gate (G2.5)

**F-034.** After G2, AGENT-TAURI and AGENT-QA verify a Windows 11 native application with the .NET 10 sidecar. Exercise startup, `system.initialize`, health, native `pick_folder`, SQLite WAL persistence across a full restart and graceful `system.shutdown` with zero orphan processes. Save fixture smoke logs, executable SHA and tool versions. AGENT-02 must sign off before Epics 3–6. Browser previews cannot satisfy this gate.

---

## Epic 3 — OS Credential Storage, Consent Gate & SSRF-Hardened Provider Gateway

- **Resolves:** `F-005`, `F-006`, `F-014`, `F-015`
- **Dependencies:** G2.5
- **Estimated Complexity:** High (4–5 engineering days)

### Stories & Implementation Tasks
1. **Story 3.1 — Native OS Credential Store (`ICredentialStore`)**
   - Implement `WindowsCredentialStore` (`CredWriteW`/`CredReadW`/`CredDeleteW` via P/Invoke on `advapi32.dll`, target prefix `CodeReviewStudio:`) plus macOS Keychain & Linux Secret Service adapters.
   - Implement `providers.setSecret` (write-only, returns presence only), `providers.deleteSecret`, and ensure zero secrets cross IPC on read or appear in SQLite/logs.
2. **Story 3.2 — Backend-Enforced Source Transmission Consent & Privacy Policies**
   - Implement `SourceTransmissionPolicy` in `ReviewStudio.Domain` and `privacy.setConsent` handler.
   - Check consent before every external source-bearing review. Return `-32010 CONSENT_REQUIRED` with zero outbound HTTP for denied reviews. Allow only user-initiated source-free probes and model discovery under the same endpoint and credential controls.
   - Enforce `localOnlyMemory` (exclude project memory from cloud prompts), `tokenBudget` truncation, and real `zeroDataRetentionHeader` where supported.
3. **Story 3.3 — SSRF-Hardened Multi-Provider Gateway & Dynamic Model Discovery**
   - Implement `SafeHttpEndpointValidator` + `SocketsHttpHandler` (`AllowAutoRedirect = false`, DNS IP filtering blocking `169.254.0.0/16`, `fe80::/10`, multicast, and metadata endpoints, strict timeouts, response size limits).
   - Implement all 5 `IAiProviderAdapter` strategies (OpenAI, Anthropic, Gemini using user-supplied key + `CodeReviewStudio` User-Agent, Ollama, OpenAI-compatible) plus `providers.testConnection` (accepting `{ providerId }` only) and `providers.listModels`.
   - Fix `SettingsView.tsx` so Gemini credential & consent controls are always visible in Live Mode.

4. **Story 3.4 — Credential and transmission safeguards (F-005, F-006, F-015, F-027)**
   - Enforce the 2,560-byte CredMan limit, zero native buffers and pair reads with CredFree. Add write-only GitHub and GitLab PAT management in Live Settings.
   - Require HTTPS and explicit source consent for every non-loopback provider. Recheck at dispatch and retry. Block revoked queued jobs. Validate resolved and connected IPs via ConnectCallback, normalize mapped IPv6 and apply ADR-0004 limits. Reject redirects without credential forwarding.

### Acceptance Criteria & Tests
- QueuedConsentRevocationTests, WindowsCredManSecurityTests, ConnectCallbackSsrfTests, RedirectCredentialLeakTests and live Settings tests pass.
- `OsCredentialStoreTests` pass write/read/delete/restart on Windows Credential Manager.
- `SourceTransmissionPolicyTests` prove zero outbound HTTP for denied reviews and memory stripping when `localOnlyMemory = true`. Test that explicitly requested probes and model discovery carry no source or memory.
- `EndpointSecurityValidatorTests` block IPv4/IPv6 metadata, hex/decimal IPs, and 302 redirects across ALL providers (including Ollama & OpenAI-compatible).
- **Independent Review Gate (G3 — Security Mandatory):** AGENT-02 performs line-by-line security audit of CredMan P/Invoke, SSRF handler, and consent policy.

---

## Epic 4 — Commit-Anchored Indexing, Tree-sitter Intelligence, FTS5 Retrieval & Job Recovery

- **Resolves:** `F-007`, `F-010`, `F-011`, `F-012`, `F-018` (symlink & ref validation), `F-019` (delta persistence)
- **Dependencies:** G2.5
- **Estimated Complexity:** High (8–11 engineering days)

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

5. **Story 4.5 — Git and memory integrity (F-018, F-019, F-021, F-022, F-023, F-026, F-031)**
   - Apply ADR-0003 Git restrictions, full commit IDs, linked worktree detection, concurrent pipe draining and bounded cancellation. Verify canonical handle-based containment including NTFS junctions. Normalize project identities by platform.
   - Stage snapshots and activate in one transaction. Enforce rule provenance, pending approval and disabled defaults. Quote FTS5 terms and constrain results to the active project snapshot.
6. **Story 4.6 — Phased grammars and recovery (F-012, F-032)**
   - Phase 4A covers TS/JS and C#. Phase 4B adds Go, Python and Rust. Package native libraries next to the sidecar and test fallback. Deduplicate active jobs with `-32002` and `existingJobId`. Recover via `jobs.get`.

### Acceptance Criteria & Tests
- GitConfigSandboxTests, GitPipeConcurrencyTests, GitWorktreeTests, WindowsJunctionEscapeTests, WindowsPathNormalizationTests, AtomicIndexSnapshotTests, RuleTrustTierTests, Fts5QuerySanitizerTests and DuplicateJobConflictTests pass.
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

4. **Story 5.4 — Trusted inputs and review lifecycle (F-021, F-024, F-029, F-031)**
   - Isolate repository text in escaped user-message data. Validate bounded findings against exact reviewed hunks and supersede fixed issues only after successful complete re-review. Validate remote hosts and encode path segments. Cover binary changes, pure renames and missing final newline markers.

### Acceptance Criteria & Tests
- PromptInjectionDefenseTests, FindingSupersessionTests, HunkScopedEvidenceTests, RemoteUrlParserSecurityTests and UnifiedDiffEdgeCaseTests pass.
- `EvidenceValidatorTests` verify rejection of empty evidence, hallucinated files/lines, and immunity to working-tree mutations.
- Full 18-step vertical slice (`ReviewPipelineEndToEndTests`) passes against `.NET 10` stdio sidecar + real Git fixture repo + local HTTP test provider + 2 full process restarts.
- **Independent Review Gate (G5):** AGENT-02 verifies 100% completion of `BACKEND-PARITY-MATRIX.md`.

---

Require RuleTrustTierTests for explicit approval of the reviewed rule revision. Toggle and upsert cannot grant trust. Changed content must return to disabled and pending approval.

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

3. **Story 6.3 — Live state integrity (F-021, F-027, F-030, F-032)**
   - Add rule approval, render partial AI failures, sequence writes, roll back rejected mutations and ignore stale results after mode changes. Enable strict TypeScript progressively across services and state, then all frontend code.

### Acceptance Criteria & Tests
- Frontend contract, store concurrency, rollback and Playwright checks cover rapid changes, approval, failed imports, cancellation and Live/Demo transitions.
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
   - Remove `server.ts`, `server/*.ts`, Express/Node-SQLite runtime dependencies, and `projects.createFixtureRepo` from production after confirming 100% `.NET 10` parity, completing native verification and securing independent AGENT-02 approval.
2. **Story 7.2 — Windows 11 CI Build, Installer Packaging & Lifecycle Smoke Verification**
   - Publish self-contained `win-x64` `codereview-backend-x86_64-pc-windows-msvc.exe` into `src-tauri/binaries/`.
   - Build Windows NSIS (`.exe`) and WiX (`.msi`) installers via `tauri build --bundles nsis,msi`.
   - Execute full native Windows smoke checklist: install → launch → OS CredMan key save → Git import → SQLite+FTS5 index → close & restart → incremental index → consent-gated review → clean uninstall.

3. **Story 7.3 — Distribution integrity (F-032)**
   - Verify native library paths with no temporary extraction, commit dependency locks, disable silent v1 updates and publish SHA-256 checksums. Require Authenticode prior to external Windows distribution.
   - Verify self-contained sidecars and installed-app lifecycle on each supported platform. Linux AppImage and DEB and macOS Intel and Apple Silicon DMG require separate evidence. Require approved signing and notarization before distribution.

### Acceptance Criteria & Tests
- Installed packages load native grammars from approved resources. Verify signature and checksum before owner-authorized publication.
- All 4 test tiers green (`dotnet test` including `NetArchTest`, `cargo test`, frontend unit tests, Playwright/native desktop smoke suite).
- Signed/verified Windows NSIS & MSI installers pass clean install/launch/restart/uninstall on Windows 11.
- **Final Release Gate (G7):** AGENT-02 signs off on production readiness. Public release requires owner authorization.

## Finding traceability and ownership

The historical audits remain intact. F-015 is critical and F-018 and F-019 are high priority. The repository is initialized. Its earlier absence and historical bundle measurements are baseline observations. These rows describe required work and tests. AGENT-02 reviews each gate.

| Finding | Story | Gate | Owner | Required evidence |
| --- | --- | --- | --- | --- |
| F-001 | 1.2, 1.4 | G1 | AGENT-DOTNET | SqliteMigrationTests and legacy upgrades |
| F-002 | 5.2 | G5 | AGENT-DOTNET | Verify exact parity for all 33 production methods including `rules.approve`, excluding only `projects.createFixtureRepo` |
| F-003 | 2.2–2.4 | G2 | AGENT-TAURI, AGENT-FRONTEND | Golden RPC envelopes |
| F-004 | 2.3 | G2 | AGENT-01 | No production listeners and development harness rejection tests |
| F-005 | 3.1, 3.4 | G3 | AGENT-DOTNET | OsCredentialStoreTests and WindowsCredManSecurityTests |
| F-006 | 3.2, 3.4 | G3 | AGENT-DOTNET | SourceTransmissionPolicyTests and QueuedConsentRevocationTests |
| F-007 | 4.1 | G4 | AGENT-DOTNET | CommitAnchoredIndexingTests |
| F-008 | 5.2 | G5 | AGENT-DOTNET | EvidenceValidatorTests |
| F-009 | 6.1 | G6 | AGENT-FRONTEND | Store isolation and rendering tests |
| F-010 | 4.3, 4.5 | G4 | AGENT-DOTNET | HybridContextRetrieverTests and Fts5QuerySanitizerTests |
| F-011 | 4.2, 4.6 | G4 | AGENT-DOTNET | TreeSitterCodeParserTests and unchanged blob reuse |
| F-012 | 4.4, 4.6 | G4 | AGENT-DOTNET | BackgroundJobRecoveryTests and DuplicateJobConflictTests |
| F-013 | 2.2, 2.5, 7.2 | G2, G2.5, G7 | AGENT-TAURI | LifecycleTests and installed smoke |
| F-014 | 3.3 | G3 | AGENT-DOTNET, AGENT-FRONTEND | ProviderModelDiscoveryTests and live Gemini UI |
| F-015 | 3.3, 3.4 | G3 | AGENT-DOTNET | ConnectCallbackSsrfTests and RedirectCredentialLeakTests |
| F-016 | 1.3, 7.2 | G1, G7 | AGENT-QA | Architecture and integration suite, assert deletedFiles |
| F-017 | 6.2, 7.1 | G6, G7 | AGENT-FRONTEND, AGENT-QA | Bundle budget and release fixture exclusion |
| F-018 | 4.1, 4.5 | G4 | AGENT-DOTNET | WindowsJunctionEscapeTests and UpdateBranchValidationTests |
| F-019 | 1.2, 4.5 | G1, G4 | AGENT-DOTNET | UUIDv7 uniqueness and AtomicIndexSnapshotTests |
| F-020 | 1.1–1.3 | G1 | AGENT-DOTNET | NetArchTest and typed cancellation contracts |
| F-021 | 4.5, 5.4, 6.3 | G4–G6 | AGENT-DOTNET, AGENT-FRONTEND | RuleTrustTierTests and PromptInjectionDefenseTests |
| F-022 | 4.5 | G4 | AGENT-DOTNET | GitConfigSandboxTests |
| F-023 | 4.5 | G4 | AGENT-DOTNET | AtomicIndexSnapshotTests |
| F-024 | 5.4 | G5 | AGENT-DOTNET | FindingSupersessionTests and HunkScopedEvidenceTests |
| F-025 | 1.4 | G1 | AGENT-DOTNET | SqliteLegacyUpgradeTests |
| F-026 | 4.5 | G4 | AGENT-DOTNET | GitPipeConcurrencyTests and GitWorktreeTests |
| F-027 | 2.4, 3.4, 6.3 | G2, G3, G6 | AGENT-FRONTEND, AGENT-QA | Contract fixtures, Settings and partial failure tests |
| F-028 | 2.4 | G2 | AGENT-DOTNET, AGENT-TAURI | StdioConcurrencyTests, FrameLimitTests and bounded bootstrap |
| F-029 | 5.4 | G5 | AGENT-DOTNET | RemoteUrlParserSecurityTests |
| F-030 | 6.3 | G6 | AGENT-FRONTEND | Store race and rollback tests |
| F-031 | 4.5, 5.4 | G4, G5 | AGENT-DOTNET | WindowsPathNormalizationTests and UnifiedDiffEdgeCaseTests |
| F-032 | 1.5, 4.6, 6.3, 7.3 | G1, G4, G6, G7 | AGENT-QA, AGENT-TAURI | Locked restore, strict TypeScript, DLL path and signature verification |
| F-033 | 2.4 | G2 | AGENT-TAURI | RustDialogNonBlockingTests |
| F-034 | 2.5 | G2.5 | AGENT-TAURI, AGENT-QA | Native Windows smoke evidence and independent sign-off |
