import { NextResponse } from "next/server";
import { z } from "zod";
import {
  fetchGitHubIssuesAndPRs,
  fetchGitHubPullRequestDiff,
} from "@/lib/github/fetch-repo";

const RequestSchema = z.object({
  githubRepo: z.string().min(3).max(200),
  prNumber: z.number().int().positive().optional(),
});

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const parsed = RequestSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid request payload", details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    if (parsed.data.prNumber !== undefined) {
      const diffText = await fetchGitHubPullRequestDiff(
        parsed.data.githubRepo,
        parsed.data.prNumber
      );
      return NextResponse.json({ prNumber: parsed.data.prNumber, diffText });
    }

    const ctx = await fetchGitHubIssuesAndPRs(parsed.data.githubRepo);
    return NextResponse.json(ctx);
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "GitHub context lookup failed" },
      { status: 500 }
    );
  }
}
