"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  BookOpen,
  Cpu,
  Database,
  DollarSign,
  Search,
  Shield,
} from "lucide-react";
import { AGENT_CONTRACTS } from "@/lib/reposage/contracts";
import type { CodeFile } from "@/types/codepulse";
import type { DecisionMemoryRecord, SemanticChunkHit } from "@/types/reposage";

interface KnowledgeCorePanelProps {
  files: CodeFile[];
  repoLabel: string;
  refreshSignal: number;
  mode: "memory" | "governance";
}

interface CostSummaryResponse {
  totalTokens: number;
  totalCostUsd: number;
  runCount: number;
  medianCostPerTaskUsd: number;
  byAgent: Record<string, { tokens: number; costUsd: number }>;
}

export function KnowledgeCorePanel({
  files,
  repoLabel,
  refreshSignal,
  mode,
}: KnowledgeCorePanelProps) {
  const [searchQuery, setSearchQuery] = useState<string>("idempotency checkout race");
  const [searchMode, setSearchMode] = useState<"semantic" | "symbol">("semantic");
  const [searchHits, setSearchHits] = useState<SemanticChunkHit[]>([]);
  const [indexMeta, setIndexMeta] = useState<{
    totalSymbols: number;
    vectorChunks: number;
    licenseDetected: string;
  } | null>(null);

  const [memoryQuery, setMemoryQuery] = useState<string>("");
  const [decisions, setDecisions] = useState<DecisionMemoryRecord[]>([]);
  const [costSummary, setCostSummary] = useState<CostSummaryResponse | null>(null);

  const runCodeSearch = useCallback(
    async (queryText: string, modeVal: "semantic" | "symbol") => {
      try {
        const res = await fetch("/v1/index/status", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            repo: repoLabel,
            query: queryText,
            mode: modeVal,
            files,
          }),
        });
        const data = await res.json();
        if (res.ok) {
          setSearchHits((data.hits ?? []) as SemanticChunkHit[]);
          if (data.status) {
            setIndexMeta({
              totalSymbols: data.status.totalSymbols,
              vectorChunks: data.status.vectorChunks,
              licenseDetected: data.status.licenseDetected,
            });
          }
        }
      } catch {
        // Non-fatal UI fallback
      }
    },
    [files, repoLabel]
  );

  const fetchMemoryAndCosts = useCallback(async () => {
    try {
      const [memRes, costRes] = await Promise.all([
        fetch(`/v1/memory/decisions?q=${encodeURIComponent(memoryQuery)}`),
        fetch("/v1/costs/summary"),
      ]);
      if (memRes.ok) {
        const memJson = await memRes.json();
        setDecisions((memJson.decisions ?? []) as DecisionMemoryRecord[]);
      }
      if (costRes.ok) {
        const costJson = await costRes.json();
        setCostSummary(costJson as CostSummaryResponse);
      }
    } catch {
      // Non-fatal
    }
  }, [memoryQuery]);

  useEffect(() => {
    let active = true;
    async function loadSummary() {
      try {
        const [memRes, costRes] = await Promise.all([
          fetch(`/v1/memory/decisions?q=${encodeURIComponent(memoryQuery)}`),
          fetch("/v1/costs/summary"),
        ]);
        if (!active) return;
        if (memRes.ok) {
          const memJson = await memRes.json();
          if (active) setDecisions((memJson.decisions ?? []) as DecisionMemoryRecord[]);
        }
        if (costRes.ok) {
          const costJson = await costRes.json();
          if (active) setCostSummary(costJson as CostSummaryResponse);
        }
      } catch {
        // Non-fatal
      }
    }
    void loadSummary();
    return () => {
      active = false;
    };
  }, [memoryQuery, refreshSignal]);

  useEffect(() => {
    if (mode !== "memory") return;
    let active = true;
    async function loadIndex() {
      try {
        const res = await fetch("/v1/index/status", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            repo: repoLabel,
            query: searchQuery,
            mode: searchMode,
            files,
          }),
        });
        const data = await res.json();
        if (!active || !res.ok) return;
        setSearchHits((data.hits ?? []) as SemanticChunkHit[]);
        if (data.status) {
          setIndexMeta({
            totalSymbols: data.status.totalSymbols,
            vectorChunks: data.status.vectorChunks,
            licenseDetected: data.status.licenseDetected,
          });
        }
      } catch {
        // Non-fatal
      }
    }
    void loadIndex();
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [files, mode]);

  if (mode === "governance") {
    return (
      <div className="space-y-4">
        {/* Cost Governance Meter */}
        <div className="rounded-xl border border-white/[0.08] bg-[#0B0E14] p-4 space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <DollarSign className="w-4 h-4 text-emerald-400" />
              <h3 className="text-xs font-mono uppercase tracking-wider text-white font-semibold">
                Gateway Cost Governance (/v1/costs/summary)
              </h3>
            </div>
            <span className="text-[11px] font-mono text-emerald-300">
              Hackathon Target: &lt; $0.50 / task
            </span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="rounded-lg bg-[#0E1117] border border-white/[0.06] p-3">
              <div className="text-[10px] font-mono text-zinc-500 uppercase">Total Tokens</div>
              <div className="text-base font-mono font-bold text-white mt-0.5">
                {(costSummary?.totalTokens ?? 0).toLocaleString()}
              </div>
            </div>
            <div className="rounded-lg bg-[#0E1117] border border-white/[0.06] p-3">
              <div className="text-[10px] font-mono text-zinc-500 uppercase">Total Spend</div>
              <div className="text-base font-mono font-bold text-emerald-300 mt-0.5">
                ${(costSummary?.totalCostUsd ?? 0).toFixed(4)}
              </div>
            </div>
            <div className="rounded-lg bg-[#0E1117] border border-white/[0.06] p-3">
              <div className="text-[10px] font-mono text-zinc-500 uppercase">Tracked Runs</div>
              <div className="text-base font-mono font-bold text-cyan-300 mt-0.5">
                {costSummary?.runCount ?? 0}
              </div>
            </div>
            <div className="rounded-lg bg-[#0E1117] border border-white/[0.06] p-3">
              <div className="text-[10px] font-mono text-zinc-500 uppercase">Median Cost/Task</div>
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
                  <div className="text-[10px] font-mono text-zinc-500">
                    ${stats.costUsd.toFixed(4)}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Declarative Agent Contracts (M1 - M6) */}
        <div className="rounded-xl border border-white/[0.08] bg-[#0B0E14] p-4 space-y-3">
          <div className="flex items-center gap-2">
            <Shield className="w-4 h-4 text-orange-400" />
            <h3 className="text-xs font-mono uppercase tracking-wider text-white font-semibold">
              Declarative Agent Contracts & Tool Allowlists (Appendix B)
            </h3>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            {Object.values(AGENT_CONTRACTS).map((c) => (
              <div
                key={c.moduleId}
                className="rounded-lg border border-white/[0.08] bg-[#0E1117] p-3 space-y-2"
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-mono font-bold text-orange-300 flex items-center gap-1.5">
                    <Cpu className="w-3.5 h-3.5" />
                    {c.moduleId}
                  </span>
                  <span className="text-[10px] font-mono text-zinc-500">v{c.version}</span>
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
                <div className="text-[10px] font-mono text-zinc-500 pt-1 border-t border-white/[0.06]">
                  Cap: {c.stop_conditions.token_budget.toLocaleString()} tok ·{" "}
                  {c.stop_conditions.max_wall_minutes}m · escalate→{c.stop_conditions.escalate_to}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
      {/* M1 Semantic Vector & Symbol Search */}
      <div className="rounded-xl border border-white/[0.08] bg-[#0B0E14] p-4 space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Search className="w-4 h-4 text-cyan-400" />
            <h3 className="text-xs font-mono uppercase tracking-wider text-white font-semibold">
              M1 Hybrid Index Search (AST + Vector Chunks)
            </h3>
          </div>
          {indexMeta && (
            <span className="text-[10px] font-mono text-zinc-400">
              {indexMeta.vectorChunks} chunks · {indexMeta.totalSymbols} symbols ·{" "}
              {indexMeta.licenseDetected}
            </span>
          )}
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            void runCodeSearch(searchQuery, searchMode);
          }}
          className="flex flex-wrap gap-2"
        >
          <select
            value={searchMode}
            onChange={(e) => setSearchMode(e.target.value as "semantic" | "symbol")}
            aria-label="Search Mode"
            className="px-2.5 py-1.5 rounded-md text-xs font-mono bg-[#0E1117] border border-white/15 text-zinc-200"
          >
            <option value="semantic">Semantic Vector</option>
            <option value="symbol">Exact Symbol</option>
          </select>
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search intent or symbol name..."
            aria-label="M1 Knowledge Core search query"
            className="flex-1 min-w-[160px] px-3 py-1.5 rounded-md text-xs font-mono bg-[#0E1117] border border-white/15 text-zinc-100 focus:outline-none focus:border-cyan-400"
          />
          <button
            type="submit"
            className="px-3 py-1.5 rounded-md text-xs font-mono font-semibold bg-cyan-500 text-black hover:bg-cyan-400 transition"
          >
            Query M1
          </button>
        </form>

        <div className="space-y-2 max-h-[360px] overflow-y-auto">
          {searchHits.map((hit) => (
            <div
              key={hit.id}
              className="rounded-lg border border-white/[0.08] bg-[#0E1117] p-2.5 space-y-1"
            >
              <div className="flex items-center justify-between text-[11px] font-mono">
                <span className="text-cyan-300 font-semibold">
                  {hit.file}:{hit.startLine}-{hit.endLine} ({hit.symbol})
                </span>
                <span className="text-emerald-300">score {(hit.score * 100).toFixed(0)}%</span>
              </div>
              <pre className="text-[11px] font-mono text-zinc-300 overflow-x-auto whitespace-pre-wrap">
                {hit.snippet}
              </pre>
            </div>
          ))}
          {searchHits.length === 0 && (
            <div className="text-xs font-mono text-zinc-500 py-6 text-center">
              No matching chunks. Try a symbol or concept query above.
            </div>
          )}
        </div>
      </div>

      {/* Episodic Decision Memory Explorer */}
      <div className="rounded-xl border border-white/[0.08] bg-[#0B0E14] p-4 space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Database className="w-4 h-4 text-orange-400" />
            <h3 className="text-xs font-mono uppercase tracking-wider text-white font-semibold">
              Episodic Decision Memory (/v1/memory/decisions)
            </h3>
          </div>
          <span className="text-[10px] font-mono text-zinc-400">
            {decisions.length} record(s)
          </span>
        </div>

        <div className="flex gap-2">
          <input
            type="text"
            value={memoryQuery}
            onChange={(e) => setMemoryQuery(e.target.value)}
            placeholder="Filter past plans, rejections, or incidents..."
            aria-label="Decision Memory filter"
            className="flex-1 px-3 py-1.5 rounded-md text-xs font-mono bg-[#0E1117] border border-white/15 text-zinc-100 focus:outline-none focus:border-orange-400"
          />
          <button
            type="button"
            onClick={() => void fetchMemoryAndCosts()}
            className="px-3 py-1.5 rounded-md text-xs font-mono bg-white/[0.08] hover:bg-white/[0.14] text-zinc-100 transition"
          >
            Refresh
          </button>
        </div>

        <div className="space-y-2 max-h-[360px] overflow-y-auto">
          {decisions.map((d) => (
            <div
              key={d.id}
              className="rounded-lg border border-white/[0.08] bg-[#0E1117] p-3 space-y-1.5"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-white flex items-center gap-1.5">
                  <BookOpen className="w-3.5 h-3.5 text-orange-400 shrink-0" />
                  {d.issueTitle}
                </span>
                <span
                  className={`text-[10px] font-mono uppercase px-2 py-0.5 rounded border ${
                    d.decision === "rejected"
                      ? "bg-red-500/15 text-red-300 border-red-500/30"
                      : "bg-emerald-500/15 text-emerald-300 border-emerald-500/30"
                  }`}
                >
                  {d.gate} · {d.decision}
                </span>
              </div>
              <div className="text-[11px] text-zinc-300">{d.reason}</div>
              <div className="text-[10px] font-mono text-zinc-500">
                [{d.id}] · Files: {d.filesTouched.join(", ") || "N/A"} · Outcome: {d.outcome}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
