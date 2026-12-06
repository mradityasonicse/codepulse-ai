import { NextResponse } from "next/server";
import { getRepoSageStore } from "@/lib/reposage/store";

export async function GET() {
  const store = getRepoSageStore();
  const byAgent: Record<string, { tokens: number; costUsd: number }> = {};
  const byRun: Record<string, { tokens: number; costUsd: number }> = {};
  const byDay: Record<string, { tokens: number; costUsd: number }> = {};

  let totalTokens = 0;
  let totalCostUsd = 0;

  for (const entry of store.costLedger) {
    totalTokens += entry.tokens;
    totalCostUsd += entry.costUsd;

    byAgent[entry.agentId] = {
      tokens: (byAgent[entry.agentId]?.tokens ?? 0) + entry.tokens,
      costUsd: Number(((byAgent[entry.agentId]?.costUsd ?? 0) + entry.costUsd).toFixed(4)),
    };
    byRun[entry.runId] = {
      tokens: (byRun[entry.runId]?.tokens ?? 0) + entry.tokens,
      costUsd: Number(((byRun[entry.runId]?.costUsd ?? 0) + entry.costUsd).toFixed(4)),
    };
    byDay[entry.day] = {
      tokens: (byDay[entry.day]?.tokens ?? 0) + entry.tokens,
      costUsd: Number(((byDay[entry.day]?.costUsd ?? 0) + entry.costUsd).toFixed(4)),
    };
  }

  return NextResponse.json({
    totalTokens,
    totalCostUsd: Number(totalCostUsd.toFixed(4)),
    runCount: Object.keys(byRun).length,
    medianCostPerTaskUsd:
      Object.keys(byRun).length > 0
        ? Number((totalCostUsd / Object.keys(byRun).length).toFixed(4))
        : 0,
    byAgent,
    byRun,
    byDay,
  });
}
