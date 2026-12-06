export interface DiffHunkFile {
  path: string;
  additions: Array<{ line: number; content: string }>;
  deletions: Array<{ line: number; content: string }>;
}

/**
 * Generates a clean unified diff between original and patched file contents
 * using Longest Common Subsequence (LCS) line matching.
 */
export function createUnifiedDiff(
  filePath: string,
  original: string,
  patched: string,
  contextLines = 3
): string {
  const a = original.replace(/\r\n/g, "\n").split("\n");
  const b = patched.replace(/\r\n/g, "\n").split("\n");

  const m = a.length;
  const n = b.length;

  // Build LCS table
  const dp: number[][] = Array.from({ length: m + 1 }, () =>
    new Array<number>(n + 1).fill(0)
  );

  for (let i = m - 1; i >= 0; i--) {
    for (let j = n - 1; j >= 0; j--) {
      if (a[i] === b[j]) {
        dp[i][j] = dp[i + 1][j + 1] + 1;
      } else {
        dp[i][j] = Math.max(dp[i + 1][j], dp[i][j + 1]);
      }
    }
  }

  type EditOp = { type: "equal" | "delete" | "insert"; lineA: number; lineB: number; text: string };
  const ops: EditOp[] = [];
  let i = 0;
  let j = 0;
  while (i < m && j < n) {
    if (a[i] === b[j]) {
      ops.push({ type: "equal", lineA: i + 1, lineB: j + 1, text: a[i] });
      i++;
      j++;
    } else if (dp[i + 1][j] >= dp[i][j + 1]) {
      ops.push({ type: "delete", lineA: i + 1, lineB: j + 1, text: a[i] });
      i++;
    } else {
      ops.push({ type: "insert", lineA: i + 1, lineB: j + 1, text: b[j] });
      j++;
    }
  }
  while (i < m) {
    ops.push({ type: "delete", lineA: i + 1, lineB: j + 1, text: a[i] });
    i++;
  }
  while (j < n) {
    ops.push({ type: "insert", lineA: i + 1, lineB: j + 1, text: b[j] });
    j++;
  }

  const changedIndices = ops
    .map((op, idx) => (op.type !== "equal" ? idx : -1))
    .filter((idx) => idx !== -1);

  if (changedIndices.length === 0) {
    return `--- a/${filePath}\n+++ b/${filePath}\n@@ -1,0 +1,0 @@\n (no changes)`;
  }

  // Group nearby changes into unified hunks
  const ranges: Array<[number, number]> = [];
  for (const idx of changedIndices) {
    const start = Math.max(0, idx - contextLines);
    const end = Math.min(ops.length - 1, idx + contextLines);
    const prev = ranges[ranges.length - 1];
    if (prev && start <= prev[1] + 1) {
      prev[1] = Math.max(prev[1], end);
    } else {
      ranges.push([start, end]);
    }
  }

  const header = `--- a/${filePath}\n+++ b/${filePath}`;
  const hunkStrings: string[] = [header];

  for (const [start, end] of ranges) {
    const slice = ops.slice(start, end + 1);
    const firstA = slice.find((op) => op.type !== "insert")?.lineA ?? slice[0].lineA;
    const firstB = slice.find((op) => op.type !== "delete")?.lineB ?? slice[0].lineB;
    const countA = slice.filter((op) => op.type !== "insert").length;
    const countB = slice.filter((op) => op.type !== "delete").length;

    const lines = slice.map((op) => {
      if (op.type === "equal") return ` ${op.text}`;
      if (op.type === "delete") return `-${op.text}`;
      return `+${op.text}`;
    });

    hunkStrings.push(`@@ -${firstA},${countA} +${firstB},${countB} @@`);
    hunkStrings.push(...lines);
  }

  return hunkStrings.join("\n");
}

/**
 * Parses a unified diff string into structured file changes for static PR auditing.
 */
export function parseUnifiedDiff(diffText: string): DiffHunkFile[] {
  const lines = diffText.replace(/\r\n/g, "\n").split("\n");
  const files: DiffHunkFile[] = [];
  let current: DiffHunkFile | null = null;
  let oldLine = 0;
  let newLine = 0;

  for (const line of lines) {
    if (line.startsWith("+++ ")) {
      const rawPath = line.slice(4).trim().replace(/^b\//, "");
      current = {
        path: rawPath || "unknown",
        additions: [],
        deletions: [],
      };
      files.push(current);
      continue;
    }

    const hunkMatch = /^@@ -(\d+)(?:,\d+)? \+(\d+)(?:,\d+)? @@/.exec(line);
    if (hunkMatch) {
      oldLine = Number.parseInt(hunkMatch[1], 10);
      newLine = Number.parseInt(hunkMatch[2], 10);
      continue;
    }

    if (!current) continue;

    if (line.startsWith("+") && !line.startsWith("+++")) {
      current.additions.push({ line: newLine, content: line.slice(1) });
      newLine++;
    } else if (line.startsWith("-") && !line.startsWith("---")) {
      current.deletions.push({ line: oldLine, content: line.slice(1) });
      oldLine++;
    } else if (line.startsWith(" ")) {
      oldLine++;
      newLine++;
    }
  }

  return files;
}
