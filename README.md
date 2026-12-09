<div align="center">
  <img src="docs/architecture.svg" width="100%" alt="RepoSage // CodePulse AI Architecture" />
  <h1>RepoSage // CodePulse AI</h1>
  <p><strong>Autonomous Codebase Intelligence, Virtual <code>tsc</code> Diagnostics, Root-Cause Debugger, and <code>node:vm</code> RED→GREEN Verification Agent</strong></p>

  <p>
    <a href="https://codepulse-ai-sand.vercel.app"><img src="https://img.shields.io/badge/Live_Demo-Vercel-000000?style=for-the-badge&logo=vercel&logoColor=white" alt="Live Demo" /></a>
    <a href="LICENSE"><img src="https://img.shields.io/badge/License-MIT-blue?style=for-the-badge" alt="License: MIT" /></a>
    <img src="https://img.shields.io/badge/Next.js-16-05070B?style=for-the-badge&logo=nextdotjs&logoColor=60A5FA" alt="Next.js 16" />
    <img src="https://img.shields.io/badge/TypeScript-5.8-2563EB?style=for-the-badge&logo=typescript&logoColor=white" alt="TypeScript 5.8" />
    <img src="https://img.shields.io/badge/Tests-16%2F16_Passing_(73_assertions)-10b981?style=for-the-badge&logo=bun&logoColor=white" alt="Bun Tests" />
    <img src="https://img.shields.io/badge/Benchmark_Pass%401-100%25_(10%2F10)-F97316?style=for-the-badge" alt="Benchmark 100%" />
  </p>

  <p>
    <strong>Live Interactive Studio:</strong> <a href="https://codepulse-ai-sand.vercel.app">https://codepulse-ai-sand.vercel.app</a>
  </p>
</div>

---

## Why RepoSage // CodePulse AI Stands Out

Most AI coding tools only generate text diffs without compiling, analyzing blast radius, or proving that a patch actually fixes a failing test. **RepoSage // CodePulse AI** is a complete **3-surface AI Software Engineering Platform** (**Web Studio + CLI + MCP Server**) built for **Track 4: Developer Tools & AI Engineering**:

1. **Multi-Surface Engineering Tooling**:
   - **Interactive Next.js 16 Studio** ([Live Demo](https://codepulse-ai-sand.vercel.app)) with 6 workspaces (`Lifecycle Pipeline G1→G2`, `Debugger & Verifier`, `M1 Knowledge Core`, `M4 PR Reviewer`, `Contracts & Costs`, and `Benchmark Lab`).
   - **Terminal CLI** (`bun run cli -- audit | debug | review | bench`) for local repositories and CI gates.
   - **Model Context Protocol (MCP) Server** (`bun run mcp`) exposing 6 JSON-RPC 2.0 stdio tools for Antigravity, Claude Code, and Cursor.
2. **Real Compiler & AST Verification (Zero Hand-Waving)**:
   - **In-Memory Virtual `tsc --strict` Host** (`src/lib/analyzer/tsc-diagnostics.ts`) using `ts.createProgram` to catch real syntactic and semantic type errors *before* and *after* patching.
   - **11-Rule OWASP + Reliability AST Scanner** (`CP-SEC-001`–`CP-SEC-009`, `CP-REL-001`–`CP-REL-004`) covering RCE (`eval`), SQLi, Command Injection, Prototype Pollution, XSS, Path Traversal, SSRF, Weak Crypto, Hardcoded Secrets, ReDoS, Async Races, and Unguarded `JSON.parse`.
   - **Isolated `node:vm` `RED → GREEN` Sandbox** (`1.5s` timeout, zero FS/network access) that proves generated regression tests **FAIL on buggy baseline code (`RED`)** and **PASS on the synthesized patch (`GREEN`)**, plus 3× **Flaky-Test Quarantine**.
3. **Live Public GitHub Repo, Issue & PR Triage**:
   - Paste any public `owner/repo` or GitHub URL to parse its AST dependency topology, detect circular dependencies, compute reverse-import blast radius, and **1-click triage open GitHub Issues or audit open PR unified diffs**.

---

## Verified 10-Case Empirical Benchmark (`bun run bench`)

Executed across 10 real bug & security classes in `node:vm` + virtual `tsc --strict` (reproducible in terminal via `bun run bench` or live at `/v1/benchmarks`):

| Metric | Verified Result |
| :--- | :--- |
| **Pass@1 Verified** | **100% (`10 / 10`)** |
| **Fault Localization Accuracy** | **100%** |
| **RED → GREEN Sandbox Proof** | **100%** (Every test fails on baseline & passes after patch) |
| **Virtual `tsc` Regressions** | **0** |
| **Average Case Latency** | **~28 ms** local / **~98 ms** serverless |

<details>
<summary><b>View All 10 Benchmark Cases</b></summary>

1. `CP-BENCH-01`: Async Checkout Idempotency Race Condition (`race-condition`)
2. `CP-BENCH-02`: Recursive Config Prototype Pollution (`security`)
3. `CP-BENCH-03`: Zero-Division NaN Cascade & Discount Overflow (`logic-error`)
4. `CP-BENCH-04`: Arbitrary Code Execution via `eval()` (`security`)
5. `CP-BENCH-05`: SQL Injection via String Interpolation (`security`)
6. `CP-BENCH-06`: Directory Path Traversal Escape (`security`)
7. `CP-BENCH-07`: OS Command Injection in Shell Runner (`security`)
8. `CP-BENCH-08`: Unguarded `JSON.parse` Worker Crash (`null-safety`)
9. `CP-BENCH-09`: Unescaped Dynamic `RegExp` Crash / ReDoS (`security`)
10. `CP-BENCH-10`: Null Dereference on Missing Profile Nested Field (`null-safety`)

</details>

---

## Lifecycle State Machine & 5-Layer Architecture

```mermaid
flowchart LR
    Intake["INTAKE"] --> Triage["TRIAGE (M1 + TSC)"]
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

- **Layer A — Surfaces**: Next.js 16 Studio + CLI (`src/cli/codepulse.ts`) + MCP Server (`src/mcp/server.ts`) + GitHub Webhook (`/hooks/github`).
- **Layer B — Checkpointed State Machine Orchestrator** (`src/lib/reposage/orchestrator.ts`, `policies.ts`): Enforces per-agent tool allowlists, content-as-data prompt-injection sanitization, token budgets, wall-clock caps, and bounded loops (`IMPLEMENT↔TEST <= 3`, `REVIEW→IMPLEMENT <= 2`).
- **Layer C — Six Declarative Agent Modules (`M1`–`M6`)**: `M1_INTELLIGENCE`, `M2_PLANNER`, `M3_TESTER`, `M4_REVIEWER`, `M5_DEBUGGER`, `M6_DOCS`.
- **Layer D — Persistent Knowledge Core** (`src/lib/reposage/knowledge-core.ts`, `store.ts`): Exact AST Dependency Graph, Dense Semantic Chunk Vector Index, Episodic Decision Memory (JSON-persisted), and Cost Metering Ledger.
- **Layer E — Execution**: Zero-key built-in AST + virtual `tsc` engine (or optional BYOK Gemini / OpenAI) + isolated `node:vm` sandbox.

---

## Public API Surface (`/v1/*` + `/hooks/github` + `/api/*`)

| Endpoint | Method | Purpose |
| :--- | :--- | :--- |
| `/v1/benchmarks` | `GET` | Execute the 10-case SWE & AppSec `RED → GREEN` benchmark suite |
| `/v1/tasks` | `POST` / `GET` | Create a RepoSage lifecycle run (`INTAKE → TRIAGE → PLAN_APPROVAL`) or list runs |
| `/v1/tasks/{id}` | `GET` | Run status, artifacts, loop counters, and budget burn |
| `/v1/tasks/{id}/trace` | `GET` | Replayable immutable step trace |
| `/v1/gates/{id}` | `GET` | Gate `G1` (Plan) or `G2` (Merge Evidence) payload |
| `/v1/gates/{id}/decision` | `POST` | Approve, amend, or reject with reason (persisted in Decision Memory) |
| `/v1/reviews/pre` | `POST` | On-demand M4 pre-review of any unified diff |
| `/v1/index/status` | `GET` / `POST` | M1 index freshness, semantic vector search, and exact symbol lookup |
| `/v1/costs/summary` | `GET` | Token spend & USD cost by run, agent module, and day |
| `/v1/memory/decisions` | `GET` | Search episodic decision memory records |
| `/api/github-context` | `POST` | Fetch open Issues & PR unified diffs from any public GitHub repository |
| `/hooks/github` | `POST` | Webhook entry point for GitHub `issues`, `pull_request`, and `check_run` events |

---

## Quick Start (Web, CLI & MCP)

```bash
bun install
bun run dev
```

Open `http://localhost:3000` (or visit [https://codepulse-ai-sand.vercel.app](https://codepulse-ai-sand.vercel.app)). Zero API keys are required.

### Terminal CLI

```bash
bun run cli -- audit .
bun run cli -- debug --file src/app.ts --log "TypeError: Cannot read properties of undefined"
bun run cli -- review --diff pr.patch
bun run bench
```

### MCP Server (Antigravity / Claude / Cursor)

```json
{
  "mcpServers": {
    "codepulse-ai": {
      "command": "bun",
      "args": ["run", "mcp"]
    }
  }
}
```

### Verification Gate

```bash
bun run typecheck   # tsc --noEmit (0 errors)
bun run lint        # ESLint (0 errors)
bun run test        # Bun test suite (16 pass, 0 fail, 73 assertions)
bun run bench       # 10-Case Empirical Benchmark (100% Pass@1)
bun run build       # Production Next.js build
```

---

## License

MIT © [Aditya Soni](https://github.com/mradityasonicse)
