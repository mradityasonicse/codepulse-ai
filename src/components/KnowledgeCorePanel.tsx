"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { BookOpen, Database, Search } from "lucide-react";
import { GovernanceOverviewPanel } from "@/components/GovernanceOverviewPanel";
import type { CodeFile } from "@/types/codepulse";
import type { DecisionMemoryRecord, SemanticChunkHit } from "@/types/reposage";

interface KnowledgeCorePanelProps {
  files: CodeFile[];
  repoLabel: string;
  refreshSignal: number;
  mode: "memory" | "governance";
}

/** Renders either the Governance & Cost panel or the M1 Hybrid Search + Episodic Decision Memory explorer. */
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

  const latestQueryRef = useRef({ query: searchQuery, mode: searchMode });

  useEffect(() => {
    latestQueryRef.current = { query: searchQuery, mode: searchMode };
  }, [searchQuery, searchMode]);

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

  const fetchDecisions = useCallback(async () => {
    try {
      const memRes = await fetch(`/v1/memory/decisions?q=${encodeURIComponent(memoryQuery)}`);
      if (memRes.ok) {
        const memJson = await memRes.json();
        setDecisions((memJson.decisions ?? []) as DecisionMemoryRecord[]);
      }
    } catch {
      // Non-fatal
    }
  }, [memoryQuery]);

  useEffect(() => {
    let active = true;
    async function loadDecisions() {
      try {
        const memRes = await fetch(`/v1/memory/decisions?q=${encodeURIComponent(memoryQuery)}`);
        if (!active || !memRes.ok) return;
        const memJson = await memRes.json();
        if (active) setDecisions((memJson.decisions ?? []) as DecisionMemoryRecord[]);
      } catch {
        // Non-fatal
      }
    }
    void loadDecisions();
    return () => {
      active = false;
    };
  }, [memoryQuery, refreshSignal]);

  useEffect(() => {
    if (mode !== "memory") return;
    let active = true;
    async function loadIndex() {
      const { query, mode: currentMode } = latestQueryRef.current;
      try {
        const res = await fetch("/v1/index/status", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            repo: repoLabel,
            query,
            mode: currentMode,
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
  }, [files, mode, repoLabel]);

  if (mode === "governance") {
    return <GovernanceOverviewPanel refreshSignal={refreshSignal} />;
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
      <div className="rounded-xl border border-white/[0.08] bg-[#0B0E14] p-4 space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Search className="w-4 h-4 text-cyan-400" aria-hidden="true" />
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
            className="px-2.5 py-1.5 rounded-md text-xs font-mono bg-[#0E1117] border border-white/15 text-zinc-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400"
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
            className="flex-1 min-w-[160px] px-3 py-1.5 rounded-md text-xs font-mono bg-[#0E1117] border border-white/15 text-zinc-100 placeholder:text-zinc-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400"
          />
          <button
            type="submit"
            className="px-3 py-1.5 rounded-md text-xs font-mono font-semibold bg-cyan-500 text-black hover:bg-cyan-400 transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-300"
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
            <div className="text-xs font-mono text-zinc-400 py-6 text-center">
              No matching chunks. Try a symbol or concept query above.
            </div>
          )}
        </div>
      </div>

      <div className="rounded-xl border border-white/[0.08] bg-[#0B0E14] p-4 space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Database className="w-4 h-4 text-orange-400" aria-hidden="true" />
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
            className="flex-1 px-3 py-1.5 rounded-md text-xs font-mono bg-[#0E1117] border border-white/15 text-zinc-100 placeholder:text-zinc-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-400"
          />
          <button
            type="button"
            onClick={() => void fetchDecisions()}
            className="px-3 py-1.5 rounded-md text-xs font-mono bg-white/[0.08] hover:bg-white/[0.14] text-zinc-100 transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-400"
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
                  <BookOpen className="w-3.5 h-3.5 text-orange-400 shrink-0" aria-hidden="true" />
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
              <div className="text-[10px] font-mono text-zinc-400">
                [{d.id}] · Files: {d.filesTouched.join(", ") || "N/A"} · Outcome: {d.outcome}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
