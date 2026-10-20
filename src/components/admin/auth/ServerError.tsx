import { Icon } from "@/components/ui/icon";

/**
 * A server-side refusal, shown directly above the button that caused it (next
 * to the field, not at the top of a tall form). It exists only while there is
 * something to say, so an empty alert never flashes. The field it is about
 * names it in `aria-describedby` and is `aria-invalid`.
 */
export function ServerError({
  id,
  message,
}: {
  id: string;
  message: string | null;
}) {
  if (!message) return null;
  return (
    <p
      id={id}
      role="alert"
      // Focusable, so a refusal that belongs to no field can take focus.
      tabIndex={-1}
      className="border-danger bg-danger-subtle text-ink rounded-control flex items-start gap-2 border px-3 py-2.5 text-sm"
    >
      <Icon
        name="alert-triangle"
        size={18}
        className="text-danger mt-0.5 shrink-0"
      />
      <span>{message}</span>
    </p>
  );
}

/**
 * Put focus on a field (or the alert) after a refusal, and select what is in a
 * text field, so typing the right thing replaces the wrong one.
 */
export function focusAndSelect(id: string): void {
  const element = document.getElementById(id);
  if (!element) return;
  element.focus();
  if (element instanceof HTMLInputElement) element.select();
}

/** The copy for a failed call: the stable reason first, then the API code. */
export function messageFor(
  errors: Partial<Record<string, string>>,
  fallback: { generic: string; network: string },
  result: { code: string; reason: string | null; network: boolean },
): string {
  if (result.network) return fallback.network;
  return (
    (result.reason && errors[result.reason]) ||
    errors[result.code] ||
    fallback.generic
  );
}
