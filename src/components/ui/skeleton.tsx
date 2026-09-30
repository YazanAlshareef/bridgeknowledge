import { cn } from "@/lib/cn";

/**
 * A placeholder while content loads. `aria-hidden`: it says nothing, and the
 * region that is loading should carry `aria-busy` (and a text status) itself.
 * The pulse stops under `prefers-reduced-motion`; the block still shows.
 * Give it a size with `className`.
 */
export function Skeleton({ className }: { className?: string }) {
  return (
    <div
      aria-hidden="true"
      className={cn(
        "bg-surface-sunken rounded-control animate-pulse motion-reduce:animate-none",
        className,
      )}
    />
  );
}

/** Lines of text. The last is shorter, as a paragraph's last line is. */
export function SkeletonText({
  lines = 3,
  className,
}: {
  lines?: number;
  className?: string;
}) {
  return (
    <div aria-hidden="true" className={cn("space-y-2", className)}>
      {Array.from({ length: lines }, (_, index) => (
        <Skeleton
          key={index}
          className={cn("h-4", index === lines - 1 && lines > 1 && "w-2/3")}
        />
      ))}
    </div>
  );
}
