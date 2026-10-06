import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

import { AccommodationList } from "@/components/discovery/AccommodationList";
import { ApplySelectionProvider } from "@/components/discovery/apply-selection";
import { CourseCard, courseFacts } from "@/components/discovery/CourseCard";
import { CourseList } from "@/components/discovery/CourseList";
import { SchoolGallery } from "@/components/discovery/SchoolGallery";
import {
  AboutContent,
  OverviewContent,
  SchoolActionBar,
} from "@/components/discovery/SchoolPageSections";
import {
  applicationErrorMessage,
  SCHOOL_COPY,
} from "@/components/discovery/school-copy";
import {
  applyReturnPath,
  barPrice,
  loginHref,
  parseApplyChoice,
  safeAssetUrl,
  galleryImages,
  groupCourses,
  safeWebsiteUrl,
  schoolSections,
} from "@/components/discovery/school-sections";
import { FactList } from "@/components/ui/fact-list";
import { PriceTag } from "@/components/ui/price-tag";
import { StickyActionBar } from "@/components/ui/sticky-action-bar";
import { AnchorTabs } from "@/components/ui/tabs";

import {
  accommodation,
  bareSchool,
  course,
  schoolWith,
} from "./school-page-fixtures";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: () => {}, refresh: () => {} }),
}));

const inProvider = (node: React.ReactNode) =>
  renderToStaticMarkup(<ApplySelectionProvider>{node}</ApplySelectionProvider>);

describe("CourseCard", () => {
  it("shows the price with its unit, and the enrolment fee as a separate once-only line", () => {
    const html = renderToStaticMarkup(
      <CourseCard
        course={course({
          name: "General English",
          priceAmountMinor: 24000,
          enrolmentFeeMinor: 6000,
        })}
      />,
    );

    expect(html).toContain("£240.00");
    expect(html).toContain("/ week");
    expect(html).toContain("Enrolment fee £60.00, once");
    // The fee is never folded into the price.
    expect(html).not.toContain("£300.00");
  });

  it("says per course for a whole-course price, and omits a zero fee line", () => {
    const html = renderToStaticMarkup(
      <CourseCard
        course={course({
          priceUnit: "per_course",
          priceAmountMinor: 90000,
          enrolmentFeeMinor: 0,
        })}
      />,
    );

    expect(html).toContain("£900.00");
    expect(html).toContain("per course");
    expect(html).not.toContain("/ week");
    expect(html).not.toContain("Enrolment fee");
  });

  it("formats a three-decimal currency and keeps the course's own currency", () => {
    const html = renderToStaticMarkup(
      <CourseCard
        course={course({ priceCurrency: "KWD", priceAmountMinor: 250000 })}
      />,
    );

    expect(html).toContain("250.000");
    expect(html).not.toContain("2,500.00");
  });

  it("says All levels for a course with no minimum, and omits unset limits", () => {
    const html = renderToStaticMarkup(
      <CourseCard
        course={course({
          minEnglishLevel: null,
          lessonsPerWeek: null,
          minAge: null,
          maxAge: null,
        })}
      />,
    );

    expect(html).toContain("All levels");
    expect(html).not.toContain("Lessons a week");
    expect(html).not.toContain(">Ages<");
    expect(html).not.toContain("null");
  });

  it("words the course's facts: lessons, length, level and ages", () => {
    const facts = courseFacts(
      course({
        lessonsPerWeek: 20,
        minWeeks: 2,
        maxWeeks: 24,
        minEnglishLevel: "B1",
        minAge: 16,
        maxAge: 25,
      }),
      "en",
    );

    expect(facts.map((f) => [f.label, f.value])).toEqual([
      ["Lessons a week", "20"],
      ["Course length", "2–24 weeks"],
      ["Minimum level", "B1"],
      ["Ages", "16–25"],
    ]);
  });

  it("is an article with a heading at the level it is given", () => {
    const html = renderToStaticMarkup(
      <CourseCard course={course({ name: "IELTS" })} headingLevel={4} />,
    );

    expect(html).toMatch(/<article/);
    expect(html).toMatch(/<h4[^>]*><bdi>IELTS<\/bdi><\/h4>/);
  });

  it("draws no Select control on the server: without a script it would do nothing", () => {
    const on = inProvider(
      <CourseCard course={course({ name: "IELTS" })} selectable />,
    );
    expect(on).not.toContain('type="radio"');
    expect(on).not.toContain("<button");
    expect(on).not.toContain("Select course");
    expect(on).not.toContain("Selected");
  });

  it("links to the course page only when it has one", () => {
    const without = renderToStaticMarkup(<CourseCard course={course()} />);
    expect(without).not.toContain("View course");

    const withHref = renderToStaticMarkup(
      <CourseCard course={course()} courseHref="/schools/a/courses/b" />,
    );
    expect(withHref).toContain('href="/schools/a/courses/b"');
    expect(withHref).toContain("View course");
  });

  it("never says verified, guaranteed or approved", () => {
    const html = renderToStaticMarkup(<CourseCard course={course()} />);
    expect(html).not.toMatch(/verified|guarantee|approved|official/i);
  });

  it("renders in Arabic with Arabic labels and no em dash", () => {
    const html = renderToStaticMarkup(
      <CourseCard course={course({ enrolmentFeeMinor: 6000 })} locale="ar" />,
    );

    expect(html).toContain("حصص أسبوعيًا");
    expect(html).toContain("كل المستويات");
    expect(html).toContain("رسوم التسجيل");
    expect(html).not.toContain("—");
    expect(html).toContain('dir="rtl"');
  });
});

describe("CourseList grouping", () => {
  const many = (n: number) =>
    Array.from({ length: n }, (_, i) =>
      course({
        slug: `c${i}`,
        name: `Course ${i}`,
        courseType: i % 2 === 0 ? "ielts_preparation" : "general_english",
      }),
    );

  it("keeps up to six courses in one list", () => {
    expect(groupCourses(many(6))).toHaveLength(1);
    expect(groupCourses(many(6))[0]?.type).toBeNull();
  });

  it("groups seven or more by type, in the catalogue's type order", () => {
    const groups = groupCourses(many(7));
    expect(groups.map((g) => g.type)).toEqual([
      "general_english",
      "ielts_preparation",
    ]);
    expect(groups.flatMap((g) => g.courses)).toHaveLength(7);
  });

  it("puts an unknown type last rather than dropping it", () => {
    const groups = groupCourses([
      ...many(6),
      course({ slug: "x", courseType: "from_the_future" }),
    ]);
    expect(groups.at(-1)?.type).toBe("from_the_future");
  });

  it("renders group headings as h3 and cards as h4 under them", () => {
    const html = renderToStaticMarkup(<CourseList courses={many(7)} />);
    expect(html).toMatch(/<h3[^>]*>General English \(3\)<\/h3>/);
    expect(html).toMatch(/<h4/);
    // The group names the type, so the cards do not repeat it as a badge.
    expect(html).not.toMatch(/<span[^>]*rounded-full[^>]*>General English</);
  });

  it("renders a short list with h3 cards and a type badge each", () => {
    const html = renderToStaticMarkup(<CourseList courses={many(2)} />);
    expect(html).toMatch(/<h3/);
    expect(html).not.toMatch(/<h4/);
    expect(html).toContain("rounded-full");
  });
});

describe("schoolSections (tabs)", () => {
  const empty = schoolSections(bareSchool);

  it("has only the overview for a school with nothing in it", () => {
    expect(empty).toEqual(["overview"]);
  });

  it("adds Courses, Accommodation, About and Photos only when each has content", () => {
    expect(schoolSections(schoolWith([course()]))).toEqual([
      "overview",
      "courses",
    ]);
    expect(
      schoolSections(
        schoolWith([course()], { accommodations: [accommodation()] }),
      ),
    ).toEqual(["overview", "courses", "accommodation"]);
    expect(schoolSections({ ...bareSchool, summary: "A school." })).toEqual([
      "overview",
      "about",
    ]);
    expect(
      schoolSections({
        ...bareSchool,
        images: [
          { id: "1", url: "/a.jpg", alt: "A", caption: null, position: 0 },
        ],
      }),
    ).toEqual(["photos", "overview"]);
  });

  it("does not make an About section for a website it will not link", () => {
    expect(
      schoolSections({ ...bareSchool, websiteUrl: "javascript:alert(1)" }),
    ).toEqual(["overview"]);
    expect(
      schoolSections({ ...bareSchool, websiteUrl: "https://example.test" }),
    ).toEqual(["overview", "about"]);
  });

  it("renders exactly the tabs it is given, as links to section ids", () => {
    const html = renderToStaticMarkup(
      <AnchorTabs
        label="On this page"
        items={schoolSections(schoolWith([course()])).map((id) => ({
          id,
          label: SCHOOL_COPY.en.nav[id],
        }))}
        offset="top-16"
        contained
      />,
    );
    expect(html).toContain('href="#overview"');
    expect(html).toContain('href="#courses"');
    expect(html).not.toContain('href="#accommodation"');
    expect(html).not.toContain('href="#photos"');
    expect(html).toContain("top-16");
  });
});

describe("galleryImages and SchoolGallery", () => {
  const image = (id: string, alt: string) => ({
    id,
    url: `https://example.test/${id}.jpg`,
    alt,
    caption: null,
    position: 0,
  });

  it("uses the gallery, else a lone cover photograph, else nothing", () => {
    expect(galleryImages(bareSchool)).toEqual([]);
    expect(
      galleryImages({
        ...bareSchool,
        coverImageUrl: "https://example.test/c.jpg",
        coverImageAlt: "The front",
      }),
    ).toMatchObject([{ url: "https://example.test/c.jpg", alt: "The front" }]);
    expect(
      galleryImages({
        ...bareSchool,
        images: [image("a", "A")],
        coverImageUrl: "https://example.test/c.jpg",
        coverImageAlt: "The front",
      }),
    ).toHaveLength(1);
  });

  it("gives every photograph its real alt, a 3:2 box and dimensions", () => {
    const html = renderToStaticMarkup(
      <SchoolGallery
        images={[image("a", "Students in class"), image("b", "The library")]}
      />,
    );

    expect(html).toContain('alt="Students in class"');
    expect(html.match(/aspect-\[3\/2\]/g)!.length).toBeGreaterThanOrEqual(3);
    expect(html).toContain("object-cover");
    expect(html).toContain('width="1200"');
    expect(html).toContain('height="800"');
    expect(html).toContain("<img");
  });

  it("names each thumbnail for the photograph, as a link to it", () => {
    const html = renderToStaticMarkup(
      <SchoolGallery images={[image("a", "One"), image("b", "Two")]} />,
    );

    expect(html).toContain('aria-label="Show photo 2 of 2: Two"');
    expect(html).toContain('href="https://example.test/b.jpg"');
    expect(html).toContain('aria-current="true"');
  });

  it("draws no thumbnail row for a single photograph", () => {
    const html = renderToStaticMarkup(
      <SchoolGallery images={[image("a", "Only")]} />,
    );
    expect(html).not.toContain("Choose a photo");
  });

  it("only the large photograph loads eagerly", () => {
    const html = renderToStaticMarkup(
      <SchoolGallery images={[image("a", "One"), image("b", "Two")]} />,
    );
    expect(html.match(/loading="eager"/g)).toHaveLength(1);
    expect(html).toContain('loading="lazy"');
  });
});

describe("AccommodationList", () => {
  it("shows the rate with its own unit, and plain women-only and men-only badges", () => {
    const html = renderToStaticMarkup(
      <AccommodationList
        accommodations={[
          accommodation({
            name: "Night rate",
            priceUnit: "per_night",
            priceAmountMinor: 3200,
            isFemaleOnly: true,
          }),
          accommodation({ name: "Men's hall", isMaleOnly: true }),
        ]}
      />,
    );

    expect(html).toContain("£32.00");
    expect(html).toContain("per night");
    expect(html).toContain("/ week");
    expect(html).toContain("Female students only");
    expect(html).toContain("Male students only");
  });

  it("draws no Select control on the server either", () => {
    const list = [accommodation({ name: "Homestay A" })];
    const html = inProvider(
      <AccommodationList accommodations={list} selectable />,
    );
    expect(html).not.toContain("<button");
    expect(html).not.toContain("Select accommodation");
  });
});

describe("OverviewContent and AboutContent", () => {
  it("says what the school offers, from counts, with no invented claim", () => {
    const html = renderToStaticMarkup(
      <OverviewContent
        locale="en"
        school={schoolWith([course(), course()], {
          accommodations: [accommodation()],
        })}
      />,
    );

    expect(html).toContain("2 courses and 1 accommodation option");
    expect(html).toContain("never convert");
    expect(html).not.toMatch(/popular|best|top-rated|trusted/i);
  });

  it("says plainly when there are no courses", () => {
    const html = renderToStaticMarkup(
      <OverviewContent locale="en" school={bareSchool} />,
    );
    expect(html).toContain("no courses listed yet");
  });

  it("links the website only when it is http or https, in a new tab", () => {
    const html = renderToStaticMarkup(
      <AboutContent
        locale="en"
        school={{
          summary: "Short.",
          description: "Long.",
          websiteUrl: "https://example.test/",
        }}
      />,
    );
    expect(html).toContain('href="https://example.test/"');
    expect(html).toContain('target="_blank"');
    expect(html).toContain('rel="noopener noreferrer"');

    const bad = renderToStaticMarkup(
      <AboutContent
        locale="en"
        school={{ summary: "S", description: null, websiteUrl: "javascript:x" }}
      />,
    );
    expect(bad).not.toContain("href=");
  });

  it("safeWebsiteUrl accepts http(s) only", () => {
    expect(safeWebsiteUrl("https://a.test")).toBe("https://a.test/");
    expect(safeWebsiteUrl("http://a.test/x")).toBe("http://a.test/x");
    expect(safeWebsiteUrl("javascript:alert(1)")).toBeNull();
    expect(safeWebsiteUrl("data:text/html,x")).toBeNull();
    expect(safeWebsiteUrl("not a url")).toBeNull();
    expect(safeWebsiteUrl(null)).toBeNull();
  });
});

describe("the phone action bar", () => {
  it("says From and the one price when there is one line", () => {
    const html = renderToStaticMarkup(
      <SchoolActionBar
        locale="en"
        prices={[
          { currency: "GBP", unit: "per_week", lowestPriceMinor: 17300 },
        ]}
      />,
    );

    expect(html).toContain("From");
    expect(html).toContain("£173.00");
    expect(html).toContain("/ week");
    expect(html).toContain('href="#apply"');
    expect(html).toContain("Start application");
    expect(html).toContain("lg:hidden");
    expect(html).toContain("data-action-bar");
  });

  it("names the currencies instead of picking one price when there are several", () => {
    const html = renderToStaticMarkup(
      <SchoolActionBar
        locale="en"
        prices={[
          { currency: "GBP", unit: "per_week", lowestPriceMinor: 24000 },
          { currency: "SAR", unit: "per_week", lowestPriceMinor: 120000 },
        ]}
      />,
    );

    expect(html).toContain("Prices in");
    expect(html).toContain("GBP");
    expect(html).toContain("SAR");
    expect(html).not.toContain("240.00");
    expect(html).not.toContain("1,200.00");
  });

  it("barPrice treats a weekly price beside a package as several, not one", () => {
    expect(
      barPrice([
        { currency: "GBP", unit: "per_week", lowestPriceMinor: 1 },
        { currency: "GBP", unit: "per_course", lowestPriceMinor: 2 },
      ]),
    ).toEqual({ kind: "several", currencies: ["GBP"] });
    expect(barPrice([])).toEqual({ kind: "none" });
  });
});

describe("applicationErrorMessage", () => {
  it("is Arabic for every code in Arabic, with no English server text", () => {
    for (const code of [
      "unauthenticated",
      "forbidden",
      "validation_failed",
      "rate_limited",
      "not_found",
      "internal",
      "weird",
    ]) {
      const text = applicationErrorMessage("ar", {
        code,
        message: "Server said this in English",
      });
      expect(text).toMatch(/[؀-ۿ]/);
      expect(text).not.toContain("Server said");
    }
  });

  it("keeps the server's specific message in English for a forbidden or invalid request", () => {
    expect(
      applicationErrorMessage("en", {
        code: "forbidden",
        message: "Choose the student you are applying for.",
      }),
    ).toBe("Choose the student you are applying for.");
  });

  it("uses a plain sentence in English for an internal error, not its text", () => {
    expect(
      applicationErrorMessage("en", { code: "internal", message: "boom" }),
    ).toBe(SCHOOL_COPY.en.errors.generic);
    expect(applicationErrorMessage("en", null)).toBe(
      SCHOOL_COPY.en.errors.generic,
    );
  });

  it("has no em dash in any Arabic string on the page", () => {
    const flat = JSON.stringify(SCHOOL_COPY.ar, (_k, v) =>
      typeof v === "function" ? String(v) : v,
    );
    expect(flat).not.toContain("—");
  });
});

describe("band tones", () => {
  it("FactList on a band uses band colours only, and can span two columns", () => {
    const html = renderToStaticMarkup(
      <FactList
        tone="band"
        columns={5}
        items={[
          { label: "From", value: "x", wide: true },
          { label: "B", value: "y" },
        ]}
      />,
    );
    expect(html).toContain("text-band-muted");
    expect(html).toContain("text-band-ink");
    expect(html).not.toContain("text-ink");
    expect(html).toContain("lg:grid-cols-5");
    expect(html).toContain("col-span-2");
  });

  it("PriceTag on a band keeps its unit and uses band colours", () => {
    const html = renderToStaticMarkup(
      <PriceTag
        amountMinor={24000}
        currency="GBP"
        locale="en"
        unit="week"
        tone="band"
      />,
    );
    expect(html).toContain("text-band-ink");
    expect(html).toContain("text-band-muted");
    expect(html).not.toContain("text-ink ");
    expect(html).toContain("/ week");
  });

  it("the weeks hint agrees with its number", () => {
    const hint = SCHOOL_COPY.en.apply.durationHint;
    expect(hint(1, null)).toBe("1 week or more");
    expect(hint(4, 4)).toBe("4 weeks");
    expect(hint(2, 24)).toBe("2 to 24 weeks");
  });
});

describe("the choice carried through sign in", () => {
  const school = {
    courses: [
      { id: "c1", minWeeks: 2, maxWeeks: 24 },
      { id: "c2", minWeeks: 4, maxWeeks: null },
    ],
    accommodations: [{ id: "a1" }],
  };

  it("keeps a course, an accommodation and weeks that are this school's and in range", () => {
    expect(
      parseApplyChoice(
        { course: "c1", accommodation: "a1", weeks: "6" },
        school,
      ),
    ).toEqual({ courseId: "c1", accommodationId: "a1", weeks: "6" });
    expect(parseApplyChoice({ course: "c2", weeks: "52" }, school).weeks).toBe(
      "52",
    );
  });

  it("drops an id that is not this school's, and weeks with no course or out of range", () => {
    expect(parseApplyChoice({ course: "elsewhere" }, school).courseId).toBe("");
    expect(
      parseApplyChoice({ accommodation: "x" }, school).accommodationId,
    ).toBe("");
    expect(parseApplyChoice({ weeks: "6" }, school).weeks).toBe("");
    expect(parseApplyChoice({ course: "c1", weeks: "1" }, school).weeks).toBe(
      "",
    );
    expect(parseApplyChoice({ course: "c1", weeks: "25" }, school).weeks).toBe(
      "",
    );
    expect(parseApplyChoice({ course: "c1", weeks: "6.5" }, school).weeks).toBe(
      "",
    );
    expect(parseApplyChoice({ course: "c1", weeks: "-3" }, school).weeks).toBe(
      "",
    );
  });

  it("takes the first value of a repeated parameter, and nothing from nothing", () => {
    expect(parseApplyChoice({ course: ["c2", "c1"] }, school).courseId).toBe(
      "c2",
    );
    expect(parseApplyChoice({}, school)).toEqual({
      courseId: "",
      accommodationId: "",
      weeks: "",
    });
  });

  it("builds the return path with the choice, and encodes the whole path as next", () => {
    const path = applyReturnPath("a-school", {
      courseId: "c1",
      accommodationId: "",
      weeks: "6",
    });
    expect(path).toBe("/schools/a-school?course=c1&weeks=6#apply");
    expect(loginHref(path)).toBe(
      "/login?next=%2Fschools%2Fa-school%3Fcourse%3Dc1%26weeks%3D6%23apply",
    );
    expect(
      applyReturnPath("a-school", {
        courseId: "",
        accommodationId: "",
        weeks: "6",
      }),
    ).toBe("/schools/a-school#apply");
  });
});

describe("safeAssetUrl and the gallery's links", () => {
  it("allows http(s) and paths on this origin, nothing else", () => {
    expect(safeAssetUrl("https://a.test/x.jpg")).toBe("https://a.test/x.jpg");
    expect(safeAssetUrl("/icon.svg")).toBe("/icon.svg");
    expect(safeAssetUrl("//evil.test/x")).toBeNull();
    expect(safeAssetUrl("data:image/svg+xml,<svg/>")).toBeNull();
    expect(safeAssetUrl("javascript:alert(1)")).toBeNull();
    expect(safeAssetUrl("ftp://a.test/x")).toBeNull();
    expect(safeAssetUrl("")).toBeNull();
    expect(safeAssetUrl(null)).toBeNull();
  });

  it("links a thumbnail only when its address is safe, else it is a button", () => {
    const html = renderToStaticMarkup(
      <SchoolGallery
        images={[
          {
            id: "a",
            url: "https://a.test/a.jpg",
            alt: "A",
            caption: null,
            position: 0,
          },
          {
            id: "b",
            url: "data:image/png;base64,AAAA",
            alt: "B",
            caption: null,
            position: 1,
          },
        ]}
      />,
    );
    expect(html).toContain('href="https://a.test/a.jpg"');
    expect(html).not.toContain('href="data:');
    expect(html).toMatch(/<button[^>]*aria-label="Show photo 2 of 2: B"/);
  });
});

describe("StickyActionBar hideFrom", () => {
  it("keeps the bar to lg and keys the room to the same width", () => {
    const html = renderToStaticMarkup(
      <StickyActionBar hideFrom="lg">Go</StickyActionBar>,
    );
    expect(html).toContain("lg:hidden");
    expect(html).not.toContain("sm:hidden");
    expect(html).toContain('data-action-bar="tablet"');
  });
});

describe("Arabic bar copy", () => {
  it("names the currencies after a whole phrase, not a dangling prefix", () => {
    expect(SCHOOL_COPY.ar.bar.pricesIn).toBe("الأسعار بعملة");
    expect(JSON.stringify(SCHOOL_COPY.en.bar)).not.toContain("From");
  });

  it("has no state word in the Select labels, which stay constant", () => {
    expect(SCHOOL_COPY.en.courses).not.toHaveProperty("selected");
    expect(SCHOOL_COPY.en.accommodation).not.toHaveProperty("selected");
  });
});
