"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";

import { motion } from "@/design/tokens";
import { cn } from "@/lib/cn";
import type { Locale } from "@/lib/locale";

import { PRESSABLE } from "./button";
import { Icon, type IconName } from "./icon";

export type ToastTone = "neutral" | "success" | "danger";

export interface ToastOptions {
  message: string;
  tone?: ToastTone;
}

export interface ToastEntry extends Required<ToastOptions> {
  id: number;
  /**
   * Bumped when the same toast is raised again while it is still showing. The
   * one on screen restarts its countdown instead of a second copy appearing.
   */
  stamp: number;
  /** Leaving: the exit transition is playing and it is about to be removed. */
  leaving: boolean;
}

interface ToastApi {
  toast: (options: ToastOptions) => void;
}

/**
 * How long a confirmation stays, in ms. Six seconds, not four: a keyboard user
 * reaches the toast region last in the tab order and a person reading in a
 * second language needs the time. It still waits while the pointer or focus is
 * on it, and an error (`danger`) stays until it is dismissed.
 */
const AUTO_DISMISS_MS = 6000;

/** How many danger toasts may be on screen together. */
export const MAX_DANGER_TOASTS = 3;

/**
 * How long a leaving toast stays in the DOM, so its exit transition can play.
 * It is the exit class's own duration (`duration-120` below, the `fast`
 * token); the two are kept in step by a test.
 */
export const TOAST_EXIT_MS = motion.duration.fast;

/**
 * Raise a toast onto the list. The same message and tone, still showing, is not
 * stacked: that one restarts its countdown (`stamp`). Save, unsave and save
 * again within a second are three different toasts; a double tap on one control
 * is one. A toast that is already leaving does not count: a fresh one appears.
 * The restarted one goes to the end of the list.
 */
export function raiseToast(
  current: readonly ToastEntry[],
  next: ToastEntry,
): ToastEntry[] {
  const showing = current.find(
    (entry) =>
      !entry.leaving &&
      entry.message === next.message &&
      entry.tone === next.tone,
  );
  if (showing) {
    // Moved to the end, so the list reads in the order things happened: save,
    // unsave, save, unsave must end on "removed", the state the page is in.
    return [
      ...current.filter((entry) => entry !== showing),
      { ...showing, stamp: showing.stamp + 1 },
    ];
  }
  const list = [...current, next];
  if (next.tone !== "danger") return list;
  // A danger toast stays until it is dismissed, so a run of failures (a list
  // of saves that all fail) would stack without end and cover the page. Past
  // the cap the OLDEST ones are told to leave; the newest stay.
  const staying = list.filter(
    (entry) => !entry.leaving && entry.tone === "danger",
  );
  const surplus = staying.slice(
    0,
    Math.max(0, staying.length - MAX_DANGER_TOASTS),
  );
  return surplus.reduce((acc, entry) => leaveToast(acc, entry.id), list);
}

/**
 * What the announcer holds: the toasts still showing, in the order they were
 * raised (by id), not the order they are drawn in. A repeated toast moves to the
 * end of the drawn list; if the announcer followed it, its <p> would be removed
 * and inserted again and be read again. Keyed by id and ordered by id, a node
 * is only ever added at the end or removed.
 */
export function announcedToasts(current: readonly ToastEntry[]): ToastEntry[] {
  return current.filter((entry) => !entry.leaving).sort((a, b) => a.id - b.id);
}

/** Mark one toast as leaving; the item removes itself after its exit. */
export function leaveToast(
  current: readonly ToastEntry[],
  id: number,
): ToastEntry[] {
  return current.map((entry) =>
    entry.id === id ? { ...entry, leaving: true } : entry,
  );
}

function prefersReducedMotion(): boolean {
  return (
    typeof window !== "undefined" &&
    typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );
}

const DISMISS: Record<Locale, string> = { en: "Dismiss", ar: "إغلاق" };

/** Tone is carried by an icon as well as by the words, never by colour alone. */
const TONE_ICON: Record<ToastTone, IconName> = {
  neutral: "info",
  success: "check",
  danger: "alert-triangle",
};

const ToastContext = createContext<ToastApi | null>(null);

/**
 * `toast({ message, tone })`. Throws outside a ToastProvider: a toast that
 * silently goes nowhere is a lost error message.
 */
export function useToast(): ToastApi {
  const context = useContext(ToastContext);
  if (!context) throw new Error("useToast must be used inside <ToastProvider>");
  return context;
}

/**
 * Owns the toast queue, the toasts and the live region.
 *
 * The live region (`role="status"`, `aria-live="polite"`, visually hidden) holds
 * the messages as plain text, and is rendered from the first paint, empty. A live region that is created together with its first
 * message is often not announced; one that already exists and then gains a
 * child is. Bottom-centre on a phone, bottom inline-end on larger screens.
 * Toasts leave on their own after 6 seconds, but not while the pointer is
 * over one or focus is inside it, and they can always be dismissed.
 *
 * A toast is for a low-stakes confirmation ("Saved to your shortlist"). An
 * error the person must act on belongs in the page, next to what failed. A
 * `danger` toast therefore does NOT leave on its own: it stays until it is
 * dismissed, so it cannot vanish before a keyboard or screen-reader user has
 * reached it. At most `MAX_DANGER_TOASTS` (3) are on screen together: a run of
 * failures would otherwise stack without end, so the oldest one leaves.
 *
 * **Limitation: do not raise a toast while a modal Dialog or Sheet is open.**
 * `showModal()` makes everything outside the dialog inert, and the toast
 * region is outside it. The toast would be invisible or unclickable behind the
 * backdrop, and inert content is dropped from the accessibility tree, so it
 * would not be announced either. Close the overlay first, then toast (the
 * design-system page does exactly that). Raising the region into the top
 * layer does not help: inertness is decided by the modal, not by stacking.
 */
export function ToastProvider({
  locale,
  raised = false,
  children,
}: {
  locale: Locale;
  /**
   * Lift the region above a StickyActionBar on phones, so a toast does not
   * cover the page's primary action.
   */
  raised?: boolean;
  children: ReactNode;
}) {
  const [toasts, setToasts] = useState<ToastEntry[]>([]);
  const nextId = useRef(1);

  const remove = useCallback((id: number) => {
    setToasts((current) => current.filter((entry) => entry.id !== id));
  }, []);

  /**
   * Start a toast leaving. With reduced motion there is no exit to play, so it
   * goes at once; otherwise it is marked and the item removes itself when the
   * transition has had its time.
   */
  const dismiss = useCallback(
    (id: number) => {
      if (prefersReducedMotion()) {
        remove(id);
        return;
      }
      setToasts((current) => leaveToast(current, id));
    },
    [remove],
  );

  const toast = useCallback(({ message, tone = "neutral" }: ToastOptions) => {
    const id = nextId.current++;
    setToasts((current) =>
      raiseToast(current, { id, message, tone, stamp: 0, leaving: false }),
    );
  }, []);

  const api = useMemo(() => ({ toast }), [toast]);

  return (
    <ToastContext.Provider value={api}>
      {children}
      {/* The words are spoken from the announcer below, which holds text and
          nothing else. This region draws the toasts, buttons and all: a live
          region that held the Dismiss buttons spoke them with every message. */}
      <div
        data-toast-region
        className={cn(
          "pointer-events-none fixed inset-x-4 z-50 flex flex-col items-center gap-2 sm:inset-x-auto sm:end-6 sm:bottom-6 sm:items-end",
          raised
            ? "bottom-[calc(5rem+env(safe-area-inset-bottom))]"
            : "bottom-[calc(1rem+env(safe-area-inset-bottom))]",
        )}
      >
        {toasts.map((entry) => (
          <ToastItem
            key={entry.id}
            entry={entry}
            dismissLabel={DISMISS[locale]}
            onDismiss={dismiss}
            onRemove={remove}
          />
        ))}
      </div>
      <div
        role="status"
        aria-live="polite"
        // `role=status` is atomic by default: each addition would read the whole
        // region again, old messages included. Only what is added is spoken.
        aria-atomic="false"
        data-toast-announcer
        className="sr-only"
      >
        {announcedToasts(toasts).map((entry) => (
          <p key={entry.id}>{entry.message}</p>
        ))}
      </div>
    </ToastContext.Provider>
  );
}

function ToastItem({
  entry,
  dismissLabel,
  onDismiss,
  onRemove,
}: {
  entry: ToastEntry;
  dismissLabel: string;
  onDismiss: (id: number) => void;
  onRemove: (id: number) => void;
}) {
  const itemRef = useRef<HTMLDivElement>(null);
  // Where focus was before it entered this toast, so a keyboard dismissal can
  // hand it back instead of dropping it on <body>.
  const returnFocusTo = useRef<HTMLElement | null>(null);
  const remaining = useRef(AUTO_DISMISS_MS);
  const startedAt = useRef(0);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  // Pointer-over and focus-within are tracked separately so leaving one while
  // still in the other does not resume the countdown.
  const hovered = useRef(false);
  const focused = useRef(false);

  const start = useCallback(() => {
    // An error stays until it is dismissed (see ToastProvider).
    if (entry.tone === "danger") return;
    if (timer.current !== null) return;
    startedAt.current = Date.now();
    timer.current = setTimeout(() => onDismiss(entry.id), remaining.current);
  }, [entry.id, entry.tone, onDismiss]);

  const pause = useCallback(() => {
    if (timer.current === null) return;
    clearTimeout(timer.current);
    timer.current = null;
    remaining.current = Math.max(
      0,
      remaining.current - (Date.now() - startedAt.current),
    );
  }, []);

  // Runs when the toast first shows and again whenever the same toast is
  // raised again (`stamp`): a fresh six seconds, unless the pointer or focus
  // is on it, in which case the countdown waits for them to leave.
  useEffect(() => {
    remaining.current = AUTO_DISMISS_MS;
    if (timer.current !== null) clearTimeout(timer.current);
    timer.current = null;
    if (!hovered.current && !focused.current) start();
    return () => {
      if (timer.current !== null) clearTimeout(timer.current);
      timer.current = null;
    };
  }, [start, entry.stamp]);

  // Leaving: stop the countdown (it already fired, or the person dismissed it)
  // and take the toast out once its exit transition has played.
  useEffect(() => {
    if (!entry.leaving) return;
    if (timer.current !== null) clearTimeout(timer.current);
    timer.current = null;
    const exit = setTimeout(() => onRemove(entry.id), TOAST_EXIT_MS);
    return () => clearTimeout(exit);
  }, [entry.leaving, entry.id, onRemove]);

  const resumeIfIdle = () => {
    if (!hovered.current && !focused.current) start();
  };

  /**
   * Dismiss from the button. If focus was inside this toast, move it to
   * another toast's button, or back to where it came from, before the button
   * unmounts and takes focus with it.
   */
  const dismissFromButton = () => {
    const item = itemRef.current;
    const hadFocus = item?.contains(document.activeElement) ?? false;
    let next: HTMLElement | null = null;
    if (hadFocus && item) {
      // A neighbour that is itself leaving cannot take focus.
      const stays = (el: Element | null) =>
        el && !el.hasAttribute("data-leaving") ? el : null;
      const sibling =
        stays(item.nextElementSibling) ?? stays(item.previousElementSibling);
      next = sibling?.querySelector<HTMLElement>("button") ?? null;
      if (!next && returnFocusTo.current?.isConnected) {
        next = returnFocusTo.current;
      }
    }
    onDismiss(entry.id);
    if (next) requestAnimationFrame(() => next.focus());
  };

  return (
    <div
      ref={itemRef}
      // A status, but not a live one: the words are spoken from the announcer.
      // `aria-live="off"` keeps it out of the announcements and still a named
      // kind of thing for landmark checks (content in a status is not stray).
      role="status"
      aria-live="off"
      data-band
      data-leaving={entry.leaving || undefined}
      inert={entry.leaving || undefined}
      onMouseEnter={() => {
        hovered.current = true;
        pause();
      }}
      onMouseLeave={() => {
        hovered.current = false;
        resumeIfIdle();
      }}
      onFocus={(event) => {
        focused.current = true;
        const from = event.relatedTarget;
        if (
          from instanceof HTMLElement &&
          !event.currentTarget.contains(from)
        ) {
          returnFocusTo.current = from;
        }
        pause();
      }}
      onBlur={() => {
        focused.current = false;
        resumeIfIdle();
      }}
      className={cn(
        "bg-band text-band-ink rounded-control shadow-overlay pointer-events-auto flex w-full max-w-md items-center gap-3 py-1 ps-4 pe-1 text-sm sm:w-auto",
        // In from 8px below at the base duration, back out the same way and
        // faster (the exit uses the `fast` token: TOAST_EXIT_MS). Transitions,
        // not keyframes, so a toast dismissed mid-entrance turns around from
        // where it is.
        "ease-emphasised transition-[opacity,translate] duration-200 motion-reduce:transition-none starting:translate-y-2 starting:opacity-0",
        "data-leaving:translate-y-2 data-leaving:opacity-0 data-leaving:duration-120",
      )}
    >
      <Icon
        name={TONE_ICON[entry.tone]}
        size={18}
        className="text-band-accent"
      />
      <p className="min-w-0 flex-1 py-2">{entry.message}</p>
      <button
        type="button"
        aria-label={dismissLabel}
        onClick={dismissFromButton}
        className={cn(
          "hover:bg-band-line rounded-control inline-flex size-11 shrink-0 items-center justify-center",
          PRESSABLE,
        )}
      >
        <Icon name="x" size={18} />
      </button>
    </div>
  );
}
