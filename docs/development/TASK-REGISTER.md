# Task register

> [Current integration evidence](../development/IMPORT-GATE.md) for fac003089755358ca3b84b155c969892a830dc8d supersedes prior queue and import status. All four platforms passed on e2c93fc. Nine of 33 production RPC routes respond. Windows 11 owner QA remains open.


## [Milestone A gates and Milestone B audit](BACKEND-AUDIT.md)

Desktop QA owns interactive evidence. An Actions writer owns ARM64. AGENT-02 owns acceptance. Backend engineering owns F-025 after acceptance.

Earlier records follow.

## [Project shell](PROJECT-SHELL.md)

Desktop QA verifies picker cancellation, confirmed registration and restored identity. AGENT-02 reviews the exact tested SHA.

## [Integrated desktop checkpoint](INTEGRATION.md)

QA owns the Windows 11 picker run. AGENT-02 owns exact-SHA review. Desktop engineering owns settings and recovery. Provider activation and packaging remain gated.

Earlier checkpoints follow.

AGENT-01 recorded four hosted runs and the exact overlap graph. AGENT-02 checked the Windows and Linux diagnostics. Desktop QA still owns real folder selection and installed-package checks. Backend security owns live vault conformance, migration and redacted egress.

[Delivery register](DELIVERY-REGISTER.md) · [Hosted results](HOSTED-EVIDENCE.md) · [Credential limits](CREDENTIAL-STATUS.md)

## Earlier checkpoint

Folder selection 3cc7036 awaits native tests. Credential policy 0d1279f awaits OS adapters, end-to-end redaction and cross-process verification. Inventory checker e160c85 awaits genuine signed artifacts. The owner has the original draft action.

[Current branch dependencies, draft and evidence](DELIVERY-PLAN.md) supersede earlier checkpoints below.

---

## Current work packages

| Package | Owner | Acceptance and status |
| --- | --- | --- |
| Hosted verification | Owner and AGENT-01 | Awaiting draft on 58592ea. Verify head and preserve each job's evidence. |
| Reference boundaries | Security reviewer | 0648b27 reviewed. Ten checks passed. Native policy parity pending. |
| Native protocol | Desktop and backend specialists | af66c90 reviewed for isolated testing. Rust execution and installed smoke tests outstanding. |
| Production security | Backend and AGENT-02 | Require credential lifecycle, DNS, consent, trusted revision and filesystem tests on authoritative adapters. |

See [exact candidate evidence](GATE-EVIDENCE.md) for reproduction and limitations. Earlier records below are historical.

---

> **Recovery checkpoint** — [Current status, blockers and next tasks](INTEGRATION-VALIDATION.md) supersede earlier states below. The [draft PR pack](PR-DELIVERY-PACK.md) lists the published heads. Native desktop execution and security acceptance remain blocked.

Public integration base `8d35761c5edd1d4fb12ea3bd1e95bd2eeb415764`. Rejected redesign `f774976545aa176364085761ee03e6bdbe1f30b0` remains private to local development. The replacement commit is a direct child of the public base.

| Work | State | Acceptance |
| --- | --- | --- |
| PDS-01, 02, 05–12 | Implemented, review pending | Findings actions accessible, effective pane sizing, keyboard and contrast checks across supported widths |
| PDS-03, 04 | Local checks passed on implementation snapshot | Independent exact-SHA install, type check and tests |
| PDS-13, 14 | Candidate changes | Verify bundle size, config loading and absence of external font requests |
| PDS review | Active | AGENT-02 verdict for `70188ad1aaeec150728bb402971e85a0315807e2` |
| Governance | Active | Review workflow, guardrails, status, blockers and recovery |
| Gate 0 | Consent exception, rule approval and Git confinement clarified after review of b65b9dd. Re-review pending | Review all design corrections against the independent verdict |
| CI | Workflow drafted | Verify clean execution on three supported runners after approval |
| Community readiness | Local candidate 6914c72 | Review guides, templates and disclosure instructions |
| Release preparation | Local candidate cff2454 | Check threat model, budgets, license inventory and release checklist |
| Phases 04–16 | Implementation pending | Follow the [roadmap](ROADMAP.md) and required independent gates |

The replacement passed a fresh locked install, dependency checks, TypeScript, the production build and all 8 existing tests. The main JS chunk measured 476.06 kB. All 18 browser checks passed on the replacement. Independent review remains pending. Record acceptance against the reviewed SHA before integration.
