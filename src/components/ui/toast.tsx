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

import { cn } from "@/lib/cn";
import type { Locale } from "@/lib/locale";

import { Icon, type IconName } from "./icon";

export type ToastTone = "neutral" | "success" | "danger";

export interface ToastOptions {
  message: string;
  tone?: ToastTone;
}

interface ToastEntry extends Required<ToastOptions> {
  id: number;
}

interface ToastApi {
  toast: (options: ToastOptions) => void;
}

const AUTO_DISMISS_MS = 4000;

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
 * Owns the toast queue and the live region.
 *
 * The region (`role="status"`, `aria-live="polite"`) is rendered from the
 * first paint, empty. A live region that is created together with its first
 * message is often not announced; one that already exists and then gains a
 * child is. Bottom-centre on a phone, bottom inline-end on larger screens.
 * Toasts leave on their own after 4 seconds, but not while the pointer is
 * over one or focus is inside it, and they can always be dismissed.
 *
 * A toast is for a low-stakes confirmation ("Saved to your shortlist"). An
 * error the person must act on belongs in the page, next to what failed. A
 * `danger` toast therefore does NOT leave on its own: it stays until it is
 * dismissed, so it cannot vanish before a keyboard or screen-reader user has
 * reached it.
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

  const dismiss = useCallback((id: number) => {
    setToasts((current) => current.filter((entry) => entry.id !== id));
  }, []);
  const regionRef = useRef<HTMLDivElement>(null);

  const toast = useCallback(({ message, tone = "neutral" }: ToastOptions) => {
    const id = nextId.current++;
    setToasts((current) => [...current, { id, message, tone }]);
  }, []);

  const api = useMemo(() => ({ toast }), [toast]);

  return (
    <ToastContext.Provider value={api}>
      {children}
      <div
        ref={regionRef}
        role="status"
        aria-live="polite"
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
          />
        ))}
      </div>
    </ToastContext.Provider>
  );
}

function ToastItem({
  entry,
  dismissLabel,
  onDismiss,
}: {
  entry: ToastEntry;
  dismissLabel: string;
  onDismiss: (id: number) => void;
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

  useEffect(() => {
    start();
    return () => {
      if (timer.current !== null) clearTimeout(timer.current);
      timer.current = null;
    };
  }, [start]);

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
      const sibling = item.nextElementSibling ?? item.previousElementSibling;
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
      data-band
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
        "ease-emphasised transition-[opacity,translate] duration-200 motion-reduce:transition-none starting:translate-y-2 starting:opacity-0",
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
        className="hover:bg-band-line rounded-control ease-standard inline-flex size-11 shrink-0 items-center justify-center transition-colors duration-120"
      >
        <Icon name="x" size={18} />
      </button>
    </div>
  );
}
