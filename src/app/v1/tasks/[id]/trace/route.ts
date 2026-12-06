import { NextResponse } from "next/server";
import { getRepoSageStore } from "@/lib/reposage/store";

export async function GET(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const store = getRepoSageStore();
  const run = store.runs.get(id);
  if (!run) {
    return NextResponse.json({ error: `Task ${id} not found` }, { status: 404 });
  }
  return NextResponse.json({
    runId: run.id,
    state: run.state,
    traceCount: run.trace.length,
    totalTokens: run.budget.usedTokens,
    totalCostUsd: run.budget.totalCostUsd,
    trace: run.trace,
  });
}
