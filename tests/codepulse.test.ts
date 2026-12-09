import { describe, expect, it } from "bun:test";
import { buildCodebaseGraph, computeBlastRadius } from "@/lib/analyzer/ast-graph";
import { createUnifiedDiff, parseUnifiedDiff } from "@/lib/analyzer/diff-engine";
import { runSandboxedVerificationAsync } from "@/lib/analyzer/sandbox-runner";
import { runVirtualTscDiagnostics } from "@/lib/analyzer/tsc-diagnostics";
import {
  reviewPullRequestDiff,
  runAutonomousDebugPipeline,
} from "@/lib/ai/agent-orchestrator";
import { runBenchmarkSuite } from "@/lib/benchmarks/suite";
import { DEMO_SCENARIOS } from "@/lib/demo/scenarios";
import { parseGitHubRepoInput } from "@/lib/github/fetch-repo";

describe("CodePulse AI Core Engine", () => {
  it("builds AST dependency graph, detects cycles, and computes blast radius", () => {
    const graph = buildCodebaseGraph([
      {
        path: "src/a.ts",
        content: `import { bFn } from "./b"; export function aFn() { return bFn(); }`,
      },
      {
        path: "src/b.ts",
        content: `import { cFn } from "./c"; export function bFn() { return cFn(); }`,
      },
      {
        path: "src/c.ts",
        content: `export function cFn() { return 42; }`,
      },
    ]);

    expect(graph.nodes).toHaveLength(3);
    expect(graph.edges).toHaveLength(2);
    expect(graph.circularDependencies).toHaveLength(0);

    const blast = computeBlastRadius(graph, "src/c.ts");
    expect(blast).toEqual(["src/b.ts", "src/a.ts"]);
  });

  it("detects circular dependencies accurately", () => {
    const graph = buildCodebaseGraph([
      {
        path: "src/x.ts",
        content: `import { y } from "./y"; export const x = 1;`,
      },
      {
        path: "src/y.ts",
        content: `import { x } from "./x"; export const y = 2;`,
      },
    ]);

    expect(graph.circularDependencies.length).toBeGreaterThanOrEqual(1);
    expect(graph.edges.some((e) => e.isCircular)).toBe(true);
  });

  it("produces valid unified diffs and parses them cleanly", () => {
    const orig = "const a = 1;\nconst b = 2;\n";
    const patched = "const a = 1;\nconst b = 3;\n";
    const diff = createUnifiedDiff("src/math.ts", orig, patched);

    expect(diff).toContain("--- a/src/math.ts");
    expect(diff).toContain("+++ b/src/math.ts");
    expect(diff).toContain("-const b = 2;");
    expect(diff).toContain("+const b = 3;");

    const parsed = parseUnifiedDiff(diff);
    expect(parsed).toHaveLength(1);
    expect(parsed[0].path).toBe("src/math.ts");
    expect(parsed[0].additions).toHaveLength(1);
    expect(parsed[0].deletions).toHaveLength(1);
  });

  it("demonstrates RED->GREEN verification across all 3 demo scenarios", async () => {
    for (const scenario of DEMO_SCENARIOS) {
      const analysis = await runAutonomousDebugPipeline({
        scenarioTitle: scenario.title,
        files: scenario.files,
        errorLog: scenario.errorLog,
      });

      const baselineRun = await runSandboxedVerificationAsync(
        analysis.patchedFile.originalContent,
        analysis.generatedTest.code
      );
      const patchedRun = await runSandboxedVerificationAsync(
        analysis.patchedFile.patchedContent,
        analysis.generatedTest.code
      );

      expect(baselineRun.passed).toBe(false);
      expect(patchedRun.passed).toBe(true);
      expect(patchedRun.passedTests).toBeGreaterThan(0);
    }
  });

  it("flags security issues in PR diff review", () => {
    const review = reviewPullRequestDiff(DEMO_SCENARIOS[0].sampleDiff);
    expect(review.verdict).toBe("request-changes");
    expect(review.findings.some((f) => f.category === "security")).toBe(true);
  });

  it("parses GitHub repository slugs and full URLs", () => {
    expect(parseGitHubRepoInput("vercel/next.js")).toEqual({
      owner: "vercel",
      repo: "next.js",
    });
    expect(parseGitHubRepoInput("https://github.com/mradityasonicse/codepulse-ai.git")).toEqual({
      owner: "mradityasonicse",
      repo: "codepulse-ai",
    });
    expect(parseGitHubRepoInput("invalid input with spaces")).toBeNull();
  });

  it("runs in-memory TypeScript compiler diagnostics accurately", () => {
    const buggy = [
      {
        path: "src/broken.ts",
        content: `export function add(a: number, b: number): number {\n  return a + "oops";\n}\n`,
      },
    ];
    const clean = [
      {
        path: "src/broken.ts",
        content: `export function add(a: number, b: number): number {\n  return a + b;\n}\n`,
      },
    ];
    expect(runVirtualTscDiagnostics(buggy).length).toBeGreaterThan(0);
    expect(runVirtualTscDiagnostics(clean)).toHaveLength(0);
  });

  it("detects expanded OWASP security rules (XSS, Path Traversal, SSRF, Weak Crypto)", () => {
    const graph = buildCodebaseGraph([
      {
        path: "src/vuln.ts",
        content: `import crypto from "crypto";
export function bad(req: { query: string; file: string; url: string }, el: { innerHTML: string }) {
  el.innerHTML = req.query;
  const p = path.join("/uploads", req.file);
  const h = crypto.createHash("md5").update(p).digest("hex");
  return fetch(\`https://proxy/\${req.url}\`) + h;
}`,
      },
    ]);
    const ruleIds = new Set(graph.findings.map((f) => f.ruleId));
    expect(ruleIds.has("CP-SEC-006")).toBe(true);
    expect(ruleIds.has("CP-SEC-007")).toBe(true);
    expect(ruleIds.has("CP-SEC-008")).toBe(true);
    expect(ruleIds.has("CP-SEC-009")).toBe(true);
  });

  it("passes 100% of the 10-case SWE & AppSec RED->GREEN benchmark suite", async () => {
    const report = await runBenchmarkSuite();
    expect(report.totalCases).toBe(10);
    expect(report.passedCases).toBe(10);
    expect(report.passAt1Rate).toBe(100);
    expect(report.localizationAccuracy).toBe(100);
    expect(report.redToGreenRate).toBe(100);
  });
});
