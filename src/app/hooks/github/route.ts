import { createHmac, timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { DEMO_SCENARIOS } from "@/lib/demo/scenarios";
import { startRepoSageRun } from "@/lib/reposage/orchestrator";

const MAX_WEBHOOK_BYTES = 100_000;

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

function verifyGitHubSignature(rawBody: string, signatureHeader: string | null, secret: string): boolean {
  if (!signatureHeader || !signatureHeader.startsWith("sha256=")) {
    return false;
  }
  const expected = `sha256=${createHmac("sha256", secret).update(rawBody, "utf8").digest("hex")}`;
  const sigBuf = Buffer.from(signatureHeader, "utf8");
  const expectedBuf = Buffer.from(expected, "utf8");
  if (sigBuf.length !== expectedBuf.length) {
    return false;
  }
  return timingSafeEqual(sigBuf, expectedBuf);
}

/** Handles GitHub webhook triage events with optional HMAC-SHA256 signature verification. */
export async function POST(req: Request) {
  try {
    const rawBody = await req.text();
    if (rawBody.length > MAX_WEBHOOK_BYTES) {
      return NextResponse.json({ error: "Webhook payload too large" }, { status: 413 });
    }

    const secret = process.env.GITHUB_WEBHOOK_SECRET;
    if (secret) {
      const signature = req.headers.get("x-hub-signature-256");
      if (!verifyGitHubSignature(rawBody, signature, secret)) {
        return NextResponse.json({ error: "Invalid webhook signature" }, { status: 401 });
      }
    }

    let json: unknown;
    try {
      json = JSON.parse(rawBody);
    } catch {
      return NextResponse.json({ error: "Malformed JSON webhook body" }, { status: 400 });
    }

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
