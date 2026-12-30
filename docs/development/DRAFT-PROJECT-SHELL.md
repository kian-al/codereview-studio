# Draft PR preparation

[Compare develop with codex/project-shell](https://github.com/kian-al/codereview-studio/compare/develop...codex/project-shell?expand=1)

Base 8d35761c5edd1d4fb12ea3bd1e95bd2eeb415764. Head 503380332d372d91837c8092245d8454f1ce4776. Recheck both before opening. The audit branch is excluded. No PR was found during the audit. Do not retry the denied connector operation.

## Suggested title

Draft — Restore local Git projects across native desktop restarts

## Suggested body

### Scope

This draft includes the integrated desktop changes through 481c7ca and the project workflow through 5033803. Review the [project-specific delta](https://github.com/kian-al/codereview-studio/compare/481c7caa6ede960a4c01290a3f266a4b417f19f5...503380332d372d91837c8092245d8454f1ce4776) separately from the broader develop comparison.

The Pajamas Projects screen uses Tauri and a private .NET sidecar. A picker selection authorizes inspection. Confirmation rechecks Git HEAD before saving the location, name, revision and description to local SQLite. Cancellation revokes the selection. Restart restores the project and description. No cloud dispatch, source indexing, credential activation, packaging or deployment is included.

### Review evidence

[Hosted run 52743420969](https://github.com/kian-al/codereview-studio/actions/runs/52743420969) passed Windows Server, Ubuntu and Intel macOS. Windows exercised picker cancellation and selection. Unix runners used fixture paths. All three checked two launches, project restoration and SQLite integrity. The ARM64 runner never acquired the job.

### Hold integration

- [ ] Obtain an ARM64 run with successful WebView execution on this head.
- [ ] Verify cancellation, selection and restart on a trusted normal Windows 11 build. Preserve both executable hashes and sanitized evidence.
- [ ] Resolve startup writes to unrecognized SQLite schemas before production migration.
- [ ] Obtain AGENT-02 acceptance on the exact candidate and human integration approval.

Keep this PR in draft. Do not automatically merge or release.
