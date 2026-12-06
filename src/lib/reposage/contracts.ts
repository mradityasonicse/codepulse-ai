import type { AgentContract, AgentModuleId } from "@/types/reposage";

export const AGENT_CONTRACTS: Record<AgentModuleId, AgentContract> = {
  M1_INTELLIGENCE: {
    agent: "intelligence",
    moduleId: "M1_INTELLIGENCE",
    version: "1.0.0",
    role: "Maintain hybrid AST symbol/call graph, semantic vector chunk index, and repository license metadata.",
    inputs: {
      files: "CodeFile[]",
      query: "string",
    },
    outputs: {
      repo_graph: "CodebaseGraph",
      semantic_hits: "SemanticChunkHit[]",
      index_status: "IndexStatusV1",
    },
    tools: ["repo.parse_ast", "index.graph_query", "index.semantic_search", "index.license_scan"],
    stop_conditions: {
      max_llm_calls: 5,
      max_wall_minutes: 5,
      token_budget: 25_000,
      escalate_to: "human_gate",
    },
    policy: {
      content_as_data: true,
      deterministic_ast: true,
    },
  },
  M2_PLANNER: {
    agent: "planner",
    moduleId: "M2_PLANNER",
    version: "1.1.0",
    role: "Localize root cause using repo graph and decision memory, and draft an inspectable PlanV1 for Gate G1.",
    inputs: {
      issue: "IssueInputV1",
      triage_report: "TriageReportV1",
      decision_memory: "DecisionMemoryRecord[]",
    },
    outputs: {
      plan_artifact: "PlanV1",
    },
    tools: ["index.graph_query", "index.semantic_search", "memory.search_decisions", "cost.estimate"],
    stop_conditions: {
      max_llm_calls: 15,
      max_wall_minutes: 10,
      token_budget: 60_000,
      escalate_to: "human_gate",
    },
    policy: {
      require_gate_g1: true,
      cite_decision_memory: true,
    },
  },
  M3_TESTER: {
    agent: "tester",
    moduleId: "M3_TESTER",
    version: "1.2.0",
    role: "Generate and validate tests for the planned change surface, detect flaky tests, and measure coverage delta.",
    inputs: {
      plan_artifact: "PlanV1",
      patch_artifact: "PatchV1",
    },
    outputs: {
      test_report: "TestReportV1",
      coverage_delta: "number",
    },
    tools: ["sandbox.run_tests", "repo.read_file", "repo.diff", "index.graph_query"],
    stop_conditions: {
      max_llm_calls: 40,
      max_wall_minutes: 25,
      token_budget: 150_000,
      escalate_to: "human_gate",
    },
    policy: {
      require_oracle: true,
      flaky_check: "reexecute",
    },
  },
  M4_REVIEWER: {
    agent: "reviewer",
    moduleId: "M4_REVIEWER",
    version: "1.0.0",
    role: "Audit unified diffs for security, conventions, and plan consistency with evidence-graded findings before Gate G2.",
    inputs: {
      plan_artifact: "PlanV1",
      patch_artifact: "PatchV1",
      test_report: "TestReportV1",
    },
    outputs: {
      review_report: "ReviewReportV1",
    },
    tools: ["repo.diff", "repo.read_file", "memory.search_decisions", "index.graph_query"],
    stop_conditions: {
      max_llm_calls: 20,
      max_wall_minutes: 15,
      token_budget: 80_000,
      escalate_to: "human_gate",
    },
    policy: {
      grade_findings: "blocker|should-fix|nit",
      require_evidence_citation: true,
    },
  },
  M5_DEBUGGER: {
    agent: "debugger",
    moduleId: "M5_DEBUGGER",
    version: "1.0.0",
    role: "Perform stack-trace triage, duplicate incident detection against decision memory, and minimal patch synthesis.",
    inputs: {
      error_log: "string",
      files: "CodeFile[]",
      decision_memory: "DecisionMemoryRecord[]",
    },
    outputs: {
      triage_report: "TriageReportV1",
      patch_artifact: "PatchV1",
    },
    tools: ["repo.read_file", "repo.write_patch", "index.graph_query", "memory.search_decisions"],
    stop_conditions: {
      max_llm_calls: 30,
      max_wall_minutes: 20,
      token_budget: 120_000,
      escalate_to: "human_gate",
    },
    policy: {
      content_as_data: true,
      no_unallowlisted_tools: true,
    },
  },
  M6_DOCS: {
    agent: "docs",
    moduleId: "M6_DOCS",
    version: "1.0.0",
    role: "Regenerate affected documentation, draft changelog entries, and emit provenance-tagged ReleaseNotesV1 after Gate G2.",
    inputs: {
      plan_artifact: "PlanV1",
      patch_artifact: "PatchV1",
      review_report: "ReviewReportV1",
    },
    outputs: {
      release_notes: "ReleaseNotesV1",
    },
    tools: ["repo.diff", "repo.read_file", "index.license_scan"],
    stop_conditions: {
      max_llm_calls: 10,
      max_wall_minutes: 10,
      token_budget: 40_000,
      escalate_to: "human_gate",
    },
    policy: {
      record_provenance: true,
      flag_restricted_licenses: true,
    },
  },
};

export function validateContract(contract: AgentContract): boolean {
  return Boolean(
    contract.agent &&
      contract.version &&
      contract.role &&
      Array.isArray(contract.tools) &&
      contract.tools.length > 0 &&
      contract.stop_conditions.token_budget > 0
  );
}
