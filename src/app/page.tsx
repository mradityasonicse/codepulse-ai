import { CodePulseStudio } from "@/components/CodePulseStudio";
import { runAutonomousDebugPipeline } from "@/lib/ai/agent-orchestrator";
import { buildCodebaseGraph } from "@/lib/analyzer/ast-graph";
import { DEMO_SCENARIOS } from "@/lib/demo/scenarios";
import { REPOSAGE_SCENARIOS } from "@/lib/reposage/demo-blueprints";
import { startRepoSageRun } from "@/lib/reposage/orchestrator";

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
  const { run: initialRepoSageRun, gateG1: initialGateG1 } = await startRepoSageRun({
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
