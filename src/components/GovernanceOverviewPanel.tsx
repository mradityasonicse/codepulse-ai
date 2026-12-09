"use client";

import React, { useEffect, useState } from "react";
import { Cpu, DollarSign, Shield } from "lucide-react";
import { AGENT_CONTRACTS } from "@/lib/reposage/contracts";

interface CostSummaryResponse {
  totalTokens: number;
  totalCostUsd: number;
  runCount: number;
  medianCostPerTaskUsd: number;
  byAgent: Record<string, { tokens: number; costUsd: number }>;
}

interface GovernanceOverviewPanelProps {
  refreshSignal: number;
}

/** Displays gateway cost governance metrics and declarative M1–M6 agent contracts. */
export function GovernanceOverviewPanel({ refreshSignal }: GovernanceOverviewPanelProps) {
  const [costSummary, setCostSummary] = useState<CostSummaryResponse | null>(null);

  useEffect(() => {
    let active = true;
    async function loadCosts() {
      try {
        const res = await fetch("/v1/costs/summary");
        if (!active || !res.ok) return;
        const json = (await res.json()) as CostSummaryResponse;
        if (active) setCostSummary(json);
      } catch {
        // Non-fatal fallback when offline
      }
    }
    void loadCosts();
    return () => {
      active = false;
    };
  }, [refreshSignal]);

  return (
    <div className="space-y-4">
      <section
        aria-label="Gateway Cost Governance"
        className="rounded-xl border border-white/[0.08] bg-[#0B0E14] p-4 space-y-3"
      >
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <DollarSign className="w-4 h-4 text-emerald-400" aria-hidden="true" />
            <h2 className="text-xs font-mono uppercase tracking-wider text-white font-semibold">
              Gateway Cost Governance (/v1/costs/summary)
            </h2>
          </div>
          <span className="text-[11px] font-mono text-emerald-300">
            Target: &lt; $0.50 / task
          </span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div className="rounded-lg bg-[#0E1117] border border-white/[0.06] p-3">
            <div className="text-[10px] font-mono text-zinc-400 uppercase">Total Tokens</div>
            <div className="text-base font-mono font-bold text-white mt-0.5">
              {(costSummary?.totalTokens ?? 0).toLocaleString()}
            </div>
          </div>
          <div className="rounded-lg bg-[#0E1117] border border-white/[0.06] p-3">
            <div className="text-[10px] font-mono text-zinc-400 uppercase">Total Spend</div>
            <div className="text-base font-mono font-bold text-emerald-300 mt-0.5">
              ${(costSummary?.totalCostUsd ?? 0).toFixed(4)}
            </div>
          </div>
          <div className="rounded-lg bg-[#0E1117] border border-white/[0.06] p-3">
            <div className="text-[10px] font-mono text-zinc-400 uppercase">Tracked Runs</div>
            <div className="text-base font-mono font-bold text-cyan-300 mt-0.5">
              {costSummary?.runCount ?? 0}
            </div>
          </div>
          <div className="rounded-lg bg-[#0E1117] border border-white/[0.06] p-3">
            <div className="text-[10px] font-mono text-zinc-400 uppercase">Median Cost/Task</div>
            <div className="text-base font-mono font-bold text-orange-300 mt-0.5">
              ${(costSummary?.medianCostPerTaskUsd ?? 0).toFixed(4)}
            </div>
          </div>
        </div>

        {costSummary && Object.keys(costSummary.byAgent).length > 0 && (
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2 pt-1">
            {Object.entries(costSummary.byAgent).map(([agentId, stats]) => (
              <div
                key={agentId}
                className="rounded-lg bg-[#0E1117] border border-white/[0.06] px-2.5 py-2"
              >
                <div className="text-[10px] font-mono text-orange-300 truncate">{agentId}</div>
                <div className="text-xs font-mono text-zinc-200 mt-0.5">
                  {stats.tokens.toLocaleString()} tok
                </div>
                <div className="text-[10px] font-mono text-zinc-400">
                  ${stats.costUsd.toFixed(4)}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      <section
        aria-label="Declarative Agent Contracts"
        className="rounded-xl border border-white/[0.08] bg-[#0B0E14] p-4 space-y-3"
      >
        <div className="flex items-center gap-2">
          <Shield className="w-4 h-4 text-orange-400" aria-hidden="true" />
          <h2 className="text-xs font-mono uppercase tracking-wider text-white font-semibold">
            Declarative Agent Contracts &amp; Tool Allowlists (Appendix B)
          </h2>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
          {Object.values(AGENT_CONTRACTS).map((c) => (
            <div
              key={c.moduleId}
              className="rounded-lg border border-white/[0.08] bg-[#0E1117] p-3 space-y-2"
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-mono font-bold text-orange-300 flex items-center gap-1.5">
                  <Cpu className="w-3.5 h-3.5" aria-hidden="true" />
                  {c.moduleId}
                </span>
                <span className="text-[10px] font-mono text-zinc-400">v{c.version}</span>
              </div>
              <p className="text-[11px] text-zinc-300 leading-relaxed">{c.role}</p>
              <div className="flex flex-wrap gap-1">
                {c.tools.map((tool) => (
                  <span
                    key={tool}
                    className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-cyan-500/10 text-cyan-300 border border-cyan-500/20"
                  >
                    {tool}
                  </span>
                ))}
              </div>
              <div className="text-[10px] font-mono text-zinc-400 pt-1 border-t border-white/[0.06]">
                Cap: {c.stop_conditions.token_budget.toLocaleString()} tok ·{" "}
                {c.stop_conditions.max_wall_minutes}m · escalate→{c.stop_conditions.escalate_to}
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
