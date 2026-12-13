/**
 * Class strings for text inputs, selects and textareas, shared so every form
 * field in the product looks and behaves the same.
 *
 * Two details that look cosmetic and are not:
 *
 * - `text-base` on phones, `sm:text-sm` above. iOS Safari zooms the whole
 *   page when a field under 16px takes focus, and does not zoom back out.
 *   Several fields were 14px everywhere and did exactly that.
 * - `border-control-border`, not `border-line-strong`. The border is the ONLY
 *   thing that says "type here" (a field's fill is 1.1:1 against the page), so
 *   it is held to 3:1 (WCAG 1.4.11). `line-strong` is decorative and is 1.5:1.
 * - A disabled field is dimmed and sunk (`disabled:opacity-70`, the sunken fill),
 *   30% faded (a disabled Button takes 40%): 60% left a value at 4.49:1 on a white card, and the
 *   contrast test holds it to 5:1. The not-allowed cursor is not here: the
 *   base rule in `globals.css` gives every disabled control one (D-0055).
 * - No `outline-none` on a field itself. The ring comes from the global `:focus-visible`
 *   rule in `globals.css`; the border colour change is an addition to it,
 *   not a replacement.
 *
 * `cn()` only joins strings; it does not resolve Tailwind conflicts. So a
 * field that needs a different width or padding starts from
 * `FIELD_BASE_CLASS` and adds its own, rather than adding an override to
 * `FIELD_CLASS` that may silently lose (found in review: `w-auto` and `p-3`
 * both did).
 */
export const FIELD_BASE_CLASS =
  "border-control-border bg-surface text-ink placeholder:text-ink-muted focus:border-accent aria-invalid:border-danger aria-invalid:shadow-[inset_0_0_0_1px_var(--bk-danger)] disabled:bg-surface-sunken disabled:opacity-70 rounded-control border text-base transition-colors duration-120 ease-standard sm:text-sm";

/** The usual field: full width, standard padding. */
export const FIELD_CLASS = `${FIELD_BASE_CLASS} w-full px-3.5 py-2.5`;

export const LABEL_CLASS = "text-ink mb-1.5 block text-sm font-semibold";

/** Helper text under a field. Linked to the field by `aria-describedby`. */
export const HINT_CLASS = "text-ink-muted mt-1 block text-sm";

/**
 * Error text under a field. Colour is never the only carrier of the error:
 * the components that use this class put an icon and the message itself in it.
 */
export const ERROR_CLASS = "text-danger mt-1 flex items-start gap-1.5 text-sm";

/**
 * One checkbox or radio row. `min-h-11` makes the whole row the 44px touch
 * target, and the row is a `<label>`, so the text is clickable too.
 */
export const CHOICE_ROW_CLASS =
  "text-ink flex min-h-11 items-center gap-3 text-base sm:text-sm";
