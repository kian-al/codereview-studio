# ADR-0001: Single Authoritative .NET 10 Lightweight Modular Monolith & Node Retirement Path

- **Status:** Proposed (Pending AGENT-02 Review)
- **Date:** 2026-12-28
- **Owner:** AGENT-01
- **Addresses Findings:** `F-001`, `F-002`, `F-009`, `F-020`

## Context
The repository currently contains two incompatible backend implementations: a 4,544-line Node.js + Express + `node:sqlite` backend (`server.ts`, `server/*.ts`) implementing 23 RPC methods and 16 SQLite tables, and a 557-line flat `.NET 10` skeleton (`backend/CodeReviewStudio.Backend/`) implementing only 6 RPC methods and 7 incompatible SQLite tables. Maintaining dual backends causes schema corruption, contract drift, and unverified native desktop builds.

## Decision
1. Establish **`.NET 10 LTS` C#** structured as a **Lightweight Modular Monolith** with Clean Architecture, Ports & Adapters, and Feature-Based Vertical Slices (`ReviewStudio.Domain`, `ReviewStudio.Application`, `ReviewStudio.Infrastructure`, `ReviewStudio.Host`) as the **sole authoritative production backend**.
2. Adopt only justified patterns: Adapter, Strategy, Pipeline, State Machine, `Result<T>`, Lightweight CQRS (direct handler injection), Aggregate Repositories, Query Objects, Unit of Work, and standard Microsoft DI. Explicitly reject generic repositories per table, MediatR, event sourcing, and microservices.
3. Preserve the existing Node.js backend (`server.ts`, `server/*.ts`) strictly as a **read-only migration reference** until every operation in `docs/architecture/BACKEND-PARITY-MATRIX.md` is implemented and verified in `.NET 10`, after which the Node backend will be retired and removed.
4. Enforce architectural boundaries automatically via `NetArchTest.Rules` in CI.

## Consequences
- **Positive:** Single source of truth for SQLite schema, security policies, OS credentials, and review orchestration; native single-file Windows `win-x64` sidecar distribution; compile-time typed DTOs and DI testability.
- **Trade-offs:** Requires a `.NET 10 SDK` toolchain (currently unavailable inside the Linux AI Studio container) to execute compilation and native verification on a local Windows/CI host.
