import { NextResponse } from "next/server";
import { z } from "zod";
import { reviewPullRequestDiff } from "@/lib/ai/agent-orchestrator";

const ReviewRequestSchema = z.object({
  diffText: z.string().min(10).max(150_000),
});

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const parsed = ReviewRequestSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid PR diff payload", details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const review = reviewPullRequestDiff(parsed.data.diffText);
    return NextResponse.json(review);
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "PR review failed" },
      { status: 500 }
    );
  }
}
