import { NextResponse } from "next/server";
import { z } from "zod";
import { runSandboxedVerificationAsync } from "@/lib/analyzer/sandbox-runner";

const VerifyRequestSchema = z.object({
  originalCode: z.string().min(1).max(150_000),
  patchedCode: z.string().min(1).max(150_000),
  testCode: z.string().min(1).max(100_000),
});

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const parsed = VerifyRequestSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid verification payload", details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const [baseline, patched] = await Promise.all([
      runSandboxedVerificationAsync(parsed.data.originalCode, parsed.data.testCode),
      runSandboxedVerificationAsync(parsed.data.patchedCode, parsed.data.testCode),
    ]);

    return NextResponse.json({ baseline, patched });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Sandbox verification failed" },
      { status: 500 }
    );
  }
}
