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

function requestFor(method: string): Request {
  return new Request("http://localhost/api/v1/admin/x", {
    method,
    headers: { "content-type": "application/json" },
    // Valid JSON, so an unauthorised caller is refused for who they are and
    // not for the shape of what they sent.
    body: method === "GET" ? undefined : "{}",
  });
}

const context = {
  params: Promise.resolve({ id: randomUUID(), key: "some-agent-key" }),
};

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
        for (const [label, actor, status] of denied) {
          state.actor = actor;
          const response = await handler(requestFor(method), context);
          const text = await response.text();
          expect(
            response.status,
            `${method} ${file} as ${label} answered ${response.status}: ${text.slice(0, 120)}`,
          ).toBe(status);
          const body = JSON.parse(text) as Record<string, unknown>;
          expect(Object.keys(body), `${method} ${file} as ${label}`).toEqual([
            "error",
          ]);
        }
      }
    });
  }
});
