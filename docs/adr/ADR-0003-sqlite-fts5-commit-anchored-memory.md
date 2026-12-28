# ADR-0003: Commit-Anchored Project Memory, SQLite + FTS5 & Immutable Evidence Validation

- **Status:** Proposed (Pending AGENT-02 Review)
- **Date:** 2026-12-28
- **Owner:** AGENT-01
- **Addresses Findings:** `F-007`, `F-008`, `F-010`, `F-018`, `F-019`

## Context
The Node reference indexer (`server/indexer.ts:354`, `server/gitService.ts:177-204`) indexes mutable working-tree files and untracked files while stamping `last_indexed_commit = HEAD`, allowing uncommitted drafts and symlinks escaping the repository root to pollute trusted project memory. Context retrieval (`server/reviewOrchestrator.ts:172, 221`) executes an unranked `SELECT * FROM knowledge_items WHERE project_id = ? LIMIT 30` and slices to 12 items with zero FTS5 tables. Evidence validation (`server/reviewOrchestrator.ts:47, 60`) reads mutable disk files instead of the reviewed commit snapshot and auto-passes empty `sourceEvidence`.

## Decision
1. **Commit-Anchored Baseline Memory:** Read baseline repository files exclusively from committed Git tree objects (`git ls-tree -r <targetCommitSha>` + `git cat-file --batch`). Working-tree modifications are evaluated strictly as ephemeral review overlays and never overwrite committed memory. Reading Git blobs also eliminates host symlink traversal during indexing.
2. **Delta Persistence & SQLite FTS5:** Store extracted symbols, imports, and invariants per file blob (`indexed_files.blob_oid`) and apply file-scoped SQLite delta upserts/deletes inside `IUnitOfWork` (no destructive full-table rebuilds, no arbitrary 80-item truncation). Maintain synchronized FTS5 virtual tables (`knowledge_fts`, `symbols_fts`).
3. **Hybrid Context Retrieval:** Combine FTS5 BM25 search over changed diff identifiers with 1–2 hop `dependency_edges` graph traversal, packed strictly within `settings.tokenBudget`.
4. **Immutable Snapshot Evidence Validation:** Validate every static and AI finding strictly against the immutable `ReviewSnapshot` (diff hunks + committed Git blob at `commitSha`), requiring non-empty `sourceEvidence` (>= 4 non-whitespace chars).

## Consequences
- **Positive:** Eliminates memory poisoning, symlink escape, hallucinated empty-evidence findings, and arbitrary context selection on real-world repositories.
- **Trade-offs:** Slightly higher initial SQLite migration complexity (FTS5 synchronization inside `IUnitOfWork`) and `git cat-file --batch` framing in `GitCliAdapter`.
