import { NextResponse } from "next/server";
import { submitGateDecision } from "@/lib/reposage/orchestrator";
import { GateDecisionRequestSchema } from "@/types/reposage";

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const json = await req.json();
    const parsed = GateDecisionRequestSchema.safeParse(json);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid gate decision payload", details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const result = await submitGateDecision(id, parsed.data);
    return NextResponse.json(result);
  } catch (err) {
    const message = err instanceof Error ? err.message : "Gate decision failed";
    const status = message.includes("not found") ? 404 : 400;
    return NextResponse.json({ error: message }, { status });
  }
}
