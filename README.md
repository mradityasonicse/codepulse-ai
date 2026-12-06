# CodePulse AI

**Autonomous Codebase Intelligence, Root-Cause Debugger & RED→GREEN Verification Agent**

Built for **Track 4: Developer Tools & AI Engineering** — going beyond simple code generation to participate across debugging, dependency analysis, automated test verification, and pull-request security review.

## Key Capabilities

1. **01 // Autonomous 4-Stage Debugger**
   - **Triage & Stack-Trace Resolution**: Maps runtime stack traces to exact AST modules and symbols.
   - **Blast-Radius Traversal**: Computes transitive upstream callers impacted by a faulty module.
   - **Minimal Surgical Patch Synthesis**: Produces line-accurate unified diffs (`--- a/... +++ b/...`) using either the zero-key built-in AST/heuristic engine or optional BYOK (`Gemini` / `OpenAI`).
   - **RED → GREEN Sandboxed Verification Gate**: Executes generated regression tests inside an isolated `node:vm` sandbox against *both* the unpatched baseline (proving reproduction) and the patched module (proving the fix).

2. **02 // AST Codebase Graph & Security Audit**
   - Parses TypeScript/JavaScript via the real TypeScript Compiler AST (`typescript`) and Python modules via structured inspection.
   - Detects circular dependencies, cyclomatic complexity hotspots, and OWASP/reliability anti-patterns (`eval`, command injection, SQL interpolation, prototype pollution, async check-then-act races, unguarded `JSON.parse`).
   - Load any **public GitHub repository** (`owner/repo` or full URL) directly in the UI.

3. **03 // Automated PR Diff Reviewer**
   - Audits unified `git diff` patches for security vulnerabilities, type-safety bypasses (`any`), debug leaks, and recommends targeted regression tests.

## Quick Start

```bash
bun install
bun run dev
```

Open `http://localhost:3000`. All 3 case studies work out of the box with **zero API keys required**. You can optionally add a Gemini or OpenAI API key via the **LLM Key (Optional)** drawer in the header (kept in memory only) or `.env.local`.

## Verification Commands

```bash
bun run typecheck   # tsc --noEmit
bun run lint        # ESLint
bun run test        # Bun test suite (AST graph, diff engine, RED->GREEN VM proofs, PR review)
bun run build       # Production Next.js build
```
