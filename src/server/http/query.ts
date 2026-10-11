import { validationFailed } from "@/server/errors";

/**
 * A query string as a plain object a Zod `.strict()` schema can judge.
 *
 * Built on a null-prototype object so `?__proto__=1` is just another unknown key
 * (and so refused by the schema), and a repeated key is refused outright instead
 * of silently keeping the last one.
 */
export function queryObject(url: URL): Record<string, string> {
  const out: Record<string, string> = Object.create(null);
  for (const [key, value] of url.searchParams) {
    if (key in out)
      throw validationFailed(
        `The parameter "${key.slice(0, 40)}" was sent twice.`,
      );
    out[key] = value;
  }
  return out;
}
