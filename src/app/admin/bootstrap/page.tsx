import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { ADMIN_AUTH_COPY } from "@/components/admin/auth/admin-auth-copy";
import { AdminBootstrapForm } from "@/components/admin/auth/AdminBootstrapForm";
import { AuthShell } from "@/components/auth/AuthShell";
import { currentLocale } from "@/lib/locale-server";
import { NO_INDEX } from "@/lib/seo";
import { AdminAuthService } from "@/server/services/admin-auth.service";

export async function generateMetadata(): Promise<Metadata> {
  return {
    title: ADMIN_AUTH_COPY[await currentLocale()].metaBootstrap,
    robots: NO_INDEX,
  };
}

export const dynamic = "force-dynamic";

const admins = new AdminAuthService();

/**
 * Create the first administrator (D-0052). It exists only while a setup token
 * is configured AND no administrator does; otherwise it is a plain 404, the
 * same as a page that was never here. Open to anyone while it exists, because
 * the token and the account's own password are what protect it.
 */
export default async function AdminBootstrapPage() {
  if (!(await admins.bootstrapAvailable())) notFound();
  const locale = await currentLocale();
  const copy = ADMIN_AUTH_COPY[locale];

  return (
    <main id="main" tabIndex={-1} className="flex flex-1 flex-col">
      <AuthShell
        locale={locale}
        mode="login"
        title={copy.bootstrapTitle}
        lead={copy.bootstrapLead}
        withPanel={false}
        below={null}
      >
        <AdminBootstrapForm locale={locale} />
      </AuthShell>
    </main>
  );
}
