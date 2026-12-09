import { z } from "zod";

export const CodeFileSchema = z.object({
  path: z.string().min(1).max(300),
  content: z.string().max(150_000),
  language: z.enum(["typescript", "javascript", "python", "json", "other"]).optional(),
});

export type CodeFile = z.infer<typeof CodeFileSchema>;

export interface SecurityFinding {
  id: string;
  ruleId: string;
  severity: "critical" | "high" | "medium" | "low";
  title: string;
  description: string;
  file: string;
  line: number;
  snippet: string;
  remediation: string;
}

export interface GraphNode {
  id: string;
  label: string;
  directory: string;
  language: string;
  loc: number;
  complexity: number;
  exports: string[];
  imports: string[];
  inDegree: number;
  outDegree: number;
  riskScore: number;
  findingsCount: number;
}

export interface GraphEdge {
  source: string;
  target: string;
  symbols: string[];
  isCircular: boolean;
}

export interface CodebaseGraph {
  nodes: GraphNode[];
  edges: GraphEdge[];
  circularDependencies: string[][];
  hotspots: string[];
  findings: SecurityFinding[];
  compilerDiagnostics?: CompilerDiagnostic[];
  metrics: {
    totalFiles: number;
    totalLoc: number;
    avgComplexity: number;
    maxBlastRadius: number;
    criticalFindings: number;
  };
}

export type AgentStage = "triage" | "blast-radius" | "patch" | "verify";

export interface AgentStepLog {
  stage: AgentStage;
  title: string;
  status: "pending" | "running" | "completed" | "failed";
  durationMs: number;
  summary: string;
  details: string[];
}

export interface DebugAnalysisResult {
  scenarioTitle: string;
  providerUsed: "built-in-ast-engine" | "gemini" | "openai";
  rootCause: {
    title: string;
    summary: string;
    category: "race-condition" | "null-safety" | "security" | "logic-error" | "type-mismatch" | "performance";
    severity: "critical" | "high" | "medium" | "low";
    primaryFile: string;
    lineRange: [number, number];
    confidence: number;
  };
  blastRadius: {
    originFile: string;
    impactedFiles: string[];
    stackFramesMatched: string[];
  };
  unifiedDiff: string;
  patchedFile: {
    path: string;
    originalContent: string;
    patchedContent: string;
  };
  generatedTest: {
    filename: string;
    code: string;
  };
  steps: AgentStepLog[];
  findings: SecurityFinding[];
  compilerDiagnosticsBefore?: CompilerDiagnostic[];
  compilerDiagnosticsAfter?: CompilerDiagnostic[];
}

export interface PRReviewFinding {
  id: string;
  severity: "critical" | "high" | "medium" | "low" | "info";
  category: "security" | "correctness" | "performance" | "architecture" | "testing";
  file: string;
  line: number;
  title: string;
  explanation: string;
  suggestion: string;
}

export interface PRReviewResult {
  providerUsed: "built-in-ast-engine" | "gemini" | "openai";
  overallScore: number;
  verdict: "approve" | "request-changes" | "comment";
  summary: string;
  filesChanged: number;
  additions: number;
  deletions: number;
  findings: PRReviewFinding[];
  suggestedTests: string[];
}

export interface VerificationRunResult {
  passed: boolean;
  totalTests: number;
  passedTests: number;
  failedTests: number;
  durationMs: number;
  logs: Array<{
    name: string;
    status: "pass" | "fail";
    durationMs: number;
    error?: string;
  }>;
}

export interface DemoScenario {
  id: string;
  title: string;
  badge: string;
  category: string;
  description: string;
  errorLog: string;
  files: CodeFile[];
  sampleDiff: string;
}

export interface CompilerDiagnostic {
  file: string;
  line: number;
  column: number;
  code: number;
  category: "error" | "warning";
  message: string;
}

export interface GitHubIssueSummary {
  number: number;
  title: string;
  body: string;
  state: string;
  author: string;
  labels: string[];
  url: string;
  createdAt: string;
}

export interface GitHubPRSummary {
  number: number;
  title: string;
  state: string;
  author: string;
  headRef: string;
  baseRef: string;
  url: string;
  diffUrl: string;
  createdAt: string;
}

export interface BenchmarkCaseResult {
  id: string;
  title: string;
  category: string;
  severity: "critical" | "high" | "medium" | "low";
  primaryFile: string;
  detectedFile: string;
  localizationHit: boolean;
  baselineRedPassed: boolean;
  patchedGreenPassed: boolean;
  redToGreenVerified: boolean;
  tscErrorsBefore: number;
  tscErrorsAfter: number;
  securityFindingsCount: number;
  latencyMs: number;
  passed: boolean;
}

export interface BenchmarkSuiteReport {
  generatedAt: string;
  totalCases: number;
  passedCases: number;
  passAt1Rate: number;
  localizationAccuracy: number;
  redToGreenRate: number;
  avgLatencyMs: number;
  totalDurationMs: number;
  cases: BenchmarkCaseResult[];
}

export const ProviderConfigSchema = z.object({
  provider: z.enum(["auto", "gemini", "openai"]).default("auto"),
  apiKey: z.string().max(300).optional(),
  model: z.string().max(100).optional(),
});

export type ProviderConfig = z.infer<typeof ProviderConfigSchema>;
