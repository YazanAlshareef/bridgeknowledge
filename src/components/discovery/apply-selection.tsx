"use client";

import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useState,
  type ReactNode,
} from "react";

import { Icon } from "@/components/ui/icon";
import { cn } from "@/lib/cn";

/**
 * The course (and accommodation) a visitor has picked on a school's page.
 *
 * The cards in the Courses and Accommodation sections are server-rendered and
 * the application panel is a client form, so they share this small context
 * rather than a URL: choosing a course is not navigation, and it must not
 * reload a page that is already on screen. The provider wraps the part of the
 * page that holds them all; leaving the page drops the choice with it.
 *
 * Starting an application is JavaScript-only today (the panel posts to the
 * API), so these buttons need no no-script fallback.
 */
interface ApplySelection {
  courseId: string;
  accommodationId: string;
  selectCourse: (id: string) => void;
  /** Choosing the selected accommodation again clears it: it is optional. */
  toggleAccommodation: (id: string) => void;
  setAccommodationId: (id: string) => void;
}

const Context = createContext<ApplySelection | null>(null);

export function ApplySelectionProvider({
  firstCourseId,
  children,
}: {
  /** The course the panel starts on. */
  firstCourseId: string;
  children: ReactNode;
}) {
  const [courseId, setCourseId] = useState(firstCourseId);
  const [accommodationId, setAccommodationId] = useState("");

  const toggleAccommodation = useCallback((id: string) => {
    setAccommodationId((current) => (current === id ? "" : id));
  }, []);

  const value = useMemo(
    () => ({
      courseId,
      accommodationId,
      selectCourse: setCourseId,
      toggleAccommodation,
      setAccommodationId,
    }),
    [courseId, accommodationId, toggleAccommodation],
  );

  return <Context.Provider value={value}>{children}</Context.Provider>;
}

export function useApplySelection(): ApplySelection {
  const value = useContext(Context);
  if (!value) {
    throw new Error("useApplySelection needs an ApplySelectionProvider.");
  }
  return value;
}

/**
 * Bring the application panel into view and put focus on the field that just
 * changed, so a keyboard or screen-reader user lands where the choice went.
 * On a wide screen the panel is a sticky column that is already on screen, so
 * nothing scrolls; on a phone it is far below and the page glides there (or
 * jumps, under `prefers-reduced-motion`). Focus never scrolls by itself.
 */
function revealPanel(fieldId: string) {
  const panel = document.getElementById("apply");
  if (panel) {
    const rect = panel.getBoundingClientRect();
    const offscreen = rect.bottom < 0 || rect.top > window.innerHeight - 96;
    if (offscreen) {
      const calm = window.matchMedia(
        "(prefers-reduced-motion: reduce)",
      ).matches;
      panel.scrollIntoView({
        behavior: calm ? "auto" : "smooth",
        block: "start",
      });
    }
  }
  document.getElementById(fieldId)?.focus({ preventScroll: true });
}

const BUTTON =
  "rounded-control ease-standard inline-flex h-11 items-center justify-center gap-2 border px-4 text-sm font-medium transition-colors duration-120";

/**
 * "Select course" / "Select accommodation": a toggle button. `aria-pressed`
 * says whether it is on; the accessible name stays the same either way (the
 * label is `ariaLabel`), so it is not announced twice. The visible word and
 * a tick change with the state, because colour must not be the only signal.
 */
export function ApplySelectButton({
  kind,
  id,
  label,
  selectedLabel,
  ariaLabel,
  className,
}: {
  kind: "course" | "accommodation";
  id: string;
  label: string;
  selectedLabel: string;
  ariaLabel: string;
  className?: string;
}) {
  const selection = useApplySelection();
  const selected =
    kind === "course"
      ? selection.courseId === id
      : selection.accommodationId === id;

  return (
    <button
      type="button"
      aria-pressed={selected}
      aria-label={ariaLabel}
      onClick={() => {
        if (kind === "course") {
          selection.selectCourse(id);
          revealPanel("apply-course");
        } else {
          // Selecting reveals the panel; clearing does not need to.
          selection.toggleAccommodation(id);
          if (!selected) revealPanel("apply-accommodation");
        }
      }}
      className={cn(
        BUTTON,
        selected
          ? "border-accent bg-accent-subtle text-ink"
          : "border-line-strong bg-surface text-ink hover:bg-surface-sunken",
        className,
      )}
    >
      {selected && <Icon name="check" size={16} className="text-accent" />}
      {selected ? selectedLabel : label}
    </button>
  );
}
