# RepoSage // CodePulse AI

**A Unified Agentic Framework for AI-Augmented Software Engineering**

Built for **Track 4: Developer Tools & AI Engineering**, combining the **RepoSage** 5-layer lifecycle architecture (`M1`–`M6` specialized agents, checkpointed 10-state machine, mandatory Human-in-the-Loop Gates `G1` & `G2`, persistent Graph + Semantic + Episodic Decision Memory, bounded autonomy, and immutable trace replay) with the **CodePulse AI** TypeScript Compiler AST analyzer and isolated `node:vm` RED→GREEN verification sandbox.

## Architecture Overview (5 Layers)

- **Layer A — Surfaces**: Next.js 16 Lifecycle Studio (`01 // Lifecycle Pipeline`, `02 // Debugger & Verifier`, `03 // M1 Knowledge Core`, `04 // M4 PR Reviewer`, `05 // Contracts & Costs`) + GitHub Webhook entry point (`/hooks/github`).
- **Layer B — Checkpointed State Machine Orchestrator** (`src/lib/reposage/orchestrator.ts`, `policies.ts`):
  - States: `INTAKE → TRIAGE → PLAN_APPROVAL (Gate G1) → IMPLEMENT → TEST → REVIEW → MERGE_APPROVAL (Gate G2) → RELEASE → DONE | ESCALATED`.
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

## Public API Surface (`/v1/*` + `/hooks/github` + `/api/*`)

| Endpoint | Method | Purpose |
| --- | --- | --- |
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

## Quick Start & Verification

```bash
bun install
bun run dev
```

Open `http://localhost:3000`. All 3 RepoSage demo scenarios (`Governed Bug Fix`, `Flaky Test Quarantined`, `Decision Memory Citation`) run end-to-end with **zero API keys required**.

```bash
bun run typecheck   # tsc --noEmit
bun run lint        # ESLint
bun run test        # Bun test suite (CodePulse + RepoSage State Machine, Gates, Flaky Detector, Policies)
bun run build       # Production Next.js build
```
