"use client";

import React, { useState } from "react";
import { CheckCircle2, Cpu, Gauge, Play, ShieldCheck, Terminal, XCircle } from "lucide-react";
import type { BenchmarkSuiteReport } from "@/types/codepulse";

interface BenchmarkLabPanelProps {
  initialReport?: BenchmarkSuiteReport | null;
}

export function BenchmarkLabPanel({ initialReport = null }: BenchmarkLabPanelProps) {
  const [report, setReport] = useState<BenchmarkSuiteReport | null>(initialReport);
  const [isRunning, setIsRunning] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleRunBenchmarks = async () => {
    setIsRunning(true);
    setErrorMsg(null);
    try {
      const res = await fetch("/v1/benchmarks", { method: "GET" });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Benchmark suite failed");
      setReport(data as BenchmarkSuiteReport);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to run benchmarks");
    } finally {
      setIsRunning(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="panel-surface rounded-xl p-4 sm:p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <Gauge className="w-4 h-4 text-orange-400" />
            <h2 className="text-sm sm:text-base font-semibold text-white">
              Empirical SWE &amp; AppSec Verification Benchmark (10 Cases)
            </h2>
          </div>
          <p className="text-xs text-zinc-400 font-mono">
            Executes real AST localization, surgical patch synthesis, virtual{" "}
            <code className="text-cyan-300">tsc --strict</code> diagnostics, and{" "}
            <code className="text-emerald-300">node:vm</code> RED→GREEN verification across 10 vulnerability &amp; bug classes.
          </p>
        </div>

        <button
          type="button"
          onClick={handleRunBenchmarks}
          disabled={isRunning}
          className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-md text-xs font-mono font-semibold bg-orange-500 hover:bg-orange-400 text-black active:scale-[0.97] transition disabled:opacity-50 shrink-0"
        >
          <Play className="w-3.5 h-3.5" />
          {isRunning ? "Running 10-Case Suite..." : report ? "Re-Run Live Benchmark" : "Run Live Benchmark"}
        </button>
      </div>

      {errorMsg && (
        <div role="alert" className="rounded-lg border border-red-500/40 bg-red-500/10 px-4 py-2.5 text-xs font-mono text-red-200">
          {errorMsg}
        </div>
      )}

      {!report ? (
        <div className="panel-surface rounded-xl p-8 text-center space-y-3">
          <Cpu className="w-8 h-8 text-cyan-400 mx-auto" />
          <div className="text-sm font-semibold text-white">
            Ready to verify CodePulse AI end-to-end
          </div>
          <p className="text-xs font-mono text-zinc-400 max-w-xl mx-auto">
            Click <span className="text-orange-400">Run Live Benchmark</span> above (or run{" "}
            <code className="text-cyan-300">bun run bench</code> in terminal) to measure Pass@1,
            fault localization accuracy, and RED→GREEN proof rate in real time.
          </p>
        </div>
      ) : (
        <>
          {/* Summary KPI Strip */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="panel-surface rounded-lg p-3.5">
              <div className="text-[10px] font-mono uppercase text-zinc-400">Pass@1 Verified</div>
              <div className="text-xl font-bold font-mono text-emerald-400 mt-1">
                {report.passAt1Rate}%
              </div>
              <div className="text-[11px] font-mono text-zinc-400 mt-0.5">
                {report.passedCases} / {report.totalCases} cases passed
              </div>
            </div>
            <div className="panel-surface rounded-lg p-3.5">
              <div className="text-[10px] font-mono uppercase text-zinc-400">
                Fault Localization
              </div>
              <div className="text-xl font-bold font-mono text-cyan-400 mt-1">
                {report.localizationAccuracy}%
              </div>
              <div className="text-[11px] font-mono text-zinc-400 mt-0.5">
                AST + stack frame precision
              </div>
            </div>
            <div className="panel-surface rounded-lg p-3.5">
              <div className="text-[10px] font-mono uppercase text-zinc-400">
                RED → GREEN Proof
              </div>
              <div className="text-xl font-bold font-mono text-orange-400 mt-1">
                {report.redToGreenRate}%
              </div>
              <div className="text-[11px] font-mono text-zinc-400 mt-0.5">
                Isolated node:vm sandbox
              </div>
            </div>
            <div className="panel-surface rounded-lg p-3.5">
              <div className="text-[10px] font-mono uppercase text-zinc-400">
                Avg Case Latency
              </div>
              <div className="text-xl font-bold font-mono text-white mt-1">
                {report.avgLatencyMs}ms
              </div>
              <div className="text-[11px] font-mono text-zinc-400 mt-0.5">
                Total suite: {report.totalDurationMs}ms
              </div>
            </div>
          </div>

          {/* Case Breakdown Table */}
          <div className="panel-surface rounded-xl p-4 overflow-x-auto">
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-emerald-400" />
                <h3 className="text-sm font-semibold text-white">Per-Case Verification Matrix</h3>
              </div>
              <span className="text-[11px] font-mono text-zinc-400">
                Ran at {new Date(report.generatedAt).toLocaleTimeString()}
              </span>
            </div>

            <table className="w-full text-left border-collapse text-xs font-mono">
              <thead>
                <tr className="border-b border-white/[0.08] text-[10px] uppercase text-zinc-400">
                  <th scope="col" className="py-2 pr-3">ID</th>
                  <th scope="col" className="py-2 pr-3">Benchmark Task</th>
                  <th scope="col" className="py-2 pr-3">Category</th>
                  <th scope="col" className="py-2 pr-3">Baseline (RED)</th>
                  <th scope="col" className="py-2 pr-3">Patched (GREEN)</th>
                  <th scope="col" className="py-2 pr-3">TSC Errors</th>
                  <th scope="col" className="py-2 pr-3">Latency</th>
                  <th scope="col" className="py-2">Verdict</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.05]">
                {report.cases.map((c) => (
                  <tr key={c.id} className="hover:bg-white/[0.02]">
                    <td className="py-2.5 pr-3 text-cyan-300 whitespace-nowrap">{c.id}</td>
                    <td className="py-2.5 pr-3 text-zinc-200 font-sans font-medium">
                      <div>{c.title}</div>
                      <div className="text-[11px] font-mono text-zinc-400">{c.detectedFile}</div>
                    </td>
                    <td className="py-2.5 pr-3">
                      <span className="px-2 py-0.5 rounded bg-white/[0.05] text-zinc-300 text-[10px] uppercase">
                        {c.category}
                      </span>
                    </td>
                    <td className="py-2.5 pr-3">
                      <span
                        className={`inline-flex items-center gap-1 ${
                          !c.baselineRedPassed ? "text-red-400" : "text-orange-400"
                        }`}
                      >
                        {!c.baselineRedPassed ? "FAIL (RED)" : "PASS"}
                      </span>
                    </td>
                    <td className="py-2.5 pr-3">
                      <span
                        className={`inline-flex items-center gap-1 ${
                          c.patchedGreenPassed ? "text-emerald-400" : "text-red-400"
                        }`}
                      >
                        {c.patchedGreenPassed ? "PASS (GREEN)" : "FAIL"}
                      </span>
                    </td>
                    <td className="py-2.5 pr-3 text-zinc-300">
                      {c.tscErrorsBefore} → {c.tscErrorsAfter}
                    </td>
                    <td className="py-2.5 pr-3 text-zinc-400">{c.latencyMs}ms</td>
                    <td className="py-2.5">
                      {c.passed ? (
                        <span className="inline-flex items-center gap-1 text-emerald-400 font-semibold">
                          <CheckCircle2 className="w-3.5 h-3.5" /> PASS
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-red-400 font-semibold">
                          <XCircle className="w-3.5 h-3.5" /> FAIL
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* CLI & MCP Integration Card */}
          <div className="panel-surface rounded-xl p-4 grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="inset-surface rounded-lg p-3.5 space-y-2">
              <div className="flex items-center gap-2 text-xs font-mono text-cyan-300 font-semibold">
                <Terminal className="w-3.5 h-3.5" /> Terminal CLI Surface
              </div>
              <pre className="text-[11px] font-mono text-zinc-300 overflow-x-auto leading-relaxed">
{`bun run cli -- audit .
bun run cli -- debug --file src/app.ts --log "TypeError..."
bun run cli -- review --diff pr.patch
bun run bench`}
              </pre>
            </div>
            <div className="inset-surface rounded-lg p-3.5 space-y-2">
              <div className="flex items-center gap-2 text-xs font-mono text-orange-300 font-semibold">
                <Cpu className="w-3.5 h-3.5" /> Model Context Protocol (MCP) Server
              </div>
              <pre className="text-[11px] font-mono text-zinc-300 overflow-x-auto leading-relaxed">
{`{
  "mcpServers": {
    "codepulse-ai": {
      "command": "bun",
      "args": ["run", "mcp"]
    }
  }
}`}
              </pre>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
