import { parseUnifiedDiff } from "@/lib/analyzer/diff-engine";
import type { PRReviewFinding, PRReviewResult } from "@/types/codepulse";

interface PrDiffRule {
  idPrefix: string;
  severity: PRReviewFinding["severity"];
  category: PRReviewFinding["category"];
  pattern: RegExp;
  title: string;
  explanation: string;
  suggestion: string;
}

const PR_DIFF_RULES: PrDiffRule[] = [
  {
    idPrefix: "pr-eval",
    severity: "critical",
    category: "security",
    pattern: /\beval\s*\(|new\s+Function\s*\(/,
    title: "Arbitrary Code Execution via eval / new Function",
    explanation: "Evaluating dynamic strings introduces severe RCE / XSS risk.",
    suggestion: "Replace with JSON.parse() + Zod schema validation or explicit command map.",
  },
  {
    idPrefix: "pr-sqli",
    severity: "critical",
    category: "security",
    pattern: /`[^`]*\b(SELECT|INSERT|UPDATE|DELETE)\b[^`]*\$\{/i,
    title: "SQL Injection via Template String Interpolation",
    explanation: "Interpolating variables directly inside SQL queries lets attackers alter query structure.",
    suggestion: "Use parameterized query bindings ($1, $2 or ORM query builders).",
  },
  {
    idPrefix: "pr-xss",
    severity: "critical",
    category: "security",
    pattern: /(\.innerHTML\s*=|dangerouslySetInnerHTML\s*:\s*\{\s*__html)/,
    title: "DOM XSS Sink (innerHTML / dangerouslySetInnerHTML)",
    explanation: "Rendering raw HTML strings enables Cross-Site Scripting.",
    suggestion: "Use textContent or sanitize HTML with DOMPurify.",
  },
  {
    idPrefix: "pr-cmdi",
    severity: "critical",
    category: "security",
    pattern: /\b(execSync|exec)\s*\(\s*`[^`]*\$\{/,
    title: "Command Injection via Shell Template Interpolation",
    explanation: "Interpolating variables into exec/execSync enables arbitrary shell execution.",
    suggestion: "Use execFile/spawn with an argument array and shell: false.",
  },
  {
    idPrefix: "pr-secret",
    severity: "high",
    category: "security",
    pattern: /(api[_-]?key|secret|password|token)\s*[:=]\s*["'][A-Za-z0-9_\-]{16,}["']/i,
    title: "Hardcoded Credential / Secret Token in Diff",
    explanation: "Committed secrets remain exposed across git history.",
    suggestion: "Move secrets into environment variables (process.env) or a secret manager.",
  },
  {
    idPrefix: "pr-crypto",
    severity: "medium",
    category: "security",
    pattern: /createHash\s*\(\s*["'](md5|sha1)["']\s*\)/i,
    title: "Weak Cryptographic Hash (MD5 / SHA-1)",
    explanation: "MD5 and SHA-1 are vulnerable to practical collision attacks.",
    suggestion: "Upgrade to SHA-256/SHA-512 or Argon2id/scrypt for passwords.",
  },
  {
    idPrefix: "pr-catch",
    severity: "low",
    category: "correctness",
    pattern: /\bcatch\s*(\([^)]*\))?\s*\{\s*\}/,
    title: "Empty Catch Block Swallows Exceptions",
    explanation: "Silently dropping errors masks production failures and corrupts state.",
    suggestion: "Log contextual diagnostics or rethrow a typed domain error.",
  },
  {
    idPrefix: "pr-console",
    severity: "low",
    category: "architecture",
    pattern: /console\.(log|debug)\(/,
    title: "Debug Console Logging Left in Diff",
    explanation: "Unstructured console.log statements leak internal data and clutter production logs.",
    suggestion: "Remove debug logs or route through a structured telemetry logger with redaction.",
  },
  {
    idPrefix: "pr-any",
    severity: "medium",
    category: "correctness",
    pattern: /: any\b|as any\b/,
    title: "Type Safety Bypass (`any` type)",
    explanation: "Using `any` disables compile-time checks and masks runtime undefined errors.",
    suggestion: "Use `unknown` with a Zod parser or explicit interface narrowing.",
  },
  {
    idPrefix: "pr-todo",
    severity: "info",
    category: "architecture",
    pattern: /TODO|FIXME|HACK/,
    title: "Unresolved Placeholder Comment",
    explanation: "Deferred TODO/FIXME markers indicate incomplete edge-case handling.",
    suggestion: "Resolve before merging or link a tracked issue.",
  },
];

const SEVERITY_PENALTY: Record<PRReviewFinding["severity"], number> = {
  critical: 35,
  high: 20,
  medium: 10,
  low: 4,
  info: 1,
};

/** Audits a unified git diff against security, type-safety, and reliability rules. */
export function reviewPullRequestDiff(diffText: string): PRReviewResult {
  const parsedFiles = parseUnifiedDiff(diffText);
  const findings: PRReviewFinding[] = [];
  let additions = 0;
  let deletions = 0;

  for (const file of parsedFiles) {
    additions += file.additions.length;
    deletions += file.deletions.length;

    for (const add of file.additions) {
      for (const rule of PR_DIFF_RULES) {
        if (rule.pattern.test(add.content)) {
          findings.push({
            id: `${rule.idPrefix}-${file.path}-${add.line}`,
            severity: rule.severity,
            category: rule.category,
            file: file.path,
            line: add.line,
            title: rule.title,
            explanation: rule.explanation,
            suggestion: rule.suggestion,
          });
        }
      }
    }
  }

  const penalty = findings.reduce((acc, f) => acc + SEVERITY_PENALTY[f.severity], 0);
  const overallScore = Math.max(12, Math.min(100, 100 - penalty));
  const hasCritical = findings.some((f) => f.severity === "critical" || f.severity === "high");
  const verdict: PRReviewResult["verdict"] = hasCritical
    ? "request-changes"
    : findings.length > 0
      ? "comment"
      : "approve";

  const suggestedTests = [
    ...parsedFiles.map(
      (f) => `Add regression test covering edge cases and failure modes modified in ${f.path}`
    ),
    ...(hasCritical
      ? ["Add negative security test verifying malicious inputs are rejected with 400/RangeError"]
      : []),
  ];

  return {
    providerUsed: "built-in-ast-engine",
    overallScore,
    verdict,
    summary:
      findings.length === 0
        ? `Clean diff across ${parsedFiles.length} file(s) (+${additions}/-${deletions}). Zero security or correctness anti-patterns detected.`
        : `Audited ${parsedFiles.length} file(s) (+${additions}/-${deletions}) and flagged ${findings.length} issue(s). ${hasCritical ? "Blocking issues require resolution before merge." : "Minor improvements recommended."}`,
    filesChanged: parsedFiles.length,
    additions,
    deletions,
    findings,
    suggestedTests,
  };
}
