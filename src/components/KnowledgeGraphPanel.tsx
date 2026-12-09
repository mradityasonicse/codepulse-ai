"use client";

import React from "react";
import { GitBranch, ShieldAlert, Terminal } from "lucide-react";
import { DependencyGraph } from "@/components/DependencyGraph";
import { KnowledgeCorePanel } from "@/components/KnowledgeCorePanel";
import type {
  CodebaseGraph,
  CodeFile,
  GitHubIssueSummary,
  GitHubPRSummary,
  GraphNode,
} from "@/types/codepulse";

interface KnowledgeGraphPanelProps {
  graph: CodebaseGraph;
  files: CodeFile[];
  repoLabel: string;
  selectedNodeId: string | null;
  selectedNode: GraphNode | null;
  selectedBlastRadius: string[];
  memoryRefreshSignal: number;
  githubIssues: GitHubIssueSummary[];
  githubPrs: GitHubPRSummary[];
  activeGithubSlug: string | null;
  onSelectNode: (id: string) => void;
  onTriageIssue: (issue: GitHubIssueSummary) => void;
  onAuditPR: (pr: GitHubPRSummary) => void;
}

/** M1 Knowledge Core workspace: AST dependency graph, node inspector, security scan, TSC diagnostics, and GitHub triage. */
export function KnowledgeGraphPanel({
  graph,
  files,
  repoLabel,
  selectedNodeId,
  selectedNode,
  selectedBlastRadius,
  memoryRefreshSignal,
  githubIssues,
  githubPrs,
  activeGithubSlug,
  onSelectNode,
  onTriageIssue,
  onAuditPR,
}: KnowledgeGraphPanelProps) {
  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <div className="lg:col-span-8 panel-surface rounded-xl p-4 space-y-3">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-sm font-semibold text-white">
                Interactive Module Dependency &amp; Blast-Radius Map
              </h2>
              <p className="text-xs text-zinc-300">
                Click or press Enter on any node to compute transitive upstream blast radius and inspect AST complexity.
              </p>
            </div>
          </div>
          <DependencyGraph
            graph={graph}
            selectedNodeId={selectedNodeId}
            blastRadiusIds={selectedBlastRadius}
            onSelectNode={onSelectNode}
          />
        </div>

        <div className="lg:col-span-4 panel-surface rounded-xl p-4 space-y-4">
          <h2 className="text-sm font-semibold text-white">Node Telemetry Inspector</h2>
          {selectedNode ? (
            <div className="space-y-3">
              <div className="inset-surface rounded-lg p-3 space-y-1">
                <div className="text-xs font-mono text-cyan-300 break-all">{selectedNode.id}</div>
                <div className="text-[11px] font-mono text-zinc-300">
                  {selectedNode.language} • {selectedNode.loc} LOC • Complexity {selectedNode.complexity}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2 text-xs font-mono">
                <div className="inset-surface rounded p-2.5">
                  <div className="text-[10px] text-zinc-400">RISK SCORE</div>
                  <div className="text-base font-bold text-orange-400">
                    {selectedNode.riskScore}/100
                  </div>
                </div>
                <div className="inset-surface rounded p-2.5">
                  <div className="text-[10px] text-zinc-400">BLAST RADIUS</div>
                  <div className="text-base font-bold text-white">
                    {selectedBlastRadius.length} callers
                  </div>
                </div>
              </div>

              <div>
                <div className="text-[11px] font-mono text-zinc-400 mb-1">
                  EXPORTED SYMBOLS ({selectedNode.exports.length})
                </div>
                <div className="flex flex-wrap gap-1">
                  {selectedNode.exports.length > 0 ? (
                    selectedNode.exports.map((sym) => (
                      <span
                        key={sym}
                        className="px-2 py-0.5 rounded text-[11px] font-mono bg-white/[0.05] text-zinc-200 border border-white/10"
                      >
                        {sym}
                      </span>
                    ))
                  ) : (
                    <span className="text-xs font-mono text-zinc-400">No named exports</span>
                  )}
                </div>
              </div>

              <div>
                <div className="text-[11px] font-mono text-zinc-400 mb-1">
                  UPSTREAM IMPACTED MODULES
                </div>
                <div className="space-y-1">
                  {selectedBlastRadius.length > 0 ? (
                    selectedBlastRadius.map((id) => (
                      <button
                        key={id}
                        type="button"
                        onClick={() => onSelectNode(id)}
                        className="w-full text-left px-2.5 py-1 rounded text-[11px] font-mono bg-orange-500/10 text-orange-300 border border-orange-500/25 hover:bg-orange-500/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-400"
                      >
                        {id}
                      </button>
                    ))
                  ) : (
                    <div className="text-xs font-mono text-zinc-400">None (entry/leaf node)</div>
                  )}
                </div>
              </div>
            </div>
          ) : (
            <div className="text-xs font-mono text-zinc-400">Select a node in the graph.</div>
          )}
        </div>
      </div>

      <div className="panel-surface rounded-xl p-4 space-y-3">
        <div className="flex items-center gap-2">
          <ShieldAlert className="w-4 h-4 text-orange-400" aria-hidden="true" />
          <h2 className="text-sm font-semibold text-white">
            Static Security &amp; Reliability Findings ({graph.findings.length})
          </h2>
        </div>

        {graph.findings.length === 0 ? (
          <div className="inset-surface rounded-lg p-4 text-xs font-mono text-emerald-400">
            Zero static security or reliability rule violations detected across indexed files.
          </div>
        ) : (
          <div className="space-y-2">
            {graph.findings.map((finding) => (
              <div
                key={finding.id}
                className="inset-surface rounded-lg p-3 flex flex-col md:flex-row md:items-center justify-between gap-3"
              >
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`px-2 py-0.5 rounded text-[10px] font-mono uppercase ${
                        finding.severity === "critical" || finding.severity === "high"
                          ? "bg-red-500/15 text-red-300 border border-red-500/30"
                          : "bg-orange-500/15 text-orange-300 border border-orange-500/30"
                      }`}
                    >
                      {finding.severity}
                    </span>
                    <span className="text-xs font-mono text-cyan-300">{finding.ruleId}</span>
                    <span className="text-xs font-semibold text-white">{finding.title}</span>
                    <span className="text-[11px] font-mono text-zinc-300">
                      {finding.file}:{finding.line}
                    </span>
                  </div>
                  <p className="text-xs text-zinc-300">{finding.description}</p>
                  <p className="text-[11px] font-mono text-emerald-300">
                    Fix: {finding.remediation}
                  </p>
                </div>
                <code className="text-[11px] font-mono bg-black/40 px-2.5 py-1.5 rounded text-zinc-300 max-w-md overflow-x-auto whitespace-nowrap">
                  {finding.snippet}
                </code>
              </div>
            ))}
          </div>
        )}
      </div>

      <KnowledgeCorePanel
        files={files}
        repoLabel={repoLabel}
        refreshSignal={memoryRefreshSignal}
        mode="memory"
      />

      <div className="panel-surface rounded-xl p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Terminal className="w-4 h-4 text-cyan-400" aria-hidden="true" />
            <h2 className="text-sm font-semibold text-white">
              In-Memory TypeScript Compiler Diagnostics ({graph.compilerDiagnostics?.length ?? 0})
            </h2>
          </div>
          <span className="text-[11px] font-mono text-zinc-400">ts.createProgram --strict</span>
        </div>
        {!graph.compilerDiagnostics || graph.compilerDiagnostics.length === 0 ? (
          <div className="inset-surface rounded-lg p-3.5 text-xs font-mono text-emerald-400">
            0 TypeScript syntactic/semantic compiler errors detected across virtual program.
          </div>
        ) : (
          <div className="space-y-1.5">
            {graph.compilerDiagnostics.slice(0, 12).map((d, idx) => (
              <div
                key={`${d.file}-${d.line}-${d.code}-${idx}`}
                className="inset-surface rounded-lg px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-xs font-mono"
              >
                <span className="text-red-300">
                  TS{d.code} ({d.file}:{d.line}:{d.column})
                </span>
                <span className="text-zinc-300 flex-1 min-w-[200px]">{d.message}</span>
              </div>
            ))}
          </div>
        )}
      </div>

      {(githubIssues.length > 0 || githubPrs.length > 0) && (
        <div className="panel-surface rounded-xl p-4 space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <GitBranch className="w-4 h-4 text-orange-400" aria-hidden="true" />
              <h2 className="text-sm font-semibold text-white">
                Live GitHub Issues &amp; Open PRs ({activeGithubSlug})
              </h2>
            </div>
            <span className="text-[11px] font-mono text-zinc-300">
              1-Click Autonomous Triage or PR Diff Audit
            </span>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {githubIssues.map((issue) => (
              <div
                key={`issue-${issue.number}`}
                className="inset-surface rounded-lg p-3 flex items-center justify-between gap-3"
              >
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-white truncate">
                    #{issue.number} {issue.title}
                  </div>
                  <div className="text-[11px] font-mono text-zinc-400">
                    Issue by @{issue.author}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => onTriageIssue(issue)}
                  className="px-2.5 py-1 rounded text-[11px] font-mono font-semibold bg-orange-500/15 text-orange-300 border border-orange-500/35 hover:bg-orange-500/25 shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-400"
                >
                  Triage Issue
                </button>
              </div>
            ))}
            {githubPrs.map((pr) => (
              <div
                key={`pr-${pr.number}`}
                className="inset-surface rounded-lg p-3 flex items-center justify-between gap-3"
              >
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-white truncate">
                    PR #{pr.number} {pr.title}
                  </div>
                  <div className="text-[11px] font-mono text-zinc-400">
                    {pr.headRef} → {pr.baseRef}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => onAuditPR(pr)}
                  className="px-2.5 py-1 rounded text-[11px] font-mono font-semibold bg-cyan-500/15 text-cyan-300 border border-cyan-500/35 hover:bg-cyan-500/25 shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400"
                >
                  Audit PR Diff
                </button>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
