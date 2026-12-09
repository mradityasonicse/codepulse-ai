"use client";

import React, { useCallback, useMemo, useState } from "react";
import { AlertTriangle } from "lucide-react";
import { BenchmarkLabPanel } from "@/components/BenchmarkLabPanel";
import { DebuggerPanel, type OutputSubTab } from "@/components/DebuggerPanel";
import { KnowledgeCorePanel } from "@/components/KnowledgeCorePanel";
import { KnowledgeGraphPanel } from "@/components/KnowledgeGraphPanel";
import { PrReviewPanel } from "@/components/PrReviewPanel";
import { RepoSagePipeline } from "@/components/RepoSagePipeline";
import { StudioHeader, type WorkspaceTab } from "@/components/StudioHeader";
import { StudioMetricsStrip } from "@/components/StudioMetricsStrip";
import { computeBlastRadius } from "@/lib/analyzer/ast-graph";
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

/** Main client studio orchestrating all 6 RepoSage / CodePulse AI workspaces. */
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
  const [activeFilePath, setActiveFilePath] = useState<string>(
    initialScenario.files[2]?.path ?? initialScenario.files[0].path
  );
  const [errorLog, setErrorLog] = useState<string>(initialScenario.errorLog);
  const [diffInput, setDiffInput] = useState<string>(initialScenario.sampleDiff);

  const [githubInput, setGithubInput] = useState<string>("");
  const [repoLabel, setRepoLabel] = useState<string>("demo/payment-gateway");
  const [isLoadingRepo, setIsLoadingRepo] = useState<boolean>(false);
  const [githubIssues, setGithubIssues] = useState<GitHubIssueSummary[]>([]);
  const [githubPrs, setGithubPrs] = useState<GitHubPRSummary[]>([]);
  const [activeGithubSlug, setActiveGithubSlug] = useState<string | null>(null);

  const [showKeyDrawer, setShowKeyDrawer] = useState<boolean>(false);
  const [providerConfig, setProviderConfig] = useState<ProviderConfig>({
    provider: "auto",
    apiKey: "",
    model: "",
  });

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
  const [liveStatus, setLiveStatus] = useState<string>("");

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
      setLiveStatus(`AST dependency graph updated for ${targetFiles.length} modules.`);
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
        setLiveStatus(`Debug agent localized issue in ${result.rootCause.primaryFile}.`);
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
      const slug = data.slug ?? (data.owner ? `${data.owner}/${data.repo}` : String(data.repo));
      setFiles(loadedFiles);
      setActiveFilePath(loadedFiles[0]?.path ?? "");
      setRepoLabel(`${slug} (${data.defaultBranch})`);
      setActiveGithubSlug(slug);
      setGraph(data.graph as CodebaseGraph);
      const topHotspot = data.graph?.hotspots?.[0] ?? loadedFiles[0]?.path ?? null;
      setSelectedNodeId(topHotspot);
      setErrorLog(
        `Audit hotspot ${topHotspot ?? loadedFiles[0]?.path}: inspect high-complexity paths and security findings.`
      );
      setActiveTab("graph");
      setLiveStatus(`Loaded GitHub repository ${slug} (${loadedFiles.length} modules).`);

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
      setLiveStatus(`Completed audit for PR #${pr.number}.`);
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
      const comparison = data as VerifyComparison;
      setVerifyComparison(comparison);
      setLiveStatus(
        comparison.patched.passed
          ? `Verification gate passed (${comparison.patched.passedTests}/${comparison.patched.totalTests}).`
          : "Verification gate failed."
      );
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
      const review = data as PRReviewResult;
      setPrReview(review);
      setLiveStatus(`PR review completed: ${review.verdict} (${review.overallScore}/100).`);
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

  const selectedBlastRadius = useMemo(
    () => (graph && selectedNodeId ? computeBlastRadius(graph, selectedNodeId) : []),
    [graph, selectedNodeId]
  );

  const activeScenarioTitle =
    DEMO_SCENARIOS.find((s) => s.id === selectedScenarioId)?.title ?? repoLabel;

  return (
    <div className="min-h-screen tech-grid-bg text-[#E6EDF3] flex flex-col">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:px-3 focus:py-2 focus:rounded-md focus:bg-orange-500 focus:text-black focus:font-mono focus:text-xs focus:font-semibold"
      >
        Skip to main content
      </a>

      <div aria-live="polite" className="sr-only">
        {liveStatus}
      </div>

      <StudioHeader
        activeTab={activeTab}
        onTabChange={setActiveTab}
        githubInput={githubInput}
        onGithubInputChange={setGithubInput}
        onLoadGitHubRepo={handleLoadGitHubRepo}
        isLoadingRepo={isLoadingRepo}
        showKeyDrawer={showKeyDrawer}
        onToggleKeyDrawer={() => setShowKeyDrawer((prev) => !prev)}
        providerConfig={providerConfig}
        onProviderConfigChange={setProviderConfig}
        selectedScenarioId={selectedScenarioId}
        repoLabel={repoLabel}
        onSelectScenario={handleSelectScenario}
      />

      {bannerError && (
        <div role="alert" className="max-w-[1440px] w-full mx-auto px-4 sm:px-6 pt-4">
          <div className="rounded-lg border border-red-500/40 bg-red-500/10 px-4 py-2.5 text-xs font-mono text-red-200 flex items-center justify-between gap-3">
            <span className="flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-red-400 shrink-0" aria-hidden="true" />
              {bannerError}
            </span>
            <button
              type="button"
              onClick={() => setBannerError(null)}
              className="text-red-200 hover:text-white underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-400 rounded px-1"
            >
              Dismiss
            </button>
          </div>
        </div>
      )}

      <main id="main-content" tabIndex={-1} className="flex-1 max-w-[1440px] w-full mx-auto px-4 sm:px-6 py-5 space-y-5 focus:outline-none">
        <StudioMetricsStrip
          repoLabel={repoLabel}
          filesCount={files.length}
          graph={graph}
          verifyComparison={verifyComparison}
        />

        <div id={`panel-${activeTab}`} role="tabpanel" aria-labelledby={`tab-${activeTab}`}>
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

          {activeTab === "debugger" && (
            <DebuggerPanel
              files={files}
              activeFile={activeFile}
              errorLog={errorLog}
              activeScenarioTitle={activeScenarioTitle}
              debugResult={debugResult}
              verifyComparison={verifyComparison}
              outputSubTab={outputSubTab}
              isDebugging={isDebugging}
              isAnalyzingGraph={isAnalyzingGraph}
              isVerifying={isVerifying}
              onErrorLogChange={setErrorLog}
              onSelectFile={setActiveFilePath}
              onUpdateFileContent={(path, updated) =>
                setFiles((prev) =>
                  prev.map((item) => (item.path === path ? { ...item, content: updated } : item))
                )
              }
              onRunDebug={() => void runDebugAgent(files, errorLog, activeScenarioTitle)}
              onReindexGraph={() => void analyzeWorkspaceGraph(files)}
              onSubTabChange={setOutputSubTab}
              onRunVerify={() => void handleRunVerificationGate()}
            />
          )}

          {activeTab === "graph" && graph && (
            <KnowledgeGraphPanel
              graph={graph}
              files={files}
              repoLabel={repoLabel}
              selectedNodeId={selectedNodeId}
              selectedNode={selectedNode}
              selectedBlastRadius={selectedBlastRadius}
              memoryRefreshSignal={memoryRefreshSignal}
              githubIssues={githubIssues}
              githubPrs={githubPrs}
              activeGithubSlug={activeGithubSlug}
              onSelectNode={setSelectedNodeId}
              onTriageIssue={handleTriageGitHubIssue}
              onAuditPR={(pr) => void handleAuditGitHubPR(pr)}
            />
          )}

          {activeTab === "pr-review" && (
            <PrReviewPanel
              diffInput={diffInput}
              prReview={prReview}
              isReviewingPr={isReviewingPr}
              onDiffChange={setDiffInput}
              onRunReview={() => void handleRunPrReview()}
            />
          )}

          {activeTab === "governance" && (
            <KnowledgeCorePanel
              files={files}
              repoLabel={repoLabel}
              refreshSignal={memoryRefreshSignal}
              mode="governance"
            />
          )}

          {activeTab === "benchmarks" && <BenchmarkLabPanel />}
        </div>
      </main>
    </div>
  );
}
