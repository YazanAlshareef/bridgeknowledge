/**
 * English / Arabic copy sets that do not have the same keys TODAY. A debt
 * list that may only shrink: `copy-parity.test.ts` fails when an entry is no
 * longer true (delete it) and when a new gap appears (fix the copy, do not add
 * it here).
 */
export type KnownParityGap = {
  file: string;
  onlyEn: readonly string[];
  onlyAr: readonly string[];
  note: string;
};

export const KNOWN_PARITY_GAPS: readonly KnownParityGap[] = [
  {
    file: "src/components/auth/auth-copy.ts",
    onlyEn: [],
    onlyAr: [
      ".errorByCode.conflict",
      ".errorByCode.rate_limited",
      ".errorByCode.unauthenticated",
    ],
    note: "errorByCode maps a server error code to a translation. English is deliberately empty (the server's English detail is shown), so Arabic has three entries English does not. Likely to stay, as an exception, unless English gets its own map.",
  },
];
