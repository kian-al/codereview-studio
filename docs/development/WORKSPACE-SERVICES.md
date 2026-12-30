# Workspace services and storage safety

## Draft for develop from codex/storage-preflight

Protect existing SQLite files before startup. Candidate dbd886bd5090da09258c13095ab46eb9fdd0f528 descends from audit 639b08e0e484b7f70c2c1acae5958fc3d6bc112a. The old host changed all three unknown layouts at versions 0, 1 and 77. It opened SQLite for writes before establishing catalog ownership and compatibility.

F-025 now checks a private snapshot including validated WAL frames before writable access. It refuses unexpected layouts, unsupported versions, corrupt files, ambiguous journals and future databases. Legacy Node and older C# catalogs require separate offline import. Only recognized layouts may migrate. Keep originals and companions together. Never clear a journal to bypass refusal. Cooperating initializers serialize. External file replacement after the last check remains a risk.

AGENT-02 independently passed the three original byte-preservation cases and 17 storage tests. [Storage CI](https://github.com/kian-al/codereview-studio/actions/runs/52839471670) was queued at checkpoint.

## Draft for develop from codex/workspace-services

Review the cumulative candidate 1ae606e51d955d646a7a7f90c3d71e5047f94596. It includes the storage candidate. Coordinate the overlapping drafts before any human integration. Both candidates have independent clearance for public fixture CI only. PR creation is permission-blocked. No automatic integration or release.

The local v2 catalog adds a verified pre-upgrade backup, transactional migration ledger, local-only project fields and persisted limits. Full canonical cutover, FTS and offline legacy import remain pending.

| Local RPC | Current contract |
| --- | --- |
| workspace.bootstrap | Optional limit 1-100 and opaque cursor. Returns summaries, nextCursor, settings, Git runtime, protocolVersion and empty consents. |
| settings.update | tokenBudget 1000-200000 and maxConcurrency 1-8. Worker enforcement pending. |
| projects.updateInstructions | Registered projectId and screened instructions up to 2000 UTF-16 units. Local storage only. |
| git.inspect | Registered projectId only. Returns projectId, headSha, screened branch or null for detached HEAD, and changed relative to import. Does not measure working tree changes. |

These join system.initialize, system.health, system.shutdown and projects.list. The process probe counts reachability. Twenty-five production methods return -32601 and the fixture route remains disabled. See [services CI](https://github.com/kian-al/codereview-studio/actions/runs/52840882461), queued at checkpoint.

### Windows evidence at 1ae606e

Release win-x64 host launcher SHA256 2a456ffe091d7781132f3c44d95ae920cce4489e9a7951c83412eb172300c3d0. The .NET runner reported 45 passes including two Unix-only cases with early returns. unknown_schema_acceptance passed 3, storage_acceptance passed 17 including interrupted DDL, WAL overlays, concurrency and populated upgrade. sidecar_smoke persisted three launches across forced termination with integrity OK. parity_audit confirmed v2 and 8 routes.

Strict TypeScript and build passed. Chrome with a test bridge and real sidecar passed import, credential rejection, persisted limits and instructions, restart and advanced HEAD. Eight unit, 27 offline security/contract/release and 18 Pajamas tests passed. Rust and Tauri await hosted execution.

### Gate owners and next work

- Milestone A remains open on 503380332d372d91837c8092245d8454f1ce4776. Windows Server, Linux and macOS Intel passed earlier. The [ARM64 job](https://github.com/kian-al/codereview-studio/actions/runs/52743420969/job/163242082579) was cancelled before execution. Owner must rerun on available capacity. Agent rerun and PR creation received HTTP 403.
- Windows 11 picker is OWNER QA REQUIRED. Use tests/windows-picker.ps1 with a trusted regular build and record executable hashes, sanitized selection and cancellation evidence. AGENT-02 must review both gates before closure.
- Milestone B continues with durable workspace revisions, isolating remaining host SQL, staged canonical import and Git branch inventory. Validate local metadata without credential exposure. Keep providers, secrets, source indexing and transmission disabled pending separate security reviews.
