# Engineering handoff

> [Current integration evidence](../development/IMPORT-GATE.md) for fac003089755358ca3b84b155c969892a830dc8d supersedes prior queue and import status. All four platforms passed on e2c93fc. Nine of 33 production RPC routes respond. Windows 11 owner QA remains open.


## [Milestone A gates and Milestone B audit](BACKEND-AUDIT.md)

Resume the verified candidate at codex/project-shell 5033803. Keep the audit separate. Use the [prepared draft](DRAFT-PROJECT-SHELL.md) and rerun the documented tests on any new revision.

Earlier records follow.

## [Project shell](PROJECT-SHELL.md)

Resume codex/project-shell from the exact published SHA, inspect the hosted workflow and run the Windows 11 procedure.

## [Integrated desktop checkpoint](INTEGRATION.md)

Resume from the integrated candidate and verify refs before continuing. Preserve the private baseline. Obtain independent review of any correction before another push. Human approval controls integration and release.

Earlier checkpoints follow.

Resume from the published delivery branch and inspect its exact HEAD. Check remote PR refs and the latest attempt of run 52604522145. Keep the original draft separate. The published desktop head is a8f6a7e and the independent credential head is 230ad3a. Their shared test change is identical. Never publish private main or the rejected checkout.

[Delivery register](DELIVERY-REGISTER.md) · [Hosted results](HOSTED-EVIDENCE.md) · [Credential limits](CREDENTIAL-STATUS.md)

## Earlier checkpoint

Resume from crs-delivery on codex/delivery-next. Verify git status, git worktree list, remote PR refs and the exact native-validation head before runner diagnostics. Use crs-desktop, crs-credentials and crs-consent for isolated checks. Keep the private workspace untouched.

[Current branch dependencies, draft and evidence](DELIVERY-PLAN.md) supersede earlier checkpoints below.

---

## Next session

Use crs-protocol, crs-boundaries and crs-gates beside the public worktree. Check git worktree list, status and HEAD in each. Compare the public PR head with 58592ea49f4da653148fec7fd0d7069d303bc0ac. Keep the two newer candidates local until delivery is authorized. Reinstall generated dependencies using the correct branch lockfile. No job monitoring continues outside an active session.

See [exact candidate evidence](GATE-EVIDENCE.md) for reproduction and limitations. Earlier records below are historical.

---

> **Recovery checkpoint** — [Current status, blockers and next tasks](INTEGRATION-VALIDATION.md) supersede earlier states below. The [draft PR pack](PR-DELIVERY-PACK.md) lists the published heads. Native desktop execution and security acceptance remain blocked.

The integration source is origin/develop in kian-al/codereview-studio. Verify `git worktree list`, `git status -sb`, `git log -1 --format='%H %P'` and `git ls-remote origin refs/heads/develop` before resuming. Use the public checkout for integration reads. The original local main has private history and a local README change. Keep it and its backup ref private.

| Worktree | Branch | State |
| --- | --- | --- |
| codereview-studio-public | workspace/public-development | Public base `8d35761c5edd1d4fb12ea3bd1e95bd2eeb415764` |
| codereview-studio-pajamas | feature/pajamas-design-system | Rejected candidate with local remediation edits. Preserve as evidence. |
| codereview-studio-pajamas-remediation | fix/pajamas-review | Replacement `70188ad1aaeec150728bb402971e85a0315807e2` awaiting review |
| codereview-studio-governance | docs/engineering-governance | Governance and Gate 0 design work |
| codereview-studio-community | docs/community-readiness | Community candidate 6914c72 under review |
| codereview-studio-release-prep | docs/release-preparation | Release planning candidate cff2454 under review |

## Resume sequence

1. Confirm the reviewed commit and any changes since the [task register](TASK-REGISTER.md) was updated. In a clean, authorized checkout run `npm ci --ignore-scripts --no-audit --no-fund`, `npm ls esbuild --all`, `npm run lint`, `npm test` and `npm run build`. Set CHROME_PATH to an installed browser and run `npm run test:browser`.
2. Read the independent findings and verify keyboard scrolling, table actions, resize bounds, both themes, narrow layouts and error recovery. Keep local evidence outside published files.
3. Address review findings and submit the new SHA. Prepare a reviewed PR against develop only after acceptance. No automatic merge.
4. Review the [Gate 0 verdict](../reviews/gate-0/GATE-0-VERDICT.md) and revised [technical plan](REMEDIATION-ROADMAP.md). Continue independent documentation and test design while awaiting closure. Check [blockers](BLOCKERS.md) before native work.
