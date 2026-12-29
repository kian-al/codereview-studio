# ADR-0002: Typed JSON-RPC 2.0 over Private Stdio IPC (Zero Open Production Sockets)

- **Status:** Proposed (Pending AGENT-02 Review)
- **Date:** 2026-12-28
- **Owner:** AGENT-01
- **Addresses Findings:** `F-003`, `F-004`, `F-013`

## Context
The current codebase exposes an unauthenticated Express JSON-RPC endpoint bound to `0.0.0.0:3000` (`server.ts:50`), allowing LAN or DNS-rebinding exploitation. Meanwhile, the Tauri 2 stdio bridge (`src-tauri/src/lib.rs:93-146`) and frontend client (`src/services/rpcClient.ts:31-41`) have incompatible parameter and response contracts (`paramsJson` vs `params`; double `JSON.parse`), omit response `id` correlation, serialize all calls behind a single `Mutex`, and abruptly kill the sidecar on exit.

## Decision
1. Use **NDJSON-framed JSON-RPC 2.0 over private `stdin`/`stdout` pipes** between Tauri 2 (Rust) and `.NET 10` (`ReviewStudio.Host`) as the sole production IPC transport, opening **zero TCP sockets** in desktop production builds.
2. Standardize `rpc_call(method: String, params: Value)` directly between TypeScript and Rust (eliminating `paramsJson` stringification and double parsing) as specified in `docs/architecture/IPC-CONTRACT.md`.
3. Implement an asynchronous Rust `SidecarManager` multiplexer with a dedicated stdout reader task, `id`-keyed `oneshot` response routing, server-to-client push notifications (`jobs.progress` → Tauri event `crs://rpc-notification`), per-request timeouts, and a graceful `system.shutdown` handshake before process termination.
4. Reserve `.NET 10` `stdout` exclusively for JSON-RPC frames; route all logs to `stderr`.
5. Keep the Node reference read-only. Any separately authorized transitional HTTP harness must bind strictly to `127.0.0.1` with `Host`/`Origin` validation and a per-boot `X-CRS-Session-Token`.

6. **Handshake and framing (F-028).** Require `system.initialize` first. Negotiate protocol version and frame limit, report backend version, Git status, application data directory, credential backend and capabilities. Reject incompatible versions. Bound bytes during reads in both directions, cap JSON depth at 32 and reject unknown security parameters. Validate IDs before conversion and isolate malformed frames. Never relay raw exception text.
7. **Dispatch.** The Host admits bounded concurrent tasks without awaiting handlers in the read loop. Reserve capacity for health, cancellation and shutdown. Serialize writes and correlate each response. Keep bootstrap below 2 MiB with summaries only. Fetch details through `jobs.get`, `prs.getDiff` and `intelligence.getProjectGraph`.
8. **Native interaction (F-033).** Use asynchronous folder selection with a callback and oneshot channel. If a platform requires blocking selection, isolate it on a blocking worker. Verify IPC stays responsive while the picker is open.

## Consequences
- **Positive:** Eliminates local network/CSRF/DNS-rebinding attack surface in production; enables non-blocking concurrent UI calls alongside background indexing/reviews; eliminates guaranteed Tauri runtime crashes.
- **Trade-offs:** Requires disciplined stdout isolation in `.NET 10` and cross-language golden contract tests across TypeScript, Rust, and C#.
