"use client";

import React from "react";
import { AlertTriangle, CheckCircle2, Clock, ShieldCheck } from "lucide-react";
import type { GateBundle } from "@/types/reposage";

interface RepoSageGateCardProps {
  activeGate: GateBundle;
  actorName: string;
  decisionReason: string;
  isBusy: boolean;
  onActorChange: (val: string) => void;
  onReasonChange: (val: string) => void;
  onDecision: (decision: "approve" | "reject" | "amend") => void;
}

/** One-screen Human-in-the-Loop approval gate card for G1 (Plan) and G2 (Merge/Release). */
export function RepoSageGateCard({
  activeGate,
  actorName,
  decisionReason,
  isBusy,
  onActorChange,
  onReasonChange,
  onDecision,
}: RepoSageGateCardProps) {
  return (
    <section
      aria-label={`Human approval gate ${activeGate.gateType}`}
      className="rounded-xl border-2 border-orange-500/50 bg-[#0E1117] p-4 space-y-3 shadow-[0_0_30px_rgba(249,115,22,0.08)]"
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <ShieldCheck className="w-5 h-5 text-orange-400" aria-hidden="true" />
          <h3 className="text-sm font-bold text-white">{activeGate.title}</h3>
          <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-orange-500/20 text-orange-300 border border-orange-500/40">
            MANDATORY GATE {activeGate.gateType}
          </span>
        </div>
        <span className="text-[11px] font-mono text-zinc-400 flex items-center gap-1">
          <Clock className="w-3.5 h-3.5" aria-hidden="true" />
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
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" aria-hidden="true" />
              ) : (
                <AlertTriangle className="w-3.5 h-3.5 text-amber-400 shrink-0" aria-hidden="true" />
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
          onChange={(e) => onActorChange(e.target.value)}
          placeholder="Approver"
          aria-label="Gate Approver"
          className="md:w-40 px-3 py-2 rounded-md text-xs font-mono bg-[#07090D] border border-white/15 text-zinc-200 placeholder:text-zinc-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-400"
        />
        <input
          type="text"
          value={decisionReason}
          onChange={(e) => onReasonChange(e.target.value)}
          placeholder="Decision reason (recorded permanently in Decision Memory)..."
          aria-label="Gate Decision Reason"
          className="flex-1 px-3 py-2 rounded-md text-xs font-mono bg-[#07090D] border border-white/15 text-zinc-100 placeholder:text-zinc-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-400"
        />
        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={isBusy}
            onClick={() => onDecision("approve")}
            className="px-3.5 py-2 rounded-md text-xs font-mono font-semibold bg-emerald-500 text-black hover:bg-emerald-400 active:scale-[0.98] transition disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-300"
          >
            {isBusy ? "Running..." : `Approve ${activeGate.gateType}`}
          </button>
          <button
            type="button"
            disabled={isBusy}
            onClick={() => onDecision("amend")}
            className="px-3 py-2 rounded-md text-xs font-mono border border-cyan-500/40 bg-cyan-500/15 text-cyan-200 hover:bg-cyan-500/25 active:scale-[0.98] transition disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400"
          >
            Amend
          </button>
          <button
            type="button"
            disabled={isBusy}
            onClick={() => onDecision("reject")}
            className="px-3 py-2 rounded-md text-xs font-mono border border-red-500/40 bg-red-500/15 text-red-200 hover:bg-red-500/25 active:scale-[0.98] transition disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-400"
          >
            Reject
          </button>
        </div>
      </div>
    </section>
  );
}
