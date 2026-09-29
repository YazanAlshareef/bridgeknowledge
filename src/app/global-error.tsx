"use client";

import { ErrorNotice } from "@/components/ui/error-notice";

import "./globals.css";

/**
 * Replaces the whole document when the root layout fails.
 *
 * The layout's header reads the catalogue for its menus, so a database that
 * is unreachable, unconfigured or not yet migrated fails every page here.
 * Without this file the visitor got Next's bare "This page couldn't load".
 * Global error UI brings its own <html>, <body> and stylesheet.
 */
export default function GlobalError({
  error,
  retry,
}: {
  error: Error & { digest?: string };
  retry: () => void;
}) {
  return (
    <html lang="en" className="h-full antialiased">
      <body className="bg-surface text-ink flex min-h-full flex-col">
        <title>Bridge Knowledge</title>
        <ErrorNotice digest={error.digest} onRetry={retry} />
      </body>
    </html>
  );
}
