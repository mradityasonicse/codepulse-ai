import { createHmac } from "node:crypto";
import { spawnSync } from "node:child_process";
import { beforeEach, describe, expect, it } from "bun:test";
import nextConfig from "../next.config";
import { POST as analyzeRepoPost } from "@/app/api/analyze-repo/route";
import { POST as debugPost } from "@/app/api/debug/route";
import { POST as githubContextPost } from "@/app/api/github-context/route";
import { GET as healthGet } from "@/app/api/health/route";
import { POST as reviewPrPost } from "@/app/api/review-pr/route";
import { POST as verifyPost } from "@/app/api/verify/route";
import { POST as githubHookPost } from "@/app/hooks/github/route";
import { GET as benchmarksGet } from "@/app/v1/benchmarks/route";
import { GET as costsSummaryGet } from "@/app/v1/costs/summary/route";
import { POST as gateDecisionPost } from "@/app/v1/gates/[id]/decision/route";
import { POST as indexStatusPost } from "@/app/v1/index/status/route";
import { GET as memoryDecisionsGet } from "@/app/v1/memory/decisions/route";
import { POST as preReviewPost } from "@/app/v1/reviews/pre/route";
import { GET as tasksGet, POST as tasksPost } from "@/app/v1/tasks/route";
import { runSandboxedVerificationAsync } from "@/lib/analyzer/sandbox-runner";
import { DEMO_SCENARIOS } from "@/lib/demo/scenarios";
import { resetRepoSageStoreForTests } from "@/lib/reposage/store";

function jsonReq(url: string, body: unknown, method = "POST"): Request {
  return new Request(url, {
    method,
    headers: { "Content-Type": "application/json" },
    body: typeof body === "string" ? body : JSON.stringify(body),
  });
}

describe("HTTP API Routes, Security Hardening & CLI/MCP Surfaces", () => {
  beforeEach(() => {
    resetRepoSageStoreForTests();
    delete process.env.GITHUB_WEBHOOK_SECRET;
  });

  it("exposes strict HTTP security headers in next.config.ts", async () => {
    expect(nextConfig.poweredByHeader).toBe(false);
    const rules = await nextConfig.headers?.();
    expect(rules && rules.length > 0).toBe(true);
    const headerKeys = new Set(rules![0].headers.map((h) => h.key));
    expect(headerKeys.has("X-Content-Type-Options")).toBe(true);
    expect(headerKeys.has("X-Frame-Options")).toBe(true);
    expect(headerKeys.has("Referrer-Policy")).toBe(true);
    expect(headerKeys.has("Permissions-Policy")).toBe(true);
    expect(headerKeys.has("Strict-Transport-Security")).toBe(true);
    expect(headerKeys.has("Content-Security-Policy")).toBe(true);
  });

  it("blocks dynamic code generation and host globals inside sandbox-runner VM", async () => {
    const res = await runSandboxedVerificationAsync(
      `export function probe() { return typeof process; }`,
      `describe("sandbox escape check", () => {
        it("blocks process and Function constructor", () => {
          expect(probe()).toBe("undefined");
          expect(() => Function("return process")()).toThrow();
        });
      });`
    );
    expect(res.passed).toBe(true);
    expect(res.passedTests).toBe(1);
  });

  it("serves /api/health and validates /api/analyze-repo, /api/debug, /api/verify, /api/review-pr", async () => {
    const healthRes = await healthGet();
    expect(healthRes.status).toBe(200);
    const healthBody = (await healthRes.json()) as { status: string };
    expect(healthBody.status).toBe("ok");

    const badAnalyze = await analyzeRepoPost(jsonReq("http://localhost/api/analyze-repo", "{bad"));
    expect(badAnalyze.status).toBe(400);

    const scenario = DEMO_SCENARIOS[0];
    const okAnalyze = await analyzeRepoPost(
      jsonReq("http://localhost/api/analyze-repo", { files: scenario.files })
    );
    expect(okAnalyze.status).toBe(200);
    const analyzeJson = (await okAnalyze.json()) as { graph: { nodes: unknown[] } };
    expect(analyzeJson.graph.nodes.length).toBe(scenario.files.length);

    const debugRes = await debugPost(
      jsonReq("http://localhost/api/debug", {
        scenarioTitle: scenario.title,
        files: scenario.files,
        errorLog: scenario.errorLog,
      })
    );
    expect(debugRes.status).toBe(200);
    const debugJson = (await debugRes.json()) as {
      patchedFile: { originalContent: string; patchedContent: string };
      generatedTest: { code: string };
    };

    const verifyRes = await verifyPost(
      jsonReq("http://localhost/api/verify", {
        originalCode: debugJson.patchedFile.originalContent,
        patchedCode: debugJson.patchedFile.patchedContent,
        testCode: debugJson.generatedTest.code,
      })
    );
    expect(verifyRes.status).toBe(200);
    const verifyJson = (await verifyRes.json()) as {
      baseline: { passed: boolean };
      patched: { passed: boolean };
    };
    expect(verifyJson.baseline.passed).toBe(false);
    expect(verifyJson.patched.passed).toBe(true);

    const reviewRes = await reviewPrPost(
      jsonReq("http://localhost/api/review-pr", { diffText: scenario.sampleDiff })
    );
    expect(reviewRes.status).toBe(200);
    const reviewJson = (await reviewRes.json()) as { verdict: string };
    expect(reviewJson.verdict).toBe("request-changes");

    const badGithubCtx = await githubContextPost(
      jsonReq("http://localhost/api/github-context", { githubRepo: "x" })
    );
    expect(badGithubCtx.status).toBe(400);
  });

  it("handles /v1 RepoSage lifecycle, gates, costs, memory, index, pre-review, and benchmarks", async () => {
    const scenario = DEMO_SCENARIOS[0];
    const createRes = await tasksPost(
      jsonReq("http://localhost/v1/tasks", {
        repo: "demo/payment-gateway",
        issueTitle: scenario.title,
        issueDescription: scenario.description,
        errorLog: scenario.errorLog,
        files: scenario.files,
      })
    );
    expect(createRes.status).toBe(201);
    const created = (await createRes.json()) as {
      run: { id: string; state: string };
      gateG1: { id: string };
    };
    expect(created.run.state).toBe("PLAN_APPROVAL");

    const tasksRes = await tasksGet();
    expect(tasksRes.status).toBe(200);

    const g1Res = await gateDecisionPost(
      jsonReq(`http://localhost/v1/gates/${created.gateG1.id}/decision`, {
        decision: "approve",
        reason: "Approved in API integration test",
        actor: "ci-runner",
      }),
      { params: Promise.resolve({ id: created.gateG1.id }) }
    );
    expect(g1Res.status).toBe(200);
    const g1Json = (await g1Res.json()) as { nextGate?: { id: string } };
    expect(g1Json.nextGate?.id).toBeDefined();

    const g2Res = await gateDecisionPost(
      jsonReq(`http://localhost/v1/gates/${g1Json.nextGate!.id}/decision`, {
        decision: "approve",
        reason: "Verified GREEN",
        actor: "ci-runner",
      }),
      { params: Promise.resolve({ id: g1Json.nextGate!.id }) }
    );
    expect(g2Res.status).toBe(200);
    const g2Json = (await g2Res.json()) as { run: { state: string } };
    expect(g2Json.run.state).toBe("DONE");

    const [costRes, memRes, idxRes, preRes, benchRes] = await Promise.all([
      costsSummaryGet(),
      memoryDecisionsGet(new Request("http://localhost/v1/memory/decisions?q=checkout")),
      indexStatusPost(
        jsonReq("http://localhost/v1/index/status", {
          repo: "demo/payment-gateway",
          query: "processCheckout",
          mode: "symbol",
          files: scenario.files,
        })
      ),
      preReviewPost(
        jsonReq("http://localhost/v1/reviews/pre", {
          diff: scenario.sampleDiff,
          planTargetFiles: ["src/services/checkout.ts"],
        })
      ),
      benchmarksGet(),
    ]);

    expect(costRes.status).toBe(200);
    expect(memRes.status).toBe(200);
    expect(idxRes.status).toBe(200);
    expect(preRes.status).toBe(200);
    expect(benchRes.status).toBe(200);
  });

  it("enforces HMAC-SHA256 signature verification and size limits on /hooks/github", async () => {
    process.env.GITHUB_WEBHOOK_SECRET = "test-webhook-secret-123";
    const payload = JSON.stringify({
      event: "issues",
      action: "opened",
      repository: { full_name: "demo/payment-gateway" },
      issue: { title: "Webhook test issue", body: DEMO_SCENARIOS[0].errorLog },
    });

    const unauthRes = await githubHookPost(
      new Request("http://localhost/hooks/github", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: payload,
      })
    );
    expect(unauthRes.status).toBe(401);

    const validSig = `sha256=${createHmac("sha256", "test-webhook-secret-123").update(payload, "utf8").digest("hex")}`;
    const okRes = await githubHookPost(
      new Request("http://localhost/hooks/github", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-hub-signature-256": validSig,
        },
        body: payload,
      })
    );
    expect(okRes.status).toBe(202);

    const oversized = await githubHookPost(
      new Request("http://localhost/hooks/github", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: "x".repeat(100_005),
      })
    );
    expect(oversized.status).toBe(413);
  });

  it("executes CLI audit and MCP JSON-RPC initialize + tools/list cleanly", () => {
    const cliOut = spawnSync("bun", ["run", "src/cli/codepulse.ts", "audit", "src/lib/demo"], {
      cwd: process.cwd(),
      encoding: "utf8",
    });
    expect(cliOut.status).toBe(0);
    expect(cliOut.stdout).toContain("CodePulse AI // Repository Audit");

    const rpcInput = [
      JSON.stringify({ jsonrpc: "2.0", id: 1, method: "initialize", params: {} }),
      JSON.stringify({ jsonrpc: "2.0", id: 2, method: "tools/list", params: {} }),
    ].join("\n") + "\n";

    const mcpOut = spawnSync("bun", ["run", "src/mcp/server.ts"], {
      cwd: process.cwd(),
      input: rpcInput,
      encoding: "utf8",
    });
    expect(mcpOut.status).toBe(0);
    const lines = mcpOut.stdout.trim().split("\n").map((l) => JSON.parse(l) as { id: number; result: { tools?: unknown[] } });
    expect(lines[0].id).toBe(1);
    expect(lines[1].id).toBe(2);
    expect(lines[1].result.tools?.length).toBe(6);
  });
});
