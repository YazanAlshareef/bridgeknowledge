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
 */
export const FIELD_CLASS =
  "border-border-subtle bg-surface text-ink placeholder-ink-muted focus:border-primary rounded-token w-full border px-3 py-2 text-base sm:text-sm";

export const LABEL_CLASS = "text-ink mb-1 block text-sm font-medium";
