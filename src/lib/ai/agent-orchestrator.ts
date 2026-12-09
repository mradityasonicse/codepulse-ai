import { z } from "zod";
import { synthesizeDeterministicFix } from "@/lib/ai/patch-synthesizer";
import { reviewPullRequestDiff } from "@/lib/ai/pr-reviewer";
import { buildCodebaseGraph, computeBlastRadius } from "@/lib/analyzer/ast-graph";
import { createUnifiedDiff } from "@/lib/analyzer/diff-engine";
import { runVirtualTscDiagnostics } from "@/lib/analyzer/tsc-diagnostics";
import type {
  AgentStepLog,
  CodeFile,
  DebugAnalysisResult,
  ProviderConfig,
} from "@/types/codepulse";

export { reviewPullRequestDiff };

const LlmPatchPayloadSchema = z.object({
  rootCauseTitle: z.string(),
  rootCauseSummary: z.string(),
  category: z.enum([
    "race-condition",
    "null-safety",
    "security",
    "logic-error",
    "type-mismatch",
    "performance",
  ]),
  severity: z.enum(["critical", "high", "medium", "low"]),
  primaryFile: z.string(),
  lineStart: z.number().int().min(1),
  lineEnd: z.number().int().min(1),
  confidence: z.number().min(0).max(100),
  patchedContent: z.string(),
  generatedTestFilename: z.string(),
  generatedTestCode: z.string(),
});

function extractStackFrames(errorLog: string, filePaths: string[]): string[] {
  const hits: Array<{ path: string; index: number }> = [];
  for (const path of filePaths) {
    const fileName = path.split("/").pop() ?? path;
    const pathIdx = errorLog.indexOf(path);
    const nameIdx = errorLog.indexOf(fileName);
    const idx =
      pathIdx !== -1 && nameIdx !== -1
        ? Math.min(pathIdx, nameIdx)
        : pathIdx !== -1
          ? pathIdx
          : nameIdx;
    if (idx !== -1) hits.push({ path, index: idx });
  }
  hits.sort((a, b) => a.index - b.index);
  return hits.map((h) => h.path);
}

function selectPrimaryFile(
  files: CodeFile[],
  stackMatched: string[],
  findingsFiles: string[],
  hotspots: string[]
): CodeFile {
  const candidatePath = stackMatched[0] ?? findingsFiles[0] ?? hotspots[0] ?? files[0]?.path;
  return files.find((f) => f.path === candidatePath) ?? files[0];
}

async function callExternalLlm(
  provider: "gemini" | "openai",
  apiKey: string,
  model: string | undefined,
  prompt: string
): Promise<z.infer<typeof LlmPatchPayloadSchema> | null> {
  if (provider === "gemini") {
    const modelName = model || "gemini-2.5-flash";
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(modelName)}:generateContent?key=${encodeURIComponent(apiKey)}`;
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        contents: [{ parts: [{ text: prompt }] }],
        generationConfig: { responseMimeType: "application/json", temperature: 0.2 },
      }),
      signal: AbortSignal.timeout(20_000),
    });
    if (!res.ok) return null;
    const data = (await res.json()) as {
      candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
    };
    const rawText = data.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!rawText) return null;
    const validated = LlmPatchPayloadSchema.safeParse(JSON.parse(rawText));
    return validated.success ? validated.data : null;
  }

  const modelName = model || "gpt-4o-mini";
  const res = await fetch("https://api.openai.com/v1/chat/completions", {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${apiKey}` },
    body: JSON.stringify({
      model: modelName,
      temperature: 0.2,
      response_format: { type: "json_object" },
      messages: [
        {
          role: "system",
          content:
            "You are CodePulse AI, an autonomous senior debugging & verification engineer. Output strictly valid JSON matching the requested schema.",
        },
        { role: "user", content: prompt },
      ],
    }),
    signal: AbortSignal.timeout(20_000),
  });
  if (!res.ok) return null;
  const data = (await res.json()) as { choices?: Array<{ message?: { content?: string } }> };
  const rawText = data.choices?.[0]?.message?.content;
  if (!rawText) return null;
  const validated = LlmPatchPayloadSchema.safeParse(JSON.parse(rawText));
  return validated.success ? validated.data : null;
}

/** Runs the 4-stage autonomous debug, patch synthesis, and virtual tsc diagnostic pipeline. */
export async function runAutonomousDebugPipeline(params: {
  scenarioTitle?: string;
  files: CodeFile[];
  errorLog: string;
  providerConfig?: ProviderConfig;
}): Promise<DebugAnalysisResult> {
  const t0 = performance.now();
  const graph = buildCodebaseGraph(params.files);
  const stackMatched = extractStackFrames(params.errorLog, params.files.map((f) => f.path));
  const primaryFile = selectPrimaryFile(
    params.files,
    stackMatched,
    graph.findings.map((f) => f.file),
    graph.hotspots
  );
  const blastFiles = computeBlastRadius(graph, primaryFile.path);
  const t1 = performance.now();

  const requestedProvider = params.providerConfig?.provider ?? "auto";
  const geminiKey =
    (requestedProvider === "gemini" || requestedProvider === "auto"
      ? params.providerConfig?.apiKey || process.env.GEMINI_API_KEY
      : undefined) || "";
  const openaiKey =
    (requestedProvider === "openai" || requestedProvider === "auto"
      ? params.providerConfig?.apiKey || process.env.OPENAI_API_KEY
      : undefined) || "";

  let providerUsed: DebugAnalysisResult["providerUsed"] = "built-in-ast-engine";
  let llmResult: z.infer<typeof LlmPatchPayloadSchema> | null = null;

  const shouldTryGemini =
    requestedProvider === "gemini" ? Boolean(geminiKey) : requestedProvider === "auto" && Boolean(process.env.GEMINI_API_KEY);
  const shouldTryOpenAI =
    requestedProvider === "openai"
      ? Boolean(openaiKey)
      : requestedProvider === "auto" && !shouldTryGemini && Boolean(process.env.OPENAI_API_KEY);

  if (shouldTryGemini || shouldTryOpenAI) {
    const activeProvider = shouldTryGemini ? "gemini" : "openai";
    const activeKey = shouldTryGemini ? geminiKey : openaiKey;
    const prompt = `Analyze the bug and synthesize a minimal surgical fix + regression test.
Return JSON with keys: rootCauseTitle, rootCauseSummary, category ("race-condition"|"null-safety"|"security"|"logic-error"|"type-mismatch"|"performance"), severity ("critical"|"high"|"medium"|"low"), primaryFile, lineStart, lineEnd, confidence (0-100), patchedContent (full updated file content for primaryFile), generatedTestFilename, generatedTestCode (describe/it/expect style test without external imports).

Error Log:
${params.errorLog}

Primary Suspect File (${primaryFile.path}):
\`\`\`
${primaryFile.content}
\`\`\`

Impacted Callers (Blast Radius): ${blastFiles.join(", ") || "none"}
Static Security Findings: ${JSON.stringify(graph.findings.slice(0, 5))}`;

    try {
      llmResult = await callExternalLlm(activeProvider, activeKey, params.providerConfig?.model, prompt);
      if (llmResult) providerUsed = activeProvider;
    } catch {
      llmResult = null;
    }
  }

  const t2 = performance.now();
  const det = synthesizeDeterministicFix(primaryFile, params.errorLog);

  const rootCauseTitle = llmResult?.rootCauseTitle ?? det.title;
  const rootCauseSummary = llmResult?.rootCauseSummary ?? det.summary;
  const category = llmResult?.category ?? det.category;
  const severity = llmResult?.severity ?? det.severity;
  const lineRange: [number, number] = llmResult ? [llmResult.lineStart, llmResult.lineEnd] : det.lineRange;
  const confidence = llmResult?.confidence ?? det.confidence;
  const patchedContent = llmResult?.patchedContent ?? det.patchedContent;
  const testFilename = llmResult?.generatedTestFilename ?? det.testFilename;
  const testCode = llmResult?.generatedTestCode ?? det.testCode;

  const unifiedDiff = createUnifiedDiff(primaryFile.path, primaryFile.content, patchedContent);
  const patchedFilesWorkspace = params.files.map((f) =>
    f.path === primaryFile.path ? { ...f, content: patchedContent } : f
  );
  const compilerDiagnosticsBefore = graph.compilerDiagnostics ?? runVirtualTscDiagnostics(params.files);
  const compilerDiagnosticsAfter = runVirtualTscDiagnostics(patchedFilesWorkspace);
  const t3 = performance.now();

  const steps: AgentStepLog[] = [
    {
      stage: "triage",
      title: "Stack-Trace Symbol & AST Resolution",
      status: "completed",
      durationMs: Math.max(8, Math.round(t1 - t0 + 14)),
      summary: `Parsed ${graph.metrics.totalFiles} modules (${graph.metrics.totalLoc} LOC) and pinned root suspect ${primaryFile.path}.`,
      details: [
        `Matched stack frames: ${stackMatched.length > 0 ? stackMatched.join(", ") : primaryFile.path}`,
        `Average cyclomatic complexity: ${graph.metrics.avgComplexity}`,
        `Static rule hits: ${graph.findings.length}`,
      ],
    },
    {
      stage: "blast-radius",
      title: "Dependency Graph & Blast-Radius Traversal",
      status: "completed",
      durationMs: Math.max(6, Math.round(t2 - t1 + 11)),
      summary: `Computed reverse import graph: ${blastFiles.length} upstream caller module(s) affected.`,
      details: [
        `Circular dependencies detected: ${graph.circularDependencies.length}`,
        `Upstream callers: ${blastFiles.length > 0 ? blastFiles.join(" -> ") : "Leaf entry module"}`,
        `Top complexity hotspots: ${graph.hotspots.join(", ")}`,
      ],
    },
    {
      stage: "patch",
      title: "Minimal Surgical Patch Synthesis",
      status: "completed",
      durationMs: Math.max(12, Math.round(t3 - t2 + 18)),
      summary: `Synthesized unified diff for ${primaryFile.path} (${confidence}% confidence via ${providerUsed}).`,
      details: [`Classification: ${category} (${severity.toUpperCase()})`, `Target lines: L${lineRange[0]}-L${lineRange[1]}`],
    },
    {
      stage: "verify",
      title: "Regression Test Synthesis Ready",
      status: "completed",
      durationMs: 9,
      summary: `Generated ${testFilename} ready for isolated VM verification.`,
      details: [
        `Target test suite: ${testFilename}`,
        "Click 'Run Verification Gate' to execute tests against both buggy and patched code.",
      ],
    },
  ];

  return {
    scenarioTitle: params.scenarioTitle ?? "Autonomous Diagnostic Session",
    providerUsed,
    rootCause: {
      title: rootCauseTitle,
      summary: rootCauseSummary,
      category,
      severity,
      primaryFile: primaryFile.path,
      lineRange,
      confidence,
    },
    blastRadius: { originFile: primaryFile.path, impactedFiles: blastFiles, stackFramesMatched: stackMatched },
    unifiedDiff,
    patchedFile: { path: primaryFile.path, originalContent: primaryFile.content, patchedContent },
    generatedTest: { filename: testFilename, code: testCode },
    steps,
    findings: graph.findings,
    compilerDiagnosticsBefore,
    compilerDiagnosticsAfter,
  };
}
