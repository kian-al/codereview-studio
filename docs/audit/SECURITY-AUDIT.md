# CodeReview Studio — Independent Security Audit (Phase R1)

## Current review priority

The historical observations below are retained for audit traceability. The independent Gate 0 verdict escalates F-015 to critical and F-018 and F-019 to high. The original missing Git metadata observation is obsolete. The remaining risks are open. See [the review](../reviews/gate-0/GATE-0-VERDICT.md) and [remediation plan](../development/REMEDIATION-ROADMAP.md).

**Document Owner:** AGENT-01 (Principal Software Architect & Security Reviewer)  
**Audit Date:** 2026-12-28  
**Scope:** Threat model, trust boundaries, credential storage, IPC/HTTP exposure, Git & filesystem security, SSRF & outbound HTTP, backend-enforced source transmission consent, prompt secret redaction, Tauri 2 desktop security posture, and dependency CVE audit.  
**Note:** Per the strict execution gate, no production code was modified during this audit. All findings remain `OPEN` pending AGENT-02 review and authorized remediation.

---

## 1. Security Threat Model & Trust Boundaries

CodeReview Studio handles **high-value developer assets**:
1. **Proprietary source code & Git history** on the user's workstation.
2. **User-supplied AI provider API keys and GitHub/GitLab personal access tokens**.
3. **Outbound network channels** to external AI APIs (`api.openai.com`, `api.anthropic.com`, `generativelanguage.googleapis.com`), local LLM daemons (`Ollama`), and remote Git hosts (`api.github.com`, `gitlab.com`).

### Trust Boundaries
- **TB-1 (WebView UI ↔ Native Desktop Shell):** Untrusted/semi-trusted renderer executing JS inside WebView2 communicating with Rust Tauri commands.
- **TB-2 (Tauri Rust Shell ↔ .NET 10 Sidecar):** Local parent/child process boundary communicating strictly over private `stdin`/`stdout` pipes (no TCP socket exposure).
- **TB-3 (Local Machine / Browser ↔ Dev Express Server):** Currently an **unauthenticated TCP listener on `0.0.0.0:3000`** (`server.ts:50`) — a **CRITICAL trust boundary failure**.
- **TB-4 (Backend ↔ Untrusted Git Repositories):** Cloned or local repositories may contain malicious filenames, symlinks, crafted Git refs, prompt-injection strings in code/markdown, or secrets.
- **TB-5 (Backend ↔ External Cloud Providers):** Egress boundary where proprietary source code must NEVER leave the machine without explicit, backend-enforced user consent and pre-transmission secret redaction.

---

## 2. Critical & High Security Findings

### 2.1 [CRITICAL] Unauthenticated Express JSON-RPC Exposed on `0.0.0.0` (`F-004`)
- **Location:** `server.ts:12-33`, `server.ts:50-54`, `server/rpcHandler.ts:117-217`.
- **Evidence:**
  ```ts
  app.post('/api/rpc', async (req, res) => {
    const payload = req.body as JsonRpcRequest;
    const response = await rpc.handle(payload);
    ...
  });
  const server = app.listen(PORT, '0.0.0.0', () => { ... });
  ```
- **Risk & Exploitation Path:**
  1. Binding `0.0.0.0` exposes the JSON-RPC endpoint to the entire local network (LAN/Wi-Fi), not just `127.0.0.1`.
  2. No bearer token, no CSRF token, and no `Host`/`Origin` validation exist. Any local process, LAN peer, or DNS-rebinding attack from a visited browser tab can call `POST /api/rpc` to:
     - Call `projects.importLocal` with any local Git repository path and exfiltrate code metadata/diffs via `workspace.bootstrap`.
     - Call `providers.update` + `providers.setSecret` to redirect `openai-compatible` to an attacker-controlled server and trigger `reviews.run` to exfiltrate repository diffs and memory.
     - Call `projects.createFixtureRepo` to write files onto the host filesystem.
- **Remediation:** Eliminate HTTP/Express exposure completely in production desktop mode (use private Tauri ↔ `.NET 10` stdio pipes only). While the Node reference server remains during migration, bind strictly to `127.0.0.1`, enforce strict `Host`/`Origin` allowlists, and require a per-boot random `X-CRS-Session-Token`.

### 2.2 [CRITICAL] Insecure & Disconnected Credential Storage (`F-005`)
- **Location:** `server/vault.ts:22-40, 55-74`, `src-tauri/src/lib.rs:148-175`, `backend/CodeReviewStudio.Backend/Protocol/JsonRpcRouter.cs:110-116`, `src/state/AppContext.tsx:1050-1069`.
- **Evidence:**
  1. **Co-located Raw Keyfile:** `server/vault.ts:28-39` writes the raw 256-bit AES master key in plaintext hex to `.codereview-data/.vault.key` alongside `codereview.sqlite`. On Windows, POSIX `mode: 0o600` is ignored by NTFS; any process or backup reading `.codereview-data/` obtains both ciphertext and key.
  2. **Orphaned OS Keyring:** `src-tauri/src/lib.rs:148-175` implements `store_secret`, `has_secret`, and `delete_secret` via `keyring = "3"`, but `src/services/rpcClient.ts` and `src/state/AppContext.tsx` NEVER call these Tauri commands—they call `rpcCall('providers.setSecret')` instead.
  3. **Plaintext Secret in C# RPC Params:** `backend/CodeReviewStudio.Backend/Protocol/JsonRpcRouter.cs:114` reads `apiKey` directly from JSON-RPC `params`, because C# has no OS credential store adapter to retrieve secrets stored by Windows Credential Manager (`CredReadW` / DPAPI).
- **Remediation:** Implement `ICredentialStore` directly in `ReviewStudio.Infrastructure` backed by Windows Credential Manager (`advapi32.dll` `CredWriteW`/`CredReadW`/`CredDeleteW` or DPAPI `ProtectedData.Protect` with `DataProtectionScope.CurrentUser` on Windows, Keychain on macOS, Secret Service on Linux). Secrets are written via write-only RPC `providers.setSecret`, stored in OS credential storage, read exclusively inside the `.NET 10` backend when constructing outbound HTTP requests, and NEVER returned to the UI or logged. Remove `.vault.key` and `encrypted_secrets` table from the authoritative `.NET 10` backend.

### 2.3 [CRITICAL] Missing Backend-Enforced Source Transmission Consent & Unenforced Privacy Toggles (`F-006`)
- **Location:** `server/reviewOrchestrator.ts:119-134, 220-270`, `server/providerGateway.ts:186-345`, `src/features/settings/SettingsView.tsx:539-577`.
- **Evidence:**
  1. **No Consent Gate:** Calling `reviews.run` transmits repository diff hunks and project memory to cloud APIs (`openai`, `anthropic`, `gemini`) with zero backend verification of user egress consent (neither global cloud-egress consent nor per-project authorization).
  2. **Dead `zeroDataRetentionHeader` Toggle:** `SettingsView.tsx:547-550` promises users *"Send zero-data-retention provider headers"*, persisted to SQLite (`server/db.ts:396`), yet neither `reviewOrchestrator.ts` nor `providerGateway.ts` ever reads `settings.zeroDataRetentionHeader` or sends any ZDR header.
  3. **Misleading `localOnlyMemory` Toggle:** `SettingsView.tsx:552-555` promises *"Store project intelligence exclusively on local disk"*, yet `reviewOrchestrator.ts:220-242` unconditionally concatenates `## Project Memory` into `diffPayload` transmitted to external cloud providers even when `localOnlyMemory === true`.
  4. **Silent Fallback to Server Env Key:** `server/providerGateway.ts:80-89, 188-191` sends code using `process.env.GEMINI_API_KEY` automatically without requiring explicit user opt-in in the desktop app, and attaches `User-Agent: 'aistudio-build'` (`lines 93, 194`).
- **Remediation:** Enforce a `SourceTransmissionPolicy` domain guard inside `ReviewStudio.Application` before any outbound cloud provider call: require explicit persisted `TransmissionConsent` (scoped by project + provider class: `local-only` vs `cloud-approved`), enforce `localOnlyMemory` by stripping memory context or blocking cloud egress when enabled, honor `zeroDataRetentionHeader` where supported by provider APIs (and transparently label unsupported providers), and require user-supplied credentials from OS credential storage.

### 2.4 [HIGH] SSRF Gaps & Missing Outbound HTTP Controls (`F-015`)
- **Location:** `server/providerGateway.ts:47-70, 248-331`, `backend/CodeReviewStudio.Backend/Services/ProviderGateway.cs:21-56`, `server/remoteGitService.ts:60, 77, 149, 167`, `server/rpcHandler.ts:1015-1019`.
- **Evidence:**
  1. **C# Metadata SSRF Gap:** `ProviderGateway.cs:29-33` skips host validation completely when `providerId is "ollama" or "openai-compatible"`, allowing `http://169.254.169.254/latest/meta-data` or internal corporate intranet scanning.
  2. **Node Bypass Vectors:** `BLOCKED_METADATA_HOSTS` (`providerGateway.ts:47`) only checks two string literals; it misses IPv6-mapped IPv4 (`[::ffff:169.254.169.254]`), link-local (`169.254.0.0/16`, `fe80::/10`), integer/hex IP encodings, DNS resolution to private/metadata IPs, and **HTTP 3xx redirect following** (default `fetch` follows redirects without re-validating destination IP/host).
  3. **Unvalidated Persistence:** `rpcHandler.ts:1015-1019` saves `endpointUrl` to SQLite without calling `validateProviderEndpoint`.
  4. **No Request Timeouts on Review & Remote Git Calls:** `invokeProviderReview` (`providerGateway.ts:253, 286, 319`) and `remoteGitService.ts` (`60, 77, 149, 167`) have no `AbortController`/timeout, enabling resource exhaustion / hung pipelines.
- **Remediation:** Implement a centralized `SafeHttpEndpointValidator` + `SocketsHttpHandler` (`AllowAutoRedirect = false`, `ConnectCallback` validating resolved IP addresses against link-local/metadata ranges, strict HTTPS requirement for cloud providers, loopback-only default for Ollama unless explicitly allowed by user, strict per-request timeouts and response size caps).

### 2.5 [HIGH] Tauri 2 Desktop Security Configuration Gaps (`F-013`)
- **Location:** `src-tauri/tauri.conf.json:13, 26-28`, `src-tauri/capabilities/` (missing), `src-tauri/src/lib.rs:56-62, 241`.
- **Evidence:**
  1. `withGlobalTauri: true` (`tauri.conf.json:13`) exposes `window.__TAURI__` globally instead of importing typed `@tauri-apps/api/core` bindings.
  2. CSP (`tauri.conf.json:27`) allows `style-src 'unsafe-inline' https://fonts.googleapis.com`, `font-src https://fonts.gstatic.com`, and `connect-src http://127.0.0.1:* http://localhost:*`—external font CDN fetches leak desktop usage metadata on a local-first app, and wildcard localhost `connect-src` is unnecessary once IPC uses Tauri commands over stdio.
  3. Missing `src-tauri/capabilities/default.json` means Tauri 2's least-privilege capability ACL model is unconfigured.
  4. `CODEREVIEW_BACKEND_BIN` env var override (`src-tauri/src/lib.rs:56`) allows arbitrary binary execution in release builds if not gated to debug/dev builds only.
- **Remediation:** Disable `withGlobalTauri`, bundle fonts locally to remove external Google Fonts from CSP, tighten `connect-src 'self'`, define minimal `src-tauri/capabilities/default.json` scoped strictly to `main` window + `dialog:allow-open`, and disable `CODEREVIEW_BACKEND_BIN` override in release builds (`#[cfg(debug_assertions)]`).

### 2.6 [MEDIUM] Symlink Traversal & Input Validation Gaps (`F-018`)
- **Location:** `server/gitService.ts:40-47`, `server/rpcHandler.ts:885-888`, `server/securityAnalyzer.ts:178-186`.
- **Evidence:**
  1. **Symlink Escape:** `resolveSafeRepoFile` (`gitService.ts:40-47`) checks `path.resolve(root, relPath).startsWith(root + path.sep)` lexically without resolving symlinks (`fs.realpathSync`). A hostile repository containing `ln -s ~/.ssh/id_rsa src/leak.ts` bypasses the lexical check, gets indexed into SQLite, and can be included in AI prompts!
  2. **Unvalidated Branch Update:** `rpcHandler.ts:885-888` persists arbitrary `branch` strings to `projects.target_branch` without `assertSafeGitRef` validation.
  3. **Prompt Redaction Coverage:** `redactSecretsInPrompt` (`securityAnalyzer.ts:178-186`) misses AWS access keys (`AKIA[0-9A-Z]{16}`), GitHub fine-grained/OAuth tokens (`github_pat_`, `gho_`, `ghs_`), GitLab tokens (`glpat-`), Slack tokens (`xox[baprs]-`), JWTs (`eyJ...`), database connection strings (`postgres://user:pass@`), and high-entropy env assignments.

---

## 3. Verified Security Controls (Working as Intended in Node Reference Backend)

1. **Command Injection Prevention (PASS):** `server/gitService.ts:59` uses `execFile('git', args)` (`shell: false`), and `backend/.../GitCliService.cs:26-38` uses `ProcessStartInfo.ArgumentList` (`UseShellExecute = false`). Git refs are validated via `SAFE_GIT_REF` regex (`gitService.ts:9, 49-55`).
2. **SQL Injection Prevention (PASS):** All SQLite queries across `server/db.ts`, `server/indexer.ts`, `server/reviewOrchestrator.ts`, `server/rpcHandler.ts`, and `backend/.../SqliteStore.cs` use parameterized prepared statements exclusively.
3. **XSS / Raw HTML Injection (PASS):** React frontend uses safe JSX bindings across `src/`; no `dangerouslySetInnerHTML`, `innerHTML`, or `eval` found in production UI code.
4. **Dependency Vulnerability Audit (PASS):** `bun audit` checked 258 packages and reported **0 known vulnerabilities**. (NuGet and Cargo dependency audits remain blocked until `dotnet` and `cargo` toolchains are available.)
