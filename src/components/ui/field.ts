/**
 * Class strings for text inputs, selects and textareas, shared so every form
 * field in the product looks and behaves the same.
 *
 * Two details that look cosmetic and are not:
 *
 * - `text-base` on phones, `sm:text-sm` above. iOS Safari zooms the whole
 *   page when a field under 16px takes focus, and does not zoom back out.
 *   Several fields were 14px everywhere and did exactly that.
 * - No `outline-none`. The focus ring comes from the global `:focus-visible`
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
  "border-border-subtle bg-surface text-ink placeholder-ink-muted focus:border-primary rounded-token border text-base sm:text-sm";

/** The usual field: full width, standard padding. */
export const FIELD_CLASS = `${FIELD_BASE_CLASS} w-full px-3 py-2`;

export const LABEL_CLASS = "text-ink mb-1 block text-sm font-medium";
