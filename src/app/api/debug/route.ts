import { NextResponse } from "next/server";
import { z } from "zod";
import { runAutonomousDebugPipeline } from "@/lib/ai/agent-orchestrator";
import { CodeFileSchema, ProviderConfigSchema } from "@/types/codepulse";

const DebugRequestSchema = z.object({
  scenarioTitle: z.string().max(120).optional(),
  files: z.array(CodeFileSchema).min(1).max(60),
  errorLog: z.string().min(3).max(20_000),
  providerConfig: ProviderConfigSchema.optional(),
});

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const parsed = DebugRequestSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid debug request", details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const result = await runAutonomousDebugPipeline(parsed.data);
    return NextResponse.json(result);
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Debug pipeline failed" },
      { status: 500 }
    );
  }
}
