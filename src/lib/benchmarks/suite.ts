import { runAutonomousDebugPipeline } from "@/lib/ai/agent-orchestrator";
import { runSandboxedVerificationAsync } from "@/lib/analyzer/sandbox-runner";
import type {
  BenchmarkCaseResult,
  BenchmarkSuiteReport,
  CodeFile,
} from "@/types/codepulse";

export interface BenchmarkTaskSpec {
  id: string;
  title: string;
  category: string;
  severity: "critical" | "high" | "medium" | "low";
  primaryFile: string;
  errorLog: string;
  files: CodeFile[];
}

export const BENCHMARK_TASKS: BenchmarkTaskSpec[] = [
  {
    id: "CP-BENCH-01",
    title: "Async Checkout Idempotency Race Condition",
    category: "race-condition",
    severity: "critical",
    primaryFile: "src/services/checkout.ts",
    errorLog: `DuplicatePaymentError: Gateway charged 3x for key chk_42\n    at processCheckout (src/services/checkout.ts:24:18)\n    at handleOrder (src/routes/orders.ts:11:10)`,
    files: [
      {
        path: "src/adapters/stripeAdapter.ts",
        content: `export async function chargeGateway(userId: string, amountCents: number) {\n  return { chargeId: "chg_" + userId, amountCents };\n}\n`,
      },
      {
        path: "src/services/checkout.ts",
        content: `import { chargeGateway } from "../adapters/stripeAdapter";\nconst receiptCache = new Map<string, { id: string; idempotencyKey: string; userId: string; amountCents: number; chargedAt: number }>();\nexport function clearCheckoutState() { receiptCache.clear(); }\nexport async function processCheckout(idempotencyKey: string, userId: string, amountCents: number) {\n  const existing = receiptCache.get(idempotencyKey);\n  if (existing) return existing;\n  const charge = await chargeGateway(userId, amountCents);\n  const receipt = { id: charge.chargeId, idempotencyKey, userId, amountCents, chargedAt: Date.now() };\n  receiptCache.set(idempotencyKey, receipt);\n  return receipt;\n}\n`,
      },
      {
        path: "src/routes/orders.ts",
        content: `import { processCheckout } from "../services/checkout";\nexport async function handleOrder(key: string) {\n  return processCheckout(key, "u1", 1000);\n}\n`,
      },
    ],
  },
  {
    id: "CP-BENCH-02",
    title: "Recursive Config Prototype Pollution",
    category: "security",
    severity: "high",
    primaryFile: "src/security/configMerger.ts",
    errorLog: `SecurityViolation: Object.prototype.isAdmin polluted after webhook merge\n    at deepMergeConfig (src/security/configMerger.ts:8:17)`,
    files: [
      {
        path: "src/security/configMerger.ts",
        content: `export function deepMergeConfig(target: Record<string, unknown>, source: Record<string, unknown>): Record<string, unknown> {\n  const output = target;\n  for (const key of Object.keys(source)) {\n    const val = source[key];\n    if (val && typeof val === "object" && !Array.isArray(val)) {\n      output[key] = deepMergeConfig((output[key] as Record<string, unknown>) || {}, val as Record<string, unknown>);\n    } else {\n      output[key] = val;\n    }\n  }\n  return output;\n}\n`,
      },
    ],
  },
  {
    id: "CP-BENCH-03",
    title: "Zero-Division NaN Cascade & Discount Overflow",
    category: "logic-error",
    severity: "medium",
    primaryFile: "src/pricing/calculator.ts",
    errorLog: `InvoiceInvariantError: Computed total NaN for empty cart\n    at calculateInvoiceTotal (src/pricing/calculator.ts:7:19)`,
    files: [
      {
        path: "src/pricing/calculator.ts",
        content: `export interface LineItem { sku: string; unitCents: number; qty: number; }\nexport function calculateInvoiceTotal(items: LineItem[], discountPct: number): number {\n  const subtotal = items.reduce((s, i) => s + i.unitCents * i.qty, 0);\n  const avg = subtotal / items.length;\n  if (avg < 0) return 0;\n  return subtotal * (1 - discountPct / 100);\n}\n`,
      },
    ],
  },
  {
    id: "CP-BENCH-04",
    title: "Arbitrary Code Execution via eval()",
    category: "security",
    severity: "critical",
    primaryFile: "src/rules/evaluator.ts",
    errorLog: `RCEAlert: Untrusted expression reached eval() sink\n    at evaluateRule (src/rules/evaluator.ts:3:10)`,
    files: [
      {
        path: "src/rules/evaluator.ts",
        content: `export function evaluateRule(expr: string): unknown {\n  return eval(expr);\n}\n`,
      },
    ],
  },
  {
    id: "CP-BENCH-05",
    title: "SQL Injection via String Interpolation",
    category: "security",
    severity: "critical",
    primaryFile: "src/db/userQuery.ts",
    errorLog: `SQLInjectionDetected: Raw interpolation inside SELECT template\n    at findUserByEmail (src/db/userQuery.ts:2:10)`,
    files: [
      {
        path: "src/db/userQuery.ts",
        content: `export function findUserByEmail(email: string) {\n  return \`SELECT id, role FROM users WHERE email = '\${email}'\`;\n}\n`,
      },
    ],
  },
  {
    id: "CP-BENCH-06",
    title: "Directory Path Traversal Escape",
    category: "security",
    severity: "high",
    primaryFile: "src/storage/pathResolver.ts",
    errorLog: `PathTraversalError: Escaped base directory via ../etc/passwd\n    at resolveUploadPath (src/storage/pathResolver.ts:2:10)`,
    files: [
      {
        path: "src/storage/pathResolver.ts",
        content: `export function resolveUploadPath(baseDir: string, userInput: string): string {\n  return \`\${baseDir}/\${userInput}\`;\n}\n`,
      },
    ],
  },
  {
    id: "CP-BENCH-07",
    title: "OS Command Injection in Shell Runner",
    category: "security",
    severity: "critical",
    primaryFile: "src/ops/shellRunner.ts",
    errorLog: `CommandInjectionAlert: Unsanitized filename interpolated into execSync\n    at inspectFile (src/ops/shellRunner.ts:3:10)`,
    files: [
      {
        path: "src/ops/shellRunner.ts",
        content: `function execSync(cmd: string) { return cmd; }\nexport function inspectFile(filename: string): string {\n  return execSync(\`wc -l \${filename}\`);\n}\n`,
      },
    ],
  },
  {
    id: "CP-BENCH-08",
    title: "Unguarded JSON.parse Worker Crash",
    category: "null-safety",
    severity: "high",
    primaryFile: "src/ingest/payloadParser.ts",
    errorLog: `SyntaxError: Expected property name or '}' in JSON at position 1\n    at parseWebhookPayload (src/ingest/payloadParser.ts:2:15)`,
    files: [
      {
        path: "src/ingest/payloadParser.ts",
        content: `export function parseWebhookPayload(raw: string): Record<string, unknown> {\n  return JSON.parse(raw) as Record<string, unknown>;\n}\n`,
      },
    ],
  },
  {
    id: "CP-BENCH-09",
    title: "Unescaped Dynamic RegExp Crash / ReDoS",
    category: "security",
    severity: "medium",
    primaryFile: "src/search/matcher.ts",
    errorLog: `SyntaxError: Invalid regular expression: /[unclosed(/: Unterminated character class\n    at matchFilter (src/search/matcher.ts:2:14)`,
    files: [
      {
        path: "src/search/matcher.ts",
        content: `export function matchFilter(query: string, text: string): boolean {\n  const re = new RegExp(query);\n  return re.test(text);\n}\n`,
      },
    ],
  },
  {
    id: "CP-BENCH-10",
    title: "Null Dereference on Missing Profile Nested Field",
    category: "null-safety",
    severity: "high",
    primaryFile: "src/auth/profileFormatter.ts",
    errorLog: `TypeError: Cannot read properties of undefined (reading 'email')\n    at formatDisplayEmail (src/auth/profileFormatter.ts:2:20)`,
    files: [
      {
        path: "src/auth/profileFormatter.ts",
        content: `export function formatDisplayEmail(profile: { email: string }): string {\n  return profile.email.trim().toLowerCase();\n}\n`,
      },
    ],
  },
];

export async function runBenchmarkSuite(): Promise<BenchmarkSuiteReport> {
  const tStartAll = performance.now();
  const results: BenchmarkCaseResult[] = [];

  for (const task of BENCHMARK_TASKS) {
    const t0 = performance.now();
    const analysis = await runAutonomousDebugPipeline({
      scenarioTitle: task.title,
      files: task.files,
      errorLog: task.errorLog,
    });

    const [baselineRun, patchedRun] = await Promise.all([
      runSandboxedVerificationAsync(
        analysis.patchedFile.originalContent,
        analysis.generatedTest.code
      ),
      runSandboxedVerificationAsync(
        analysis.patchedFile.patchedContent,
        analysis.generatedTest.code
      ),
    ]);

    const localizationHit = analysis.rootCause.primaryFile === task.primaryFile;
    const redToGreenVerified = !baselineRun.passed && patchedRun.passed;
    const tscErrorsBefore =
      analysis.compilerDiagnosticsBefore?.filter((d) => d.category === "error").length ?? 0;
    const tscErrorsAfter =
      analysis.compilerDiagnosticsAfter?.filter((d) => d.category === "error").length ?? 0;
    const passed = localizationHit && redToGreenVerified && tscErrorsAfter <= tscErrorsBefore;

    results.push({
      id: task.id,
      title: task.title,
      category: task.category,
      severity: task.severity,
      primaryFile: task.primaryFile,
      detectedFile: analysis.rootCause.primaryFile,
      localizationHit,
      baselineRedPassed: baselineRun.passed,
      patchedGreenPassed: patchedRun.passed,
      redToGreenVerified,
      tscErrorsBefore,
      tscErrorsAfter,
      securityFindingsCount: analysis.findings.length,
      latencyMs: Math.max(1, Math.round(performance.now() - t0)),
      passed,
    });
  }

  const totalCases = results.length;
  const passedCases = results.filter((r) => r.passed).length;
  const localizedCount = results.filter((r) => r.localizationHit).length;
  const redGreenCount = results.filter((r) => r.redToGreenVerified).length;
  const totalDurationMs = Math.max(1, Math.round(performance.now() - tStartAll));

  return {
    generatedAt: new Date().toISOString(),
    totalCases,
    passedCases,
    passAt1Rate: Number(((passedCases / totalCases) * 100).toFixed(1)),
    localizationAccuracy: Number(((localizedCount / totalCases) * 100).toFixed(1)),
    redToGreenRate: Number(((redGreenCount / totalCases) * 100).toFixed(1)),
    avgLatencyMs: Math.round(results.reduce((s, r) => s + r.latencyMs, 0) / totalCases),
    totalDurationMs,
    cases: results,
  };
}
