import { execFileSync } from "node:child_process";

import { expect } from "@playwright/test";

import {
  base32Decode,
  hotp,
  totpStepAt,
} from "../../src/server/auth/admin-2fa";

/**
 * Becoming an administrator in an end-to-end test, the way a person does
 * (D-0052): `pnpm admin:promote` on an account that already exists, then the
 * real two-step sign-in with an authenticator code made from the secret the
 * server shows at setup. Nothing here can skip the second step; the e2e server
 * is started with an `ADMIN_2FA_KEY` of its own (playwright.config.ts).
 */

/** An API call made from inside the page, as the specs already make them. */
export type AdminCall = (
  method: string,
  path: string,
  body?: object,
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- a response body is whatever the API sent; the specs read it by path
) => Promise<{ status: number; body: any }>;

export interface AdminLogin {
  /** One-time recovery codes the setup produced; each signs in once. */
  recoveryCodes: string[];
}

/**
 * Promote `email`, finish authenticator setup, and sign in. The session cookie
 * lands in the page's browser context. Returns the spare recovery codes.
 */
export async function promoteAndSignInAsAdmin(
  call: AdminCall,
  email: string,
  password: string,
): Promise<AdminLogin> {
  execFileSync("pnpm", ["admin:promote", email], { stdio: "pipe" });
  return signInAsAdmin(call, email, password);
}

/** Sign in as an existing administrator, enrolling first if they have no authenticator. */
export async function signInAsAdmin(
  call: AdminCall,
  email: string,
  password: string,
  recoveryCode?: string,
): Promise<AdminLogin> {
  let recoveryCodes: string[] = [];
  let step = await call("POST", "/api/v1/admin-auth/login", {
    email,
    password,
  });
  expect(step.status, JSON.stringify(step.body)).toBe(200);

  if (step.body.data.next === "enrol") {
    const challengeToken = step.body.data.challengeToken as string;
    const started = await call("POST", "/api/v1/admin-auth/enrol/start", {
      challengeToken,
    });
    expect(started.status, JSON.stringify(started.body)).toBe(200);
    const secret = base32Decode(started.body.data.secret as string)!;
    const done = await call("POST", "/api/v1/admin-auth/enrol/complete", {
      challengeToken,
      code: hotp(secret, totpStepAt(Date.now())),
    });
    expect(done.status, JSON.stringify(done.body)).toBe(200);
    recoveryCodes = done.body.data.recoveryCodes as string[];
    recoveryCode = recoveryCodes.shift();

    // Enrolment issues no session: sign in again, with a recovery code (the
    // authenticator code of this step was just used and cannot be reused).
    step = await call("POST", "/api/v1/admin-auth/login", { email, password });
    expect(step.status, JSON.stringify(step.body)).toBe(200);
  }

  expect(recoveryCode, "a recovery code to sign in with").toBeTruthy();
  const verified = await call("POST", "/api/v1/admin-auth/verify", {
    challengeToken: step.body.data.challengeToken,
    code: recoveryCode,
  });
  expect(verified.status, JSON.stringify(verified.body)).toBe(200);
  return { recoveryCodes };
}
