"use client";

import { useState } from "react";

import { AuthShell } from "@/components/auth/AuthShell";
import type { Locale } from "@/lib/locale";

import { ADMIN_AUTH_COPY, type AdminAuthCopy } from "./admin-auth-copy";
import { AdminBootstrapForm } from "./AdminBootstrapForm";

export type BootstrapStage = "details" | "enrol" | "recovery";

/**
 * The page's own heading follows the screen: "Create the first administrator"
 * and "use this once" are for the form. Once the account has been made they
 * are stale above the key and the recovery codes, so they give way.
 */
export function stageHeading(
  stage: BootstrapStage,
  copy: AdminAuthCopy,
): { title: string; lead?: string } {
  return stage === "details"
    ? { title: copy.bootstrapTitle, lead: copy.bootstrapLead }
    : { title: copy.bootstrapStepTitle };
}

export function AdminBootstrap({ locale }: { locale: Locale }) {
  const [stage, setStage] = useState<BootstrapStage>("details");
  const { title, lead } = stageHeading(stage, ADMIN_AUTH_COPY[locale]);
  return (
    <AuthShell
      locale={locale}
      mode="login"
      title={title}
      lead={lead}
      withPanel={false}
      below={null}
    >
      <AdminBootstrapForm locale={locale} onStage={setStage} />
    </AuthShell>
  );
}
