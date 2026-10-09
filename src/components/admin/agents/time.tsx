import type { Format } from "./format";

/** A timestamp as a `<time>` element, isolated so Arabic text cannot reorder it. */
export function Time({
  value,
  format,
  seconds = false,
}: {
  value: Date | null;
  format: Format;
  seconds?: boolean;
}) {
  if (!value) return null;
  return (
    <time dateTime={value.toISOString()} className="tabular-nums">
      <bdi>
        {seconds ? format.dateTimeSeconds(value) : format.dateTime(value)}
      </bdi>
    </time>
  );
}
