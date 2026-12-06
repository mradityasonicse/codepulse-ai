import ts from "typescript";
import { buildCodebaseGraph, computeBlastRadius } from "@/lib/analyzer/ast-graph";
import type { CodeFile, CodebaseGraph } from "@/types/codepulse";
import type { DecisionMemoryRecord, SemanticChunkHit } from "@/types/reposage";

interface CodeChunk {
  id: string;
  file: string;
  symbol: string;
  startLine: number;
  endLine: number;
  text: string;
  vector: Map<string, number>;
}

const TOKEN_RE = /[a-zA-Z_][a-zA-Z0-9_]{1,}/g;

function tokenizeForEmbedding(text: string): Map<string, number> {
  const counts = new Map<string, number>();
  const rawTokens = text.match(TOKEN_RE) ?? [];
  for (const raw of rawTokens) {
    // Split camelCase / PascalCase into sub-tokens for stronger semantic recall
    const parts = raw
      .replace(/([a-z])([A-Z])/g, "$1 $2")
      .toLowerCase()
      .split(/[\s_]+/)
      .filter((p) => p.length >= 2);
    for (const part of parts) {
      counts.set(part, (counts.get(part) ?? 0) + 1);
    }
    const lower = raw.toLowerCase();
    if (lower.length >= 2) {
      counts.set(lower, (counts.get(lower) ?? 0) + 1);
    }
  }
  // L2 normalize
  let normSq = 0;
  for (const v of counts.values()) normSq += v * v;
  const norm = Math.sqrt(normSq) || 1;
  const vec = new Map<string, number>();
  for (const [k, v] of counts.entries()) {
    vec.set(k, v / norm);
  }
  return vec;
}

function cosineSimilarity(a: Map<string, number>, b: Map<string, number>): number {
  let dot = 0;
  for (const [k, v] of a.entries()) {
    const bv = b.get(k);
    if (bv !== undefined) dot += v * bv;
  }
  return Number(dot.toFixed(4));
}

export function chunkCodeFiles(files: CodeFile[]): CodeChunk[] {
  const chunks: CodeChunk[] = [];
  for (const file of files) {
    const lines = file.content.split(/\r?\n/);
    if (file.path.endsWith(".ts") || file.path.endsWith(".tsx") || file.path.endsWith(".js")) {
      const sf = ts.createSourceFile(file.path, file.content, ts.ScriptTarget.Latest, true);
      let addedAstChunk = false;
      sf.forEachChild((node) => {
        if (
          ts.isFunctionDeclaration(node) ||
          ts.isClassDeclaration(node) ||
          ts.isInterfaceDeclaration(node) ||
          ts.isVariableStatement(node)
        ) {
          const startLine = sf.getLineAndCharacterOfPosition(node.getStart(sf)).line + 1;
          const endLine = sf.getLineAndCharacterOfPosition(node.getEnd()).line + 1;
          let symbol = "module_block";
          if ((ts.isFunctionDeclaration(node) || ts.isClassDeclaration(node) || ts.isInterfaceDeclaration(node)) && node.name) {
            symbol = node.name.text;
          } else if (ts.isVariableStatement(node)) {
            const firstDecl = node.declarationList.declarations[0];
            if (firstDecl && ts.isIdentifier(firstDecl.name)) {
              symbol = firstDecl.name.text;
            }
          }
          const snippet = lines.slice(startLine - 1, endLine).join("\n");
          chunks.push({
            id: `${file.path}:${symbol}:${startLine}`,
            file: file.path,
            symbol,
            startLine,
            endLine,
            text: `${file.path} ${symbol}\n${snippet}`,
            vector: tokenizeForEmbedding(`${file.path} ${symbol} ${snippet}`),
          });
          addedAstChunk = true;
        }
      });
      if (!addedAstChunk && lines.length > 0) {
        chunks.push({
          id: `${file.path}:module:1`,
          file: file.path,
          symbol: "module",
          startLine: 1,
          endLine: lines.length,
          text: file.content,
          vector: tokenizeForEmbedding(`${file.path} ${file.content}`),
        });
      }
    } else {
      const snippet = lines.slice(0, 60).join("\n");
      chunks.push({
        id: `${file.path}:file:1`,
        file: file.path,
        symbol: file.path.split("/").pop() ?? "file",
        startLine: 1,
        endLine: Math.min(lines.length, 60),
        text: snippet,
        vector: tokenizeForEmbedding(`${file.path} ${snippet}`),
      });
    }
  }
  return chunks;
}

/**
 * M1 Mode 1: Exact symbol lookup across indexed files.
 */
export function lookupSymbol(files: CodeFile[], symbolQuery: string): SemanticChunkHit[] {
  const q = symbolQuery.trim().toLowerCase();
  if (!q) return [];
  const chunks = chunkCodeFiles(files);
  return chunks
    .filter((c) => c.symbol.toLowerCase().includes(q) || c.text.toLowerCase().includes(q))
    .slice(0, 8)
    .map((c) => ({
      id: c.id,
      file: c.file,
      symbol: c.symbol,
      startLine: c.startLine,
      endLine: c.endLine,
      score: c.symbol.toLowerCase() === q ? 1 : 0.85,
      snippet: c.text.split("\n").slice(0, 8).join("\n"),
    }));
}

/**
 * M1 Mode 2: Graph neighbourhood (callers, callees, blast radius).
 */
export function getGraphNeighbourhood(graph: CodebaseGraph, targetFile: string) {
  const node = graph.nodes.find((n) => n.id === targetFile);
  const callers = graph.edges.filter((e) => e.target === targetFile).map((e) => e.source);
  const callees = graph.edges.filter((e) => e.source === targetFile).map((e) => e.target);
  const blastRadius = computeBlastRadius(graph, targetFile);
  return {
    targetFile,
    found: Boolean(node),
    exports: node?.exports ?? [],
    callers,
    callees,
    blastRadius,
  };
}

/**
 * M1 Mode 3: Dense vector semantic search over chunked codebase.
 */
export function semanticSearchCodebase(
  files: CodeFile[],
  query: string,
  topK = 5
): SemanticChunkHit[] {
  const qVec = tokenizeForEmbedding(query);
  if (qVec.size === 0) return [];
  const chunks = chunkCodeFiles(files);
  return chunks
    .map((c) => ({
      id: c.id,
      file: c.file,
      symbol: c.symbol,
      startLine: c.startLine,
      endLine: c.endLine,
      score: cosineSimilarity(qVec, c.vector),
      snippet: c.text.split("\n").slice(0, 10).join("\n"),
    }))
    .filter((hit) => hit.score > 0.05)
    .sort((a, b) => b.score - a.score)
    .slice(0, topK);
}

/**
 * Episodic Decision Memory retrieval using vector similarity over historical plan/incident records.
 */
export function searchDecisionMemory(
  records: DecisionMemoryRecord[],
  query: string,
  topK = 5
): Array<DecisionMemoryRecord & { similarity: number }> {
  const trimmed = query.trim();
  if (!trimmed) {
    return records.slice(0, topK).map((r) => ({ ...r, similarity: 1 }));
  }
  const qVec = tokenizeForEmbedding(trimmed);
  return records
    .map((r) => {
      const doc = `${r.issueTitle} ${r.category} ${r.rootCauseSummary} ${r.resolutionSummary} ${r.reason} ${r.tags.join(" ")} ${r.filesTouched.join(" ")}`;
      const sim = cosineSimilarity(qVec, tokenizeForEmbedding(doc));
      return { ...r, similarity: sim };
    })
    .filter((r) => r.similarity > 0.06)
    .sort((a, b) => b.similarity - a.similarity)
    .slice(0, topK);
}

export function detectRepoLicense(files: CodeFile[]): string {
  const licenseFile = files.find((f) => /license/i.test(f.path));
  if (licenseFile) {
    if (/MIT License/i.test(licenseFile.content)) return "MIT";
    if (/Apache License/i.test(licenseFile.content)) return "Apache-2.0";
    if (/GNU GENERAL PUBLIC LICENSE/i.test(licenseFile.content)) return "GPL-3.0 (Restricted Flag)";
    return "Custom License File";
  }
  const allText = files.slice(0, 10).map((f) => f.content).join("\n");
  if (/SPDX-License-Identifier:\s*MIT/i.test(allText)) return "MIT";
  if (/SPDX-License-Identifier:\s*Apache-2\.0/i.test(allText)) return "Apache-2.0";
  return "MIT (Workspace Default)";
}

export function inspectIndexStatus(repo: string, files: CodeFile[]) {
  const graph = buildCodebaseGraph(files);
  const chunks = chunkCodeFiles(files);
  const totalSymbols = graph.nodes.reduce((acc, n) => acc + n.exports.length, 0);
  return {
    repo,
    freshness: "fresh" as const,
    indexedAt: new Date().toISOString(),
    totalFiles: graph.metrics.totalFiles,
    totalLoc: graph.metrics.totalLoc,
    totalSymbols,
    vectorChunks: chunks.length,
    circularDependencies: graph.circularDependencies.length,
    licenseDetected: detectRepoLicense(files),
  };
}
