import { NextResponse } from "next/server";
import { startRepoSageRun } from "@/lib/reposage/orchestrator";
import { getRepoSageStore } from "@/lib/reposage/store";
import { CreateTaskRequestSchema } from "@/types/reposage";

export async function GET() {
  const store = getRepoSageStore();
  const runs = Array.from(store.runs.values())
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
    .map((r) => ({
      id: r.id,
      repo: r.repo,
      issueTitle: r.issueTitle,
      state: r.state,
      usedTokens: r.budget.usedTokens,
      maxTokens: r.budget.maxTokens,
      totalCostUsd: r.budget.totalCostUsd,
      gateIds: r.gateIds,
      createdAt: r.createdAt,
      updatedAt: r.updatedAt,
    }));
  return NextResponse.json({ tasks: runs });
}

export async function POST(req: Request) {
  try {
    const json = await req.json();
    const parsed = CreateTaskRequestSchema.safeParse(json);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid task payload", details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const { run, gateG1 } = await startRepoSageRun(parsed.data);
    return NextResponse.json({ run, gateG1 }, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to create RepoSage run" },
      { status: 500 }
    );
  }
}
