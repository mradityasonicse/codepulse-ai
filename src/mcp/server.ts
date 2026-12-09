#!/usr/bin/env bun
import { reviewPullRequestDiff, runAutonomousDebugPipeline } from "@/lib/ai/agent-orchestrator";
import { buildCodebaseGraph } from "@/lib/analyzer/ast-graph";
import { runSandboxedVerificationAsync } from "@/lib/analyzer/sandbox-runner";
import { runBenchmarkSuite } from "@/lib/benchmarks/suite";
import { searchDecisionMemory, semanticSearchCodebase } from "@/lib/reposage/knowledge-core";
import { getRepoSageStore } from "@/lib/reposage/store";
import type { CodeFile } from "@/types/codepulse";

interface JsonRpcRequest {
  jsonrpc: "2.0";
  id?: string | number | null;
  method: string;
  params?: Record<string, unknown>;
}

const TOOLS = [
  {
    name: "codepulse_analyze_repo",
    description:
      "Build TypeScript AST dependency graph, detect circular dependencies, compute blast radius, run virtual tsc diagnostics, and scan OWASP security findings.",
    inputSchema: {
      type: "object",
      properties: {
        files: {
          type: "array",
          items: {
            type: "object",
            properties: {
              path: { type: "string" },
              content: { type: "string" },
            },
            required: ["path", "content"],
          },
        },
      },
      required: ["files"],
    },
  },
  {
    name: "codepulse_debug_and_verify",
    description:
      "Localize root cause, synthesize a minimal surgical patch + regression test, and prove RED->GREEN execution inside an isolated node:vm sandbox.",
    inputSchema: {
      type: "object",
      properties: {
        files: {
          type: "array",
          items: {
            type: "object",
            properties: {
              path: { type: "string" },
              content: { type: "string" },
            },
            required: ["path", "content"],
          },
        },
        errorLog: { type: "string" },
      },
      required: ["files", "errorLog"],
    },
  },
  {
    name: "codepulse_review_diff",
    description: "Audit a unified git diff for security, correctness, and architecture findings (M4 Reviewer).",
    inputSchema: {
      type: "object",
      properties: {
        diffText: { type: "string" },
      },
      required: ["diffText"],
    },
  },
  {
    name: "codepulse_semantic_search",
    description: "Search AST-chunked workspace symbols using dense semantic vector cosine similarity (M1 Knowledge Core).",
    inputSchema: {
      type: "object",
      properties: {
        files: {
          type: "array",
          items: {
            type: "object",
            properties: {
              path: { type: "string" },
              content: { type: "string" },
            },
            required: ["path", "content"],
          },
        },
        query: { type: "string" },
        topK: { type: "number" },
      },
      required: ["files", "query"],
    },
  },
  {
    name: "codepulse_decision_memory",
    description: "Query RepoSage episodic decision memory for prior approved/rejected architectural resolutions.",
    inputSchema: {
      type: "object",
      properties: {
        query: { type: "string" },
      },
    },
  },
  {
    name: "codepulse_run_benchmarks",
    description: "Execute the 10-case empirical SWE & AppSec RED->GREEN verification benchmark suite.",
    inputSchema: {
      type: "object",
      properties: {},
    },
  },
];

function send(msg: Record<string, unknown>) {
  process.stdout.write(`${JSON.stringify(msg)}\n`);
}

async function handleToolCall(name: string, args: Record<string, unknown>) {
  if (name === "codepulse_analyze_repo") {
    const files = (args.files ?? []) as CodeFile[];
    const graph = buildCodebaseGraph(files);
    return { content: [{ type: "text", text: JSON.stringify(graph, null, 2) }] };
  }
  if (name === "codepulse_debug_and_verify") {
    const files = (args.files ?? []) as CodeFile[];
    const errorLog = String(args.errorLog ?? "");
    const analysis = await runAutonomousDebugPipeline({ files, errorLog });
    const [baseline, patched] = await Promise.all([
      runSandboxedVerificationAsync(analysis.patchedFile.originalContent, analysis.generatedTest.code),
      runSandboxedVerificationAsync(analysis.patchedFile.patchedContent, analysis.generatedTest.code),
    ]);
    return {
      content: [{ type: "text", text: JSON.stringify({ analysis, verification: { baseline, patched } }, null, 2) }],
    };
  }
  if (name === "codepulse_review_diff") {
    const review = reviewPullRequestDiff(String(args.diffText ?? ""));
    return { content: [{ type: "text", text: JSON.stringify(review, null, 2) }] };
  }
  if (name === "codepulse_semantic_search") {
    const files = (args.files ?? []) as CodeFile[];
    const query = String(args.query ?? "");
    const topK = typeof args.topK === "number" ? args.topK : 5;
    const hits = semanticSearchCodebase(files, query, topK);
    return { content: [{ type: "text", text: JSON.stringify(hits, null, 2) }] };
  }
  if (name === "codepulse_decision_memory") {
    const store = getRepoSageStore();
    const hits = searchDecisionMemory(store.decisions, String(args.query ?? ""), 5);
    return { content: [{ type: "text", text: JSON.stringify(hits, null, 2) }] };
  }
  if (name === "codepulse_run_benchmarks") {
    const report = await runBenchmarkSuite();
    return { content: [{ type: "text", text: JSON.stringify(report, null, 2) }] };
  }
  throw new Error(`Unknown tool: ${name}`);
}

async function processLine(line: string) {
  const trimmed = line.trim();
  if (!trimmed) return;
  let req: JsonRpcRequest;
  try {
    req = JSON.parse(trimmed) as JsonRpcRequest;
  } catch {
    return;
  }

  if (req.id === undefined) return; // Notification

  try {
    if (req.method === "initialize") {
      send({
        jsonrpc: "2.0",
        id: req.id,
        result: {
          protocolVersion: "2024-11-05",
          capabilities: { tools: {} },
          serverInfo: { name: "codepulse-ai-mcp", version: "1.0.0" },
        },
      });
      return;
    }
    if (req.method === "tools/list") {
      send({ jsonrpc: "2.0", id: req.id, result: { tools: TOOLS } });
      return;
    }
    if (req.method === "tools/call") {
      const params = req.params ?? {};
      const name = String(params.name ?? "");
      const args = (params.arguments ?? {}) as Record<string, unknown>;
      const result = await handleToolCall(name, args);
      send({ jsonrpc: "2.0", id: req.id, result });
      return;
    }
    send({
      jsonrpc: "2.0",
      id: req.id,
      error: { code: -32601, message: `Method not found: ${req.method}` },
    });
  } catch (err) {
    send({
      jsonrpc: "2.0",
      id: req.id,
      error: { code: -32000, message: err instanceof Error ? err.message : String(err) },
    });
  }
}

let buffer = "";
process.stdin.setEncoding("utf8");
process.stdin.on("data", (chunk: string) => {
  buffer += chunk;
  const lines = buffer.split("\n");
  buffer = lines.pop() ?? "";
  for (const line of lines) {
    void processLine(line);
  }
});
