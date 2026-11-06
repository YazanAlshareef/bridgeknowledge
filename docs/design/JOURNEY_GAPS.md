# Student journey (P3): what exists, what was added, what is a gap

## Added on design-v2

- **Public "How it works"**: a six-step path, Find, Compare, Quote, Apply, Visa, Arrive
  (`src/components/how-it-works/JourneySteps.tsx`), above the existing nine tracked stages.
  Find, Compare and Visa link to their pages; the others are plain. No claims beyond what
  the platform does (no visa granting, no school payment, no promised place).
- **Application page**: a progress track derived from the status only
  (`src/components/application/progress.ts`, tested for every status) with "Step n of 6",
  and a "What happens next" card for the applicant, one plain sentence per status.
  Rejected, withdrawn and cancelled show the sentence and no track.
- **Forms** (from `fe-wave4-forms` a2b662f, without the language-URL work): optional marker,
  show-password toggle, `autocomplete` and `enterkeyhint` on every text input, one error
  summary that takes focus, trust copy. D-0058.
- Already there and kept: the dashboard's next-step card, the application's journey
  timeline and messages, the running quote on the course page (tuition, enrolment fee,
  accommodation, total).

## Gaps (not built; each needs a decision or a feature)

1. **A multi-step apply wizard** (LSI's five steps with "Step n of 5" and clickable labels).
   Today the apply flow is one card with a running quote. Turning it into steps changes
   behaviour and about forty end-to-end tests; it needs an owner decision.
2. **Deposit and balance** in the quote. The quote has no such fields and the platform
   takes no payment for a school (D-0014 family); showing them would invent numbers.
3. **Extras** (airport transfer, insurance) as quote lines: no data.
4. **Save draft and resume wording**: an application is created as a `draft` row when the
   student starts, and the dashboard lists it; there is no separate "save for later"
   feature, so no such wording is used.
5. **Prefilled quote from the address**: the course page already carries the course in the
   URL; the week count is not carried. Small change, not done.
6. **Free level test, cancellation rules written out, visa documents per country on the
   school page**: no content or feature yet.
