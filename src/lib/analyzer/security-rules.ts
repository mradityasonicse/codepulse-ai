import type { CodeFile, SecurityFinding } from "@/types/codepulse";

/** Declarative static security and reliability rule definition. */
export interface SecurityRule {
  ruleId: string;
  severity: SecurityFinding["severity"];
  title: string;
  description: string;
  remediation: string;
  pattern: RegExp;
}

/** Static OWASP & reliability rules scanned across indexed source modules. */
export const SECURITY_RULES: SecurityRule[] = [
  {
    ruleId: "CP-SEC-001",
    severity: "critical",
    title: "Dynamic Code Execution (eval / new Function)",
    description: "Executing arbitrary strings as code enables Remote Code Execution (RCE) or XSS.",
    remediation: "Replace dynamic evaluation with structured JSON parsing or an explicit allowlisted dispatch table.",
    pattern: /\b(eval|new\s+Function)\s*\(/,
  },
  {
    ruleId: "CP-SEC-002",
    severity: "critical",
    title: "Command Injection Vector (exec / execSync)",
    description: "Shell execution with interpolated strings allows command injection.",
    remediation: "Use execFile/spawn with an argument array and shell: false.",
    pattern: /\b(execSync|exec)\s*\(\s*`[^`]*\$\{/,
  },
  {
    ruleId: "CP-SEC-003",
    severity: "high",
    title: "Potential SQL String Interpolation",
    description: "Interpolating variables directly into SQL strings risks SQL injection.",
    remediation: "Use parameterized queries or prepared statements ($1, ? placeholders).",
    pattern: /`[^`]*\b(SELECT|INSERT|UPDATE|DELETE)\b[^`]*\$\{/i,
  },
  {
    ruleId: "CP-SEC-004",
    severity: "high",
    title: "Prototype Pollution / Unsafe Property Merge",
    description: "Unchecked recursive key assignment can mutate Object.prototype (__proto__, constructor).",
    remediation: "Reject '__proto__', 'constructor', and 'prototype' keys or use Object.create(null) / Map.",
    pattern: /(\[key\]\s*=|Object\.assign\([^)]*req\.body)/,
  },
  {
    ruleId: "CP-SEC-005",
    severity: "high",
    title: "Hardcoded Credential / API Secret Pattern",
    description: "Secret tokens committed to source code expose accounts via git history.",
    remediation: "Load secrets from environment variables (process.env) or a secret manager.",
    pattern: /(api[_-]?key|secret|password|token)\s*[:=]\s*["'][A-Za-z0-9_\-]{16,}["']/i,
  },
  {
    ruleId: "CP-REL-001",
    severity: "medium",
    title: "Unbounded Regex / ReDoS Risk",
    description: "Nested quantifiers in RegExp can cause catastrophic backtracking on crafted inputs.",
    remediation: "Simplify regex quantifiers, enforce max input length, or use linear-time parsing.",
    pattern: /new\s+RegExp\(|(\([^)]*[+*][^)]*\)[+*])/,
  },
  {
    ruleId: "CP-REL-002",
    severity: "medium",
    title: "Non-Atomic Check-Then-Act Async State",
    description: "Checking async state and mutating after an await creates race-condition windows.",
    remediation: "Acquire an in-flight lock / atomic reservation before awaiting I/O.",
    pattern: /await\s+[^;]*(get|find|check|fetch)[^;]*;[\s\S]{0,120}?await\s+[^;]*(set|save|charge|create|update)/i,
  },
  {
    ruleId: "CP-REL-003",
    severity: "medium",
    title: "Unsafe JSON.parse Without Guard",
    description: "Unhandled JSON.parse throws SyntaxError on malformed external payloads.",
    remediation: "Wrap JSON.parse in try/catch and validate the parsed object with Zod.",
    pattern: /JSON\.parse\(/,
  },
  {
    ruleId: "CP-SEC-006",
    severity: "critical",
    title: "DOM XSS Sink (innerHTML / dangerouslySetInnerHTML)",
    description: "Assigning unsanitized HTML strings to DOM sinks enables Cross-Site Scripting (XSS).",
    remediation: "Use textContent or sanitize HTML with DOMPurify before rendering.",
    pattern: /(\.innerHTML\s*=|dangerouslySetInnerHTML\s*:\s*\{\s*__html)/,
  },
  {
    ruleId: "CP-SEC-007",
    severity: "high",
    title: "Path Traversal Vector (Unchecked File Path Join)",
    description: "Joining user-supplied paths without resolving & checking root prefix allows '../' escape.",
    remediation: "Use path.resolve(baseDir, input) and verify resolved.startsWith(path.resolve(baseDir) + path.sep).",
    pattern: /\b(path\.join|readFileSync|readFile|createReadStream)\s*\([^)]*(req\.|params\.|query\.|userPath|filePath|filename|input)/,
  },
  {
    ruleId: "CP-SEC-008",
    severity: "high",
    title: "Server-Side Request Forgery (SSRF) Risk",
    description: "Passing unvalidated external URLs to fetch/axios exposes internal metadata endpoints.",
    remediation: "Validate URL protocol (https:), allowlist target hostnames, and block private IP ranges.",
    pattern: /\bfetch\s*\(\s*(`[^`]*\$\{|req\.|params\.|query\.|targetUrl|webhookUrl)/,
  },
  {
    ruleId: "CP-SEC-009",
    severity: "medium",
    title: "Weak Cryptographic Hash (MD5 / SHA-1)",
    description: "MD5 and SHA-1 are collision-vulnerable and unsuitable for integrity or password hashing.",
    remediation: "Use SHA-256/SHA-512 for digests and Argon2id/scrypt/bcrypt for passwords.",
    pattern: /createHash\s*\(\s*["'](md5|sha1)["']\s*\)/i,
  },
  {
    ruleId: "CP-REL-004",
    severity: "low",
    title: "Empty Catch Block Swallows Runtime Errors",
    description: "Empty catch blocks hide unexpected exceptions and corrupt downstream invariants.",
    remediation: "Log structured error context or rethrow domain-specific errors.",
    pattern: /\bcatch\s*(\([^)]*\))?\s*\{\s*\}/,
  },
];

/** Scans a single source file against static security and reliability rules. */
export function scanFileFindings(file: CodeFile): SecurityFinding[] {
  const findings: SecurityFinding[] = [];
  const lines = file.content.split("\n");

  lines.forEach((lineText, idx) => {
    const trimmed = lineText.trim();
    if (trimmed.startsWith("//") || trimmed.startsWith("*")) return;

    for (const rule of SECURITY_RULES) {
      if (rule.ruleId === "CP-REL-002") continue;
      if (rule.ruleId === "CP-REL-003") {
        const contextWindow = lines.slice(Math.max(0, idx - 4), idx + 1).join("\n");
        if (/\btry\s*\{/.test(contextWindow)) continue;
      }
      if (rule.pattern.test(lineText)) {
        findings.push({
          id: `${rule.ruleId}-${file.path}-${idx + 1}`,
          ruleId: rule.ruleId,
          severity: rule.severity,
          title: rule.title,
          description: rule.description,
          file: file.path,
          line: idx + 1,
          snippet: trimmed.slice(0, 140),
          remediation: rule.remediation,
        });
      }
    }
  });

  const raceRule = SECURITY_RULES.find((r) => r.ruleId === "CP-REL-002");
  if (raceRule) {
    const match = raceRule.pattern.exec(file.content);
    if (match) {
      const lineNum = file.content.slice(0, match.index).split("\n").length;
      findings.push({
        id: `${raceRule.ruleId}-${file.path}-${lineNum}`,
        ruleId: raceRule.ruleId,
        severity: raceRule.severity,
        title: raceRule.title,
        description: raceRule.description,
        file: file.path,
        line: lineNum,
        snippet: lines[lineNum - 1]?.trim().slice(0, 140) ?? "",
        remediation: raceRule.remediation,
      });
    }
  }

  return findings;
}
