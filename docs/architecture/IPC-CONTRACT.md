# CodeReview Studio — Canonical Desktop IPC & JSON-RPC 2.0 Contract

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
While migrating from the Node reference backend (`server.ts`), any local HTTP dev server MUST:
- Bind strictly to `127.0.0.1` (never `0.0.0.0`).
- Validate `Host` (`localhost` / `127.0.0.1`) and `Origin`.
- Require `X-CRS-Session-Token` header generated per process boot.

---

## 2. Reconciled Tauri Command Surface (`src-tauri/src/lib.rs`)

Fixes the breaking `paramsJson` / double-`JSON.parse` defect (`F-003`) and removes orphaned Rust keyring commands (`F-005` — OS credentials are owned directly by `.NET 10` `ICredentialStore`).

| Tauri Command | TypeScript Call Signature | Rust Signature | Return Type | Notes |
| --- | --- | --- | --- | --- |
| `rpc_call` | `invoke<RpcEnvelope<T>>('rpc_call', { method, params })` | `async fn rpc_call(state: State<'_, SidecarManager>, method: String, params: Value) -> Result<Value, RpcTransportError>` | Unwrapped `T` on success; structured `RpcTransportError { code, message, data? }` on failure | **No `paramsJson` stringification, no `JSON.parse` on client!** |
| `pick_repository_folder` | `invoke<string \| null>('pick_repository_folder')` | `async fn pick_repository_folder(app: AppHandle) -> Result<Option<String>, String>` | Selected absolute directory path or `null` | Uses async callback `pick_folder` (not `blocking_pick_folder` on Tokio worker) |
| `runtime_info` | `invoke<DesktopRuntimeInfo>('runtime_info')` | `async fn runtime_info(state: State<'_, SidecarManager>) -> Result<DesktopRuntimeInfo, String>` | `{ runtime: 'tauri-2', os, arch, sidecarRunning, sidecarPid, dbPath, protocolVersion }` | Read-only diagnostics |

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
- `id`: Monotonically increasing positive 64-bit integer assigned by Rust `SidecarManager`.
- `params`: Always a JSON object (`{}` when no parameters are required). Never a JSON-encoded string.

### 3.2 Success Response (.NET 10 Sidecar → Client)
```json
{
  "jsonrpc": "2.0",
  "id": 42,
  "result": {
    "ok": true,
    "latencyMs": 148,
    "message": "Connected to openai (api.openai.com)",
    "discoveredModelsCount": 14
  }
}
```

### 3.3 Error Response (.NET 10 Sidecar → Client)
```json
{
  "jsonrpc": "2.0",
  "id": 42,
  "error": {
    "code": -32010,
    "message": "Cloud source transmission consent is required before sending code to provider 'openai'.",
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
| `-32002` | `CONFLICT` | Duplicate job already running for project/PR | Inform user & focus running job |
| `-32010` | `CONSENT_REQUIRED` | Backend blocked cloud egress due to missing transmission consent | Open explicit Cloud Egress Consent dialog |
| `-32011` | `SECRET_MISSING` | Cloud provider requires API key in OS credential store | Navigate to Settings → AI Providers |
| `-32012` | `ENDPOINT_BLOCKED` | SSRF / host allowlist validator rejected endpoint URL | Inline validation error |
| `-32013` | `GIT_ERROR` | Local Git repository missing, corrupt, or ref invalid | Actionable Git error banner |
| `-32014` | `PROVIDER_ERROR` | Upstream AI or GitHub/GitLab HTTP failure / timeout | Show provider status & preserve static findings |
| `-32098` | `REQUEST_TIMEOUT` | Rust multiplexer timed out waiting for sidecar reply | Retry / inspect job status |
| `-32099` | `SIDECAR_EXITED` | Sidecar process terminated unexpectedly | Prompt/auto-restart sidecar |

---

## 5. Key Reconciled Method DTO Schemas

### `providers.setSecret` (Write-Only Secret Ingress)
- **Request:** `{ "providerId": "openai" | "anthropic" | "gemini" | "openai-compatible" | "github-token" | "gitlab-token", "secret": "..." }`
- **Response:** `{ "ok": true, "hasSecret": true, "secretHint": "••••7a9f", "storageBackend": "windows-credential-manager" }`
- **Security Invariant:** `secret` is NEVER logged, NEVER persisted in SQLite, and NEVER returned by any RPC method.

### `providers.testConnection` (Reconciles `AppContext.tsx:1086` vs `JsonRpcRouter.cs:112`)
- **Request:** `{ "providerId": "openai" }` *(No `apiKey` or `endpointUrl` passed over RPC! Backend reads persisted config + OS credential store directly.)*
- **Response:** `{ "ok": boolean, "latencyMs": number, "message": string, "mode": "cloud" | "local-http" | "unconfigured" }`

### `privacy.setConsent` (New — Enforces `F-006`)
- **Request:** `{ "scope": "global" | "project", "projectId"?: string, "providerId": string, "allowDiffEgress": boolean, "allowMemoryEgress": boolean }`
- **Response:** `{ "consentId": string, "grantedAt": string }`

### `projects.reindex` & `reviews.run` (Async Non-Blocking Job Start)
- **Request (`projects.reindex`):** `{ "projectId": string }`
- **Request (`reviews.run`):** `{ "prId": string }`
- **Response:** `{ "jobId": string, "status": "queued" }` *(Progress streams via `jobs.progress` notifications; final artifacts fetched via targeted query or `workspace.bootstrap` upon `completed` event.)*

### `system.shutdown` (Graceful Lifecycle)
- **Request:** `{ "timeoutMs": 3000 }`
- **Response:** `{ "ok": true, "walCheckpointed": true, "cancelledJobs": number }`
- **Behavior:** Sidecar cancels active workers, flushes SQLite WAL via `PRAGMA wal_checkpoint(TRUNCATE)`, responds `{ "ok": true }`, and exits cleanly with status `0`.
