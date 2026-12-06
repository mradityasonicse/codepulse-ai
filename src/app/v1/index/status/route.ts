import { NextResponse } from "next/server";
import { z } from "zod";
import {
  inspectIndexStatus,
  lookupSymbol,
  semanticSearchCodebase,
} from "@/lib/reposage/knowledge-core";
import { getRepoSageStore } from "@/lib/reposage/store";
import { CodeFileSchema } from "@/types/codepulse";

export async function GET() {
  const store = getRepoSageStore();
  return NextResponse.json({
    status: {
      freshness: "fresh",
      ...store.lastIndexMeta,
    },
    activeRuns: store.runs.size,
    decisionRecords: store.decisions.length,
  });
}

const IndexQuerySchema = z.object({
  repo: z.string().min(1).max(200).default("demo/payment-gateway"),
  query: z.string().max(500).optional(),
  mode: z.enum(["semantic", "symbol"]).default("semantic"),
  files: z.array(CodeFileSchema).min(1).max(100),
});

export async function POST(req: Request) {
  try {
    const json = await req.json();
    const parsed = IndexQuerySchema.safeParse(json);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid index query payload", details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const store = getRepoSageStore();
    const status = inspectIndexStatus(parsed.data.repo, parsed.data.files);
    store.lastIndexMeta = {
      repo: status.repo,
      indexedAt: status.indexedAt,
      totalFiles: status.totalFiles,
      vectorChunks: status.vectorChunks,
      licenseDetected: status.licenseDetected,
    };

    const hits = parsed.data.query
      ? parsed.data.mode === "symbol"
        ? lookupSymbol(parsed.data.files, parsed.data.query)
        : semanticSearchCodebase(parsed.data.files, parsed.data.query, 6)
      : [];

    return NextResponse.json({ status, hits });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Index query failed" },
      { status: 500 }
    );
  }
}
