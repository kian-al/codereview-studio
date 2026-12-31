# Security and desktop verification

> [Current integration evidence](../development/IMPORT-GATE.md) for fac003089755358ca3b84b155c969892a830dc8d supersedes prior queue and import status. All four platforms passed on e2c93fc. Nine of 33 production RPC routes respond. Windows 11 owner QA remains open.

## Hosted evidence

The owner is creating the [native validation draft](https://github.com/kian-al/codereview-studio/compare/develop...codex/native-validation?expand=1). At this checkpoint, GitHub returned no matching PR or workflow run for `58592ea49f4da653148fec7fd0d7069d303bc0ac`. Remote main and develop remained at `8d35761c5edd1d4fb12ea3bd1e95bd2eeb415764`.

| Runner | First failure | Evidence |
| --- | --- | --- |
| Windows 2025 | No run | No WebView session or restart result |
| Ubuntu 24.04 | No run | No compilation or installation result |
| macOS 15 | No run | No compilation or installation result |

AGENT-01 must verify the head and base, record PR number, workflow ID, attempt and runner, download job logs and retained evidence to private storage, and diagnose the first failing step before suggesting CI corrections. Never place raw secrets, customer data or unreviewed logs into Git. Keep installed smoke tests separate from compilation and from the Windows diagnostic window. Never update the original PR head with an unrelated candidate.

## Reference security work package

Local branch `codex/security-boundaries` in crs-boundaries at `0648b277a5c5a2d8d7bc3e9d5d1d1f108303ac1e`. Parent work includes the original diagnostic tests. AGENT-02 approved this SHA for reference hardening. The original security checks moved from 1/6 to 6/6. All 10 boundary checks passed independently. The 8 functional tests and strict TypeScript passed independently at `6e685099b6f91809dc1c3947c00d838ff0fbc15f`. The only subsequent change strengthened an offline DNS test. The final Vite build passed with a legacy config warning.

| Boundary | Confirmed cause | Change and regression |
| --- | --- | --- |
| Repository to local filesystem | Lexical checks followed links | Reject links in path components and guard package reads. Test junctions and descendants. A concurrent filesystem swap remains outside this check. Production indexing must use immutable Git blobs. |
| Provider to network | HTTP accepted for cloud origins | Require allowlisted HTTPS origins with no credentials, query, fragment or custom port. Restrict HTTP fixtures to numeric IPv4 loopback on nonprivileged ports. |
| Redirect handling | Default fetch behavior could change origin | Reject redirects in fixture fetch and refuse non-success responses on the direct TLS path. Check fetch options offline. |
| Provider to caller | Malformed endpoint and upstream text echoed | Use fixed errors. Verify synthetic markers do not escape. |
| Repository to prompt | Enabled repository rules became instructions | Disable discovery, reject toggle and provenance changes, filter historical rows and exclude repository metadata from privileged prompts. Require explicit revision approval in production. |
| Database to credentials | Vault created or consumed a colocated key | Disable reference persistence without an injected fixture key. Preserve existing files without reading the adjacent key. The new test failed before correction and now passes. No key rotation or data migration was attempted. |
| DNS to socket | Hostname filtering alone did not constrain resolved addresses | Validate all IPv4 answers during the TLS connection and select a validated address. Reject mixed public and private answers. Gemini remains unavailable pending an equivalent adapter. |

Reproduce with Node 24, `node --test server/*.test.mjs`, then the reference lockfile's `npm ci --legacy-peer-deps --ignore-scripts --no-audit --no-fund`, `npm run lint -- --strict`, `npm test` and `npm run build`. Use disposable data only. Do not mix this branch with the later frontend lockfile. No live cloud testing was performed. These deterministic findings establish no general provider or security approval.

## Native scope

The separate protocol branch builds on the original hosted candidate. At `600695465f648ea5c43284f167f190cd47125e63` AGENT-02 independently passed seven .NET process tests and two client tests and approved isolated testing only. The host supports bounded storage workers, explicit cancellation, timeout, saturation, duplicate ID rejection and checkpoint shutdown. The React checks require consistent health and storage launch counters. The desktop capability surface excludes general provider and shell access. A fixture client test cannot establish desktop execution.

Reproduce with `dotnet test backend/tests/ReviewStudio.Host.Tests -c Release` and `node --test tests/nativeStorage.test.mjs`. For the protocol branch use its own `npm ci --ignore-scripts --no-audit --no-fund`. Rust, Cargo and Tauri CLI are absent locally. Require a reviewed Cargo lock and NuGet locks, platform-specific binary discovery, direct runtime cancellation and shutdown tests, folder selection and installed package verification. Gate 2.5 and Epic 1 remain open.

Local branch `codex/native-protocol` in crs-protocol at `af66c902b44813174aae240962330dde8076a790`. AGENT-02 approved isolated hosted testing only. The final SHA passed seven local .NET Release process tests, three simulated client tests, strict TypeScript and the Vite build. The independent seven-test .NET run used the identical backend at 6006954. AGENT-02 passed the three client tests at 9414bf7 before the final Rust-only change.

The candidate routes bounded NDJSON replies to per-request channels, reserves checkpoint capacity and rejects early shutdown acknowledgment. The Rust regression cases remain unexecuted. Dropping an in-flight call retires its session and can fail other callers. The .NET cancellation command is tested directly, not exposed to the WebView. Notifications, full typed production routes, project operations, native folder selection, installed smoke coverage and verified restart under load remain outstanding. Only system.health and storage.status probes are exposed through the native RPC command.

## Ownership

- Owner provides the draft and authorizes runner access where needed.
- AGENT-01 verifies the draft head, preserves evidence and coordinates fixes on isolated branches.
- AGENT-TAURI and AGENT-DOTNET verify cross-process concurrency, malformed frames, deadline recovery, crash/restart and shutdown under load. A cooperative deadline cannot interrupt every blocked OS operation.
- Backend and security owners implement OS credential storage and source consent. Assess existing vault migration separately with owner approval. Do not delete keys or legacy records.
- AGENT-02 must review every changed candidate at its exact SHA. No automatic integration or publication.
