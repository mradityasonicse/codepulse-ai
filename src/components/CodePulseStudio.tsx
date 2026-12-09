"use client";

import React, { useCallback, useMemo, useState } from "react";
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  ChevronRight,
  Cpu,
  FileCode2,
  Gauge,
  GitBranch,
  GitPullRequest,
  KeyRound,
  Layers,
  Play,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Terminal,
  Workflow,
  XCircle,
} from "lucide-react";
import { BenchmarkLabPanel } from "@/components/BenchmarkLabPanel";
import { DependencyGraph } from "@/components/DependencyGraph";
import { DiffViewer } from "@/components/DiffViewer";
import { KnowledgeCorePanel } from "@/components/KnowledgeCorePanel";
import { RepoSagePipeline } from "@/components/RepoSagePipeline";
import { DEMO_SCENARIOS } from "@/lib/demo/scenarios";
import type {
  CodebaseGraph,
  CodeFile,
  DebugAnalysisResult,
  GitHubIssueSummary,
  GitHubPRSummary,
  PRReviewResult,
  ProviderConfig,
  VerificationRunResult,
} from "@/types/codepulse";
import type { GateBundle, RepoSageRun } from "@/types/reposage";

type WorkspaceTab = "lifecycle" | "debugger" | "graph" | "pr-review" | "governance" | "benchmarks";
type OutputSubTab = "diff" | "test" | "verify";

interface VerifyComparison {
  baseline: VerificationRunResult;
  patched: VerificationRunResult;
}

interface CodePulseStudioProps {
  initialGraph: CodebaseGraph;
  initialDebugResult: DebugAnalysisResult;
  initialRepoSageRun: RepoSageRun;
  initialGateG1: GateBundle;
}

export function CodePulseStudio({
  initialGraph,
  initialDebugResult,
  initialRepoSageRun,
  initialGateG1,
}: CodePulseStudioProps) {
  const [activeTab, setActiveTab] = useState<WorkspaceTab>("lifecycle");
  const [memoryRefreshSignal, setMemoryRefreshSignal] = useState<number>(0);
  const [selectedScenarioId, setSelectedScenarioId] = useState<string>(DEMO_SCENARIOS[0].id);

  const initialScenario = DEMO_SCENARIOS[0];
  const [files, setFiles] = useState<CodeFile[]>(initialScenario.files);
  const [activeFilePath, setActiveFilePath] = useState<string>(initialScenario.files[2]?.path ?? initialScenario.files[0].path);
  const [errorLog, setErrorLog] = useState<string>(initialScenario.errorLog);
  const [diffInput, setDiffInput] = useState<string>(initialScenario.sampleDiff);

  // GitHub repo import state
  const [githubInput, setGithubInput] = useState<string>("");
  const [repoLabel, setRepoLabel] = useState<string>("demo/payment-gateway");
  const [isLoadingRepo, setIsLoadingRepo] = useState<boolean>(false);
  const [githubIssues, setGithubIssues] = useState<GitHubIssueSummary[]>([]);
  const [githubPrs, setGithubPrs] = useState<GitHubPRSummary[]>([]);
  const [activeGithubSlug, setActiveGithubSlug] = useState<string | null>(null);

  // BYOK Provider state (kept only in React state)
  const [showKeyDrawer, setShowKeyDrawer] = useState<boolean>(false);
  const [providerConfig, setProviderConfig] = useState<ProviderConfig>({
    provider: "auto",
    apiKey: "",
    model: "",
  });

  // Engine outputs
  const [graph, setGraph] = useState<CodebaseGraph | null>(initialGraph);
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(
    initialDebugResult.rootCause.primaryFile
  );
  const [debugResult, setDebugResult] = useState<DebugAnalysisResult | null>(initialDebugResult);
  const [verifyComparison, setVerifyComparison] = useState<VerifyComparison | null>(null);
  const [prReview, setPrReview] = useState<PRReviewResult | null>(null);

  const [outputSubTab, setOutputSubTab] = useState<OutputSubTab>("diff");
  const [isAnalyzingGraph, setIsAnalyzingGraph] = useState<boolean>(false);
  const [isDebugging, setIsDebugging] = useState<boolean>(false);
  const [isVerifying, setIsVerifying] = useState<boolean>(false);
  const [isReviewingPr, setIsReviewingPr] = useState<boolean>(false);
  const [bannerError, setBannerError] = useState<string | null>(null);

  const analyzeWorkspaceGraph = useCallback(async (targetFiles: CodeFile[]) => {
    setIsAnalyzingGraph(true);
    setBannerError(null);
    try {
      const res = await fetch("/api/analyze-repo", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ files: targetFiles }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Graph analysis failed");
      setGraph(data.graph as CodebaseGraph);
      const firstHotspot = data.graph?.hotspots?.[0] ?? targetFiles[0]?.path ?? null;
      setSelectedNodeId(firstHotspot);
    } catch (err) {
      setBannerError(err instanceof Error ? err.message : "Failed to analyze workspace");
    } finally {
      setIsAnalyzingGraph(false);
    }
  }, []);

  const runDebugAgent = useCallback(
    async (targetFiles: CodeFile[], targetErrorLog: string, title: string) => {
      setIsDebugging(true);
      setBannerError(null);
      setVerifyComparison(null);
      try {
        const res = await fetch("/api/debug", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            scenarioTitle: title,
            files: targetFiles,
            errorLog: targetErrorLog,
            providerConfig,
          }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || "Debug agent failed");
        const result = data as DebugAnalysisResult;
        setDebugResult(result);
        setSelectedNodeId(result.rootCause.primaryFile);
      } catch (err) {
        setBannerError(err instanceof Error ? err.message : "Autonomous debug run failed");
      } finally {
        setIsDebugging(false);
      }
    },
    [providerConfig]
  );

  const handleSelectScenario = (scenarioId: string) => {
    const found = DEMO_SCENARIOS.find((s) => s.id === scenarioId);
    if (!found) return;
    setSelectedScenarioId(found.id);
    setRepoLabel(`demo/${found.id}`);
    setFiles(found.files);
    setActiveFilePath(found.files[0]?.path ?? "");
    setErrorLog(found.errorLog);
    setDiffInput(found.sampleDiff);
    setPrReview(null);
    setOutputSubTab("diff");
    void analyzeWorkspaceGraph(found.files);
    void runDebugAgent(found.files, found.errorLog, found.title);
  };

  const handleLoadGitHubRepo = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!githubInput.trim()) return;
    setIsLoadingRepo(true);
    setBannerError(null);
    try {
      const res = await fetch("/api/analyze-repo", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ githubRepo: githubInput.trim() }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to load GitHub repository");

      const loadedFiles = data.files as CodeFile[];
      const slug = `${data.owner}/${data.repo}`;
      setFiles(loadedFiles);
      setActiveFilePath(loadedFiles[0]?.path ?? "");
      setRepoLabel(`${data.repo} (${data.defaultBranch})`);
      setActiveGithubSlug(slug);
      setGraph(data.graph as CodebaseGraph);
      const topHotspot = data.graph?.hotspots?.[0] ?? loadedFiles[0]?.path ?? null;
      setSelectedNodeId(topHotspot);
      setErrorLog(
        `Audit hotspot ${topHotspot ?? loadedFiles[0]?.path}: inspect high-complexity paths and security findings.`
      );
      setActiveTab("graph");

      // Fetch open issues & PRs in parallel (non-blocking)
      void fetch("/api/github-context", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ githubRepo: slug }),
      })
        .then((r) => (r.ok ? r.json() : null))
        .then((ctx) => {
          if (ctx) {
            setGithubIssues((ctx.issues ?? []) as GitHubIssueSummary[]);
            setGithubPrs((ctx.pullRequests ?? []) as GitHubPRSummary[]);
          }
        })
        .catch(() => {});
    } catch (err) {
      setBannerError(err instanceof Error ? err.message : "GitHub import error");
    } finally {
      setIsLoadingRepo(false);
    }
  };

  const handleTriageGitHubIssue = (issue: GitHubIssueSummary) => {
    const issueLog = `GitHub Issue #${issue.number}: ${issue.title}\n\n${issue.body}`;
    setErrorLog(issueLog);
    setActiveTab("debugger");
    void runDebugAgent(files, issueLog, `Issue #${issue.number}: ${issue.title}`);
  };

  const handleAuditGitHubPR = async (pr: GitHubPRSummary) => {
    if (!activeGithubSlug) return;
    setIsReviewingPr(true);
    setActiveTab("pr-review");
    setBannerError(null);
    try {
      const ctxRes = await fetch("/api/github-context", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ githubRepo: activeGithubSlug, prNumber: pr.number }),
      });
      const ctxData = await ctxRes.json();
      if (!ctxRes.ok) throw new Error(ctxData.error || "Failed to load PR diff");
      const diffText = String(ctxData.diffText ?? "");
      setDiffInput(diffText);
      const reviewRes = await fetch("/api/review-pr", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ diffText }),
      });
      const reviewData = await reviewRes.json();
      if (!reviewRes.ok) throw new Error(reviewData.error || "PR review failed");
      setPrReview(reviewData as PRReviewResult);
    } catch (err) {
      setBannerError(err instanceof Error ? err.message : "PR audit error");
    } finally {
      setIsReviewingPr(false);
    }
  };

  const handleRunVerificationGate = async () => {
    if (!debugResult) return;
    setIsVerifying(true);
    setOutputSubTab("verify");
    setBannerError(null);
    try {
      const res = await fetch("/api/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          originalCode: debugResult.patchedFile.originalContent,
          patchedCode: debugResult.patchedFile.patchedContent,
          testCode: debugResult.generatedTest.code,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Verification run failed");
      setVerifyComparison(data as VerifyComparison);
    } catch (err) {
      setBannerError(err instanceof Error ? err.message : "Verification execution error");
    } finally {
      setIsVerifying(false);
    }
  };

  const handleRunPrReview = async () => {
    if (!diffInput.trim()) return;
    setIsReviewingPr(true);
    setBannerError(null);
    try {
      const res = await fetch("/api/review-pr", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ diffText: diffInput }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "PR review failed");
      setPrReview(data as PRReviewResult);
    } catch (err) {
      setBannerError(err instanceof Error ? err.message : "PR review error");
    } finally {
      setIsReviewingPr(false);
    }
  };

  const activeFile = useMemo(
    () => files.find((f) => f.path === activeFilePath) ?? files[0],
    [files, activeFilePath]
  );

  const selectedNode = useMemo(
    () => graph?.nodes.find((n) => n.id === selectedNodeId) ?? null,
    [graph, selectedNodeId]
  );

  // Compute live blast radius for the selected node directly from graph edges
  const selectedBlastRadius = useMemo(() => {
    if (!graph || !selectedNodeId) return [];
    const reverseAdj = new Map<string, string[]>();
    for (const edge of graph.edges) {
      const list = reverseAdj.get(edge.target) ?? [];
      list.push(edge.source);
      reverseAdj.set(edge.target, list);
    }
    const visited = new Set<string>([selectedNodeId]);
    const queue = [selectedNodeId];
    const impacted: string[] = [];
    while (queue.length > 0) {
      const curr = queue.shift()!;
      for (const caller of reverseAdj.get(curr) ?? []) {
        if (!visited.has(caller)) {
          visited.add(caller);
          impacted.push(caller);
          queue.push(caller);
        }
      }
    }
    return impacted;
  }, [graph, selectedNodeId]);

  const activeScenarioTitle =
    DEMO_SCENARIOS.find((s) => s.id === selectedScenarioId)?.title ?? repoLabel;

  return (
    <div className="min-h-screen tech-grid-bg text-[#E6EDF3] flex flex-col">
      {/* Top Engineering Command Header */}
      <header className="sticky top-0 z-30 border-b border-white/[0.08] bg-[#07090D]/90 backdrop-blur-md">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 py-3 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
          <div className="flex items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-lg bg-orange-500/15 border border-orange-500/40 flex items-center justify-center text-orange-400">
                <Cpu className="w-5 h-5" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h1 className="text-base sm:text-lg font-bold tracking-tight text-white">
                    RepoSage <span className="text-orange-400 font-mono">{"// CodePulse AI"}</span>
                  </h1>
                  <span className="hidden sm:inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-mono uppercase tracking-wider bg-cyan-500/10 text-cyan-300 border border-cyan-500/25">
                    <Activity className="w-3 h-3" />
                    {providerConfig.apiKey
                      ? `${providerConfig.provider.toUpperCase()} BYOK`
                      : "6-Agent Lifecycle Active"}
                  </span>
                </div>
                <p className="text-[11px] font-mono text-zinc-400">
                  M1–M6 Agentic SDLC • Gates G1 & G2 • Persistent Graph + Decision Memory • RED→GREEN Sandbox
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setShowKeyDrawer((prev) => !prev)}
              className="lg:hidden inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-mono border border-white/15 bg-white/[0.03] hover:bg-white/[0.07] active:scale-[0.97] transition"
            >
              <KeyRound className="w-3.5 h-3.5 text-orange-400" />
              BYOK
            </button>
          </div>

          {/* GitHub Public Repo Loader + BYOK */}
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
            <form onSubmit={handleLoadGitHubRepo} className="flex items-center gap-2 flex-1 sm:flex-initial">
              <div className="relative flex-1 sm:w-64">
                <GitBranch className="w-3.5 h-3.5 text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={githubInput}
                  onChange={(e) => setGithubInput(e.target.value)}
                  placeholder="owner/repo or GitHub URL"
                  aria-label="Public GitHub repository"
                  className="w-full pl-8 pr-3 py-1.5 rounded-md text-xs font-mono bg-[#0E1117] border border-white/12 text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:border-cyan-400"
                />
              </div>
              <button
                type="submit"
                disabled={isLoadingRepo}
                className="px-3 py-1.5 rounded-md text-xs font-mono font-medium bg-white/[0.06] hover:bg-white/[0.12] border border-white/15 text-zinc-100 active:scale-[0.97] transition disabled:opacity-50 whitespace-nowrap"
              >
                {isLoadingRepo ? "Fetching..." : "Load Repo"}
              </button>
            </form>

            <button
              type="button"
              onClick={() => setShowKeyDrawer((prev) => !prev)}
              className="hidden lg:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-mono border border-white/15 bg-[#0E1117] hover:bg-white/[0.06] text-zinc-200 active:scale-[0.97] transition"
            >
              <KeyRound className="w-3.5 h-3.5 text-orange-400" />
              {providerConfig.apiKey ? "Key Configured" : "LLM Key (Optional)"}
            </button>
          </div>
        </div>

        {/* Optional BYOK Settings Drawer */}
        {showKeyDrawer && (
          <div className="border-t border-white/[0.08] bg-[#0B0E14] px-4 sm:px-6 py-3">
            <div className="max-w-[1440px] mx-auto flex flex-col md:flex-row md:items-center gap-3 justify-between">
              <div className="text-xs text-zinc-400 font-mono">
                Zero-key built-in AST engine works offline. Optionally supply a Gemini or OpenAI key for live LLM patch synthesis (stored in memory only).
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <select
                  value={providerConfig.provider}
                  onChange={(e) =>
                    setProviderConfig((prev) => ({
                      ...prev,
                      provider: e.target.value as ProviderConfig["provider"],
                    }))
                  }
                  aria-label="LLM Provider"
                  className="px-2.5 py-1.5 rounded-md text-xs font-mono bg-[#07090D] border border-white/15 text-zinc-200"
                >
                  <option value="auto">Auto (Built-in AST / Env)</option>
                  <option value="gemini">Google Gemini</option>
                  <option value="openai">OpenAI</option>
                </select>
                <input
                  type="password"
                  value={providerConfig.apiKey ?? ""}
                  onChange={(e) =>
                    setProviderConfig((prev) => ({ ...prev, apiKey: e.target.value }))
                  }
                  placeholder="Paste API key (never persisted)"
                  aria-label="BYOK API Key"
                  className="w-56 px-2.5 py-1.5 rounded-md text-xs font-mono bg-[#07090D] border border-white/15 text-zinc-100 placeholder:text-zinc-600"
                />
                <button
                  type="button"
                  onClick={() => setShowKeyDrawer(false)}
                  className="px-3 py-1.5 rounded-md text-xs font-mono bg-orange-500 text-black font-semibold hover:bg-orange-400 active:scale-[0.97] transition"
                >
                  Done
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Navigation Tabs + Scenario Strip */}
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 border-t border-white/[0.06] flex flex-col md:flex-row md:items-center justify-between gap-2 py-2">
          <nav className="flex items-center gap-1 overflow-x-auto" aria-label="Workspace modes">
            {(
              [
                { id: "lifecycle", label: "01 // Lifecycle Pipeline (G1→G2)", icon: Workflow },
                { id: "debugger", label: "02 // Debugger & Verifier", icon: Terminal },
                { id: "graph", label: "03 // M1 Knowledge Core", icon: Layers },
                { id: "pr-review", label: "04 // M4 PR Reviewer", icon: GitPullRequest },
                { id: "governance", label: "05 // Contracts & Costs", icon: ShieldCheck },
                { id: "benchmarks", label: "06 // Benchmark Lab", icon: Gauge },
              ] as const
            ).map((tab) => {
              const Icon = tab.icon;
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-md text-xs font-mono transition whitespace-nowrap active:scale-[0.98] ${
                    active
                      ? "bg-orange-500/15 text-orange-300 border border-orange-500/40"
                      : "text-zinc-400 hover:text-zinc-200 hover:bg-white/[0.04] border border-transparent"
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  {tab.label}
                </button>
              );
            })}
          </nav>

          <div className="flex items-center gap-1.5 overflow-x-auto pb-1 md:pb-0">
            <span className="text-[10px] font-mono uppercase tracking-wider text-zinc-500 mr-1 whitespace-nowrap">
              Case Studies:
            </span>
            {DEMO_SCENARIOS.map((sc) => {
              const active = sc.id === selectedScenarioId && repoLabel.startsWith("demo/");
              return (
                <button
                  key={sc.id}
                  type="button"
                  onClick={() => handleSelectScenario(sc.id)}
                  className={`px-2.5 py-1 rounded text-[11px] font-mono border transition whitespace-nowrap active:scale-[0.98] ${
                    active
                      ? "bg-cyan-500/15 text-cyan-300 border-cyan-500/40"
                      : "bg-white/[0.02] text-zinc-400 border-white/[0.08] hover:border-white/20 hover:text-zinc-200"
                  }`}
                >
                  {sc.title.split("&")[0].trim()}
                </button>
              );
            })}
          </div>
        </div>
      </header>

      {/* Error Banner */}
      {bannerError && (
        <div className="max-w-[1440px] w-full mx-auto px-4 sm:px-6 pt-4">
          <div className="rounded-lg border border-red-500/40 bg-red-500/10 px-4 py-2.5 text-xs font-mono text-red-200 flex items-center justify-between gap-3">
            <span className="flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-red-400 shrink-0" />
              {bannerError}
            </span>
            <button
              type="button"
              onClick={() => setBannerError(null)}
              className="text-red-300 hover:text-white underline"
            >
              Dismiss
            </button>
          </div>
        </div>
      )}

      {/* Main Content */}
      <main className="flex-1 max-w-[1440px] w-full mx-auto px-4 sm:px-6 py-5 space-y-5">
        {/* Top Metrics Strip */}
        <section className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="panel-surface rounded-lg p-3.5">
            <div className="text-[10px] font-mono uppercase tracking-wider text-zinc-500">
              Active Workspace
            </div>
            <div className="mt-1 text-sm font-semibold text-white truncate" title={repoLabel}>
              {repoLabel}
            </div>
            <div className="mt-1 text-[11px] font-mono text-cyan-400">
              {graph?.metrics.totalFiles ?? files.length} modules indexed
            </div>
          </div>

          <div className="panel-surface rounded-lg p-3.5">
            <div className="text-[10px] font-mono uppercase tracking-wider text-zinc-500">
              AST Complexity / LOC
            </div>
            <div className="mt-1 text-xl font-bold font-mono text-white">
              {graph?.metrics.avgComplexity ?? "—"}{" "}
              <span className="text-xs font-normal text-zinc-400">
                avg / {graph?.metrics.totalLoc ?? 0} LOC
              </span>
            </div>
            <div className="mt-1 text-[11px] font-mono text-zinc-400">
              Max blast radius: {graph?.metrics.maxBlastRadius ?? 0} callers
            </div>
          </div>

          <div className="panel-surface rounded-lg p-3.5">
            <div className="text-[10px] font-mono uppercase tracking-wider text-zinc-500">
              Static Security & Race Hits
            </div>
            <div className="mt-1 text-xl font-bold font-mono text-orange-400">
              {graph?.findings.length ?? 0}{" "}
              <span className="text-xs font-normal text-zinc-400">
                ({graph?.metrics.criticalFindings ?? 0} high/crit)
              </span>
            </div>
            <div className="mt-1 text-[11px] font-mono text-zinc-400">
              Cycles detected: {graph?.circularDependencies.length ?? 0}
            </div>
          </div>

          <div className="panel-surface rounded-lg p-3.5">
            <div className="text-[10px] font-mono uppercase tracking-wider text-zinc-500">
              Verification Gate
            </div>
            <div className="mt-1 text-sm font-bold font-mono">
              {verifyComparison ? (
                verifyComparison.patched.passed ? (
                  <span className="text-emerald-400 flex items-center gap-1.5">
                    <CheckCircle2 className="w-4 h-4" />
                    RED ({verifyComparison.baseline.failedTests} fail) → GREEN (
                    {verifyComparison.patched.passedTests}/{verifyComparison.patched.totalTests} pass)
                  </span>
                ) : (
                  <span className="text-red-400">Patch Verification Failed</span>
                )
              ) : (
                <span className="text-zinc-300">Ready to Execute Sandbox</span>
              )}
            </div>
            <div className="mt-1 text-[11px] font-mono text-zinc-500">
              Isolated Node VM (1.5s guard)
            </div>
          </div>
        </section>

        {/* TAB 0: REPOSAGE LIFECYCLE PIPELINE */}
        {activeTab === "lifecycle" && (
          <RepoSagePipeline
            initialRun={initialRepoSageRun}
            initialGateG1={initialGateG1}
            workspaceFiles={files}
            workspaceRepo={repoLabel}
            providerConfig={providerConfig}
            onDecisionRecorded={() => setMemoryRefreshSignal((n) => n + 1)}
          />
        )}

        {/* TAB 1: AUTONOMOUS DEBUGGER */}
        {activeTab === "debugger" && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            {/* Left 5 cols: Stack Trace + Source Workspace */}
            <div className="lg:col-span-5 space-y-4">
              <div className="panel-surface rounded-xl p-4 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Terminal className="w-4 h-4 text-orange-400" />
                    <h2 className="text-sm font-semibold tracking-tight text-white">
                      Failure Signal & Stack Trace
                    </h2>
                  </div>
                  <button
                    type="button"
                    onClick={() => runDebugAgent(files, errorLog, activeScenarioTitle)}
                    disabled={isDebugging}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-mono font-semibold bg-orange-500 hover:bg-orange-400 text-black active:scale-[0.97] transition disabled:opacity-50"
                  >
                    {isDebugging ? (
                      <>
                        <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                        Diagnosing...
                      </>
                    ) : (
                      <>
                        <Sparkles className="w-3.5 h-3.5" />
                        Run Debug Agent
                      </>
                    )}
                  </button>
                </div>

                <textarea
                  value={errorLog}
                  onChange={(e) => setErrorLog(e.target.value)}
                  rows={5}
                  aria-label="Stack trace or error log"
                  className="w-full p-3 rounded-lg inset-surface font-mono text-xs text-red-200 focus:outline-none focus:border-orange-500/60 resize-y"
                />
              </div>

              <div className="panel-surface rounded-xl p-4 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <FileCode2 className="w-4 h-4 text-cyan-400" />
                    <h2 className="text-sm font-semibold tracking-tight text-white">
                      Workspace Modules ({files.length})
                    </h2>
                  </div>
                  <button
                    type="button"
                    onClick={() => analyzeWorkspaceGraph(files)}
                    disabled={isAnalyzingGraph}
                    className="text-[11px] font-mono text-cyan-400 hover:text-cyan-300"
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
                        onClick={() => setActiveFilePath(f.path)}
                        className={`px-2.5 py-1 rounded text-[11px] font-mono border transition flex items-center gap-1.5 ${
                          isActive
                            ? "bg-white/10 text-white border-white/25"
                            : "bg-white/[0.02] text-zinc-400 border-white/[0.07] hover:text-zinc-200"
                        }`}
                      >
                        {isSuspect && <span className="w-1.5 h-1.5 rounded-full bg-orange-500" />}
                        {f.path.split("/").pop()}
                      </button>
                    );
                  })}
                </div>

                {activeFile && (
                  <div className="space-y-1.5">
                    <div className="text-[11px] font-mono text-zinc-500 flex items-center justify-between">
                      <span>{activeFile.path}</span>
                      <span>Editable Source</span>
                    </div>
                    <textarea
                      value={activeFile.content}
                      onChange={(e) => {
                        const updated = e.target.value;
                        setFiles((prev) =>
                          prev.map((item) =>
                            item.path === activeFile.path ? { ...item, content: updated } : item
                          )
                        );
                      }}
                      rows={13}
                      aria-label={`Source code for ${activeFile.path}`}
                      className="w-full p-3 rounded-lg inset-surface font-mono text-xs text-zinc-200 focus:outline-none focus:border-cyan-400/50 leading-relaxed"
                    />
                  </div>
                )}
              </div>
            </div>

            {/* Right 7 cols: Agent Pipeline, Root Cause, Diff & Verification */}
            <div className="lg:col-span-7 space-y-4">
              {/* 4-Stage Pipeline Timeline */}
              <div className="panel-surface rounded-xl p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <h2 className="text-sm font-semibold tracking-tight text-white">
                    Autonomous 4-Stage Execution Trace
                  </h2>
                  {debugResult && (
                    <span className="text-[11px] font-mono text-zinc-400">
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
                          <li key={idx} className="text-[11px] font-mono text-zinc-500 flex items-start gap-1">
                            <ChevronRight className="w-3 h-3 text-zinc-600 shrink-0 mt-0.5" />
                            <span className="break-all">{d}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  ))}
                </div>
              </div>

              {/* Root Cause Card */}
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
                        <span className="text-[11px] font-mono text-zinc-400">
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
                      <div className="text-[10px] font-mono uppercase text-zinc-500">Confidence</div>
                      <div className="text-lg font-bold font-mono text-cyan-400">
                        {debugResult.rootCause.confidence}%
                      </div>
                    </div>
                  </div>

                  {/* Blast radius chips */}
                  <div className="flex flex-wrap items-center gap-1.5 pt-1 border-t border-white/[0.06]">
                    <span className="text-[11px] font-mono text-zinc-500">Blast Radius:</span>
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

                  {/* Subtabs: Unified Diff / Generated Test / RED->GREEN Verification */}
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-white/[0.08]">
                    <div className="flex items-center gap-1">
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
                          onClick={() => setOutputSubTab(t.id)}
                          className={`px-3 py-1.5 rounded-md text-xs font-mono transition ${
                            outputSubTab === t.id
                              ? "bg-white/10 text-white border border-white/20"
                              : "text-zinc-400 hover:text-zinc-200"
                          }`}
                        >
                          {t.label}
                        </button>
                      ))}
                    </div>

                    <button
                      type="button"
                      onClick={handleRunVerificationGate}
                      disabled={isVerifying}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-mono font-semibold bg-emerald-500 hover:bg-emerald-400 text-black active:scale-[0.97] transition disabled:opacity-50"
                    >
                      <Play className="w-3.5 h-3.5" />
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
                          <p className="text-xs font-mono text-zinc-400">
                            Click &ldquo;Run Verification Gate&rdquo; to execute{" "}
                            <span className="text-cyan-300">{debugResult.generatedTest.filename}</span>{" "}
                            in an isolated Node VM against both the unpatched baseline and synthesized patch.
                          </p>
                        </div>
                      ) : (
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                          {/* Baseline (RED) */}
                          <div className="inset-surface rounded-lg p-3 border border-red-500/30 space-y-2">
                            <div className="flex items-center justify-between">
                              <span className="text-xs font-mono font-semibold text-red-400 flex items-center gap-1.5">
                                <XCircle className="w-4 h-4" />
                                BASELINE (UNPATCHED)
                              </span>
                              <span className="text-[11px] font-mono text-zinc-400">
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
                                  {l.error && <div className="text-red-400/80 mt-0.5 break-all">{l.error}</div>}
                                </div>
                              ))}
                            </div>
                          </div>

                          {/* Patched (GREEN) */}
                          <div className="inset-surface rounded-lg p-3 border border-emerald-500/35 space-y-2">
                            <div className="flex items-center justify-between">
                              <span className="text-xs font-mono font-semibold text-emerald-400 flex items-center gap-1.5">
                                <CheckCircle2 className="w-4 h-4" />
                                PATCHED (VERIFIED)
                              </span>
                              <span className="text-[11px] font-mono text-zinc-400">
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
                                  {l.error && <div className="text-red-400/80 mt-0.5 break-all">{l.error}</div>}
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
        )}

        {/* TAB 2: AST GRAPH & SECURITY AUDIT */}
        {activeTab === "graph" && graph && (
          <div className="space-y-5">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
              <div className="lg:col-span-8 panel-surface rounded-xl p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <div>
                    <h2 className="text-sm font-semibold text-white">
                      Interactive Module Dependency & Blast-Radius Map
                    </h2>
                    <p className="text-xs text-zinc-400">
                      Click any node to compute transitive upstream blast radius and inspect AST complexity.
                    </p>
                  </div>
                </div>
                <DependencyGraph
                  graph={graph}
                  selectedNodeId={selectedNodeId}
                  blastRadiusIds={selectedBlastRadius}
                  onSelectNode={setSelectedNodeId}
                />
              </div>

              <div className="lg:col-span-4 panel-surface rounded-xl p-4 space-y-4">
                <h2 className="text-sm font-semibold text-white">Node Telemetry Inspector</h2>
                {selectedNode ? (
                  <div className="space-y-3">
                    <div className="inset-surface rounded-lg p-3 space-y-1">
                      <div className="text-xs font-mono text-cyan-300 break-all">{selectedNode.id}</div>
                      <div className="text-[11px] font-mono text-zinc-400">
                        {selectedNode.language} • {selectedNode.loc} LOC • Complexity {selectedNode.complexity}
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-2 text-xs font-mono">
                      <div className="inset-surface rounded p-2.5">
                        <div className="text-[10px] text-zinc-500">RISK SCORE</div>
                        <div className="text-base font-bold text-orange-400">
                          {selectedNode.riskScore}/100
                        </div>
                      </div>
                      <div className="inset-surface rounded p-2.5">
                        <div className="text-[10px] text-zinc-500">BLAST RADIUS</div>
                        <div className="text-base font-bold text-white">
                          {selectedBlastRadius.length} callers
                        </div>
                      </div>
                    </div>

                    <div>
                      <div className="text-[11px] font-mono text-zinc-500 mb-1">
                        EXPORTED SYMBOLS ({selectedNode.exports.length})
                      </div>
                      <div className="flex flex-wrap gap-1">
                        {selectedNode.exports.length > 0 ? (
                          selectedNode.exports.map((sym) => (
                            <span
                              key={sym}
                              className="px-2 py-0.5 rounded text-[11px] font-mono bg-white/[0.05] text-zinc-200 border border-white/10"
                            >
                              {sym}
                            </span>
                          ))
                        ) : (
                          <span className="text-xs font-mono text-zinc-500">No named exports</span>
                        )}
                      </div>
                    </div>

                    <div>
                      <div className="text-[11px] font-mono text-zinc-500 mb-1">
                        UPSTREAM IMPACTED MODULES
                      </div>
                      <div className="space-y-1">
                        {selectedBlastRadius.length > 0 ? (
                          selectedBlastRadius.map((id) => (
                            <button
                              key={id}
                              type="button"
                              onClick={() => setSelectedNodeId(id)}
                              className="w-full text-left px-2.5 py-1 rounded text-[11px] font-mono bg-orange-500/10 text-orange-300 border border-orange-500/25 hover:bg-orange-500/20"
                            >
                              {id}
                            </button>
                          ))
                        ) : (
                          <div className="text-xs font-mono text-zinc-500">None (entry/leaf node)</div>
                        )}
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="text-xs font-mono text-zinc-500">Select a node in the graph.</div>
                )}
              </div>
            </div>

            {/* Security & Reliability Findings Table */}
            <div className="panel-surface rounded-xl p-4 space-y-3">
              <div className="flex items-center gap-2">
                <ShieldAlert className="w-4 h-4 text-orange-400" />
                <h2 className="text-sm font-semibold text-white">
                  Static Security & Reliability Findings ({graph.findings.length})
                </h2>
              </div>

              {graph.findings.length === 0 ? (
                <div className="inset-surface rounded-lg p-4 text-xs font-mono text-emerald-400">
                  Zero static security or reliability rule violations detected across indexed files.
                </div>
              ) : (
                <div className="space-y-2">
                  {graph.findings.map((finding) => (
                    <div
                      key={finding.id}
                      className="inset-surface rounded-lg p-3 flex flex-col md:flex-row md:items-center justify-between gap-3"
                    >
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span
                            className={`px-2 py-0.5 rounded text-[10px] font-mono uppercase ${
                              finding.severity === "critical" || finding.severity === "high"
                                ? "bg-red-500/15 text-red-300 border border-red-500/30"
                                : "bg-orange-500/15 text-orange-300 border border-orange-500/30"
                            }`}
                          >
                            {finding.severity}
                          </span>
                          <span className="text-xs font-mono text-cyan-300">
                            {finding.ruleId}
                          </span>
                          <span className="text-xs font-semibold text-white">{finding.title}</span>
                          <span className="text-[11px] font-mono text-zinc-400">
                            {finding.file}:{finding.line}
                          </span>
                        </div>
                        <p className="text-xs text-zinc-400">{finding.description}</p>
                        <p className="text-[11px] font-mono text-emerald-300/90">
                          Fix: {finding.remediation}
                        </p>
                      </div>
                      <code className="text-[11px] font-mono bg-black/40 px-2.5 py-1.5 rounded text-zinc-300 max-w-md overflow-x-auto whitespace-nowrap">
                        {finding.snippet}
                      </code>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <KnowledgeCorePanel
              files={files}
              repoLabel={repoLabel}
              refreshSignal={memoryRefreshSignal}
              mode="memory"
            />

            {/* Virtual TypeScript Compiler Diagnostics */}
            <div className="panel-surface rounded-xl p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Terminal className="w-4 h-4 text-cyan-400" />
                  <h2 className="text-sm font-semibold text-white">
                    In-Memory TypeScript Compiler Diagnostics ({graph.compilerDiagnostics?.length ?? 0})
                  </h2>
                </div>
                <span className="text-[11px] font-mono text-zinc-500">
                  ts.createProgram --strict
                </span>
              </div>
              {!graph.compilerDiagnostics || graph.compilerDiagnostics.length === 0 ? (
                <div className="inset-surface rounded-lg p-3.5 text-xs font-mono text-emerald-400">
                  0 TypeScript syntactic/semantic compiler errors detected across virtual program.
                </div>
              ) : (
                <div className="space-y-1.5">
                  {graph.compilerDiagnostics.slice(0, 12).map((d, idx) => (
                    <div
                      key={`${d.file}-${d.line}-${d.code}-${idx}`}
                      className="inset-surface rounded-lg px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-xs font-mono"
                    >
                      <span className="text-red-300">
                        TS{d.code} ({d.file}:{d.line}:{d.column})
                      </span>
                      <span className="text-zinc-300 flex-1 min-w-[200px]">{d.message}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Live GitHub Issues & Open PRs Triage Strip */}
            {(githubIssues.length > 0 || githubPrs.length > 0) && (
              <div className="panel-surface rounded-xl p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <GitBranch className="w-4 h-4 text-orange-400" />
                    <h2 className="text-sm font-semibold text-white">
                      Live GitHub Issues &amp; Open PRs ({activeGithubSlug})
                    </h2>
                  </div>
                  <span className="text-[11px] font-mono text-zinc-400">
                    1-Click Autonomous Triage or PR Diff Audit
                  </span>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {githubIssues.map((issue) => (
                    <div
                      key={`issue-${issue.number}`}
                      className="inset-surface rounded-lg p-3 flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-white truncate">
                          #{issue.number} {issue.title}
                        </div>
                        <div className="text-[11px] font-mono text-zinc-400">
                          Issue by @{issue.author}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleTriageGitHubIssue(issue)}
                        className="px-2.5 py-1 rounded text-[11px] font-mono font-semibold bg-orange-500/15 text-orange-300 border border-orange-500/35 hover:bg-orange-500/25 shrink-0"
                      >
                        Triage Issue
                      </button>
                    </div>
                  ))}
                  {githubPrs.map((pr) => (
                    <div
                      key={`pr-${pr.number}`}
                      className="inset-surface rounded-lg p-3 flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-white truncate">
                          PR #{pr.number} {pr.title}
                        </div>
                        <div className="text-[11px] font-mono text-zinc-400">
                          {pr.headRef} → {pr.baseRef}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleAuditGitHubPR(pr)}
                        className="px-2.5 py-1 rounded text-[11px] font-mono font-semibold bg-cyan-500/15 text-cyan-300 border border-cyan-500/35 hover:bg-cyan-500/25 shrink-0"
                      >
                        Audit PR Diff
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {/* TAB 3: PR DIFF REVIEWER */}
        {activeTab === "pr-review" && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            <div className="lg:col-span-6 panel-surface rounded-xl p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <GitPullRequest className="w-4 h-4 text-cyan-400" />
                  <h2 className="text-sm font-semibold text-white">Unified Git Diff Input</h2>
                </div>
                <button
                  type="button"
                  onClick={handleRunPrReview}
                  disabled={isReviewingPr}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-mono font-semibold bg-orange-500 hover:bg-orange-400 text-black active:scale-[0.97] transition disabled:opacity-50"
                >
                  {isReviewingPr ? "Auditing Diff..." : "Audit PR Diff"}
                </button>
              </div>
              <textarea
                value={diffInput}
                onChange={(e) => setDiffInput(e.target.value)}
                rows={18}
                aria-label="Unified git diff input"
                className="w-full p-3 rounded-lg inset-surface font-mono text-xs text-zinc-200 focus:outline-none focus:border-cyan-400/50 leading-relaxed"
              />
            </div>

            <div className="lg:col-span-6 panel-surface rounded-xl p-4 space-y-4">
              <h2 className="text-sm font-semibold text-white">Automated PR Verdict & Audit</h2>
              {!prReview ? (
                <div className="inset-surface rounded-lg p-6 text-center space-y-3">
                  <p className="text-xs font-mono text-zinc-400">
                    Paste any unified `git diff` on the left (preloaded with a sample vulnerable PR) and click{" "}
                    <span className="text-orange-400">Audit PR Diff</span> to run security, type-safety, and architecture checks.
                  </p>
                  <button
                    type="button"
                    onClick={handleRunPrReview}
                    className="px-3 py-1.5 rounded-md text-xs font-mono bg-white/10 hover:bg-white/15 text-white border border-white/15"
                  >
                    Run Audit Now
                  </button>
                </div>
              ) : (
                <div className="space-y-4">
                  <div className="inset-surface rounded-lg p-3.5 flex items-center justify-between gap-3">
                    <div>
                      <div className="text-[10px] font-mono uppercase text-zinc-500">Verdict</div>
                      <div
                        className={`text-base font-bold font-mono uppercase ${
                          prReview.verdict === "approve"
                            ? "text-emerald-400"
                            : prReview.verdict === "request-changes"
                              ? "text-red-400"
                              : "text-orange-400"
                        }`}
                      >
                        {prReview.verdict}
                      </div>
                      <div className="text-xs text-zinc-300 mt-1">{prReview.summary}</div>
                    </div>
                    <div className="text-right shrink-0">
                      <div className="text-[10px] font-mono text-zinc-500">QUALITY SCORE</div>
                      <div className="text-2xl font-bold font-mono text-cyan-400">
                        {prReview.overallScore}
                      </div>
                    </div>
                  </div>

                  <div className="space-y-2">
                    {prReview.findings.map((f) => (
                      <div
                        key={f.id}
                        className="inset-surface rounded-lg p-3 border-l-2 border-l-red-400 space-y-1"
                      >
                        <div className="flex items-center justify-between text-xs font-mono">
                          <span className="text-red-300 font-semibold">
                            [{f.severity.toUpperCase()}] {f.title}
                          </span>
                          <span className="text-zinc-500">
                            {f.file}:{f.line}
                          </span>
                        </div>
                        <p className="text-xs text-zinc-300">{f.explanation}</p>
                        <p className="text-[11px] font-mono text-emerald-300">
                          Suggestion: {f.suggestion}
                        </p>
                      </div>
                    ))}
                  </div>

                  <div className="inset-surface rounded-lg p-3 space-y-1.5">
                    <div className="text-[11px] font-mono uppercase text-zinc-400">
                      Recommended Verification Tests
                    </div>
                    {prReview.suggestedTests.map((t, idx) => (
                      <div key={idx} className="text-xs font-mono text-cyan-300">
                        • {t}
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

        {/* TAB 5: GOVERNANCE, CONTRACTS & COSTS */}
        {activeTab === "governance" && (
          <KnowledgeCorePanel
            files={files}
            repoLabel={repoLabel}
            refreshSignal={memoryRefreshSignal}
            mode="governance"
          />
        )}

        {/* TAB 6: EMPIRICAL BENCHMARK LAB */}
        {activeTab === "benchmarks" && <BenchmarkLabPanel />}
      </main>
    </div>
  );
}
