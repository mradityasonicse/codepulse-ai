import type {
  CodeFile,
  GitHubIssueSummary,
  GitHubPRSummary,
} from "@/types/codepulse";

const ALLOWED_EXTENSIONS = new Set([
  ".ts",
  ".tsx",
  ".js",
  ".jsx",
  ".mjs",
  ".py",
  ".json",
]);

const SKIP_DIRS = ["node_modules/", ".next/", "dist/", "build/", ".git/", "coverage/", "__pycache__/"];

export function parseGitHubRepoInput(input: string): { owner: string; repo: string } | null {
  const trimmed = input.trim();
  // Match owner/repo or https://github.com/owner/repo(.git)
  const urlMatch =
    /^(?:https?:\/\/)?(?:www\.)?github\.com\/([A-Za-z0-9_.-]+)\/([A-Za-z0-9_.-]+?)(?:\.git)?(?:\/.*)?$/.exec(
      trimmed
    );
  if (urlMatch) {
    return { owner: urlMatch[1], repo: urlMatch[2] };
  }

  const slugMatch = /^([A-Za-z0-9_.-]+)\/([A-Za-z0-9_.-]+)$/.exec(trimmed);
  if (slugMatch) {
    return { owner: slugMatch[1], repo: slugMatch[2] };
  }

  return null;
}

export async function fetchPublicGitHubRepo(
  repoInput: string,
  maxFiles = 28
): Promise<{
  owner: string;
  repo: string;
  defaultBranch: string;
  files: CodeFile[];
}> {
  const parsed = parseGitHubRepoInput(repoInput);
  if (!parsed) {
    throw new Error("Invalid GitHub repository format. Use 'owner/repo' or 'https://github.com/owner/repo'.");
  }

  const headers: Record<string, string> = {
    Accept: "application/vnd.github+json",
    "User-Agent": "CodePulse-AI-Analyzer",
  };
  if (process.env.GITHUB_TOKEN) {
    headers.Authorization = `Bearer ${process.env.GITHUB_TOKEN}`;
  }

  const repoMetaRes = await fetch(
    `https://api.github.com/repos/${encodeURIComponent(parsed.owner)}/${encodeURIComponent(parsed.repo)}`,
    { headers, signal: AbortSignal.timeout(10_000) }
  );

  if (!repoMetaRes.ok) {
    throw new Error(`GitHub repo lookup failed (${repoMetaRes.status}): Ensure the repository exists and is public.`);
  }

  const repoMeta = (await repoMetaRes.json()) as { default_branch?: string };
  const defaultBranch = repoMeta.default_branch || "main";

  const treeRes = await fetch(
    `https://api.github.com/repos/${encodeURIComponent(parsed.owner)}/${encodeURIComponent(parsed.repo)}/git/trees/${encodeURIComponent(defaultBranch)}?recursive=1`,
    { headers, signal: AbortSignal.timeout(10_000) }
  );

  if (!treeRes.ok) {
    throw new Error(`Failed to fetch repository file tree (${treeRes.status}).`);
  }

  const treeData = (await treeRes.json()) as {
    tree?: Array<{ path: string; type: string; size?: number }>;
  };

  const candidates = (treeData.tree ?? [])
    .filter((item) => {
      if (item.type !== "blob") return false;
      if ((item.size ?? 0) > 65_000) return false;
      if (SKIP_DIRS.some((dir) => item.path.includes(dir))) return false;
      const dotIdx = item.path.lastIndexOf(".");
      if (dotIdx === -1) return false;
      const ext = item.path.slice(dotIdx).toLowerCase();
      return ALLOWED_EXTENSIONS.has(ext);
    })
    // Prioritize src/ and app/ files first
    .sort((a, b) => {
      const aScore = a.path.startsWith("src/") || a.path.startsWith("app/") ? 0 : 1;
      const bScore = b.path.startsWith("src/") || b.path.startsWith("app/") ? 0 : 1;
      return aScore - bScore || a.path.length - b.path.length;
    })
    .slice(0, maxFiles);

  if (candidates.length === 0) {
    throw new Error("No supported source files (.ts, .tsx, .js, .py, .json) found in repository.");
  }

  const files: CodeFile[] = await Promise.all(
    candidates.map(async (item) => {
      const rawUrl = `https://raw.githubusercontent.com/${encodeURIComponent(parsed.owner)}/${encodeURIComponent(parsed.repo)}/${encodeURIComponent(defaultBranch)}/${item.path
        .split("/")
        .map(encodeURIComponent)
        .join("/")}`;
      const res = await fetch(rawUrl, { signal: AbortSignal.timeout(8_000) });
      const content = res.ok ? await res.text() : "";
      return {
        path: item.path,
        content,
      };
    })
  );

  return {
    owner: parsed.owner,
    repo: parsed.repo,
    defaultBranch,
    files: files.filter((f) => f.content.length > 0),
  };
}

function buildGitHubHeaders(accept = "application/vnd.github+json"): Record<string, string> {
  const headers: Record<string, string> = {
    Accept: accept,
    "User-Agent": "CodePulse-AI-Analyzer",
  };
  if (process.env.GITHUB_TOKEN) {
    headers.Authorization = `Bearer ${process.env.GITHUB_TOKEN}`;
  }
  return headers;
}

export async function fetchGitHubIssuesAndPRs(repoInput: string): Promise<{
  owner: string;
  repo: string;
  issues: GitHubIssueSummary[];
  pullRequests: GitHubPRSummary[];
}> {
  const parsed = parseGitHubRepoInput(repoInput);
  if (!parsed) {
    throw new Error("Invalid GitHub repository format.");
  }

  const headers = buildGitHubHeaders();
  const base = `https://api.github.com/repos/${encodeURIComponent(parsed.owner)}/${encodeURIComponent(parsed.repo)}`;

  const [issuesRes, prsRes] = await Promise.all([
    fetch(`${base}/issues?state=open&per_page=8`, { headers, signal: AbortSignal.timeout(8_000) }),
    fetch(`${base}/pulls?state=open&per_page=8`, { headers, signal: AbortSignal.timeout(8_000) }),
  ]);

  const rawIssues = issuesRes.ok
    ? ((await issuesRes.json()) as Array<{
        number: number;
        title: string;
        body?: string | null;
        state: string;
        user?: { login?: string };
        labels?: Array<{ name?: string }>;
        html_url: string;
        created_at: string;
        pull_request?: unknown;
      }>)
    : [];

  const rawPrs = prsRes.ok
    ? ((await prsRes.json()) as Array<{
        number: number;
        title: string;
        state: string;
        user?: { login?: string };
        head?: { ref?: string };
        base?: { ref?: string };
        html_url: string;
        diff_url: string;
        created_at: string;
      }>)
    : [];

  const issues: GitHubIssueSummary[] = rawIssues
    .filter((i) => !i.pull_request)
    .slice(0, 6)
    .map((i) => ({
      number: i.number,
      title: i.title,
      body: (i.body ?? "").slice(0, 2000),
      state: i.state,
      author: i.user?.login ?? "unknown",
      labels: (i.labels ?? []).map((l) => l.name ?? "").filter(Boolean),
      url: i.html_url,
      createdAt: i.created_at,
    }));

  const pullRequests: GitHubPRSummary[] = rawPrs.slice(0, 6).map((p) => ({
    number: p.number,
    title: p.title,
    state: p.state,
    author: p.user?.login ?? "unknown",
    headRef: p.head?.ref ?? "feature",
    baseRef: p.base?.ref ?? "main",
    url: p.html_url,
    diffUrl: p.diff_url,
    createdAt: p.created_at,
  }));

  return {
    owner: parsed.owner,
    repo: parsed.repo,
    issues,
    pullRequests,
  };
}

export async function fetchGitHubPullRequestDiff(
  repoInput: string,
  prNumber: number
): Promise<string> {
  const parsed = parseGitHubRepoInput(repoInput);
  if (!parsed) {
    throw new Error("Invalid GitHub repository format.");
  }
  const url = `https://api.github.com/repos/${encodeURIComponent(parsed.owner)}/${encodeURIComponent(parsed.repo)}/pulls/${prNumber}`;
  const res = await fetch(url, {
    headers: buildGitHubHeaders("application/vnd.github.v3.diff"),
    signal: AbortSignal.timeout(10_000),
  });
  if (!res.ok) {
    throw new Error(`Failed to fetch PR #${prNumber} diff (${res.status}).`);
  }
  const text = await res.text();
  return text.slice(0, 80_000);
}
