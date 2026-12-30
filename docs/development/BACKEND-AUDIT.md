# Milestone B initial backend audit

Audited source [503380332d372d91837c8092245d8454f1ce4776](https://github.com/kian-al/codereview-studio/tree/503380332d372d91837c8092245d8454f1ce4776). The audit branch is codex/backend-parity-audit. Its changes are limited to tests and documentation. No production service or provider is activated.

## Gate decisions

AGENT-02 independently checked the three successful jobs in [run 52743420969](https://github.com/kian-al/codereview-studio/actions/runs/52743420969) and cleared draft review only. Windows Server drove the dialog. Linux and Intel macOS injected fixture paths. All three checked restoration and database integrity. The following gates remain open.

| Gate | Evidence | Owner and action |
| --- | --- | --- |
| macOS ARM64 | [Job 163242082579](https://github.com/kian-al/codereview-studio/actions/runs/52743420969/job/163242082579) had no steps. [Annotations](https://api.github.com/repos/kian-al/codereview-studio/check-runs/163242082579/annotations) report failed acquisition and capacity constraints. Only attempt 1 was available. | An Actions writer must rerun the cancelled job on the original SHA. The integration received HTTP 403. Inspect the new SHA, process exits, two launches, project description and database integrity before crediting this platform. |
| Windows 11 | OWNER QA REQUIRED. The checkout lacks the regular desktop executable. Local Cargo is unavailable. The Actions artifacts contain verification evidence from a ci-webview build. | Windows QA must verify normal-build provenance and both binary hashes independently. Use a disposable interactive profile and the exact project-shell checkout. Run [windows-picker.ps1](../../tests/windows-picker.ps1) with Commit, DesktopHash and BackendHash. Save the sanitized JSON and cropped evidence of cancellation, selected synthetic project and restored settings. Exclude paths and user data. |
| Independent acceptance | Milestone A OPEN | AGENT-02 must evaluate both new results on the tested SHA. Keep production slices blocked pending acceptance. |

## Route reconciliation

The [parity matrix](../architecture/BACKEND-PARITY-MATRIX.md) defines 34 rows including one prohibited release fixture. The 23 Node cases remain a migration reference. The six cases in backend/CodeReviewStudio.Backend/Protocol/JsonRpcRouter.cs belong to a separate legacy executable. The native workflow builds backend/src/ReviewStudio.Host/Program.cs. Its dispatch and the Rust main-window allowlist are separate boundaries.

| Production target | Current Release behavior | Remaining work |
| --- | --- | --- |
| system.initialize | Negotiates protocol and frame limit. Reports Git unavailable and null version. | Probe actual Git readiness with bounded execution. Supply accurate capabilities. |
| system.health | Returns ok and launch count. Reports Git disabled even though inspection can resolve HEAD. | Report actual Git health, migration history, protocol and credential availability. |
| system.shutdown | Checkpoints WAL and drains pending probes. | Verify durable job shutdown and restart recovery once workers exist. |
| projects.list | Returns a projects wrapper with at most 100 records. | Align canonical DTOs, paging and workspace revision semantics. |
| Other 29 production targets | Each returned -32601. See the matrix and explicit probe inventory. | No full workspace bootstrap, import pipeline, Git inspection contract, diff, job, provider, review, rule or consent RPC parity. |
| projects.createFixtureRepo | Rejected with -32601 | Keep outside the production surface. |

Four additional advertised operations are storage.status, system.cancel, projects.inspect and projects.register. The first two support lifecycle probes. The latter two validate and persist local metadata. They do not return a PR or indexing job. Resolve them explicitly before enforcing exact production method equality. Do not silently expand the production matrix or count metadata registration as projects.importLocal.

## Migration risk F-025

The [LLD](../architecture/LLD.md) describes migrations 001 and 002. Neither numbered SQL file nor a canonical migration runner is present. Distinguish the following database shapes before any write.

| Source | Fingerprint and disposition |
| --- | --- |
| server/db.ts | 16 application tables plus schema_migrations, including encrypted_secrets, pull_requests and activity_events. Exclude secrets and vault keys. |
| Legacy C# SqliteStore.cs | Seven application tables plus schema_migrations. Both legacy stores use version 1 and initial_core_schema. Validate all required tables and columns before classification. |
| ReviewStudio.Host | verification.sqlite has startup and a STRICT projects catalog with path, head_sha and description. PRAGMA user_version is 1. The schemaVersion probe reads SQLite schema_version, a different value. |
| Canonical target | Separate codereview-v2.sqlite, versioned checksums, local-only defaults, immutable commit and blob IDs, verified evidence, endpoint consent, durable jobs and transactional knowledge_fts and symbols_fts indexes. |

The host enables WAL and increments startup before ProjectCatalog checks user_version. Version 1 accepts the version without validating the table shape. In disposable fixtures an unfamiliar v0 gained startup and projects and became v1. The unfamiliar v1 gained startup, initialized and returned -32603 on projects.list. Version 77 exited 1 after adding startup. No user database was read or modified.

**First production fix after acceptance.** Classify the existing database read-only before WAL or DDL. Permit creation only for a new or explicitly recognized store. Reject unknown, mixed and newer shapes unchanged. Test a quiesced online backup, staged import, counts, checksums, foreign keys, integrity, activation, rollback and restart. Keep legacy deletion outside migration. Never copy credentials. Extend the acceptance fixture to cover each recognized legacy fingerprint.

## Dependency and service sequence after acceptance

1. Keep Host → Infrastructure → Application → Domain. Move SQL orchestration out of the host into infrastructure. Provide a transaction boundary and enable required per-connection policies. Wire version reporting and Git health to real services.
2. Build the first read slice for typed projects.list and paged workspace.bootstrap. Cap summaries at 100 and envelopes below 2 MiB. Bind cursors to a revision. Exclude raw credentials, demo fields and source blobs. Test the actual stdio and Rust contracts.
3. Add durable job state, cancellation and orphan recovery before projects.importLocal can return projectId, prId and jobId. Resolve commit trees and blobs before indexing or discovering repository instructions. Require explicit rule approval.
4. Keep CredentialLifecycle, OS adapters, consent ledger and source screening offline until scoped OS tests, a migrated consent store, revocation, redaction and network controls are independently verified. Require immutable diff evidence before real PR or MR findings. Retain the Node reference until every retirement criterion passes.

## Reproduction on Windows 11

Fresh Release build with .NET SDK 10.0.401. In the audit checkout run the commands below. Each test uses new temporary data.

```powershell
dotnet test backend/tests/ReviewStudio.Host.Tests -c Release -r win-x64
$hostExe = 'backend/src/ReviewStudio.Host/bin/Release/net10.0/win-x64/codereview-backend.exe'
python tests/parity_audit.py $hostExe
python tests/sidecar_smoke.py $hostExe
python tests/unknown_schema_acceptance.py $hostExe
```

The runner reported 39 passes including two Unix-only early returns. The reachability audit and three-launch crash recovery passed. SQLite 3.50.4 passed integrity after forced termination. The executable SHA256 was e8e05e4e9a291c7a9a66a7c8aa4f1bcf0a14d49f3f116f98a58d8a824404584f. This identifies the local apphost only. It cannot attest the adjacent assemblies or a desktop build. F-025 exited 1 on all three mutation checks. Keep this gate red until the production fix passes. The reachability audit freezes today's gaps and must be revised as capabilities land.
