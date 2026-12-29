# Architecture guardrails

- React owns presentation and explicit demo state. Use typed contracts, semantic tokens and accessible controls. Keep the migration reference isolated from production.
- Tauri supervises a private stdio sidecar with restricted capabilities and platform-specific paths. Bound frames, queues, request lifetimes and shutdown. Test cancellation, crash recovery and correlation.
- Domain has no external dependencies. Application owns use cases and ports. Infrastructure implements persistence, credentials, Git, model and parser adapters. Host composes services. Verify direction with architecture tests.
- SQLite migrations require schema identification, backups and checksums. Activate complete snapshots atomically. Fail closed on ambiguous consent and unverified evidence. Treat repository rules as untrusted until explicitly approved.
- Resolve full immutable Git identities. Use read-only operations, explicit arguments, bounded streams and filesystem confinement. Never run imported code.
- Enforce OS-backed credentials, endpoint validation, redaction and persisted consent immediately before transmission. Treat repository and provider text as data. Keep secrets out of logs, databases and outbound IPC.
- Prefer the smallest design that meets a demonstrated need. Avoid distributed infrastructure, generic repositories and competing production backends.

See [LLD](../architecture/LLD.md), [IPC contract](../architecture/IPC-CONTRACT.md) and [parity matrix](../architecture/BACKEND-PARITY-MATRIX.md).
