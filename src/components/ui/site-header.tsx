import Link from "next/link";

import { currentActor } from "@/lib/current-actor";

import { Container } from "./container";
import { SignOutButton } from "./sign-out-button";

/**
 * The site's primary navigation.
 *
 * A server component, so it renders the signed-in state on the first paint
 * rather than flashing "Sign in" and then correcting itself once a client
 * fetch resolves.
 */
export async function SiteHeader() {
  const actor = await currentActor();
  const signedIn = actor.kind === "user";
  const isSchool = signedIn && actor.role === "school";

  return (
    <header className="border-border-subtle bg-surface-raised border-b">
      <Container className="flex h-14 items-center justify-between gap-4">
        <Link href="/" className="text-ink font-semibold tracking-tight">
          Bridge Knowledge
        </Link>

        <nav aria-label="Primary" className="flex items-center gap-4 sm:gap-5">
          <Link
            href="/schools"
            className="text-ink-muted hover:text-ink text-sm font-medium"
          >
            Find a school
          </Link>

          {signedIn ? (
            <>
              <Link
                href={isSchool ? "/school" : "/dashboard"}
                className="text-ink-muted hover:text-ink text-sm font-medium"
              >
                {isSchool ? "Applications" : "Dashboard"}
              </Link>
              <SignOutButton />
            </>
          ) : (
            <>
              <Link
                href="/login"
                className="text-ink-muted hover:text-ink text-sm font-medium"
              >
                Sign in
              </Link>
              <Link
                href="/register"
                className="bg-primary text-ink-inverted hover:bg-primary-hover rounded-token px-3 py-1.5 text-sm font-medium"
              >
                Create account
              </Link>
            </>
          )}
        </nav>
      </Container>
    </header>
  );
}
