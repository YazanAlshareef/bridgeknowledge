# Motion pass 2: held until the owner answers Q1 and Q3

Status: **DO NOT MERGE** `daily/motion-m1-m2-m4` into `main` as it stands.

This branch holds three steps of `docs/design/MOTION_PLAN.md` (M1, M2, M4). Only
M1 is safe without a decision: it fixes two defects and changes nothing the
owner has not already ruled on. It is on its own branch, `daily/motion-m1`. What
is left here, M2 and M4, answers two questions the plan marks **BLOCKING** and
the owner has not answered.

## What M2 adds (answers Q1)

Q1: extend the press (`scale` 97%, 120 ms) from Button, IconButton and the save
heart to other controls? D-0043 names only those three.

- `PRESSABLE` in `src/components/ui/button.tsx`: the press plus its own `scale`
  transition (120 ms, `ease-standard`).
- Worn by: `FilterChip` (not when disabled), `RemovableChip` (button and link),
  the `SegmentedControl` option label, the `LocaleToggle` button, the
  `PasswordInput` show/hide button and the `Toast` dismiss button.
- `LocaleToggle` is `aria-busy` while it switches.
- Not added, on purpose: pagination links and menu rows (a full-width row should
  not shrink).

## What M4 adds (answers Q3)

Q3: is a short entrance on the header menus acceptable, given D-0043's list of
what was removed?

- `@keyframes bk-menu-in` and `bk-nav-in` in the motion section of `globals.css`,
  keyed on `details[open] > .bk-menu-panel` and `.bk-nav-panel`, inside
  `prefers-reduced-motion: no-preference`. `opacity` and `translate` only, on the
  block axis: 4 px over 120 ms for a `Menu`, 8 px over 200 ms for the phone menu,
  `ease-standard`. The exit stays instant.
- The `bk-menu-panel` and `bk-nav-panel` classes on the two panels.
- The phone menu's menu and x icons are stacked and trade places by `opacity` and
  `rotate` (120 ms) instead of `hidden` / `block`.
- `tests/e2e/shell.spec.ts` waits for that entrance before it measures the panel.

## What must exist before this merges

1. The owner answers Q1 and Q3 (`docs/design/MOTION_PLAN.md`, section 7).
2. A `D-` record (the plan's M0: scope of "motion pass 2") that says what was
   chosen. It must not edit D-0034, D-0043 or D-0045; it supersedes or narrows
   them explicitly.
3. `docs/DESIGN_SYSTEM.md` Motion rows for each new motion, and the "Never
   animated" line (it lists "anything opened by the keyboard many times a day")
   reconciled with a menu entrance.

If the owner says no to Q1, drop the `PRESSABLE` usages. If no to Q3, drop the
keyframes, the two classes and the icon change. Neither touches the other.

## Overlap with `daily/motion-m1`

Both branches carry the same Dialog backdrop fix, the `FlightBookingDemo` fix,
the `PRESS` specificity fix, and the Menu edge-before-paint change (a
`MutationObserver` on `open` setting `data-flipped`). Merge `daily/motion-m1`
first; this branch then reduces to M2 and M4.
