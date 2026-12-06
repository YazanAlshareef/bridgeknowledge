import type { Metadata } from "next";

import { ResetPasswordForm } from "@/components/auth/AccountEmailForms";
import { ACCOUNT_EMAIL_COPY } from "@/components/auth/account-email-copy";
import { AuthShell } from "@/components/auth/AuthShell";
import { currentLocale } from "@/lib/locale-server";
import { NO_INDEX } from "@/lib/seo";

export async function generateMetadata(): Promise<Metadata> {
  return {
    title: ACCOUNT_EMAIL_COPY[await currentLocale()].resetTitle,
    robots: NO_INDEX,
    // The link's token is in the fragment, which is never sent; this is
    // belt and braces for anything else on the page.
    referrer: "no-referrer",
  };
}

export const dynamic = "force-dynamic";

export default async function ResetPasswordPage() {
  const locale = await currentLocale();
  const copy = ACCOUNT_EMAIL_COPY[locale];
  return (
    <main id="main" tabIndex={-1} className="flex flex-1 flex-col">
      <AuthShell
        locale={locale}
        mode="login"
        withPanel={false}
        title={copy.resetTitle}
        lead={copy.resetLead}
        below={null}
      >
        <ResetPasswordForm locale={locale} />
      </AuthShell>
    </main>
  );
}
