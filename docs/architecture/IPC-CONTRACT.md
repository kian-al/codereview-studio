# CodeReview Studio — Canonical Desktop IPC & JSON-RPC 2.0 Contract

> [Current integration evidence](../development/IMPORT-GATE.md) for fac003089755358ca3b84b155c969892a830dc8d supersedes prior queue and import status. All four platforms passed on e2c93fc. Nine of 33 production RPC routes respond. Windows 11 owner QA remains open.


**Document Owner:** AGENT-01 (Principal Software Architect & Lead Developer)  
**Protocol Version:** `1.0`  
**Phase:** R2 — Architecture Recovery Design  
**Resolves:** `F-003` (React/Rust/C# IPC Mismatches), `F-004` (Unauthenticated HTTP RPC), `F-005` (Secret Leakage Over IPC), `F-012` (Progress Streaming & Cancellation), `F-013` (Graceful Shutdown)

---

## 1. Transport Topology & Framing

### 1.1 Production Desktop Transport (Authoritative)
```text
React WebView2  ──(Tauri invoke)──►  Rust Tauri Host  ──(stdin NDJSON)──►  .NET 10 Sidecar
React WebView2  ◄──(Tauri result)──  Rust Tauri Host  ◄──(stdout NDJSON)──  .NET 10 Sidecar
React WebView2  ◄──(Tauri event)───  Rust Tauri Host  ◄──(stdout notif)───  .NET 10 Sidecar
```

- **Wire Framing (Rust ↔ .NET 10):** UTF-8 **Newline-Delimited JSON (NDJSON)** (`\n` terminated, no embedded unescaped newlines, max frame size `16 MiB`).
- **Strict Stream Discipline:**
  - `.NET 10` `stdout` is **exclusively reserved** for JSON-RPC 2.0 responses and server-to-client notifications. All structured application logs go strictly to `stderr` (never `Console.WriteLine` on `stdout`).
  - `.NET 10` writes to `stdout` through a single serialized `SemaphoreSlim` writer to prevent interleaved frames under concurrent request execution.
- **No Listening Sockets:** Neither Tauri nor `.NET 10` opens any listening TCP port in production desktop mode.

### 1.2 Transitional Dev Fallback (Temporary Migration Mode Only)
The Node reference stays read-only and outside production. Any separately authorized development harness must:
- Bind strictly to `127.0.0.1` (never `0.0.0.0`).
- Validate `Host` (`localhost` / `127.0.0.1`) and `Origin`.
- Require `X-CRS-Session-Token` header generated per process boot.

---

### 1.3 Initialization, limits and concurrency

The first call is `system.initialize`. Request `{ protocolVersion: "1.0", clientVersion, maxFrameBytes }`. Return `{ protocolVersion, backendVersion, maxFrameBytes, gitAvailable, gitVersion, appDataDir, osCredentialBackend, capabilities }`. Negotiate the lower frame limit, capped at 16 MiB. Reject incompatible versions and requests before initialization. Health repeats Git status and provides setup guidance if Git is missing. Reinitialize after restart and reject stale responses.

Rust and .NET enforce byte bounds while reading. Reject oversized frames with `-32600` and discard the remainder without allocating proportional buffers. Terminate stalled streams under a deadline. Enforce UTF-8, strict JSON-RPC 2.0 envelopes, `MaxDepth = 32`, typed payloads and unknown-field rejection for security-sensitive operations. Validate numeric IDs before conversion. Return sanitized errors without raw exception messages, paths, credentials or payloads. Emit either result or error exclusively. Use a null ID when no valid request ID is recoverable.

The .NET stdin loop dispatches bounded concurrent tasks without awaiting slow handlers. Reserve control capacity for health, cancellation and shutdown. Saturation returns a structured busy response. A single writer serializes all responses and notifications. Cancel pending operations on disconnect and release capacity on every exit path. Golden fixtures cover out-of-order replies, malformed and oversized frames, missing IDs, duplicate IDs and timeout recovery.

## 2. Reconciled Tauri Command Surface (`src-tauri/src/lib.rs`)

Fixes the breaking `paramsJson` / double-`JSON.parse` defect (`F-003`) and removes orphaned Rust keyring commands (`F-005` — OS credentials are owned directly by `.NET 10` `ICredentialStore`).

| Tauri Command | TypeScript Call Signature | Rust Signature | Return Type | Notes |
| --- | --- | --- | --- | --- |
| `rpc_call` | `invoke<T>('rpc_call', { method, params })` | `async fn rpc_call(state: State<'_, SidecarManager>, method: String, params: Value) -> Result<Value, RpcTransportError>` | Unwrapped `T` on success; structured `RpcTransportError { code, message, data? }` on failure | **No `paramsJson` stringification, no `JSON.parse` on client!** |
| `pick_repository_folder` | `invoke<string \| null>('pick_repository_folder')` | `async fn pick_repository_folder(app: AppHandle) -> Result<Option<String>, String>` | Selected absolute directory path or `null` | Uses async callback `pick_folder` (not `blocking_pick_folder` on Tokio worker) |
| `runtime_info` | `invoke<DesktopRuntimeInfo>('runtime_info')` | `async fn runtime_info(state: State<'_, SidecarManager>) -> Result<DesktopRuntimeInfo, String>` | `{ runtime: 'tauri-2', os, arch, sidecarRunning, sidecarPid, dbPath, protocolVersion }` | Read-only diagnostics |

Source-free connectivity probes and model discovery require explicit user initiation, endpoint validation and credential controls. They carry no repository data and require no source grant. Reject malformed or null-ID responses as protocol faults. Never route them to a guessed caller. Fail pending requests with a sanitized transport error, close the session and require a fresh handshake.

### Rust Sidecar Multiplexer Architecture (Fixes Coarse Mutex Blocking)
Instead of locking `stdin` and `stdout` together per request (`src-tauri/src/lib.rs:109-133`), `SidecarManager` uses:
1. A dedicated **stdout reader task** reading NDJSON lines continuously:
   - If the JSON object has an `"id"` field → looks up `pending: HashMap<u64, oneshot::Sender<JsonRpcResponse>>` and resolves the exact matching caller.
   - If the JSON object has NO `"id"` and has `"method"` (a JSON-RPC 2.0 Notification, e.g., `jobs.progress`) → emits a Tauri event `app_handle.emit("crs://rpc-notification", notification)`.
2. A dedicated **stdin writer channel** (`mpsc::Sender<String>`) so concurrent UI calls (e.g., `findings.updateStatus` while `reviews.run` is executing) never stall behind each other.
3. Per-request configurable timeout (default `30s` for interactive RPC, `120s` for synchronous probes; long-running `projects.reindex` and `reviews.run` return `{ jobId }` in `< 100ms`).
4. **Crash Handling:** On unexpected stdout EOF, fails all pending `oneshot` waiters with `-32099 SIDECAR_EXITED`, marks sidecar stopped, and allows clean auto-restart on next request (which triggers `.NET 10` startup orphan-job recovery).

---

## 3. JSON-RPC 2.0 Message Envelopes

### 3.1 Request (Client → .NET 10 Sidecar)
```json
{
  "jsonrpc": "2.0",
  "id": 42,
  "method": "providers.testConnection",
  "params": {
    "providerId": "openai"
  }
}
```
- `id`: Monotonically increasing positive integer assigned by Rust `SidecarManager`, bounded by the JavaScript safe integer range. Reject invalid or repeated outstanding IDs.
- `params`: Always a JSON object (`{}` when no parameters are required). Never a JSON-encoded string.

The example below illustrates a source-free connectivity probe. Source-bearing review requests use the same envelope and require consent.

### 3.2 Success Response (.NET 10 Sidecar → Client)
```json
{
  "jsonrpc": "2.0",
  "id": 42,
  "result": {
    "ok": true,
    "latencyMs": 148,
    "message": "Connected to openai (api.openai.com)",
    "mode": "cloud"
  }
}
```

### 3.3 Error Response (.NET 10 Sidecar → Client)

This separate example represents a source-bearing review request rejected before dispatch.
```json
{
  "jsonrpc": "2.0",
  "id": 43,
  "error": {
    "code": -32010,
    "message": "Source transmission consent is required before sending code to provider 'openai'.",
    "data": {
      "errorKey": "CONSENT_REQUIRED",
      "providerId": "openai",
      "projectId": "proj-0194..."
    }
  }
}
```

### 3.4 Server Push Notification (.NET 10 Sidecar → Rust → React Event `crs://rpc-notification`)
```json
{
  "jsonrpc": "2.0",
  "method": "jobs.progress",
  "params": {
    "jobId": "job-0194...",
    "projectId": "proj-0194...",
    "jobType": "review",
    "status": "running",
    "progress": 65,
    "stageLabel": "Validating evidence against immutable commit snapshot"
  }
}
```

---

## 4. Standardized Error Code Catalog

| Code | Constant | Meaning | HTTP/UI Handling |
| --- | --- | --- | --- |
| `-32700` | `PARSE_ERROR` | Malformed NDJSON frame | Log & surface transport error |
| `-32600` | `INVALID_REQUEST` | Missing `jsonrpc: "2.0"` or `method` | Developer contract error |
| `-32601` | `METHOD_NOT_FOUND` | Unregistered RPC method | Surface incompatibility banner |
| `-32602` | `INVALID_PARAMS` | Schema/DTO validation error (e.g., invalid Git ref, empty body) | Inline form error |
| `-32000` | `INTERNAL_ERROR` | Unexpected backend failure (sanitized; stack trace to `stderr` only) | Error toast + retry |
| `-32001` | `NOT_FOUND` | Project, PR, Rule, Finding, or Job ID not found | Refresh state |
| `-32002` | `CONFLICT` | Duplicate active job for project, job type and target. Include `existingJobId` | Inform user & focus running job |
| `-32003` | `BUSY` | Dispatch capacity reached | Retry with backoff |
| `-32010` | `CONSENT_REQUIRED` | Backend blocked cloud egress due to missing transmission consent | Open explicit Cloud Egress Consent dialog |
| `-32011` | `SECRET_MISSING` | Cloud provider requires API key in OS credential store | Navigate to Settings → AI Providers |
| `-32012` | `ENDPOINT_BLOCKED` | SSRF / host allowlist validator rejected endpoint URL | Inline validation error |
| `-32013` | `GIT_ERROR` | Local Git repository missing, corrupt, or ref invalid | Actionable Git error banner |
| `-32014` | `PROVIDER_ERROR` | Upstream AI or GitHub/GitLab HTTP failure / timeout | Show provider status & preserve static findings |
| `-32098` | `REQUEST_TIMEOUT` | Rust multiplexer timed out waiting for sidecar reply | Retry / inspect job status |
| `-32099` | `SIDECAR_EXITED` | Sidecar process terminated unexpectedly | Prompt/auto-restart sidecar |

---

## 5. Key Reconciled Method DTO Schemas

### Bounded workspace data (F-027, F-028)

- `workspace.bootstrap` accepts `{ cursor?: string, limit?: number }` and returns `{ protocolVersion, runtime, consents, summaries, nextCursor: string | null }`. Use a default of 50 and maximum of 100 summary records per page. Bind opaque cursors to a workspace revision and reject stale cursors. Return paginated summaries only, below 2 MiB including the envelope. Exclude diffs, full graph, detailed knowledge, raw credentials and demo fields. Include protocol version, runtime state and current consent summaries.
- `prs.getDiff` accepts `{ prId, snapshotId, cursor?, limit? }` and returns bounded file and hunk pages with immutable base and head IDs. Reject stale cursors. Limit remote diff ingestion to 10 MiB.
- `intelligence.getProjectGraph` accepts `{ projectId, snapshotId, cursor?, limit? }` and returns paginated nodes, edges and knowledge summaries from the pinned snapshot.
- `jobs.get` accepts `{ jobId }` and returns status, progress, sanitized failure details and typed completion data. Use it after missed events and reconnects. Index results expose `deletedFiles` and `symbolsCount`. Review results expose `aiProviderUsed` and `aiProviderNote`, including partial failure. Never infer AI success from static results.
- `projects.importLocal` accepts `{ repoPath, description? }` and returns `{ projectId, prId, jobId }`. Use returned identifiers rather than stale captured React state. Refresh the affected summaries before navigation.

### `providers.setSecret` (Write-Only Secret Ingress)
- **Request:** `{ "providerId": "openai" | "anthropic" | "gemini" | "openai-compatible" | "ollama" | "github-token" | "gitlab-token", "secret": "..." }`
- **Response:** `{ "ok": true, "hasSecret": true, "storageBackend": "windows-credential-manager" | "macos-keychain" | "linux-secret-service" }`
- **Security Invariant:** `secret` is NEVER logged, NEVER persisted in SQLite, and NEVER returned by any RPC method.

Use `providers.deleteSecret` with `{ providerId }` for removal. Live Settings must expose write-only set and delete actions for `github-token` and `gitlab-token`. Return presence and storage metadata only.

### `providers.testConnection` (Reconciles `AppContext.tsx:1086` vs `JsonRpcRouter.cs:112`)
- **Request:** `{ "providerId": "openai" }` *(No `apiKey` or `endpointUrl` passed over RPC! Backend reads persisted config + OS credential store directly.)*
- **Response:** `{ "ok": boolean, "latencyMs": number, "message": string, "mode": "cloud" | "local-http" | "unconfigured" }`

### `rules.approve` (F-021)

Accept `{ projectId, ruleId, expectedRevision }` only from an explicit confirmation of the displayed content. The backend checks ownership, pending provenance and the current content digest inside a transaction. Return the approved revision and disabled state. A separate toggle enables the rule. Reject stale revisions with `-32002`. Discovery, import, upsert and toggle cannot assert trust or supply approval metadata.

### `privacy.setConsent` (New — Enforces `F-006`)
- **Request:** `{ "scope": "global" | "project", "projectId"?: string, "providerId": string, "endpointId": string, "allowDiffEgress": boolean, "allowMemoryEgress": boolean }`
- **Response:** `{ "consentId": string, "grantedAt": string | null, "revokedAt": string | null, "allowDiffEgress": boolean, "allowMemoryEgress": boolean }`

Require projectId only for project scope. Bind the grant to the validated endpoint identity. Both permissions false revoke consent. Return the effective grant state and revocation timestamp. A project record overrides both global flags, including partial grants. A first denial has grantedAt null. Store the denial through a transactional upsert. Derive endpointId from the canonical validated endpoint and provider identity in the backend. Reject mismatched client identifiers. Recheck persisted consent in the worker immediately before dispatch and retry.

### `projects.reindex` & `reviews.run` (Async Non-Blocking Job Start)
- **Request (`projects.reindex`):** `{ "projectId": string }`
- **Request (`reviews.run`):** `{ "prId": string }`
- **Response:** `{ "jobId": string, "status": "queued" }` *(Progress streams via `jobs.progress` notifications; final artifacts fetched via `jobs.get` and targeted queries upon completion.)*

### `system.shutdown` (Graceful Lifecycle)
- **Request:** `{ "timeoutMs": 3000 }`
- **Response:** `{ "ok": true, "walCheckpointed": true, "cancelledJobs": number }`
- **Behavior:** Sidecar cancels active workers, flushes SQLite WAL via `PRAGMA wal_checkpoint(TRUNCATE)`, returns the full response above after a successful checkpoint, and exits cleanly with status `0`.

## Native project registration subset

The first native project workflow has no review or indexing job. Keep projects.importLocal reserved for the later parity contract. All calls use private stdio through rpcClient.ts. Only the main WebView may request these commands.

| Method | Parameters | Result |
| --- | --- | --- |
| projects.inspect | repoPath from the most recent picker | name and headSha |
| projects.register | repoPath, inspected headSha, description | projectId, name, headSha, description |
| projects.list | empty object | projects array of registration records |

The picker grant is scoped to one selection and inspected commit. Cancel invokes discard_repository_selection. A replacement selection invalidates earlier callbacks. Registration consumes the grant and the host resolves HEAD again before saving. A failed request requires a new selection. The host stores a local path but excludes it from list responses. The description is single-line text up to 256 UTF-16 units. Project IDs use UUIDv7. SQLite user_version 1 adds a local projects catalog to the existing app data database. This metadata-only operation cannot approve repository rules or authorize network transmission.

### git.resolveBranch
Read-only local extension. Accept exactly projectId and branch like projects.updateBranch. Return projectId, branch and headSha after local commit verification. No checkout, network, target persistence or revision write. Revalidate at use. Unknown project returns -32001 and invalid request or unavailable branch returns -32602.
