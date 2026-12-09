import ts from "typescript";
import { scanFileFindings } from "@/lib/analyzer/security-rules";
import { runVirtualTscDiagnostics } from "@/lib/analyzer/tsc-diagnostics";
import type {
  CodebaseGraph,
  CodeFile,
  GraphEdge,
  GraphNode,
  SecurityFinding,
} from "@/types/codepulse";

export { scanFileFindings };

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
    for (const part of specifier.split("/")) {
      if (part === ".") continue;
      if (part === "..") dirParts.pop();
      else dirParts.push(part);
    }
    candidateBase = dirParts.join("/");
  }

  const extensions = ["", ".ts", ".tsx", ".js", ".jsx", ".mjs", ".py", "/index.ts", "/index.tsx", "/index.js"];
  for (const ext of extensions) {
    const candidate = normalizePath(candidateBase + ext);
    if (allFiles.has(candidate)) return candidate;
  }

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
    if (ts.isImportDeclaration(node) && ts.isStringLiteral(node.moduleSpecifier)) {
      const specifier = node.moduleSpecifier.text;
      const symbols: string[] = [];
      if (node.importClause?.name) symbols.push(node.importClause.name.text);
      if (node.importClause?.namedBindings) {
        if (ts.isNamedImports(node.importClause.namedBindings)) {
          for (const el of node.importClause.namedBindings.elements) symbols.push(el.name.text);
        } else if (ts.isNamespaceImport(node.importClause.namedBindings)) {
          symbols.push(`* as ${node.importClause.namedBindings.name.text}`);
        }
      }
      imports.push({ specifier, symbols });
    }

    const modifiers = ts.canHaveModifiers(node) ? ts.getModifiers(node) : undefined;
    const isExported = modifiers?.some((m) => m.kind === ts.SyntaxKind.ExportKeyword);
    if (isExported) {
      if (ts.isFunctionDeclaration(node) && node.name) exports.push(node.name.text);
      else if (ts.isClassDeclaration(node) && node.name) exports.push(node.name.text);
      else if (ts.isInterfaceDeclaration(node) || ts.isTypeAliasDeclaration(node)) exports.push(node.name.text);
      else if (ts.isVariableStatement(node)) {
        for (const decl of node.declarationList.declarations) {
          if (ts.isIdentifier(decl.name)) exports.push(decl.name.text);
        }
      }
    }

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

  for (const line of content.split("\n")) {
    const trimmed = line.trim();
    const pyFrom = /^from\s+([\w.]+)\s+import\s+(.+)$/.exec(trimmed);
    if (pyFrom) {
      imports.push({
        specifier: `./${pyFrom[1].replace(/\./g, "/")}`,
        symbols: pyFrom[2].split(",").map((s) => s.trim()),
      });
    }
    const pyDef = /^(?:async\s+)?def\s+([a-zA-Z_]\w*)\s*\(/.exec(trimmed);
    if (pyDef && !pyDef[1].startsWith("_")) exports.push(pyDef[1]);
    const pyClass = /^class\s+([A-Z]\w*)/.exec(trimmed);
    if (pyClass) exports.push(pyClass[1]);
    if (/^(if|elif|for|while|except)\b/.test(trimmed)) complexity++;
  }

  return { imports, exports, complexity };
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

/** Computes transitive upstream callers impacted by changes to `targetFile`. */
export function computeBlastRadius(graph: CodebaseGraph, targetFile: string): string[] {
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

/** Builds a full AST dependency graph, cyclomatic metrics, security findings, and TSC diagnostics. */
export function buildCodebaseGraph(rawFiles: CodeFile[]): CodebaseGraph {
  const files = rawFiles.map((f) => ({ ...f, path: normalizePath(f.path) }));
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
        edges.push({ source: f.path, target, symbols: imp.symbols, isCircular: false });
      }
    }
  }

  const circularDependencies = findCircularDependencies(adj);
  const circularPairs = new Set<string>();
  for (const cycle of circularDependencies) {
    for (let i = 0; i < cycle.length - 1; i++) circularPairs.add(`${cycle[i]}->${cycle[i + 1]}`);
  }
  for (const edge of edges) {
    if (circularPairs.has(`${edge.source}->${edge.target}`)) edge.isCircular = true;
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

    const riskScore = Math.min(100, Math.round(details.complexity * 5 + inDeg * 12 + outDeg * 4 + severityBonus));
    const parts = f.path.split("/");

    return {
      id: f.path,
      label: parts[parts.length - 1] ?? f.path,
      directory: parts.slice(0, -1).join("/") || "root",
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
    hotspots: [...nodes].sort((a, b) => b.riskScore - a.riskScore).slice(0, 3).map((n) => n.id),
    findings: allFindings,
    compilerDiagnostics: runVirtualTscDiagnostics(files),
    metrics: {
      totalFiles: nodes.length,
      totalLoc: nodes.reduce((sum, n) => sum + n.loc, 0),
      avgComplexity:
        nodes.length > 0 ? Number((nodes.reduce((sum, n) => sum + n.complexity, 0) / nodes.length).toFixed(1)) : 0,
      maxBlastRadius: 0,
      criticalFindings: allFindings.filter((f) => f.severity === "critical" || f.severity === "high").length,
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
