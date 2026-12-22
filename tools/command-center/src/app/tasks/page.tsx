import { loadEcosystem } from "@/server/registry";
import { Page } from "@/components/ui";
import { TaskBoard } from "@/components/TaskBoard";

export const dynamic = "force-dynamic";
export default async function Tasks() {
  const { tasks, agents } = await loadEcosystem();
  return <Page title="Tasks" sub="Stored locally in data/local/tasks.json."><TaskBoard tasks={tasks} agents={agents.map((a) => a.id)} /></Page>;
}
