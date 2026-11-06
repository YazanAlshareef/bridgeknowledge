import { execFileSync } from "node:child_process";

import AxeBuilder from "@axe-core/playwright";
import {
  expect,
  test,
  type Browser,
  type BrowserContext,
  type Page,
} from "@playwright/test";
import {
  caller,
  newPage,
  PASSWORD,
  stamp,
  type Viewport,
} from "./a11y-helpers";
import { promoteAndSignInAsAdmin, signInAsAdmin } from "./admin-helpers";
import { courseReady, schoolReady } from "./helpers";

// The measuring code in this spec injects a <style> and fetches a data: image
// into the page, which the site's Content-Security-Policy (src/proxy.ts)
// rightly refuses. That is the test harness, not the product, so the policy is
// bypassed here; it is exercised in legal-and-discovery.spec.ts.
test.use({ bypassCSP: true });

/**
 * The accessibility audit (W9): axe-core on every public and signed-in page,
 * in English and Arabic, light and dark, at phone and desktop width (and 320px
 * for the key pages). Zero violations is the bar; nothing is "known" and
 * skipped, so a new violation fails the build.
 *
 * Rules: WCAG 2.2 A and AA (which carry colour contrast, target size, labels,
 * names and roles) plus axe's best-practice set (landmarks, heading order,
 * region, unique landmark names). Those are not WCAG failures, but they are
 * what a screen-reader user navigates by, and this project asks for them.
 *
 * Disabled rules, each with its reason:
 *  - none.
 *
 * Dark mode is the `prefers-color-scheme` media feature, which is how the site
 * chooses it, so the page is emulated rather than restyled.
 */

const TAGS = [
  "wcag2a",
  "wcag2aa",
  "wcag21a",
  "wcag21aa",
  "wcag22aa",
  "best-practice",
];

type Locale = "en" | "ar";
const LOCALES: Locale[] = ["en", "ar"];
const SCHEMES = ["light", "dark"] as const;
const PHONE = { width: 390, height: 844 };
const DESKTOP = { width: 1440, height: 900 };
const NARROW = { width: 320, height: 640 };
const TABLET = { width: 1024, height: 768 };

const STANDARD: Viewport[] = [PHONE, DESKTOP];
const KEY: Viewport[] = [NARROW, PHONE, DESKTOP];

/** One short line per node, enough to find it, not the whole HTML. */
function describeViolations(
  state: string,
  violations: Awaited<ReturnType<AxeBuilder["analyze"]>>["violations"],
): string[] {
  return violations.map((violation) => {
    const nodes = violation.nodes
      .slice(0, 4)
      .map((node) => {
        const data = node.any
          .concat(node.all, node.none)
          .map((check) => check.message)
          .join(" | ");
        return `      ${node.target.join(" ")}\n        ${data}`;
      })
      .join("\n");
    return `[${state}] ${violation.id} (${violation.impact}) x${violation.nodes.length}: ${violation.help}\n${nodes}`;
  });
}

/**
 * Which theme and width combinations a state is audited in. `full`: every
 * theme at every width. `diagonal`: light at the first width and dark at the
 * last, so each theme and each width is still covered by every state, at half
 * the cost. `spread`: for three widths, each width once, the themes
 * alternating (light, dark, light). The core pages (home, search, the course
 * page, the student's dashboard) run the full
 * matrix; every other state runs `spread` or `diagonal`, so each theme, each
 * language and each width is still met by every state.
 */
type Matrix = "full" | "spread" | "diagonal";

type Scheme = (typeof SCHEMES)[number];

function combinations(
  viewports: Viewport[],
  matrix: Matrix,
  only?: Scheme,
): Array<[Scheme, Viewport]> {
  const all = allCombinations(viewports, matrix);
  return only ? all.filter(([scheme]) => scheme === only) : all;
}

function allCombinations(
  viewports: Viewport[],
  matrix: Matrix,
): Array<[(typeof SCHEMES)[number], Viewport]> {
  if (matrix === "spread" && viewports.length > 2) {
    // Every width once, the two themes alternating.
    return viewports.map(
      (viewport, i): [(typeof SCHEMES)[number], Viewport] => [
        SCHEMES[i % 2],
        viewport,
      ],
    );
  }
  if (matrix !== "full" && viewports.length > 1) {
    return [
      ["light", viewports[0]],
      ["dark", viewports[viewports.length - 1]],
    ];
  }
  return SCHEMES.flatMap((scheme) =>
    viewports.map((viewport): [(typeof SCHEMES)[number], Viewport] => [
      scheme,
      viewport,
    ]),
  );
}

/**
 * Wait until the page is a page: loaded, with a title (the document-title rule
 * is about the page, not a navigation in flight), the view resized and drawn,
 * and the finite transitions done (colours are transitioned: a scheme switch
 * read mid-transition is a blend of two themes). Bounded in the page itself, so
 * an animation that never ends cannot hold the test until it is torn down.
 */
async function settle(page: Page): Promise<void> {
  await page.waitForLoadState("load");
  await expect
    .poll(() => page.title(), {
      message: "the page has a title",
      timeout: 10_000,
    })
    .not.toBe("");
  await page.evaluate(
    () =>
      new Promise<void>((resolve) => {
        const done = Promise.all(
          document
            .getAnimations()
            .filter(
              (a) => a.effect?.getComputedTiming().iterations !== Infinity,
            )
            .map((a) => a.finished.catch(() => null)),
        );
        const frames = new Promise<void>((next) =>
          requestAnimationFrame(() => requestAnimationFrame(() => next())),
        );
        const cap = new Promise<void>((next) => setTimeout(next, 1500));
        void Promise.race([Promise.all([done, frames]), cap]).then(() =>
          resolve(),
        );
      }),
  );
}

/**
 * axe marks text it cannot judge "incomplete": text on a background image, a
 * gradient or a translucent blurred layer (the header's, the contour art's). A
 * rule that passes only because it could not look is not a pass, so each such
 * node is measured here: the text is made transparent, the box is photographed,
 * and the text's own colour is compared with the pixels it would sit on. The
 * 2nd-percentile pixel (a few unlucky ones, a line crossing a letter) must still
 * meet AA: 4.5:1, or 3:1 for large text.
 */
async function measureIncomplete(
  page: Page,
  state: string,
  results: Awaited<ReturnType<AxeBuilder["analyze"]>>,
): Promise<string[]> {
  const nodes = results.incomplete
    .filter((rule) => rule.id === "color-contrast")
    .flatMap((rule) => rule.nodes)
    // One of each kind (a card repeated twenty times is one kind), at most 12.
    .filter(
      (node, index, all) =>
        all.findIndex(
          (other) =>
            other.target.join(" ").replace(/:nth-child\(\d+\)/g, "") ===
            node.target.join(" ").replace(/:nth-child\(\d+\)/g, ""),
        ) === index,
    )
    .slice(0, 12);
  if (nodes.length === 0) return [];
  const out: string[] = [];
  for (const node of nodes) {
    const selector = node.target.map(String).join(" ");
    const locator = page.locator(selector).first();
    try {
      const style = await locator.evaluate((el) => {
        const computed = getComputedStyle(el);
        return {
          color: computed.color,
          size: parseFloat(computed.fontSize),
          weight: parseInt(computed.fontWeight, 10),
        };
      });
      await page.addStyleTag({
        content:
          "* { color: transparent !important; -webkit-text-fill-color: transparent !important; text-shadow: none !important; }",
      });
      const photo = await locator.screenshot({ animations: "disabled" });
      const ratio = await page.evaluate(
        async ([png, color]) => {
          const bitmap = await createImageBitmap(
            await (await fetch(`data:image/png;base64,${png}`)).blob(),
          );
          const canvas = document.createElement("canvas");
          canvas.width = bitmap.width;
          canvas.height = bitmap.height;
          const context = canvas.getContext("2d")!;
          context.drawImage(bitmap, 0, 0);
          const data = context.getImageData(
            0,
            0,
            canvas.width,
            canvas.height,
          ).data;
          const [r, g, b, a = 1] = (color.match(/[\d.]+/g) ?? []).map(Number);
          const light = (v: number) => {
            const x = v / 255;
            return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4;
          };
          const lum = (rr: number, gg: number, bb: number) =>
            0.2126 * light(rr) + 0.7152 * light(gg) + 0.0722 * light(bb);
          // The middle of the box: a rounded box (a badge, a pill) has paper in
          // its corners, which is not what its text sits on.
          const inset = Math.floor(Math.min(canvas.width, canvas.height) * 0.2);
          const ratios: number[] = [];
          for (let i = 0; i < data.length; i += 4) {
            const px = (i / 4) % canvas.width;
            const py = Math.floor(i / 4 / canvas.width);
            if (
              px < inset ||
              py < inset ||
              px >= canvas.width - inset ||
              py >= canvas.height - inset
            ) {
              continue;
            }
            const br = data[i],
              bg = data[i + 1],
              bb = data[i + 2];
            const tr = r * a + br * (1 - a),
              tg = g * a + bg * (1 - a),
              tb = b * a + bb * (1 - a);
            const l1 = lum(tr, tg, tb),
              l2 = lum(br, bg, bb);
            ratios.push((Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05));
          }
          ratios.sort((x, y) => x - y);
          return ratios[Math.floor(ratios.length * 0.02)] ?? 21;
        },
        [photo.toString("base64"), style.color] as const,
      );
      const large =
        style.size >= 24 || (style.size >= 18.66 && style.weight >= 700);
      const need = large ? 3 : 4.5;
      if (ratio < need) {
        out.push(
          `[${state}] unverified text measured at ${ratio.toFixed(2)}:1 (needs ${need}): ${selector}`,
        );
      }
    } catch (error) {
      out.push(
        `[${state}] could not measure ${selector}: ${String(error).slice(0, 80)}`,
      );
    } finally {
      // If the test timed out the page is gone: say nothing more, so the
      // timeout is what is reported and not a closed-page error from here.
      if (!page.isClosed()) {
        await page
          .evaluate(() => {
            for (const style of document.querySelectorAll("style")) {
              if (style.textContent?.startsWith("* { color: transparent"))
                style.remove();
            }
          })
          .catch(() => {});
      }
    }
  }
  return out;
}

interface Audit {
  /** The page's current state, in every theme and width given. */
  run(
    state: string,
    viewports: Viewport[],
    matrix: Matrix,
    only?: Scheme,
  ): Promise<void>;
  /** One h1, one main, and a name on every nav, aside and region. */
  structure(state: string): Promise<void>;
  /** Throws one error naming every violation found, if there were any. */
  finish(): void;
}

function audit(page: Page): Audit {
  const found: string[] = [];
  return {
    async run(state, viewports, matrix, only) {
      for (const [scheme, viewport] of combinations(viewports, matrix, only)) {
        // Reduced motion: a headline or a section revealed mid-fade is read by
        // axe at a blend of its colour and the page's, which is not what a
        // person sees once it has settled.
        await page.emulateMedia({
          colorScheme: scheme,
          reducedMotion: "reduce",
        });
        await page.setViewportSize(viewport);
        await settle(page);
        let results = await new AxeBuilder({ page }).withTags(TAGS).analyze();
        // A contrast failure read right after a theme switch can be a frame
        // of the old theme. A real one is still there after the page has
        // settled, so only a failure that survives a second look counts.
        if (results.violations.some((v) => v.id === "color-contrast")) {
          await page.waitForTimeout(400);
          await settle(page);
          results = await new AxeBuilder({ page }).withTags(TAGS).analyze();
        }
        found.push(
          ...describeViolations(
            `${state} ${scheme} ${viewport.width}px`,
            results.violations,
          ),
        );
        // Text axe could not judge (over a picture, a gradient, a blurred layer)
        // is measured from pixels. Only on the full-matrix states, at phone width
        // (a photograph of every node at every width is minutes).
        if (matrix === "full" && viewport.width === PHONE.width) {
          found.push(
            ...(await measureIncomplete(
              page,
              `${state} ${scheme} ${viewport.width}px`,
              results,
            )),
          );
        }
      }
    },
    async structure(state) {
      const problems = await page.evaluate(() => {
        const out: string[] = [];
        const shown = (el: Element) => el.checkVisibility();
        const headings = [...document.querySelectorAll("h1")].filter(shown);
        if (headings.length !== 1) {
          out.push(`${headings.length} visible <h1> elements (want 1)`);
        }
        const mains = document.querySelectorAll("main, [role=main]");
        if (mains.length !== 1) out.push(`${mains.length} <main> landmarks`);
        const named = (el: Element) => {
          if (el.getAttribute("aria-label")?.trim()) return true;
          const by = el.getAttribute("aria-labelledby");
          return (
            !!by &&
            by
              .split(/\s+/)
              .some((id) => document.getElementById(id)?.textContent?.trim())
          );
        };
        for (const el of document.querySelectorAll(
          "nav, aside, [role=region], section[aria-label], section[aria-labelledby]",
        )) {
          if (shown(el) && !named(el)) {
            out.push(
              `unnamed landmark: <${el.localName}${el.id ? "#" + el.id : ""}>`,
            );
          }
        }
        return out;
      });
      for (const problem of problems)
        found.push(`[${state}] structure: ${problem}`);
    },
    finish() {
      expect(found, found.join("\n")).toEqual([]);
    },
  };
}

async function setLocale(
  context: BrowserContext,
  baseURL: string | undefined,
  locale: Locale,
): Promise<void> {
  await context.addCookies([
    { name: "bk_locale", value: locale, url: baseURL! },
  ]);
}

/**
 * Visit a state in each language and audit it. `visit` brings the page to the
 * state (navigation, sign-in is already done by the context, opening a
 * sheet); the language is a cookie, so each language is a fresh visit.
 */
async function sweep(
  page: Page,
  baseURL: string | undefined,
  visit: (locale: Locale) => Promise<void>,
  viewports: Viewport[] = STANDARD,
  state = "page",
  matrix: Matrix = viewports.length >= 3 ? "spread" : "diagonal",
  /** One theme only: a state is split into a test per theme to stay small. */
  only?: Scheme,
): Promise<void> {
  const subject = audit(page);
  for (const locale of activeLocale ? [activeLocale] : LOCALES) {
    await setLocale(page.context(), baseURL, locale);
    await page.setViewportSize(viewports[viewports.length - 1]);
    await visit(locale);
    await subject.structure(`${state} ${locale}`);
    await subject.run(`${state} ${locale}`, viewports, matrix, only);
  }
  subject.finish();
}

/** The language the running test is for (set by `localised`). */
let activeLocale: Locale | null = null;

type Fixtures = { page: Page; browser: Browser; baseURL: string | undefined };

/**
 * One test per language, so the two run in parallel on different workers and a
 * failure names its language. A test in one worker never interleaves with
 * another, so a module variable is safe for the length of one test.
 */
function localised(
  name: string,
  body: (fixtures: Fixtures) => Promise<void>,
): void {
  for (const locale of LOCALES) {
    test(`${name} [${locale}]`, async ({ page, browser, baseURL }) => {
      activeLocale = locale;
      try {
        await body({ page, browser, baseURL });
      } finally {
        activeLocale = null;
      }
    });
  }
}

interface Account {
  email: string;
  id: string;
  /** An administrator's spare recovery codes; each signs in once (D-0052). */
  recoveryCodes?: string[];
}

interface World {
  student: Account;
  parent: Account;
  admin: Account;
  schoolUser: Account;
  pendingSchoolUser: Account;
  applicationId: string;
  schools: Array<{ id: string; slug: string; name: string }>;
}

let world: World;

/** Sign in as an account in a fresh context. */
async function signedIn(browser: Browser, account: Account): Promise<Page> {
  const page = await newPage(browser);
  if (account.recoveryCodes) {
    // An administrator signs in through the two-step flow.
    await signInAsAdmin(
      caller(page),
      account.email,
      PASSWORD,
      account.recoveryCodes.shift(),
    );
    return page;
  }
  const response = await caller(page)("POST", "/api/v1/auth/login", {
    email: account.email,
    password: PASSWORD,
  });
  expect(response.status).toBe(200);
  return page;
}

test.beforeAll(async ({ browser }) => {
  test.setTimeout(120_000);
  const page = await newPage(browser);
  const call = caller(page);

  const register = async (
    role: string,
    first: string,
    extra: object = {},
  ): Promise<Account> => {
    const email = `e2e-a11y-${first.toLowerCase()}-${stamp()}@example.test`;
    const response = await call("POST", "/api/v1/auth/register", {
      email,
      password: PASSWORD,
      role,
      firstName: first,
      lastName: "Audit",
      ...extra,
    });
    expect(response.status, JSON.stringify(response.body)).toBe(201);
    await call("POST", "/api/v1/auth/logout");
    return { email, id: response.body.data.userId as string };
  };
  const login = async (account: Account) => {
    const response = await call("POST", "/api/v1/auth/login", {
      email: account.email,
      password: PASSWORD,
    });
    expect(response.status).toBe(200);
  };

  const listed = await call("GET", "/api/v1/schools?pageSize=3");
  const schools = listed.body.data.data as World["schools"];

  const student = await register("student", "Student");
  const parent = await register("parent", "Parent");
  const schoolUser = await register("school", "School", {
    schoolId: schools[0].id,
  });
  const pendingSchoolUser = await register("school", "Pending", {
    schoolId: schools[1].id,
  });
  const adminAccount = await register("student", "Admin");

  // The administrator approves the first school's claim (the second stays
  // pending, so both states of /school and a queue for /admin/claims exist).
  const adminSession = await promoteAndSignInAsAdmin(
    call,
    adminAccount.email,
    PASSWORD,
  );
  adminAccount.recoveryCodes = adminSession.recoveryCodes;
  const claims = await call("GET", "/api/v1/admin/school-claims");
  const claimList =
    (claims.body.data as Array<{ id: string; claimant: { email: string } }>) ??
    [];
  const mine = claimList.find(
    (claim) => claim.claimant.email === schoolUser.email,
  );
  expect(mine, JSON.stringify(claims)).toBeTruthy();
  const approved = await call(
    "POST",
    `/api/v1/admin/school-claims/${mine!.id}`,
    { decision: "approve" },
  );
  expect(approved.status).toBe(200);
  await call("POST", "/api/v1/auth/logout");

  // The student saves three schools and starts an application on the first.
  await login(student);
  for (const school of schools) {
    const saved = await call("POST", "/api/v1/shortlist", {
      schoolId: school.id,
    });
    expect(saved.status).toBe(201);
  }
  const detail = await call("GET", `/api/v1/schools/${schools[0].slug}`);
  const course = detail.body.data.courses[0];
  const created = await call("POST", "/api/v1/applications", {
    courseId: course.id,
    ...(course.priceUnit === "per_week"
      ? { durationWeeks: course.minWeeks ?? 2 }
      : {}),
  });
  expect(created.status, JSON.stringify(created.body)).toBe(201);
  const applicationId = created.body.data.id as string;
  await call("POST", `/api/v1/applications/${applicationId}/messages`, {
    body: "Hello, is there a place in March?",
  });
  const submitted = await call(
    "POST",
    `/api/v1/applications/${applicationId}/transition`,
    { status: "submitted" },
  );
  expect(submitted.status, JSON.stringify(submitted.body)).toBe(200);
  await call("POST", "/api/v1/auth/logout");

  // A parent asks to act for the student; the student accepts. (Agency links
  // are dormant: agency sign-up is closed, D-0052.)
  for (const [who, route, key] of [
    [parent, "guardianships", "guardianships"],
  ] as const) {
    await login(who);
    const asked = await call("POST", `/api/v1/${route}`, {
      studentEmail: student.email,
    });
    expect(asked.status, key).toBe(200);
    await call("POST", "/api/v1/auth/logout");
    await login(student);
    const links = await call("GET", `/api/v1/${route}`);
    const pending = (
      links.body.data as Array<{ id: string; status: string }>
    ).find((link) => link.status === "pending");
    expect(pending, `a pending ${key} link`).toBeTruthy();
    const accepted = await call("POST", `/api/v1/${route}/${pending!.id}`, {
      action: "accept",
    });
    expect(accepted.status, JSON.stringify(accepted.body)).toBe(200);
    await call("POST", "/api/v1/auth/logout");
  }

  world = {
    student,
    parent,
    admin: adminAccount,
    schoolUser,
    pendingSchoolUser,
    applicationId,
    schools,
  };
  await page.context().close();
});

test.describe("accessibility: public pages", () => {
  test.setTimeout(120_000);
  test.describe.configure({ mode: "parallel" });

  for (const scheme of SCHEMES) {
    localised(`home, ${scheme}`, async ({ page, baseURL }) => {
      await sweep(
        page,
        baseURL,
        async () => {
          await page.goto("/");
        },
        KEY,
        "page",
        "full",
        scheme,
      );
    });
  }

  // One test per theme for the unfiltered search, and one for the filtered:
  // this page is the heaviest to scan (twenty cards), and three audits plus
  // the pixel measure in one test were near the timeout on a slow runner.
  for (const scheme of SCHEMES) {
    localised(`schools, unfiltered, ${scheme}`, async ({ page, baseURL }) => {
      await sweep(
        page,
        baseURL,
        async () => {
          await page.goto("/schools");
        },
        KEY,
        "unfiltered",
        "full",
        scheme,
      );
    });
  }

  localised("schools, filtered", async ({ page, baseURL }) => {
    await sweep(
      page,
      baseURL,
      async () => {
        await page.goto(
          "/schools?courseType=general_english&level=b1&currency=GBP&maxPrice=40000&priceUnit=per_week&minDuration=2&sort=price_asc",
        );
      },
      STANDARD,
      "filtered",
    );
  });

  localised("a school page", async ({ page, baseURL }) => {
    await sweep(
      page,
      baseURL,
      async () => {
        await page.goto(`/schools/${world.schools[0].slug}`);
        await schoolReady(page);
      },
      KEY,
    );
  });

  localised(
    "a course page, and its apply sheet open",
    async ({ page, baseURL }) => {
      let courseHref = "";
      await page.goto(`/schools/${world.schools[0].slug}`);
      courseHref =
        (await page
          .locator('main a[href*="/courses/"]')
          .first()
          .getAttribute("href")) ?? "";
      expect(courseHref).toMatch(/\/courses\//);

      await sweep(
        page,
        baseURL,
        async () => {
          await page.goto(courseHref);
          await courseReady(page);
        },
        KEY,
        "closed",
        "full",
      );

      // The sheet is the phone's way to apply: open it from the bar.
      await sweep(
        page,
        baseURL,
        async () => {
          await page.setViewportSize(PHONE);
          await page.goto(courseHref);
          await courseReady(page);
          await page.locator("[data-action-bar] button").first().click();
          await expect(page.getByRole("dialog")).toBeVisible();
        },
        [PHONE],
        "sheet open",
      );
    },
  );

  localised("how it works", async ({ page, baseURL }) => {
    await sweep(
      page,
      baseURL,
      async () => {
        await page.goto("/how-it-works");
      },
      STANDARD,
    );
  });

  localised("privacy, terms and cookie notices", async ({ page, baseURL }) => {
    for (const path of ["/privacy", "/terms", "/cookies"]) {
      await sweep(
        page,
        baseURL,
        async () => {
          await page.goto(path);
        },
        path === "/privacy" ? KEY : STANDARD,
        path,
      );
    }
  });

  localised("login and register", async ({ page, baseURL }) => {
    for (const path of ["/login", "/register"]) {
      await sweep(
        page,
        baseURL,
        async () => {
          await page.goto(path);
        },
        path === "/login" ? KEY : STANDARD,
        path,
      );
    }
  });

  localised(
    "register with a school role, and with errors showing",
    async ({ page, baseURL }) => {
      await sweep(
        page,
        baseURL,
        async (locale) => {
          await page.goto("/register");
          await page
            .getByLabel(locale === "ar" ? /^حساب معهد$/ : /represent a school/i)
            .check();
          await page.locator("main form button[type=submit]").click();
        },
        STANDARD,
        "register errors",
      );
    },
  );

  localised("the design system reference page", async ({ page, baseURL }) => {
    await sweep(
      page,
      baseURL,
      async () => {
        await page.goto("/dev/design-system");
      },
      STANDARD,
    );
  });

  localised("not found", async ({ page, baseURL }) => {
    await sweep(
      page,
      baseURL,
      async () => {
        const response = await page.goto("/no-such-page-here");
        expect(response?.status()).toBe(404);
      },
      STANDARD,
      "404",
    );
    await sweep(
      page,
      baseURL,
      async () => {
        const response = await page.goto("/schools/no-such-school");
        expect(response?.status()).toBe(404);
        // The 404 body of a school route is put on the page by script, not
        // by the first response (see docs/TASKS.md, W9): wait for it.
        await page.locator("main").waitFor();
      },
      STANDARD,
      "unknown school",
    );
  });

  localised(
    "the error notice, inside the layout and on its own",
    async ({ page, baseURL }) => {
      // The error boundary cannot be reached on purpose from a browser (see
      // the fixture), so the notice's real markup is put in a live page.
      const markup = execFileSync(
        "pnpm",
        ["exec", "tsx", "tests/e2e/fixtures/error-notice-markup.tsx"],
        { encoding: "utf8" },
      );
      await sweep(
        page,
        baseURL,
        async () => {
          await page.goto("/no-such-page-here");
          await page.evaluate((html) => {
            const main = document.querySelector("main");
            if (main) main.outerHTML = html;
          }, markup);
        },
        STANDARD,
        "error inside the layout",
      );
      await sweep(
        page,
        baseURL,
        async () => {
          await page.goto("/no-such-page-here");
          await page.evaluate((html) => {
            document.body.innerHTML = html;
          }, markup);
        },
        STANDARD,
        "global error",
      );
    },
  );
});

test.describe("accessibility: compare", () => {
  test.setTimeout(120_000);
  test.describe.configure({ mode: "parallel" });

  localised(
    "zero, one and three saved schools",
    async ({ browser, baseURL }) => {
      // Zero: a student with nothing saved.
      const fresh = await newPage(browser);
      const email = `e2e-a11y-empty-${stamp()}@example.test`;
      const registered = await caller(fresh)("POST", "/api/v1/auth/register", {
        email,
        password: PASSWORD,
        role: "student",
        firstName: "Empty",
        lastName: "Audit",
      });
      expect(registered.status).toBe(201);
      await sweep(
        fresh,
        baseURL,
        async () => {
          await fresh.goto("/compare");
        },
        STANDARD,
        "zero saved",
      );

      // One saved.
      const call = caller(fresh);
      await call("POST", "/api/v1/shortlist", {
        schoolId: world.schools[0].id,
      });
      await sweep(
        fresh,
        baseURL,
        async () => {
          await fresh.goto("/compare");
        },
        STANDARD,
        "one saved",
      );
      await fresh.context().close();

      // Four saved at 1024px: the table is wider than its box and scrolls.
      const four = await newPage(browser);
      const fourEmail = `e2e-a11y-four-${stamp()}@example.test`;
      await caller(four)("POST", "/api/v1/auth/register", {
        email: fourEmail,
        password: PASSWORD,
        role: "student",
        firstName: "Four",
        lastName: "Audit",
      });
      const schoolList = await caller(four)(
        "GET",
        "/api/v1/schools?pageSize=4",
      );
      for (const school of schoolList.body.data.data as Array<{ id: string }>) {
        await caller(four)("POST", "/api/v1/shortlist", {
          schoolId: school.id,
        });
      }
      await sweep(
        four,
        baseURL,
        async () => {
          await four.goto("/compare");
        },
        [TABLET],
        "four saved",
      );
      await four.context().close();

      // Three saved (the seeded student has them).
      const page = await signedIn(browser, world.student);
      await sweep(
        page,
        baseURL,
        async () => {
          await page.goto("/compare");
        },
        KEY,
        "three saved",
      );
      await page.context().close();
    },
  );
});

test.describe("accessibility: signed in", () => {
  test.setTimeout(120_000);
  test.describe.configure({ mode: "parallel" });

  for (const who of ["student", "parent"] as const) {
    localised(`dashboard, ${who}`, async ({ browser, baseURL }) => {
      const page = await signedIn(browser, world[who]);
      await sweep(
        page,
        baseURL,
        async () => {
          await page.goto("/dashboard");
        },
        who === "student" ? KEY : STANDARD,
        "page",
        who === "student" ? "full" : undefined,
      );
      await page.context().close();
    });
  }

  localised(
    "privacy requests, as the student",
    async ({ browser, baseURL }) => {
      const page = await signedIn(browser, world.student);
      await sweep(
        page,
        baseURL,
        async () => {
          await page.goto("/account/privacy");
        },
        STANDARD,
        "page",
      );
      await page.context().close();
    },
  );

  localised(
    "the deletion confirm, open, as the student",
    async ({ browser, baseURL }) => {
      const page = await signedIn(browser, world.student);
      await sweep(
        page,
        baseURL,
        async (locale) => {
          await page.goto("/account/privacy");
          await page
            .getByRole("button", {
              name: locale === "ar" ? "اطلب الحذف" : "Ask for deletion",
            })
            .click();
          await expect(page.getByRole("dialog")).toBeVisible();
        },
        [PHONE],
        "dialog",
      );
      await page.context().close();
    },
  );

  localised("an application, as the student", async ({ browser, baseURL }) => {
    const page = await signedIn(browser, world.student);
    await sweep(
      page,
      baseURL,
      async () => {
        await page.goto(`/applications/${world.applicationId}`);
      },
      STANDARD,
    );
    await page.context().close();
  });

  localised(
    "a school's queue, approved and pending",
    async ({ browser, baseURL }) => {
      const approved = await signedIn(browser, world.schoolUser);
      await sweep(
        approved,
        baseURL,
        async () => {
          await approved.goto("/school");
        },
        STANDARD,
        "approved",
      );
      await approved.context().close();

      const pending = await signedIn(browser, world.pendingSchoolUser);
      await sweep(
        pending,
        baseURL,
        async () => {
          await pending.goto("/school");
        },
        STANDARD,
        "pending",
      );
      await pending.context().close();
    },
  );

  localised("an application, as the school", async ({ browser, baseURL }) => {
    const page = await signedIn(browser, world.schoolUser);
    await sweep(
      page,
      baseURL,
      async () => {
        await page.goto(`/applications/${world.applicationId}`);
      },
      STANDARD,
    );
    await page.context().close();
  });

  localised("the claims queue", async ({ browser, baseURL }) => {
    const page = await signedIn(browser, world.admin);
    await sweep(
      page,
      baseURL,
      async () => {
        await page.goto("/admin/claims");
      },
      STANDARD,
    );
    await page.context().close();
  });
});

test.describe("accessibility: open states", () => {
  test.setTimeout(120_000);
  test.describe.configure({ mode: "parallel" });

  localised(
    "the phone menu, signed out and signed in",
    async ({ browser, baseURL }) => {
      const anonymous = await newPage(browser);
      await sweep(
        anonymous,
        baseURL,
        async () => {
          await anonymous.setViewportSize(PHONE);
          await anonymous.goto("/");
          await anonymous.locator("header summary:visible").click();
          await expect(anonymous.locator("header details[open]")).toHaveCount(
            1,
          );
        },
        [PHONE],
        "menu signed out",
      );
      await anonymous.context().close();

      const student = await signedIn(browser, world.student);
      await sweep(
        student,
        baseURL,
        async () => {
          await student.setViewportSize(PHONE);
          await student.goto("/");
          await student.locator("header summary:visible").click();
          await expect(student.locator("header details[open]")).toHaveCount(1);
        },
        [PHONE],
        "menu signed in",
      );
      await student.context().close();
    },
  );

  localised(
    "the desktop menus: destinations, and the account menu",
    async ({ browser, baseURL }) => {
      const anonymous = await newPage(browser);
      await sweep(
        anonymous,
        baseURL,
        async () => {
          await anonymous.goto("/");
          await anonymous.locator("header nav summary").first().click();
          await expect(anonymous.locator("header details[open]")).toHaveCount(
            1,
          );
        },
        [DESKTOP],
        "destinations menu",
      );
      await anonymous.context().close();

      const student = await signedIn(browser, world.student);
      await sweep(
        student,
        baseURL,
        async () => {
          await student.goto("/");
          await student
            .locator("header summary", { hasText: /Account|حسابي/ })
            .first()
            .click();
          await expect(student.locator("header details[open]")).toHaveCount(1);
        },
        [DESKTOP],
        "account menu",
      );
      await student.context().close();
    },
  );

  localised("the filter sheet on a phone", async ({ page, baseURL }) => {
    await sweep(
      page,
      baseURL,
      async () => {
        await page.setViewportSize(PHONE);
        await page.goto("/schools?level=b1");
        await expect(
          page.locator('aside[data-hydrated="true"]'),
        ).toBeAttached();
        await page.locator("aside button[aria-haspopup=dialog]").click();
        await expect(page.getByRole("dialog")).toBeVisible();
      },
      [PHONE],
      "filter sheet",
    );
  });

  localised(
    "the confirm dialogs: withdraw, and a claim decision",
    async ({ browser, baseURL }) => {
      const student = await signedIn(browser, world.student);
      await sweep(
        student,
        baseURL,
        async () => {
          await student.setViewportSize(PHONE);
          await student.goto(`/applications/${world.applicationId}`);
          await student
            .getByRole("button", { name: /^(Withdraw|اسحب الطلب)$/ })
            .click();
          await expect(student.getByRole("dialog")).toBeVisible();
        },
        [PHONE, DESKTOP],
        "withdraw dialog",
      );
      await student.context().close();

      const admin = await signedIn(browser, world.admin);
      await sweep(
        admin,
        baseURL,
        async () => {
          await admin.setViewportSize(PHONE);
          await admin.goto("/admin/claims");
          const approve = admin.getByRole("button", {
            name: /^(Approve|وافق)/,
          });
          await expect(approve.first()).toBeEnabled();
          await approve.first().click();
          await expect(admin.getByRole("dialog")).toBeVisible();
        },
        [PHONE, DESKTOP],
        "claim dialog",
      );
      await admin.context().close();
    },
  );

  localised(
    "toasts on the page, a danger one that stays",
    async ({ page, baseURL }) => {
      await sweep(
        page,
        baseURL,
        async (locale) => {
          await page.goto("/dev/design-system");
          const names =
            locale === "ar" ? ["نجاح", "خطأ"] : ["Success", "Danger"];
          for (const name of names) {
            const button = page.getByRole("button", { name, exact: true });
            await button.scrollIntoViewIfNeeded();
            await button.click();
          }
          await expect(page.locator("[data-toast-region] > div")).toHaveCount(
            2,
          );
          await page.evaluate(() => window.scrollTo(0, 0));
        },
        STANDARD,
        "toasts",
      );
    },
  );

  localised(
    "sign in and register with errors showing",
    async ({ page, baseURL }) => {
      for (const path of ["/login", "/register"]) {
        await sweep(
          page,
          baseURL,
          async () => {
            await page.goto(path);
            await page.locator("main form button[type=submit]").click();
            await expect(
              page.locator("[aria-invalid=true]").first(),
            ).toBeVisible();
          },
          STANDARD,
          `${path} errors`,
        );
      }
    },
  );
});

test.describe("accessibility: signed-in catalogue pages", () => {
  test.setTimeout(120_000);
  test.describe.configure({ mode: "parallel" });

  localised(
    "search, a school and a course, as a student",
    async ({ browser, baseURL }) => {
      const page = await signedIn(browser, world.student);
      await sweep(
        page,
        baseURL,
        async () => {
          await page.goto("/schools");
        },
        STANDARD,
        "schools",
      );
      await sweep(
        page,
        baseURL,
        async () => {
          await page.goto(`/schools/${world.schools[0].slug}`);
          await schoolReady(page);
        },
        STANDARD,
        "school",
      );
      const href = await page
        .locator('main a[href*="/courses/"]')
        .first()
        .getAttribute("href");
      await sweep(
        page,
        baseURL,
        async () => {
          await page.goto(href!);
          await courseReady(page);
        },
        STANDARD,
        "course",
      );
      await page.context().close();
    },
  );
});

test.describe("every route has a title", () => {
  test.setTimeout(120_000);
  test.describe.configure({ mode: "parallel" });

  /**
   * The `<title>` the server sent for a path, read from the first response
   * (not from the DOM after script ran): a page whose title is only filled in
   * later has none for a crawler, a screen reader on first load, or a visitor
   * without JavaScript.
   */
  async function titleOf(page: Page, path: string): Promise<string> {
    return page.evaluate(async (url) => {
      const response = await fetch(url, { credentials: "same-origin" });
      const html = await response.text();
      return (
        html.match(/<title[^>]*>([^<]*)<\/title>/)?.[1].trim() ?? "(no <title>)"
      );
    }, path);
  }

  localised("public routes", async ({ page, baseURL }) => {
    await page.goto("/");
    await setLocale(page.context(), baseURL, activeLocale!);
    await page.goto(`/schools/${world.schools[0].slug}`);
    const course = await page
      .locator('main a[href*="/courses/"]')
      .first()
      .getAttribute("href");
    const paths = [
      "/",
      "/schools",
      "/schools?country=gb",
      `/schools/${world.schools[0].slug}`,
      course!,
      "/how-it-works",
      "/privacy",
      "/terms",
      "/cookies",
      "/login",
      "/register",
      "/compare",
      "/no-such-page-here",
      "/schools/no-such-school",
    ];
    const empty: string[] = [];
    for (const path of paths) {
      if (!(await titleOf(page, path))) empty.push(path);
      expect(await titleOf(page, path), path).not.toBe("(no <title>)");
    }
    expect(empty, "paths with an empty <title>").toEqual([]);
  });

  localised("signed-in routes", async ({ browser, baseURL }) => {
    const visits: Array<[Account, string[]]> = [
      [world.student, ["/dashboard", `/applications/${world.applicationId}`]],
      [world.schoolUser, ["/school", `/applications/${world.applicationId}`]],
      [world.admin, ["/admin/claims", "/dashboard"]],
    ];
    for (const [account, paths] of visits) {
      const page = await signedIn(browser, account);
      await setLocale(page.context(), baseURL, activeLocale!);
      for (const path of paths) {
        const title = await titleOf(page, path);
        expect(title, `${account.email} ${path}`).not.toBe("");
        expect(title, `${account.email} ${path}`).not.toBe("(no <title>)");
      }
      await page.context().close();
    }
  });
});
