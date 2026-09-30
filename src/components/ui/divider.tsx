import { cn } from "@/lib/cn";

/**
 * A hairline. Horizontal is a real `<hr>` (a thematic break, which assistive
 * technology announces). Vertical is a decorative element that stretches to
 * the height of a flex row, so it is hidden from assistive technology.
 */
export function Divider({
  orientation = "horizontal",
  className,
}: {
  orientation?: "horizontal" | "vertical";
  className?: string;
}) {
  if (orientation === "vertical") {
    return (
      <div
        aria-hidden="true"
        className={cn("bg-line w-px self-stretch", className)}
      />
    );
  }
  return <hr className={cn("border-line", className)} />;
}
