# CodeReview Studio — Node-to-.NET Backend Feature Parity Matrix

> [Current integration evidence](../development/IMPORT-GATE.md) for fac003089755358ca3b84b155c969892a830dc8d supersedes prior queue and import status. All four platforms passed on e2c93fc. Nine of 33 production RPC routes respond. Windows 11 owner QA remains open.


**Document Owner:** AGENT-01 (Principal Software Architect & Lead Developer)  
**Phase:** R2 — Architecture Recovery Design  
**Migration Rule:** The Node.js reference backend (`server/*.ts`) MUST NOT be deleted until every row below reaches **VERIFIED IN .NET 10** and passes the automated stdio parity suite.

---

## Active host at 5033803

[Release audit and migration evidence](../development/BACKEND-AUDIT.md) supersede legacy implementation statuses. The active router is ReviewStudio.Host/Program.cs. The old C# column describes CodeReviewStudio.Backend only. Target rows remain unchanged.

## 1. Complete RPC Operation Parity Matrix

The 23 existing Node.js RPC operations (from `server/rpcHandler.ts:117-217`), plus existing C#-only operations and required new operations for security/lifecycle compliance, are tracked below.

| # | Canonical RPC Method | Node Ref (`server/rpcHandler.ts`) | Legacy C# (`JsonRpcRouter.cs`) | Target `.NET 10` Application Handler | Contract Delta / Breaking Fix Required | Required Verification Test |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | `system.health` | VERIFIED (`:118`) | PARTIAL (`:55`) | `Features/System/GetHealthQuery` | Align `migrationsApplied` + `migrations[]` + `osCredentialBackend` + `protocolVersion` | `SystemRpcContractTests.Health` |
| 2 | `system.shutdown` | NOT IMPLEMENTED | NOT IMPLEMENTED | `Features/System/ShutdownCommand` | **NEW**: Graceful worker drain + SQLite WAL checkpoint before exit (`F-013`) | `LifecycleTests.GracefulShutdown` |
| 3 | `workspace.bootstrap` | VERIFIED (`:127`) | **MISSING** | `Features/Workspace/GetWorkspaceBootstrapQuery` | Remove `mockApiKey` field from live DTO; add consent summaries and protocolVersion. Keep bootstrap below 2 MiB | `WorkspaceBootstrapTests` |
| 4 | `projects.list` | Implicit via bootstrap | PARTIAL (`:62`) | `Features/Projects/ListProjectsQuery` | Replace untyped `Dictionary` with typed `ProjectDto[]` | `ProjectsRpcTests.List` |
| 5 | `projects.importLocal` | VERIFIED (`:130`) | STUB (`:63`) | `Features/Projects/ImportLocalProjectCommand` | Full commit-anchored import: inspect Git, discover committed rules, enqueue index job, extract diff | `ImportLocalProjectIntegrationTests` |
| 6 | `projects.createFixtureRepo` | VERIFIED (`:133`) | **INTENTIONALLY OMITTED IN RELEASE** | Dev/Test-only helper (disabled in Release Host) | Move out of production RPC (`F-017`); keep strictly in integration test harness | `HostSecurityTests.FixtureRpcDisabledInRelease` |
| 7 | `projects.refreshDiff` | VERIFIED (`:136`) | **MISSING** | `Features/Projects/RefreshProjectDiffCommand` | Support explicit `baseRef`/`headRef` + working-tree overlay flag | `GitDiffRefreshTests` |
| 8 | `projects.syncRemote` | IMPL/UNVERIFIED (`:139`) | **MISSING** | `Features/Projects/SyncRemotePullRequestsCommand` | Read GH/GL PAT from OS `ICredentialStore`; enforce timeouts & SSRF allowlist | `RemoteGitSyncMockHttpTests` |
| 9 | `projects.reindex` | VERIFIED (`:142`) | **MISSING** | `Features/Indexing/EnqueueReindexCommand` | Commit-anchored delta index via Tree-sitter + FTS5; non-blocking job returning `jobId` | `CommitAnchoredIndexingTests` |
| 10 | `projects.detectStale` | VERIFIED (`:145`) | **MISSING** | `Features/Projects/DetectStaleFilesQuery` | Compare target branch `HEAD` commit tree OID vs `indexed_tree_oid` + dirty working-tree count | `StaleDetectionTests` |
| 11 | `projects.updateBranch` | VERIFIED (`:148`) | **MISSING** | `Features/Projects/UpdateProjectBranchCommand` | Validate branch with `GitRef` value object + verify branch exists (`F-018`) | `UpdateBranchValidationTests` |
| 12 | `projects.updateInstructions` | VERIFIED (`:151`) | **MISSING** | `Features/Projects/UpdateProjectInstructionsCommand` | Persist custom instructions with length/sanitization validation | `ProjectsRpcTests.UpdateInstructions` |
| 13 | `git.inspect` | Implicit | PARTIAL (`:64`) | `Features/Projects/InspectGitRepoQuery` | Return full stack detection, branches, remote host, HEAD commit | `GitCliAdapterTests.Inspect` |
| 14 | `rules.discover` | VERIFIED (`:157`) | **MISSING** | `Features/Rules/DiscoverRepositoryRulesCommand` | Read rule files from committed Git tree (`SECURITY.md`, `ARCHITECTURE.md`, `CONTRIBUTING.md`, `AGENTS.md`, `.cursorrules`, `RULES.md`, `tsconfig.json`, `.editorconfig`) | `RuleDiscoveryTests` |
| 15 | `rules.toggle` | VERIFIED (`:160`) | **MISSING** | `Features/Rules/ToggleRuleCommand` | Toggle only approved or user-authored rules. Reject pending enablement. | `RulesCrudTests` |
| 16 | `rules.upsert` | VERIFIED (`:163`) | **MISSING** | `Features/Rules/UpsertRuleCommand` | Validate syntax and glob. Preserve server-owned provenance and invalidate approval on changes. | `RulesCrudTests` |
| 17 | `rules.delete` | VERIFIED (`:166`) | **MISSING** | `Features/Rules/DeleteRuleCommand` | Return `NotFound` error if missing | `RulesCrudTests` |
| 18 | `reviews.run` | VERIFIED (`:169`) | **MISSING** | `Features/Reviews/EnqueueReviewCommand` + `ReviewPipeline` | Enforce `SourceTransmissionPolicy`, FTS5+Graph context, secret redaction, immutable snapshot evidence validation | `ReviewPipelineEndToEndTests` |
| 19 | `findings.updateStatus` | VERIFIED (`:176`) | **MISSING** | `Features/Findings/UpdateFindingStatusCommand` | Enforce valid `FindingStatus` enum transitions | `FindingsTriageTests` |
| 20 | `comments.add` | VERIFIED (`:182`) | **MISSING** | `Features/Findings/AddInlineCommentCommand` | Validate PR existence, non-empty body, positive line number, UUIDv7 ID | `InlineCommentsTests` |
| 21 | `providers.update` | VERIFIED (`:190`) | **MISSING** | `Features/Providers/UpdateProviderCommand` | Validate `endpointUrl` via `ISafeEndpointValidator` BEFORE saving (`F-015`) | `ProviderConfigTests` |
| 22 | `providers.setSecret` | VERIFIED (`:196`) | **MISSING** | `Features/Providers/SetProviderSecretCommand` | Store strictly in OS `ICredentialStore` (CredMan/Keychain/SecretSvc), return presence only (`F-005`) | `OsCredentialStoreTests` |
| 23 | `providers.deleteSecret` | VERIFIED (`:202`) | **MISSING** | `Features/Providers/DeleteProviderSecretCommand` | Delete from OS `ICredentialStore` | `OsCredentialStoreTests` |
| 24 | `providers.testConnection` | VERIFIED (`:206`) | BROKEN SIG (`:65`) | `Features/Providers/TestProviderConnectionCommand` | Accept `{ providerId }` ONLY (read stored endpoint & OS secret inside backend — fixes `F-003` & `F-005`) | `ProviderGatewayHttpTests` |
| 25 | `providers.listModels` | NOT IMPLEMENTED | NOT IMPLEMENTED | `Features/Providers/ListProviderModelsQuery` | **NEW**: Live model discovery via `/v1/models` or Ollama `/api/tags` (`F-014`) | `ProviderModelDiscoveryTests` |
| 26 | `settings.update` | VERIFIED (`:209`) | **MISSING** | `Features/Settings/UpdateSettingsCommand` | Enforce bounds on `tokenBudget` & `maxConcurrency` | `SettingsUpdateTests` |
| 27 | `privacy.setConsent` | NOT IMPLEMENTED | NOT IMPLEMENTED | `Features/Settings/RecordTransmissionConsentCommand` | **NEW**: Persists/revokes explicit cloud source transmission consent (`F-006`) | `SourceTransmissionPolicyTests` |
| 28 | `jobs.list` | VERIFIED (`:212`) | PARTIAL (`:66`) | `Features/Jobs/ListJobsQuery` | Typed `BackgroundJobDto[]` including `interrupted`/`cancelled` states | `BackgroundJobRecoveryTests` |
| 29 | `jobs.cancel` | NOT IMPLEMENTED | NOT IMPLEMENTED | `Features/Jobs/CancelJobCommand` | **NEW**: Signals active job `CancellationTokenSource` (`F-012`) | `BackgroundJobCancellationTests` |
| 30 | `system.initialize` | NEW | MISSING | `Features/System/InitializeCommand` | Protocol negotiation, Git health, backend and capability metadata | `InitializationContractTests` |
| 31 | `prs.getDiff` | Embedded in bootstrap | MISSING | `Features/Reviews/GetDiffQuery` | Snapshot-bound paginated diff | `DiffPageContractTests` |
| 32 | `intelligence.getProjectGraph` | Embedded in bootstrap | MISSING | `Features/Intelligence/GetProjectGraphQuery` | Snapshot-bound graph and knowledge pages | `GraphPageContractTests` |
| 33 | `jobs.get` | NEW | MISSING | `Features/Jobs/GetJobQuery` | Recover state and typed result after reconnect | `JobReconciliationTests` |
| 34 | `rules.approve` | NEW | MISSING | `Features/Rules/ApproveDiscoveredRuleCommand` | Explicit user decision bound to the displayed revision | `RuleTrustTierTests` |

### Live contract and migration checks

F-027 requires `projects.importLocal` to accept `repoPath` and optional description. Resolve selection from returned project and PR IDs after refresh. Replace stale `totalSymbols` and `removedFiles` reads with `symbolsCount` and `deletedFiles`. Replace `aiError` assumptions with `aiProviderUsed` and `aiProviderNote`. Display partial failures without reporting AI success. Test with frontend contract fixtures and live Settings coverage for GitHub and GitLab token entry and deletion through existing provider methods. The Node column records reference behavior and does not establish .NET parity.

For F-025, fingerprint the two v1 schemas, take a verified `.sqlite.bak` backup and stage the separate v2 database before activation. Verify checksums and rollback on failure. Legacy secrets and vault keys stay outside the new store. Require re-entry into OS storage and explicit owner approval for legacy cleanup.

## 2. Subsystem Parity Summary

| Subsystem | Node Reference | Legacy C# | Parity Gap | Cutover Blocker? |
| --- | --- | --- | --- | --- |
| SQLite Migrations + WAL | 16 tables (no FTS5) | 7 tables (incompatible v1) | Full canonical schema + FTS5 + `transmission_consents` | **YES** |
| Credential Storage | AES-256-GCM + `.vault.key` | None (plaintext param) | Native Windows CredMan + macOS/Linux adapters | **YES** |
| Local Git & Diff | Working-tree + CLI | `rev-parse` only | Commit-anchored tree/blobs + unified diff parser | **YES** |
| Remote GitHub / GitLab | REST v3/v4 (no timeout) | None | Hardened `HttpClient` adapters with timeouts & PAT from OS vault | **YES** |
| Code Intelligence | Regex (TS/JS/Go/Py/C#/Rs) | None | Tree-sitter native AST parser + fallback + delta storage | **YES** |
| Rule Discovery | Disk markdown/tsconfig | None | Commit-anchored rule discovery | **YES** |
| Context Retrieval | Arbitrary `LIMIT 30` | None | SQLite FTS5 BM25 + 2-hop dependency graph + token budget | **YES** |
| AI Provider Gateway | 5 providers (env Gemini, AI Studio UA) | Test-only (SSRF gap) | All 5 providers, user-supplied keys, SSRF-hardened, dynamic models | **YES** |
| Source Transmission Consent | Missing (dead privacy toggles) | None | Backend-enforced `SourceTransmissionPolicy` + consent table | **YES** |
| Static Security Analyzer | 6 regex rules + partial redactor | None | Expanded SAST rules + comprehensive prompt secret redactor | **YES** |
| Evidence Validator | Mutable disk + empty bypass | None | Immutable `ReviewSnapshot` validator rejecting empty evidence | **YES** |
| Background Jobs | Sync in-request log only | Table only | `Channel` worker + cancellation + startup orphan recovery + push progress | **YES** |

---

## 3. Node Backend Retirement Criteria

`server.ts` and `server/*.ts` may ONLY be deleted after ALL of the following gates pass:
1. All 33 production RPC methods including `rules.approve` in Section 1 (excluding test-only `projects.createFixtureRepo`) are implemented in `ReviewStudio.*` and pass automated xUnit integration tests. Assert exact equality between the production router method set and the matrix excluding only `projects.createFixtureRepo`.
2. The native G2.5 startup, folder selection, SQLite restart and shutdown checkpoint has independent approval.
3. The full 18-step end-to-end vertical slice passes against the compiled `.NET 10` stdio sidecar (`codereview-backend.exe`) on Windows. Verify the supported Linux and macOS builds separately before cross-platform release.
4. Native Tauri 2 desktop app boots, imports a real Git repo, indexes into SQLite + FTS5, survives full desktop exit and restart, executes a consent-gated review, and displays evidence-verified findings with zero console or IPC errors.
5. **AGENT-02** issues formal independent review sign-off on parity and security gates.
