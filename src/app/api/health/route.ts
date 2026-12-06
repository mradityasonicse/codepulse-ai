import { NextResponse } from "next/server";

export async function GET() {
  return NextResponse.json({
    status: "ok",
    service: "reposage-codepulse",
    version: "1.0.0",
    agents: ["M1_INTELLIGENCE", "M2_PLANNER", "M3_TESTER", "M4_REVIEWER", "M5_DEBUGGER", "M6_DOCS"],
    timestamp: new Date().toISOString(),
  });
}
