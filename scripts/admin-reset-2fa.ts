/**
 * Forget an administrator's authenticator and recovery codes.
 *
 *   pnpm admin:reset-2fa someone@example.com
 *
 * For when the phone AND the recovery codes are both lost. Needs database
 * access: run it with DATABASE_URL pointing at the database whose account you
 * mean. Their sessions end, and they set up a new authenticator at their next
 * sign-in on /admin/login, with the one-time enrolment code this prints (shown once; it works until setup is finished, for up to 24 hours).
 * Their password is not changed.
 *
 * AGAINST PRODUCTION this needs the site owner's explicit approval, and it is
 * the reason to have a second administrator: one of them can still sign in
 * while the other's authenticator is reset.
 */
import { resetAdminTwoFactor } from "@/server/services/admin-reset";

async function main(): Promise<void> {
  const email = process.argv[2]?.trim().toLowerCase();
  if (!email || !email.includes("@")) {
    console.error("Usage: pnpm admin:reset-2fa <email>");
    process.exit(2);
  }

  const result = await resetAdminTwoFactor(email);
  if (result.status === "not_found") {
    console.error(`No account with the email ${email}.`);
    process.exit(1);
  }
  if (result.status === "not_admin") {
    console.error(`${email} is not an administrator. Nothing was changed.`);
    process.exit(1);
  }
  console.warn(
    `Two-factor sign-in reset for ${email}. Their sessions have ended; they set up a new authenticator at their next sign-in on /admin/login.`,
  );
  console.warn(
    `Enrolment code (shown once, valid 24 hours, usable until you finish setting up the authenticator): ${result.enrolmentCode}`,
  );
}

main()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error("Reset failed:", error);
    process.exit(1);
  });
