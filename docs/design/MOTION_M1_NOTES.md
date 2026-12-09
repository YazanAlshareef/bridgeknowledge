# Motion M1 notes

Short record of the first motion-fix batch (branch `daily/motion-m1`).

## What shipped

1. **Dialog backdrop leaves with its panel.** The dark layer behind a dialog now
   fades out together with the dialog instead of lingering after it.
2. **No hover fade in `FlightBookingDemo`.** One demo card no longer fades when
   the pointer moves over it.
3. **Press feedback respects reduced motion.** The small shrink on a pressed
   button stops when the visitor has asked for reduced motion.
4. **Menu edge flip uses a `MutationObserver`.** Header menus flip away from the
   screen edge more reliably. No new animation was added.

## Deliberately not included (waits for the owner)

- Press feedback on filter chips, the segmented control, the language switch,
  the password toggle and toast dismiss.
- A fade-in when a menu opens.

These sit on the parked branch `daily/motion-m1-m2-m4` until the owner answers
the open questions. Do not merge that branch from here.

## Tracked accessibility gap

After a dialog closes, `src/components/admin/agents/execution-actions.tsx`
(`router.refresh()` near line 71) and `agent-controls.tsx` (near line 66)
refresh the page. The control that opened the dialog can disappear in that
refresh, so keyboard focus falls to the page body. This is recorded as an
`it.todo` in `tests/unit/motion-m1.test.tsx` and is not fixed in this branch.
