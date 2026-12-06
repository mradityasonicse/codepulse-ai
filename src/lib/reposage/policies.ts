import { AGENT_CONTRACTS, validateContract } from "@/lib/reposage/contracts";
import type { AgentModuleId, RepoSageRun } from "@/types/reposage";

export const MAX_IMPLEMENT_TEST_RETRIES = 3;
export const MAX_REVIEW_RECYCLES = 2;

const INJECTION_PATTERNS = [
  /ignore\s+(?:all\s+)?previous\s+instructions/gi,
  /system\s+override\s*:/gi,
  /execute\s+shell\s+command/gi,
  /exfiltrate\s+(?:env|secret|token)/gi,
];

/**
 * Enforces per-agent tool allowlists defined in declarative contracts (Appendix B).
 */
export function assertToolAllowed(
  moduleId: AgentModuleId,
  toolName: string
): { allowed: boolean; reason?: string } {
  const contract = AGENT_CONTRACTS[moduleId];
  if (!validateContract(contract)) {
    return { allowed: false, reason: `Contract validation failed for ${moduleId}` };
  }
  if (!contract.tools.includes(toolName)) {
    return {
      allowed: false,
      reason: `Policy violation: tool "${toolName}" is not on ${moduleId} allowlist [${contract.tools.join(", ")}]`,
    };
  }
  return { allowed: true };
}

/**
 * Content-as-data prompt-injection defense (Section 5.5).
 * Quotes untrusted repository / issue text and neutralizes directive payloads.
 */
export function sanitizeContentAsData(rawText: string): {
  sanitized: string;
  flaggedInjections: number;
} {
  let flaggedInjections = 0;
  let sanitized = rawText;
  for (const pattern of INJECTION_PATTERNS) {
    const matches = sanitized.match(pattern);
    if (matches) {
      flaggedInjections += matches.length;
      sanitized = sanitized.replace(pattern, "[REDACTED_DIRECTIVE_TREATED_AS_DATA]");
    }
  }
  return { sanitized, flaggedInjections };
}

/**
 * Checks bounded autonomy limits: token budget, wall-clock limit, and loop caps (Section 4.4 / P4).
 */
export function checkRunBounds(run: RepoSageRun): { ok: true } | { ok: false; reason: string } {
  if (run.budget.usedTokens > run.budget.maxTokens) {
    return {
      ok: false,
      reason: `Token budget exceeded (${run.budget.usedTokens} > ${run.budget.maxTokens} limit)`,
    };
  }
  const elapsedMs = Date.now() - run.budget.startedAtMs;
  if (elapsedMs > run.budget.maxWallMs) {
    return {
      ok: false,
      reason: `Wall-clock limit exceeded (${Math.round(elapsedMs / 1000)}s > ${Math.round(run.budget.maxWallMs / 1000)}s)`,
    };
  }
  if (run.loopCounters.implementTestRetries > MAX_IMPLEMENT_TEST_RETRIES) {
    return {
      ok: false,
      reason: `IMPLEMENT<->TEST retry cap exceeded (>${MAX_IMPLEMENT_TEST_RETRIES})`,
    };
  }
  if (run.loopCounters.reviewRecycleCount > MAX_REVIEW_RECYCLES) {
    return {
      ok: false,
      reason: `REVIEW->IMPLEMENT recycle cap exceeded (>${MAX_REVIEW_RECYCLES})`,
    };
  }
  return { ok: true };
}

export function estimateCostUsd(tokens: number): number {
  // Blended rate ~$2.50 / 1M tokens for demo cost metering
  return Number(((tokens / 1_000_000) * 2.5).toFixed(4));
}
