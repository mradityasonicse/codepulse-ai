import { NextResponse } from "next/server";
import { getRepoSageStore } from "@/lib/reposage/store";

export async function GET(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const store = getRepoSageStore();
  const run = store.runs.get(id);
  if (!run) {
    return NextResponse.json({ error: `Task ${id} not found` }, { status: 404 });
  }
  const gates = [run.gateIds.g1, run.gateIds.g2]
    .filter((gid): gid is string => Boolean(gid))
    .map((gid) => store.gates.get(gid))
    .filter(Boolean);

  return NextResponse.json({ run, gates });
}
