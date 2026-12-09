"use client";

import React, { useState } from "react";
import { AlertTriangle, DollarSign, Play, XCircle } from "lucide-react";
import { RepoSageArtifactsTabs, type ArtifactTab } from "@/components/RepoSageArtifactsTabs";
import { RepoSageGateCard } from "@/components/RepoSageGateCard";
import { RepoSageTraceReplay } from "@/components/RepoSageTraceReplay";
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

/** Orchestrates the 9-node RepoSage state machine, Gate G1/G2 approvals, artifacts, and trace replay. */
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
        if (updatedRun.state === "DONE") setArtifactTab("release");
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
                  className={`px-2.5 py-1.5 rounded-md text-[11px] font-mono border transition active:scale-[0.98] disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400 ${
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
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-[11px] font-mono font-semibold bg-orange-500 text-black hover:bg-orange-400 active:scale-[0.98] transition disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-300"
            >
              <Play className="w-3.5 h-3.5" aria-hidden="true" />
              Run on Active Workspace
            </button>
          </div>
        </div>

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
                      : "border-white/[0.06] bg-[#0E1117] text-zinc-400"
                }`}
              >
                <div className="text-[10px] font-mono font-semibold truncate">{st}</div>
                <div className="text-[9px] font-mono mt-0.5 opacity-90">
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

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1">
          <div className="rounded-lg bg-[#0E1117] border border-white/[0.06] px-3 py-2">
            <div className="text-[10px] font-mono text-zinc-400 uppercase">Token Budget Burn</div>
            <div className="text-xs font-mono text-zinc-100 mt-0.5">
              {run.budget.usedTokens.toLocaleString()} / {run.budget.maxTokens.toLocaleString()}
            </div>
          </div>
          <div className="rounded-lg bg-[#0E1117] border border-white/[0.06] px-3 py-2">
            <div className="text-[10px] font-mono text-zinc-400 uppercase flex items-center gap-1">
              <DollarSign className="w-3 h-3 text-emerald-400" aria-hidden="true" />
              Run Cost (Target &lt; $0.50)
            </div>
            <div className="text-xs font-mono text-emerald-300 mt-0.5">
              ${run.budget.totalCostUsd.toFixed(4)} USD
            </div>
          </div>
          <div className="rounded-lg bg-[#0E1117] border border-white/[0.06] px-3 py-2">
            <div className="text-[10px] font-mono text-zinc-400 uppercase">Bounded Loops</div>
            <div className="text-xs font-mono text-zinc-200 mt-0.5">
              Test: {run.loopCounters.implementTestRetries}/3 · Review:{" "}
              {run.loopCounters.reviewRecycleCount}/2
            </div>
          </div>
          <div className="rounded-lg bg-[#0E1117] border border-white/[0.06] px-3 py-2">
            <div className="text-[10px] font-mono text-zinc-400 uppercase">Trace Steps</div>
            <div className="text-xs font-mono text-cyan-300 mt-0.5">
              {run.trace.length} immutable events
            </div>
          </div>
        </div>
      </div>

      {errorMsg && (
        <div
          role="alert"
          className="rounded-lg border border-red-500/40 bg-red-500/10 px-4 py-2.5 text-xs font-mono text-red-200 flex items-center gap-2"
        >
          <AlertTriangle className="w-4 h-4 text-red-400 shrink-0" aria-hidden="true" />
          {errorMsg}
        </div>
      )}

      {activeGate && activeGate.status === "pending" && (
        <RepoSageGateCard
          activeGate={activeGate}
          actorName={actorName}
          decisionReason={decisionReason}
          isBusy={isBusy}
          onActorChange={setActorName}
          onReasonChange={setDecisionReason}
          onDecision={(d) => void handleGateDecision(d)}
        />
      )}

      {run.state === "ESCALATED" && (
        <div
          role="alert"
          className="rounded-xl border border-red-500/40 bg-red-500/10 p-4 flex items-start gap-3"
        >
          <XCircle className="w-5 h-5 text-red-400 shrink-0 mt-0.5" aria-hidden="true" />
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

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <RepoSageArtifactsTabs
          run={run}
          artifactTab={artifactTab}
          onTabChange={setArtifactTab}
        />
        <RepoSageTraceReplay
          trace={run.trace}
          replayIndex={replayIndex}
          onReplayChange={setReplayLimit}
        />
      </div>
    </div>
  );
}
