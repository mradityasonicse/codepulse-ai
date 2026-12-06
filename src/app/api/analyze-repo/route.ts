import { NextResponse } from "next/server";
import { z } from "zod";
import { buildCodebaseGraph } from "@/lib/analyzer/ast-graph";
import { fetchPublicGitHubRepo } from "@/lib/github/fetch-repo";
import { CodeFileSchema } from "@/types/codepulse";

const AnalyzeRepoRequestSchema = z
  .object({
    githubRepo: z.string().min(3).max(200).optional(),
    files: z.array(CodeFileSchema).min(1).max(60).optional(),
  })
  .refine((data) => Boolean(data.githubRepo || data.files), {
    message: "Provide either 'githubRepo' or 'files'.",
  });

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const parsed = AnalyzeRepoRequestSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid request payload", details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    if (parsed.data.githubRepo) {
      const repoData = await fetchPublicGitHubRepo(parsed.data.githubRepo);
      const graph = buildCodebaseGraph(repoData.files);
      return NextResponse.json({
        source: "github",
        repo: `${repoData.owner}/${repoData.repo}`,
        defaultBranch: repoData.defaultBranch,
        files: repoData.files,
        graph,
      });
    }

    const files = parsed.data.files!;
    const graph = buildCodebaseGraph(files);
    return NextResponse.json({
      source: "workspace",
      files,
      graph,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to analyze codebase" },
      { status: 500 }
    );
  }
}
