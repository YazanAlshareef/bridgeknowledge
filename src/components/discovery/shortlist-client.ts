/** The shortlist API, as the browser calls it. */
export const SHORTLIST = "/api/v1/shortlist";

/**
 * The row ids the server holds for one school, read from the shortlist
 * itself (a school saved once for itself and once for a course has two).
 * Empty when the school is not saved. A failed request is empty too, unless
 * `strict` is set, which throws instead, for a caller that is about to say
 * "removed" and must not when it could not even read the list.
 */
export async function lookupItemIds(
  schoolId: string,
  { strict = false }: { strict?: boolean } = {},
): Promise<string[]> {
  const response = await fetch(SHORTLIST, {
    headers: { accept: "application/json" },
  });
  if (!response.ok) {
    if (strict) throw new Error(`shortlist ${response.status}`);
    return [];
  }
  const body = (await response.json()) as {
    data?: Array<{ id: string; school: { id: string } }>;
  };
  return (body.data ?? [])
    .filter((entry) => entry.school.id === schoolId)
    .map((entry) => entry.id);
}
