"use client";

import { useState, type ComponentPropsWithoutRef } from "react";

import { cn } from "@/lib/cn";
import type { Locale } from "@/lib/locale";

import { PRESSABLE } from "./button";
import { FORM_COPY } from "./form-copy";
import { Icon } from "./icon";
import { Input } from "./input";
import { useHydrated } from "./use-hydrated";

/**
 * A password field with a show / hide button (D-0058).
 *
 * - The field is `type="password"` until the button is pressed; the value is
 *   never in the page as text otherwise. Pressing again hides it.
 * - The button is a real `<button type="button">` with `aria-pressed`. Its name
 *   is its own visible word plus the field's label ("Show Password"), built
 *   from content and not from `aria-label`, so it is the same whether or not
 *   it is pressed (the state is `aria-pressed`'s to say) and a lookup by the
 *   field's label still finds exactly one control. It is 44px tall and at
 *   least 44px wide, and the icon changes shape, not only colour.
 * - The field reserves the room for the button at all times, so pressing it
 *   shifts nothing. Without a script there is no button: it is drawn after
 *   hydration, and the field is an ordinary password field.
 * - A revealed password must not be capitalised, corrected or spell-checked.
 */
export function PasswordInput({
  locale,
  label,
  ...rest
}: Omit<ComponentPropsWithoutRef<typeof Input>, "type" | "adornment"> & {
  locale: Locale;
}) {
  const [shown, setShown] = useState(false);
  const hydrated = useHydrated();

  return (
    <Input
      {...rest}
      label={label}
      type={shown ? "text" : "password"}
      autoCapitalize="none"
      autoCorrect="off"
      spellCheck={false}
      adornment={
        hydrated ? (
          <button
            type="button"
            aria-pressed={shown}
            onClick={() => setShown((value) => !value)}
            className={cn(
              "text-ink hover:bg-surface-sunken aria-pressed:bg-accent-subtle rounded-e-control absolute inset-y-0 end-0 inline-flex min-w-11 items-center justify-center gap-1.5 px-3 text-sm font-medium",
              PRESSABLE,
            )}
          >
            <Icon name={shown ? "eye-off" : "eye"} size={18} />
            <span>{FORM_COPY[locale].show}</span>
            <span className="sr-only"> {label}</span>
          </button>
        ) : null
      }
    />
  );
}
