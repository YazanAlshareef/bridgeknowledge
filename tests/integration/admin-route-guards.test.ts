import { randomUUID } from "node:crypto";
import { readdirSync, statSync } from "node:fs";
import { join, relative, sep } from "node:path";

import { describe, expect, it, vi } from "vitest";

import type { Actor } from "@/server/auth/context";
import type { UserRole } from "@/server/domain/enums";

/**
 * Every administrator API route refuses everyone who is not an administrator
 * (D-0052), and this test finds the routes on disk instead of listing them, so
 * a route added tomorrow is covered without anyone remembering to add it here.
 *
 * Anonymous must get a 401 and each non-admin role a 403, with nothing but an
 * error in the body.
 */

const state: { actor: Actor } = { actor: { kind: "anonymous" } };

vi.mock("@/lib/current-actor", () => ({
  currentActor: async () => state.actor,
}));
// The routes that set or clear a cookie read next/headers, which only exists
// inside Next.
vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: () => undefined,
    set: () => undefined,
    delete: () => undefined,
  }),
  headers: async () => new Headers(),
}));

const ROOT = join(process.cwd(), "src", "app", "api", "v1", "admin");

function routeFiles(directory: string): string[] {
  return readdirSync(directory).flatMap((entry) => {
    const path = join(directory, entry);
    if (statSync(path).isDirectory()) return routeFiles(path);
    return entry === "route.ts" ? [path] : [];
  });
}

const modules = import.meta.glob("/src/app/api/v1/admin/**/route.ts");

const METHODS = ["GET", "POST", "PUT", "PATCH", "DELETE"] as const;
type Handler = (request: Request, context: unknown) => Promise<Response>;

function userActor(role: UserRole): Actor {
  return {
    kind: "user",
    userId: randomUUID(),
    role,
    schoolIds: [],
    guardedStudentIds: [],
  };
}

/** What a hostile or careless caller might send; none may change who is told what. */
const VARIANTS: {
  name: string;
  url: string;
  body: string | undefined;
  id: string;
}[] = [
  {
    name: "valid",
    url: "http://localhost/api/v1/admin/x",
    body: "{}",
    id: randomUUID(),
  },
  {
    name: "malformed JSON",
    url: "http://localhost/api/v1/admin/x",
    body: "{not json",
    id: randomUUID(),
  },
  {
    name: "empty body",
    url: "http://localhost/api/v1/admin/x",
    body: "",
    id: randomUUID(),
  },
  {
    name: "a JSON array",
    url: "http://localhost/api/v1/admin/x",
    body: "[1,2]",
    id: randomUUID(),
  },
  {
    name: "a bad query string",
    url: "http://localhost/api/v1/admin/x?status=%00&pageSize=-1&limit=abc&page=-5&q=%27%22&open=zzz&id=nope",
    body: "{}",
    id: randomUUID(),
  },
  {
    name: "a non-UUID id",
    url: "http://localhost/api/v1/admin/x",
    body: "{}",
    id: "not-a-uuid",
  },
  {
    name: "an injection-shaped id",
    url: "http://localhost/api/v1/admin/x",
    body: "{}",
    id: "1' OR '1'='1",
  },
];

function requestFor(
  method: string,
  variant: (typeof VARIANTS)[number],
): Request {
  return new Request(variant.url, {
    method,
    headers: { "content-type": "application/json" },
    body: method === "GET" ? undefined : variant.body,
  });
}

const contextFor = (variant: (typeof VARIANTS)[number]) => ({
  params: Promise.resolve({ id: variant.id, key: "some-agent-key" }),
});

const adminActor = (): Actor => userActor("admin");

describe("administrator API routes", () => {
  const files = routeFiles(ROOT).map(
    (file) => `/${relative(process.cwd(), file).split(sep).join("/")}`,
  );

  it("are found on disk, and every one is loaded by this test", () => {
    expect(files.length).toBeGreaterThan(40);
    expect(Object.keys(modules).sort()).toEqual([...files].sort());
  });

  it("includes the password-change route", () => {
    expect(files).toContain("/src/app/api/v1/admin/auth/password/route.ts");
  });

  const denied: [string, Actor, number][] = [
    ["anonymous", { kind: "anonymous" }, 401],
    ["student", userActor("student"), 403],
    ["parent", userActor("parent"), 403],
    ["school", userActor("school"), 403],
    ["agent", userActor("agent"), 403],
  ];

  for (const file of files) {
    it(`${file.replace("/src/app/api/v1/admin/", "")} refuses everyone but an administrator`, async () => {
      const loaded = (await modules[file]!()) as Record<string, unknown>;
      const handlers = METHODS.filter(
        (method) => typeof loaded[method] === "function",
      );
      expect(handlers.length, `${file} exports no handler`).toBeGreaterThan(0);

      for (const method of handlers) {
        const handler = loaded[method] as Handler;
        for (const variant of VARIANTS) {
          for (const [label, actor, status] of denied) {
            state.actor = actor;
            const response = await handler(
              requestFor(method, variant),
              contextFor(variant),
            );
            const text = await response.text();
            expect(
              response.status,
              `${method} ${file} as ${label} with ${variant.name} answered ${response.status}: ${text.slice(0, 120)}`,
            ).toBe(status);
            const body = JSON.parse(text) as Record<string, unknown>;
            expect(
              Object.keys(body),
              `${method} ${file} as ${label} with ${variant.name}`,
            ).toEqual(["error"]);
          }
        }
      }
    });

    it(`${file.replace("/src/app/api/v1/admin/", "")} lets an administrator in (a route that refuses everyone cannot pass)`, async () => {
      const loaded = (await modules[file]!()) as Record<string, unknown>;
      for (const method of METHODS.filter(
        (m) => typeof loaded[m] === "function",
      )) {
        state.actor = adminActor();
        const response = await (loaded[method] as Handler)(
          requestFor(method, VARIANTS[0]!),
          contextFor(VARIANTS[0]!),
        );
        const text = await response.text();
        expect(
          [401, 403],
          `${method} ${file} as an administrator answered ${response.status}: ${text.slice(0, 120)}`,
        ).not.toContain(response.status);
      }
    });
  }
});
