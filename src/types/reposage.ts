import { z } from "zod";
import type {
  CodebaseGraph,
  CodeFile,
  PRReviewResult,
  ProviderConfig,
  SecurityFinding,
  VerificationRunResult,
} from "@/types/codepulse";

export type RepoSageState =
  | "INTAKE"
  | "TRIAGE"
  | "PLAN_APPROVAL"
  | "IMPLEMENT"
  | "TEST"
  | "REVIEW"
  | "MERGE_APPROVAL"
  | "RELEASE"
  | "DONE"
  | "ESCALATED";

export type AgentModuleId =
  | "M1_INTELLIGENCE"
  | "M2_PLANNER"
  | "M3_TESTER"
  | "M4_REVIEWER"
  | "M5_DEBUGGER"
  | "M6_DOCS";

export interface AgentContract {
  agent: string;
  moduleId: AgentModuleId;
  version: string;
  role: string;
  inputs: Record<string, string>;
  outputs: Record<string, string>;
  tools: string[];
  stop_conditions: {
    max_llm_calls: number;
    max_wall_minutes: number;
    token_budget: number;
    escalate_to: "human_gate";
  };
  policy: Record<string, string | boolean>;
}

export interface SemanticChunkHit {
  id: string;
  file: string;
  symbol: string;
  startLine: number;
  endLine: number;
  score: number;
  snippet: string;
}

export interface DecisionMemoryRecord {
  id: string;
  createdAt: string;
  repo: string;
  issueTitle: string;
  category: string;
  gate: "G1" | "G2";
  decision: "approved" | "rejected" | "amended";
  reason: string;
  rootCauseSummary: string;
  resolutionSummary: string;
  filesTouched: string[];
  outcome: "merged" | "rejected" | "incident_resolved";
  tags: string[];
}

export interface TriageReportV1 {
  schema: "TriageReportV1";
  duplicateOfDecisionId: string | null;
  similarityScore: number;
  stackFramesMatched: string[];
  primarySuspectFile: string;
  blastRadiusFiles: string[];
  severity: "critical" | "high" | "medium" | "low";
  triageSummary: string;
}

export interface PlanV1 {
  schema: "PlanV1";
  rootCauseTitle: string;
  rootCauseSummary: string;
  targetFiles: string[];
  steps: string[];
  testPlan: string[];
  riskLevel: "low" | "medium" | "high";
  citedDecisionIds: string[];
  citedDecisionsSummary: string[];
  estimatedTokens: number;
  estimatedCostUsd: number;
}

export interface PatchV1 {
  schema: "PatchV1";
  providerUsed: "built-in-ast-engine" | "gemini" | "openai";
  primaryFile: string;
  lineRange: [number, number];
  unifiedDiff: string;
  originalContent: string;
  patchedContent: string;
  confidence: number;
}

export interface QuarantinedFlakyTest {
  testName: string;
  runs: number;
  passCount: number;
  failCount: number;
  reason: string;
}

export interface TestReportV1 {
  schema: "TestReportV1";
  generatedTestFilename: string;
  generatedTestCode: string;
  baselineRed: VerificationRunResult;
  patchedGreen: VerificationRunResult;
  coverageDeltaPct: number;
  flakyDetector: {
    runsPerTest: number;
    quarantined: QuarantinedFlakyTest[];
    deterministicPassed: number;
    status: "clean" | "quarantined" | "failed";
  };
}

export interface GradedReviewFinding {
  id: string;
  grade: "blocker" | "should-fix" | "nit";
  category: "security" | "correctness" | "performance" | "architecture" | "testing";
  file: string;
  line: number;
  title: string;
  explanation: string;
  evidenceCited: string;
  suggestion: string;
}

export interface ReviewReportV1 {
  schema: "ReviewReportV1";
  verdict: "approve" | "request-changes" | "comment";
  overallScore: number;
  planConsistency: boolean;
  summary: string;
  findings: GradedReviewFinding[];
  rawReview?: PRReviewResult;
}

export interface ReleaseNotesV1 {
  schema: "ReleaseNotesV1";
  versionTag: string;
  changelogEntry: string;
  affectedDocsUpdate: string[];
  provenance: {
    planId: string;
    patchFile: string;
    gateG1DecisionId: string;
    gateG2DecisionId: string;
    licenseDetected: string;
  };
}

export interface GateBundle {
  id: string;
  runId: string;
  gateType: "G1" | "G2";
  status: "pending" | "approved" | "rejected" | "amended";
  title: string;
  summary: string;
  checklist: Array<{ label: string; passed: boolean; detail: string }>;
  planArtifact?: PlanV1;
  triageArtifact?: TriageReportV1;
  mergeEvidence?: {
    patch: PatchV1;
    testReport: TestReportV1;
    reviewReport: ReviewReportV1;
    totalTokensUsed: number;
    totalCostUsd: number;
  };
  createdAt: string;
  decidedAt?: string;
  decisionReason?: string;
  decidedBy?: string;
}

export interface TraceEvent {
  seq: number;
  timestamp: string;
  state: RepoSageState;
  nextState: RepoSageState;
  agentId: AgentModuleId | "ORCHESTRATOR" | "HUMAN_GATE";
  action: string;
  toolUsed?: string;
  allowlistVerified: boolean;
  inputSummary: string;
  outputSummary: string;
  tokensUsed: number;
  costUsd: number;
  durationMs: number;
  status: "ok" | "blocked" | "escalated" | "gate_pause";
}

export interface RepoSageRun {
  id: string;
  repo: string;
  issueTitle: string;
  issueDescription: string;
  errorLog: string;
  scenarioId?: string;
  state: RepoSageState;
  loopCounters: {
    implementTestRetries: number;
    reviewRecycleCount: number;
  };
  budget: {
    maxTokens: number;
    usedTokens: number;
    maxWallMs: number;
    startedAtMs: number;
    totalCostUsd: number;
    llmCallsUsed: number;
  };
  files: CodeFile[];
  graph?: CodebaseGraph;
  findings?: SecurityFinding[];
  artifacts: {
    triage?: TriageReportV1;
    plan?: PlanV1;
    patch?: PatchV1;
    testReport?: TestReportV1;
    reviewReport?: ReviewReportV1;
    releaseNotes?: ReleaseNotesV1;
  };
  gateIds: {
    g1?: string;
    g2?: string;
  };
  trace: TraceEvent[];
  escalationReason?: string;
  createdAt: string;
  updatedAt: string;
}

export const CreateTaskRequestSchema = z.object({
  repo: z.string().min(1).max(200).default("demo/payment-gateway"),
  issueTitle: z.string().min(3).max(200),
  issueDescription: z.string().max(4000).default(""),
  errorLog: z.string().min(5).max(30_000),
  scenarioId: z.string().max(100).optional(),
  files: z.array(
    z.object({
      path: z.string().min(1).max(300),
      content: z.string().max(150_000),
      language: z.enum(["typescript", "javascript", "python", "json", "other"]).optional(),
    })
  ).min(1).max(100),
  maxTokens: z.number().int().min(1_000).max(500_000).default(150_000),
  maxWallMinutes: z.number().min(1).max(120).default(25),
  providerConfig: z
    .object({
      provider: z.enum(["auto", "gemini", "openai"]).default("auto"),
      apiKey: z.string().max(300).optional(),
      model: z.string().max(100).optional(),
    })
    .optional(),
});

export type CreateTaskInput = z.infer<typeof CreateTaskRequestSchema> & {
  providerConfig?: ProviderConfig;
};

export const GateDecisionRequestSchema = z.object({
  decision: z.enum(["approve", "reject", "amend"]),
  reason: z.string().min(2).max(1000),
  actor: z.string().min(1).max(120).default("lead-engineer"),
  amendedMaxTokens: z.number().int().min(1_000).max(500_000).optional(),
  amendedSteps: z.array(z.string().min(1).max(400)).optional(),
});
