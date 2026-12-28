# Gate 0 — Independent Remediation Roadmap & Governance Review

- **Reviewer:** AGENT-02 (Independent Principal Software Architect, Senior .NET Reviewer, Desktop Architecture Reviewer, AI Systems Reviewer & Security Auditor)
- **Review Date:** 2026-12-28
- **Scope:** `docs/development/REMEDIATION-ROADMAP.md`, `docs/development/PROJECT-STATUS.md`, `AGENTS.md`
- **Git Commit Binding:** **UNAVAILABLE** (`git status --short` exited `128`; workspace root is not initialized as a Git repository).

---

## 1. Executive Assessment

AGENT-01's 7-Epic roadmap (`docs/development/REMEDIATION-ROADMAP.md:1-205`) establishes a logical dependency spine (foundation → IPC & security → intelligence → review engine → frontend split → cutover & packaging) and embeds mandatory AGENT-02 gates (`G1`–`G7`).

However, **the roadmap requires structural revision before Epic 1 starts** due to four critical planning defects:

1. **Late Native Desktop Integration Risk (`F-034`, Blocks Gate 0):** The roadmap does not verify a real end-to-end native desktop vertical slice (Tauri 2 WebView2 → Rust multiplexer → `.NET 10` sidecar → SQLite WAL → graceful `system.shutdown`) until **Epic 7** (`REMEDIATION-ROADMAP.md:196-200`). Deferring the first real Tauri + `.NET 10` runtime integration across 5 full epics invites catastrophic late integration surprises on Windows 11. **An explicit Epic 2.5 — Native Desktop Walking Skeleton Gate (`G2.5`) MUST be inserted immediately after Epic 2.**
2. **Omission of 14 Newly Discovered Findings (`F-021`–`F-034`) & 3 Escalated Severities (`F-015`, `F-018`, `F-019`):** The roadmap only tracks `F-001`–`F-020`. Critical prompt injection defense (`F-021`), Git config RCE sandboxing (`F-022`), atomic index snapshots (`F-023`), finding supersession (`F-024`), legacy SQLite v1 upgrade protection (`F-025`), `.NET` subprocess pipe deadlock (`F-026`), live frontend/backend RPC field bugs + missing GitHub/GitLab token UI (`F-027`), and `.NET 10` concurrent stdio dispatch + `system.initialize` (`F-028`) have no assigned stories or tests.
3. **Underestimated Complexity & Native Grammar Risk in Epic 4 (`F-032`):** Epic 4 bundles commit-anchored Git CLI, 5 native Tree-sitter grammars on Windows x64, delta SQLite+FTS5 persistence, dependency-graph retrieval, and a crash-recoverable job worker into a single "5–7 engineering days" epic (`REMEDIATION-ROADMAP.md:119`). Splitting Tree-sitter into **Phase 4A (TS/JS + C#)** and **Phase 4B (Go, Python, Rust)** de-risks delivery without weakening the architecture.
4. **Uncoordinated Migration & Missing Frontend Remediation Dependencies (`F-027`, `F-030`):** `SettingsView.tsx` currently lacks any UI to enter `github-token` or `gitlab-token` (`server/rpcHandler.ts:812`), and `AppContext.tsx` has live runtime bugs (`totalSymbols` vs `symbolsCount`, `res.aiError`, stale closure in `importLocalProject`, un-debounced keystroke RPC races). Epic 5 depends on GitHub/GitLab PATs (`line 156`), yet the frontend settings UI is split across Epic 3 and Epic 6 with no task to add GitHub/GitLab PAT management or fix the broken RPC field mappings early.

---

## 2. Epic-by-Epic Independent Audit

| Epic | Roadmap Scope | Verdict | Key Gaps & Required Adjustments |
| --- | --- | --- | --- |
| **Epic 1** | `.NET 10` Foundation, Git Baseline & SQLite/FTS5 (`lines 38-58`) | **REVISE** | Add **Story 1.4: Legacy SQLite v1 Upgrade & Backup Strategy (`F-025`)**; replace `SqliteUnitOfWork` with `ISqliteTransactionScope`; add `PRAGMA secure_delete = ON`; enable `strict: true` evaluation / lockfile baseline (`packages.lock.json`, `Cargo.lock`) (`F-032`). |
| **Epic 2** | Tauri 2 IPC Multiplexer & Security Hardening (`lines 62-85`) | **REVISE** | Add `system.initialize` handshake, concurrent `.NET 10` request dispatch, bounded NDJSON line reader + `MaxDepth = 32` (`F-028`), slim `workspace.bootstrap` + `jobs.get` / `prs.getDiff` (`F-028`), async non-blocking `pick_folder` (`F-033`), and immediate fix for live frontend RPC field mismatches (`F-027`). |
| **NEW: Epic 2.5** | **Native Desktop Walking Skeleton Gate (`G2.5`)** | **ADD (BLOCKS GATE 0)** | **Mandatory new gate (`F-034`):** Build and launch real Windows 11 Tauri 2 + `.NET 10` sidecar app executing `system.initialize` → `system.health` → `pick_folder` → SQLite WAL write → restart → verify persistence → graceful `system.shutdown` with zero orphan processes before Epics 3–6 proceed. |
| **Epic 3** | OS Credential Store, Consent Gate & SSRF Providers (`lines 88-111`) | **REVISE** | Include non-loopback `openai-compatible` in consent gate + queued-job consent re-check (`F-006`); enforce `ConnectCallback` socket-IP SSRF validation, IPv4-mapped IPv6, response caps, and redirect header stripping (`F-015`); add Windows CredMan native memory zeroing + 2,560-byte cap (`F-005`); add GitHub/GitLab PAT entry controls in `SettingsView.tsx` (`F-027`). |
| **Epic 4** | Commit-Anchored Intelligence, Tree-sitter, FTS5 & Worker (`lines 115-139`) | **REVISE** | Add Git config sandboxing (`-c core.fsmonitor=false ...`, `F-022`), async stdout/stderr pipe reading + Git worktree/submodule `.git` file support (`F-026`), Windows NTFS junction confinement (`F-018`), atomic `index_snapshots` staging/activation (`F-023`), repo rule trust tiers (`enabled = false` by default, `F-021`), FTS5 operator escaping (`F-010`), duplicate-job conflict deduplication `-32002` (`F-012`), sidecar-adjacent Tree-sitter DLL bundling (`F-032`), and phased grammar rollout (4A: TS/JS + C#; 4B: Go/Python/Rust). Realistic estimate: **8–11 engineering days**. |
| **Epic 5** | Evidence-Validated AI Review Engine & Remote GitHub/GitLab (`lines 143-161`) | **REVISE** | Add prompt injection defense delimiters & untrusted-data isolation (`F-021`); add finding supersession on re-review + hunk-scoped evidence verification (`F-024`); anchor GitHub/GitLab URL parser & URL-encode `owner`/`repo` (`F-029`); normalize Windows repo paths case-insensitively (`F-031`) and harden unified diff parser for binary/rename/no-newline hunks (`F-031`). |
| **Epic 6** | Frontend State Split, Lazy Demo Mode & Bundle Hygiene (`lines 165-183`) | **REVISE** | Add rule-approval UX for `repo_discovered_unapproved` rules (`F-021`); fix un-debounced keystroke RPC races, optimistic-update rollback, and Live/Demo mode-switch race (`F-030`); wire `aiError` / partial-failure banner (`F-027`); enable TypeScript `strict: true` progressively or enforce strict null checks on `src/services/` and `src/state/` (`F-032`). |
| **Epic 7** | Node Retirement, Test Pyramid & Windows Packaging (`lines 187-204`) | **REVISE** | Verify zero `%TEMP%` native DLL extraction in packaged MSI/NSIS builds (`F-032`); publish SHA-256 checksums and enforce Authenticode signing gate before external release (`F-032`); explicitly verify removal of `projects.createFixtureRepo` from production IPC and `server/` from runtime dependencies. |

---

## 3. Governance & Multi-Agent Ownership Critique (`AGENTS.md`)

`AGENTS.md` (`lines 1-62`) is concise and generally well-structured, with three necessary updates:

1. **Extend Finding Range (`AGENTS.md:60`):** Line 60 references `F-001..F-020`. Update to `F-001..F-034` so AGENT-02's 14 newly discovered findings are mandatory regression-test gates.
2. **Add Prompt Injection & Git Config Sandboxing to Non-Negotiable Invariants (`AGENTS.md:37-44`):** Section 3 currently lists 6 invariants. Add Invariant #7 (**Prompt Injection & Untrusted Repository Isolation — `F-021`**) and expand Invariant #5 to mandate **Git config sandboxing (`-c core.fsmonitor=false -c core.hooksPath=/dev/null -c diff.external= -c protocol.ext.allow=never`, `F-022`)** and **Windows NTFS junction confinement (`F-018`)**.
3. **Update `IUnitOfWork` Reference & Add Gate `G2.5` (`AGENTS.md:16, 27, 50`):** Replace `IUnitOfWork` with `ISqliteTransactionScope`, and update AGENT-02's review gates from `G1–G7` to `G1, G2, G2.5, G3–G7`.

---

## 4. Required Roadmap & Governance Corrections (Structured Register)

| Finding ID | Priority | Exact Evidence | Affected Component | Required Correction | Acceptance Criteria | Required Verification | Blocks Gate 0 |
| --- | --- | --- | --- | --- | --- | --- | --- |
| **F-034** | **P1 (High)** | `docs/development/REMEDIATION-ROADMAP.md:15-34, 196-200` | `REMEDIATION-ROADMAP.md`, `AGENTS.md` | Insert **Epic 2.5 — Native Desktop Walking Skeleton Gate (`G2.5`)** immediately after Epic 2 and before Epics 3–6, proving live Windows 11 Tauri 2 + `.NET 10` sidecar startup, `system.initialize`/`health`, native `pick_folder`, SQLite WAL persistence across restart, and graceful `system.shutdown`. | Real Windows 11 desktop executable boots, persists SQLite state across restart, and exits with zero orphan `.NET` processes before Feature Epics 3–6 start. | Recorded Windows 11 native smoke log + `G2.5` AGENT-02 sign-off. | **YES** |
| **F-021..F-028** | **P0/P1** | `docs/development/REMEDIATION-ROADMAP.md:38-183` | `REMEDIATION-ROADMAP.md`, `AGENTS.md` | Map every Gate-0-blocking finding (`F-021`, `F-022`, `F-023`, `F-024`, `F-025`, `F-027`, `F-028`) and escalated finding (`F-015`, `F-018`, `F-019`) to explicit stories, owners, acceptance criteria, and regression tests in Epics 1–6; update `AGENTS.md:60` to `F-001..F-034`. | 100% traceability from `F-001..F-034` to roadmap stories and review gates `G1–G7`. | Traceability matrix check during Gate 0 re-verification. | **YES** |
| **F-027** | **P1 (High)** | `src/state/AppContext.tsx:556-559, 671, 676, 864, 873-880`; `server/rpcHandler.ts:812`; `REMEDIATION-ROADMAP.md:105, 156` | `REMEDIATION-ROADMAP.md` (Epic 2/3/6), `BACKEND-PARITY-MATRIX.md` | Add explicit story in Epic 3 for GitHub/GitLab PAT management UI in `SettingsView.tsx` and explicit story in Epic 2/6 fixing live `AppContext.tsx` contract bugs (`totalSymbols`/`removedFiles`, `aiError`, `importLocalProject` params/stale closure). | Users can save/delete GitHub & GitLab PATs in Live Mode UI; index completion shows real symbol/file counts; AI errors display clearly to users. | Frontend contract tests + Vitest store tests + Playwright UI checks. | **YES** |
| **F-032** | **P2 (Medium)** | `docs/development/REMEDIATION-ROADMAP.md:119, 125-128, 197-203` | `REMEDIATION-ROADMAP.md` (Epic 1, 4, 7) | Split Epic 4 Tree-sitter rollout into Phase 4A (TS/JS + C#) and Phase 4B (Go/Python/Rust), revise Epic 4 estimate to 8–11 days, require committed `Cargo.lock`/`packages.lock.json` in Epic 1, and add sidecar-adjacent native DLL + checksum/Authenticode verification in Epic 7. | Phased grammar delivery de-risks Epic 4; Epic 7 verifies zero `%TEMP%` native DLL extraction and signed/checksummed installers. | Epic 4 & Epic 7 acceptance checklists + Windows 11 MSI/NSIS verification. | **YES** |
| **F-026 / F-029 / F-030 / F-031 / F-033** | **P1/P2** | `GitCliService.cs:12, 41-43`; `remoteGitService.ts:7-16, 47, 78`; `AppContext.tsx:399-456, 791-808, 959-998`; `rpcHandler.ts:518`; `src-tauri/src/lib.rs:177-182` | `REMEDIATION-ROADMAP.md` (Epics 2, 4, 5, 6) | Add explicit implementation tasks and unit tests for concurrent stdout/stderr reading & Git worktree support (`F-026`), anchored remote URL parsing (`F-029`), frontend race/rollback fixes (`F-030`), Windows path normalization & diff parser hardening (`F-031`), and non-blocking `pick_folder` (`F-033`). | All 5 defects have assigned stories and automated regression tests before cutover. | Unit and integration test pass per epic gate (`G2`, `G4`, `G5`, `G6`). | **NO (Track in Epics 2–6)** |

---

## 5. Summary Recommendation

Update `docs/development/REMEDIATION-ROADMAP.md` and `AGENTS.md` to insert **Epic 2.5 (`G2.5`)**, map all findings `F-001..F-034`, adjust Epic 4's Tree-sitter phasing, and enforce the new security invariants. Once updated and re-checked by AGENT-02 (and once a `.NET 10` + `Rust/Cargo` + `Tauri 2` + `Git`-initialized Windows workstation is available), Epic 1 may safely commence.
