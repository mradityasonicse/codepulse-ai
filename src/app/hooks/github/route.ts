import { NextResponse } from "next/server";
import { z } from "zod";
import { DEMO_SCENARIOS } from "@/lib/demo/scenarios";
import { startRepoSageRun } from "@/lib/reposage/orchestrator";

const GitHubHookSchema = z.object({
  event: z.enum(["issues", "pull_request", "check_run"]).default("issues"),
  action: z.string().default("opened"),
  repository: z
    .object({
      full_name: z.string().default("demo/payment-gateway"),
    })
    .optional(),
  issue: z
    .object({
      title: z.string(),
      body: z.string().optional(),
    })
    .optional(),
});

export async function POST(req: Request) {
  try {
    const json = await req.json();
    const parsed = GitHubHookSchema.safeParse(json);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid GitHub webhook payload", details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const repoName = parsed.data.repository?.full_name ?? "demo/payment-gateway";
    const issueTitle = parsed.data.issue?.title ?? "GitHub Webhook Triage Run";
    const issueBody = parsed.data.issue?.body ?? DEMO_SCENARIOS[0].errorLog;

    const { run, gateG1 } = await startRepoSageRun({
      repo: repoName,
      issueTitle,
      issueDescription: `Triggered via GitHub webhook (${parsed.data.event}.${parsed.data.action})`,
      errorLog: issueBody,
      files: DEMO_SCENARIOS[0].files,
      maxTokens: 150_000,
      maxWallMinutes: 25,
    });

    return NextResponse.json(
      {
        accepted: true,
        event: parsed.data.event,
        runId: run.id,
        state: run.state,
        gateG1Id: gateG1.id,
      },
      { status: 202 }
    );
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Webhook processing failed" },
      { status: 500 }
    );
  }
}
