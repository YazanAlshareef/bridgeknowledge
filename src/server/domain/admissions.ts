import type { ApplicationStatus, CefrLevel } from "@/server/domain/enums";
import { CEFR_LEVELS } from "@/server/domain/enums";

/**
 * Admissions enquiries (D-0040): pure rules, no database and no model.
 *
 * An enquiry is a DRAFT message to a college, prepared from facts the platform
 * already holds (the application and the published catalogue) for a member of
 * staff to review. The rules below decide what is missing or conflicting; they
 * never decide what a college requires, has available, or has replied. Those
 * are the college's to say, and a person records them.
 */

export const ENQUIRY_STATUSES = [
  "needs_info",
  "drafted",
  "approved",
  "sent",
  "response_received",
  "closed",
] as const;
export type EnquiryStatus = (typeof ENQUIRY_STATUSES)[number];

export const ENQUIRY_LIMITS = { subject: 150, body: 4000, note: 1000 } as const;

const TRANSITIONS: Record<EnquiryStatus, readonly EnquiryStatus[]> = {
  needs_info: ["drafted", "approved", "closed"],
  drafted: ["needs_info", "approved", "closed"],
  // Editing an approved draft withdraws the approval.
  approved: ["drafted", "sent", "closed"],
  sent: ["response_received", "closed"],
  response_received: ["closed"],
  closed: [],
};

export function canTransitionEnquiry(
  from: EnquiryStatus,
  to: EnquiryStatus,
): boolean {
  return TRANSITIONS[from].includes(to);
}

/** Things staff must look at before a draft can go. Codes, never the person's words. */
export const ENQUIRY_FLAGS = [
  // Missing: the platform does not hold it.
  "start_date_missing",
  "duration_missing",
  "age_unknown",
  "english_level_unknown",
  // Conflicting: what is held does not fit the catalogue.
  "duration_out_of_range",
  "age_out_of_range",
  "english_level_below_minimum",
  "start_date_in_past",
  "course_not_published",
  "school_not_published",
  "application_not_active",
  // The text no longer matches the facts it was written from.
  "draft_out_of_date",
] as const;
export type EnquiryFlag = (typeof ENQUIRY_FLAGS)[number];

/** What the checks and the draft need. Structural, so tests need no database. */
export interface EnquiryFacts {
  reference: string;
  applicationStatus: ApplicationStatus;
  schoolName: string;
  cityName: string;
  countryName: string;
  schoolPublished: boolean;
  courseName: string;
  coursePublished: boolean;
  minWeeks: number;
  maxWeeks: number | null;
  minAge: number | null;
  maxAge: number | null;
  minEnglishLevel: CefrLevel | null;
  durationWeeks: number | null;
  /** yyyy-mm-dd */
  intendedStartDate: string | null;
  /** yyyy-mm-dd, from the student's profile if there is one. */
  studentDateOfBirth: string | null;
  studentEnglishLevel: CefrLevel | null;
  /** yyyy-mm-dd; passed in so the rules are deterministic. */
  today: string;
}

/** Whole years between two yyyy-mm-dd dates. */
export function ageOn(dateOfBirth: string, on: string): number {
  const [by, bm, bd] = dateOfBirth.split("-").map(Number);
  const [oy, om, od] = on.split("-").map(Number);
  return oy - by - (om < bm || (om === bm && od < bd) ? 1 : 0);
}

const INACTIVE: readonly ApplicationStatus[] = [
  "rejected",
  "withdrawn",
  "cancelled",
];

export function checkEnquiry(f: EnquiryFacts): EnquiryFlag[] {
  const flags: EnquiryFlag[] = [];
  if (INACTIVE.includes(f.applicationStatus))
    flags.push("application_not_active");
  if (!f.schoolPublished) flags.push("school_not_published");
  if (!f.coursePublished) flags.push("course_not_published");

  if (!f.intendedStartDate) flags.push("start_date_missing");
  else if (f.intendedStartDate < f.today) flags.push("start_date_in_past");

  if (f.durationWeeks === null) flags.push("duration_missing");
  else if (
    f.durationWeeks < f.minWeeks ||
    (f.maxWeeks !== null && f.durationWeeks > f.maxWeeks)
  )
    flags.push("duration_out_of_range");

  if (f.minAge !== null || f.maxAge !== null) {
    if (!f.studentDateOfBirth) flags.push("age_unknown");
    else {
      const age = ageOn(f.studentDateOfBirth, f.intendedStartDate ?? f.today);
      if (
        (f.minAge !== null && age < f.minAge) ||
        (f.maxAge !== null && age > f.maxAge)
      )
        flags.push("age_out_of_range");
    }
  }

  if (f.minEnglishLevel) {
    if (!f.studentEnglishLevel) flags.push("english_level_unknown");
    else if (
      CEFR_LEVELS.indexOf(f.studentEnglishLevel) <
      CEFR_LEVELS.indexOf(f.minEnglishLevel)
    )
      flags.push("english_level_below_minimum");
  }
  return flags;
}

/** Marks in a draft that staff must replace before it can be approved. */
export const PLACEHOLDER = /staff\s+to\s+add/i;

/** Any "staff to add" mark left in the text, however the brackets were edited. */
export function hasPlaceholder(text: string): boolean {
  return PLACEHOLDER.test(text);
}

/**
 * Whether the text still says what the application and catalogue say now: the
 * requested start and length, the course and the college. It cannot know what a
 * person added, only that the facts it was built from have not moved.
 */
export function draftIsCurrent(
  f: EnquiryFacts,
  subject: string,
  body: string,
): boolean {
  const { start, length } = requested(f);
  return (
    body.includes(`Requested start: ${start}`) &&
    body.includes(`Requested length: ${length}`) &&
    subject.includes(shortName(f.courseName)) &&
    subject.includes(shortName(f.schoolName))
  );
}

/** Flags from the facts, plus whether the written text has fallen behind them. */
export function enquiryFlags(
  f: EnquiryFacts,
  subject: string,
  body: string,
): EnquiryFlag[] {
  const flags = checkEnquiry(f);
  if (!draftIsCurrent(f, subject, body)) flags.push("draft_out_of_date");
  return flags;
}

/** Names from the catalogue go into a subject line: no line breaks, no runs of space. */
function oneLine(text: string): string {
  return text.replace(/\s+/g, " ").trim();
}

/**
 * A catalogue name as it appears in the subject. Bounded, so two very long names
 * cannot push the subject past its limit and make the draft impossible to store.
 */
function shortName(text: string, max = 50): string {
  const line = oneLine(text);
  return line.length <= max ? line : `${line.slice(0, max - 1).trimEnd()}…`;
}

function requested(f: EnquiryFacts) {
  return {
    start: f.intendedStartDate ?? "not yet decided",
    length:
      f.durationWeeks !== null ? `${f.durationWeeks} weeks` : "not yet decided",
  };
}

/**
 * A plain English enquiry from catalogue and application facts only.
 *
 * It asks the college to confirm; it never states a requirement, an
 * availability or an outcome. The only claims are the platform's own records,
 * labelled as such, and it carries no student name, date of birth or contact:
 * staff add what they choose to share. Deterministic, no model.
 */
export function buildDraft(f: EnquiryFacts): {
  subject: string;
  body: string;
} {
  const subject = `Enquiry about ${shortName(f.courseName)} at ${shortName(f.schoolName)} (our ref ${f.reference})`;
  const { start, length } = requested(f);

  const records: string[] = [];
  records.push(
    f.maxWeeks !== null
      ? `a length of ${f.minWeeks} to ${f.maxWeeks} weeks`
      : `a length of at least ${f.minWeeks} weeks`,
  );
  if (f.minAge !== null) records.push(`a minimum age of ${f.minAge}`);
  if (f.maxAge !== null) records.push(`a maximum age of ${f.maxAge}`);
  if (f.minEnglishLevel)
    records.push(`a minimum English level of ${f.minEnglishLevel}`);

  const lines = [
    "Dear Admissions Team,",
    "",
    `I am writing on behalf of Bridge Knowledge about a prospective student, [student name: staff to add], who is interested in the course "${f.courseName}" at ${f.schoolName} (${f.cityName}, ${f.countryName}).`,
    "",
    `Requested start: ${start}`,
    `Requested length: ${length}`,
    "",
    `Our records for this course show ${records.join(", ")}. Please tell us if any of this is out of date.`,
    "",
    "Could you please let us know:",
    "1. Whether the course is available for these dates.",
    "2. The current entry requirements, and any documents you need from the student.",
    "3. The current fees, including any enrolment fee, and how payment is made.",
    "4. The next steps to apply.",
    "",
    "Thank you for your help.",
    "",
    "Kind regards,",
    "[your name: staff to add]",
    "Bridge Knowledge",
    `Our reference: ${f.reference}`,
  ];
  return { subject, body: lines.join("\n") };
}
