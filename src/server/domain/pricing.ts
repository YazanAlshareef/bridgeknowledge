import { minorUnitExponent } from "@/lib/format-money";

/**
 * Price change rules (D-0047): pure, no database. A price is an integer in the
 * currency's minor unit (never a float), a change keeps the course's own
 * currency, and a change is a PROPOSAL until a person approves it and applies
 * it. Nothing here can touch a price; it only judges one.
 */

export const PRICE_PROPOSAL_STATUSES = [
  "proposed",
  "approved",
  "rejected",
  "applied",
  "withdrawn",
  "stale",
] as const;
export type PriceProposalStatus = (typeof PRICE_PROPOSAL_STATUSES)[number];

const TRANSITIONS: Record<PriceProposalStatus, readonly PriceProposalStatus[]> =
  {
    proposed: ["approved", "rejected", "withdrawn"],
    // Approved is not applied: the price is checked again at the moment of
    // applying, and a price that moved in between makes the proposal `stale`.
    approved: ["applied", "withdrawn", "stale"],
    rejected: [],
    applied: [],
    withdrawn: [],
    stale: [],
  };

export function canTransitionPriceProposal(
  from: PriceProposalStatus,
  to: PriceProposalStatus,
): boolean {
  return TRANSITIONS[from].includes(to);
}

export function isOpenPriceProposal(status: PriceProposalStatus): boolean {
  return status === "proposed" || status === "approved";
}

export const PRICE_LIMITS = {
  reasonMin: 10,
  reason: 500,
  note: 500,
  /** 1,000,000.00 in a two-decimal currency. Above this is a typo. */
  maxMinor: 100_000_000,
  /** A change of more than this many basis points needs a written decision note. */
  largeChangeBasisPoints: 2500,
} as const;

export type PriceChangeVerdict =
  | {
      ok: true;
      deltaMinor: number;
      /** Signed, in basis points of the current price (100 = 1%). */
      basisPoints: number;
      large: boolean;
    }
  | {
      ok: false;
      reason:
        | "not_integer"
        | "not_positive"
        | "too_large"
        | "unchanged"
        | "no_current";
    };

/**
 * Whether a proposed price is a sensible change from the current one. Zero is
 * refused (a zero price is a missing price, not a free course), so is an
 * unchanged price, and anything that is not a whole number of minor units.
 */
export function assessPriceChange(input: {
  currentMinor: number;
  proposedMinor: number;
}): PriceChangeVerdict {
  const { currentMinor, proposedMinor } = input;
  if (!Number.isInteger(proposedMinor) || !Number.isInteger(currentMinor)) {
    return { ok: false, reason: "not_integer" };
  }
  if (proposedMinor <= 0) return { ok: false, reason: "not_positive" };
  if (proposedMinor > PRICE_LIMITS.maxMinor) {
    return { ok: false, reason: "too_large" };
  }
  if (proposedMinor === currentMinor) {
    return { ok: false, reason: "unchanged" };
  }
  // A course with no real current price has nothing to compare against; the
  // proposal is allowed (it is how a zero price gets fixed) and always large.
  if (currentMinor <= 0) {
    return {
      ok: true,
      deltaMinor: proposedMinor - currentMinor,
      basisPoints: 0,
      large: true,
    };
  }
  const deltaMinor = proposedMinor - currentMinor;
  const basisPoints = Math.round((deltaMinor * 10_000) / currentMinor);
  return {
    ok: true,
    deltaMinor,
    basisPoints,
    large: Math.abs(basisPoints) > PRICE_LIMITS.largeChangeBasisPoints,
  };
}

/**
 * Turn what a person typed ("1250", "1250.5", "1,250.50") into integer minor
 * units for `currency`, or null when it is not an exact amount. Never rounds:
 * "12.505" in a two-decimal currency is refused, not guessed.
 */
export function parseMajorToMinor(
  input: string,
  currency: string,
): number | null {
  const exponent = minorUnitExponent(currency);
  const spaced = input.trim().replace(/\s/g, "");
  // A comma is only a thousands separator ("1,250.50"). "1250,50" is a decimal
  // comma, and dropping it would read as 125,050: refuse rather than guess.
  if (spaced.includes(",") && !/^\d{1,3}(,\d{3})+(\.\d+)?$/.test(spaced)) {
    return null;
  }
  const cleaned = spaced.replace(/,/g, "");
  const pattern =
    exponent === 0 ? /^\d+$/ : new RegExp(`^\\d+(\\.\\d{1,${exponent}})?$`);
  if (!pattern.test(cleaned)) return null;
  const [whole, fraction = ""] = cleaned.split(".");
  const minor = Number(whole + fraction.padEnd(exponent, "0"));
  return Number.isSafeInteger(minor) ? minor : null;
}

export function describePriceRefusal(
  reason: Extract<PriceChangeVerdict, { ok: false }>["reason"],
): string {
  switch (reason) {
    case "not_integer":
      return "A price must be a whole number of the currency's smallest unit.";
    case "not_positive":
      return "A price must be more than zero. A zero price means the price is missing.";
    case "too_large":
      return "That price is too large to be right.";
    case "unchanged":
      return "That is the current price.";
    case "no_current":
      return "The course has no current price to compare.";
  }
}
