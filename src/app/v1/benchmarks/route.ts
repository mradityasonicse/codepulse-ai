import { NextResponse } from "next/server";
import { runBenchmarkSuite } from "@/lib/benchmarks/suite";

export async function GET() {
  try {
    const report = await runBenchmarkSuite();
    return NextResponse.json(report);
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Benchmark execution failed" },
      { status: 500 }
    );
  }
}
