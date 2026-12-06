import { NextResponse } from "next/server";
import { searchDecisionMemory } from "@/lib/reposage/knowledge-core";
import { getRepoSageStore } from "@/lib/reposage/store";

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const query = searchParams.get("q") ?? "";
  const store = getRepoSageStore();
  const matches = searchDecisionMemory(store.decisions, query, 20);
  return NextResponse.json({
    totalRecords: store.decisions.length,
    decisions: matches,
  });
}
