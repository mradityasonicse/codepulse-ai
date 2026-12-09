import ts from "typescript";
import { runVirtualTscDiagnostics } from "@/lib/analyzer/tsc-diagnostics";
import type {
  CodebaseGraph,
  CodeFile,
  GraphEdge,
  GraphNode,
  SecurityFinding,
} from "@/types/codepulse";

function inferLanguage(path: string, explicit?: string): string {
  if (explicit) return explicit;
  const lower = path.toLowerCase();
  if (lower.endsWith(".ts") || lower.endsWith(".tsx")) return "typescript";
  if (lower.endsWith(".js") || lower.endsWith(".jsx") || lower.endsWith(".mjs")) return "javascript";
  if (lower.endsWith(".py")) return "python";
  if (lower.endsWith(".json")) return "json";
  return "other";
}

function normalizePath(p: string): string {
  return p.replace(/\\/g, "/").replace(/^\.\//, "");
}

function resolveImportPath(fromFile: string, specifier: string, allFiles: Set<string>): string | null {
  if (!specifier.startsWith(".") && !specifier.startsWith("@/")) {
    return null;
  }

  let candidateBase = "";
  if (specifier.startsWith("@/")) {
    candidateBase = `src/${specifier.slice(2)}`;
  } else {
    const dirParts = normalizePath(fromFile).split("/");
    dirParts.pop();
    const specParts = specifier.split("/");
    for (const part of specParts) {
      if (part === ".") continue;
      if (part === "..") {
        dirParts.pop();
      } else {
        dirParts.push(part);
      }
    }
    candidateBase = dirParts.join("/");
  }

  const extensions = ["", ".ts", ".tsx", ".js", ".jsx", ".mjs", ".py", "/index.ts", "/index.tsx", "/index.js"];
  for (const ext of extensions) {
    const candidate = normalizePath(candidateBase + ext);
    if (allFiles.has(candidate)) {
      return candidate;
    }
  }

  // Try matching suffix if project has no src/ prefix
  if (specifier.startsWith("@/")) {
    const bare = specifier.slice(2);
    for (const ext of extensions) {
      const candidate = normalizePath(bare + ext);
      if (allFiles.has(candidate)) return candidate;
    }
  }

  return null;
}

interface ParsedFileDetails {
  imports: Array<{ specifier: string; symbols: string[] }>;
  exports: string[];
  complexity: number;
}

function analyzeTypeScriptAst(filePath: string, content: string): ParsedFileDetails {
  const scriptKind = filePath.endsWith(".tsx")
    ? ts.ScriptKind.TSX
    : filePath.endsWith(".jsx")
      ? ts.ScriptKind.JSX
      : filePath.endsWith(".js") || filePath.endsWith(".mjs")
        ? ts.ScriptKind.JS
        : ts.ScriptKind.TS;

  const sourceFile = ts.createSourceFile(filePath, content, ts.ScriptTarget.Latest, true, scriptKind);
  const imports: Array<{ specifier: string; symbols: string[] }> = [];
  const exports: string[] = [];
  let complexity = 1;

  function visit(node: ts.Node) {
    // Imports
    if (ts.isImportDeclaration(node) && ts.isStringLiteral(node.moduleSpecifier)) {
      const specifier = node.moduleSpecifier.text;
      const symbols: string[] = [];
      if (node.importClause?.name) {
        symbols.push(node.importClause.name.text);
      }
      if (node.importClause?.namedBindings) {
        if (ts.isNamedImports(node.importClause.namedBindings)) {
          for (const el of node.importClause.namedBindings.elements) {
            symbols.push(el.name.text);
          }
        } else if (ts.isNamespaceImport(node.importClause.namedBindings)) {
          symbols.push(`* as ${node.importClause.namedBindings.name.text}`);
        }
      }
      imports.push({ specifier, symbols });
    }

    // Export declarations / modifiers
    const modifiers = ts.canHaveModifiers(node) ? ts.getModifiers(node) : undefined;
    const isExported = modifiers?.some((m) => m.kind === ts.SyntaxKind.ExportKeyword);
    if (isExported) {
      if (ts.isFunctionDeclaration(node) && node.name) {
        exports.push(node.name.text);
      } else if (ts.isClassDeclaration(node) && node.name) {
        exports.push(node.name.text);
      } else if (ts.isInterfaceDeclaration(node) || ts.isTypeAliasDeclaration(node)) {
        exports.push(node.name.text);
      } else if (ts.isVariableStatement(node)) {
        for (const decl of node.declarationList.declarations) {
          if (ts.isIdentifier(decl.name)) {
            exports.push(decl.name.text);
          }
        }
      }
    }

    // Cyclomatic complexity branches
    if (
      ts.isIfStatement(node) ||
      ts.isConditionalExpression(node) ||
      ts.isForStatement(node) ||
      ts.isForInStatement(node) ||
      ts.isForOfStatement(node) ||
      ts.isWhileStatement(node) ||
      ts.isDoStatement(node) ||
      ts.isCatchClause(node) ||
      ts.isCaseClause(node)
    ) {
      complexity++;
    } else if (ts.isBinaryExpression(node)) {
      const op = node.operatorToken.kind;
      if (
        op === ts.SyntaxKind.AmpersandAmpersandToken ||
        op === ts.SyntaxKind.BarBarToken ||
        op === ts.SyntaxKind.QuestionQuestionToken
      ) {
        complexity++;
      }
    }

    ts.forEachChild(node, visit);
  }

  visit(sourceFile);
  return { imports, exports, complexity };
}

function analyzePythonOrGeneric(content: string): ParsedFileDetails {
  const imports: Array<{ specifier: string; symbols: string[] }> = [];
  const exports: string[] = [];
  let complexity = 1;

  const lines = content.split("\n");
  for (const line of lines) {
    const trimmed = line.trim();
    const pyFrom = /^from\s+([\w.]+)\s+import\s+(.+)$/.exec(trimmed);
    if (pyFrom) {
      imports.push({
        specifier: `./${pyFrom[1].replace(/\./g, "/")}`,
        symbols: pyFrom[2].split(",").map((s) => s.trim()),
      });
    }
    const pyDef = /^(?:async\s+)?def\s+([a-zA-Z_]\w*)\s*\(/.exec(trimmed);
    if (pyDef && !pyDef[1].startsWith("_")) {
      exports.push(pyDef[1]);
    }
    const pyClass = /^class\s+([A-Z]\w*)/.exec(trimmed);
    if (pyClass) exports.push(pyClass[1]);

    if (/^(if|elif|for|while|except)\b/.test(trimmed)) complexity++;
  }

  return { imports, exports, complexity };
}

interface SecurityRule {
  ruleId: string;
  severity: SecurityFinding["severity"];
  title: string;
  description: string;
  remediation: string;
  pattern: RegExp;
}

const SECURITY_RULES: SecurityRule[] = [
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

export function scanFileFindings(file: CodeFile): SecurityFinding[] {
  const findings: SecurityFinding[] = [];
  const lines = file.content.split("\n");

  lines.forEach((lineText, idx) => {
    const trimmed = lineText.trim();
    if (trimmed.startsWith("//") || trimmed.startsWith("*")) return;

    for (const rule of SECURITY_RULES) {
      if (rule.ruleId === "CP-REL-002") continue; // Multi-line rule handled below
      if (rule.ruleId === "CP-REL-003") {
        // Check if nearby lines have try {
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

  // Check multi-line async race heuristic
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

function findCircularDependencies(adj: Map<string, string[]>): string[][] {
  const visited = new Set<string>();
  const stack = new Set<string>();
  const path: string[] = [];
  const cycles: string[][] = [];
  const seenSignatures = new Set<string>();

  function dfs(node: string) {
    visited.add(node);
    stack.add(node);
    path.push(node);

    for (const neighbor of adj.get(node) ?? []) {
      if (!visited.has(neighbor)) {
        dfs(neighbor);
      } else if (stack.has(neighbor)) {
        const idx = path.indexOf(neighbor);
        if (idx !== -1) {
          const cycle = [...path.slice(idx), neighbor];
          const sig = [...cycle.slice(0, -1)].sort().join("->");
          if (!seenSignatures.has(sig)) {
            seenSignatures.add(sig);
            cycles.push(cycle);
          }
        }
      }
    }

    path.pop();
    stack.delete(node);
  }

  for (const node of adj.keys()) {
    if (!visited.has(node)) dfs(node);
  }

  return cycles;
}

export function computeBlastRadius(graph: CodebaseGraph, targetFile: string): string[] {
  // Reverse adjacency: who depends on targetFile (directly or transitively)
  const reverseAdj = new Map<string, string[]>();
  for (const edge of graph.edges) {
    const list = reverseAdj.get(edge.target) ?? [];
    list.push(edge.source);
    reverseAdj.set(edge.target, list);
  }

  const visited = new Set<string>([targetFile]);
  const queue = [targetFile];
  const impacted: string[] = [];

  while (queue.length > 0) {
    const curr = queue.shift()!;
    for (const caller of reverseAdj.get(curr) ?? []) {
      if (!visited.has(caller)) {
        visited.add(caller);
        impacted.push(caller);
        queue.push(caller);
      }
    }
  }

  return impacted;
}

export function buildCodebaseGraph(rawFiles: CodeFile[]): CodebaseGraph {
  const files = rawFiles.map((f) => ({
    ...f,
    path: normalizePath(f.path),
  }));
  const fileSet = new Set(files.map((f) => f.path));

  const parsedMap = new Map<string, ParsedFileDetails>();
  const allFindings: SecurityFinding[] = [];
  const edges: GraphEdge[] = [];
  const adj = new Map<string, string[]>();

  for (const f of files) {
    adj.set(f.path, []);
    const lang = inferLanguage(f.path, f.language);
    const details =
      lang === "typescript" || lang === "javascript"
        ? analyzeTypeScriptAst(f.path, f.content)
        : analyzePythonOrGeneric(f.content);

    parsedMap.set(f.path, details);
    allFindings.push(...scanFileFindings(f));
  }

  for (const f of files) {
    const details = parsedMap.get(f.path)!;
    for (const imp of details.imports) {
      const target = resolveImportPath(f.path, imp.specifier, fileSet);
      if (target && target !== f.path) {
        adj.get(f.path)!.push(target);
        edges.push({
          source: f.path,
          target,
          symbols: imp.symbols,
          isCircular: false,
        });
      }
    }
  }

  const circularDependencies = findCircularDependencies(adj);
  const circularPairs = new Set<string>();
  for (const cycle of circularDependencies) {
    for (let i = 0; i < cycle.length - 1; i++) {
      circularPairs.add(`${cycle[i]}->${cycle[i + 1]}`);
    }
  }
  for (const edge of edges) {
    if (circularPairs.has(`${edge.source}->${edge.target}`)) {
      edge.isCircular = true;
    }
  }

  const inDegreeMap = new Map<string, number>();
  const outDegreeMap = new Map<string, number>();
  for (const edge of edges) {
    outDegreeMap.set(edge.source, (outDegreeMap.get(edge.source) ?? 0) + 1);
    inDegreeMap.set(edge.target, (inDegreeMap.get(edge.target) ?? 0) + 1);
  }

  const nodes: GraphNode[] = files.map((f) => {
    const details = parsedMap.get(f.path)!;
    const loc = f.content.split("\n").length;
    const inDeg = inDegreeMap.get(f.path) ?? 0;
    const outDeg = outDegreeMap.get(f.path) ?? 0;
    const fileFindings = allFindings.filter((fd) => fd.file === f.path);
    const severityBonus = fileFindings.reduce((acc, fd) => {
      if (fd.severity === "critical") return acc + 25;
      if (fd.severity === "high") return acc + 15;
      if (fd.severity === "medium") return acc + 8;
      return acc + 3;
    }, 0);

    const riskScore = Math.min(
      100,
      Math.round(details.complexity * 5 + inDeg * 12 + outDeg * 4 + severityBonus)
    );
    const parts = f.path.split("/");
    const label = parts[parts.length - 1] ?? f.path;
    const directory = parts.slice(0, -1).join("/") || "root";

    return {
      id: f.path,
      label,
      directory,
      language: inferLanguage(f.path, f.language),
      loc,
      complexity: details.complexity,
      exports: details.exports,
      imports: details.imports.map((i) => i.specifier),
      inDegree: inDeg,
      outDegree: outDeg,
      riskScore,
      findingsCount: fileFindings.length,
    };
  });

  const graph: CodebaseGraph = {
    nodes,
    edges,
    circularDependencies,
    hotspots: [...nodes]
      .sort((a, b) => b.riskScore - a.riskScore)
      .slice(0, 3)
      .map((n) => n.id),
    findings: allFindings,
    compilerDiagnostics: runVirtualTscDiagnostics(files),
    metrics: {
      totalFiles: nodes.length,
      totalLoc: nodes.reduce((sum, n) => sum + n.loc, 0),
      avgComplexity:
        nodes.length > 0
          ? Number((nodes.reduce((sum, n) => sum + n.complexity, 0) / nodes.length).toFixed(1))
          : 0,
      maxBlastRadius: 0,
      criticalFindings: allFindings.filter(
        (f) => f.severity === "critical" || f.severity === "high"
      ).length,
    },
  };

  let maxRadius = 0;
  for (const node of nodes) {
    const r = computeBlastRadius(graph, node.id).length;
    if (r > maxRadius) maxRadius = r;
  }
  graph.metrics.maxBlastRadius = maxRadius;

  return graph;
}
