import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { AgentCard } from "@/components/admin/agents/agent-card";
import { AGENTS_COPY } from "@/components/admin/agents/agents-copy";
import { ApprovalQueue } from "@/components/admin/agents/approval-queue";
import { ExecutionList } from "@/components/admin/agents/execution-list";
import { makeFormat } from "@/components/admin/agents/format";
import { StatRow } from "@/components/admin/agents/stat-row";
import type { AiAgentSummary } from "@/server/services/ai-agent-registry.service";
import type { ExecutionSummary } from "@/server/services/ai-agent-execution.service";

const agent = (over: Partial<AiAgentSummary> = {}): AiAgentSummary => ({
  id: "a1",
  key: "marketing",
  nameEn: "Marketing Agent",
  nameAr: "وكيل التسويق",
  purposeEn: "Drafts campaigns.",
  purposeAr: "يجهّز الحملات.",
  implementationStatus: "planned",
  controlState: "active",
  runtimeStatus: null,
  inFlight: { queued: 0, running: 0, waiting_approval: 0 },
  pendingApprovals: 0,
  failuresLast24h: 0,
  lastActivityAt: null,
  lastSuccessAt: null,
  currentTask: null,
  ...over,
});

const execution = (over: Partial<ExecutionSummary> = {}): ExecutionSummary => ({
  id: "e1",
  agentKey: "marketing",
  agentNameEn: "Marketing Agent",
  agentNameAr: "وكيل التسويق",
  taskId: null,
  taskDescription: "Draft the winter post",
  status: "failed",
  attempt: 1,
  retryOfExecutionId: null,
  triggerKind: "manual",
  createdAt: new Date("2026-10-09T10:00:00Z"),
  startedAt: new Date("2026-10-09T10:00:01Z"),
  finishedAt: new Date("2026-10-09T10:01:00Z"),
  lastEventAt: new Date("2026-10-09T10:01:00Z"),
  currentStep: null,
  nextStep: null,
  waitingOn: null,
  errorSummary: "The drafting service did not answer",
  cancelRequestedAt: null,
  stalled: false,
  ...over,
});

describe("Control Room: empty and honest states", () => {
  it("a planned agent says it is not running instead of showing blank activity rows", () => {
    const html = renderToStaticMarkup(
      <AgentCard agent={agent()} locale="en" format={makeFormat("en")} />,
    );
    expect(html).toContain("Planned");
    expect(html).toContain(AGENTS_COPY.en.directory.notRunningNote);
    // No "Last activity" grid for something that cannot have any.
    expect(html).not.toContain(AGENTS_COPY.en.directory.lastActivity);
    expect(html).not.toMatch(/Idle|Running/);
  });

  it("a disabled agent says it takes no tasks", () => {
    const html = renderToStaticMarkup(
      <AgentCard
        agent={agent({ implementationStatus: "disabled" })}
        locale="en"
        format={makeFormat("en")}
      />,
    );
    expect(html).toContain(AGENTS_COPY.en.directory.disabledNote);
  });

  it("a connected, idle agent is shown idle, with its facts", () => {
    const html = renderToStaticMarkup(
      <AgentCard
        agent={agent({
          implementationStatus: "connected",
          runtimeStatus: "idle",
        })}
        locale="en"
        format={makeFormat("en")}
      />,
    );
    expect(html).toContain("Connected");
    expect(html).toContain("Idle");
    expect(html).toContain(AGENTS_COPY.en.directory.lastActivity);
  });

  it("an empty approval queue says so", () => {
    const html = renderToStaticMarkup(
      <ApprovalQueue approvals={[]} locale="en" format={makeFormat("en")} />,
    );
    expect(html).toContain(AGENTS_COPY.en.approvals.none);
    expect(html).not.toContain("<button");
  });

  it("a failed execution says so in words, with its error", () => {
    const html = renderToStaticMarkup(
      <ExecutionList
        executions={[execution()]}
        locale="en"
        format={makeFormat("en")}
      />,
    );
    expect(html).toContain("Failed");
    expect(html).toContain("The drafting service did not answer");
  });

  it("a stalled execution is flagged in words", () => {
    const html = renderToStaticMarkup(
      <ExecutionList
        executions={[
          execution({ status: "running", stalled: true, errorSummary: null }),
        ]}
        locale="en"
        format={makeFormat("en")}
      />,
    );
    expect(html).toContain(AGENTS_COPY.en.history.stalled);
  });

  it("the Arabic page renders the same states in Arabic", () => {
    const html = renderToStaticMarkup(
      <AgentCard agent={agent()} locale="ar" format={makeFormat("ar")} />,
    );
    expect(html).toContain("وكيل التسويق");
    expect(html).toContain(AGENTS_COPY.ar.directory.notRunningNote);
  });
});

describe("StatRow", () => {
  it("keeps description-list markup valid: a link lives inside the term", () => {
    const html = renderToStaticMarkup(
      <StatRow
        label="Overview"
        stats={[
          { id: "a", label: "Need approval", value: "2", href: "#approvals" },
          { id: "b", label: "Total", value: "8" },
        ]}
      />,
    );
    expect(html).toMatch(/<dt[^>]*><a [^>]*href="#approvals"/);
    // Nothing but dt/dd inside a group.
    expect(html).not.toMatch(/<div[^>]*><a /);
  });
});
