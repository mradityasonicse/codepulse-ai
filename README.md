<div align="center">
  <img src="docs/architecture.svg" width="100%" alt="RepoSage // CodePulse AI Architecture" />
  <h1>RepoSage // CodePulse AI</h1>
  <p><strong>Autonomous Codebase Intelligence, Root-Cause Debugger, and <code>node:vm</code> RED→GREEN Verification Agent</strong></p>

  <p>
    <a href="LICENSE"><img src="https://img.shields.io/badge/License-MIT-blue?style=for-the-badge" alt="License: MIT" /></a>
    <img src="https://img.shields.io/badge/Next.js-16-05070B?style=for-the-badge&logo=nextdotjs&logoColor=60A5FA" alt="Next.js 16" />
    <img src="https://img.shields.io/badge/TypeScript-5.8-2563EB?style=for-the-badge&logo=typescript&logoColor=white" alt="TypeScript 5.8" />
    <img src="https://img.shields.io/badge/Bun-Tests_13%2F13_Passing-10b981?style=for-the-badge&logo=bun&logoColor=white" alt="Bun Tests" />
    <a href="https://github.com/mradityasonicse/codepulse-ai/stargazers"><img src="https://img.shields.io/github/stars/mradityasonicse/codepulse-ai?style=for-the-badge&color=2563eb" alt="GitHub Stars" /></a>
  </p>
</div>

---

## Overview

**RepoSage // CodePulse AI** unifies a governed 5-layer agentic SDLC framework (`M1`–`M6` specialized modules, checkpointed 10-state machine, mandatory human approval gates `G1` & `G2`, persistent AST + semantic vector + episodic decision memory, and replayable execution traces) with a TypeScript Compiler AST analyzer and an isolated `node:vm` `RED → GREEN` verification sandbox.

---

## Lifecycle State Machine

```mermaid
flowchart LR
    Intake["INTAKE"] --> Triage["TRIAGE (M1)"]
    Triage --> G1{"Gate G1: PlanV1 Approval"}
    G1 -->|Approved| Impl["IMPLEMENT (M5)"]
    Impl --> Test["TEST (M3 node:vm)"]
    Test -->|Fail <= 3 loops| Impl
    Test -->|Pass| Review["REVIEW (M4)"]
    Review -->|Blocker <= 2 loops| Impl
    Review -->|Approved| G2{"Gate G2: Merge Evidence"}
    G2 -->|Approved| Release["RELEASE (M6 Docs)"]
    Release --> Done["DONE"]
```

---

## Architecture Overview (5 Layers)

- **Layer A — Surfaces**: Next.js 16 Lifecycle Studio (`01 // Lifecycle Pipeline`, `02 // Debugger & Verifier`, `03 // M1 Knowledge Core`, `04 // M4 PR Reviewer`, `05 // Contracts & Costs`) + GitHub Webhook entry point (`/hooks/github`).
- **Layer B — Checkpointed State Machine Orchestrator** (`src/lib/reposage/orchestrator.ts`, `policies.ts`):
  - Enforces per-agent tool allowlists, content-as-data prompt-injection sanitization, token budgets, wall-clock caps, and bounded loops (`IMPLEMENT↔TEST <= 3`, `REVIEW→IMPLEMENT <= 2`).
- **Layer C — Six Declarative Agent Modules (`M1`–`M6`)** (`src/lib/reposage/contracts.ts`):
  - `M1_INTELLIGENCE`: Hybrid AST symbol/call graph + semantic vector chunk search + license scanner.
  - `M2_PLANNER`: Produces typed `PlanV1` citing Repo Graph & Decision Memory for Gate G1.
  - `M3_TESTER`: Executes `RED → GREEN` tests in `node:vm` sandbox, measures coverage delta, and runs 3x re-execution **Flaky-Test Quarantine**.
  - `M4_REVIEWER`: Audits unified diffs against `PlanV1` and security conventions (`blocker` / `should-fix` / `nit` with cited evidence).
  - `M5_DEBUGGER`: Stack-trace triage, Decision Memory duplicate lookup, and minimal surgical patch synthesis (`PatchV1`).
  - `M6_DOCS`: Generates provenance-tagged `ReleaseNotesV1` changelog and documentation sync after Gate G2.
- **Layer D — Persistent Knowledge Core** (`src/lib/reposage/knowledge-core.ts`, `store.ts`):
  - Exact AST Dependency Graph, Dense Semantic Chunk Vector Index, Episodic Decision Memory, and Cost Metering Ledger.
- **Layer E — Execution**: Zero-key built-in AST engine (or optional BYOK Gemini / OpenAI) + isolated `node:vm` sandbox (`1.5s` timeout, zero filesystem/network access).

---

## Public API Surface (`/v1/*` + `/hooks/github` + `/api/*`)

| Endpoint | Method | Purpose |
| :--- | :--- | :--- |
| `/v1/tasks` | `POST` / `GET` | Create a RepoSage lifecycle run (`INTAKE → TRIAGE → PLAN_APPROVAL`) or list runs |
| `/v1/tasks/{id}` | `GET` | Run status, artifacts, loop counters, and budget burn |
| `/v1/tasks/{id}/trace` | `GET` | Replayable immutable step trace |
| `/v1/gates/{id}` | `GET` | Gate `G1` (Plan) or `G2` (Merge Evidence) payload |
| `/v1/gates/{id}/decision` | `POST` | Approve, amend, or reject with reason (persisted in Decision Memory) |
| `/v1/reviews/pre` | `POST` | On-demand M4 pre-review of any unified diff |
| `/v1/index/status` | `GET` / `POST` | M1 index freshness, semantic vector search, and exact symbol lookup |
| `/v1/costs/summary` | `GET` | Token spend & USD cost by run, agent module, and day |
| `/v1/memory/decisions` | `GET` | Search episodic decision memory records |
| `/hooks/github` | `POST` | Webhook entry point for GitHub `issues`, `pull_request`, and `check_run` events |

---

## Quick Start & Verification

```bash
bun install
bun run dev
```

Open `http://localhost:3000`. All 3 RepoSage demo scenarios (`Governed Bug Fix`, `Flaky Test Quarantined`, `Decision Memory Citation`) run end-to-end with **zero API keys required**.

```bash
bun run typecheck   # tsc --noEmit (0 errors)
bun run lint        # ESLint
bun run test        # Bun test suite (13 pass, 0 fail across CodePulse & RepoSage)
bun run build       # Production Next.js build
```

---

## License

MIT © [Aditya Soni](https://github.com/mradityasonicse)
