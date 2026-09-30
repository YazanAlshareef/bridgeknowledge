"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

import { MENU_ITEM_CLASS } from "./menu";

/**
 * Sign out.
 *
 * A POST, not a link: signing out changes state, and a GET that mutates can
 * be triggered by anything that prefetches a URL — including the browser
 * itself. `router.refresh()` afterwards so every server component re-renders
 * as anonymous instead of serving a cached signed-in view.
 *
 * Looks like a row in a Menu unless `className` is given, which replaces the
 * look entirely (the mobile menu draws larger rows).
 */
export function SignOutButton({
  label = "Sign out",
  className,
}: {
  label?: string;
  className?: string;
}) {
  const router = useRouter();
  const [pending, setPending] = useState(false);

  return (
    <button
      type="button"
      disabled={pending}
      aria-busy={pending}
      onClick={async () => {
        setPending(true);
        await fetch("/api/v1/auth/logout", { method: "POST" }).catch(
          () => null,
        );
        router.push("/");
        router.refresh();
      }}
      className={`${className ?? MENU_ITEM_CLASS} disabled:opacity-60`}
    >
      {label}
    </button>
  );
}
