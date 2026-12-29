# ADR-0004: OS-Backed Credential Storage, Backend-Enforced Transmission Consent & SSRF Hardening

- **Status:** Proposed (Pending AGENT-02 Review)
- **Date:** 2026-12-28
- **Owner:** AGENT-01
- **Addresses Findings:** `F-005`, `F-006`, `F-014`, `F-015`

## Context
Credentials are currently split across an insecure `.vault.key` file co-located with SQLite (`server/vault.ts:28-39`), orphaned Rust keyring commands (`src-tauri/src/lib.rs:148-175`), and plaintext `apiKey` JSON-RPC params in C# (`JsonRpcRouter.cs:114`). Gemini is hardcoded to `process.env.GEMINI_API_KEY` with an internal `User-Agent: 'aistudio-build'`. Privacy toggles (`zeroDataRetentionHeader`, `localOnlyMemory`) are dead/unenforced, no backend consent check gates cloud source transmission, and C# `ProviderGateway.cs:29-33` skips SSRF validation on local/compatible endpoints.

## Decision
1. **Single OS-Backed Credential Store in `.NET 10`:** Implement `ICredentialStore` directly in `ReviewStudio.Infrastructure` backed by Windows Credential Manager (`CredWriteW`/`CredReadW`/`CredDeleteW`), macOS Keychain, and Linux Secret Service. Remove `.vault.key`, SQLite `encrypted_secrets`, and orphaned Rust keyring commands. Secrets are write-only via `providers.setSecret`, read solely inside the backend, and never returned over IPC or logged.
2. **User-Supplied Credentials for All Providers:** All cloud providers (OpenAI, Anthropic, Gemini) read user-supplied keys from `ICredentialStore`, support dynamic model listing (`providers.listModels`) and custom model IDs, and use a clean `CodeReviewStudio/<version>` User-Agent.
3. **Backend-Enforced `SourceTransmissionPolicy`:** Persist explicit user consent in `transmission_consents` (`privacy.setConsent`). Block source-bearing cloud AI egress unless consent is recorded (`-32010 CONSENT_REQUIRED`, zero outbound HTTP). Enforce `localOnlyMemory` (omit memory from cloud prompts), `tokenBudget`, expanded `PromptSecretRedactor`, and real provider zero-data-retention headers where supported.
4. **Centralized SSRF-Hardened `SocketsHttpHandler`:** Validate all endpoints on save and request, set `AllowAutoRedirect = false`, enforce strict request timeouts and response caps, and reject link-local/metadata IP ranges (`169.254.0.0/16`, `fe80::/10`, IPv6-mapped IPv4, multicast) after DNS resolution for ALL providers including `ollama` and `openai-compatible`.

5. **Consent scope (F-006).** Treat every non-loopback provider, including OpenAI-compatible and Ollama, as external. Require HTTPS outside literal loopback. Bind grants to provider, endpoint, scope and permitted content. Recheck persisted consent in the worker immediately before dispatch and retry. Revocation cancels queued egress. Reject ambiguous grants and apply project denials over global grants.
6. **Transport (F-015, critical).** Check every DNS result and the connected socket endpoint in `SocketsHttpHandler.ConnectCallback`. Normalize mapped IPv6 with `MapToIPv4()`. Reject unspecified, multicast, link-local, metadata and forbidden private destinations, including 0.0.0.0/8, 100.64.0.0/10, 169.254.0.0/16, fe80::/10 and fc00::/7. Disable redirects on all clients. Reject 3xx without forwarding credentials. Enforce 10-second connect and 90-second review deadlines, 2 MiB provider JSON, 5 MiB general response and 10 MiB dedicated diff limits while streaming.
7. **Credential lifetime (F-005).** Validate the Windows 2,560-byte blob ceiling before allocation. Zero owned native buffers before freeing them, including failure paths. Pair CredReadW allocations with CredFree and clear writable credential buffers before release. Use distinct `CodeReviewStudio:provider:{id}` and `CodeReviewStudio:git:{host}` targets. Use local-machine persistence unless enterprise policy mandates enterprise persistence. Redact diagnostics and prohibit secrets in crash reports. Apply `PRAGMA secure_delete = ON` per connection and protect backups with user-only permissions.
8. **Prompt isolation (F-021).** Keep system policy fixed. Encode untrusted repository content as escaped, nonce-delimited data in user messages. Include only explicitly approved rules in a separate bounded block. Reject malformed output, unknown enums, unsafe paths, more than 100 findings or explanation and fix fields exceeding 8 KiB each.
9. **Distribution (F-032).** Disable silent updates in v1. Publish SHA-256 checksums and require signed installers before external release, including Authenticode on Windows. Use signed, user-initiated upgrades.

## Consequences
- **Positive:** Eliminates silent source code exfiltration, credential file theft on Windows NTFS, SSRF bypasses, and broken privacy UI promises.
- **Trade-offs:** Users grant consent for an identified provider and endpoint. Endpoint changes invalidate previous consent. Explicitly requested source-free probes and model discovery are separate operations and carry no project data. Literal loopback reviews remain local.
