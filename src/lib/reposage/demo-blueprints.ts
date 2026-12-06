import { DEMO_SCENARIOS } from "@/lib/demo/scenarios";
import type { CodeFile } from "@/types/codepulse";

export interface RepoSageBlueprintScenario {
  id: string;
  label: string;
  badge: string;
  trackNote: string;
  repo: string;
  issueTitle: string;
  issueDescription: string;
  errorLog: string;
  files: CodeFile[];
  sampleDiff: string;
  /** When true, M3 Test Agent runs an extra non-deterministic timing probe to exercise flaky test quarantine */
  includeFlakyProbe?: boolean;
}

export const REPOSAGE_SCENARIOS: RepoSageBlueprintScenario[] = [
  {
    id: "governed-bug-fix",
    label: "Scenario 1: Governed Bug Fix (G1 → G2)",
    badge: "LIFECYCLE • GATES G1 & G2",
    trackNote:
      "Demonstrates end-to-end state machine: M1 index → M2 plan (Gate G1) → M5 patch → M3 RED→GREEN → M4 review (Gate G2) → M6 release notes.",
    repo: "demo/payment-gateway",
    issueTitle: "Checkout Idempotency Race & Double-Charge",
    issueDescription: DEMO_SCENARIOS[0].description,
    errorLog: DEMO_SCENARIOS[0].errorLog,
    files: DEMO_SCENARIOS[0].files,
    sampleDiff: DEMO_SCENARIOS[0].sampleDiff,
    includeFlakyProbe: false,
  },
  {
    id: "flaky-test-quarantine",
    label: "Scenario 2: Flaky Test Quarantined (M3)",
    badge: "FLAKY DETECTOR • QUARANTINE",
    trackNote:
      "Demonstrates M3 re-executing suspect async tests in the node:vm sandbox and quarantining non-deterministic timing jitter instead of silently failing.",
    repo: "demo/webhook-ingestor",
    issueTitle: "Webhook Prototype Pollution + Flaky Retry Jitter",
    issueDescription:
      "deepMergeConfig allows __proto__ mutation, and the existing webhook retry timing test intermittently fails under event-loop jitter.",
    errorLog: DEMO_SCENARIOS[1].errorLog,
    files: DEMO_SCENARIOS[1].files,
    sampleDiff: DEMO_SCENARIOS[1].sampleDiff,
    includeFlakyProbe: true,
  },
  {
    id: "memory-across-stages",
    label: "Scenario 3: Decision Memory Citation (P3)",
    badge: "EPISODIC MEMORY • CITED",
    trackNote:
      "Demonstrates M2 Planner & M5 Debugger querying Decision Memory and citing a prior resolved NaN/pricing incident directly inside PlanV1.",
    repo: "demo/payment-gateway",
    issueTitle: "Invoice Discount NaN & Empty Cart Regression",
    issueDescription:
      "Invoice calculation returns NaN when discountPct exceeds 100 or items cart is empty — recurring class of pricing incident.",
    errorLog: DEMO_SCENARIOS[2].errorLog,
    files: DEMO_SCENARIOS[2].files,
    sampleDiff: DEMO_SCENARIOS[2].sampleDiff,
    includeFlakyProbe: false,
  },
];
