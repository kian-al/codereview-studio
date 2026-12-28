# ADR-0005: Tree-sitter Code Intelligence & Crash-Recoverable Background Job Worker

- **Status:** Proposed (Pending AGENT-02 Review)
- **Date:** 2026-12-28
- **Owner:** AGENT-01
- **Addresses Findings:** `F-011`, `F-012`, `F-013`, `F-019`

## Context
Code intelligence currently relies on 6 single-line regexes (`server/indexer.ts:108-186`) that miss modern TS/JS, C#, Go, Python, and Rust constructs and still re-parse unchanged files for invariants (`indexer.ts:369`). Indexing and AI reviews run synchronously inside RPC handlers, blocking the event/stdio loop, lacking cancellation, and leaving orphaned `'running'` rows in `background_jobs` after crashes or `start_kill()`.

## Decision
1. **Tree-sitter AST Strategy (`ICodeParser`):** Implement `TreeSitterCodeParser` in `ReviewStudio.Infrastructure` for Tier-1 languages (TypeScript/JavaScript, C#, Go, Python, Rust) with a `FallbackStructuralParser` for SQL/YAML/Markdown/unsupported extensions. Extract accurate symbols, imports, call edges, and invariant guards, persisting them per file blob so unchanged blobs incur zero re-parsing.
2. **Persisted Job State Machine & `HostedJobWorker`:** Enqueue indexing and review work into `background_jobs` (`Queued`), return `{ jobId }` immediately over stdio, and execute asynchronously via a bounded `Channel<Guid>` worker pool with per-job `CancellationTokenSource` (`jobs.cancel`) and push progress notifications (`jobs.progress`).
3. **Deterministic Startup Crash Recovery:** On every sidecar boot, immediately transition any stale `status = 'running'` rows in `background_jobs` to `status = 'interrupted'` so the UI accurately reflects crashed work and allows safe retry.
4. **UUIDv7 Entity Identifiers:** Replace `Date.now()` IDs with `Guid.CreateVersion7()` across runs, scans, jobs, comments, and activity events.

## Consequences
- **Positive:** Responsive desktop UI during large repository indexing and multi-file AI reviews; accurate multi-language symbol and call graphs; deterministic recovery after crashes or power loss.
- **Trade-offs:** Native Tree-sitter grammar DLLs must be bundled cleanly with the `win-x64` self-contained sidecar publish and verified in CI.
