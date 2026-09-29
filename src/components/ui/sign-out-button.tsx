"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

import { cn } from "@/lib/cn";

/**
 * Sign out.
 *
 * A POST, not a link: signing out changes state, and a GET that mutates can
 * be triggered by anything that prefetches a URL — including the browser
 * itself. `router.refresh()` afterwards so every server component re-renders
 * as anonymous instead of serving a cached signed-in view.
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
      className={cn(
        "text-ink-muted hover:text-ink text-sm font-medium disabled:opacity-60",
        className,
      )}
    >
      {label}
    </button>
  );
}
