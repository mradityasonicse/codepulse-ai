import { randomUUID } from "node:crypto";
import { buildCodebaseGraph, computeBlastRadius } from "@/lib/analyzer/ast-graph";
import {
  inspectIndexStatus,
  searchDecisionMemory,
  semanticSearchCodebase,
} from "@/lib/reposage/knowledge-core";
import { estimateCostUsd, sanitizeContentAsData } from "@/lib/reposage/policies";
import {
  appendTrace,
  enforceTool,
  escalateIfOutOfBounds,
  executePostPlanStages,
  executeReleaseStage,
  isEscalated,
  nowIso,
} from "@/lib/reposage/stage-runners";
import { getRepoSageStore, persistRepoSageStore } from "@/lib/reposage/store";
import type { ProviderConfig } from "@/types/codepulse";
import type {
  CreateTaskInput,
  DecisionMemoryRecord,
  GateBundle,
  PlanV1,
  RepoSageRun,
  TriageReportV1,
} from "@/types/reposage";

/**
 * Starts a RepoSage lifecycle run:
 * INTAKE -> TRIAGE (M1 + M5) -> PLAN (M2) -> PLAN_APPROVAL (Gate G1 pause).
 */
export async function startRepoSageRun(
  input: CreateTaskInput & { providerConfig?: ProviderConfig }
): Promise<{ run: RepoSageRun; gateG1: GateBundle }> {
  const store = getRepoSageStore();
  const runId = `run_${randomUUID().slice(0, 8)}`;
  const g1Id = `gate_g1_${runId.slice(4)}`;

  const sanitizedTitle = sanitizeContentAsData(input.issueTitle);
  const sanitizedDesc = sanitizeContentAsData(input.issueDescription);
  const sanitizedLog = sanitizeContentAsData(input.errorLog);

  const run: RepoSageRun = {
    id: runId,
    repo: input.repo,
    issueTitle: sanitizedTitle.sanitized,
    issueDescription: sanitizedDesc.sanitized,
    errorLog: sanitizedLog.sanitized,
    scenarioId: input.scenarioId,
    state: "INTAKE",
    loopCounters: { implementTestRetries: 0, reviewRecycleCount: 0 },
    budget: {
      maxTokens: input.maxTokens,
      usedTokens: 0,
      maxWallMs: Math.round(input.maxWallMinutes * 60_000),
      startedAtMs: Date.now(),
      totalCostUsd: 0,
      llmCallsUsed: 0,
    },
    files: input.files,
    artifacts: {},
    gateIds: { g1: g1Id },
    trace: [],
    createdAt: nowIso(),
    updatedAt: nowIso(),
  };

  store.runs.set(runId, run);

  const intakeStart = performance.now();
  appendTrace(run, {
    state: "INTAKE",
    nextState: "TRIAGE",
    agentId: "ORCHESTRATOR",
    action: "Validated task schema & sanitized untrusted issue/repo content as data",
    allowlistVerified: true,
    inputSummary: `repo=${run.repo}, files=${run.files.length}, injectionsRedacted=${sanitizedTitle.flaggedInjections + sanitizedDesc.flaggedInjections + sanitizedLog.flaggedInjections}`,
    outputSummary: `Run ${run.id} initialized with tokenBudget=${run.budget.maxTokens}`,
    tokensUsed: 120,
    costUsd: estimateCostUsd(120),
    durationMs: Math.max(1, Math.round(performance.now() - intakeStart)),
    status: "ok",
  });
  run.state = "TRIAGE";

  if (enforceTool(run, "M1_INTELLIGENCE", "repo.parse_ast", "TRIAGE")) {
    const m1Start = performance.now();
    const graph = buildCodebaseGraph(run.files);
    const indexMeta = inspectIndexStatus(run.repo, run.files);
    const semanticHits = semanticSearchCodebase(run.files, `${run.issueTitle} ${run.errorLog}`, 4);
    run.graph = graph;
    run.findings = graph.findings;
    store.lastIndexMeta = {
      repo: indexMeta.repo,
      indexedAt: indexMeta.indexedAt,
      totalFiles: indexMeta.totalFiles,
      vectorChunks: indexMeta.vectorChunks,
      licenseDetected: indexMeta.licenseDetected,
    };

    appendTrace(run, {
      state: "TRIAGE",
      nextState: "TRIAGE",
      agentId: "M1_INTELLIGENCE",
      action: "Built AST symbol/call graph, semantic vector index, and license check",
      toolUsed: "repo.parse_ast",
      allowlistVerified: true,
      inputSummary: `${run.files.length} files`,
      outputSummary: `${graph.metrics.totalFiles} nodes, ${indexMeta.vectorChunks} semantic chunks, topHit=${semanticHits[0]?.file ?? "none"}`,
      tokensUsed: 420,
      costUsd: estimateCostUsd(420),
      durationMs: Math.max(2, Math.round(performance.now() - m1Start)),
      status: "ok",
    });
  }

  let triageArtifact: TriageReportV1 | undefined;
  if (!isEscalated(run) && enforceTool(run, "M5_DEBUGGER", "memory.search_decisions", "TRIAGE")) {
    const m5Start = performance.now();
    const memoryHits = searchDecisionMemory(
      store.decisions,
      `${run.issueTitle} ${run.issueDescription} ${run.errorLog}`,
      3
    );
    const matchedFrames = run.files
      .map((f) => {
        const name = f.path.split("/").pop() ?? f.path;
        const pIdx = run.errorLog.indexOf(f.path);
        const nIdx = run.errorLog.indexOf(name);
        const idx = pIdx !== -1 && nIdx !== -1 ? Math.min(pIdx, nIdx) : pIdx !== -1 ? pIdx : nIdx;
        return { path: f.path, idx };
      })
      .filter((entry) => entry.idx !== -1)
      .sort((a, b) => a.idx - b.idx)
      .map((entry) => entry.path);
    const primarySuspect =
      matchedFrames[0] ?? run.findings?.[0]?.file ?? run.graph?.hotspots[0] ?? run.files[0]?.path ?? "unknown";
    const blastRadius = run.graph ? computeBlastRadius(run.graph, primarySuspect) : [];
    const topMem = memoryHits[0];

    triageArtifact = {
      schema: "TriageReportV1",
      duplicateOfDecisionId: topMem && topMem.similarity >= 0.2 ? topMem.id : null,
      similarityScore: topMem ? topMem.similarity : 0,
      stackFramesMatched: matchedFrames,
      primarySuspectFile: primarySuspect,
      blastRadiusFiles: blastRadius,
      severity: run.findings?.[0]?.severity ?? "high",
      triageSummary: topMem
        ? `Matched ${matchedFrames.length} stack frames; similar past decision [${topMem.id}] (${Math.round(topMem.similarity * 100)}% similarity): ${topMem.issueTitle}`
        : `Localized primary suspect ${primarySuspect} across ${blastRadius.length} upstream callers.`,
    };
    run.artifacts.triage = triageArtifact;

    appendTrace(run, {
      state: "TRIAGE",
      nextState: "TRIAGE",
      agentId: "M5_DEBUGGER",
      action: "Performed stack-trace triage & Decision Memory incident lookup",
      toolUsed: "memory.search_decisions",
      allowlistVerified: true,
      inputSummary: run.issueTitle,
      outputSummary: triageArtifact.triageSummary,
      tokensUsed: 580,
      costUsd: estimateCostUsd(580),
      durationMs: Math.max(2, Math.round(performance.now() - m5Start)),
      status: "ok",
    });
  }

  let planArtifact: PlanV1 | undefined;
  if (!isEscalated(run) && enforceTool(run, "M2_PLANNER", "index.graph_query", "TRIAGE")) {
    const m2Start = performance.now();
    const memoryHits = searchDecisionMemory(
      store.decisions,
      `${run.issueTitle} ${run.issueDescription} ${run.errorLog}`,
      3
    );
    const primaryFile = triageArtifact?.primarySuspectFile ?? run.files[0]?.path ?? "src/index.ts";
    const targetFiles = Array.from(new Set([primaryFile, ...(triageArtifact?.blastRadiusFiles.slice(0, 2) ?? [])]));
    const citedDecisionsSummary = memoryHits.map((m) => `[${m.id}] (${m.gate} ${m.decision.toUpperCase()}): ${m.reason}`);

    const estimatedTokens = 4_800;
    planArtifact = {
      schema: "PlanV1",
      rootCauseTitle: `${run.issueTitle} localized in ${primaryFile}`,
      rootCauseSummary: memoryHits[0]
        ? `Root cause aligns with prior incident [${memoryHits[0].id}]: ${memoryHits[0].rootCauseSummary}`
        : `Defect localized to ${primaryFile} impacting ${triageArtifact?.blastRadiusFiles.length ?? 0} dependent modules.`,
      targetFiles,
      steps: [
        `Inspect ${primaryFile} AST symbols and guard the failing boundary condition.`,
        `Synthesize minimal surgical unified diff via M5 without breaking ${triageArtifact?.blastRadiusFiles.length ?? 0} upstream callers.`,
        `Execute M3 RED→GREEN regression suite in isolated node:vm sandbox + 3x flaky-test re-execution check.`,
        `Run M4 diff audit against PlanV1 and security rules before presenting Gate G2 merge bundle.`,
      ],
      testPlan: [
        `Reproduce failure on unpatched ${primaryFile} (RED baseline proof).`,
        `Verify patched ${primaryFile} passes regression assertions (GREEN proof).`,
        `Re-run suspect async tests 3x to quarantine non-deterministic flakiness.`,
      ],
      riskLevel: triageArtifact?.severity === "critical" ? "high" : "medium",
      citedDecisionIds: memoryHits.map((m) => m.id),
      citedDecisionsSummary,
      estimatedTokens,
      estimatedCostUsd: estimateCostUsd(estimatedTokens),
    };
    run.artifacts.plan = planArtifact;

    appendTrace(run, {
      state: "TRIAGE",
      nextState: "PLAN_APPROVAL",
      agentId: "M2_PLANNER",
      action: "Generated typed PlanV1 artifact citing Repo Graph & Decision Memory",
      toolUsed: "index.graph_query",
      allowlistVerified: true,
      inputSummary: `primary=${primaryFile}`,
      outputSummary: `PlanV1 ready (${planArtifact.steps.length} steps, ${planArtifact.citedDecisionIds.length} memory citations, est=$${planArtifact.estimatedCostUsd})`,
      tokensUsed: 760,
      costUsd: estimateCostUsd(760),
      durationMs: Math.max(2, Math.round(performance.now() - m2Start)),
      status: "gate_pause",
    });
  }

  run.state = isEscalated(run) ? "ESCALATED" : "PLAN_APPROVAL";
  escalateIfOutOfBounds(run);

  const gateG1: GateBundle = {
    id: g1Id,
    runId: run.id,
    gateType: "G1",
    status: isEscalated(run) ? "rejected" : "pending",
    title: `Gate G1 — Plan & Budget Approval (${run.issueTitle})`,
    summary: planArtifact?.rootCauseSummary ?? "Run escalated before Gate G1 due to policy/budget constraint.",
    checklist: [
      { label: "Primary suspect localized via AST & Stack Trace", passed: Boolean(triageArtifact?.primarySuspectFile), detail: triageArtifact?.primarySuspectFile ?? "N/A" },
      {
        label: "Decision Memory consulted (P3)",
        passed: (planArtifact?.citedDecisionIds.length ?? 0) > 0,
        detail: planArtifact?.citedDecisionIds.length ? `${planArtifact.citedDecisionIds.length} historical decision(s) cited` : "No prior similar incident found",
      },
      {
        label: "Run budget within limit (P4)",
        passed: run.budget.usedTokens <= run.budget.maxTokens,
        detail: `${run.budget.usedTokens} / ${run.budget.maxTokens} tokens ($${run.budget.totalCostUsd.toFixed(4)})`,
      },
    ],
    planArtifact,
    triageArtifact,
    createdAt: nowIso(),
  };

  store.gates.set(g1Id, gateG1);
  persistRepoSageStore();
  return { run, gateG1 };
}

/** Submits a human decision at Gate G1 or Gate G2, records it in Episodic Decision Memory, and advances state. */
export async function submitGateDecision(
  gateId: string,
  payload: {
    decision: "approve" | "reject" | "amend";
    reason: string;
    actor?: string;
    amendedMaxTokens?: number;
    amendedSteps?: string[];
    providerConfig?: ProviderConfig;
  }
): Promise<{
  run: RepoSageRun;
  gate: GateBundle;
  nextGate?: GateBundle;
  recordedDecision: DecisionMemoryRecord;
}> {
  const store = getRepoSageStore();
  const gate = store.gates.get(gateId);
  if (!gate) throw new Error(`Gate ${gateId} not found`);
  const run = store.runs.get(gate.runId);
  if (!run) throw new Error(`Run ${gate.runId} not found`);
  if (gate.status !== "pending") throw new Error(`Gate ${gateId} already decided (${gate.status})`);

  const mappedStatus =
    payload.decision === "approve" ? "approved" : payload.decision === "amend" ? "amended" : "rejected";

  gate.status = mappedStatus;
  gate.decidedAt = nowIso();
  gate.decisionReason = payload.reason;
  gate.decidedBy = payload.actor ?? "lead-engineer";

  if (payload.decision === "amend" && gate.gateType === "G1") {
    if (payload.amendedMaxTokens) run.budget.maxTokens = payload.amendedMaxTokens;
    if (payload.amendedSteps && payload.amendedSteps.length > 0 && run.artifacts.plan) {
      run.artifacts.plan.steps = payload.amendedSteps;
    }
  }

  const decisionRecord: DecisionMemoryRecord = {
    id: `dec_${randomUUID().slice(0, 8)}`,
    createdAt: nowIso(),
    repo: run.repo,
    issueTitle: run.issueTitle,
    category: run.artifacts.triage?.severity ?? "engineering",
    gate: gate.gateType,
    decision: mappedStatus,
    reason: payload.reason,
    rootCauseSummary: run.artifacts.plan?.rootCauseSummary ?? run.issueDescription,
    resolutionSummary:
      gate.gateType === "G2" && run.artifacts.patch
        ? `Patch on ${run.artifacts.patch.primaryFile} (${mappedStatus})`
        : `Plan ${mappedStatus} at ${gate.gateType}`,
    filesTouched: run.artifacts.plan?.targetFiles ?? [],
    outcome: mappedStatus === "rejected" ? "rejected" : gate.gateType === "G2" ? "merged" : "incident_resolved",
    tags: [run.repo, gate.gateType.toLowerCase(), ...run.issueTitle.toLowerCase().split(/\s+/).slice(0, 4)],
  };
  store.decisions.unshift(decisionRecord);

  if (mappedStatus === "rejected") {
    const prevState = run.state;
    run.state = "ESCALATED";
    run.escalationReason = `Human rejected ${gate.gateType}: ${payload.reason}`;
    appendTrace(run, {
      state: prevState,
      nextState: "ESCALATED",
      agentId: "HUMAN_GATE",
      action: `${gate.gateType} rejected by ${gate.decidedBy} (saved to Decision Memory)`,
      allowlistVerified: true,
      inputSummary: payload.reason,
      outputSummary: `DecisionRecord ${decisionRecord.id} persisted; run escalated`,
      tokensUsed: 0,
      costUsd: 0,
      durationMs: 1,
      status: "escalated",
    });
    persistRepoSageStore();
    return { run, gate, recordedDecision: decisionRecord };
  }

  if (gate.gateType === "G1") {
    appendTrace(run, {
      state: "PLAN_APPROVAL",
      nextState: "IMPLEMENT",
      agentId: "HUMAN_GATE",
      action: `Gate G1 ${mappedStatus} by ${gate.decidedBy}`,
      allowlistVerified: true,
      inputSummary: payload.reason,
      outputSummary: `Recorded ${decisionRecord.id}; resuming pipeline to IMPLEMENT`,
      tokensUsed: 0,
      costUsd: 0,
      durationMs: 1,
      status: "ok",
    });

    const post = await executePostPlanStages(run, payload.providerConfig);
    persistRepoSageStore();
    return { run: post.run, gate, nextGate: post.gateG2, recordedDecision: decisionRecord };
  }

  appendTrace(run, {
    state: "MERGE_APPROVAL",
    nextState: "RELEASE",
    agentId: "HUMAN_GATE",
    action: `Gate G2 ${mappedStatus} by ${gate.decidedBy}`,
    allowlistVerified: true,
    inputSummary: payload.reason,
    outputSummary: `Recorded ${decisionRecord.id}; advancing to M6 RELEASE`,
    tokensUsed: 0,
    costUsd: 0,
    durationMs: 1,
    status: "ok",
  });

  executeReleaseStage(run, decisionRecord.id);
  persistRepoSageStore();
  return { run, gate, recordedDecision: decisionRecord };
}
