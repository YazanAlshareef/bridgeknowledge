import { describe, expect, it } from "vitest";

import {
  canTransitionComplaint,
  draftReply,
  triageComplaint,
} from "@/server/domain/complaints";

describe("triageComplaint", () => {
  it("treats safety, legal and fraud words as urgent, in English and Arabic", () => {
    for (const text of [
      "I will call a lawyer about this",
      "This school felt unsafe for my daughter",
      "I think this is a scam",
      "سأتصل بمحامي بسبب ما حدث",
      "حصل تحرش في السكن",
    ]) {
      expect(triageComplaint(text), text).toMatchObject({
        severity: "urgent",
        escalate: true,
      });
    }
  });

  it("treats money and personal data as high and escalates them", () => {
    expect(
      triageComplaint("I was charged twice and want a refund"),
    ).toMatchObject({ category: "payment", severity: "high", escalate: true });
    expect(triageComplaint("Please delete my personal data")).toMatchObject({
      category: "data_privacy",
      severity: "high",
    });
  });

  it("does not escalate an ordinary service complaint", () => {
    expect(
      triageComplaint("Your reply was slow and I was waiting a week"),
    ).toMatchObject({ category: "service", severity: "low", escalate: false });
  });

  it("ranks text it does not recognise medium, not low, and never puts the complaint text in the flags", () => {
    const t = triageComplaint("Something happened that I did not like at all");
    expect(t).toMatchObject({ category: "other", severity: "medium" });
    expect(JSON.stringify(t)).not.toContain("did not like");
  });

  it("is deterministic", () => {
    const text = "The embassy appointment was cancelled, my visa is delayed";
    expect(triageComplaint(text)).toEqual(triageComplaint(text));
  });
});

describe("canTransitionComplaint", () => {
  it("allows the working path and reopening a resolved one", () => {
    expect(canTransitionComplaint("new", "triaged")).toBe(true);
    expect(canTransitionComplaint("in_progress", "resolved")).toBe(true);
    expect(canTransitionComplaint("resolved", "in_progress")).toBe(true);
  });
  it("refuses skipping to resolved from new, and leaving closed", () => {
    expect(canTransitionComplaint("new", "resolved")).toBe(false);
    expect(canTransitionComplaint("closed", "in_progress")).toBe(false);
  });
});

describe("draftReply", () => {
  const triage = triageComplaint("I was charged twice");
  it("promises no outcome and says it is a draft that was not sent", () => {
    for (const locale of ["en", "ar"] as const) {
      const text = draftReply(triage, locale, null);
      expect(text).not.toMatch(/refund(ed)? (will|has)|guarantee|compensat/i);
    }
    expect(draftReply(triage, "en", null)).toMatch(
      /draft and has not been sent/,
    );
  });
  it("mentions a policy article only when one was found", () => {
    expect(draftReply(triage, "en", "Refund policy")).toContain(
      "Refund policy",
    );
    expect(draftReply(triage, "en", null)).not.toContain("useful");
  });
});

describe("triage matching (review findings)", () => {
  it("does not mistake ordinary words for urgent or payment words", () => {
    for (const text of [
      "I have an issue with my application and nobody replied",
      "I applied three times and I feel ignored by support",
      "Please give me feedback about the tissue of lies on the website",
      "عندي مشكلة في منصب الموظف",
    ]) {
      expect(triageComplaint(text).severity, text).not.toBe("urgent");
    }
    expect(triageComplaint("I feel the process is slow").category).not.toBe(
      "payment",
    );
    expect(triageComplaint("I applied twice").category).not.toBe("conduct");
  });

  it("still matches the real words, with punctuation around them", () => {
    for (const text of [
      "I will sue, you will see",
      "They threatened me yesterday.",
      "This feels like theft.",
      "I am thinking about suicide",
      "My passport was stolen\nby someone at the school",
    ]) {
      expect(triageComplaint(text).severity, text).toBe("urgent");
    }
  });

  it("matches Arabic inflections and spelling variants", () => {
    for (const text of [
      "هددني المدير",
      "اعتدى عليّ أحد الموظفين",
      "سرقوا أوراقي",
      "هذا ابتزاز",
      "تَهْدِيد", // with diacritics
      "ته\u200Bديد", // zero-width character inside the word
      "تهديـــد", // tatweel
    ]) {
      expect(triageComplaint(text).severity, text).toBe("urgent");
    }
  });
});

describe("triage coverage (second review)", () => {
  it("catches the phrasings the second review found, in Arabic", () => {
    for (const text of [
      "سأبلغ بالشرطة", // I will report to the police (prefix + ال)
      "سأذهب للشرطة", // لل
      "سأتصل للمحامي",
      "اتصلت بمحام", // standard written form of lawyer
      "أفكر أن أنتحر", // self-harm verb
      "سأنتحر",
      "هذه سرقه", // ta marbuta typed as ha
      "شرطه", // same
      "رفعت دعوي", // alef maqsura typed as yeh
      "هددني المدير", // threatened me
      "هو يهددني كل يوم",
      "هي تهددني",
      "حصل ابتزني",
      "حصل تسريب لبياناتي",
      "تم اختراق حسابي",
    ]) {
      expect(triageComplaint(text).severity, text).toBe("urgent");
    }
  });

  it("catches the phrasings the second review found, in English", () => {
    for (const text of [
      "this is harrassment",
      "he was abusive to me",
      "I am suing you",
      "they were stealing from students",
      "it was a robbery",
      "my data was leaked",
      "there was a breach",
      "I want legal advice",
      "talk to a legal\naction team",
      "legal  action", // two spaces
      "I want to hurt myself",
    ]) {
      expect(triageComplaint(text).severity, text).toBe("urgent");
    }
  });

  it("recognises money complaints that do not use the word payment", () => {
    for (const text of [
      "I was overcharged by the agency",
      "I need my money back",
      "I am paying twice for the same thing",
    ]) {
      expect(triageComplaint(text), text).toMatchObject({
        category: "payment",
        severity: "high",
      });
    }
  });

  it("still does not fire on ordinary words", () => {
    for (const text of [
      "I have an issue with the booking",
      "عندي مشكلة مع منصب الموظف",
      "the tissue paper in the room was nice",
    ]) {
      expect(triageComplaint(text).severity, text).not.toBe("urgent");
    }
  });
});

describe("draftReply never reveals the ranking", () => {
  it("is the same text for a serious and an ordinary complaint", () => {
    const serious = triageComplaint("I think this is a scam and the police");
    const ordinary = triageComplaint("Your reply was slow and I was waiting");
    for (const locale of ["en", "ar"] as const) {
      expect(draftReply(serious, locale, null)).toBe(
        draftReply(ordinary, locale, null),
      );
      expect(draftReply(serious, locale, null)).not.toMatch(
        /prompt attention|عاجل/,
      );
    }
  });
});

describe("triage coverage (third review)", () => {
  it("catches harm, abuse and coercion phrasings in English", () => {
    for (const text of [
      "The agent hit me when I refused to sign",
      "He beat my son at the dorm",
      "A teacher touched me inappropriately",
      "I want to die",
      "They confiscated my passport and will not return it",
      "I will file a lawsuit",
      "They forced me to work unpaid",
      "You took my money and disappeared",
      "My daughter does not feel safe at the host family",
      "The school was racist",
    ]) {
      expect(triageComplaint(text).severity, text).toBe("urgent");
    }
  });

  it("catches fused Arabic prefixes and verb forms", () => {
    for (const text of [
      "تعرضت للتهديد",
      "تعرضت للتحرش",
      "تعرضت للنصب",
      "هو يبتزني",
      "سيقتلني",
      "حصل اغتصاب",
      "تمييز عنصري",
    ]) {
      expect(triageComplaint(text).severity, text).toBe("urgent");
    }
  });

  it("does not fire on someone who feels safe", () => {
    expect(
      triageComplaint("I feel safe and the room is nice").severity,
    ).not.toBe("urgent");
  });

  it("does not treat courtesy as a court", () => {
    expect(
      triageComplaint("The staff showed great courtesy").severity,
    ).not.toBe("urgent");
  });
});
