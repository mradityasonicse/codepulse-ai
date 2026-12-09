#!/usr/bin/env bun
import fs from "node:fs";
import path from "node:path";
import { reviewPullRequestDiff, runAutonomousDebugPipeline } from "@/lib/ai/agent-orchestrator";
import { buildCodebaseGraph } from "@/lib/analyzer/ast-graph";
import { runSandboxedVerificationAsync } from "@/lib/analyzer/sandbox-runner";
import { runBenchmarkSuite } from "@/lib/benchmarks/suite";
import type { CodeFile } from "@/types/codepulse";

const ALLOWED_EXTS = new Set([".ts", ".tsx", ".js", ".jsx", ".mjs", ".py"]);
const SKIP_DIRS = new Set(["node_modules", ".next", ".git", "dist", "build", "coverage", ".codepulse"]);

function collectWorkspaceFiles(rootDir: string, maxFiles = 50): CodeFile[] {
  const results: CodeFile[] = [];
  function walk(dir: string) {
    if (results.length >= maxFiles) return;
    let entries: fs.Dirent[];
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const entry of entries) {
      if (results.length >= maxFiles) break;
      if (entry.isDirectory()) {
        if (!SKIP_DIRS.has(entry.name)) {
          walk(path.join(dir, entry.name));
        }
      } else if (entry.isFile()) {
        const ext = path.extname(entry.name).toLowerCase();
        if (!ALLOWED_EXTS.has(ext)) continue;
        const full = path.join(dir, entry.name);
        try {
          const stat = fs.statSync(full);
          if (stat.size > 65_000) continue;
          const content = fs.readFileSync(full, "utf8");
          const rel = path.relative(rootDir, full).replace(/\\/g, "/");
          results.push({ path: rel, content });
        } catch {
          // Skip unreadable files
        }
      }
    }
  }
  walk(rootDir);
  return results;
}

function getFlag(args: string[], flag: string): string | undefined {
  const idx = args.indexOf(flag);
  if (idx !== -1 && idx + 1 < args.length) return args[idx + 1];
  return undefined;
}

async function main() {
  const args = process.argv.slice(2);
  const cmd = args[0] ?? "help";
  const asJson = args.includes("--json");

  if (cmd === "audit") {
    const targetDir = path.resolve(args[1] && !args[1].startsWith("--") ? args[1] : process.cwd());
    const files = collectWorkspaceFiles(targetDir);
    if (files.length === 0) {
      console.error(`No supported source files found in ${targetDir}`);
      process.exit(1);
    }
    const graph = buildCodebaseGraph(files);
    if (asJson) {
      console.log(JSON.stringify(graph, null, 2));
      return;
    }
    console.log(`\nCodePulse AI // Repository Audit: ${targetDir}`);
    console.log(`Files: ${graph.metrics.totalFiles} | LOC: ${graph.metrics.totalLoc} | Avg Complexity: ${graph.metrics.avgComplexity} | Max Blast Radius: ${graph.metrics.maxBlastRadius}`);
    console.log(`Circular Dependencies: ${graph.circularDependencies.length} | Security/Reliability Findings: ${graph.findings.length} | TSC Diagnostics: ${graph.compilerDiagnostics?.length ?? 0}`);
    console.log(`Hotspots: ${graph.hotspots.join(", ") || "none"}`);
    if (graph.findings.length > 0) {
      console.log("\nFindings:");
      for (const f of graph.findings.slice(0, 15)) {
        console.log(`  [${f.severity.toUpperCase()}] ${f.ruleId} ${f.file}:${f.line} — ${f.title}`);
      }
    }
    return;
  }

  if (cmd === "debug") {
    const fileArg = getFlag(args, "--file");
    const logArg = getFlag(args, "--log") ?? "RuntimeException in target module";
    if (!fileArg) {
      console.error("Usage: codepulse debug --file <path> [--log <errorLog>]");
      process.exit(1);
    }
    const resolved = path.resolve(fileArg);
    const content = fs.readFileSync(resolved, "utf8");
    const relPath = path.relative(process.cwd(), resolved).replace(/\\/g, "/");
    const analysis = await runAutonomousDebugPipeline({
      scenarioTitle: `CLI Debug (${relPath})`,
      files: [{ path: relPath, content }],
      errorLog: logArg,
    });
    const [baseline, patched] = await Promise.all([
      runSandboxedVerificationAsync(analysis.patchedFile.originalContent, analysis.generatedTest.code),
      runSandboxedVerificationAsync(analysis.patchedFile.patchedContent, analysis.generatedTest.code),
    ]);
    if (asJson) {
      console.log(JSON.stringify({ analysis, verification: { baseline, patched } }, null, 2));
      return;
    }
    console.log(`\nRoot Cause: ${analysis.rootCause.title} (${analysis.rootCause.severity.toUpperCase()}, ${analysis.rootCause.confidence}% conf)`);
    console.log(`File: ${analysis.rootCause.primaryFile}`);
    console.log(`Summary: ${analysis.rootCause.summary}`);
    console.log(`\nUnified Diff:\n${analysis.unifiedDiff}`);
    console.log(`RED -> GREEN Verification: baseline=${baseline.passed ? "PASS" : "FAIL (RED)"} -> patched=${patched.passed ? "PASS (GREEN)" : "FAIL"}`);
    return;
  }

  if (cmd === "review") {
    const diffPath = getFlag(args, "--diff");
    if (!diffPath) {
      console.error("Usage: codepulse review --diff <patchFile>");
      process.exit(1);
    }
    const diffText = fs.readFileSync(path.resolve(diffPath), "utf8");
    const review = reviewPullRequestDiff(diffText);
    if (asJson) {
      console.log(JSON.stringify(review, null, 2));
    } else {
      console.log(`\nM4 PR Review Verdict: ${review.verdict.toUpperCase()} (Score: ${review.overallScore}/100)`);
      console.log(review.summary);
      for (const f of review.findings) {
        console.log(`  [${f.severity.toUpperCase()}] ${f.file}:${f.line} — ${f.title}`);
      }
    }
    if (review.verdict === "request-changes") process.exit(1);
    return;
  }

  if (cmd === "bench") {
    const report = await runBenchmarkSuite();
    if (asJson) {
      console.log(JSON.stringify(report, null, 2));
      return;
    }
    console.log(`\nCodePulse AI // 10-Case Empirical SWE & AppSec Benchmark`);
    console.log(`Pass@1: ${report.passAt1Rate}% (${report.passedCases}/${report.totalCases}) | Localization: ${report.localizationAccuracy}% | RED->GREEN: ${report.redToGreenRate}% | Avg Latency: ${report.avgLatencyMs}ms\n`);
    for (const c of report.cases) {
      const status = c.passed ? "PASS" : "FAIL";
      console.log(`  [${status}] ${c.id} | ${c.title} | RED=${c.baselineRedPassed ? "P" : "F"} -> GREEN=${c.patchedGreenPassed ? "P" : "F"} | ${c.latencyMs}ms`);
    }
    if (report.passedCases < report.totalCases) process.exit(1);
    return;
  }

  console.log(`CodePulse AI // RepoSage CLI

Usage:
  bun run cli -- audit [dir] [--json]
  bun run cli -- debug --file <path> [--log "<error>"] [--json]
  bun run cli -- review --diff <diff-file> [--json]
  bun run bench [--json]
`);
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : String(err));
  process.exit(1);
});
