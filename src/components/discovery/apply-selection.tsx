"use client";

import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useState,
  useSyncExternalStore,
  type MouseEvent,
  type ReactNode,
} from "react";

import { Icon } from "@/components/ui/icon";
import { cn } from "@/lib/cn";

import { NO_CHOICE, type ApplyChoice } from "./school-sections";

/**
 * False on the server and on the first client render, true once React has
 * taken over. The Select controls draw nothing before that: they do nothing
 * without a script, and a control that looks live and is not is worse than no
 * control.
 */
export function useHydrated(): boolean {
  return useSyncExternalStore(
    () => () => {},
    () => true,
    () => false,
  );
}

/**
 * The course (and accommodation) a visitor has chosen on a school's page.
 *
 * Nothing is chosen until the visitor chooses it (or comes back from signing
 * in with a choice, which the page validates and passes as `initial`): a
 * course the visitor never picked would otherwise be shown as selected, and
 * could be submitted without being noticed.
 *
 * The cards in the Courses and Accommodation sections are server-rendered and
 * the application panel is a client form, so they share this small context
 * rather than a URL: choosing a course is not navigation, and it must not
 * reload a page that is already on screen. Leaving the page drops the choice.
 */
interface ApplySelection {
  courseId: string;
  accommodationId: string;
  /** The weeks carried back from signing in, "" when there were none. */
  initialWeeks: string;
  selectCourse: (id: string) => void;
  /** Choosing the selected accommodation again clears it: it is optional. */
  toggleAccommodation: (id: string) => void;
  setAccommodationId: (id: string) => void;
}

const Context = createContext<ApplySelection | null>(null);

export function ApplySelectionProvider({
  initial = NO_CHOICE,
  children,
}: {
  initial?: ApplyChoice;
  children: ReactNode;
}) {
  const [courseId, setCourseId] = useState(initial.courseId);
  const [accommodationId, setAccommodationId] = useState(
    initial.accommodationId,
  );

  const toggleAccommodation = useCallback((id: string) => {
    setAccommodationId((current) => (current === id ? "" : id));
  }, []);

  const value = useMemo(
    () => ({
      courseId,
      accommodationId,
      initialWeeks: initial.weeks,
      selectCourse: setCourseId,
      toggleAccommodation,
      setAccommodationId,
    }),
    [courseId, accommodationId, initial.weeks, toggleAccommodation],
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

/** Glide (or jump, under `prefers-reduced-motion`) to the panel if it is off screen. */
function scrollPanelIntoView() {
  const panel = document.getElementById("apply");
  if (!panel) return;
  const rect = panel.getBoundingClientRect();
  const offscreen = rect.bottom < 0 || rect.top > window.innerHeight - 96;
  if (!offscreen) return;
  const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  panel.scrollIntoView({ behavior: calm ? "auto" : "smooth", block: "start" });
}

const CONTROL =
  "rounded-control ease-standard inline-flex h-11 items-center justify-center gap-2 border px-4 text-sm font-medium transition-colors duration-120";
const STATE = {
  on: "border-accent bg-accent-subtle text-ink",
  off: "border-line-strong bg-surface text-ink hover:bg-surface-sunken",
};

/**
 * "Select course": one radio of a group, drawn as a button. A course cannot
 * be un-chosen (an application needs one), which is what a radio says and a
 * pressed toggle does not; the browser also gives the group its arrow-key
 * movement for free. The visible words stay the same either way (a speech
 * user says what they see): the tick, the border and `checked` carry the
 * state, and the name adds the course ("Select course: X").
 *
 * Choosing does not move focus: it stays on the radio, as in any radio group.
 * On a phone, where the panel is far below, a tap or click also scrolls to
 * it; a keyboard's arrows never do.
 */
export function SelectCourseRadio({
  id,
  label,
  ariaLabel,
}: {
  id: string;
  label: string;
  ariaLabel: string;
}) {
  const hydrated = useHydrated();
  const { courseId, selectCourse } = useApplySelection();
  if (!hydrated) return null;
  const checked = courseId === id;

  const onClick = (event: MouseEvent<HTMLLabelElement>) => {
    // `detail` is 0 for a key press and for the click a label passes on to
    // its input; only the pointer's own click has a count.
    if (event.detail > 0 && !window.matchMedia("(min-width: 64rem)").matches) {
      scrollPanelIntoView();
    }
  };

  return (
    <label
      onClick={onClick}
      className={cn(
        CONTROL,
        "has-focus-visible:outline-focus cursor-pointer has-focus-visible:outline-2 has-focus-visible:outline-offset-2",
        checked ? STATE.on : STATE.off,
      )}
    >
      <input
        type="radio"
        name="apply-course"
        value={id}
        checked={checked}
        aria-label={ariaLabel}
        onChange={() => selectCourse(id)}
        className="sr-only"
      />
      {checked && <Icon name="check" size={16} className="text-accent" />}
      <span>{label}</span>
    </label>
  );
}

/**
 * "Select accommodation": a toggle (it is optional, so choosing it again
 * clears it). The visible words never change; `aria-pressed`, the tick and the
 * border show the state. Selecting it also puts focus on the panel's
 * accommodation field.
 */
export function SelectAccommodationButton({
  id,
  label,
  ariaLabel,
}: {
  id: string;
  label: string;
  ariaLabel: string;
}) {
  const hydrated = useHydrated();
  const { accommodationId, toggleAccommodation } = useApplySelection();
  if (!hydrated) return null;
  const pressed = accommodationId === id;

  return (
    <button
      type="button"
      aria-pressed={pressed}
      aria-label={ariaLabel}
      onClick={() => {
        toggleAccommodation(id);
        if (!pressed) {
          scrollPanelIntoView();
          document
            .getElementById("apply-accommodation")
            ?.focus({ preventScroll: true });
        }
      }}
      className={cn(CONTROL, pressed ? STATE.on : STATE.off)}
    >
      {pressed && <Icon name="check" size={16} className="text-accent" />}
      <span>{label}</span>
    </button>
  );
}
