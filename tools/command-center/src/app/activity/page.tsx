import { loadEcosystem } from "@/server/registry";
import { Page } from "@/components/ui";
import { ActivityFeed } from "@/components/ActivityFeed";

export default async function Activity() {
  const { events } = await loadEcosystem();
  return (
    <Page title="Live Activity" sub="Git commits plus events from session snapshots. Agent, tool and API events appear only when a source records them; nothing is invented.">
      <ActivityFeed initial={events.slice(0, 200)} />
    </Page>
  );
}
