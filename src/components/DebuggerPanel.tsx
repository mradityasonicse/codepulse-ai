"use client";

import React from "react";
import {
  CheckCircle2,
  ChevronRight,
  FileCode2,
  Play,
  RefreshCw,
  Sparkles,
  Terminal,
  XCircle,
} from "lucide-react";
import { DiffViewer } from "@/components/DiffViewer";
import type { CodeFile, DebugAnalysisResult, VerificationRunResult } from "@/types/codepulse";

export type OutputSubTab = "diff" | "test" | "verify";

interface VerifyComparison {
  baseline: VerificationRunResult;
  patched: VerificationRunResult;
}

interface DebuggerPanelProps {
  files: CodeFile[];
  activeFile: CodeFile | undefined;
  errorLog: string;
  activeScenarioTitle: string;
  debugResult: DebugAnalysisResult | null;
  verifyComparison: VerifyComparison | null;
  outputSubTab: OutputSubTab;
  isDebugging: boolean;
  isAnalyzingGraph: boolean;
  isVerifying: boolean;
  onErrorLogChange: (val: string) => void;
  onSelectFile: (path: string) => void;
  onUpdateFileContent: (path: string, content: string) => void;
  onRunDebug: () => void;
  onReindexGraph: () => void;
  onSubTabChange: (tab: OutputSubTab) => void;
  onRunVerify: () => void;
}

/** Interactive autonomous debugger, editable workspace modules, surgical diff, and RED->GREEN VM proof. */
export function DebuggerPanel({
  files,
  activeFile,
  errorLog,
  debugResult,
  verifyComparison,
  outputSubTab,
  isDebugging,
  isAnalyzingGraph,
  isVerifying,
  onErrorLogChange,
  onSelectFile,
  onUpdateFileContent,
  onRunDebug,
  onReindexGraph,
  onSubTabChange,
  onRunVerify,
}: DebuggerPanelProps) {
  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
      <div className="lg:col-span-5 space-y-4">
        <div className="panel-surface rounded-xl p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Terminal className="w-4 h-4 text-orange-400" aria-hidden="true" />
              <h2 className="text-sm font-semibold tracking-tight text-white">
                Failure Signal &amp; Stack Trace
              </h2>
            </div>
            <button
              type="button"
              onClick={onRunDebug}
              disabled={isDebugging}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-mono font-semibold bg-orange-500 hover:bg-orange-400 text-black active:scale-[0.97] transition disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-300"
            >
              {isDebugging ? (
                <>
                  <RefreshCw className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                  Diagnosing...
                </>
              ) : (
                <>
                  <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
                  Run Debug Agent
                </>
              )}
            </button>
          </div>

          <textarea
            value={errorLog}
            onChange={(e) => onErrorLogChange(e.target.value)}
            rows={5}
            aria-label="Stack trace or error log"
            className="w-full p-3 rounded-lg inset-surface font-mono text-xs text-red-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-400 resize-y"
          />
        </div>

        <div className="panel-surface rounded-xl p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <FileCode2 className="w-4 h-4 text-cyan-400" aria-hidden="true" />
              <h2 className="text-sm font-semibold tracking-tight text-white">
                Workspace Modules ({files.length})
              </h2>
            </div>
            <button
              type="button"
              onClick={onReindexGraph}
              disabled={isAnalyzingGraph}
              className="text-[11px] font-mono text-cyan-400 hover:text-cyan-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400 rounded px-1"
            >
              {isAnalyzingGraph ? "Re-indexing..." : "Re-index AST"}
            </button>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {files.map((f) => {
              const isActive = f.path === activeFile?.path;
              const isSuspect = debugResult?.rootCause.primaryFile === f.path;
              return (
                <button
                  key={f.path}
                  type="button"
                  aria-pressed={isActive}
                  onClick={() => onSelectFile(f.path)}
                  className={`px-2.5 py-1 rounded text-[11px] font-mono border transition flex items-center gap-1.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400 ${
                    isActive
                      ? "bg-white/10 text-white border-white/25"
                      : "bg-white/[0.02] text-zinc-300 border-white/[0.07] hover:text-white"
                  }`}
                >
                  {isSuspect && <span className="w-1.5 h-1.5 rounded-full bg-orange-500" aria-hidden="true" />}
                  {f.path.split("/").pop()}
                </button>
              );
            })}
          </div>

          {activeFile && (
            <div className="space-y-1.5">
              <div className="text-[11px] font-mono text-zinc-400 flex items-center justify-between">
                <span>{activeFile.path}</span>
                <span>Editable Source</span>
              </div>
              <textarea
                value={activeFile.content}
                onChange={(e) => onUpdateFileContent(activeFile.path, e.target.value)}
                rows={13}
                aria-label={`Source code for ${activeFile.path}`}
                className="w-full p-3 rounded-lg inset-surface font-mono text-xs text-zinc-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400 leading-relaxed"
              />
            </div>
          )}
        </div>
      </div>

      <div className="lg:col-span-7 space-y-4">
        <div className="panel-surface rounded-xl p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold tracking-tight text-white">
              Autonomous 4-Stage Execution Trace
            </h2>
            {debugResult && (
              <span className="text-[11px] font-mono text-zinc-300">
                Engine: <span className="text-cyan-300">{debugResult.providerUsed}</span>
              </span>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {(debugResult?.steps ?? []).map((step, i) => (
              <div
                key={step.stage}
                className="inset-surface rounded-lg p-3 border-l-2 border-l-emerald-400 space-y-1.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-mono font-semibold text-white">
                    0{i + 1}. {step.title}
                  </span>
                  <span className="text-[10px] font-mono text-emerald-400">
                    {step.durationMs}ms
                  </span>
                </div>
                <p className="text-xs text-zinc-300 leading-snug">{step.summary}</p>
                <ul className="space-y-0.5 pt-1">
                  {step.details.map((d, idx) => (
                    <li key={idx} className="text-[11px] font-mono text-zinc-400 flex items-start gap-1">
                      <ChevronRight className="w-3 h-3 text-zinc-400 shrink-0 mt-0.5" aria-hidden="true" />
                      <span className="break-all">{d}</span>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </div>

        {debugResult && (
          <div className="panel-surface rounded-xl p-4 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="px-2 py-0.5 rounded text-[10px] font-mono uppercase bg-orange-500/15 text-orange-300 border border-orange-500/30">
                    {debugResult.rootCause.category}
                  </span>
                  <span className="px-2 py-0.5 rounded text-[10px] font-mono uppercase bg-red-500/15 text-red-300 border border-red-500/30">
                    {debugResult.rootCause.severity}
                  </span>
                  <span className="text-[11px] font-mono text-zinc-300">
                    {debugResult.rootCause.primaryFile}:L{debugResult.rootCause.lineRange[0]}-L
                    {debugResult.rootCause.lineRange[1]}
                  </span>
                </div>
                <h3 className="text-base font-bold text-white">
                  {debugResult.rootCause.title}
                </h3>
                <p className="text-xs sm:text-sm text-zinc-300 leading-relaxed">
                  {debugResult.rootCause.summary}
                </p>
              </div>

              <div className="shrink-0 inset-surface rounded-lg px-3 py-2 text-right">
                <div className="text-[10px] font-mono uppercase text-zinc-400">Confidence</div>
                <div className="text-lg font-bold font-mono text-cyan-400">
                  {debugResult.rootCause.confidence}%
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-1.5 pt-1 border-t border-white/[0.06]">
              <span className="text-[11px] font-mono text-zinc-400">Blast Radius:</span>
              {debugResult.blastRadius.impactedFiles.length > 0 ? (
                debugResult.blastRadius.impactedFiles.map((f) => (
                  <span
                    key={f}
                    className="px-2 py-0.5 rounded text-[11px] font-mono bg-orange-500/10 text-orange-300 border border-orange-500/25"
                  >
                    {f}
                  </span>
                ))
              ) : (
                <span className="text-[11px] font-mono text-zinc-400">
                  Isolated leaf module (0 upstream callers)
                </span>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-white/[0.08]">
              <div role="tablist" aria-label="Debugger output views" className="flex items-center gap-1">
                {(
                  [
                    { id: "diff", label: "Surgical Diff" },
                    { id: "test", label: `Test (${debugResult.generatedTest.filename})` },
                    { id: "verify", label: "RED → GREEN Proof" },
                  ] as const
                ).map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    role="tab"
                    aria-selected={outputSubTab === t.id}
                    onClick={() => onSubTabChange(t.id)}
                    className={`px-3 py-1.5 rounded-md text-xs font-mono transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400 ${
                      outputSubTab === t.id
                        ? "bg-white/10 text-white border border-white/20"
                        : "text-zinc-300 hover:text-white"
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>

              <button
                type="button"
                onClick={onRunVerify}
                disabled={isVerifying}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-mono font-semibold bg-emerald-500 hover:bg-emerald-400 text-black active:scale-[0.97] transition disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-300"
              >
                <Play className="w-3.5 h-3.5" aria-hidden="true" />
                {isVerifying ? "Executing VM..." : "Run Verification Gate"}
              </button>
            </div>

            {outputSubTab === "diff" && <DiffViewer unifiedDiff={debugResult.unifiedDiff} />}

            {outputSubTab === "test" && (
              <pre className="inset-surface rounded-lg p-3.5 font-mono text-xs text-cyan-200 overflow-auto max-h-[340px] leading-relaxed">
                {debugResult.generatedTest.code}
              </pre>
            )}

            {outputSubTab === "verify" && (
              <div className="space-y-3">
                {!verifyComparison ? (
                  <div className="inset-surface rounded-lg p-6 text-center space-y-2">
                    <p className="text-xs font-mono text-zinc-300">
                      Click &ldquo;Run Verification Gate&rdquo; to execute{" "}
                      <span className="text-cyan-300">{debugResult.generatedTest.filename}</span>{" "}
                      in an isolated Node VM against both the unpatched baseline and synthesized patch.
                    </p>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    <div className="inset-surface rounded-lg p-3 border border-red-500/30 space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-mono font-semibold text-red-400 flex items-center gap-1.5">
                          <XCircle className="w-4 h-4" aria-hidden="true" />
                          BASELINE (UNPATCHED)
                        </span>
                        <span className="text-[11px] font-mono text-zinc-300">
                          {verifyComparison.baseline.passedTests}/
                          {verifyComparison.baseline.totalTests} pass ({verifyComparison.baseline.durationMs}ms)
                        </span>
                      </div>
                      <div className="space-y-1.5">
                        {verifyComparison.baseline.logs.map((l, idx) => (
                          <div key={idx} className="text-[11px] font-mono p-2 rounded bg-black/30">
                            <div className={l.status === "pass" ? "text-emerald-400" : "text-red-300"}>
                              [{l.status.toUpperCase()}] {l.name}
                            </div>
                            {l.error && <div className="text-red-300 mt-0.5 break-all">{l.error}</div>}
                          </div>
                        ))}
                      </div>
                    </div>

                    <div className="inset-surface rounded-lg p-3 border border-emerald-500/35 space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-mono font-semibold text-emerald-400 flex items-center gap-1.5">
                          <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                          PATCHED (VERIFIED)
                        </span>
                        <span className="text-[11px] font-mono text-zinc-300">
                          {verifyComparison.patched.passedTests}/
                          {verifyComparison.patched.totalTests} pass ({verifyComparison.patched.durationMs}ms)
                        </span>
                      </div>
                      <div className="space-y-1.5">
                        {verifyComparison.patched.logs.map((l, idx) => (
                          <div key={idx} className="text-[11px] font-mono p-2 rounded bg-black/30">
                            <div className={l.status === "pass" ? "text-emerald-300" : "text-red-300"}>
                              [{l.status.toUpperCase()}] {l.name} ({l.durationMs}ms)
                            </div>
                            {l.error && <div className="text-red-300 mt-0.5 break-all">{l.error}</div>}
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
