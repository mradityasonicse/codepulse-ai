import { CodePulseStudio } from "@/components/CodePulseStudio";
import { runAutonomousDebugPipeline } from "@/lib/ai/agent-orchestrator";
import { buildCodebaseGraph } from "@/lib/analyzer/ast-graph";
import { DEMO_SCENARIOS } from "@/lib/demo/scenarios";
import { REPOSAGE_SCENARIOS } from "@/lib/reposage/demo-blueprints";
import { startRepoSageRun } from "@/lib/reposage/orchestrator";
import { getRepoSageStore } from "@/lib/reposage/store";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const initialScenario = DEMO_SCENARIOS[0];
  const initialGraph = buildCodebaseGraph(initialScenario.files);
  const initialDebugResult = await runAutonomousDebugPipeline({
    scenarioTitle: initialScenario.title,
    files: initialScenario.files,
    errorLog: initialScenario.errorLog,
  });

  const firstBlueprint = REPOSAGE_SCENARIOS[0];
  const store = getRepoSageStore();
  const existingRun = Array.from(store.runs.values()).find(
    (r) => r.scenarioId === firstBlueprint.id && r.state === "PLAN_APPROVAL"
  );
  const existingGate = existingRun?.gateIds.g1
    ? store.gates.get(existingRun.gateIds.g1)
    : undefined;

  const { run: initialRepoSageRun, gateG1: initialGateG1 } =
    existingRun && existingGate
      ? { run: existingRun, gateG1: existingGate }
      : await startRepoSageRun({
          repo: firstBlueprint.repo,
          issueTitle: firstBlueprint.issueTitle,
          issueDescription: firstBlueprint.issueDescription,
          errorLog: firstBlueprint.errorLog,
          scenarioId: firstBlueprint.id,
          files: firstBlueprint.files,
          maxTokens: 150_000,
          maxWallMinutes: 25,
        });

  return (
    <CodePulseStudio
      initialGraph={initialGraph}
      initialDebugResult={initialDebugResult}
      initialRepoSageRun={initialRepoSageRun}
      initialGateG1={initialGateG1}
    />
  );
}
