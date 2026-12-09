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

/** Analyzes either a public GitHub repository or a submitted CodeFile workspace. */
export async function POST(request: Request) {
  try {
    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return NextResponse.json({ error: "Malformed JSON request body" }, { status: 400 });
    }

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
      const slug = `${repoData.owner}/${repoData.repo}`;
      return NextResponse.json({
        source: "github",
        owner: repoData.owner,
        repo: repoData.repo,
        slug,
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
