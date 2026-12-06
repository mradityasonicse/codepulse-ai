import { CodePulseStudio } from "@/components/CodePulseStudio";
import { buildCodebaseGraph } from "@/lib/analyzer/ast-graph";
import { runAutonomousDebugPipeline } from "@/lib/ai/agent-orchestrator";
import { DEMO_SCENARIOS } from "@/lib/demo/scenarios";

export default async function HomePage() {
  const initialScenario = DEMO_SCENARIOS[0];
  const initialGraph = buildCodebaseGraph(initialScenario.files);
  const initialDebugResult = await runAutonomousDebugPipeline({
    scenarioTitle: initialScenario.title,
    files: initialScenario.files,
    errorLog: initialScenario.errorLog,
  });

  return (
    <CodePulseStudio
      initialGraph={initialGraph}
      initialDebugResult={initialDebugResult}
    />
  );
}
