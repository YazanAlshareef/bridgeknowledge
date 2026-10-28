"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState, useTransition } from "react";

import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { VisuallyHidden } from "@/components/ui/visually-hidden";
import { cn } from "@/lib/cn";
import type { Locale } from "@/lib/locale";

import { AGENTS_COPY } from "./agents-copy";

/** How often to ask whether anything is new, and how long to wait after failures. */
export const POLL_MS = 15_000;
export const BACKOFF_MS = 45_000;
/** Whatever the numbers say, redraw this often, so a missed change cannot stay missed. */
export const FULL_REFRESH_EVERY = 5;
const DISCONNECTED_AFTER = 2;

type State = "live" | "updating" | "disconnected" | "paused";

/**
 * Keeps the page current without a stream or a socket.
 *
 * Every `POLL_MS` it asks one small endpoint (`/api/v1/admin/agent-overview`)
 * for the newest event number and the pending-approval count. The page is
 * re-rendered on the server ONLY when one of them has moved (or every fifth
 * poll, as a safety net), so a quiet system costs one light request per
 * interval and nothing else.
 *
 * It does not poll while the tab is hidden, never has two requests in flight,
 * slows down after a failure, and after two failures in a row says it is
 * disconnected and that what is on screen is the last good data. It never
 * pretends to be live when it is not.
 *
 * A person can pause it (WCAG 2.2.2: content that updates by itself must be
 * stoppable). While paused it makes no request and redraws nothing, and says so.
 */
export function LiveRefresh({
  locale,
  latestSeq,
  pendingApprovals,
  intervalMs = POLL_MS,
}: {
  locale: Locale;
  latestSeq: number;
  pendingApprovals: number;
  intervalMs?: number;
}) {
  const copy = AGENTS_COPY[locale].live;
  const router = useRouter();
  const [refreshing, startTransition] = useTransition();
  const [state, setState] = useState<State>("live");
  const [updatedAt, setUpdatedAt] = useState<Date | null>(null);
  const [paused, setPaused] = useState(false);
  const pausedRef = useRef(false);

  // What the page was drawn with. Read inside the poll, so a refresh that
  // changed it is compared against the NEW numbers, not the ones from mount.
  const shown = useRef({ latestSeq, pendingApprovals });
  useEffect(() => {
    shown.current = { latestSeq, pendingApprovals };
  }, [latestSeq, pendingApprovals]);
  const failures = useRef(0);
  const polls = useRef(0);
  const inFlight = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const alive = useRef(true);

  const schedule = useRef<(ms: number) => void>(() => {});
  const poll = useCallback(async () => {
    if (inFlight.current || !alive.current || pausedRef.current) return;
    inFlight.current = true;
    polls.current += 1;
    try {
      const response = await fetch("/api/v1/admin/agent-overview", {
        cache: "no-store",
        headers: { accept: "application/json" },
      });
      if (response.status === 401 || response.status === 403) {
        // Signed out or no longer an administrator: let the server decide.
        startTransition(() => router.refresh());
        return;
      }
      if (!response.ok) throw new Error(`status ${response.status}`);
      const body = (await response.json()) as {
        data: { latestSeq: number; pendingApprovals: number };
      };
      failures.current = 0;
      if (!alive.current) return;
      setState("live");
      setUpdatedAt(new Date());
      const moved =
        body.data.latestSeq !== shown.current.latestSeq ||
        body.data.pendingApprovals !== shown.current.pendingApprovals;
      if (moved || polls.current % FULL_REFRESH_EVERY === 0) {
        startTransition(() => router.refresh());
      }
    } catch {
      failures.current += 1;
      if (alive.current && failures.current >= DISCONNECTED_AFTER) {
        setState("disconnected");
      }
    } finally {
      inFlight.current = false;
      schedule.current(failures.current > 0 ? BACKOFF_MS : intervalMs);
    }
  }, [router, intervalMs]);

  useEffect(() => {
    alive.current = true;
    schedule.current = (ms: number) => {
      if (timer.current) clearTimeout(timer.current);
      if (!alive.current || pausedRef.current) return;
      timer.current = setTimeout(() => {
        // A hidden tab waits: it is asked again the moment it is visible.
        if (document.visibilityState === "visible") void poll();
        else schedule.current(intervalMs);
      }, ms);
    };
    const onVisible = () => {
      if (document.visibilityState === "visible" && !pausedRef.current) {
        if (timer.current) clearTimeout(timer.current);
        void poll();
      }
    };
    document.addEventListener("visibilitychange", onVisible);
    schedule.current(intervalMs);
    return () => {
      alive.current = false;
      if (timer.current) clearTimeout(timer.current);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [poll, intervalMs]);

  function togglePause() {
    const next = !pausedRef.current;
    pausedRef.current = next;
    setPaused(next);
    if (next) {
      if (timer.current) clearTimeout(timer.current);
    } else {
      void poll();
    }
  }

  const shownState: State = paused
    ? "paused"
    : refreshing && state === "live"
      ? "updating"
      : state;
  const stateText =
    shownState === "disconnected"
      ? copy.disconnected
      : shownState === "paused"
        ? copy.paused
        : copy.live;
  const time = updatedAt
    ? new Intl.DateTimeFormat(
        locale === "ar" ? "ar-SA-u-ca-gregory-nu-latn" : "en-GB",
        {
          hour: "2-digit",
          minute: "2-digit",
          second: "2-digit",
          hourCycle: "h23",
          timeZone: "UTC",
        },
      ).format(updatedAt)
    : null;

  return (
    <div
      data-testid="live-refresh"
      data-state={shownState}
      className="text-ink-muted flex flex-wrap items-center gap-x-3 gap-y-1 text-sm"
    >
      {/* The status is announced when it CHANGES, not at every poll. */}
      <VisuallyHidden>
        <span role="status" aria-label={copy.region}>
          {shownState === "updating" ? copy.updating : stateText}
        </span>
      </VisuallyHidden>
      <span aria-hidden="true" className="inline-flex items-center gap-2">
        <span
          className={cn(
            "size-2 rounded-full",
            shownState === "disconnected"
              ? "bg-danger"
              : shownState === "paused"
                ? "bg-ink-muted"
                : "bg-success",
          )}
        />
        <span className="text-ink font-medium">{stateText}</span>
        {shownState === "updating" && (
          <Icon
            name="loader"
            size={14}
            className="animate-spin motion-reduce:animate-none"
          />
        )}
        {shownState !== "disconnected" && time && (
          <span className="tabular-nums">
            <bdi>{copy.updatedAt(time)}</bdi>
          </span>
        )}
      </span>
      {shownState === "disconnected" && (
        <Button
          variant="secondary"
          size="sm"
          onClick={() => {
            failures.current = 0;
            void poll();
          }}
        >
          {copy.retryNow}
        </Button>
      )}
      <Button variant="secondary" size="sm" onClick={togglePause}>
        {paused ? copy.resume : copy.pause}
      </Button>
    </div>
  );
}
