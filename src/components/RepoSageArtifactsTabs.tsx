"use client";

import React from "react";
import { FileText, GitMerge } from "lucide-react";
import { DiffViewer } from "@/components/DiffViewer";
import type { RepoSageRun } from "@/types/reposage";

export type ArtifactTab = "plan" | "patch" | "test" | "review" | "release";

interface RepoSageArtifactsTabsProps {
  run: RepoSageRun;
  artifactTab: ArtifactTab;
  onTabChange: (tab: ArtifactTab) => void;
}

const ARTIFACT_TABS: ReadonlyArray<{ id: ArtifactTab; label: string }> = [
  { id: "plan", label: "M2 PlanV1 & Triage" },
  { id: "patch", label: "M5 PatchV1 Diff" },
  { id: "test", label: "M3 Test & Flaky" },
  { id: "review", label: "M4 Review Findings" },
  { id: "release", label: "M6 Release & Docs" },
];

/** Renders typed M2–M6 pipeline artifacts inside accessible WAI-ARIA tabs. */
export function RepoSageArtifactsTabs({
  run,
  artifactTab,
  onTabChange,
}: RepoSageArtifactsTabsProps) {
  return (
    <div className="lg:col-span-7 rounded-xl border border-white/[0.08] bg-[#0B0E14] overflow-hidden flex flex-col">
      <div
        role="tablist"
        aria-label="RepoSage typed artifacts"
        className="border-b border-white/[0.08] px-3 py-2 flex items-center gap-1 overflow-x-auto bg-[#0E1117]"
      >
        {ARTIFACT_TABS.map((t) => {
          const selected = artifactTab === t.id;
          return (
            <button
              key={t.id}
              id={`artifact-tab-${t.id}`}
              type="button"
              role="tab"
              aria-selected={selected}
              aria-controls={`artifact-panel-${t.id}`}
              onClick={() => onTabChange(t.id)}
              className={`px-2.5 py-1.5 rounded text-[11px] font-mono whitespace-nowrap transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-400 ${
                selected
                  ? "bg-orange-500/15 text-orange-300 border border-orange-500/40"
                  : "text-zinc-300 hover:text-white border border-transparent"
              }`}
            >
              {t.label}
            </button>
          );
        })}
      </div>

      <div
        id={`artifact-panel-${artifactTab}`}
        role="tabpanel"
        aria-labelledby={`artifact-tab-${artifactTab}`}
        className="p-4 space-y-3 text-xs"
      >
        {artifactTab === "plan" && (
          <div className="space-y-3">
            {run.artifacts.triage && (
              <div className="rounded-lg border border-white/[0.08] bg-[#0E1117] p-3 space-y-1.5">
                <div className="text-[10px] font-mono uppercase tracking-wider text-cyan-400">
                  M5 TriageReportV1
                </div>
                <div className="text-zinc-200 font-medium">
                  {run.artifacts.triage.triageSummary}
                </div>
                <div className="text-[11px] font-mono text-zinc-400">
                  Primary Suspect:{" "}
                  <span className="text-orange-300">
                    {run.artifacts.triage.primarySuspectFile}
                  </span>{" "}
                  · Blast Radius: {run.artifacts.triage.blastRadiusFiles.length} file(s)
                </div>
              </div>
            )}

            {run.artifacts.plan && (
              <div className="rounded-lg border border-white/[0.08] bg-[#0E1117] p-3 space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-mono uppercase tracking-wider text-orange-400">
                    M2 PlanV1 Artifact
                  </span>
                  <span className="text-[11px] font-mono text-zinc-400">
                    Est. ${run.artifacts.plan.estimatedCostUsd} (
                    {run.artifacts.plan.estimatedTokens} tokens)
                  </span>
                </div>
                <div className="text-sm font-semibold text-white">
                  {run.artifacts.plan.rootCauseTitle}
                </div>
                <p className="text-zinc-300 leading-relaxed">
                  {run.artifacts.plan.rootCauseSummary}
                </p>
                <div>
                  <div className="text-[10px] font-mono uppercase text-zinc-400 mb-1">
                    Execution Steps
                  </div>
                  <ol className="space-y-1 list-decimal list-inside font-mono text-[11px] text-zinc-200">
                    {run.artifacts.plan.steps.map((s, idx) => (
                      <li key={idx}>{s}</li>
                    ))}
                  </ol>
                </div>
              </div>
            )}
          </div>
        )}

        {artifactTab === "patch" &&
          (run.artifacts.patch ? (
            <div className="space-y-2">
              <div className="flex items-center justify-between text-[11px] font-mono text-zinc-400">
                <span>
                  Target:{" "}
                  <span className="text-orange-300">{run.artifacts.patch.primaryFile}</span>
                </span>
                <span>
                  Provider: {run.artifacts.patch.providerUsed} · Confidence:{" "}
                  {run.artifacts.patch.confidence}%
                </span>
              </div>
              <DiffViewer unifiedDiff={run.artifacts.patch.unifiedDiff} />
            </div>
          ) : (
            <div className="text-zinc-400 font-mono py-8 text-center">
              Approve Gate G1 above to synthesize PatchV1.
            </div>
          ))}

        {artifactTab === "test" &&
          (run.artifacts.testReport ? (
            <div className="space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="rounded-lg border border-red-500/30 bg-red-500/5 p-3">
                  <div className="text-[10px] font-mono uppercase text-red-300 mb-1">
                    Baseline RED (Unpatched)
                  </div>
                  <div className="text-xs font-mono text-red-200">
                    {run.artifacts.testReport.baselineRed.failedTests} failed /{" "}
                    {run.artifacts.testReport.baselineRed.totalTests} total
                  </div>
                  {run.artifacts.testReport.baselineRed.logs[0]?.error && (
                    <div className="text-[11px] font-mono text-red-300/90 mt-1 break-words">
                      {run.artifacts.testReport.baselineRed.logs[0].error}
                    </div>
                  )}
                </div>
                <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/5 p-3">
                  <div className="text-[10px] font-mono uppercase text-emerald-300 mb-1">
                    Patched GREEN (+{run.artifacts.testReport.coverageDeltaPct}pp coverage)
                  </div>
                  <div className="text-xs font-mono text-emerald-200">
                    {run.artifacts.testReport.patchedGreen.passedTests}/
                    {run.artifacts.testReport.patchedGreen.totalTests} passed in{" "}
                    {run.artifacts.testReport.patchedGreen.durationMs}ms
                  </div>
                </div>
              </div>

              <div
                className={`rounded-lg border p-3 ${
                  run.artifacts.testReport.flakyDetector.quarantined.length > 0
                    ? "border-amber-500/40 bg-amber-500/10"
                    : "border-white/[0.08] bg-[#0E1117]"
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-mono uppercase tracking-wider text-amber-300">
                    M3 Flaky-Test Detector ({run.artifacts.testReport.flakyDetector.runsPerTest}x re-execution)
                  </span>
                  <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-black/30 text-zinc-200">
                    {run.artifacts.testReport.flakyDetector.status.toUpperCase()}
                  </span>
                </div>
                {run.artifacts.testReport.flakyDetector.quarantined.length > 0 ? (
                  <div className="mt-2 space-y-1.5">
                    {run.artifacts.testReport.flakyDetector.quarantined.map((q) => (
                      <div key={q.testName} className="text-[11px] font-mono text-amber-100">
                        <div className="font-semibold">QUARANTINED: {q.testName}</div>
                        <div className="text-amber-200/90 mt-0.5">{q.reason}</div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="text-[11px] font-mono text-zinc-400 mt-1">
                    All {run.artifacts.testReport.flakyDetector.deterministicPassed} regression
                    test(s) passed deterministically across 3 sandbox re-runs.
                  </div>
                )}
              </div>
            </div>
          ) : (
            <div className="text-zinc-400 font-mono py-8 text-center">
              Approve Gate G1 to run M3 RED→GREEN sandbox &amp; flaky detection.
            </div>
          ))}

        {artifactTab === "review" &&
          (run.artifacts.reviewReport ? (
            <div className="space-y-3">
              <div className="flex items-center justify-between rounded-lg border border-white/[0.08] bg-[#0E1117] p-3">
                <div>
                  <div className="text-[10px] font-mono uppercase text-zinc-400">
                    M4 ReviewReportV1
                  </div>
                  <div className="text-sm font-semibold text-white mt-0.5">
                    Verdict: {run.artifacts.reviewReport.verdict.toUpperCase()} (
                    {run.artifacts.reviewReport.overallScore}/100)
                  </div>
                </div>
                <span className="text-[11px] font-mono px-2 py-1 rounded bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
                  Plan Consistent: {String(run.artifacts.reviewReport.planConsistency)}
                </span>
              </div>
              <p className="text-zinc-300">{run.artifacts.reviewReport.summary}</p>
              {run.artifacts.reviewReport.findings.map((f) => (
                <div
                  key={f.id}
                  className="rounded-lg border border-white/[0.08] bg-[#0E1117] p-3 space-y-1"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-zinc-100">{f.title}</span>
                    <span className="text-[10px] font-mono uppercase px-1.5 py-0.5 rounded bg-white/10 text-zinc-200">
                      {f.grade}
                    </span>
                  </div>
                  <div className="text-[11px] text-zinc-300">{f.explanation}</div>
                  <div className="text-[10px] font-mono text-cyan-300">
                    Evidence: {f.evidenceCited}
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="text-zinc-400 font-mono py-8 text-center">
              M4 diff audit runs automatically after Gate G1 approval.
            </div>
          ))}

        {artifactTab === "release" &&
          (run.artifacts.releaseNotes ? (
            <div className="space-y-3">
              <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-3 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-mono uppercase text-emerald-300 flex items-center gap-1.5">
                    <GitMerge className="w-3.5 h-3.5" aria-hidden="true" />
                    M6 ReleaseNotesV1 ({run.artifacts.releaseNotes.versionTag})
                  </span>
                  <span className="text-[10px] font-mono text-emerald-200">
                    License: {run.artifacts.releaseNotes.provenance.licenseDetected}
                  </span>
                </div>
                <div className="text-xs font-mono text-white bg-black/30 p-2.5 rounded">
                  {run.artifacts.releaseNotes.changelogEntry}
                </div>
                <div className="space-y-1">
                  <div className="text-[10px] font-mono uppercase text-zinc-300">
                    Documentation Sync
                  </div>
                  {run.artifacts.releaseNotes.affectedDocsUpdate.map((d, idx) => (
                    <div key={idx} className="text-[11px] font-mono text-zinc-200 flex items-center gap-1.5">
                      <FileText className="w-3 h-3 text-cyan-400 shrink-0" aria-hidden="true" />
                      {d}
                    </div>
                  ))}
                </div>
              </div>
            </div>
          ) : (
            <div className="text-zinc-400 font-mono py-8 text-center">
              Approve Gate G2 to trigger M6 Docs &amp; Release Notes generation.
            </div>
          ))}
      </div>
    </div>
  );
}
