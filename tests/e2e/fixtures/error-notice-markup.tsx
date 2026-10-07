import { renderToStaticMarkup } from "react-dom/server";

import { ErrorNotice } from "@/components/ui/error-notice";

/**
 * Prints the failure page's real markup (`ErrorNotice`, what `error.tsx` and
 * `global-error.tsx` render) to stdout, for `a11y.spec.ts`.
 *
 * The error boundary cannot be reached on purpose from a browser (a failed
 * navigation falls back to a full page load, and a production build has no
 * route that throws), so the spec puts this markup into a live page, in the
 * real stylesheet. It runs under `tsx` rather than inside Playwright because
 * Playwright's own JSX transform would turn the component's elements into
 * test-runner objects that React cannot render.
 */
process.stdout.write(
  renderToStaticMarkup(<ErrorNotice digest="abc123" onRetry={() => {}} />),
);
