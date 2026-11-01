/**
 * The registration trap (replaces "any value at all is a bot").
 *
 * Password managers and browser extensions fill hidden fields, so a filled
 * trap alone cannot tell a script from a person. A script submits at once and
 * a person does not: the form sends how long it was open (`elapsedMs`, measured
 * in the browser, so clock skew cannot matter). The request is refused only
 * when the trap is filled AND the form was open under MIN_HUMAN_MS or sent no
 * timing at all. An empty trap is never refused.
 */
export const MIN_HUMAN_MS = 1500;

export function trapRefuses(input: {
  trap?: string | undefined;
  elapsedMs?: number | undefined;
}): boolean {
  if (!input.trap || input.trap.trim() === "") return false;
  return input.elapsedMs === undefined || input.elapsedMs < MIN_HUMAN_MS;
}
