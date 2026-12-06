import type {
  AgentModuleId,
  DecisionMemoryRecord,
  GateBundle,
  RepoSageRun,
} from "@/types/reposage";

interface CostLedgerEntry {
  runId: string;
  agentId: AgentModuleId | "ORCHESTRATOR";
  tokens: number;
  costUsd: number;
  day: string;
}

interface RepoSageStoreState {
  runs: Map<string, RepoSageRun>;
  gates: Map<string, GateBundle>;
  decisions: DecisionMemoryRecord[];
  costLedger: CostLedgerEntry[];
  lastIndexMeta: {
    repo: string;
    indexedAt: string;
    totalFiles: number;
    vectorChunks: number;
    licenseDetected: string;
  };
}

const SEEDED_DECISIONS: DecisionMemoryRecord[] = [
  {
    id: "dec_seed_pricing_001",
    createdAt: "2026-11-18T10:15:00.000Z",
    repo: "demo/payment-gateway",
    issueTitle: "NaN total when cart discountPct is NaN or items array is empty",
    category: "logic-error",
    gate: "G2",
    decision: "approved",
    reason: "Guard empty cart before dividing subtotal by items.length and enforce 0..100 finite bounds on discountPct.",
    rootCauseSummary: "Unvalidated division by items.length on empty cart produced NaN; IEEE-754 float drift skewed cent rounding.",
    resolutionSummary: "Added explicit empty-cart early return (0), finite bounds check throwing RangeError, and Math.round() cent normalization.",
    filesTouched: ["src/pricing/calculator.ts", "src/pricing/summary.ts"],
    outcome: "merged",
    tags: ["pricing", "nan", "discount", "calculator", "invoice", "division"],
  },
  {
    id: "dec_seed_checkout_002",
    createdAt: "2026-11-24T14:40:00.000Z",
    repo: "demo/payment-gateway",
    issueTitle: "Rejected naive mutex lock on global checkout queue",
    category: "race-condition",
    gate: "G1",
    decision: "rejected",
    reason: "Global lock serialized unrelated users and tripled p99 latency. Prefer per-idempotencyKey in-flight Promise coalescing.",
    rootCauseSummary: "Concurrent checkout retries bypassed cache check before gateway call settled.",
    resolutionSummary: "Rejected global mutex; standardized on keyed Map<string, Promise<Receipt>> with finally cleanup.",
    filesTouched: ["src/services/checkout.ts"],
    outcome: "rejected",
    tags: ["checkout", "idempotency", "race", "promise", "coalescing"],
  },
  {
    id: "dec_seed_webhook_003",
    createdAt: "2026-11-29T09:05:00.000Z",
    repo: "demo/webhook-ingestor",
    issueTitle: "Block __proto__, constructor, prototype keys in recursive JSON merge",
    category: "security",
    gate: "G2",
    decision: "approved",
    reason: "Verified Object.prototype remains unpolluted under nested __proto__ payload in sandbox.",
    rootCauseSummary: "deepMergeConfig assigned arbitrary keys from untrusted JSON onto plain object targets.",
    resolutionSummary: "Added FORBIDDEN_KEYS Set guard and Object.prototype.hasOwnProperty validation.",
    filesTouched: ["src/security/configMerger.ts"],
    outcome: "incident_resolved",
    tags: ["webhook", "prototype-pollution", "security", "deepMergeConfig"],
  },
];

declare global {
  var __repoSageStore: RepoSageStoreState | undefined;
}

function createInitialStore(): RepoSageStoreState {
  return {
    runs: new Map<string, RepoSageRun>(),
    gates: new Map<string, GateBundle>(),
    decisions: [...SEEDED_DECISIONS],
    costLedger: [
      {
        runId: "run_seed_pricing_001",
        agentId: "M2_PLANNER",
        tokens: 1840,
        costUsd: 0.0046,
        day: new Date().toISOString().slice(0, 10),
      },
      {
        runId: "run_seed_pricing_001",
        agentId: "M5_DEBUGGER",
        tokens: 3420,
        costUsd: 0.0086,
        day: new Date().toISOString().slice(0, 10),
      },
      {
        runId: "run_seed_pricing_001",
        agentId: "M3_TESTER",
        tokens: 2150,
        costUsd: 0.0054,
        day: new Date().toISOString().slice(0, 10),
      },
    ],
    lastIndexMeta: {
      repo: "demo/payment-gateway",
      indexedAt: new Date().toISOString(),
      totalFiles: 5,
      vectorChunks: 12,
      licenseDetected: "MIT (Workspace Default)",
    },
  };
}

export function getRepoSageStore(): RepoSageStoreState {
  if (!globalThis.__repoSageStore) {
    globalThis.__repoSageStore = createInitialStore();
  }
  return globalThis.__repoSageStore;
}

export function resetRepoSageStoreForTests() {
  globalThis.__repoSageStore = createInitialStore();
}
