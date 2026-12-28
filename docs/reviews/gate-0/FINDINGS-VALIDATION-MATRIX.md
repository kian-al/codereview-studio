# Gate 0 — Independent Validation Matrix (F-001 through F-020)

**Reviewer:** AGENT-02 (Independent Principal Software Architect & Security Auditor)  
**Review Date:** 2026-12-28  
**Git Commit Binding:** **UNAVAILABLE** — Workspace root `/app/applet` has no `.git` directory (`git status` exited `128`). Review evidence is bound to observed file paths, line ranges, and workspace state as of 2026-12-28.  
**Verification Method:** Direct source-code cross-checking of every file and line citation in `docs/audit/FINDINGS-REGISTER.md` plus independent build/lint/test/audit execution.

---

## 1. Validation Summary

| Verdict | Count | Finding IDs |
| --- | ---: | --- |
| **CONFIRMED** | 12 | F-001, F-002, F-003, F-004, F-005, F-006, F-009, F-010, F-012, F-013, F-014, F-016 |
| **PARTIALLY CONFIRMED** | 8 | F-007, F-008, F-011, F-015, F-017, F-018, F-019, F-020 *(valid core defects, but AGENT-01 under-rated severity, missed related root causes, or proposed incomplete remediation)* |
| **DISPROVEN** | 0 | None |
| **INSUFFICIENT EVIDENCE** | 0 | None |

### Severity Reassessment Summary (Explicitly Requested Re-Evaluations)

| Finding | AGENT-01 Severity | AGENT-02 Reassessed Severity | Rationale |
| --- | --- | --- | --- |
| **F-007** (Trusted memory contamination) | HIGH | **HIGH** *(escalates to CRITICAL when chained with prompt injection `F-021`)* | Verified that uncommitted/untracked files overwrite committed `HEAD` memory. Standalone integrity severity is HIGH; combined with untrusted rule/comment prompt injection (`F-021`), it becomes a CRITICAL review-bypass vector. |
| **F-008** (Evidence validation & empty evidence) | HIGH | **HIGH** *(with additional defect `F-024`: stale findings never superseded)* | Mutable working-tree reads + empty-evidence bypass undermine core review trustworthiness. Also lacks changed-hunk scoping and finding supersession across commits. |
| **F-015** (SSRF & redirect handling) | HIGH | **CRITICAL** *(elevated from HIGH)* | C# `ProviderGateway.cs:29-33` skips ALL host checks on `ollama`/`openai-compatible`, Node/C# follow 3xx redirects by default, AND outbound requests attach `Authorization: Bearer <apiKey>` / `x-api-key` — allowing SSRF + credential exfiltration via redirect and internal network probing, especially when paired with `F-004`. |
| **F-018** (Symlink escape & branch validation) | MEDIUM | **HIGH** *(elevated from MEDIUM)* | Arbitrary local file disclosure + cloud exfiltration: a malicious repo symlink (or Windows NTFS junction / directory symlink) pointing to `~/.ssh/id_rsa`, `~/.aws/credentials`, or `.env` passes lexical `resolveSafeRepoFile`, gets indexed into SQLite, and is transmitted to external AI providers. That is a HIGH confidentiality vulnerability, not Medium. |
| **F-019** (Destructive indexing & unstable IDs) | MEDIUM | **HIGH** *(elevated from MEDIUM)* | `server/indexer.ts:342-390` mutates `indexed_files` OUTSIDE the SQLite transaction opened at line 542 (mid-run failure causes silent DB split/corruption), and `Date.now()` PKs (`reviewOrchestrator.ts:351,438,486`) cause `UNIQUE constraint failed` aborts under rapid/concurrent execution. Data integrity & crash-consistency defect = HIGH. |

---

## 2. Finding-by-Finding Independent Verification

### F-001 — Duplicate Node.js & .NET 10 Backends with Incompatible SQLite v1 Schemas
- **Verdict:** `CONFIRMED`
- **Verified Evidence:** `server/db.ts:36-267` defines migration v1 (`initial_core_schema`) with 16 tables; `backend/CodeReviewStudio.Backend/Storage/SqliteStore.cs:32-145` defines migration v1 (`initial_core_schema`) with 7 tables omitting 9 tables and multiple columns (`available_branches_json`, `symbols_json`, `imports_json`, `end_line_number`, `evidence_verified`, `result_json`).
- **Severity Assessment:** `CRITICAL` — Appropriate.
- **Root Cause & Remediation Critique:** Root cause accurate. **Remediation Gap Found (`F-025`):** AGENT-01's `LLD.md` reuses migration version `1` (`001_canonical_core_schema.sql`), which will be silently skipped if `.NET 10` opens an existing SQLite DB previously created by Node (`schema_migrations` already contains `version = 1`)! Must introduce DB schema upgrade detection or fresh migration numbering (`v2`) + automatic `.sqlite.bak` backup.
- **Tests & Acceptance Criteria:** Sufficient only after adding an explicit legacy-Node-DB upgrade/isolation test (`F-025`).

### F-002 — Incomplete .NET 10 RPC Surface
- **Verdict:** `CONFIRMED`
- **Verified Evidence:** `backend/CodeReviewStudio.Backend/Protocol/JsonRpcRouter.cs:53-68` routes exactly 6 methods (`system.health`, `projects.list`, `projects.importLocal`, `git.inspect`, `providers.testConnection`, `jobs.list`) vs 23 methods in `server/rpcHandler.ts:117-217`. Missing `workspace.bootstrap` prevents frontend startup.
- **Severity Assessment:** `CRITICAL` — Appropriate.
- **Root Cause & Remediation Critique:** Accurate. Parity matrix also needs `jobs.get` and `system.initialize` (`F-028`) and must address the unreachable GitHub/GitLab PAT UI (`F-027`).
- **Tests & Acceptance Criteria:** Sufficient when paired with golden stdio contract tests and an early native vertical slice (`F-034`).

### F-003 — React / Tauri Rust / C# IPC Contract Mismatches
- **Verdict:** `CONFIRMED`
- **Verified Evidence:** Independently verified all 4 defects:
  1. `src/services/rpcClient.ts:32-35` passes `{ method, paramsJson: JSON.stringify(params) }` while `src-tauri/src/lib.rs:94-98` binds `params: Option<Value>`.
  2. `src/services/rpcClient.ts:36-40` calls `JSON.parse(raw)` expecting `{ result, error }` while `src-tauri/src/lib.rs:145` returns unwrapped `Value`.
  3. `src/state/AppContext.tsx:1084-1087` sends `{ providerId }` while `backend/.../JsonRpcRouter.cs:110-115` expects `{ providerId, endpointUrl, apiKey }`.
  4. `src-tauri/src/lib.rs:36-40, 109-133` omits response `id` matching and holds one `Mutex` across write + read.
- **Severity Assessment:** `CRITICAL` — Appropriate (100% guaranteed runtime crash in Tauri).
- **Remediation Risks:** Moving `projects.reindex` and `reviews.run` from synchronous return values to async `{ jobId, status: "queued" }` (`IPC-CONTRACT.md` §5) introduces a breaking frontend contract transition that must be explicitly coordinated with `AppContext` (`F-028`).
- **Tests & Acceptance Criteria:** Must add cross-language golden JSON fixture tests + oversized frame rejection tests.

### F-004 — Unauthenticated Express JSON-RPC Exposure on `0.0.0.0`
- **Verdict:** `CONFIRMED`
- **Verified Evidence:** `server.ts:29-33, 50-54` binds `app.listen(PORT, '0.0.0.0')` with zero auth token, zero `Origin`/`Host` checks, and `5mb` JSON body limit on `POST /api/rpc`.
- **Severity Assessment:** `CRITICAL` — Appropriate.
- **Root Cause & Remediation Critique:** Accurate. Removing Express completely from production desktop builds and hardening transitional dev server to `127.0.0.1` + `Host`/`Origin` + random per-boot token addresses the root cause.
- **Tests & Acceptance Criteria:** Sufficient.

### F-005 — Insecure & Duplicated Credential Storage
- **Verdict:** `CONFIRMED`
- **Verified Evidence:** `server/vault.ts:28-39` writes plaintext hex `.vault.key` beside `codereview.sqlite` (`mode: 0o600` ineffective on Windows NTFS); `src-tauri/src/lib.rs:148-175` defines unused `store_secret`/`has_secret`/`delete_secret`; `backend/.../JsonRpcRouter.cs:114` accepts plaintext `apiKey` in RPC params.
- **Severity Assessment:** `CRITICAL` — Appropriate.
- **Remediation Risks:** Native Windows `CredWriteW` P/Invoke has a `CRED_MAX_CREDENTIAL_BLOB_SIZE` limit (2,560 bytes on Windows) and requires careful UTF-16LE marshaling + zeroing unmanaged buffers (`CryptographicOperations.ZeroMemory` / `Marshal.ZeroFreeGlobalAllocUnicode`) to avoid heap leakage. Must also document safe migration/disposal of legacy `.vault.key` and `encrypted_secrets`.
- **Tests & Acceptance Criteria:** Sufficient once Windows CredMan marshaling, max-size boundary, and memory-zeroing unit tests are added.

### F-006 — Missing Backend-Enforced Source Transmission Consent & Unenforced Privacy Controls
- **Verdict:** `CONFIRMED`
- **Verified Evidence:** `server/reviewOrchestrator.ts:119-134, 220-270` never checks any consent record before calling `invokeProviderReview`; `zeroDataRetentionHeader` (`server/db.ts:396`, `SettingsView.tsx:547`) is never referenced anywhere in `server/`; `localOnlyMemory` (`server/db.ts:397`, `SettingsView.tsx:552`) is ignored at `reviewOrchestrator.ts:220-242` where `## Project Memory` is unconditionally sent; `tokenBudget` and `maxConcurrency` are never enforced.
- **Severity Assessment:** `CRITICAL` — Appropriate.
- **Remediation Risks:** Must clarify consent revocation semantics (what happens to in-flight queued jobs if consent is revoked mid-queue: re-check `SourceTransmissionPolicy` at execution start, not only at enqueue time!) and clarify that `openai-compatible` endpoints pointed at non-loopback hosts MUST also require cloud transmission consent!
- **Tests & Acceptance Criteria:** Add negative test for non-loopback `openai-compatible` host without consent + consent revocation while job is queued.

### F-007 — Working-Tree Contamination of Trusted Project Memory
- **Verdict:** `PARTIALLY CONFIRMED`
- **Verified Evidence:** `server/gitService.ts:179-180` lists both tracked and untracked files (`git ls-files --others --exclude-standard`); `server/indexer.ts:354` reads live working tree via `fs.readFileSync`; `server/indexer.ts:286, 597` stamps `last_indexed_commit = HEAD`.
- **Severity Reassessment:** Confirmed `HIGH` standalone; **escalates to `CRITICAL` when paired with untrusted repository prompt injection/memory poisoning (`F-021`)**.
- **Remediation Critique:** Reading committed trees via `git ls-tree -r` + `git cat-file --batch` is the right foundation, **but** AGENT-01 missed: (1) `discoverProjectRulesFromDisk` (`server/indexer.ts:188-275`) ALSO reads mutable working-tree files (`fs.readFileSync`, line 196), not committed blobs; (2) committed trees STILL require untrusted-content isolation (`F-021`) and atomic snapshot activation (`F-023`).
- **Tests & Acceptance Criteria:** Must add rule-discovery working-tree isolation test and unborn-branch (`no commits yet`) edge-case test.

### F-008 — Evidence Validation Against Mutable Working-Tree Files & Empty-Evidence Bypass
- **Verdict:** `PARTIALLY CONFIRMED`
- **Verified Evidence:** `server/reviewOrchestrator.ts:47` calls `readRepoFileLines(repoRoot, candidate.filePath)` on mutable disk; lines `60` and `80` evaluate `if (!evidenceNeedle || ...)` auto-passing blank evidence.
- **Severity Reassessment:** `HIGH` (borderline `CRITICAL` for review correctness).
- **Missed Aspects (`F-024`):** AGENT-01 missed that: (1) when `diskLines` exists, `validateFindingAgainstSource` validates against ANY line in the file—even unchanged lines outside the diff or lines deleted in a PR; (2) `executeReviewPipeline` (`reviewOrchestrator.ts:369-405`) never marks previous `'open'` findings from older commits as resolved/superseded on re-review; (3) `evidenceNeedle` truncates to 48 chars (`line 53`), allowing trivial common tokens like `return true;` or `{` to match arbitrary nearby lines within ±3!
- **Tests & Acceptance Criteria:** Strengthen validator criteria to require non-trivial evidence token match AND hunk-proximity verification AND old-finding supersession test.

### F-009 — Oversized God Modules (`rpcHandler.ts` & `AppContext.tsx`)
- **Verdict:** `CONFIRMED`
- **Verified Evidence:** Verified exact line counts: `server/rpcHandler.ts` = 1,069 lines; `src/state/AppContext.tsx` = 1,245 lines with unmemoized `value` object (`lines 1167-1237`) and 60+ properties.
- **Severity Assessment:** `HIGH` — Appropriate.
- **Remediation Critique:** Vertical slices in `ReviewStudio.Application` and 5 split frontend stores are sound. Also add debouncing + rollback + race guards when splitting `AppContext` (`F-030`).
- **Tests & Acceptance Criteria:** Sufficient.

### F-010 — Arbitrary Context Retrieval & Missing SQLite FTS5
- **Verdict:** `CONFIRMED`
- **Verified Evidence:** `server/reviewOrchestrator.ts:171-185` executes `SELECT * FROM knowledge_items WHERE project_id = ? LIMIT 30` with no `WHERE`/`ORDER BY`, then `.slice(0, 12)` (`line 221`); `server/db.ts` and `SqliteStore.cs` contain zero FTS5 tables.
- **Severity Assessment:** `HIGH` — Appropriate.
- **Remediation Critique:** Hybrid FTS5 BM25 + 1–2 hop dependency graph + token budget is the right MVP design (no vector DB needed). Must ensure FTS5 query input sanitization (escape FTS5 syntax operators `AND`/`OR`/`NOT`/`NEAR`/`"`/`*`/`^`/`:` from code identifiers to prevent SQLite FTS5 syntax exceptions!).
- **Tests & Acceptance Criteria:** Add fuzz/special-character FTS5 identifier sanitization test (`C++`, `foo:bar`, `OR`, `NOT`, `"quoted"`).

### F-011 — Regex-Based Code Intelligence & Unchanged-File Re-Parsing
- **Verdict:** `PARTIALLY CONFIRMED`
- **Verified Evidence:** `server/indexer.ts:108-186` uses single-line regexes; `indexer.ts:369` re-runs `parseSourceContent(relPath, content).invariants` on every unchanged file.
- **Severity Assessment:** `HIGH` — Appropriate.
- **Remediation Risk (`F-032`):** AGENT-01 assumes native Tree-sitter bindings for 5 languages inside `<PublishSingleFile>true</PublishSingleFile>` `.NET 10` is straightforward. In practice, native C grammar DLLs conflict with single-file self-extract (AV false positives, `%TEMP%` extraction) and increase Epic 4 risk. Must specify Tauri sidecar-adjacent native DLL bundling + phased rollout (Tier-1 TS/JS + C# first, then Go/Python/Rust) with graceful fallback.
- **Tests & Acceptance Criteria:** Add packaging verification test confirming native Tree-sitter libraries load cleanly in published `win-x64` output.

### F-012 — Incomplete Background Job Execution & Zero Crash Recovery
- **Verdict:** `CONFIRMED`
- **Verified Evidence:** `server/indexer.ts:291-651` and `server/reviewOrchestrator.ts:143-514` run synchronously inside RPC handlers; neither `server/db.ts` nor `SqliteStore.cs` sweeps orphaned `'running'` jobs on boot; zero cancellation exists.
- **Severity Assessment:** `HIGH` — Appropriate.
- **Remediation Critique:** `HostedJobWorker` + `Channel<Guid>` + startup `Running → Interrupted` transition is solid. Must also enforce single-active-job-per-project (`index`) / per-PR (`review`) deduplication (`-32002 CONFLICT`) and expose `jobs.get` (`F-028`).
- **Tests & Acceptance Criteria:** Add concurrent duplicate-enqueue conflict test.

### F-013 — Unverified & Misconfigured Tauri 2 Native Desktop Packaging & Lifecycle
- **Verdict:** `CONFIRMED`
- **Verified Evidence:** Verified `src-tauri/capabilities/` and `src-tauri/icons/` are absent (`list_dir /src-tauri`); `src-tauri/src/lib.rs:56-62` uses relative `"binaries/codereview-backend.exe"` and unconditional `CODEREVIEW_BACKEND_BIN` env override; `src-tauri/tauri.conf.json:13,27` sets `withGlobalTauri: true` and external Google Fonts + `http://localhost:*` CSP; `lib.rs:241` calls abrupt `start_kill()`; `CodeReviewStudio.Backend.csproj:14` pins `Microsoft.Data.Sqlite 9.0.4` on `net10.0`.
- **Severity Assessment:** `HIGH` — Appropriate.
- **Additional Defect Found (`F-033`):** `src-tauri/src/lib.rs:178-182` calls `blocking_pick_folder()` directly inside an `async fn` Tauri command.
- **Tests & Acceptance Criteria:** Sufficient once Windows install/launch/restart/uninstall smoke tests are executed on Windows 11.

### F-014 — Hardcoded Provider Configuration, AI Studio Identity Leakage & Broken Gemini UI Guard
- **Verdict:** `CONFIRMED`
- **Verified Evidence:** `server/db.ts:302-368` hardcodes model lists and endpoints; `server/providerGateway.ts:80-94, 187-195` uses `process.env.GEMINI_API_KEY` and sends `User-Agent: 'aistudio-build'`; `src/features/settings/SettingsView.tsx:247-270` hides Gemini status inside `{selectedProvider.requiresKey && ...}` while `server/db.ts:314` sets `requiresKey: 0`.
- **Severity Assessment:** `HIGH` — Appropriate.
- **Remediation Critique:** Sound. Also ensure custom model ID input is supported in Settings UI and Gemini uses standard REST `generativelanguage.googleapis.com` with user-supplied `x-goog-api-key` in `.NET 10` (removing Node `@google/genai` dependency on cutover).
- **Tests & Acceptance Criteria:** Sufficient.

### F-015 — SSRF Bypass Gaps & Missing HTTP Timeouts
- **Verdict:** `PARTIALLY CONFIRMED` *(Severity Escalated to CRITICAL)*
- **Verified Evidence:** `backend/.../ProviderGateway.cs:29-33` skips ALL host checks when `providerId is "ollama" or "openai-compatible"` and attaches `Authorization: Bearer <apiKey>` (`line 49`); `server/providerGateway.ts:47-70` blocks only 2 literal hostnames, follows 3xx redirects by default, and `invokeProviderReview` (`lines 253, 286, 319`) + `remoteGitService.ts` (`60, 77, 149, 167`) have zero request timeouts; `server/rpcHandler.ts:1015-1019` saves unvalidated `endpointUrl`.
- **Severity Reassessment:** **Escalate from `HIGH` to `CRITICAL`.** Allowing arbitrary URLs + automatic 3xx redirect following while attaching user-supplied API keys enables both SSRF to cloud metadata / internal services AND silent API key exfiltration to attacker-controlled redirect targets.
- **Remediation Critique:** `SocketsHttpHandler` with `AllowAutoRedirect = false` + `ConnectCallback` IP validation is the right `.NET 10` defense. Must explicitly specify: (1) validate `IPAddress.IsIPv4MappedToIPv6` via `MapToIPv4()` before CIDR checks; (2) enforce HTTPS for all non-loopback cloud/remote endpoints; (3) block `0.0.0.0/8`, `169.254.0.0/16`, `fe80::/10`, `fc00::/7`, multicast, and non-loopback RFC1918 unless user explicitly opts into a custom LAN/self-hosted gateway; (4) cap response body size (e.g., 5 MiB) to prevent memory exhaustion from hostile endpoints.
- **Tests & Acceptance Criteria:** Add tests for IPv4-mapped IPv6 (`::ffff:169.254.169.254`), DNS rebinding to metadata IP, 302 redirect with auth header suppression, and oversized streaming response abort.

### F-016 — Insufficient Security, Architecture, Contract, .NET, and Rust Test Coverage
- **Verdict:** `CONFIRMED`
- **Verified Evidence:** Independently ran `npm test` (8/8 pass, all Node/TS). Confirmed zero `.NET` test projects, zero Rust tests, zero `NetArchTest` checks, zero contract tests. Confirmed `server/e2e.test.ts:363` uses `removedFiles` while `server/indexer.ts:42` returns `deletedFiles`.
- **Severity Assessment:** `HIGH` — Appropriate.
- **Tests & Acceptance Criteria:** Sufficient.

### F-017 — 801 kB Unsplit Frontend Bundle, Bundled Mock Data, Production Fixture RPC & Vite 8 Warning
- **Verdict:** `PARTIALLY CONFIRMED`
- **Verified Evidence:** Independently ran `npm run build`: confirmed `dist/assets/index-BGkihJS9.js 801.25 kB | gzip: 201.83 kB` and Vite 8.4.6 `__dirname` warning at `vite.config.ts:22:40`. Confirmed `src/state/AppContext.tsx:2-22` statically imports `mockData.ts` (1,445 LOC), `src/App.tsx:14-22` eagerly imports all 9 views, and `server/rpcHandler.ts:133, 595-737` exposes `projects.createFixtureRepo` in production RPC.
- **Missed Aspect:** `index.html:18-23` ALSO loads external Google Fonts (`fonts.googleapis.com` / `fonts.gstatic.com`) on every desktop launch, conflicting with offline/local-first desktop execution and tight CSP (`F-013`).
- **Severity Assessment:** `MEDIUM` — Appropriate.
- **Tests & Acceptance Criteria:** Add offline-mode check asserting zero external font/CDN network requests on desktop boot.

### F-018 — Symlink Escape, Unvalidated Branch Update & Missing Workspace Git Repo
- **Verdict:** `PARTIALLY CONFIRMED` *(Severity Escalated to HIGH)*
- **Verified Evidence:** `server/gitService.ts:40-47` uses lexical `path.resolve` without `fs.realpathSync`; `server/rpcHandler.ts:885-888` writes `branch` without `assertSafeGitRef`; `git status` at workspace root exited `128`.
- **Severity Reassessment:** **Escalate from `MEDIUM` to `HIGH`.** In a tool that reads repository files and sends context to external AI APIs, a symlink or **Windows NTFS junction / directory symlink** inside a cloned repo pointing outside the repository root causes **arbitrary local file disclosure and potential cloud exfiltration** of SSH keys, `.env` files, or credentials.
- **Remediation Critique:** AGENT-01's mention of `FileInfo.ResolveLinkTarget(returnFinalTarget: true)` only checks the final file—on Windows, an **intermediate directory** can be an NTFS Junction (`mklink /J src\leak C:\Users\victim\.ssh`) while the leaf file itself is NOT a symlink! In `.NET 10` on Windows, you MUST verify reparse points on every path segment OR resolve the canonical path via Win32 `GetFinalPathNameByHandleW` / `Path.GetFullPath` + per-segment `LinkTarget` walk AND confirm canonical prefix containment (case-insensitive on Windows!). Reading baseline blobs from `git cat-file` naturally avoids filesystem symlink dereference, so the canonical walk is strictly required for any working-tree diff overlay.
- **Tests & Acceptance Criteria:** Add Windows-aware symlink AND directory-junction escape regression tests.

### F-019 — Destructive Full-Table Re-Index, Silent Truncation & Collision-Prone `Date.now()` IDs
- **Verdict:** `PARTIALLY CONFIRMED` *(Severity Escalated to HIGH)*
- **Verified Evidence:** `server/indexer.ts:421` caps nodes to 6/layer; `line 568` caps knowledge to 80 items; `lines 544-546` wipe all project nodes/edges/knowledge; `reviewOrchestrator.ts:351, 438, 486` and `indexer.ts:617` use `Date.now()` PKs. **Crucial missed root cause (`F-023`):** `indexer.ts:342-390` writes `indexed_files` in autocommit mode OUTSIDE the `BEGIN IMMEDIATE` transaction at `line 542`, causing permanent DB inconsistency on mid-index errors!
- **Severity Reassessment:** **Escalate from `MEDIUM` to `HIGH`** due to mid-index database corruption risk and deterministic `UNIQUE constraint failed` crashes on rapid runs.
- **Tests & Acceptance Criteria:** Add fault-injection test aborting mid-index and verifying database state remains 100% unchanged at prior committed snapshot.

### F-020 — Flat C# Project Structure, Untyped Dictionary DTOs & Missing DI/Cancellation
- **Verdict:** `PARTIALLY CONFIRMED`
- **Verified Evidence:** Verified `backend/CodeReviewStudio.Backend/` is a single project with concrete `new` in `Program.cs:15-20`, `List<Dictionary<string, object?>>` in `SqliteStore.cs:200, 226`, anonymous RPC objects in `JsonRpcRouter.cs:55, 97`, and zero `CancellationToken`.
- **Missed Aspect (`F-026`):** `backend/.../GitCliService.cs:41-43` also contains a classic subprocess stdout/stderr pipe deadlock and `line 12` rejects valid Git worktrees/submodules (where `.git` is a file, not a directory).
- **Severity Assessment:** `MEDIUM` — Appropriate for structure (`F-026` tracked separately as `HIGH`).
- **Tests & Acceptance Criteria:** Sufficient.
