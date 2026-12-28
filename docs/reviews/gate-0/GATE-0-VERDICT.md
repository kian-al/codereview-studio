# CodeReview Studio — Gate 0 Independent Verdict & Readiness Report

- **Reviewer:** AGENT-02 (Independent Principal Software Architect, Senior .NET Reviewer, Desktop Architecture Reviewer, AI Systems Reviewer & Security Auditor)
- **Review Date:** 2026-12-28
- **Subject:** Independent Verification of AGENT-01 Phase R0–R2 Deliverables (Audit, Architecture Recovery Design, ADRs, Remediation Roadmap & Governance)
- **Git Commit Binding:** **UNAVAILABLE** — `git status --short` exited `128` (`fatal: not a git repository`). Review evidence is bound to the exact workspace snapshot inspected on `2026-12-28` and cannot be bound to a Git commit SHA until repository initialization occurs in Epic 1.

---

## 1. Gate 0 Verdict: **CONDITIONAL PASS**

> **Important Qualification:** A `CONDITIONAL PASS` at Gate 0 approves the **target architectural direction** (`.NET 10` Lightweight Modular Monolith + Tauri 2 private stdio JSON-RPC 2.0 + commit-anchored SQLite/FTS5 + OS Credential Manager + backend-enforced consent) **subject to mandatory design and roadmap corrections listed in Section 4 before Epic 1 begins**.
>
> **This verdict does NOT mean the current codebase is secure, complete, verified, or production-ready.** The current repository remains an unverified dual-backend prototype with Critical/High security vulnerabilities (`F-003`–`F-008`, `F-015`, `F-021`, `F-022`), broken Tauri IPC, uncompiled `.NET`/Rust code in this environment, and zero native desktop verification.

### Rationale for `CONDITIONAL PASS` (Not `PASS`, Not `FAIL`)
- **Why not `FAIL`:** AGENT-01's Phase R0–R2 work is honest, thorough, and grounded in real source code. Independent cross-checking of all 20 findings (`F-001`–`F-020`) yielded **12 `CONFIRMED`, 8 `PARTIALLY CONFIRMED`, 0 `DISPROVEN`, and 0 `INSUFFICIENT EVIDENCE`**. The core target architecture (`HLD.md`, `ADR-0001`–`ADR-0005`) is sound and avoids unnecessary enterprise bloat.
- **Why not `PASS`:** Independent review uncovered **14 additional findings (`F-021`–`F-034`)**, including **1 Critical** unmitigated prompt-injection / untrusted-rule-poisoning vector (`F-021`), **7 High** security/integrity/IPC/migration defects (`F-022`–`F-028`), **3 severity escalations** (`F-015` HIGH→CRITICAL, `F-018` MEDIUM→HIGH, `F-019` MEDIUM→HIGH), and a major roadmap sequencing risk (`F-034` — delaying first native Tauri + `.NET 10` integration until Epic 7). Nine Gate-0-blocking design/roadmap corrections must be folded into AGENT-01's specifications before implementation starts.

---

## 2. Execution Environment Readiness for Epic 1: **NOT READY (BLOCKED)**

Even after AGENT-01 incorporates every Gate 0 design correction, **the current AI Studio container environment CANNOT execute Epic 1 or any subsequent native desktop epic**.

### Independent Non-Destructive Verification Executed by AGENT-02

| Command | Exit Code | Verified Output / Version | Status |
| --- | --- | --- | --- |
| `uname -a` | `0` | `Linux localhost 4.19.0-gvisor #1 SMP ... x86_64 GNU/Linux` | Headless Linux sandbox (not Windows 11) |
| `git --version` | `0` | `git version 2.34.1` | Installed |
| `git status --short` | `128` | `fatal: not a git repository (or any of the parent directories): .git` | **DEFECT** — No Git commit binding |
| `node -v` / `npm -v` | `0` | `v22.24.0` / `10.9.9` | Installed |
| `which dotnet` | `1` | Not installed | **BLOCKED** — Cannot build/test `.NET 10` |
| `which rustc` / `which cargo` | `1` | Not installed | **BLOCKED** — Cannot build/test Tauri Rust |
| `which tauri` | `1` | Not installed | **BLOCKED** — Cannot bundle/run Tauri 2 |
| `which makensis candle light wix` | `1` | None installed | **BLOCKED** — Cannot build NSIS/MSI installers |
| `npm run lint` (`tsc --noEmit`) | `0` | Clean (note: `tsconfig.json` lacks `"strict": true`, `F-032`) | **PASS** (non-strict TS) |
| `npm run build` (`vite build`) | `0` | `dist/assets/index-BGkihJS9.js` `801.25 kB` (gzip `201.83 kB`); Vite 8 `__dirname` warning (`vite.config.ts:22:40`) + chunk-size warning | **PASS WITH WARNINGS** |
| `npm test` (`tsx --test src/core/reviewLogic.test.ts server/e2e.test.ts`) | `0` | `8/8 pass, 0 fail` (`1250.36 ms`, Node 22 `node:sqlite` ExperimentalWarning) | **PASS** (legacy Node/FE tests only) |
| `bun audit` | `0` | `No vulnerabilities found (checked 258 packages)` | **PASS** |

### Hard Prerequisites to Unblock Epic 1 Execution
1. Move workspace to an authorized **Windows 11 x64** (or local dev + Windows CI) host with:
   - `.NET 10 LTS SDK` (`dotnet --version` `10.x`)
   - `Rust` + `Cargo` + `MSVC Build Tools` + `Tauri 2 CLI`
   - `Microsoft Edge WebView2 Runtime`
   - `NSIS` and `WiX Toolset` (for Epic 7 packaging)
2. Initialize a clean Git repository (`git init -b main`) with verified `.gitignore` so all Epic 1+ changes and AGENT-02 gates are bound to immutable commit SHAs.

---

## 3. Summary of Independent Audit Findings

| Category | Count | Details |
| --- | --- | --- |
| **AGENT-01 Findings (`F-001`–`F-020`)** | 20 | `12 CONFIRMED`, `8 PARTIALLY CONFIRMED`, `0 DISPROVEN`, `0 INSUFFICIENT EVIDENCE` |
| **Severity Escalations by AGENT-02** | 3 | `F-015` (**HIGH → CRITICAL**), `F-018` (**MEDIUM → HIGH**), `F-019` (**MEDIUM → HIGH**); `F-007` remains **HIGH** (elevates to **CRITICAL** combined with `F-021`) |
| **New Findings Discovered by AGENT-02 (`F-021`–`F-034`)** | 14 | **1 Critical** (`F-021`), **7 High** (`F-022`–`F-028`), **6 Medium** (`F-029`–`F-034`) |
| **ADR Verdicts (`ADR-0001`–`ADR-0005`)** | 5 | 1 `CONDITIONAL APPROVE` (`ADR-0001`), 4 `REVISE BEFORE EPIC 1` (`ADR-0002`–`ADR-0005`) |

---

## 4. Actionable Gate-0-Blocking Corrections for AGENT-01

AGENT-01 MUST update the Phase R2 specifications (`LLD.md`, `IPC-CONTRACT.md`, `BACKEND-PARITY-MATRIX.md`, `ADR-0001..0005`, `REMEDIATION-ROADMAP.md`, `AGENTS.md`) to resolve **every row below** and submit the revised documents for a quick AGENT-02 Gate 0 closure check before writing Epic 1 production code.

| Finding ID | Priority | Exact Evidence | Affected Component | Required Correction | Acceptance Criteria | Required Verification | Blocks Gate 0 |
| --- | --- | --- | --- | --- | --- | --- | --- |
| **F-021** | **P0 (Critical)** | `server/indexer.ts:163-173, 223-271`; `src/core/reviewLogic.ts:142-168`; `server/reviewOrchestrator.ts:216-243` | `ADR-0003`, `ADR-0004`, `LLD.md`, `AGENTS.md`, `REMEDIATION-ROADMAP.md` | Introduce rule/memory provenance & trust tiers (`user_authored`, `repo_discovered_unapproved`, `repo_discovered_approved`); default auto-discovered repo rules to `enabled = false` requiring explicit user approval; isolate untrusted diffs/code/PR text inside structured data delimiters in user prompts (never system prompts). | Untrusted `CLAUDE.md`/`README.md` injection strings never auto-enable or enter system prompts. | `PromptInjectionDefenseTests` + `RuleTrustTierTests` mapped in Epic 4/5/6. | **YES** |
| **F-015** *(Escalated)* | **P0 (Critical)** | `backend/.../ProviderGateway.cs:29-33`; `server/providerGateway.ts:39-145`; `docs/adr/ADR-0004:15` | `FINDINGS-REGISTER.md`, `SECURITY-AUDIT.md`, `ADR-0004`, `LLD.md` | Escalate `F-015` to **CRITICAL**. Mandate `SocketsHttpHandler.ConnectCallback` socket-IP inspection (blocking `169.254.0.0/16`, `0.0.0.0/8`, `100.64.0.0/10`, `fe80::/10`, `fc00::/7`, IPv4-mapped IPv6 normalized via `MapToIPv4()`) across ALL providers, `AllowAutoRedirect = false`, explicit redirect credential suppression, and bounded response byte caps. | DNS rebinding, hex/decimal/IPv4-mapped IPv6 metadata URLs, and 302 redirects fail closed with zero leaked `Authorization`/`x-api-key` headers. | `ConnectCallbackSsrfTests` + `RedirectCredentialLeakTests` in Epic 3. | **YES** |
| **F-022** | **P1 (High)** | `server/gitService.ts:57-65`; `backend/.../GitCliService.cs:24-50` | `ADR-0003`, `LLD.md`, `AGENTS.md`, `REMEDIATION-ROADMAP.md` | Mandate hardened Git CLI flags (`-c core.fsmonitor=false -c core.hooksPath=/dev/null -c diff.external= -c protocol.ext.allow=never --no-ext-diff --no-textconv`), `GIT_TERMINAL_PROMPT=0`, command timeouts, and startup `git.exe` health reporting. | Opening an untrusted repo containing malicious `.git/config` executes zero external commands/hooks and never hangs. | `GitConfigSandboxTests` against adversarial `.git/config` fixture in Epic 4. | **YES** |
| **F-023** | **P1 (High)** | `server/indexer.ts:342-390, 542-628`; `docs/adr/ADR-0003:13` | `ADR-0003`, `LLD.md`, `REMEDIATION-ROADMAP.md` | Add `index_snapshots` staging and single-transaction active-snapshot pointer activation (`BEGIN IMMEDIATE`) so mid-run cancellation or crash never exposes half-indexed/mixed-commit memory. | Mid-run cancel/crash leaves prior committed snapshot 100% consistent and queryable. | `AtomicIndexSnapshotTests` in Epic 4. | **YES** |
| **F-024** | **P1 (High)** | `server/reviewOrchestrator.ts:47-60, 369-405`; `docs/adr/ADR-0003:15` | `ADR-0003`, `LLD.md`, `REMEDIATION-ROADMAP.md` | Mandate superseding prior-commit findings on re-review of the same PR/branch and scoping AI finding evidence to reviewed diff hunks (or explicitly bounded context lines) rather than matching any 4 chars anywhere in the file. | Fixed issues transition to `superseded` on re-review; arbitrary 4-char file-wide matches fail validation. | `FindingSupersessionTests` + `HunkScopedEvidenceTests` in Epic 5. | **YES** |
| **F-025** | **P1 (High)** | `server/db.ts:37`; `backend/.../SqliteStore.cs:32`; `docs/architecture/LLD.md` | `ADR-0001`, `LLD.md`, `REMEDIATION-ROADMAP.md` | Resolve SQLite migration version `1` collision across Node, old C#, and canonical `.NET 10` schemas via schema-fingerprint detection, mandatory `.sqlite.bak` pre-migration backup, SHA-256 migration checksums, and safe versioned upgrade (`002`/`003` or `codereview-v2.sqlite`). | `.NET 10` upgrades legacy Node/old-C# DBs cleanly without skipping canonical tables or corrupting existing data. | `SqliteLegacyUpgradeTests` in Epic 1. | **YES** |
| **F-027** | **P1 (High)** | `src/state/AppContext.tsx:556-559, 671, 676, 864, 873-880`; `server/indexer.ts:638`; `server/rpcHandler.ts:812` | `BACKEND-PARITY-MATRIX.md`, `IPC-CONTRACT.md`, `REMEDIATION-ROADMAP.md` | Document and schedule fixes for verified live RPC mismatches (`totalSymbols`/`removedFiles` vs `symbolsCount`/`deletedFiles`, unpopulated `res.aiError`, `importLocalProject` params/stale closure) and add GitHub/GitLab PAT management UI in `SettingsView.tsx`. | Live UI displays real index stats and AI failure alerts; users can store/delete GitHub/GitLab PATs in Live Mode. | Frontend/backend contract tests + Settings UI verification in Epics 2/3/6. | **YES** |
| **F-028** | **P1 (High)** | `backend/.../Program.cs:29-35`; `docs/architecture/IPC-CONTRACT.md`; `docs/adr/ADR-0002` | `ADR-0002`, `IPC-CONTRACT.md`, `LLD.md`, `REMEDIATION-ROADMAP.md` | Add `system.initialize` handshake, mandatory bounded concurrent request dispatch in `.NET 10` stdin loop, bounded NDJSON line reader + `MaxDepth = 32`, slim `workspace.bootstrap`, and on-demand `jobs.get` / `prs.getDiff` / `intelligence.getProjectGraph`. | Concurrent slow RPC does not stall `system.health`/`jobs.cancel`; malformed oversized frames return `-32600` without OOM; bootstrap stays `< 2 MiB`. | `StdioConcurrencyTests`, `FrameLimitTests`, golden TS/Rust/C# contract tests in Epic 2. | **YES** |
| **F-018 / F-019** *(Escalated)* | **P1 (High)** | `server/gitService.ts:177-204`; `server/indexer.ts:342-390`; `docs/audit/FINDINGS-REGISTER.md` | `FINDINGS-REGISTER.md`, `ADR-0003`, `LLD.md` | Escalate both `F-018` and `F-019` to **HIGH**. Specify Windows NTFS directory-junction confinement (`GetFinalPathNameByHandleW` / full reparse-point chain + case-insensitive root prefix check) for working-tree overlays, and enforce FTS5 operator escaping (`F-010`). | NTFS junctions escaping repo root are rejected on Windows; `indexed_files` writes occur strictly inside atomic snapshot transactions. | `WindowsJunctionEscapeTests` + `AtomicIndexSnapshotTests` in Epic 4. | **YES** |
| **F-006 / F-005** *(Hardening)* | **P1 (High)** | `docs/adr/ADR-0004:12-15, 19`; `server/providerGateway.ts`; `server/reviewOrchestrator.ts` | `ADR-0004`, `LLD.md`, `REMEDIATION-ROADMAP.md` | Require consent for non-loopback `openai-compatible` endpoints; re-verify consent inside job worker immediately before outbound HTTP; zero unmanaged Windows CredMan buffers (`CredFree` + `ZeroMemory`) & validate 2,560-byte blob limit; set `PRAGMA secure_delete = ON`. | Remote `openai-compatible` blocked without consent; revoking consent halts queued jobs; zero sensitive heap/free-page residue. | `QueuedConsentRevocationTests` + `WindowsCredManSecurityTests` in Epic 3. | **YES** |
| **F-032** | **P2 (Medium)** | `docs/adr/ADR-0001:18`; `docs/adr/ADR-0005:12, 19`; `tsconfig.json` | `ADR-0001`, `ADR-0005`, `REMEDIATION-ROADMAP.md` | Bundle native Tree-sitter DLLs adjacent to the sidecar via Tauri `resources` (forbid `%TEMP%` `SelfExtract`); phase grammars (4A TS/JS + C#, 4B Go/Python/Rust); commit `Cargo.lock` & `packages.lock.json`; specify v1 signing/SHA-256 checksum & no-silent-auto-update policy. | Packaged MSI/NSIS loads grammars from install directory with zero `%TEMP%` extraction and deterministic dependency locks. | Windows packaging DLL-path verification in Epic 7. | **YES** |
| **F-034** | **P1 (High)** | `docs/development/REMEDIATION-ROADMAP.md:15-34, 196-200` | `REMEDIATION-ROADMAP.md`, `AGENTS.md` | Insert **Epic 2.5 — Native Desktop Walking Skeleton Gate (`G2.5`)** immediately after Epic 2 and before Epics 3–6. | Verified Windows 11 Tauri 2 + `.NET 10` sidecar startup, IPC, `pick_folder`, SQLite persistence across restart, and clean shutdown before Feature Epics 3–6. | Windows 11 native smoke log + AGENT-02 `G2.5` sign-off. | **YES** |

---

## 5. Non-Blocking Corrections (Track in Epics 1–6)

These defects do **not** block Gate 0 sign-off once logged in the roadmap, but MUST be resolved during their assigned epics before respective gates (`G1`–`G6`):

| Finding ID | Priority | Exact Evidence | Affected Component | Required Correction | Acceptance Criteria | Required Verification | Blocks Gate 0 |
| --- | --- | --- | --- | --- | --- | --- | --- |
| **F-026** | **P1 (High)** | `backend/.../GitCliService.cs:12, 41-43` | Epic 4 (`GitCliAdapter`) | Read `StandardOutput` and `StandardError` concurrently (`Task.WhenAll`) to prevent OS pipe deadlock; detect Git repos via `git rev-parse --git-dir` (supports worktrees/submodules where `.git` is a file). | Large diffs/stderr never deadlock; Git worktrees and submodules import cleanly. | `GitPipeConcurrencyTests` + `GitWorktreeTests`. | **NO** |
| **F-029** | **P2 (Medium)** | `server/remoteGitService.ts:7-16, 47, 78` | Epic 5 (`GitHubRestAdapter`, `GitLabRestAdapter`) | Parse remote repository URLs using strict `Uri` host validation (no unanchored regex) and `Uri.EscapeDataString` on all path segments. | Spoofed URLs (`https://evil.com/github.com/a/b`) and path-traversal segments are rejected. | `RemoteUrlParserSecurityTests`. | **NO** |
| **F-030** | **P2 (Medium)** | `src/state/AppContext.tsx:399-456, 625-652, 791-808, 959-998, 1032-1042` | Epic 6 (Frontend Stores) | Debounce/sequence settings writes, roll back optimistic mutations on RPC failure, and cancel/ignore in-flight RPCs across Live/Demo mode switches via request epoch tokens. | Rapid typing, RPC errors, and Live↔Demo toggles leave UI state consistent with backend truth. | Vitest store concurrency & rollback tests. | **NO** |
| **F-031** | **P2 (Medium)** | `server/rpcHandler.ts:518`; `server/gitService.ts:322-360` | Epic 4/5 (`ProjectIdentity`, `UnifiedDiffParser`) | Normalize Windows filesystem paths (`Path.GetFullPath` + case-insensitive canonical comparison on Windows) to prevent duplicate project IDs; handle binary diffs, pure renames, and `\ No newline at end of file` markers in diff parser. | Importing `C:\Repo` and `c:\repo\` resolves to one project; binary/rename diffs parse without bogus hunks. | `WindowsPathNormalizationTests` + `UnifiedDiffEdgeCaseTests`. | **NO** |
| **F-033** | **P2 (Medium)** | `src-tauri/src/lib.rs:177-182` | Epic 2 (`src-tauri`) | Offload `blocking_pick_folder()` off Tokio async worker thread (`spawn_blocking` / callback channel). | Open folder dialog does not block background IPC events or health pings. | Rust async concurrency test. | **NO** |
| **IUnitOfWork Simplification** | **P2 (Medium)** | `docs/adr/ADR-0001:13`; `docs/architecture/LLD.md`; `AGENTS.md:16, 50` | Epic 1 (`ReviewStudio.Infrastructure`) | Replace ambient `IUnitOfWork` with explicit scoped `ISqliteTransactionScope.ExecuteAsync(...)` delegate. | Zero shared mutable SQLite connections across async RPC handlers. | `SqliteConcurrencyTests`. | **NO** |
| **F-012 Deduplication** | **P2 (Medium)** | `docs/adr/ADR-0005:13` | Epic 4 (`HostedJobWorker`) | Deduplicate concurrent active jobs per `(projectId, jobType, targetRef)` returning `-32002 CONFLICT` + `existingJobId`. | Double-clicking Index or Review never launches competing jobs on the same project. | `DuplicateJobConflictTests`. | **NO** |

---

## 6. Complete Gate 0 Deliverable Suite (Created by AGENT-02)

1. `docs/reviews/gate-0/INDEPENDENT-ARCHITECTURE-REVIEW.md`
2. `docs/reviews/gate-0/INDEPENDENT-SECURITY-REVIEW.md`
3. `docs/reviews/gate-0/FINDINGS-VALIDATION-MATRIX.md`
4. `docs/reviews/gate-0/ADDITIONAL-FINDINGS.md`
5. `docs/reviews/gate-0/ADR-REVIEW.md`
6. `docs/reviews/gate-0/ROADMAP-REVIEW.md`
7. `docs/reviews/gate-0/GATE-0-VERDICT.md`

---

## 7. Next Action Required

- **Stop & Hand Back to AGENT-01:** AGENT-02 has made **zero edits** to production source code or AGENT-01's documents.
- **AGENT-01's Immediate Tasks to Clear Gate 0:**
  1. Apply all **12 `Blocks Gate 0 = YES` corrections** in Section 4 to `docs/audit/FINDINGS-REGISTER.md`, `docs/architecture/{LLD.md,IPC-CONTRACT.md,BACKEND-PARITY-MATRIX.md}`, `docs/adr/ADR-0001..0005`, `docs/development/REMEDIATION-ROADMAP.md`, and `AGENTS.md`.
  2. Request a focused AGENT-02 Gate 0 delta verification.
  3. Provision an authorized Windows 11 / `.NET 10` + `Rust/Cargo` + `Tauri 2` + `Git`-initialized workstation before initiating **Epic 1**.
