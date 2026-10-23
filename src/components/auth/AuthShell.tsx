import type { ReactNode } from "react";

import { Card } from "@/components/ui/card";
import { Container } from "@/components/ui/container";
import { Heading } from "@/components/ui/heading";
import { Icon } from "@/components/ui/icon";
import { TextLink } from "@/components/ui/text-link";
import type { Locale } from "@/lib/locale";
import { localizedHref } from "@/lib/locale-path";

import { AUTH_COPY } from "./auth-copy";

/**
 * The frame of `/login` and `/register`: the form on a card, and from `lg` a
 * quiet ink panel beside it with three plain facts about the account. On a
 * phone it is one column, form first, with the panel under it.
 *
 * The panel is on `bg-band`, so the focus ring inside it switches to the light
 * band colour by itself. The bullets are written to be true of the product
 * today (see `auth-copy.ts`): no count, no rating, no claim about verification
 * or visas. The tick beside each is decoration; the sentence is the content.
 *
 * `children` is the form, `below` the quiet line under the card (the other
 * page's link, and on sign-up the privacy line).
 */
export function AuthShell({
  locale,
  mode,
  title,
  lead,
  children,
  below,
  withPanel = true,
}: {
  locale: Locale;
  mode: "login" | "register";
  title: string;
  lead?: string;
  children: ReactNode;
  below: ReactNode;
  /** False for the administrator pages, which have nothing to say about "your account". */
  withPanel?: boolean;
}) {
  const copy = AUTH_COPY[locale];
  const bullets = mode === "login" ? copy.loginPanel : copy.registerPanel;
  const panelTitle =
    mode === "login" ? copy.loginPanelTitle : copy.registerPanelTitle;

  return (
    <Container className="py-10 sm:py-14 lg:py-20">
      <div
        className={
          withPanel
            ? "grid items-start gap-8 lg:grid-cols-[minmax(0,32rem)_minmax(0,1fr)] lg:gap-16"
            : "grid items-start gap-8"
        }
      >
        <div className={withPanel ? "min-w-0" : "max-w-lg min-w-0"}>
          <Heading level={1} size="h1">
            {title}
          </Heading>
          {lead && (
            <p className="text-ink-muted mt-3 text-base leading-relaxed print:hidden">
              {lead}
            </p>
          )}

          <Card className="mt-6 p-5 sm:p-6">{children}</Card>

          <div className="mt-5 space-y-4 text-sm">{below}</div>
        </div>

        {withPanel && (
          <aside
            aria-label={copy.panelLabel}
            className="bg-band text-band-ink border-band-line rounded-panel border p-6 sm:p-8 lg:mt-12"
          >
            <Heading level={2} size="h3" className="text-band-ink">
              {panelTitle}
            </Heading>
            <ul className="mt-5 space-y-4">
              {bullets.map((bullet) => (
                <li key={bullet} className="flex gap-3">
                  <Icon
                    name="check"
                    size={18}
                    className="text-band-accent mt-1 shrink-0"
                  />
                  <span className="text-band-ink text-base leading-relaxed">
                    {bullet}
                  </span>
                </li>
              ))}
            </ul>
            <p className="border-band-line mt-6 border-t pt-4 text-sm">
              <TextLink
                href={localizedHref("/how-it-works", locale)}
                className="text-band-ink hover:text-band-accent inline-flex min-h-6 items-center pointer-coarse:min-h-11"
              >
                {copy.howItWorksLink}
              </TextLink>
            </p>
          </aside>
        )}
      </div>
    </Container>
  );
}

/** The quiet link under the card that points at the other auth page. */
export function AuthSwitch({
  prompt,
  href,
  label,
}: {
  prompt: string;
  href: string;
  label: string;
}) {
  return (
    <p className="text-ink-muted">
      {prompt}{" "}
      <TextLink
        href={href}
        className="inline-flex min-h-6 items-center font-medium pointer-coarse:min-h-11"
      >
        {label}
      </TextLink>
    </p>
  );
}
