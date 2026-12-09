"use client";

import React from "react";
import { CheckCircle2 } from "lucide-react";
import type { CodebaseGraph, VerificationRunResult } from "@/types/codepulse";

interface VerifyComparison {
  baseline: VerificationRunResult;
  patched: VerificationRunResult;
}

interface StudioMetricsStripProps {
  repoLabel: string;
  filesCount: number;
  graph: CodebaseGraph | null;
  verifyComparison: VerifyComparison | null;
}

/** Displays top-level KPI telemetry for the active workspace, AST complexity, security hits, and VM verification. */
export function StudioMetricsStrip({
  repoLabel,
  filesCount,
  graph,
  verifyComparison,
}: StudioMetricsStripProps) {
  return (
    <section aria-label="Workspace metrics summary" className="grid grid-cols-2 lg:grid-cols-4 gap-3">
      <div className="panel-surface rounded-lg p-3.5">
        <div className="text-[10px] font-mono uppercase tracking-wider text-zinc-400">
          Active Workspace
        </div>
        <div className="mt-1 text-sm font-semibold text-white truncate" title={repoLabel}>
          {repoLabel}
        </div>
        <div className="mt-1 text-[11px] font-mono text-cyan-400">
          {graph?.metrics.totalFiles ?? filesCount} modules indexed
        </div>
      </div>

      <div className="panel-surface rounded-lg p-3.5">
        <div className="text-[10px] font-mono uppercase tracking-wider text-zinc-400">
          AST Complexity / LOC
        </div>
        <div className="mt-1 text-xl font-bold font-mono text-white">
          {graph?.metrics.avgComplexity ?? "—"}{" "}
          <span className="text-xs font-normal text-zinc-300">
            avg / {graph?.metrics.totalLoc ?? 0} LOC
          </span>
        </div>
        <div className="mt-1 text-[11px] font-mono text-zinc-400">
          Max blast radius: {graph?.metrics.maxBlastRadius ?? 0} callers
        </div>
      </div>

      <div className="panel-surface rounded-lg p-3.5">
        <div className="text-[10px] font-mono uppercase tracking-wider text-zinc-400">
          Static Security &amp; Race Hits
        </div>
        <div className="mt-1 text-xl font-bold font-mono text-orange-400">
          {graph?.findings.length ?? 0}{" "}
          <span className="text-xs font-normal text-zinc-300">
            ({graph?.metrics.criticalFindings ?? 0} high/crit)
          </span>
        </div>
        <div className="mt-1 text-[11px] font-mono text-zinc-400">
          Cycles detected: {graph?.circularDependencies.length ?? 0}
        </div>
      </div>

      <div className="panel-surface rounded-lg p-3.5">
        <div className="text-[10px] font-mono uppercase tracking-wider text-zinc-400">
          Verification Gate
        </div>
        <div className="mt-1 text-sm font-bold font-mono">
          {verifyComparison ? (
            verifyComparison.patched.passed ? (
              <span className="text-emerald-400 flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                RED ({verifyComparison.baseline.failedTests} fail) → GREEN (
                {verifyComparison.patched.passedTests}/{verifyComparison.patched.totalTests} pass)
              </span>
            ) : (
              <span className="text-red-400">Patch Verification Failed</span>
            )
          ) : (
            <span className="text-zinc-200">Ready to Execute Sandbox</span>
          )}
        </div>
        <div className="mt-1 text-[11px] font-mono text-zinc-400">
          Isolated Node VM (1.5s guard)
        </div>
      </div>
    </section>
  );
}
