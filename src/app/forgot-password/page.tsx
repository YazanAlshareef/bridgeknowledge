import type { Metadata } from "next";

import { ForgotPasswordForm } from "@/components/auth/AccountEmailForms";
import { ACCOUNT_EMAIL_COPY } from "@/components/auth/account-email-copy";
import { AUTH_COPY } from "@/components/auth/auth-copy";
import { AuthShell, AuthSwitch } from "@/components/auth/AuthShell";
import { currentLocale } from "@/lib/locale-server";
import { NO_INDEX } from "@/lib/seo";
import { PASSWORD_RESET_TTL_MINUTES } from "@/server/services/account-email.service";

export async function generateMetadata(): Promise<Metadata> {
  return {
    title: ACCOUNT_EMAIL_COPY[await currentLocale()].forgotTitle,
    robots: NO_INDEX,
  };
}

export const dynamic = "force-dynamic";

export default async function ForgotPasswordPage() {
  const locale = await currentLocale();
  const copy = ACCOUNT_EMAIL_COPY[locale];
  return (
    <main id="main" tabIndex={-1} className="flex flex-1 flex-col">
      <AuthShell
        locale={locale}
        mode="login"
        withPanel={false}
        title={copy.forgotTitle}
        lead={copy.forgotLead}
        below={
          <AuthSwitch
            prompt={AUTH_COPY[locale].haveAccount}
            href="/login"
            label={AUTH_COPY[locale].signInLink}
          />
        }
      >
        <ForgotPasswordForm
          locale={locale}
          validMinutes={PASSWORD_RESET_TTL_MINUTES}
        />
      </AuthShell>
    </main>
  );
}
