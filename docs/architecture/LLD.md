# CodeReview Studio — Low-Level Architecture Design (LLD)

**Document Owner:** AGENT-01 (Principal Software Architect & Lead Developer)  
**Phase:** R2 — Architecture Recovery Design  
**Target Stack:** `.NET 10 LTS` (`net10.0`), `Tauri 2`, `SQLite + FTS5`, `React 19 + TypeScript`

---

## 1. Solution & Project Structure

```text
backend/
├── CodeReviewStudio.sln
├── Directory.Build.props                    # net10.0, Nullable=enable, TreatWarningsAsErrors=true
├── src/
│   ├── ReviewStudio.Domain/                 # Pure domain model (0 external NuGet packages)
│   │   ├── Common/
│   │   │   ├── Result.cs                    # Result<T> & DomainError (no exception-driven control flow)
│   │   │   ├── EntityId.cs                  # Strongly typed IDs backed by Guid.CreateVersion7()
│   │   │   └── Clock.cs                     # TimeProvider abstraction usage
│   │   ├── Projects/
│   │   │   ├── Project.cs                   # Aggregate root: repo metadata, target branch, index state
│   │   │   ├── ProjectRule.cs               # Rule entity + scope/severity validation
│   │   │   └── GitRef.cs                    # Value object enforcing strict safe Git ref grammar
│   │   ├── Intelligence/
│   │   │   ├── IndexedBlob.cs               # Commit-anchored file blob snapshot (path, blobOid, symbols)
│   │   │   ├── KnowledgeItem.cs             # Architecture, invariant, symbol, document records
│   │   │   └── DependencyGraph.cs           # Nodes & directed edges
│   │   ├── Reviews/
│   │   │   ├── PullRequest.cs               # Aggregate root: diff snapshot, comments, review runs
│   │   │   ├── ReviewRun.cs                 # Immutable execution record (tokens, cost, status)
│   │   │   ├── ReviewFinding.cs             # Finding entity + triage status transition rules
│   │   │   ├── EvidenceVerificationPolicy.cs# Immutable snapshot verification rules
│   │   │   └── SourceTransmissionPolicy.cs  # Backend-enforced cloud egress consent & privacy rules
│   │   ├── Providers/
│   │   │   ├── ProviderProfile.cs           # Provider config (no plaintext secret property)
│   │   │   └── TransmissionConsent.cs       # Explicit consent entity (global / per-project)
│   │   └── Jobs/
│   │       └── BackgroundJob.cs             # Job State Machine (Queued->Running->Completed/Failed/Cancelled/Interrupted)
│   │
│   ├── ReviewStudio.Application/            # Feature-based Vertical Slices (depends ONLY on Domain)
│   │   ├── Abstractions/                    # Explicit Ports ONLY (no generic IRepository<T>)
│   │   │   ├── Persistence/
│   │   │   │   ├── IProjectRepository.cs    # Meaningful aggregate repository
│   │   │   │   ├── IPullRequestRepository.cs# Meaningful aggregate repository
│   │   │   │   ├── IJobRepository.cs
│   │   │   │   └── IWorkspaceReadQueries.cs # Query Objects for bootstrap & FTS5 context retrieval
│   │   │   ├── Security/
│   │   │   │   ├── ICredentialStore.cs      # OS-backed write/read/delete and presence checks
│   │   │   │   └── ISafeEndpointValidator.cs
│   │   │   ├── Git/
│   │   │   │   ├── ILocalGitAdapter.cs
│   │   │   │   └── IRemoteGitAdapter.cs     # GitHub / GitLab strategies
│   │   │   ├── Intelligence/
│   │   │   │   ├── ICodeParser.cs           # Tree-sitter / fallback strategy
│   │   │   │   └── IContextRetriever.cs     # FTS5 + Dependency Graph hybrid retriever
│   │   │   └── Providers/
│   │   │       └── IAiProviderAdapter.cs    # Provider strategy (OpenAI, Anthropic, Gemini, Ollama, OpenAI-Compat)
│   │   ├── Features/
│   │   │   ├── System/                      # InitializeCommand, GetHealthQuery, ShutdownCommand
│   │   │   ├── Workspace/                   # GetWorkspaceBootstrapQuery, GetDiffQuery, GetProjectGraphQuery
│   │   │   ├── Projects/                    # ImportLocalProjectCommand, RefreshDiffCommand, SyncRemoteCommand, UpdateBranchCommand, UpdateInstructionsCommand, DetectStaleQuery
│   │   │   ├── Indexing/                    # EnqueueReindexCommand, IndexingPipeline (commit-anchored delta)
│   │   │   ├── Rules/                       # DiscoverRulesCommand, UpsertRuleCommand, ToggleRuleCommand, DeleteRuleCommand
│   │   │   ├── Reviews/                     # EnqueueReviewCommand, ReviewPipeline (Policy->Context->Redact->Analyze->Validate->Persist)
│   │   │   ├── Findings/                    # UpdateFindingStatusCommand, AddInlineCommentCommand
│   │   │   ├── Providers/                   # UpdateProviderCommand, SetSecretCommand, DeleteSecretCommand, TestConnectionCommand, ListModelsQuery
│   │   │   ├── Settings/                    # UpdateSettingsCommand, RecordTransmissionConsentCommand
│   │   │   └── Jobs/                        # ListJobsQuery, GetJobQuery, CancelJobCommand, RecoverOrphanedJobsCommand
│   │   └── DependencyInjection.cs
│   │
│   ├── ReviewStudio.Infrastructure/         # Concrete Adapters (depends on Application & Domain)
│   │   ├── Persistence/
│   │   │   ├── SqliteConnectionFactory.cs   # WAL, busy_timeout=5000, foreign_keys=ON
│   │   │   ├── SqliteMigrationRunner.cs     # Embedded numbered SQL migrations (001, 002, ...)
│   │   │   ├── ISqliteTransactionScope.cs   # Infrastructure-local transaction delegate
│   │   │   ├── SqliteTransactionScope.cs          # Transaction scoping + SemaphoreSlim write gate
│   │   │   ├── Repositories/                # ProjectRepository, PullRequestRepository, JobRepository
│   │   │   └── Queries/                     # WorkspaceBootstrapQuery, Fts5HybridContextRetriever
│   │   ├── Security/
│   │   │   ├── WindowsCredentialStore.cs    # P/Invoke advapi32 CredWriteW/CredReadW/CredDeleteW
│   │   │   ├── FallbackKeyringStore.cs      # macOS Keychain / Linux Secret Service adapters
│   │   │   ├── SafeHttpEndpointValidator.cs # DNS-resolved IP + redirect-disabled SocketsHttpHandler
│   │   │   └── PromptSecretRedactor.cs      # Comprehensive secret pattern & entropy redactor
│   │   ├── Git/
│   │   │   ├── GitCliAdapter.cs             # ArgumentList, git ls-tree, git cat-file --batch, git diff
│   │   │   ├── UnifiedDiffParser.cs
│   │   │   ├── GitHubRestAdapter.cs         # Allowlisted api.github.com + timeout + pagination
│   │   │   └── GitLabRestAdapter.cs         # Allowlisted gitlab.com/api/v4 + timeout
│   │   ├── Intelligence/
│   │   │   ├── TreeSitterCodeParser.cs      # Native Tree-sitter bindings (TS/JS, C#, Go, Py, Rust)
│   │   │   ├── FallbackStructuralParser.cs  # Safe fallback for SQL/YAML/Markdown/unsupported
│   │   │   └── RepositoryRuleDiscoverer.cs  # Reads committed rule files (SECURITY.md, ARCHITECTURE.md, etc.)
│   │   ├── Providers/
│   │   │   ├── OpenAiProviderAdapter.cs
│   │   │   ├── AnthropicProviderAdapter.cs
│   │   │   ├── GeminiProviderAdapter.cs     # User-supplied key via x-goog-api-key; no AI Studio UA
│   │   │   ├── OllamaProviderAdapter.cs
│   │   │   └── OpenAiCompatibleAdapter.cs
│   │   ├── StaticAnalysis/
│   │   │   └── StaticSecurityAnalyzer.cs    # Deterministic SAST (CWE-89/78/208/798/79/327 + domain checks)
│   │   └── Jobs/
│   │       └── HostedJobWorker.cs           # Bounded Channel<Guid> + per-job CancellationTokenSource
│   │
│   └── ReviewStudio.Host/                   # Thin Executable Sidecar (Composition, IPC, Lifecycle)
│       ├── Program.cs                       # DI composition + startup migration + orphan recovery + stdio host
│       ├── Rpc/
│       │   ├── StdioJsonRpcServer.cs        # Concurrent reader/writer loop with serialized stdout lock
│       │   ├── RpcMethodRegistry.cs         # Strongly typed method dispatch (source-gen System.Text.Json)
│       │   ├── RpcErrorMapper.cs            # Maps DomainError / ValidationError -> JSON-RPC error codes
│       │   └── RpcNotificationEmitter.cs    # Emits jobs.progress & system.ready notifications
│       └── Contracts/                       # Strongly typed Request/Response sealed records
│
└── tests/
    ├── ReviewStudio.Domain.Tests/           # Pure unit tests (policies, state machines, validator)
    ├── ReviewStudio.Application.Tests/      # Vertical slice tests with fake ports
    ├── ReviewStudio.Infrastructure.Tests/   # Real SQLite+FTS5, real Git fixture repos, local HTTP provider
    ├── ReviewStudio.Architecture.Tests/     # NetArchTest dependency & coding rule enforcement
    └── ReviewStudio.Host.ContractTests/     # Stdio JSON-RPC golden contract & crash recovery tests
```

---

## 2. Design Pattern Governance (Justified vs. Explicitly Prohibited)

| Pattern | Status | Concrete Justification in CodeReview Studio |
| --- | --- | --- |
| **Adapter** | **ADOPTED** | Wraps Git CLI, GitHub/GitLab APIs, OS Credential Manager, SQLite, and Tree-sitter behind stable ports. |
| **Strategy** | **ADOPTED** | Swaps AI provider implementations (`IAiProviderAdapter` by `ProviderId`), remote Git hosts (`GitHub` vs `GitLab`), and language parsers (`ICodeParser`). |
| **Pipeline** | **ADOPTED** | `ReviewPipeline` (Consent → Context → Redact → Static+AI → EvidenceValidate → Persist) and `IndexingPipeline` (Snapshot → DeltaHash → Parse → Graph → FTS5). |
| **State Machine** | **ADOPTED** | `BackgroundJob` lifecycle (`Queued`, `Running`, `Completed`, `Failed`, `Cancelled`, `Interrupted`) and `ReviewFinding` triage transitions. |
| **Result Pattern** | **ADOPTED** | `Result<T>` + typed `DomainError` codes map cleanly to JSON-RPC error codes without exception-driven flow control. |
| **Lightweight CQRS** | **ADOPTED** | Separates write Commands (using aggregate ports for atomic writes) from read Queries (direct optimized SQL/FTS5 Query Objects). **No MediatR**—direct constructor-injected command/query handlers. |
| **Aggregate Repositories** | **ADOPTED** | Only for meaningful aggregates (`IProjectRepository`, `IPullRequestRepository`, `IJobRepository`), NOT one generic repository per table. |
| **Query Objects** | **ADOPTED** | `WorkspaceBootstrapQuery`, `Fts5HybridContextRetriever`, `ProjectIntelligenceQuery` execute lean read-only SQL projections. |
| **Explicit transaction scope** | **ADOPTED** | `ISqliteTransactionScope` coordinates atomic SQLite `BEGIN IMMEDIATE` transactions across relational + FTS5 tables. |
| **Dependency Injection** | **ADOPTED** | Standard `Microsoft.Extensions.DependencyInjection` wired once in `ReviewStudio.Host/Program.cs`. |
| **Generic `IRepository<T>`** | **PROHIBITED** | Obscures aggregate boundaries and causes leaky abstractions over SQLite/FTS5. |
| **MediatR / Message Bus** | **PROHIBITED** | Unnecessary indirection in a single-process modular monolith; explicit handler injection is faster, clearer, and AOT/trimming-friendly. |
| **Event Sourcing / Microservices** | **PROHIBITED** | Over-engineered for a local desktop SQLite workspace; adds operational complexity with zero user benefit. |

---

## 3. Canonical SQLite + FTS5 Schema Design

All schema evolution is owned solely by `ReviewStudio.Infrastructure/Persistence/Migrations/`.

**Legacy upgrade (F-025).** Use `codereview-v2.sqlite` under the per-user app data root, outside repositories. On Windows use `%LOCALAPPDATA%/CodeReviewStudio/data` with user-only ACLs. Identify legacy Node and C# v1 by required table and column fingerprints before migration. Refuse mixed or unknown schemas. Quiesce legacy writers and create an integrity-checked `.sqlite.bak` via SQLite online backup. Import supported records into a fresh staging file, verify counts, referential integrity and checksums, then atomically activate. Preserve the prior DB on failure. Never copy legacy secrets into the new database. Prompt for credential re-entry and retain protected legacy data until owner-approved cleanup. Store SHA-256 migration checksums, reject drift and test restart and rollback.

**Startup health.** Probe Git before repository operations. Expose `gitAvailable` and `gitVersion` through initialization and health, with setup guidance when missing.

**Write ownership.** Infrastructure implements `ISqliteTransactionScope.ExecuteAsync` using a fresh connection, explicit transaction, cancellation and a serialized writer. No ambient transaction or shared connection. Enable WAL, foreign keys, secure_delete and a bounded busy timeout. Keep SQLite types out of Application and Domain. Verify with `SqliteConcurrencyTests`.

### Migration `001_canonical_core_schema.sql`
Reconciles all 16 tables from Node (`server/db.ts`) while **removing** `encrypted_secrets` (moved to OS Credential Manager) and adding missing integrity columns & indexes:
- `projects` (+ `default_egress_policy TEXT NOT NULL DEFAULT 'local-only'`, `indexed_tree_oid TEXT NOT NULL DEFAULT ''`)
- `indexed_files` (+ `blob_oid TEXT NOT NULL`, `invariants_json TEXT NOT NULL DEFAULT '[]'` so unchanged files never re-parse!)
- `knowledge_items` (+ `file_rel_path TEXT` for file-scoped delta deletion instead of full-table wipes!)
- `dependency_nodes`, `dependency_edges` (indexed on `(project_id, from_node)` and `(project_id, to_node)`)
- `project_rules`
- `pull_requests` (+ `base_commit_sha TEXT`, `head_commit_sha TEXT`, `is_working_tree_diff INTEGER NOT NULL DEFAULT 0`)
- `inline_comments`, `review_runs`, `findings` (`evidence_verified INTEGER NOT NULL CHECK(evidence_verified = 1)`, `verified_commit_sha TEXT NOT NULL`)
- `security_scans`, `provider_configs`, `app_settings`, `background_jobs` (+ `cancellation_requested INTEGER NOT NULL DEFAULT 0`, `started_at TEXT`, `completed_at TEXT`), `activity_events`
- **`transmission_consents`** *(NEW — resolves `F-006`)*:
  ```sql
  CREATE TABLE transmission_consents (
      id TEXT PRIMARY KEY NOT NULL CHECK(length(trim(id)) > 0),
      scope TEXT NOT NULL,           -- 'global' | 'project'
      project_id TEXT REFERENCES projects(id) ON DELETE CASCADE,
      provider_id TEXT NOT NULL CHECK(length(trim(provider_id)) > 0),
      allow_diff_egress INTEGER NOT NULL DEFAULT 0 CHECK(allow_diff_egress IN (0, 1)),
      allow_memory_egress INTEGER NOT NULL DEFAULT 0 CHECK(allow_memory_egress IN (0, 1)),
      granted_at TEXT,
      revoked_at TEXT,
      endpoint_id TEXT NOT NULL CHECK(length(trim(endpoint_id)) > 0),
      CHECK (project_id IS NULL OR length(trim(project_id)) > 0),
      CHECK ((revoked_at IS NULL AND granted_at IS NOT NULL AND
              (allow_diff_egress = 1 OR allow_memory_egress = 1)) OR
             (revoked_at IS NOT NULL AND allow_diff_egress = 0 AND allow_memory_egress = 0)),
      CHECK ((scope = 'global' AND project_id IS NULL) OR
             (scope = 'project' AND project_id IS NOT NULL))
  );
  CREATE UNIQUE INDEX consent_global ON transmission_consents(provider_id, endpoint_id)
      WHERE scope = 'global';
  CREATE UNIQUE INDEX consent_project ON transmission_consents(project_id, provider_id, endpoint_id)
      WHERE scope = 'project';
  ```

Upsert consent atomically against the scope-specific unique index. A first denial has a null grant timestamp and a revocation timestamp. Revoking clears both flags and retains the denial row, including when a global grant exists. A project record replaces both global flags for its endpoint. Reject expired, ambiguous or mismatched grants. Validate timestamps in the application before persistence.

**Snapshot and evidence integrity (F-021, F-023, F-024).** Add `index_snapshots(id, project_id, commit_sha, tree_oid, status, created_at, activated_at)` and `projects.active_snapshot_id`. Scope all indexed records and FTS rows to project and snapshot. Stage reused and changed data together. Activate through a single `BEGIN IMMEDIATE` transaction after validating completeness. Readers use only the pinned active snapshot. Cancelled or interrupted jobs leave it intact.

Record `evidence_commit_sha`, `evidence_blob_oid`, source range and provenance (`ast-verified`, `comment-extracted`, `ai-inferred`) on knowledge records. Comments and inferred text are advisory. Assign rules one of `user_authored`, `repo_discovered_unapproved`, `repo_discovered_approved`. Discovered rules start disabled and pending approval. Changes require renewed approval. Only rules.approve can promote a pending rule, and only for the exact revision explicitly reviewed. Store project, rule, content digest and approval time. Reject stale approval and prevent upsert or toggle from changing trust. Only user-approved instructions enter the bounded project-rule block. Keep source material in escaped, nonce-delimited user data. Require nonempty evidence matching the reviewed hunk or its declared bounded context. Supersede resolved findings after successful complete re-review of the same target. Reject unverified legacy findings from active results.

**Consent and transport.** Deny ambiguous grants. Project denials and revocations override global grants. Recheck consent at dispatch and retry, including non-loopback OpenAI-compatible endpoints. Follow ADR-0004 for socket address validation, HTTPS, redirect rejection, response caps and credential memory handling.

### Migration `002_fts5_search_indexes.sql`
Adds real SQLite FTS5 full-text indexes synchronized inside the same `ISqliteTransactionScope` transaction as `knowledge_items` and `indexed_files`:
```sql
CREATE VIRTUAL TABLE knowledge_fts USING fts5(
    knowledge_id UNINDEXED,
    project_id UNINDEXED,
    snapshot_id UNINDEXED,
    kind UNINDEXED,
    title,
    summary,
    detail,
    source_path,
    tokenize = "unicode61 tokenchars '_-.'"
);

CREATE VIRTUAL TABLE symbols_fts USING fts5(
    project_id UNINDEXED,
    snapshot_id UNINDEXED,
    file_rel_path,
    symbol_name,
    symbol_kind UNINDEXED,
    signature,
    tokenize = "unicode61 tokenchars '_.'"
);
```

### Hybrid Context Retrieval Algorithm (`Fts5HybridContextRetriever`)
Given a PR's changed file paths $F$ and extracted identifiers $I$ from added/modified diff lines:
1. **1-Hop & 2-Hop Graph Expansion:** Query `dependency_edges` from/to nodes matching $F$ to gather direct callers and callees (score weight `1.0` for 1-hop, `0.6` for 2-hop).
2. **FTS5 BM25 Query:** Query `knowledge_fts` and `symbols_fts` with sanitized FTS5 `OR` query over identifiers $I$ and basenames of $F$, scoped to `project_id` and active snapshot. Bind each MATCH expression, quote literal terms, double embedded quotes, bound token counts and handle empty input. Treat OR, NOT, NEAR and punctuation as data.
3. **Invariant Priority Boost:** Boost `kind = 'invariant'` and `kind = 'architecture'` items linked to files in $F \cup \text{Neighbors}(F)$.
4. **Privacy Filter:** If `settings.localOnlyMemory == true` and destination provider is external cloud, return empty memory context and record audit note.
5. **Token Budget Pack:** Pack ranked items greedily up to `0.35 * settings.tokenBudget`, leaving `0.50` for diff hunks and `0.15` for system rules/output overhead.

---

### Git input and process isolation

Use full object IDs, explicit argument lists and read-only Git operations. Apply `-c core.fsmonitor=false -c core.hooksPath=/dev/null -c diff.external= -c core.pager=cat -c protocol.ext.allow=never -c core.quotepath=false` and `GIT_TERMINAL_PROMPT=0`. Use `--no-ext-diff --no-textconv` for diff commands. Drain both pipes concurrently under byte limits and timeouts. Detect linked worktrees with `git rev-parse --git-dir`. Skip symlinks and submodules during committed indexing. For overlays resolve the entire path via the open handle, including NTFS junctions with `GetFinalPathNameByHandleW`. Enforce case-insensitive, separator-aware root containment on Windows. Reject escapes before reading.

## 4. Background Job State Machine & Concurrency Model

Deduplicate active jobs by project, job type and target reference. Return `-32002` with `existingJobId`. Recover queued jobs after startup and reconcile notifications via `jobs.get`.

```text
                enqueue
  [New] ──────────────────────► [Queued]
                                   │
                    worker claim   ▼
                              [Running] ◄───────────────┐
                             /  │  │  \                 │
                   success  /   │  │   \ process crash  │ user retry
                           ▼    │  │    ▼               │
                  [Completed]   │  │  [Interrupted] ────┘
                                │  │
                  cancel token  │  │  unhandled error
                                ▼  ▼
                        [Cancelled] [Failed]
```

- **Startup Recovery:** Immediately after `SqliteMigrationRunner.ApplyAll()`, `RecoverOrphanedJobsCommand` executes `UPDATE background_jobs SET status = 'interrupted', error_message = 'Process terminated unexpectedly before completion', updated_at = $now WHERE status = 'running'`.
- **Single-Writer Discipline:** SQLite WAL allows concurrent readers, while writes serialize cleanly via `SqliteTransactionScope` (`SemaphoreSlim(1, 1)` + `PRAGMA busy_timeout = 5000`), reducing `SQLITE_BUSY` errors during concurrent UI reads + background indexing.

---

## 5. Frontend State Decomposition (Preserving Accepted Visual Design)

Without altering component markup, styling, or layouts across the 9 screens, `src/state/AppContext.tsx` (1,245 LOC) will be decomposed into 5 cohesive modules in Phase R3+:
1. `RuntimeStore`: `workspaceMode` (`live` | `demo`), `backendRuntime`, `backendError`, Tauri `jobs.progress` event listener.
2. `WorkspaceDataStore`: domain collections hydrated from `workspace.bootstrap` + targeted invalidation mutations (eliminating full-workspace re-fetch on simple toggles).
3. `ReviewWorkspaceStore`: `activePrId`, `selectedFilePath`, `highlightedLine`, `selectedFindingId`, `workspaceTab`.
4. `PreferencesNavigationStore`: `activeScreen`, `preferences` (`theme`, `density`, panel widths), keyboard shortcuts.
5. `ToastStore`: isolated transient notifications so toast add/dismiss never re-renders diff views or dependency graphs.
6. **Lazy Demo Mode:** `mockData.ts` (1,445 LOC) and `mockServices.ts` loaded exclusively via dynamic `import()` when the user explicitly activates Demo Mode.
