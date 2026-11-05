import { describe, expect, it } from "vitest";

import { progressTrack } from "@/components/application/progress";
import { APPLICATION_STATUSES } from "@/server/domain/enums";

describe("progressTrack", () => {
  it("marks earlier stages done, the current one current, later ones upcoming", () => {
    const track = progressTrack("under_review");
    expect(track?.map((s) => s.state)).toEqual([
      "done",
      "done",
      "current",
      "upcoming",
      "upcoming",
      "upcoming",
    ]);
    expect(track?.map((s) => s.stage)).toEqual([
      "draft",
      "sent",
      "review",
      "offer",
      "accepted",
      "confirmed",
    ]);
  });

  it("puts every status that is not an ending somewhere on the track", () => {
    const ending = ["rejected", "withdrawn", "cancelled"];
    for (const status of APPLICATION_STATUSES) {
      const track = progressTrack(status);
      if (ending.includes(status)) expect(track, status).toBeNull();
      else
        expect(
          track?.filter((s) => s.state === "current"),
          status,
        ).toHaveLength(1);
    }
  });

  it("groups documents with review, offers together, and payment with acceptance", () => {
    const current = (s: Parameters<typeof progressTrack>[0]) =>
      progressTrack(s)?.find((x) => x.state === "current")?.stage;
    expect(current("awaiting_documents")).toBe("review");
    expect(current("conditional_offer")).toBe("offer");
    expect(current("offer_issued")).toBe("offer");
    expect(current("payment_pending")).toBe("accepted");
    expect(current("enrolled")).toBe("confirmed");
  });

  it("shows a finished track as done up to the last stage", () => {
    expect(progressTrack("confirmed")?.at(-1)?.state).toBe("current");
    expect(progressTrack("draft")?.[0].state).toBe("current");
  });
});

describe("progress copy", () => {
  it("isolates the step numbers in Arabic so they keep their order", async () => {
    const { PROGRESS_COPY } =
      await import("@/components/application/progress-copy");
    expect(PROGRESS_COPY.ar.stepOf(2, 6)).toBe("الخطوة ⁦2⁩ من ⁦6⁩");
    expect(PROGRESS_COPY.en.stepOf(2, 6)).toBe("Step 2 of 6");
  });
});
