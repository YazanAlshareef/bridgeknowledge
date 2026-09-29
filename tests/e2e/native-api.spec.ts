import { expect, test, type APIRequestContext } from "@playwright/test";

/**
 * The API as a native app uses it: a bearer token, no cookies (D-0024).
 *
 * Every request below goes through a fresh request context that never
 * stored a cookie, so a pass here cannot be the browser session doing the
 * work.
 */

const PASSWORD = "a long enough password";

function uniqueEmail(): string {
  return `e2e-native-${Date.now()}-${Math.random().toString(36).slice(2)}@example.test`;
}

async function cookieless(
  playwright: {
    request: { newContext(options: object): Promise<APIRequestContext> };
  },
  baseURL: string | undefined,
): Promise<APIRequestContext> {
  return playwright.request.newContext({ baseURL, storageState: undefined });
}

test("a native app signs in for a token, uses it, and signs out", async ({
  playwright,
  baseURL,
}) => {
  const email = uniqueEmail();

  // Create the account the way a browser would, then throw that context
  // (and its cookie) away.
  const signup = await cookieless(playwright, baseURL);
  const registered = await signup.post("/api/v1/auth/register", {
    data: {
      email,
      password: PASSWORD,
      role: "student",
      firstName: "Native",
      lastName: "App",
    },
  });
  expect(registered.status()).toBe(201);
  await signup.dispose();

  const app = await cookieless(playwright, baseURL);

  // A wrong password gets no token.
  const refused = await app.post("/api/v1/auth/token", {
    data: { email, password: "not the password at all" },
  });
  expect(refused.status()).toBe(401);

  const issued = await app.post("/api/v1/auth/token", {
    data: { email, password: PASSWORD },
  });
  expect(issued.status()).toBe(200);
  // The token travels in the body only: no cookie is set.
  expect(issued.headers()["set-cookie"]).toBeUndefined();
  // A credential is never cached on the way.
  expect(issued.headers()["cache-control"]).toBe("no-store");
  const { data: session } = await issued.json();
  expect(session.tokenType).toBe("Bearer");
  expect(session.role).toBe("student");
  expect(typeof session.token).toBe("string");

  const auth = { authorization: `Bearer ${session.token}` };

  // Without the header, the same context is anonymous.
  const anonymous = await (await app.get("/api/v1/auth/me")).json();
  expect(anonymous.data.actor.kind).toBe("anonymous");

  const me = await (await app.get("/api/v1/auth/me", { headers: auth })).json();
  expect(me.data.actor).toMatchObject({
    kind: "user",
    userId: session.userId,
    role: "student",
  });

  // A route that goes through currentActor(), not only the auth routes.
  const applications = await app.get("/api/v1/applications", {
    headers: auth,
  });
  expect(applications.status()).toBe(200);
  expect(
    (await app.get("/api/v1/applications")).status(),
    "the same route without the token",
  ).toBe(401);

  // The unread counts behind the dashboard badges, over the API.
  const unread = await app.get("/api/v1/applications/unread", {
    headers: auth,
  });
  expect(unread.status()).toBe(200);
  expect((await unread.json()).data).toEqual({});

  // A stale cookie, as a native HTTP client's cookie jar might keep, does
  // not hide the valid bearer token.
  const withStaleCookie = {
    ...auth,
    cookie: "bk_session=stale-token-from-an-old-session",
  };
  const meAnyway = await (
    await app.get("/api/v1/auth/me", { headers: withStaleCookie })
  ).json();
  expect(meAnyway.data.actor.kind).toBe("user");
  expect(
    (
      await app.get("/api/v1/applications", { headers: withStaleCookie })
    ).status(),
  ).toBe(200);

  // Signing out revokes the token itself, not just a cookie, even when a
  // cookie is sent alongside it.
  const out = await app.post("/api/v1/auth/logout", {
    headers: withStaleCookie,
  });
  expect(out.status()).toBe(200);
  const after = await (
    await app.get("/api/v1/auth/me", { headers: auth })
  ).json();
  expect(after.data.actor.kind).toBe("anonymous");
  expect(
    (await app.get("/api/v1/applications", { headers: auth })).status(),
  ).toBe(401);

  await app.dispose();
});

test("signing out everywhere revokes every token on the account", async ({
  playwright,
  baseURL,
}) => {
  const email = uniqueEmail();
  const signup = await cookieless(playwright, baseURL);
  await signup.post("/api/v1/auth/register", {
    data: {
      email,
      password: PASSWORD,
      role: "student",
      firstName: "Lost",
      lastName: "Phone",
    },
  });
  await signup.dispose();

  const app = await cookieless(playwright, baseURL);
  const tokenFor = async () =>
    (
      await (
        await app.post("/api/v1/auth/token", {
          data: { email, password: PASSWORD },
        })
      ).json()
    ).data.token as string;
  const phone = { authorization: `Bearer ${await tokenFor()}` };
  const laptop = { authorization: `Bearer ${await tokenFor()}` };

  expect(
    (await app.post("/api/v1/auth/logout-all", { headers: laptop })).status(),
  ).toBe(200);
  for (const headers of [phone, laptop]) {
    const me = await (await app.get("/api/v1/auth/me", { headers })).json();
    expect(me.data.actor.kind).toBe("anonymous");
  }
  expect((await app.post("/api/v1/auth/logout-all")).status()).toBe(401);

  await app.dispose();
});
