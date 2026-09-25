"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

/**
 * Sign out.
 *
 * A POST, not a link: signing out changes state, and a GET that mutates can
 * be triggered by anything that prefetches a URL — including the browser
 * itself. `router.refresh()` afterwards so every server component re-renders
 * as anonymous instead of serving a cached signed-in view.
 */
export function SignOutButton() {
  const router = useRouter();
  const [pending, setPending] = useState(false);

  return (
    <button
      type="button"
      disabled={pending}
      onClick={async () => {
        setPending(true);
        await fetch("/api/v1/auth/logout", { method: "POST" }).catch(
          () => null,
        );
        router.push("/");
        router.refresh();
      }}
      className="text-ink-muted hover:text-ink text-sm font-medium disabled:opacity-60"
    >
      {pending ? "Signing out…" : "Sign out"}
    </button>
  );
}
