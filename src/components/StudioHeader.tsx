"use client";

import React from "react";
import {
  Activity,
  Cpu,
  Gauge,
  GitBranch,
  GitPullRequest,
  KeyRound,
  Layers,
  ShieldCheck,
  Terminal,
  Workflow,
} from "lucide-react";
import { DEMO_SCENARIOS } from "@/lib/demo/scenarios";
import type { ProviderConfig } from "@/types/codepulse";

export type WorkspaceTab =
  | "lifecycle"
  | "debugger"
  | "graph"
  | "pr-review"
  | "governance"
  | "benchmarks";

const WORKSPACE_TABS: ReadonlyArray<{
  id: WorkspaceTab;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: "lifecycle", label: "01 // Lifecycle Pipeline (G1→G2)", icon: Workflow },
  { id: "debugger", label: "02 // Debugger & Verifier", icon: Terminal },
  { id: "graph", label: "03 // M1 Knowledge Core", icon: Layers },
  { id: "pr-review", label: "04 // M4 PR Reviewer", icon: GitPullRequest },
  { id: "governance", label: "05 // Contracts & Costs", icon: ShieldCheck },
  { id: "benchmarks", label: "06 // Benchmark Lab", icon: Gauge },
];

interface StudioHeaderProps {
  activeTab: WorkspaceTab;
  onTabChange: (tab: WorkspaceTab) => void;
  githubInput: string;
  onGithubInputChange: (val: string) => void;
  onLoadGitHubRepo: (e: React.FormEvent) => void;
  isLoadingRepo: boolean;
  showKeyDrawer: boolean;
  onToggleKeyDrawer: () => void;
  providerConfig: ProviderConfig;
  onProviderConfigChange: React.Dispatch<React.SetStateAction<ProviderConfig>>;
  selectedScenarioId: string;
  repoLabel: string;
  onSelectScenario: (id: string) => void;
}

/** Sticky command header with GitHub repository loader, BYOK drawer, and accessible workspace tabs. */
export function StudioHeader({
  activeTab,
  onTabChange,
  githubInput,
  onGithubInputChange,
  onLoadGitHubRepo,
  isLoadingRepo,
  showKeyDrawer,
  onToggleKeyDrawer,
  providerConfig,
  onProviderConfigChange,
  selectedScenarioId,
  repoLabel,
  onSelectScenario,
}: StudioHeaderProps) {
  return (
    <header className="sticky top-0 z-30 border-b border-white/[0.08] bg-[#07090D]/90 backdrop-blur-md">
      <div className="max-w-[1440px] mx-auto px-4 sm:px-6 py-3 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
        <div className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-lg bg-orange-500/15 border border-orange-500/40 flex items-center justify-center text-orange-400">
              <Cpu className="w-5 h-5" aria-hidden="true" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-base sm:text-lg font-bold tracking-tight text-white">
                  RepoSage <span className="text-orange-400 font-mono">{"// CodePulse AI"}</span>
                </h1>
                <span className="hidden sm:inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-mono uppercase tracking-wider bg-cyan-500/10 text-cyan-300 border border-cyan-500/25">
                  <Activity className="w-3 h-3" aria-hidden="true" />
                  {providerConfig.apiKey
                    ? `${providerConfig.provider.toUpperCase()} BYOK`
                    : "6-Agent Lifecycle Active"}
                </span>
              </div>
              <p className="text-[11px] font-mono text-zinc-400">
                M1–M6 Agentic SDLC • Gates G1 &amp; G2 • Persistent Graph + Decision Memory • RED→GREEN Sandbox
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onToggleKeyDrawer}
            aria-expanded={showKeyDrawer}
            className="lg:hidden inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-mono border border-white/15 bg-white/[0.03] hover:bg-white/[0.07] active:scale-[0.97] transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-400"
          >
            <KeyRound className="w-3.5 h-3.5 text-orange-400" aria-hidden="true" />
            BYOK
          </button>
        </div>

        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
          <form onSubmit={onLoadGitHubRepo} className="flex items-center gap-2 flex-1 sm:flex-initial">
            <div className="relative flex-1 sm:w-64">
              <GitBranch className="w-3.5 h-3.5 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" aria-hidden="true" />
              <input
                type="text"
                value={githubInput}
                onChange={(e) => onGithubInputChange(e.target.value)}
                placeholder="owner/repo or GitHub URL"
                aria-label="Public GitHub repository"
                className="w-full pl-8 pr-3 py-1.5 rounded-md text-xs font-mono bg-[#0E1117] border border-white/15 text-zinc-100 placeholder:text-zinc-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400"
              />
            </div>
            <button
              type="submit"
              disabled={isLoadingRepo}
              className="px-3 py-1.5 rounded-md text-xs font-mono font-medium bg-white/[0.06] hover:bg-white/[0.12] border border-white/15 text-zinc-100 active:scale-[0.97] transition disabled:opacity-50 whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400"
            >
              {isLoadingRepo ? "Fetching..." : "Load Repo"}
            </button>
          </form>

          <button
            type="button"
            onClick={onToggleKeyDrawer}
            aria-expanded={showKeyDrawer}
            className="hidden lg:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-mono border border-white/15 bg-[#0E1117] hover:bg-white/[0.06] text-zinc-200 active:scale-[0.97] transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-400"
          >
            <KeyRound className="w-3.5 h-3.5 text-orange-400" aria-hidden="true" />
            {providerConfig.apiKey ? "Key Configured" : "LLM Key (Optional)"}
          </button>
        </div>
      </div>

      {showKeyDrawer && (
        <div className="border-t border-white/[0.08] bg-[#0B0E14] px-4 sm:px-6 py-3">
          <div className="max-w-[1440px] mx-auto flex flex-col md:flex-row md:items-center gap-3 justify-between">
            <div className="text-xs text-zinc-300 font-mono">
              Zero-key built-in AST engine works offline. Optionally supply a Gemini or OpenAI key for live LLM patch synthesis (stored in memory only).
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <select
                value={providerConfig.provider}
                onChange={(e) =>
                  onProviderConfigChange((prev) => ({
                    ...prev,
                    provider: e.target.value as ProviderConfig["provider"],
                  }))
                }
                aria-label="LLM Provider"
                className="px-2.5 py-1.5 rounded-md text-xs font-mono bg-[#07090D] border border-white/15 text-zinc-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-400"
              >
                <option value="auto">Auto (Built-in AST / Env)</option>
                <option value="gemini">Google Gemini</option>
                <option value="openai">OpenAI</option>
              </select>
              <input
                type="password"
                value={providerConfig.apiKey ?? ""}
                onChange={(e) =>
                  onProviderConfigChange((prev) => ({ ...prev, apiKey: e.target.value }))
                }
                placeholder="Paste API key (never persisted)"
                aria-label="BYOK API Key"
                className="w-56 px-2.5 py-1.5 rounded-md text-xs font-mono bg-[#07090D] border border-white/15 text-zinc-100 placeholder:text-zinc-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-400"
              />
              <button
                type="button"
                onClick={onToggleKeyDrawer}
                className="px-3 py-1.5 rounded-md text-xs font-mono bg-orange-500 text-black font-semibold hover:bg-orange-400 active:scale-[0.97] transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-300"
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}

      <div className="max-w-[1440px] mx-auto px-4 sm:px-6 border-t border-white/[0.06] flex flex-col md:flex-row md:items-center justify-between gap-2 py-2">
        <div
          role="tablist"
          aria-label="Workspace modes"
          className="flex items-center gap-1 overflow-x-auto"
        >
          {WORKSPACE_TABS.map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                id={`tab-${tab.id}`}
                type="button"
                role="tab"
                aria-selected={active}
                aria-controls={`panel-${tab.id}`}
                onClick={() => onTabChange(tab.id)}
                className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-md text-xs font-mono transition whitespace-nowrap active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-400 ${
                  active
                    ? "bg-orange-500/15 text-orange-300 border border-orange-500/40"
                    : "text-zinc-300 hover:text-white hover:bg-white/[0.04] border border-transparent"
                }`}
              >
                <Icon className="w-3.5 h-3.5" aria-hidden="true" />
                {tab.label}
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 md:pb-0">
          <span className="text-[10px] font-mono uppercase tracking-wider text-zinc-400 mr-1 whitespace-nowrap">
            Case Studies:
          </span>
          {DEMO_SCENARIOS.map((sc) => {
            const active = sc.id === selectedScenarioId && repoLabel.startsWith("demo/");
            return (
              <button
                key={sc.id}
                type="button"
                aria-pressed={active}
                onClick={() => onSelectScenario(sc.id)}
                className={`px-2.5 py-1 rounded text-[11px] font-mono border transition whitespace-nowrap active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400 ${
                  active
                    ? "bg-cyan-500/15 text-cyan-300 border-cyan-500/40"
                    : "bg-white/[0.02] text-zinc-300 border-white/[0.08] hover:border-white/20 hover:text-white"
                }`}
              >
                {sc.title.split("&")[0].trim()}
              </button>
            );
          })}
        </div>
      </div>
    </header>
  );
}
