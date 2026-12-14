import { readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import {
  allArabicStrings,
  filesWithArabic,
  type ArabicString,
} from "./arabic-corpus";
import {
  bannedIn,
  checkString,
  englishLeftovers,
  mixesRegions,
  normalise,
  reviewIn,
  renderAllowedMarkdown,
  renderBannedMarkdown,
} from "./arabic-style-check";
import { COPY_SETS } from "./copy-sets";
import { BANNED, ENGLISH_ALLOWED, LATIN_BY_DESIGN } from "./data/arabic-style";
import { KNOWN_STYLE_VIOLATIONS } from "./data/arabic-known-violations";

const GUIDE = readFileSync(join(process.cwd(), "docs/ARABIC_STYLE.md"), "utf8");
const SEP = "\u0000";

describe("the Arabic style checks (what each rule catches, and what it must not)", () => {
  it("catches the words the audit named, with and without a prefix", () => {
    expect(bannedIn("استلمناه ولسه ما رددنا عليه")).toContain(
      "levantine-egyptian",
    );
    expect(bannedIn("رمز التسجيل اللي انعطاك لما صار حسابك")).toEqual(
      expect.arrayContaining(["dialect-passive", "colloquial-function-words"]),
    );
    expect(bannedIn("إجابات الدعم مطفية حاليًا.")).toContain("foreign-odd");
    // A leading و or ب does not hide a banned word.
    expect(bannedIn("وبالحين يشتغل")).toEqual(
      expect.arrayContaining(["najdi-gulf-only", "colloquial-verbs"]),
    );
  });

  it("leaves ordinary standard Arabic alone", () => {
    for (const fine of [
      "الذي يقدمه المعهد", // «الذي» ends in ذي
      "ارتدى لبس الدراسة", // «لبس» ends in بس
      "لدي حساب", // «لدي» ends in دي
      "اختر الموقف المناسب", // «موقف» without the shadda of موقّف
      "في 30 ثانية", // seconds, not «another»
      "ارجع للصفحة الرئيسية", // «ارجع» is not «يرجّع»
      "مستوى متقدم", // the C1 label
      "اكتب أسبوعين أو أكثر.",
    ]) {
      expect(bannedIn(fine), fine).toEqual([]);
    }
  });

  it("splits errors from REVIEW words: a Gulf-white word is counted, never an error", () => {
    for (const white of [
      "الذي اللي يظهر",
      "عشان تكمل",
      "تقدر تحفظ",
      "ممكن تتغير",
      "لازم تكتب",
      "هذا بس للتجربة",
      "ما حفظت شي",
      "حاول مرة ثانية",
      "ما فيه معاهد",
    ]) {
      expect(reviewIn(white), white).not.toEqual([]);
      expect(checkString("src/a.ts", white), white).toBeNull();
    }
    // A region-only word is an error even beside white words.
    expect(checkString("src/a.ts", "اللي ولسه ما رددنا")?.rules).toContain(
      "levantine-egyptian",
    );
  });

  it("catches the shapes the first list missed: مين, علّم على, جات, spoken conjunctions, كم for 'a few', أي أحد, لا شي", () => {
    for (const bad of [
      "مين اللي يسجّل؟",
      "علّم على المربع",
      "أو من وين جات",
      "أول ما يقبل",
      "وقت ما قدّمت",
      "لما تكتمل الشروط",
      "انتظر كم دقيقة",
      "كم كلمة عادية تتذكرها",
      "أي أحد يملكه",
      "فنعرض لك لا شي",
    ]) {
      expect(checkString("src/a.ts", bad), bad).not.toBeNull();
    }
  });

  it("files ياخذ under spelling, not dialect, and reads ملغى as correct", () => {
    expect(bannedIn("ياخذ دقيقتين")).toEqual(["hamza-and-tanween-spelling"]);
    expect(bannedIn("يأخذ دقيقتين")).toEqual([]);
    expect(bannedIn("الطلب ملغي")).toContain("hamza-and-tanween-spelling");
    expect(bannedIn("الطلب ملغى")).toEqual([]);
    expect(bannedIn("جاري الحفظ")).toContain("hamza-and-tanween-spelling");
    expect(bannedIn("جارٍ الحفظ")).toEqual([]);
    expect(bannedIn("أنشئ حساب")).toContain("hamza-and-tanween-spelling");
    expect(bannedIn("أنشئ حسابًا")).toEqual([]);
    expect(bannedIn("مبلغ كافي")).toContain("hamza-and-tanween-spelling");
    expect(bannedIn("مبلغ كافٍ")).toEqual([]);
  });

  it("still bans the colloquial هال prefix but not the place name Halifax", () => {
    expect(bannedIn("هالصفحة")).toContain("najdi-gulf-only");
    expect(bannedIn("هاليفاكس")).toEqual([]);
  });

  it("files إيه with the Najdi and Gulf words", () => {
    expect(bannedIn("إيه، كمّل")).toContain("najdi-gulf-only");
  });

  it("does not catch a plain ما + past-verb negation (valid Standard Arabic)", () => {
    expect(bannedIn("ما رأيت المعهد")).toEqual([]);
  });

  it("catches «another» (ثانية) but not the number plus seconds", () => {
    expect(bannedIn("حاول مرة ثانية")).toContain("colloquial-function-words");
    expect(bannedIn("خيارات تناسبك في 30 ثانية")).toEqual([]);
  });

  it("catches the mixed-region sentence found in the agents page, and only a mix", () => {
    const mixed = "كل وكيل في المنصة، وش يسوي الحين، وايش يحتاج شخص.";
    expect(mixesRegions(mixed)).toBe(true);
    expect(mixesRegions("وش يسوي الحين")).toBe(false); // Najdi only: banned elsewhere, not a mix
    expect(mixesRegions("ايش يحتاج شخص")).toBe(false); // Hijazi only
  });

  it("flags the brand in Latin and any English leftover, and allows the listed codes", () => {
    expect(
      englishLeftovers("منصة Bridge Knowledge للدراسة", "src/a.ts"),
    ).toEqual(["Bridge", "Knowledge"]);
    expect(englishLeftovers("اختر من A1 إلى C2 بعملة GBP", "src/a.ts")).toEqual(
      [],
    );
    expect(englishLeftovers("استخدام النموذج اليوم (UTC)", "src/a.ts")).toEqual(
      ["UTC"],
    );
    // A deliberate display example in a bidi isolate is exempt.
    expect(englishLeftovers("مثل ⁦abcd-efgh-2345⁩", "src/a.ts")).toEqual([]);
    // Scoped: environment names are allowed in the admin files only.
    expect(
      englishLeftovers("اضبط CRON_SECRET", "src/components/admin/runtime/x.ts"),
    ).toEqual([]);
    expect(
      englishLeftovers("اضبط CRON_SECRET", "src/components/home/x.ts"),
    ).toEqual(["CRON", "SECRET"]);
  });

  it("flags a hand-written count next to a noun, and not the helper's output", () => {
    expect(bannedIn("{} أسبوع")).toContain("raw-count");
    expect(bannedIn("شوهدت {n} مرة")).toContain("raw-count");
    expect(bannedIn("مدة الدورة {}")).toEqual([]);
  });

  it("flags spelling and punctuation: tanween, ASCII commas, curly quotes, dashes, Arabic digits", () => {
    expect(bannedIn("موقوفة مؤقتاً")).toContain("tanween");
    expect(bannedIn("موقوفة مؤقتًا")).toEqual([]);
    expect(bannedIn("اختر, ثم تابع")).toContain("punctuation");
    expect(bannedIn("اختر “هذا”")).toContain("punctuation");
    expect(bannedIn("المدة — أسبوعان")).toContain("punctuation");
    expect(bannedIn("المدة ١٢ أسبوعًا")).toContain("digits");
    expect(bannedIn("اختر «هذا»، ثم تابع؟")).toEqual([]);
  });

  it("reads letters the way the guide does: diacritics and hamza forms do not hide a word", () => {
    expect(normalise("إيش")).toBe("ايش");
    expect(normalise("لَسّه")).toBe("لسه");
    expect(bannedIn("إيْش يحتاج")).toContain("hijazi-only");
  });

  it("has a replacement and a reason for every banned entry", () => {
    for (const entry of BANNED) {
      expect(entry.why.length, entry.id).toBeGreaterThan(20);
      const hints = [
        ...Object.values(entry.words ?? {}),
        ...Object.values(entry.bare ?? {}),
        ...Object.values(entry.exact ?? {}),
        ...(entry.patterns ?? []).map((p) => p.instead),
        ...(entry.rawPatterns ?? []).map((p) => p.instead),
      ];
      expect(hints.length, entry.id).toBeGreaterThan(0);
      for (const hint of hints) expect(hint.trim(), entry.id).not.toBe("");
    }
  });
});

describe("Arabic copy in src/ against the style rules", () => {
  const strings: ArabicString[] = allArabicStrings();
  const key = (file: string, text: string) => `${file}${SEP}${text}`;

  const current = new Map<
    string,
    { file: string; text: string; rules: string[] }
  >();
  for (const s of strings) {
    const finding = checkString(s.file, s.text);
    if (finding) current.set(key(s.file, s.text), finding);
  }
  const known = new Set(
    KNOWN_STYLE_VIOLATIONS.map(([file, text]) => key(file, text)),
  );

  it("actually reads the corpus (a scan that finds nothing proves nothing)", () => {
    expect(strings.length).toBeGreaterThan(1500);
    expect(filesWithArabic().length).toBeGreaterThan(50);
    expect(current.size).toBeGreaterThan(100);
  });

  const reviewStrings = new Set(
    strings
      .filter((s) => reviewIn(s.text).length > 0)
      .map((s) => key(s.file, s.text)),
  );

  it(`reports the REVIEW count (${reviewStrings.size} strings), which is not enforced`, () => {
    // Gulf-white words are for the native reader to keep or relax. They are
    // counted here so the number is visible in the test run; nothing fails on it.
    expect(reviewStrings.size).toBeGreaterThanOrEqual(0);
  });

  it("has no NEW violation: every string that breaks a rule is already on the known list", () => {
    const fresh = [...current.entries()]
      .filter(([k]) => !known.has(k))
      .map(([, f]) => `${f.file}: ${f.rules.join(",")}: ${f.text}`);
    expect(
      fresh,
      "fix these strings; do not add them to the known list",
    ).toEqual([]);
  });

  it("has no STALE entry: every string on the known list still breaks a rule (the list only shrinks)", () => {
    const stale = KNOWN_STYLE_VIOLATIONS.filter(
      ([file, text]) => !current.has(key(file, text)),
    ).map(([file, text]) => `${file}: ${text}`);
    expect(
      stale,
      "these are fixed (or reworded): delete them from the known list",
    ).toEqual([]);
  });

  it("lists no duplicate", () => {
    expect(known.size).toBe(KNOWN_STYLE_VIOLATIONS.length);
  });

  it("leaves no Arabic copy set with an all-English string in it, except by design", () => {
    const leaves = (value: unknown, path = ""): [string, string][] => {
      if (Array.isArray(value))
        return value.flatMap((v, i) => leaves(v, `${path}[${i}]`));
      if (typeof value === "function") {
        // A builder: call it with Arabic arguments and read what it returns.
        try {
          const out = (value as (...a: unknown[]) => unknown)("س", "ص", "ع");
          return typeof out === "string" ? [[path, out]] : [];
        } catch {
          return [];
        }
      }
      if (value && typeof value === "object") {
        return Object.entries(value).flatMap(([k, v]) =>
          leaves(v, `${path}.${k}`),
        );
      }
      return typeof value === "string" ? [[path, value]] : [];
    };
    const untranslated: string[] = [];
    for (const { name, set } of COPY_SETS) {
      for (const [path, text] of leaves(set.ar)) {
        if (/[ء-ي]/.test(text) || !/[A-Za-z]/.test(text)) continue;
        const intended = LATIN_BY_DESIGN.some(
          (l) => l.set === name && new RegExp(l.path).test(path),
        );
        if (!intended) untranslated.push(`${name}${path}: ${text}`);
      }
    }
    expect(untranslated).toEqual([]);
  });
});

describe("docs/ARABIC_STYLE.md and the machine-readable lists", () => {
  const between = (tag: string) => {
    const match = GUIDE.match(
      new RegExp(`<!-- ${tag}:start -->([\\s\\S]*?)<!-- ${tag}:end -->`),
    );
    expect(match, `the guide has no ${tag} block`).not.toBeNull();
    return match![1]!.trim();
  };

  it("prints the banned list that the scan runs, word for word", () => {
    expect(between("banned")).toBe(renderBannedMarkdown().trim());
  });

  it("prints the English allow-list that the scan runs", () => {
    expect(between("allowed")).toBe(renderAllowedMarkdown().trim());
    expect(ENGLISH_ALLOWED.length).toBeGreaterThan(0);
  });
});
