# Credential and transmission limits

The published branch codex/credential-policy at 230ad3a8ef5b03cf969732d6ced4002e65620e63 remains isolated. The default service has no registered store, no live RPC or provider path, no plaintext fallback and no Gemini access. The old encrypted records and adjacent keys were not read, altered or deleted. Require verified backup, explicit re-entry, reconciliation and separate owner approval for legacy removal.

AGENT-02 reproduced 28 passing tests on Windows with .NET 10.0.401 using dotnet test backend/tests/ReviewStudio.Host.Tests -c Release -r win-x64 --no-restore after a successful restore. These included the original seven host tests, consent and source screening, fixture rotation and invalid-input boundaries. Nine additional synthetic source cases failed before 9c74003 introduced withholding, minimization, immutable dispatch copies and a second endpoint grant check. Detection remains heuristic. Character limits are UTF-16 code units. In-process locking does not prevent cross-process changes. There was no live network request.

- Windows Credential Manager uses fixed current-user generic slots. Verify storage, replacement, access denial and deletion with synthetic data in a disposable profile.
- macOS uses the data protection Keychain. Require a signed identity, isolated access group and tests across lock and unlock.
- Linux uses libsecret and the desktop Secret Service. The Linux paths did not execute on Windows. Missing libraries, missing service, locked storage and headless sessions must fail closed. Bound synchronous calls before activation. Never fall back to file storage.
- The adapters are internal write, delete and presence candidates. Provider-side use, credential recovery and data migration remain unverified. No storage is enabled until independent live conformance review.
