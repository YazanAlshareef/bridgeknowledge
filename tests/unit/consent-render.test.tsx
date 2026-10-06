import type { ReactElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

import { ClaimDecision } from "@/components/admin/ClaimDecision";
import { AgentLinks } from "@/components/agents/AgentLinks";
import { FamilyLinks } from "@/components/family/FamilyLinks";
import { ToastProvider } from "@/components/ui/toast";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: () => {}, refresh: () => {} }),
}));

const render = (element: ReactElement) => renderToStaticMarkup(element);

const LEGACY =
  /bg-primary|text-primary|border-border-subtle|rounded-token|surface-raised|surface-muted|text-ink-inverted/;
const PHYSICAL = /\b(ml|mr|pl|pr)-\d|text-(left|right)\b|\b(left|right)-\d/;

const when = new Date("2026-09-01T00:00:00Z");

const familyLinks = [
  {
    id: "g1",
    status: "pending" as const,
    relationship: "parent" as const,
    viewerIs: "student" as const,
    otherParty: { userId: "u1", email: "mona@example.test", name: "Mona P" },
    createdAt: when,
    verifiedAt: null,
  },
  {
    id: "g2",
    status: "active" as const,
    relationship: "legal_guardian" as const,
    viewerIs: "student" as const,
    otherParty: { userId: "u2", email: "omar@example.test", name: null },
    createdAt: when,
    verifiedAt: when,
  },
  {
    id: "g3",
    status: "revoked" as const,
    relationship: "parent" as const,
    viewerIs: "student" as const,
    otherParty: { userId: "u3", email: "gone@example.test", name: "Gone" },
    createdAt: when,
    verifiedAt: null,
  },
];

describe("FamilyLinks", () => {
  it("a parent gets a labelled request form built from the shared fields", () => {
    const html = render(<FamilyLinks links={[]} viewerRole="parent" />);
    expect(html).toMatch(
      /<label for="family-email"[^>]*>Your child&#x27;s email address<\/label>/,
    );
    expect(html).toMatch(/<label for="family-relationship"[^>]*>You are their/);
    expect(html).toContain("<select");
    expect(html).toContain("Send request");
    expect(html).toContain("No links yet.");
  });

  it("a student sees a pending ask with Accept and Decline, an active link with a status badge, and not a removed one", () => {
    const html = render(
      <FamilyLinks links={familyLinks} viewerRole="student" />,
    );
    expect(html).toContain("wants to link to your account");
    expect(html).toContain(">Accept<");
    expect(html).toContain(">Decline<");
    // Status is a badge with words, so it never rests on colour.
    expect(html).toContain("Awaiting your answer");
    expect(html).toContain(">Linked<");
    expect(html).toContain(">Remove link<");
    expect(html).toContain("Mona P");
    expect(html).toContain("omar@example.test");
    expect(html).not.toContain("gone@example.test");
    expect(html).not.toContain("<form");
  });

  it("is a list of cards, with no legacy token and no physical left or right", () => {
    const html = render(
      <FamilyLinks links={familyLinks} viewerRole="student" />,
    );
    expect(html).toMatch(/<ul[^>]*>\s*<li/);
    expect(html).not.toMatch(LEGACY);
    expect(html).not.toMatch(PHYSICAL);
  });

  it("renders in Arabic", () => {
    const html = render(
      <FamilyLinks links={familyLinks} viewerRole="student" locale="ar" />,
    );
    expect(html).toContain("يبي يربط حسابه بحسابك");
    expect(html).toContain("بانتظار ردك");
    expect(html).toContain("مربوط");
  });
});

const agentLinks = [
  {
    id: "a1",
    status: "pending" as const,
    viewerIs: "student" as const,
    otherParty: {
      userId: "u1",
      email: "agent@example.test",
      name: "Omar A",
      agencyName: "Gulf Study",
    },
    createdAt: when,
    verifiedAt: null,
  },
];

describe("AgentLinks", () => {
  it("an agent gets a labelled request form", () => {
    const html = render(<AgentLinks links={[]} viewerRole="agent" />);
    expect(html).toMatch(
      /<label for="agent-student-email"[^>]*>The student&#x27;s email address/,
    );
    expect(html).toContain("Send request");
  });

  it("a student sees the ask once, with the agency, and the three actions' words", () => {
    const html = render(<AgentLinks links={agentLinks} viewerRole="student" />);
    expect(html.match(/wants to represent you/g)).toHaveLength(1);
    expect(html).toContain("Gulf Study");
    expect(html).toContain(">Accept<");
    expect(html).toContain(">Decline<");
    expect(html).not.toMatch(LEGACY);
    expect(html).not.toMatch(PHYSICAL);
  });
});

describe("per-row names for repeated buttons", () => {
  it("each consent action says whose request it is on", () => {
    const html = render(
      <FamilyLinks links={familyLinks} viewerRole="student" />,
    );
    expect(html).toContain('aria-label="Accept: Mona P"');
    expect(html).toContain('aria-label="Decline: Mona P"');
    expect(html).toContain('aria-label="Remove link: omar@example.test"');
    const agents = render(
      <AgentLinks links={agentLinks} viewerRole="student" />,
    );
    expect(agents).toContain('aria-label="Accept: Omar A"');
    expect(agents).toContain('aria-label="Decline: Omar A"');
  });

  it("and in Arabic", () => {
    const html = render(
      <FamilyLinks links={familyLinks} viewerRole="student" locale="ar" />,
    );
    expect(html).toContain('aria-label="اقبل: Mona P"');
  });
});

const claimLabels = {
  approve: "Approve",
  reject: "Reject",
  saving: "Saving…",
  failed: "Failed",
  cancel: "Cancel",
  approveTitle: "Approve this claim?",
  approveBody:
    "This lets the account see and answer the school's applications.",
  rejectTitle: "Reject this claim?",
  rejectBody: "The account will not see the school's applications.",
  schoolLabel: "School",
  accountLabel: "Account",
  approvedMessage: "Approved: Bayfront School",
  rejectedMessage: "Rejected: Bayfront School",
};

describe("ClaimDecision", () => {
  const html = render(
    <ToastProvider locale="en">
      <ClaimDecision
        claimId="c1"
        school="Bayfront School"
        claimant="admissions@example.test"
        locale="en"
        headingId="claims-title"
        labels={claimLabels}
      />
    </ToastProvider>,
  );

  it("names the school on both buttons, so five claims are five different buttons", () => {
    expect(html).toContain('aria-label="Approve: Bayfront School"');
    expect(html).toContain('aria-label="Reject: Bayfront School"');
    expect(html).toContain(">Approve<");
    expect(html).toContain(">Reject<");
  });

  it("holds a closed confirm dialog that will name the school and the claimant, and no card button is primary", () => {
    expect(html.match(/<dialog/g)).toHaveLength(1);
    expect(html).not.toMatch(/<dialog[^>]* open/);
    expect(html).toContain("<bdi>Bayfront School</bdi>");
    expect(html).toContain("<bdi>admissions@example.test</bdi>");
    // The card's buttons are secondary; the primary action is the dialog's.
    const card = html.slice(0, html.indexOf("<dialog"));
    expect(card).not.toMatch(/bg-accent/);
    expect(html.slice(html.indexOf("<dialog"))).toMatch(
      /<button[^>]*bg-accent[^>]*>(<[^>]*>)*Approve/,
    );
    expect(html).not.toMatch(LEGACY);
  });
});
