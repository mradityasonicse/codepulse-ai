"use client";

import React from "react";
import { History } from "lucide-react";
import type { TraceEvent } from "@/types/reposage";

interface RepoSageTraceReplayProps {
  trace: TraceEvent[];
  replayIndex: number;
  onReplayChange: (limit: number) => void;
}

/** Renders the immutable, scrubbable trace replay log for a RepoSage run. */
export function RepoSageTraceReplay({
  trace,
  replayIndex,
  onReplayChange,
}: RepoSageTraceReplayProps) {
  return (
    <section
      aria-label="Immutable Trace Replay"
      className="lg:col-span-5 rounded-xl border border-white/[0.08] bg-[#0B0E14] p-4 space-y-3 flex flex-col"
    >
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <History className="w-4 h-4 text-cyan-400" aria-hidden="true" />
          <h3 className="text-xs font-mono uppercase tracking-wider text-zinc-200 font-semibold">
            Immutable Trace Replay (P5)
          </h3>
        </div>
        <div className="flex items-center gap-1.5 text-[11px] font-mono text-zinc-300">
          <span>
            Step {Math.min(replayIndex, trace.length)}/{trace.length}
          </span>
          <input
            type="range"
            min={1}
            max={Math.max(1, trace.length)}
            value={Math.min(replayIndex, Math.max(1, trace.length))}
            onChange={(e) => onReplayChange(Number(e.target.value))}
            aria-label="Trace replay scrubber"
            className="w-20 accent-cyan-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400"
          />
        </div>
      </div>

      <div className="space-y-2 max-h-[460px] overflow-y-auto pr-1">
        {trace.slice(0, replayIndex).map((ev) => (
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
            <div className="text-[11px] font-mono text-zinc-300 break-words">
              {ev.outputSummary}
            </div>
            <div className="flex flex-wrap items-center gap-2 pt-0.5 text-[10px] font-mono text-zinc-400">
              <span>{ev.durationMs}ms</span>
              <span>·</span>
              <span>
                {ev.tokensUsed} tok (${ev.costUsd.toFixed(4)})
              </span>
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
    </section>
  );
}
