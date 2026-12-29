# Contributing to CodeReview Studio

Start with the [developer guide](docs/guides/developer.md) and [engineering rules](AGENTS.md). Use the [code of conduct](CODE_OF_CONDUCT.md) in all project discussions. Report vulnerabilities through the [security process](SECURITY.md).

## Before you start

Search existing issues and check the [findings register](docs/audit/FINDINGS-REGISTER.md). Describe the intended outcome and how to verify it. Coordinate changes to the RPC contract, storage, credential handling or desktop capabilities before implementation. The [independent review](docs/reviews/gate-0/GATE-0-VERDICT.md) lists conditions for architecture work.

Contribute only material you have permission to share. Identify third-party code and assets, their origin, terms and required notices. The project-wide license awaits owner approval. Keep credentials, private source, local paths and runtime data out of commits, screenshots and logs.

## Prepare a change

1. Start a scoped branch from the latest public `develop`. Use a name such as `fix/keyboard-focus` or `docs/demo-setup`.
2. Reproduce the problem with synthetic data. Keep changes focused and add regression coverage for corrected behavior.
3. Run the relevant checks in the [developer guide](docs/guides/developer.md). Preserve existing assertions and report blocked checks explicitly.
4. Inspect the staged diff and commit metadata. Use your approved public Git identity. Check that the branch has no private ancestors or unintended files.
5. Target `develop` in the pull request. Include the candidate SHA, evidence, remaining risks and applicable finding IDs. Describe any new data access or network behavior.
6. Request independent review. Address findings and repeat affected checks. Security and architecture gates require AGENT-02 review. Maintainers control integration and releases.

Keep feature work off `main` and `develop`. Avoid force pushes, automatic merges and changes to unrelated history.
