import { NextResponse } from "next/server";
import { getRepoSageStore } from "@/lib/reposage/store";

export async function GET(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const store = getRepoSageStore();
  const gate = store.gates.get(id);
  if (!gate) {
    return NextResponse.json({ error: `Gate ${id} not found` }, { status: 404 });
  }
  return NextResponse.json({ gate });
}
