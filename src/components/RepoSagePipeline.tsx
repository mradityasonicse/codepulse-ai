"use client";

import React, { useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  DollarSign,
  FileText,
  GitMerge,
  History,
  Play,
  ShieldCheck,
  XCircle,
} from "lucide-react";
import { DiffViewer } from "@/components/DiffViewer";
import { REPOSAGE_SCENARIOS } from "@/lib/reposage/demo-blueprints";
import type { CodeFile, ProviderConfig } from "@/types/codepulse";
import type { GateBundle, RepoSageRun, RepoSageState } from "@/types/reposage";

const STATE_ORDER: RepoSageState[] = [
  "INTAKE",
  "TRIAGE",
  "PLAN_APPROVAL",
  "IMPLEMENT",
  "TEST",
  "REVIEW",
  "MERGE_APPROVAL",
  "RELEASE",
  "DONE",
];

interface RepoSagePipelineProps {
  initialRun: RepoSageRun;
  initialGateG1: GateBundle;
  workspaceFiles: CodeFile[];
  workspaceRepo: string;
  providerConfig: ProviderConfig;
  onDecisionRecorded?: () => void;
}

type ArtifactTab = "plan" | "patch" | "test" | "review" | "release";

export function RepoSagePipeline({
  initialRun,
  initialGateG1,
  workspaceFiles,
  workspaceRepo,
  providerConfig,
  onDecisionRecorded,
}: RepoSagePipelineProps) {
  const [run, setRun] = useState<RepoSageRun>(initialRun);
  const [activeGate, setActiveGate] = useState<GateBundle | null>(initialGateG1);
  const [selectedScenarioId, setSelectedScenarioId] = useState<string>(REPOSAGE_SCENARIOS[0].id);
  const [decisionReason, setDecisionReason] = useState<string>(
    "Plan localized root cause accurately with bounded budget; approved for sandboxed patch."
  );
  const [actorName, setActorName] = useState<string>("lead-engineer");
  const [isBusy, setIsBusy] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [artifactTab, setArtifactTab] = useState<ArtifactTab>("plan");
  const [replayLimit, setReplayLimit] = useState<number | null>(null);

  const replayIndex =
    replayLimit === null ? run.trace.length : Math.min(replayLimit, run.trace.length);

  const launchScenario = async (scenarioId: string, useCurrentWorkspace = false) => {
    setSelectedScenarioId(scenarioId);
    setIsBusy(true);
    setErrorMsg(null);
    const sc = REPOSAGE_SCENARIOS.find((s) => s.id === scenarioId) ?? REPOSAGE_SCENARIOS[0];
    try {
      const res = await fetch("/v1/tasks", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          repo: useCurrentWorkspace ? workspaceRepo : sc.repo,
          issueTitle: sc.issueTitle,
          issueDescription: sc.issueDescription,
          errorLog: sc.errorLog,
          scenarioId: sc.id,
          files: useCurrentWorkspace ? workspaceFiles : sc.files,
          maxTokens: 150_000,
          maxWallMinutes: 25,
          providerConfig,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to start RepoSage run");
      setRun(data.run as RepoSageRun);
      setActiveGate(data.gateG1 as GateBundle);
      setReplayLimit(null);
      setArtifactTab("plan");
      setDecisionReason(
        "Plan localized root cause accurately with bounded budget; approved for sandboxed patch."
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to start pipeline");
    } finally {
      setIsBusy(false);
    }
  };

  const handleGateDecision = async (decision: "approve" | "reject" | "amend") => {
    if (!activeGate) return;
    setIsBusy(true);
    setErrorMsg(null);
    try {
      const res = await fetch(`/v1/gates/${activeGate.id}/decision`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          decision,
          reason: decisionReason.trim() || `${decision} at ${activeGate.gateType}`,
          actor: actorName.trim() || "lead-engineer",
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Gate decision failed");

      const updatedRun = data.run as RepoSageRun;
      setRun(updatedRun);
      setReplayLimit(null);

      if (data.nextGate) {
        setActiveGate(data.nextGate as GateBundle);
        setArtifactTab("test");
        setDecisionReason(
          "RED->GREEN verified, flaky checks accounted for, M4 review clean; approved for release."
        );
      } else {
        setActiveGate(null);
        if (updatedRun.state === "DONE") {
          setArtifactTab("release");
        }
      }
      onDecisionRecorded?.();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Gate decision error");
    } finally {
      setIsBusy(false);
    }
  };

  const currentStageIdx = STATE_ORDER.indexOf(run.state);

  return (
    <div className="space-y-4">
      {/* Top Scenario Launcher + State Machine Strip */}
      <div className="rounded-xl border border-white/[0.08] bg-[#0B0E14] p-4 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <span className="text-[11px] font-mono uppercase tracking-wider px-2 py-0.5 rounded bg-orange-500/15 text-orange-300 border border-orange-500/30">
                LangGraph State Machine
              </span>
              <span className="text-[11px] font-mono text-zinc-400">
                Run ID: <span className="text-zinc-200">{run.id}</span>
              </span>
              <span
                className={`text-[11px] font-mono px-2 py-0.5 rounded border ${
                  run.state === "DONE"
                    ? "bg-emerald-500/15 text-emerald-300 border-emerald-500/30"
                    : run.state === "ESCALATED"
                      ? "bg-red-500/15 text-red-300 border-red-500/30"
                      : "bg-cyan-500/15 text-cyan-300 border-cyan-500/30"
                }`}
              >
                {run.state}
              </span>
            </div>
            <h2 className="text-sm sm:text-base font-semibold text-white mt-1.5">
              {run.issueTitle}
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {REPOSAGE_SCENARIOS.map((sc) => {
              const active = sc.id === selectedScenarioId;
              return (
                <button
                  key={sc.id}
                  type="button"
                  disabled={isBusy}
                  onClick={() => void launchScenario(sc.id, false)}
                  className={`px-2.5 py-1.5 rounded-md text-[11px] font-mono border transition active:scale-[0.98] disabled:opacity-50 ${
                    active
                      ? "bg-cyan-500/15 text-cyan-300 border-cyan-500/40"
                      : "bg-[#0E1117] text-zinc-300 border-white/10 hover:border-white/25"
                  }`}
                >
                  {sc.label}
                </button>
              );
            })}
            <button
              type="button"
              disabled={isBusy}
              onClick={() => void launchScenario(selectedScenarioId, true)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-[11px] font-mono font-semibold bg-orange-500 text-black hover:bg-orange-400 active:scale-[0.98] transition disabled:opacity-50"
            >
              <Play className="w-3.5 h-3.5" />
              Run on Active Workspace
            </button>
          </div>
        </div>

        {/* 9-Node State Machine Progression */}
        <div className="grid grid-cols-3 sm:grid-cols-5 lg:grid-cols-9 gap-1.5">
          {STATE_ORDER.map((st, idx) => {
            const isCurrent = run.state === st;
            const isGate = st === "PLAN_APPROVAL" || st === "MERGE_APPROVAL";
            const isCompleted =
              run.state === "DONE" || (currentStageIdx > idx && run.state !== "ESCALATED");
            return (
              <div
                key={st}
                className={`rounded-lg px-2 py-2 border text-center transition ${
                  isCurrent
                    ? isGate
                      ? "border-orange-400 bg-orange-500/15 text-orange-200"
                      : "border-cyan-400 bg-cyan-500/15 text-cyan-200"
                    : isCompleted
                      ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-300"
                      : "border-white/[0.06] bg-[#0E1117] text-zinc-500"
                }`}
              >
                <div className="text-[10px] font-mono font-semibold truncate">{st}</div>
                <div className="text-[9px] font-mono mt-0.5 opacity-80">
                  {st === "PLAN_APPROVAL"
                    ? "GATE G1"
                    : st === "MERGE_APPROVAL"
                      ? "GATE G2"
                      : isCompleted
                        ? "PASSED"
                        : isCurrent
                          ? "ACTIVE"
                          : "QUEUED"}
                </div>
              </div>
            );
          })}
        </div>

        {/* Budget & Loop Guard Telemetry */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1">
          <div className="rounded-lg bg-[#0E1117] border border-white/[0.06] px-3 py-2">
            <div className="text-[10px] font-mono text-zinc-500 uppercase">Token Budget Burn</div>
            <div className="text-xs font-mono text-zinc-100 mt-0.5">
              {run.budget.usedTokens.toLocaleString()} / {run.budget.maxTokens.toLocaleString()}
            </div>
          </div>
          <div className="rounded-lg bg-[#0E1117] border border-white/[0.06] px-3 py-2">
            <div className="text-[10px] font-mono text-zinc-500 uppercase flex items-center gap-1">
              <DollarSign className="w-3 h-3 text-emerald-400" />
              Run Cost (Target &lt; $0.50)
            </div>
            <div className="text-xs font-mono text-emerald-300 mt-0.5">
              ${run.budget.totalCostUsd.toFixed(4)} USD
            </div>
          </div>
          <div className="rounded-lg bg-[#0E1117] border border-white/[0.06] px-3 py-2">
            <div className="text-[10px] font-mono text-zinc-500 uppercase">Bounded Loops</div>
            <div className="text-xs font-mono text-zinc-200 mt-0.5">
              Test: {run.loopCounters.implementTestRetries}/3 · Review:{" "}
              {run.loopCounters.reviewRecycleCount}/2
            </div>
          </div>
          <div className="rounded-lg bg-[#0E1117] border border-white/[0.06] px-3 py-2">
            <div className="text-[10px] font-mono text-zinc-500 uppercase">Trace Steps</div>
            <div className="text-xs font-mono text-cyan-300 mt-0.5">
              {run.trace.length} immutable events
            </div>
          </div>
        </div>
      </div>

      {errorMsg && (
        <div className="rounded-lg border border-red-500/40 bg-red-500/10 px-4 py-2.5 text-xs font-mono text-red-200 flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 text-red-400 shrink-0" />
          {errorMsg}
        </div>
      )}

      {/* One-Screen Human-in-the-Loop Gate Approval Panel (G1 or G2) */}
      {activeGate && activeGate.status === "pending" && (
        <div className="rounded-xl border-2 border-orange-500/50 bg-[#0E1117] p-4 space-y-3 shadow-[0_0_30px_rgba(249,115,22,0.08)]">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <ShieldCheck className="w-5 h-5 text-orange-400" />
              <h3 className="text-sm font-bold text-white">{activeGate.title}</h3>
              <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-orange-500/20 text-orange-300 border border-orange-500/40">
                MANDATORY GATE {activeGate.gateType}
              </span>
            </div>
            <span className="text-[11px] font-mono text-zinc-400 flex items-center gap-1">
              <Clock className="w-3.5 h-3.5" />
              One-screen gate (&lt;30s decision SLA)
            </span>
          </div>

          <p className="text-xs text-zinc-300">{activeGate.summary}</p>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-2">
            {activeGate.checklist.map((item) => (
              <div
                key={item.label}
                className="rounded-lg border border-white/[0.08] bg-[#07090D] p-2.5"
              >
                <div className="flex items-center gap-1.5 text-[11px] font-mono font-semibold text-zinc-200">
                  {item.passed ? (
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                  ) : (
                    <AlertTriangle className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                  )}
                  <span className="truncate">{item.label}</span>
                </div>
                <div className="text-[11px] font-mono text-zinc-400 mt-1 truncate">
                  {item.detail}
                </div>
              </div>
            ))}
          </div>

          {activeGate.planArtifact?.citedDecisionsSummary &&
            activeGate.planArtifact.citedDecisionsSummary.length > 0 && (
              <div className="rounded-lg border border-cyan-500/30 bg-cyan-500/5 p-3">
                <div className="text-[10px] font-mono uppercase tracking-wider text-cyan-300 mb-1">
                  Episodic Decision Memory Citations (P3)
                </div>
                <ul className="space-y-1">
                  {activeGate.planArtifact.citedDecisionsSummary.map((c, idx) => (
                    <li key={idx} className="text-xs font-mono text-zinc-200">
                      • {c}
                    </li>
                  ))}
                </ul>
              </div>
            )}

          <div className="flex flex-col md:flex-row gap-2 pt-1">
            <input
              type="text"
              value={actorName}
              onChange={(e) => setActorName(e.target.value)}
              placeholder="Approver"
              aria-label="Gate Approver"
              className="md:w-40 px-3 py-2 rounded-md text-xs font-mono bg-[#07090D] border border-white/15 text-zinc-200 focus:outline-none focus:border-orange-400"
            />
            <input
              type="text"
              value={decisionReason}
              onChange={(e) => setDecisionReason(e.target.value)}
              placeholder="Decision reason (recorded permanently in Decision Memory)..."
              aria-label="Gate Decision Reason"
              className="flex-1 px-3 py-2 rounded-md text-xs font-mono bg-[#07090D] border border-white/15 text-zinc-100 focus:outline-none focus:border-orange-400"
            />
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={isBusy}
                onClick={() => void handleGateDecision("approve")}
                className="px-3.5 py-2 rounded-md text-xs font-mono font-semibold bg-emerald-500 text-black hover:bg-emerald-400 active:scale-[0.98] transition disabled:opacity-50"
              >
                {isBusy ? "Running..." : `Approve ${activeGate.gateType}`}
              </button>
              <button
                type="button"
                disabled={isBusy}
                onClick={() => void handleGateDecision("amend")}
                className="px-3 py-2 rounded-md text-xs font-mono border border-cyan-500/40 bg-cyan-500/15 text-cyan-200 hover:bg-cyan-500/25 active:scale-[0.98] transition disabled:opacity-50"
              >
                Amend
              </button>
              <button
                type="button"
                disabled={isBusy}
                onClick={() => void handleGateDecision("reject")}
                className="px-3 py-2 rounded-md text-xs font-mono border border-red-500/40 bg-red-500/15 text-red-200 hover:bg-red-500/25 active:scale-[0.98] transition disabled:opacity-50"
              >
                Reject
              </button>
            </div>
          </div>
        </div>
      )}

      {run.state === "ESCALATED" && (
        <div className="rounded-xl border border-red-500/40 bg-red-500/10 p-4 flex items-start gap-3">
          <XCircle className="w-5 h-5 text-red-400 shrink-0 mt-0.5" />
          <div>
            <div className="text-sm font-semibold text-red-200">
              Run Escalated to Human Operator
            </div>
            <div className="text-xs font-mono text-red-300 mt-1">
              {run.escalationReason ?? "Policy or human rejection escalated this run."}
            </div>
          </div>
        </div>
      )}

      {/* Main Split: Typed Artifacts (Left) + Immutable Trace Replay (Right) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-7 rounded-xl border border-white/[0.08] bg-[#0B0E14] overflow-hidden flex flex-col">
          <div className="border-b border-white/[0.08] px-3 py-2 flex items-center gap-1 overflow-x-auto bg-[#0E1117]">
            {(
              [
                { id: "plan", label: "M2 PlanV1 & Triage" },
                { id: "patch", label: "M5 PatchV1 Diff" },
                { id: "test", label: "M3 Test & Flaky" },
                { id: "review", label: "M4 Review Findings" },
                { id: "release", label: "M6 Release & Docs" },
              ] as const
            ).map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setArtifactTab(t.id)}
                className={`px-2.5 py-1.5 rounded text-[11px] font-mono whitespace-nowrap transition ${
                  artifactTab === t.id
                    ? "bg-orange-500/15 text-orange-300 border border-orange-500/40"
                    : "text-zinc-400 hover:text-zinc-200 border border-transparent"
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          <div className="p-4 space-y-3 text-xs">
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
                      Primary Suspect: <span className="text-orange-300">{run.artifacts.triage.primarySuspectFile}</span> · Blast Radius:{" "}
                      {run.artifacts.triage.blastRadiusFiles.length} file(s)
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
                        Est. ${run.artifacts.plan.estimatedCostUsd} ({run.artifacts.plan.estimatedTokens} tokens)
                      </span>
                    </div>
                    <div className="text-sm font-semibold text-white">
                      {run.artifacts.plan.rootCauseTitle}
                    </div>
                    <p className="text-zinc-300 leading-relaxed">
                      {run.artifacts.plan.rootCauseSummary}
                    </p>
                    <div>
                      <div className="text-[10px] font-mono uppercase text-zinc-500 mb-1">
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
                      Target: <span className="text-orange-300">{run.artifacts.patch.primaryFile}</span>
                    </span>
                    <span>
                      Provider: {run.artifacts.patch.providerUsed} · Confidence:{" "}
                      {run.artifacts.patch.confidence}%
                    </span>
                  </div>
                  <DiffViewer unifiedDiff={run.artifacts.patch.unifiedDiff} />
                </div>
              ) : (
                <div className="text-zinc-500 font-mono py-8 text-center">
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

                  {/* Flaky Test Quarantine Box */}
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
                            <div className="text-amber-200/80 mt-0.5">{q.reason}</div>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <div className="text-[11px] font-mono text-zinc-400 mt-1">
                        All {run.artifacts.testReport.flakyDetector.deterministicPassed} regression test(s) passed deterministically across 3 sandbox re-runs.
                      </div>
                    )}
                  </div>
                </div>
              ) : (
                <div className="text-zinc-500 font-mono py-8 text-center">
                  Approve Gate G1 to run M3 RED→GREEN sandbox & flaky detection.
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
                      <div className="text-[11px] text-zinc-400">{f.explanation}</div>
                      <div className="text-[10px] font-mono text-cyan-300">
                        Evidence: {f.evidenceCited}
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="text-zinc-500 font-mono py-8 text-center">
                  M4 diff audit runs automatically after Gate G1 approval.
                </div>
              ))}

            {artifactTab === "release" &&
              (run.artifacts.releaseNotes ? (
                <div className="space-y-3">
                  <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-3 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-[10px] font-mono uppercase text-emerald-300 flex items-center gap-1.5">
                        <GitMerge className="w-3.5 h-3.5" />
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
                      <div className="text-[10px] font-mono uppercase text-zinc-400">
                        Documentation Sync
                      </div>
                      {run.artifacts.releaseNotes.affectedDocsUpdate.map((d, idx) => (
                        <div key={idx} className="text-[11px] font-mono text-zinc-200 flex items-center gap-1.5">
                          <FileText className="w-3 h-3 text-cyan-400 shrink-0" />
                          {d}
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              ) : (
                <div className="text-zinc-500 font-mono py-8 text-center">
                  Approve Gate G2 to trigger M6 Docs & Release Notes generation.
                </div>
              ))}
          </div>
        </div>

        {/* Immutable Trace Replay Viewer (Right) */}
        <div className="lg:col-span-5 rounded-xl border border-white/[0.08] bg-[#0B0E14] p-4 space-y-3 flex flex-col">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <History className="w-4 h-4 text-cyan-400" />
              <h3 className="text-xs font-mono uppercase tracking-wider text-zinc-200 font-semibold">
                Immutable Trace Replay (P5)
              </h3>
            </div>
            <div className="flex items-center gap-1.5 text-[11px] font-mono text-zinc-400">
              <span>Step {Math.min(replayIndex, run.trace.length)}/{run.trace.length}</span>
              <input
                type="range"
                min={1}
                max={Math.max(1, run.trace.length)}
                value={Math.min(replayIndex, Math.max(1, run.trace.length))}
                onChange={(e) => setReplayLimit(Number(e.target.value))}
                aria-label="Trace replay scrubber"
                className="w-20 accent-cyan-400"
              />
            </div>
          </div>

          <div className="space-y-2 max-h-[460px] overflow-y-auto pr-1">
            {run.trace.slice(0, replayIndex).map((ev) => (
              <div
                key={ev.seq}
                className="rounded-lg border border-white/[0.07] bg-[#0E1117] p-2.5 space-y-1"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[10px] font-mono font-semibold text-orange-300">
                    #{ev.seq} · {ev.agentId}
                  </span>
                  <span className="text-[10px] font-mono text-zinc-400">
                    {ev.state} → {ev.nextState}
                  </span>
                </div>
                <div className="text-xs text-zinc-100">{ev.action}</div>
                <div className="text-[11px] font-mono text-zinc-400 break-words">
                  {ev.outputSummary}
                </div>
                <div className="flex flex-wrap items-center gap-2 pt-0.5 text-[10px] font-mono text-zinc-500">
                  <span>{ev.durationMs}ms</span>
                  <span>·</span>
                  <span>{ev.tokensUsed} tok (${ev.costUsd.toFixed(4)})</span>
                  {ev.toolUsed && (
                    <>
                      <span>·</span>
                      <span className={ev.allowlistVerified ? "text-emerald-400" : "text-red-400"}>
                        {ev.toolUsed} ({ev.allowlistVerified ? "allowlist ok" : "BLOCKED"})
                      </span>
                    </>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
