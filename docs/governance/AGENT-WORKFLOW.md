# Engineering workflow

1. Inspect worktrees, branch tracking, status, author and committer, latest verified origin/develop and previous gate verdicts. Isolate scoped branches. Keep private main out of public ancestry.
2. Select an eligible task and record dependencies, acceptance criteria, risk and a short plan. Assign disjoint paths. Use specialist agents for bounded work and a separate reviewer for sign-off. Record real assignments and results.
3. Implement within scope. Run focused regression checks and integration checks in a fresh environment. Diagnose and retry recoverable failures with a bounded attempt count. Record failures and move to independent tasks when blocked.
4. Commit using the verified repository noreply identity. Review the diff, exact parent, changed files, tracked secrets and public ancestry before delivery. Send AGENT-02 the immutable SHA, evidence and known gaps. Reopen review after every relevant change.
5. Prepare a reviewed feature branch and PR against develop when authorized. Never push a rejected SHA or private ref. Require human integration. Continue independent work while awaiting review or merge.
6. Update status, blockers and handoff at every gate and interruption. Include worktree, branch, expected SHA, dirty files, test commands, blockers and next action. Public records use relative paths. Keep machine-specific evidence local.

Security-sensitive permission changes, destructive actions, spending, licensing and release activation require owner decisions. Use available approved tools without weakening host policy.
