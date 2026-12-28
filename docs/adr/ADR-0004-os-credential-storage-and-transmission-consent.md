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
3. **Backend-Enforced `SourceTransmissionPolicy`:** Persist explicit user consent in `transmission_consents` (`privacy.setConsent`). Block any cloud AI egress unless consent is recorded (`-32010 CONSENT_REQUIRED`, zero outbound HTTP). Enforce `localOnlyMemory` (omit memory from cloud prompts), `tokenBudget`, expanded `PromptSecretRedactor`, and real provider zero-data-retention headers where supported.
4. **Centralized SSRF-Hardened `SocketsHttpHandler`:** Validate all endpoints on save and request, set `AllowAutoRedirect = false`, enforce strict request timeouts and response caps, and reject link-local/metadata IP ranges (`169.254.0.0/16`, `fe80::/10`, IPv6-mapped IPv4, multicast) after DNS resolution for ALL providers including `ollama` and `openai-compatible`.

## Consequences
- **Positive:** Eliminates silent source code exfiltration, credential file theft on Windows NTFS, SSRF bypasses, and broken privacy UI promises.
- **Trade-offs:** Users must explicitly grant cloud transmission consent once per project/provider (local Ollama reviews remain frictionless with zero cloud egress).
