import { NextResponse } from "next/server";
import { z } from "zod";
import { reviewPullRequestDiff } from "@/lib/ai/agent-orchestrator";
import type { GradedReviewFinding } from "@/types/reposage";

const PreReviewSchema = z.object({
  diff: z.string().min(5).max(150_000),
  planTargetFiles: z.array(z.string()).optional(),
});

export async function POST(req: Request) {
  try {
    const json = await req.json();
    const parsed = PreReviewSchema.safeParse(json);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid pre-review payload", details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const rawReview = reviewPullRequestDiff(parsed.data.diff);
    const gradedFindings: GradedReviewFinding[] = rawReview.findings.map((f) => ({
      id: f.id,
      grade:
        f.severity === "critical" || f.severity === "high"
          ? "blocker"
          : f.severity === "medium"
            ? "should-fix"
            : "nit",
      category: f.category,
      file: f.file,
      line: f.line,
      title: f.title,
      explanation: f.explanation,
      evidenceCited: `${f.file}:${f.line} (M4 diff audit)`,
      suggestion: f.suggestion,
    }));

    return NextResponse.json({
      schema: "ReviewReportV1",
      verdict: rawReview.verdict,
      overallScore: rawReview.overallScore,
      planConsistency: true,
      summary: rawReview.summary,
      findings: gradedFindings,
      rawReview,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Pre-review failed" },
      { status: 500 }
    );
  }
}
