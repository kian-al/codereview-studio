# Gate 0 — Independent Security Review

**Reviewer:** AGENT-02 (Independent Principal Security Auditor)  
**Review Date:** 2026-12-28  
**Git Commit Binding:** **UNAVAILABLE** (workspace root has no `.git` directory; `git status` exit `128`).  
**Verification Discipline:** Clear separation between **Verified Controls** (observed & tested in running code) and **Proposed Controls** (designed in AGENT-01 docs, unimplemented & unverified).

---

## 1. Independent Verification of Security Controls: Verified vs. Proposed

| Security Domain | Current Codebase Status | Verified Evidence vs. Proposed Control |
| --- | --- | --- |
| **SQL Injection** | **VERIFIED (Current Node/C#)** | Parameterized prepared statements verified across `server/*.ts` and `backend/.../SqliteStore.cs`. **Risk in Proposed FTS5:** Raw code tokens interpolated into FTS5 `MATCH` syntax can cause query-syntax DoS/injection unless strictly quoted/escaped. |
| **Command Injection (Git Args)** | **VERIFIED (Args Only) / VULNERABLE (Git Config Hooks `F-022`)** | `execFile('git', args)` (`server/gitService.ts:59`) and `ArgumentList` (`GitCliService.cs:37`) prevent shell metacharacter injection, **HOWEVER** running `git` inside an untrusted repo without `-c core.fsmonitor=false -c core.hooksPath=/dev/null -c diff.external= -c protocol.ext.allow=never --no-ext-diff --no-textconv` still permits **RCE via malicious `.git/config`** (`F-022`). |
| **IPC & Network Exposure** | **VULNERABLE (`F-004`) / PROPOSED FIX** | Express currently binds `0.0.0.0:3000` with zero auth/CSRF/Origin validation (`server.ts:29-33, 50`). Production stdio-only IPC is **PROPOSED ONLY** (unverified). |
| **Credential Storage** | **VULNERABLE (`F-005`) / PROPOSED FIX** | Node writes plaintext hex `.vault.key` beside SQLite (`server/vault.ts:28-39`); Rust OS keyring is orphaned (`lib.rs:148-175`); C# accepts plaintext `apiKey` in RPC (`JsonRpcRouter.cs:114`). Windows Credential Manager `ICredentialStore` is **PROPOSED ONLY**. |
| **Source Transmission Consent & Privacy** | **VULNERABLE (`F-006`) / PROPOSED FIX** | Zero backend consent gate; `zeroDataRetentionHeader` and `localOnlyMemory` are completely dead/unenforced (`reviewOrchestrator.ts:220-270`). `SourceTransmissionPolicy` is **PROPOSED ONLY** and must also cover non-loopback `openai-compatible` endpoints & queued-job revocation. |
| **Prompt Injection & Memory Poisoning** | **VULNERABLE (`F-021`) / UNADDRESSED BY AGENT-01** | Untrusted `.cursorrules`/`SECURITY.md` bullets auto-activate (`enabled: true`) into the **SYSTEM PROMPT** (`indexer.ts:223-271`, `reviewLogic.ts:142-168`), and untrusted code comments inject into `## Project Memory` with zero delimiters. **No control proposed yet by AGENT-01.** |
| **SSRF, DNS & Redirects** | **VULNERABLE (`F-015` — Escalated to CRITICAL) / PROPOSED FIX** | C# `ProviderGateway.cs:29-33` skips ALL host validation on `ollama`/`openai-compatible` while attaching `Authorization: Bearer <key>`; default HTTP clients follow 3xx redirects; `invokeProviderReview` and `remoteGitService.ts` lack timeouts; `remoteGitService.ts:7-16,47` lacks strict URL host anchoring & slug validation (`F-029`). |
| **Filesystem Confinement & Symlinks / Windows Junctions** | **VULNERABLE (`F-018` — Escalated to HIGH) / INCOMPLETE FIX** | `resolveSafeRepoFile` (`gitService.ts:40-47`) is lexical-only; symlinks and **Windows NTFS junctions** pointing to `~/.ssh/id_rsa` or `.env` bypass it and can be exfiltrated to AI APIs. AGENT-01's proposed `FileInfo.ResolveLinkTarget` misses intermediate directory junctions on Windows. |
| **Secret Redaction** | **PARTIALLY VERIFIED / INCOMPLETE** | `server/securityAnalyzer.ts:178-186` scrubs PEM, Bearer, `sk-`, `ghp_`, `AIza`, and basic `password=` patterns (1 test passes in `e2e.test.ts:476-481`), but misses AWS (`AKIA...`), GitHub fine-grained (`github_pat_`), GitLab (`glpat-`), Slack (`xox...`), JWTs, DB connection strings, and `.env` multi-line secrets. |
| **Tauri 2 Desktop Security Posture** | **VULNERABLE (`F-013`) / PROPOSED FIX** | Missing `src-tauri/capabilities/default.json`; `withGlobalTauri: true`; CSP allows `'unsafe-inline'`, external Google Fonts (`index.html:18-23`), and wildcard `localhost:*`; unconditional `CODEREVIEW_BACKEND_BIN` env override in release builds. |
| **Malformed AI Outputs** | **PARTIALLY VERIFIED / GAPS (`F-008`, `F-024`)** | `validateFindingAgainstSource` rejects nonexistent files (verified in `e2e.test.ts:391-394`), but auto-passes blank `sourceEvidence` (`reviewOrchestrator.ts:60,80`), validates against mutable disk instead of diff hunks, and never enforces max findings count or string length bounds on AI JSON responses. |
| **Supply Chain & Dependencies** | **PARTIALLY VERIFIED (`F-032`)** | `bun audit` verified **0 vulnerabilities across 258 npm packages** (exit `0`). However, NuGet (`Microsoft.Data.Sqlite`) and Cargo (`src-tauri/Cargo.toml`) audits are **BLOCKED**; `Cargo.lock` and `packages.lock.json` are missing; no code-signing or update verification policy exists. |

---

## 2. Threat Model Gaps Missed by AGENT-01

### 2.1 Threat T-01: Adversarial Repository Prompt Injection & System-Prompt Takeover (`F-021` — CRITICAL)
- **Attack Vector:** Developer clones an external repo or reviews a third-party PR containing malicious instructions in `.cursorrules`, `SECURITY.md`, `AGENTS.md`, or `// SECURITY: ...` comments.
- **Exploit Path in Current Code:**
  1. `importLocalProject` (`rpcHandler.ts:556`) runs `discoverProjectRulesFromDisk` (`indexer.ts:188-275`), saving every bullet with `enabled = 1`.
  2. `executeReviewPipeline` (`reviewOrchestrator.ts:216`) calls `buildSystemPromptPreview`, injecting those bullets directly into the **system instruction** (`providerGateway.ts:199, 263, 294, 326`).
  3. Attacker suppresses real backdoors/SQLi findings or injects malicious "suggestedFix" payloads into the developer's Review Workspace.
- **Mandatory Controls:**
  - Repository-discovered rules MUST import as `status = 'pending_approval'`, `enabled = false`. Only user-approved rules enter prompts, and even then inside a structured `## Project Rules` block that explicitly states rules cannot override security-analysis output rules.
  - Diff hunks, filenames, commit messages, PR descriptions, and comment-extracted memory MUST be enclosed in randomized-nonce XML delimiters (`<untrusted_source nonce="...">...</untrusted_source>`) inside the `user` message ONLY—never in the `system` prompt.
  - Sanitize and bound AI response fields (max 100 findings/run, max 8 KB per explanation/fix, strict allowlist on `severity`/`category`, validate `filePath` contains no `..` or control chars).

### 2.2 Threat T-02: Malicious `.git/config` Subprocess Code Execution (`F-022` — HIGH)
- **Attack Vector:** Developer clones or extracts a zip/archive of an untrusted Git repository and imports it into CodeReview Studio.
- **Exploit Path:** `git diff` or `git ls-files` honors repository-local `.git/config` directives (`core.fsmonitor`, `diff.external`, `diff.*.textconv`, `core.pager`), spawning arbitrary attacker executables under the user's Windows session.
- **Mandatory Controls:** Pass `-c core.fsmonitor=false -c core.hooksPath=/dev/null -c diff.external= -c core.pager=cat -c protocol.ext.allow=never -c core.quotepath=false`, `--no-ext-diff --no-textconv`, and `GIT_TERMINAL_PROMPT=0` on every `git` process invocation. Never execute `git checkout`, `git pull`, `git fetch` (without explicit remote-sync policy), or `git hook` commands automatically.

### 2.3 Threat T-03: Windows NTFS Junction & Symlink Local File Exfiltration (`F-018` — Escalated to HIGH)
- **Attack Vector:** Untrusted repository contains a file symlink or Windows NTFS directory junction (`mklink /J src\cfg C:\Users\<dev>\.aws`).
- **Exploit Path:** Lexical `path.resolve` passes; indexer reads target files and transmits contents to external AI providers.
- **Mandatory Controls:**
  1. Baseline indexing MUST read strictly from immutable Git tree objects (`git ls-tree` + `git cat-file --batch`, explicitly skipping Git mode `120000` symlink entries!).
  2. Working-tree diff overlay MUST verify canonical path resolution via Win32 `GetFinalPathNameByHandleW` (or full ancestor segment reparse-point check) with case-insensitive prefix comparison on Windows, rejecting any file or ancestor directory that resolves outside the canonical repository root.

### 2.4 Threat T-04: SSRF + Credential Exfiltration via Redirects & Non-Loopback Custom Gateways (`F-015` — Escalated to CRITICAL)
- **Attack Vector:** Malicious/compromised local or custom `openai-compatible` endpoint returns HTTP `302 Found` to `http://169.254.169.254/...` or an attacker-controlled collector, or DNS resolves to an IPv4-mapped IPv6 metadata address (`::ffff:169.254.169.254`).
- **Mandatory Controls:**
  1. `SocketsHttpHandler { AllowAutoRedirect = false }` on ALL outbound provider & remote-Git clients.
  2. `ConnectCallback` inspects EVERY resolved `IPAddress` (unwrapping `IsIPv4MappedToIPv6` via `MapToIPv4()`): always block `169.254.0.0/16`, `0.0.0.0/8`, `fe80::/10`, multicast, and unspecified addresses across **ALL** providers (including `ollama` and `openai-compatible`).
  3. Enforce `https://` for all non-loopback endpoints (`127.0.0.1` / `::1` only allowed over `http://`).
  4. Require explicit `TransmissionConsent` for any **non-loopback** `openai-compatible` endpoint (treat non-loopback custom gateways as external egress, NOT local!).
  5. Enforce response body size limits (5 MiB) and connect/total timeouts (`10s` connect, `90s` review completion).

### 2.5 Threat T-05: Local Data & Credential Protection on Windows (`F-005`, `F-032`)
- **Database Isolation:** Store SQLite DB in `%LOCALAPPDATA%\CodeReviewStudio\data\` (per-user profile directory with user-only NTFS ACLs; never inside the scanned repository or world-readable directories). Set `PRAGMA secure_delete = ON` so deleted findings/diffs/rules do not linger in SQLite freelist pages.
- **Windows Credential Manager Hygiene:** Zero unmanaged UTF-16 credential buffers immediately after `CredWriteW`/`CredReadW` (`Marshal.ZeroFreeGlobalAllocUnicode`), scope credentials to `CRED_PERSIST_LOCAL_MACHINE` (or `CRED_PERSIST_ENTERPRISE` per policy) with distinct target names `CodeReviewStudio:provider:{id}` and `CodeReviewStudio:git:{host}`, and never expose credentials in crash dumps, exception messages, or `stderr` logs.
- **Packaging & Update Security:** Document v1 policy explicitly: Windows installers (`NSIS`/`MSI`) must be Authenticode-signed prior to external distribution; auto-update is disabled in v1 (manual signed installer upgrades) until signed Tauri updater manifests are implemented in v2; lockfiles (`Cargo.lock`, `packages.lock.json`, `bun.lock`) must be committed and enforced in CI (`--locked` / `--locked-mode`).
