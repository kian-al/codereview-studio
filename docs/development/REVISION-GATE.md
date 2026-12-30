# Draft PR into develop — Save a review branch and detect stale workspace pages

Use codex/workspace-revisions at e2c93fceadfc9bae524ee895a4c35146fbdf7759 as the cumulative candidate. It includes storage-preflight dbd886bd5090da09258c13095ab46eb9fdd0f528, workspace-services 1ae606e51d955d646a7a7f90c3d71e5047f94596 and services-handoff ec4e552a682b4b61ede965b5405a7ddfa98ccff7 by ancestry. Review the cumulative diff once. No merge or release authorization.

## Acceptance and evidence

- In Projects, enter an existing local review branch. The typed projects.updateBranch request takes projectId and branch. The response contains projectId, branch and verified headSha. The backend persists the target without checkout. A missing branch must leave the previous value intact. Restart and check the saved target. Revalidate the tip before any future review because branches move.
- workspace.bootstrap returns revision as a decimal string and targetBranch as a nullable summary field. Revision changes are committed with writes. Reject stale cursors even when another writer restores the original values. The new infrastructure lifecycle adapter reports user_version and owns checkpoint and status queries.
- Windows Release .NET reported 47 passes, including two Unix-only cases returning early. All 3 refusal fixtures and 17 extended storage cases passed. Forced termination and restart preserved three launches and integrity. Launcher SHA256 ce7f0e82963b850e1ed371178f8b3aeb409efad2c909e8b77729d9e4d82f5c52.
- A disposable v2 catalog from the previous host preserved project instructions and limits through two v3 launches. The v2 backup and active database passed integrity checks. The older binary rejected v3 with byte-identical companions and database.
- Strict TypeScript and build passed. Chrome with a test bridge and actual host passed missing branch rejection, save, unchanged checkout and restart. Eight unit, 27 offline and 18 Pajamas tests passed. Native WebView tests await runners.
- AGENT-02 cleared the exact code SHA for public fixture CI. Independent process probes confirmed 9 of 33 routes, 24 missing, disabled fixture RPC, catalog integrity and three refusals. The [previous eight routes](WORKSPACE-SERVICES.md) remain reachable. Production parity remains open.

## Gate ledger and next tasks

At the December 30 UTC check all four jobs on each of [storage](https://github.com/kian-al/codereview-studio/actions/runs/52839471670), [services](https://github.com/kian-al/codereview-studio/actions/runs/52840882461) and [revisions](https://github.com/kian-al/codereview-studio/actions/runs/52845263818) were queued. No failed source step or confirmed capacity cause. Engineering must inspect final jobs and logs when available.

Milestone A remains open on 503380332d372d91837c8092245d8454f1ce4776. The prior ARM64 cancellation requires an owner rerun. Windows 11 picker is OWNER QA REQUIRED with a trusted regular build, tests/windows-picker.ps1, hashes and sanitized selection and cancellation evidence. Prior API 403 blocks agent rerun and Draft PR creation.

Next backend task is offline legacy import under the LLD. Catalog upgrades cover recognized local v0 through v2 layouts. Legacy Node and C# v1 stay read-only and refused. A nullable legacy path and last indexed commit cannot establish a live local checkout. Require verified mapping, quiescence, protected backup, staged counts and checksums before activation. Exclude secrets and retain originals. Git branch inventory and remote metadata remain incomplete. Keep provider transport, credential persistence and source indexing disabled.
