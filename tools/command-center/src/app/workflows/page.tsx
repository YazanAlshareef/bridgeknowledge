import { Gap, Page } from "@/components/ui";
export default function Workflows() {
  return <Page title="Workflows" sub="Active, scheduled, completed and failed runs.">
    <Gap title="No workflow source connected" need="This needs a workflow engine or scheduler that exposes runs (for example scheduled triggers or a CI system) through the snapshot adapter, which has no workflow field yet. A visual builder is deliberately not shown: nothing could execute what it builds." />
  </Page>;
}
